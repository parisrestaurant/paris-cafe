import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  checkRateLimit,
  handleApiError,
  normalizePhoneToE164,
  verifyRequestAuth,
  writeAuditLog,
} from '@/lib/server/auth';

const SavePhoneSchema = z.object({
  phoneNumber: z.string().min(6).max(25),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);

    const rl = checkRateLimit(`sync-phone:${ctx.uid}`, 12, 60_000);
    if (!rl.allowed) {
      throw new AuthError(
        `Too many phone update attempts. Try again in ${rl.retryAfterSeconds}s.`,
        429
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = SavePhoneSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError('Please enter a valid mobile number.', 400);
    }

    const phoneE164 = normalizePhoneToE164(parsed.data.phoneNumber);
    if (!phoneE164) {
      throw new AuthError(
        'Enter a valid 10-digit Indian mobile number or international E.164 number (e.g. +91 98765 43210).',
        400
      );
    }

    const db = getAdminDb();
    const now = new Date().toISOString();
    const hasOtpClaim = Boolean(ctx.decoded.phone_number);

    await db.runTransaction(async (tx) => {
      const phoneIndexRef = db.collection('phone_index').doc(phoneE164);
      const phoneIndexSnap = await tx.get(phoneIndexRef);

      if (phoneIndexSnap.exists) {
        const existingOwner = phoneIndexSnap.data()?.uid as string | undefined;
        if (existingOwner && existingOwner !== ctx.uid) {
          throw new AuthError(
            'This mobile number is already registered on another Paris Cafe account.',
            409
          );
        }
      }

      // Release previous phone index if user updated their number
      if (ctx.user.phoneNumber && ctx.user.phoneNumber !== phoneE164) {
        const prevRef = db.collection('phone_index').doc(ctx.user.phoneNumber);
        const prevSnap = await tx.get(prevRef);
        if (prevSnap.exists && prevSnap.data()?.uid === ctx.uid) {
          tx.delete(prevRef);
        }
      }

      tx.set(phoneIndexRef, {
        phoneE164,
        uid: ctx.uid,
        verifiedAt: now,
      });

      tx.update(db.collection('users').doc(ctx.uid), {
        phoneNumber: phoneE164,
        phoneVerified: hasOtpClaim,
        updatedAt: now,
      });

      tx.set(
        db.collection('loyalty_accounts').doc(ctx.uid),
        {
          customerName: ctx.user.displayName,
          customerPhone: phoneE164,
          updatedAt: now,
        },
        { merge: true }
      );
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'phone_recorded',
      targetType: 'users',
      targetId: ctx.uid,
      details: `Recorded customer mobile number ${phoneE164}`,
    });

    const updatedUserSnap = await db.collection('users').doc(ctx.uid).get();
    return NextResponse.json({
      user: updatedUserSnap.data(),
      phoneNumber: phoneE164,
      phoneVerified: hasOtpClaim,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
