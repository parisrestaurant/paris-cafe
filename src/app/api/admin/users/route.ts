import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  normalizePhoneToE164,
  requireRole,
  writeAuditLog,
} from '@/lib/server/auth';
import { generateShortCode } from '@/lib/utils';
import { LoyaltyAccount, RewardRedemption, UserProfile, UserRole } from '@/types';

const UpdateUserSchema = z.object({
  uid: z.string().min(1),
  role: z
    .enum(['super_admin', 'admin', 'kitchen_staff', 'cafe_staff', 'customer'])
    .optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

const PreRegisterStaffSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(1).max(80),
  role: z.enum(['admin', 'kitchen_staff', 'cafe_staff', 'super_admin']),
});

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin', 'cafe_staff']);
    const db = getAdminDb();

    const [usersSnap, loyaltySnap, redemptionsSnap, staffSnap, authListResult] = await Promise.all([
      db.collection('users').limit(500).get(),
      db.collection('loyalty_accounts').limit(500).get().catch(() => ({ docs: [] })),
      db.collection('reward_redemptions').limit(200).get().catch(() => ({ docs: [] })),
      db.collection('staff').limit(200).get().catch(() => ({ docs: [] })),
      getAdminAuth()
        .then((auth) => auth.listUsers(500))
        .catch(() => ({ users: [] })),
    ]);

    const loyaltyMap = new Map<string, LoyaltyAccount>();
    loyaltySnap.docs.forEach((d) => loyaltyMap.set(d.id, d.data() as LoyaltyAccount));

    const staffMap = new Map<string, UserRole>();
    staffSnap.docs.forEach((d) => {
      const s = d.data() as { email?: string; role?: UserRole; isActive?: boolean };
      if (s.email && s.isActive && s.role) {
        staffMap.set(s.email.toLowerCase(), s.role);
      }
    });

    const userMap = new Map<string, UserProfile>();
    usersSnap.docs.forEach((d) => {
      const u = d.data() as UserProfile;
      userMap.set(u.uid, u);
    });

    const defaultAdminEmail = (
      process.env.NEXT_PUBLIC_DEFAULT_ADMIN_EMAIL || 'admin@pariscafecoorg.in'
    ).toLowerCase();
    const now = new Date().toISOString();

    // Backfill any Firebase Authentication user whose Firestore profile wasn't synced yet
    const missingAuthUsers = authListResult.users.filter(
      (au) => !userMap.has(au.uid) && Boolean(au.email || au.phoneNumber)
    );
    if (missingAuthUsers.length > 0) {
      await Promise.all(
        missingAuthUsers.map(async (au) => {
          const email = (au.email || '').toLowerCase();
          let role: UserRole = 'customer';
          if (email && email === defaultAdminEmail) {
            role = 'super_admin';
          } else if (email && staffMap.has(email)) {
            role = staffMap.get(email)!;
          }

          const createdAt = au.metadata?.creationTime
            ? new Date(au.metadata.creationTime).toISOString()
            : now;
          const phone = au.phoneNumber ? normalizePhoneToE164(au.phoneNumber) : null;

          const profileDoc: UserProfile = {
            uid: au.uid,
            email: au.email || '',
            displayName: au.displayName || au.email?.split('@')[0] || 'Paris Cafe Guest',
            photoURL: au.photoURL || '',
            phoneNumber: phone,
            phoneVerified: Boolean(phone),
            role,
            status: au.disabled ? 'suspended' : 'active',
            createdAt,
            updatedAt: now,
          };

          await db.collection('users').doc(au.uid).set(profileDoc, { merge: true });
          userMap.set(au.uid, profileDoc);

          if (!loyaltyMap.has(au.uid)) {
            const loyaltyDoc: LoyaltyAccount = {
              userId: au.uid,
              customerName: profileDoc.displayName,
              customerPhone: phone,
              totalStamps: 0,
              currentCycleStamps: 0,
              lifetimeStamps: 0,
              lifetimeRedemptions: 0,
              qrToken: generateShortCode('PC-QR', 12),
              qrTokenUpdatedAt: now,
              lastClaimAt: null,
              updatedAt: now,
            };
            await db.collection('loyalty_accounts').doc(au.uid).set(loyaltyDoc, { merge: true });
            loyaltyMap.set(au.uid, loyaltyDoc);
          }
        })
      );
    }

    const users = Array.from(userMap.values())
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map((u) => ({
        ...u,
        loyalty: loyaltyMap.get(u.uid) || null,
      }));

    const redemptions = redemptionsSnap.docs
      .map((d) => d.data() as RewardRedemption)
      .sort((a, b) => (b.unlockedAt || '').localeCompare(a.unlockedAt || ''))
      .slice(0, 100);
    const staffDirectory = staffSnap.docs.map((d) => d.data());

    return NextResponse.json({ users, redemptions, staffDirectory });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json();

    if (body.action === 'preregister_staff') {
      if (ctx.user.role !== 'super_admin') {
        throw new AuthError('Only a Super Admin can assign staff or admin roles.', 403);
      }
      const parsedStaff = PreRegisterStaffSchema.safeParse(body);
      if (!parsedStaff.success) {
        throw new AuthError(parsedStaff.error.issues[0]?.message || 'Invalid staff payload', 400);
      }
      const db = getAdminDb();
      const email = parsedStaff.data.email.toLowerCase();
      const now = new Date().toISOString();
      const ref = db.collection('staff').doc(email);
      await ref.set({
        email,
        displayName: parsedStaff.data.displayName.trim(),
        role: parsedStaff.data.role,
        isActive: true,
        updatedAt: now,
        createdAt: now,
      });

      // Also update existing user doc if already registered
      const userSnap = await db.collection('users').where('email', '==', email).limit(1).get();
      if (!userSnap.empty) {
        await userSnap.docs[0].ref.update({ role: parsedStaff.data.role, updatedAt: now });
      }

      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'staff_assigned',
        targetType: 'staff',
        targetId: email,
        details: `Assigned ${parsedStaff.data.role} role to ${email}`,
      });

      return NextResponse.json({ ok: true });
    }

    const parsed = UpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid user update', 400);
    }

    const { uid, role, status } = parsed.data;
    if (role !== undefined && ctx.user.role !== 'super_admin') {
      throw new AuthError('Only a Super Admin can assign or change user roles.', 403);
    }

    const db = getAdminDb();
    const userRef = db.collection('users').doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) throw new AuthError('User not found.', 404);
    const targetUser = snap.data() as UserProfile;

    if (targetUser.role === 'super_admin' && ctx.user.role !== 'super_admin') {
      throw new AuthError('Only a Super Admin can modify another Super Admin.', 403);
    }

    const now = new Date().toISOString();
    const update: Partial<UserProfile> = { updatedAt: now };
    if (role) update.role = role as UserRole;
    if (status) update.status = status;

    await userRef.update(update);

    if (role && targetUser.email) {
      if (role === 'customer') {
        await db.collection('staff').doc(targetUser.email.toLowerCase()).delete().catch(() => {});
      } else {
        await db.collection('staff').doc(targetUser.email.toLowerCase()).set({
          uid,
          email: targetUser.email.toLowerCase(),
          displayName: targetUser.displayName,
          role,
          isActive: true,
          updatedAt: now,
        });
      }
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'user_updated',
      targetType: 'users',
      targetId: uid,
      details: `Updated ${targetUser.displayName}: ${role ? `role=${role} ` : ''}${
        status ? `status=${status}` : ''
      }`,
    });

    return NextResponse.json({ user: (await userRef.get()).data() });
  } catch (err) {
    return handleApiError(err);
  }
}
