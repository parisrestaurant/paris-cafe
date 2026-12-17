import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { addNotificationInTx } from '@/lib/server/notifications';
import { generateShortCode } from '@/lib/utils';
import { LoyaltyAccount, RewardRedemption } from '@/types';

const RedeemSchema = z.object({
  redemptionCode: z.string().min(4).max(60),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'cafe_staff']);
    const body = await request.json();
    const parsed = RedeemSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError('Valid redemption code is required.', 400);
    }

    const rawCode = parsed.data.redemptionCode.trim().replace(/^PARIS-REDEEM:/, '');
    const db = getAdminDb();
    const nowDate = new Date();
    const now = nowDate.toISOString();

    const querySnap = await db
      .collection('reward_redemptions')
      .where('redemptionCode', '==', rawCode)
      .limit(1)
      .get();

    if (querySnap.empty) {
      throw new AuthError('Reward redemption code not found.', 404);
    }

    const redemptionDoc = querySnap.docs[0];

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(redemptionDoc.ref);
      if (!snap.exists) {
        throw new AuthError('Reward record missing.', 404);
      }
      const redemption = snap.data() as RewardRedemption;

      if (redemption.status === 'redeemed') {
        throw new AuthError(
          `This reward was already redeemed on ${new Date(
            redemption.redeemedAt || redemption.unlockedAt
          ).toLocaleDateString()}.`,
          409
        );
      }

      if (redemption.status === 'expired' || new Date(redemption.expiresAt) < nowDate) {
        tx.update(redemptionDoc.ref, { status: 'expired' });
        throw new AuthError('This reward voucher has expired.', 400);
      }

      const loyaltyRef = db.collection('loyalty_accounts').doc(redemption.userId);
      const [loyaltySnap, unlockedSnap] = await Promise.all([
        tx.get(loyaltyRef),
        tx.get(
          db
            .collection('reward_redemptions')
            .where('userId', '==', redemption.userId)
            .where('status', '==', 'unlocked')
        ),
      ]);

      const remainingOtherUnlocked = unlockedSnap.docs.filter((doc) => {
        if (doc.id === redemptionDoc.id) return false;
        const other = doc.data() as RewardRedemption;
        return !other.expiresAt || new Date(other.expiresAt) >= nowDate;
      });
      const isLastUnlockedVoucher = remainingOtherUnlocked.length === 0;

      tx.update(redemptionDoc.ref, {
        status: 'redeemed',
        redeemedAt: now,
        redeemedByStaffId: ctx.uid,
        redeemedByStaffName: ctx.user.displayName,
      });

      let updatedAccount: LoyaltyAccount | null = null;
      if (loyaltySnap.exists) {
        const account = loyaltySnap.data() as LoyaltyAccount;
        const nextQrToken = isLastUnlockedVoucher
          ? generateShortCode('PC-QR', 12)
          : account.qrToken;
        updatedAccount = {
          ...account,
          lifetimeRedemptions: (account.lifetimeRedemptions || 0) + 1,
          ...(isLastUnlockedVoucher
            ? {
                currentCycleStamps: 0,
                cycleRewardUnlocked: false,
                qrToken: nextQrToken,
                qrTokenUpdatedAt: now,
              }
            : {}),
          updatedAt: now,
        };
        tx.update(loyaltyRef, {
          lifetimeRedemptions: updatedAccount.lifetimeRedemptions,
          ...(isLastUnlockedVoucher
            ? {
                currentCycleStamps: 0,
                cycleRewardUnlocked: false,
                qrToken: updatedAccount.qrToken,
                qrTokenUpdatedAt: now,
              }
            : {}),
          updatedAt: now,
        });
      }

      addNotificationInTx(tx, {
        userId: redemption.userId,
        type: 'reward_unlocked',
        title: `Redeemed: ${redemption.rewardItemName}`,
        message: isLastUnlockedVoucher
          ? 'Your reward has been redeemed! A fresh stamp card is ready for your next visits.'
          : 'Enjoy your reward! Collect more stamps or redeem remaining vouchers anytime.',
        href: '/loyalty',
        createdAt: now,
      });

      return {
        redemption: {
          ...redemption,
          status: 'redeemed' as const,
          redeemedAt: now,
          redeemedByStaffId: ctx.uid,
          redeemedByStaffName: ctx.user.displayName,
        },
        account: updatedAccount,
        stampReset: isLastUnlockedVoucher,
      };
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'reward_redeemed',
      targetType: 'reward_redemptions',
      targetId: result.redemption.id,
      details: `Redeemed ${result.redemption.redemptionCode} (${result.redemption.rewardItemName}) for ${result.redemption.customerName}${
        result.stampReset ? ' [last voucher redeemed — stamp card reset to 0]' : ''
      }`,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
