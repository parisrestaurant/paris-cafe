import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ensureCatalogSeeded } from '@/lib/server/seed';
import { handleApiError, verifyRequestAuth } from '@/lib/server/auth';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import {
  CafeSettings,
  LoyaltyAccount,
  LoyaltyReward,
  RewardRedemption,
  StampTransaction,
} from '@/types';
import { generateShortCode, isAdminRole, resolveStampRewardRule } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    await ensureCatalogSeeded();
    const ctx = await verifyRequestAuth(request);
    if (isAdminRole(ctx.user.role)) {
      return NextResponse.json(
        { error: 'Loyalty card actions are disabled for administrator accounts.' },
        { status: 403 }
      );
    }
    const db = getAdminDb();

    const [accountSnap, txSnap, rewardsSnap, redemptionsSnap] = await Promise.all([
      db.collection('loyalty_accounts').doc(ctx.uid).get(),
      db
        .collection('stamp_transactions')
        .where('userId', '==', ctx.uid)
        .get(),
      db.collection('rewards').orderBy('sortOrder', 'asc').get(),
      db
        .collection('reward_redemptions')
        .where('userId', '==', ctx.uid)
        .get(),
    ]);

    const account = accountSnap.exists ? (accountSnap.data() as LoyaltyAccount) : null;
    const transactions = txSnap.docs
      .map((d) => d.data() as StampTransaction)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 50);
    const rewards = rewardsSnap.docs
      .map((d) => d.data() as LoyaltyReward)
      .filter((r) => r.isActive);
    const redemptions = redemptionsSnap.docs
      .map((d) => d.data() as RewardRedemption)
      .sort((a, b) => (b.unlockedAt || '').localeCompare(a.unlockedAt || ''))
      .slice(0, 30);

    return NextResponse.json({
      account,
      transactions,
      rewards,
      redemptions,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureCatalogSeeded();
    const ctx = await verifyRequestAuth(request);
    if (isAdminRole(ctx.user.role)) {
      return NextResponse.json(
        { error: 'Loyalty card actions are disabled for administrator accounts.' },
        { status: 403 }
      );
    }
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'rotate_qr' | 'start_over' | 'claim_reward';
    };

    const db = getAdminDb();
    const nowDate = new Date();
    const now = nowDate.toISOString();
    const newQrToken = generateShortCode('PC-QR', 12);
    const loyaltyRef = db.collection('loyalty_accounts').doc(ctx.uid);

    if (body.action === 'claim_reward') {
      const claimResult = await db.runTransaction(async (tx) => {
        const [accountSnap, settingsSnap, rewardsSnap, unlockedSnap] = await Promise.all([
          tx.get(loyaltyRef),
          tx.get(db.collection('cafe_settings').doc('main')),
          tx.get(db.collection('rewards').where('isActive', '==', true)),
          tx.get(
            db
              .collection('reward_redemptions')
              .where('userId', '==', ctx.uid)
              .where('status', '==', 'unlocked')
              .limit(1)
          ),
        ]);

        if (!accountSnap.exists) {
          throw new Error('Loyalty card not found.');
        }

        const account = accountSnap.data() as LoyaltyAccount;
        if (!unlockedSnap.empty) {
          return {
            account,
            redemption: unlockedSnap.docs[0].data() as RewardRedemption,
          };
        }

        const settings = settingsSnap.exists
          ? (settingsSnap.data() as CafeSettings)
          : DEFAULT_CAFE_SETTINGS;
        const activeRewards = rewardsSnap.docs.map((d) => d.data() as LoyaltyReward);
        const { threshold, rewardLabel, primaryReward } = resolveStampRewardRule(
          settings,
          activeRewards
        );

        if (account.currentCycleStamps < threshold || account.cycleRewardUnlocked) {
          return { account, redemption: null };
        }

        const expiryDays = primaryReward?.expiryDays || settings.rewardExpiryDays || 30;
        const expiresAt = new Date(nowDate.getTime() + expiryDays * 86_400_000).toISOString();
        const redemptionRef = db.collection('reward_redemptions').doc();
        const redemptionCode = generateShortCode('PC-RWD', 6);
        const redemption: RewardRedemption = {
          id: redemptionRef.id,
          userId: ctx.uid,
          customerName: account.customerName || ctx.user.displayName,
          customerPhone: account.customerPhone ?? ctx.user.phoneNumber ?? null,
          rewardId: primaryReward?.id || 'default-reward',
          rewardTitle: rewardLabel,
          rewardItemName: rewardLabel,
          redemptionCode,
          qrPayload: `PARIS-REDEEM:${redemptionCode}`,
          status: 'unlocked',
          unlockedAt: now,
          expiresAt,
        };
        tx.set(redemptionRef, redemption);

        const nextAccount: LoyaltyAccount = {
          ...account,
          cycleRewardUnlocked: true,
          updatedAt: now,
        };
        tx.set(loyaltyRef, nextAccount);

        return { account: nextAccount, redemption };
      });

      return NextResponse.json(claimResult);
    }

    if (body.action === 'start_over') {
      const updatedAccount = await db.runTransaction(async (tx) => {
        const [accountSnap, settingsSnap, rewardsSnap, redeemedSnap] = await Promise.all([
          tx.get(loyaltyRef),
          tx.get(db.collection('cafe_settings').doc('main')),
          tx.get(db.collection('rewards').where('isActive', '==', true)),
          tx.get(
            db
              .collection('reward_redemptions')
              .where('userId', '==', ctx.uid)
              .limit(10)
          ),
        ]);

        if (!accountSnap.exists) {
          throw new Error('Loyalty card not found.');
        }

        const account = accountSnap.data() as LoyaltyAccount;
        const settings = settingsSnap.exists
          ? (settingsSnap.data() as CafeSettings)
          : DEFAULT_CAFE_SETTINGS;
        const activeRewards = rewardsSnap.docs.map((d) => d.data() as LoyaltyReward);
        const { threshold } = resolveStampRewardRule(settings, activeRewards);
        const hasAnyRewardRecord = !redeemedSnap.empty;

        if (account.currentCycleStamps < threshold && !hasAnyRewardRecord) {
          return account;
        }

        const nextAccount: LoyaltyAccount = {
          ...account,
          currentCycleStamps: 0,
          cycleRewardUnlocked: false,
          qrToken: newQrToken,
          qrTokenUpdatedAt: now,
          updatedAt: now,
        };
        tx.set(loyaltyRef, nextAccount);
        return nextAccount;
      });

      return NextResponse.json({
        account: updatedAccount,
        qrToken: updatedAccount.qrToken,
        qrTokenUpdatedAt: updatedAccount.qrTokenUpdatedAt,
        reset: true,
      });
    }

    await loyaltyRef.set(
      {
        qrToken: newQrToken,
        qrTokenUpdatedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );

    return NextResponse.json({ qrToken: newQrToken, qrTokenUpdatedAt: now });
  } catch (err) {
    return handleApiError(err);
  }
}
