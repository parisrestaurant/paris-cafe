import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, verifyRequestAuth } from '@/lib/server/auth';
import {
  AppNotification,
  CafeOrder,
  CafeSettings,
  RewardRedemption,
} from '@/types';
import { formatINR } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);
    const db = getAdminDb();

    const [notifsSnap, ordersSnap, redemptionsSnap, settingsSnap] = await Promise.all([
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
      db.collection('cafe_settings').doc('main').get(),
    ]);

    const stored: AppNotification[] = notifsSnap.docs
      .map((d) => d.data() as AppNotification)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 25);

    const potential: AppNotification[] = [];
    const now = new Date().toISOString();

    // 1. Live active Ready/Preparing order highlight if not already at top of stored
    const activeOrders = ordersSnap.docs
      .map((d) => d.data() as CafeOrder)
      .filter((o) => !['Completed', 'Cancelled'].includes(o.status))
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));

    if (activeOrders[0]) {
      const o = activeOrders[0];
      const alreadyNotifiedReady =
        o.status === 'Ready' &&
        stored.some((n) => n.orderId === o.id && n.type === 'order_ready');
      if (!alreadyNotifiedReady) {
        potential.push({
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
      potential.push({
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
      potential.push({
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

    // 4. Active cafe offers from Admin settings
    if (settingsSnap.exists) {
      const settings = settingsSnap.data() as CafeSettings;
      const activeOffers = (settings.offers || []).filter((o) => o.isActive).slice(0, 2);
      for (const offer of activeOffers) {
        potential.push({
          id: `potential-offer-${offer.id}`,
          userId: ctx.uid,
          type: 'offer',
          title: `${offer.badge}: ${offer.title}`,
          message: offer.description,
          href: '/menu',
          readBy: [ctx.uid],
          createdAt: settings.updatedAt || now,
          isPotential: true,
        });
      }
    }

    const unreadCount = stored.filter(
      (n) => !(n.readBy || []).includes(ctx.uid)
    ).length + potential.filter((p) => !(p.readBy || []).includes(ctx.uid)).length;

    return NextResponse.json({
      notifications: stored,
      potential,
      unreadCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      markAll?: boolean;
    };

    const db = getAdminDb();

    if (body.markAll) {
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
          });
        });
        await batch.commit();
      }
      return NextResponse.json({ ok: true });
    }

    if (!body.id) {
      throw new AuthError('Notification id or markAll is required.', 400);
    }

    if (body.id.startsWith('live-') || body.id.startsWith('potential-')) {
      return NextResponse.json({ ok: true });
    }

    const ref = db.collection('notifications').doc(body.id);
    const snap = await ref.get();
    if (snap.exists && (snap.data() as AppNotification).userId === ctx.uid) {
      await ref.update({
        readBy: FieldValue.arrayUnion(ctx.uid),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
