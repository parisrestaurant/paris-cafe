import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { ensureCatalogSeeded } from '@/lib/server/seed';
import {
  AuthError,
  checkRateLimit,
  handleApiError,
  verifyRequestAuth,
  writeAuditLog,
} from '@/lib/server/auth';
import { LoyaltyAccount } from '@/types';

const UpdateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(50, 'Display name cannot exceed 50 characters.')
    .optional(),
  photoURL: z.string().trim().max(400).optional(),
});

function isAllowedAvatarUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'api.dicebear.com' ||
      parsed.hostname.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  try {
    await ensureCatalogSeeded();
    const ctx = await verifyRequestAuth(request);
    const db = getAdminDb();
    const loyaltySnap = await db.collection('loyalty_accounts').doc(ctx.uid).get();
    const loyalty = loyaltySnap.exists ? (loyaltySnap.data() as LoyaltyAccount) : null;

    return NextResponse.json({
      user: ctx.user,
      loyalty,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);

    const rl = checkRateLimit(`update-profile:${ctx.uid}`, 15, 60_000);
    if (!rl.allowed) {
      throw new AuthError(
        `Too many profile updates. Try again in ${rl.retryAfterSeconds}s.`,
        429
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = UpdateProfileSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid profile update', 400);
    }

    const { displayName, photoURL } = parsed.data;
    if (displayName === undefined && photoURL === undefined) {
      throw new AuthError('No profile changes submitted.', 400);
    }

    if (photoURL !== undefined && photoURL !== '' && !isAllowedAvatarUrl(photoURL)) {
      throw new AuthError('Invalid avatar URL.', 400);
    }

    const db = getAdminDb();
    const now = new Date().toISOString();

    const userUpdates: Record<string, string> = { updatedAt: now };
    if (displayName !== undefined) userUpdates.displayName = displayName;
    if (photoURL !== undefined) userUpdates.photoURL = photoURL;

    await db.runTransaction(async (tx) => {
      tx.update(db.collection('users').doc(ctx.uid), userUpdates);
      if (displayName !== undefined) {
        tx.set(
          db.collection('loyalty_accounts').doc(ctx.uid),
          {
            customerName: displayName,
            updatedAt: now,
          },
          { merge: true }
        );
      }
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: displayName || ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'profile_updated',
      targetType: 'users',
      targetId: ctx.uid,
      details: `Updated profile${displayName ? ` name to "${displayName}"` : ''}${
        photoURL ? ' and avatar' : ''
      }`,
    });

    const updatedSnap = await db.collection('users').doc(ctx.uid).get();
    return NextResponse.json({ user: updatedSnap.data() });
  } catch (err) {
    return handleApiError(err);
  }
}
