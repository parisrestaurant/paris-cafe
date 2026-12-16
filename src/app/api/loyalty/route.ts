import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ensureCatalogSeeded } from '@/lib/server/seed';
import { handleApiError, verifyRequestAuth } from '@/lib/server/auth';
import {
  LoyaltyAccount,
  LoyaltyReward,
  RewardRedemption,
  StampTransaction,
} from '@/types';
import { generateShortCode } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    await ensureCatalogSeeded();
    const ctx = await verifyRequestAuth(request);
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
    const ctx = await verifyRequestAuth(request);
    const db = getAdminDb();
    const now = new Date().toISOString();
    const newQrToken = generateShortCode('PC-QR', 12);

    await db
      .collection('loyalty_accounts')
      .doc(ctx.uid)
      .set(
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
