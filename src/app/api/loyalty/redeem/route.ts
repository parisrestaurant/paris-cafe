import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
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
    const now = new Date().toISOString();

    const querySnap = await db
      .collection('reward_redemptions')
      .where('redemptionCode', '==', rawCode)
      .limit(1)
      .get();

    if (querySnap.empty) {
      throw new AuthError('Reward redemption code not found.', 404);
    }

    const redemptionDoc = querySnap.docs[0];

    const updated = await db.runTransaction(async (tx) => {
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

      if (redemption.status === 'expired' || new Date(redemption.expiresAt) < new Date(now)) {
        tx.update(redemptionDoc.ref, { status: 'expired' });
        throw new AuthError('This reward voucher has expired.', 400);
      }

      const loyaltyRef = db.collection('loyalty_accounts').doc(redemption.userId);
      const loyaltySnap = await tx.get(loyaltyRef);

      tx.update(redemptionDoc.ref, {
        status: 'redeemed',
        redeemedAt: now,
        redeemedByStaffId: ctx.uid,
        redeemedByStaffName: ctx.user.displayName,
      });

      if (loyaltySnap.exists) {
        const account = loyaltySnap.data() as LoyaltyAccount;
        tx.update(loyaltyRef, {
          lifetimeRedemptions: (account.lifetimeRedemptions || 0) + 1,
          updatedAt: now,
        });
      }

      return {
        ...redemption,
        status: 'redeemed' as const,
        redeemedAt: now,
        redeemedByStaffId: ctx.uid,
        redeemedByStaffName: ctx.user.displayName,
      };
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'reward_redeemed',
      targetType: 'reward_redemptions',
      targetId: updated.id,
      details: `Redeemed ${updated.redemptionCode} (${updated.rewardItemName}) for ${updated.customerName}`,
    });

    return NextResponse.json({ redemption: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
