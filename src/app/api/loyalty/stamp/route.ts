import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  checkRateLimit,
  handleApiError,
  requireRole,
  writeAuditLog,
} from '@/lib/server/auth';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import { addNotificationInTx } from '@/lib/server/notifications';
import {
  CafeSettings,
  LoyaltyAccount,
  LoyaltyReward,
  RewardRedemption,
  StampTransaction,
  UserProfile,
} from '@/types';
import { generateShortCode, getDayKey, isAdminRole, resolveStampRewardRule } from '@/lib/utils';

const IssueStampSchema = z.object({
  userId: z.string().min(1).optional(),
  qrToken: z.string().min(1).optional(),
  oneTimeTokenId: z.string().min(8).max(120),
  mode: z.enum(['earn', 'manual_issue', 'manual_reverse']).default('earn'),
  delta: z.number().int().min(-20).max(20).optional(),
  reason: z.string().max(300).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'cafe_staff']);

    const rl = checkRateLimit(`stamp-staff:${ctx.uid}`, 30, 60_000);
    if (!rl.allowed) {
      throw new AuthError(
        `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.`,
        429
      );
    }

    const body = await request.json();
    const parsed = IssueStampSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid stamp payload', 400);
    }

    const { userId, qrToken, oneTimeTokenId, mode, delta: rawDelta, reason } = parsed.data;
    const isAdmin = ['super_admin', 'admin'].includes(ctx.user.role);

    if (mode !== 'earn' && !isAdmin) {
      throw new AuthError('Only Administrators can manually issue or reverse stamps.', 403);
    }
    if (mode !== 'earn' && (!reason || reason.trim().length < 4)) {
      throw new AuthError('A mandatory reason is required for manual stamp adjustments.', 400);
    }
    if (!userId && !qrToken) {
      throw new AuthError('Customer ID or QR token is required.', 400);
    }

    const db = getAdminDb();

    // Resolve target user
    let targetUserId = userId;
    if (!targetUserId && qrToken) {
      const qrMatch = await db
        .collection('loyalty_accounts')
        .where('qrToken', '==', qrToken.trim())
        .limit(1)
        .get();
      if (qrMatch.empty) {
        throw new AuthError(
          'Invalid or expired customer QR token. Ask customer to refresh their card.',
          400
        );
      }
      targetUserId = qrMatch.docs[0].id;
    }

    if (!targetUserId) {
      throw new AuthError('Target customer not found.', 404);
    }

    // Check duplicate one-time transaction ID
    const dupQuery = await db
      .collection('stamp_transactions')
      .where('oneTimeTokenId', '==', oneTimeTokenId)
      .limit(1)
      .get();

    if (!dupQuery.empty) {
      throw new AuthError('Duplicate stamp transaction rejected.', 409);
    }

    const nowDate = new Date();
    const now = nowDate.toISOString();

    const result = await db.runTransaction(async (tx) => {
      const settingsSnap = await tx.get(db.collection('cafe_settings').doc('main'));
      const settings = settingsSnap.exists
        ? (settingsSnap.data() as CafeSettings)
        : DEFAULT_CAFE_SETTINGS;

      if (!settings.loyaltyEnabled && mode === 'earn') {
        throw new AuthError('Loyalty stamp collection is currently paused.', 400);
      }

      const targetUserSnap = await tx.get(db.collection('users').doc(targetUserId!));
      if (!targetUserSnap.exists) {
        throw new AuthError('Customer account does not exist.', 404);
      }
      const targetUser = targetUserSnap.data() as UserProfile;
      if (isAdminRole(targetUser.role)) {
        throw new AuthError(
          'Loyalty stamps are disabled for administrator accounts.',
          403
        );
      }
      if (targetUser.status === 'suspended') {
        throw new AuthError('Customer account is suspended.', 403);
      }

      const loyaltyRef = db.collection('loyalty_accounts').doc(targetUserId!);
      const loyaltySnap = await tx.get(loyaltyRef);
      const existingAccount: LoyaltyAccount = loyaltySnap.exists
        ? (loyaltySnap.data() as LoyaltyAccount)
        : {
            userId: targetUserId!,
            customerName: targetUser.displayName,
            customerPhone: targetUser.phoneNumber,
            totalStamps: 0,
            currentCycleStamps: 0,
            lifetimeStamps: 0,
            lifetimeRedemptions: 0,
            qrToken: generateShortCode('PC-QR', 12),
            qrTokenUpdatedAt: now,
            lastClaimAt: null,
            updatedAt: now,
          };

      if (qrToken && existingAccount.qrToken !== qrToken.trim()) {
        throw new AuthError('QR token mismatch or already used. Please refresh QR.', 400);
      }

      const dayKey = getDayKey(nowDate, settings.timezone || 'Asia/Kolkata');

      if (mode === 'earn') {
        // Check daily limit in Asia/Kolkata
        const todayStampsQuery = await tx.get(
          db
            .collection('stamp_transactions')
            .where('userId', '==', targetUserId!)
            .where('dayKey', '==', dayKey)
        );
        const earnedToday = todayStampsQuery.docs
          .map((d) => d.data() as StampTransaction)
          .filter((t) => t.type === 'earn' && t.delta > 0)
          .reduce((sum, t) => sum + t.delta, 0);

        if (earnedToday >= settings.maxStampsPerDay) {
          throw new AuthError(
            `Daily limit reached: ${targetUser.displayName} has already collected ${earnedToday}/${settings.maxStampsPerDay} stamps today.`,
            429
          );
        }

        // Check minimum interval between claims
        if (existingAccount.lastClaimAt && settings.minClaimIntervalMinutes > 0) {
          const elapsedMins =
            (nowDate.getTime() - new Date(existingAccount.lastClaimAt).getTime()) / 60_000;
          if (elapsedMins < settings.minClaimIntervalMinutes) {
            const waitMins = Math.ceil(settings.minClaimIntervalMinutes - elapsedMins);
            throw new AuthError(
              `Minimum interval not met. Next stamp eligible in ${waitMins} minute(s).`,
              429
            );
          }
        }
      }

      const delta =
        mode === 'earn'
          ? 1
          : mode === 'manual_reverse'
            ? -Math.abs(rawDelta || 1)
            : Math.abs(rawDelta || 1);

      // Check active rewards ordered by smallest threshold first
      const rewardsSnap = await tx.get(
        db.collection('rewards').where('isActive', '==', true)
      );
      const activeRewards = rewardsSnap.docs.map((d) => d.data() as LoyaltyReward);
      const { threshold, rewardLabel, primaryReward } = resolveStampRewardRule(
        settings,
        activeRewards
      );

      if (mode === 'earn' && existingAccount.currentCycleStamps >= threshold) {
        throw new AuthError(
          'All stamps collected! Customer can Claim Reward now or tap Start Over on their Loyalty Card.',
          409
        );
      }

      const newTotalStamps = Math.max(0, existingAccount.totalStamps + delta);
      let newCycleStamps = Math.max(0, existingAccount.currentCycleStamps + delta);
      const newLifetimeStamps =
        delta > 0 ? existingAccount.lifetimeStamps + delta : existingAccount.lifetimeStamps;

      const targetReward: LoyaltyReward = {
        id: primaryReward?.id || 'default-reward',
        title: rewardLabel,
        description: `Unlocked at ${threshold} stamps`,
        requiredStamps: threshold,
        rewardItemName: rewardLabel,
        expiryDays: primaryReward?.expiryDays || settings.rewardExpiryDays || 30,
        isActive: true,
        sortOrder: primaryReward?.sortOrder || 1,
        createdAt: primaryReward?.createdAt || now,
        updatedAt: now,
      };

      let unlockedReward: RewardRedemption | null = null;
      if (delta > 0 && newCycleStamps >= threshold) {
        // Keep all stamps visibly filled so the customer sees the Claim Reward & Start Over celebration
        newCycleStamps = threshold;
        const expiryDate = new Date(
          nowDate.getTime() + (targetReward.expiryDays || 30) * 86_400_000
        ).toISOString();
        const redemptionRef = db.collection('reward_redemptions').doc();
        const redemptionCode = generateShortCode('PC-RWD', 6);
        unlockedReward = {
          id: redemptionRef.id,
          userId: targetUserId!,
          customerName: targetUser.displayName,
          customerPhone: targetUser.phoneNumber,
          rewardId: targetReward.id,
          rewardTitle: targetReward.title,
          rewardItemName: targetReward.rewardItemName,
          redemptionCode,
          qrPayload: `PARIS-REDEEM:${redemptionCode}`,
          status: 'unlocked',
          unlockedAt: now,
          expiresAt: expiryDate,
        };
        tx.set(redemptionRef, unlockedReward);
      }

      const txRef = db.collection('stamp_transactions').doc();
      const stampTx: StampTransaction = {
        id: txRef.id,
        userId: targetUserId!,
        customerName: targetUser.displayName,
        delta,
        type: mode,
        staffId: ctx.uid,
        staffName: ctx.user.displayName,
        reason: reason?.trim() || (mode === 'earn' ? 'In-cafe visit stamp' : undefined),
        oneTimeTokenId,
        dayKey,
        createdAt: now,
      };
      tx.set(txRef, stampTx);

      const updatedAccount: LoyaltyAccount = {
        ...existingAccount,
        customerName: targetUser.displayName,
        customerPhone: targetUser.phoneNumber,
        totalStamps: newTotalStamps,
        currentCycleStamps: newCycleStamps,
        cycleRewardUnlocked: unlockedReward ? true : Boolean(existingAccount.cycleRewardUnlocked),
        lifetimeStamps: newLifetimeStamps,
        qrToken: generateShortCode('PC-QR', 12), // Rotate QR token immediately to prevent replay
        qrTokenUpdatedAt: now,
        lastClaimAt: mode === 'earn' ? now : existingAccount.lastClaimAt,
        updatedAt: now,
      };

      tx.set(loyaltyRef, updatedAccount);

      if (delta > 0) {
        addNotificationInTx(tx, {
          userId: targetUserId!,
          type: 'loyalty_stamp',
          title:
            newCycleStamps >= threshold
              ? `All ${threshold} Stamps Collected!`
              : `+${delta} Stamp${delta > 1 ? 's' : ''} Added!`,
          message:
            newCycleStamps >= threshold
              ? `Tap to claim ${targetReward.title} and start your next stamp card.`
              : `You now have ${newCycleStamps}/${threshold} stamps toward ${targetReward.title}.`,
          href: '/loyalty',
          createdAt: now,
        });
      }

      if (unlockedReward) {
        addNotificationInTx(tx, {
          userId: targetUserId!,
          type: 'reward_unlocked',
          title: `Reward Unlocked: ${unlockedReward.rewardTitle}`,
          message: `Redemption code ${unlockedReward.redemptionCode} is ready to claim at Paris Cafe.`,
          href: '/loyalty',
          createdAt: now,
        });
      }

      return { account: updatedAccount, transaction: stampTx, unlockedReward };
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: `loyalty_${mode}`,
      targetType: 'loyalty_accounts',
      targetId: targetUserId,
      details: `${mode} (${result.transaction.delta > 0 ? '+' : ''}${result.transaction.delta} stamp) for ${
        result.account.customerName
      }${reason ? ` — ${reason.trim()}` : ''}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
