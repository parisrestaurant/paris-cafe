import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, verifyRequestAuth } from '@/lib/server/auth';
import {
  AppNotification,
  CafeOrder,
  RewardRedemption,
} from '@/types';
import { formatINR } from '@/lib/utils';

const MAX_DISMISSED_IDS = 80;

function isPotentialNotificationId(id: string): boolean {
  return id.startsWith('live-') || id.startsWith('potential-');
}

async function appendDismissedNotificationIds(
  db: ReturnType<typeof getAdminDb>,
  uid: string,
  existingIds: string[] | undefined,
  idsToAdd: string[]
): Promise<void> {
  const validAdds = idsToAdd.filter((id) => typeof id === 'string' && id.trim().length > 0);
  if (validAdds.length === 0) return;

  const merged = Array.from(new Set([...(existingIds || []), ...validAdds])).slice(
    -MAX_DISMISSED_IDS
  );
  await db.collection('users').doc(uid).update({
    dismissedNotificationIds: merged,
    updatedAt: new Date().toISOString(),
  });
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);
    const db = getAdminDb();
    const dismissedSet = new Set(ctx.user.dismissedNotificationIds || []);

    const [notifsSnap, ordersSnap, redemptionsSnap] = await Promise.all([
      db
        .collection('notifications')
        .where('userId', '==', ctx.uid)
        .limit(40)
        .get(),
      db
        .collection('orders')
        .where('customerId', '==', ctx.uid)
        .limit(20)
        .get(),
      db
        .collection('reward_redemptions')
        .where('userId', '==', ctx.uid)
        .where('status', '==', 'unlocked')
        .limit(5)
        .get(),
    ]);

    const allStored: AppNotification[] = notifsSnap.docs
      .map((d) => d.data() as AppNotification)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    // Cleared or already-read notifications are omitted from the notification panel
    const stored: AppNotification[] = allStored
      .filter(
        (n) =>
          !(n.readBy || []).includes(ctx.uid) &&
          !(n.clearedBy || []).includes(ctx.uid) &&
          !dismissedSet.has(n.id)
      )
      .slice(0, 25);

    const rawPotential: AppNotification[] = [];
    const now = new Date().toISOString();

    // 1. Live active Ready/Preparing order highlight if not already stored
    const activeOrders = ordersSnap.docs
      .map((d) => d.data() as CafeOrder)
      .filter((o) => !['Completed', 'Cancelled'].includes(o.status))
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));

    if (activeOrders[0]) {
      const o = activeOrders[0];
      const alreadyNotifiedReady =
        o.status === 'Ready' &&
        allStored.some((n) => n.orderId === o.id && n.type === 'order_ready');
      if (!alreadyNotifiedReady) {
        rawPotential.push({
          id: `live-order-${o.id}-${o.status}`,
          userId: ctx.uid,
          type: o.status === 'Ready' ? 'order_ready' : 'order_status',
          title:
            o.status === 'Ready'
              ? `Order ${o.orderNumber} Is Ready!`
              : `${o.orderNumber} · ${o.status}`,
          message:
            o.status === 'Ready'
              ? 'Ready for pickup at pass or table delivery.'
              : `Total ${formatINR(o.totalAmount)} · Tap to track live kitchen progress.`,
          href: `/orders/${o.id}`,
          orderId: o.id,
          readBy: o.status === 'Ready' ? [] : [ctx.uid],
          createdAt: o.updatedAt || o.createdAt || now,
          isPotential: true,
        });
      }
    }

    // 2. Unlocked loyalty reward voucher ready to redeem
    const unlockedRewards = redemptionsSnap.docs.map((d) => d.data() as RewardRedemption);
    for (const r of unlockedRewards.slice(0, 2)) {
      rawPotential.push({
        id: `potential-reward-${r.id}`,
        userId: ctx.uid,
        type: 'reward_unlocked',
        title: `Redeem ${r.rewardItemName}`,
        message: `Unlocked reward voucher (${r.redemptionCode}) is ready at counter!`,
        href: '/loyalty',
        readBy: [ctx.uid],
        createdAt: r.unlockedAt || now,
        isPotential: true,
      });
    }

    // 3. Phone number setup reminder if missing
    if (!ctx.user.phoneNumber) {
      rawPotential.push({
        id: `potential-phone-${ctx.uid}`,
        userId: ctx.uid,
        type: 'reminder',
        title: 'Add Mobile Number',
        message: 'Required before placing dine-in or takeaway orders.',
        href: '/profile',
        readBy: [ctx.uid],
        createdAt: now,
        isPotential: true,
      });
    }

    const potential = rawPotential.filter((p) => !dismissedSet.has(p.id));

    const unreadCount =
      stored.filter((n) => !(n.readBy || []).includes(ctx.uid)).length +
      potential.filter((p) => !(p.readBy || []).includes(ctx.uid)).length;

    return NextResponse.json({
      notifications: stored,
      potential,
      unreadCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

async function handleDismissNotifications(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      markAll?: boolean;
      clearAll?: boolean;
      potentialIds?: string[];
    };

    const db = getAdminDb();

    if (body.markAll || body.clearAll) {
      const snap = await db
        .collection('notifications')
        .where('userId', '==', ctx.uid)
        .limit(50)
        .get();

      if (!snap.empty) {
        const batch = db.batch();
        snap.docs.forEach((doc) => {
          batch.update(doc.ref, {
            readBy: FieldValue.arrayUnion(ctx.uid),
            clearedBy: FieldValue.arrayUnion(ctx.uid),
          });
        });
        await batch.commit();
      }

      if (Array.isArray(body.potentialIds) && body.potentialIds.length > 0) {
        await appendDismissedNotificationIds(
          db,
          ctx.uid,
          ctx.user.dismissedNotificationIds,
          body.potentialIds
        );
      }

      return NextResponse.json({ ok: true });
    }

    if (!body.id) {
      throw new AuthError('Notification id, markAll, or clearAll is required.', 400);
    }

    if (isPotentialNotificationId(body.id)) {
      await appendDismissedNotificationIds(db, ctx.uid, ctx.user.dismissedNotificationIds, [
        body.id,
      ]);
      return NextResponse.json({ ok: true });
    }

    const ref = db.collection('notifications').doc(body.id);
    const snap = await ref.get();
    if (snap.exists && (snap.data() as AppNotification).userId === ctx.uid) {
      await ref.update({
        readBy: FieldValue.arrayUnion(ctx.uid),
        clearedBy: FieldValue.arrayUnion(ctx.uid),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  return handleDismissNotifications(request);
}

export async function DELETE(request: NextRequest) {
  return handleDismissNotifications(request);
}
