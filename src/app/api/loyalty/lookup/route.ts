import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  normalizePhoneToE164,
  requireRole,
} from '@/lib/server/auth';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import { getDayKey } from '@/lib/utils';
import {
  CafeSettings,
  LoyaltyAccount,
  LoyaltyReward,
  RewardRedemption,
  StampTransaction,
  UserProfile,
} from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'cafe_staff']);
    const db = getAdminDb();

    const settingsSnap = await db.collection('cafe_settings').doc('main').get();
    const settings = settingsSnap.exists
      ? (settingsSnap.data() as CafeSettings)
      : DEFAULT_CAFE_SETTINGS;
    const timezone = settings.timezone || 'Asia/Kolkata';
    const dayKey = getDayKey(new Date(), timezone);

    // Optional lightweight waiter summary for today's shift
    const mode = request.nextUrl.searchParams.get('mode');
    if (mode === 'staff_summary') {
      const [todayTxSnap, redeemedSnap] = await Promise.all([
        db
          .collection('stamp_transactions')
          .where('dayKey', '==', dayKey)
          .get(),
        db
          .collection('reward_redemptions')
          .where('status', '==', 'redeemed')
          .get(),
      ]);

      const todayStamps = todayTxSnap.docs.map((d) => d.data() as StampTransaction);
      const stampsIssuedByMeToday = todayStamps
        .filter((t) => t.staffId === ctx.uid && t.delta > 0)
        .reduce((s, t) => s + t.delta, 0);
      const cafeStampsToday = todayStamps
        .filter((t) => t.delta > 0)
        .reduce((s, t) => s + t.delta, 0);

      const redemptionsTodayByMe = redeemedSnap.docs
        .map((d) => d.data() as RewardRedemption)
        .filter(
          (r) =>
            r.redeemedByStaffId === ctx.uid &&
            r.redeemedAt &&
            getDayKey(new Date(r.redeemedAt), timezone) === dayKey
        ).length;

      return NextResponse.json({
        staffSummary: {
          dayKey,
          stampsIssuedByMeToday,
          cafeStampsToday,
          redemptionsTodayByMe,
        },
      });
    }

    const query = (request.nextUrl.searchParams.get('q') || '').trim();
    if (!query) {
      throw new AuthError('Enter a QR token, customer phone, or email to search.', 400);
    }

    let user: UserProfile | null = null;

    if (query.startsWith('PC-QR-')) {
      const loyaltySnap = await db
        .collection('loyalty_accounts')
        .where('qrToken', '==', query)
        .limit(1)
        .get();
      if (!loyaltySnap.empty) {
        const uid = loyaltySnap.docs[0].id;
        const userSnap = await db.collection('users').doc(uid).get();
        if (userSnap.exists) user = userSnap.data() as UserProfile;
      }
    } else if (query.includes('@')) {
      const userSnap = await db
        .collection('users')
        .where('email', '==', query.toLowerCase())
        .limit(1)
        .get();
      if (!userSnap.empty) user = userSnap.docs[0].data() as UserProfile;
    } else {
      const phoneE164 = normalizePhoneToE164(query);
      if (phoneE164) {
        const userSnap = await db
          .collection('users')
          .where('phoneNumber', '==', phoneE164)
          .limit(1)
          .get();
        if (!userSnap.empty) user = userSnap.docs[0].data() as UserProfile;
      }
      if (!user) {
        const userSnap = await db.collection('users').doc(query).get();
        if (userSnap.exists) user = userSnap.data() as UserProfile;
      }
    }

    if (!user) {
      throw new AuthError('No customer found matching that QR token, phone, or email.', 404);
    }

    const [loyaltySnap, allRedemptionsSnap, todayStampsSnap, rewardsSnap] = await Promise.all([
      db.collection('loyalty_accounts').doc(user.uid).get(),
      db
        .collection('reward_redemptions')
        .where('userId', '==', user.uid)
        .get(),
      db
        .collection('stamp_transactions')
        .where('userId', '==', user.uid)
        .where('dayKey', '==', dayKey)
        .get(),
      db.collection('rewards').where('isActive', '==', true).get(),
    ]);

    const allRedemptions = allRedemptionsSnap.docs.map((d) => d.data() as RewardRedemption);
    const unlockedRewards = allRedemptions.filter((r) => r.status === 'unlocked');
    const redemptionsToday = allRedemptions.filter(
      (r) =>
        r.status === 'redeemed' &&
        r.redeemedAt &&
        getDayKey(new Date(r.redeemedAt), timezone) === dayKey
    ).length;

    const stampsToday = todayStampsSnap.docs
      .map((d) => d.data() as StampTransaction)
      .filter((t) => t.type === 'earn' && t.delta > 0)
      .reduce((sum, t) => sum + t.delta, 0);

    const activeRewards = rewardsSnap.docs
      .map((d) => d.data() as LoyaltyReward)
      .sort((a, b) => a.requiredStamps - b.requiredStamps);
    const primaryReward = activeRewards[0];
    const rewardThreshold =
      primaryReward?.requiredStamps || settings.defaultRewardThreshold || 10;
    const rewardItemName =
      primaryReward?.rewardItemName || settings.defaultRewardItem || 'Free Cafe Reward';

    return NextResponse.json({
      customer: user,
      loyalty: loyaltySnap.exists ? (loyaltySnap.data() as LoyaltyAccount) : null,
      unlockedRewards,
      dailyStats: {
        dayKey,
        stampsToday,
        maxStampsPerDay: settings.maxStampsPerDay || 2,
        redemptionsToday,
        totalRedeemed: allRedemptions.filter((r) => r.status === 'redeemed').length,
        rewardThreshold,
        rewardItemName,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
