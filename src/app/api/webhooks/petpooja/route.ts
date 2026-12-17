import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { writeAuditLog } from '@/lib/server/auth';
import { addNotificationInTx, buildOrderStatusNotificationCopy } from '@/lib/server/notifications';
import { getPetpoojaConfig, mapPetpoojaStatusToOrderStatus } from '@/lib/server/petpooja';
import { CafeOrder, KotTicket, OrderStatus } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const config = await getPetpoojaConfig();
    const providedSecret =
      request.headers.get('x-petpooja-secret')?.trim() ||
      request.nextUrl.searchParams.get('secret')?.trim() ||
      '';

    if (config.webhookSecret && providedSecret !== config.webhookSecret) {
      return NextResponse.json({ error: 'Unauthorized webhook secret' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const db = getAdminDb();
    const now = new Date().toISOString();

    // 1. Handle item stock update webhook if sent by Petpooja
    const stockItemId = String(body.itemID || body.itemid || '').trim();
    if (stockItemId && body.in_stock !== undefined) {
      const inStock = String(body.in_stock) !== '0' && body.in_stock !== false;
      const itemSnap = await db
        .collection('menu_items')
        .where('petpoojaItemId', '==', stockItemId)
        .limit(5)
        .get();

      for (const doc of itemSnap.docs) {
        await doc.ref.set({ isSoldOut: !inStock, updatedAt: now }, { merge: true });
      }

      return NextResponse.json({
        ok: true,
        type: 'stock_update',
        updatedCount: itemSnap.size,
      });
    }

    // 2. Handle Order Status callback from Petpooja POS
    const clientOrderId = String(body.clientorderID || body.client_order_id || '').trim();
    const orderNumber = String(body.orderID || body.order_id || '').trim();
    const ppOrderId = String(body.petpooja_order_id || '').trim();
    const rawStatus = body.order_status ?? body.status;
    const mappedStatus = mapPetpoojaStatusToOrderStatus(rawStatus);
    const reason = String(
      body.reject_reason || body.cancel_reason || body.reason || ''
    ).trim();

    if (!mappedStatus || (!clientOrderId && !orderNumber && !ppOrderId)) {
      return NextResponse.json(
        { ok: false, error: 'Missing recognizable order identifier or status' },
        { status: 400 }
      );
    }

    let orderDocId = '';
    if (clientOrderId) {
      const directSnap = await db.collection('orders').doc(clientOrderId).get();
      if (directSnap.exists) orderDocId = directSnap.id;
    }
    if (!orderDocId && orderNumber) {
      const byNumSnap = await db
        .collection('orders')
        .where('orderNumber', '==', orderNumber)
        .limit(1)
        .get();
      if (!byNumSnap.empty) orderDocId = byNumSnap.docs[0].id;
    }
    if (!orderDocId && ppOrderId) {
      const byPpSnap = await db
        .collection('orders')
        .where('petpoojaOrderId', '==', ppOrderId)
        .limit(1)
        .get();
      if (!byPpSnap.empty) orderDocId = byPpSnap.docs[0].id;
    }

    if (!orderDocId) {
      return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 });
    }

    const updatedOrder = await db.runTransaction(async (tx) => {
      const orderRef = db.collection('orders').doc(orderDocId);
      const kotRef = db.collection('kot_tickets').doc(orderDocId);
      const [orderSnap, kotSnap] = await Promise.all([tx.get(orderRef), tx.get(kotRef)]);
      if (!orderSnap.exists) return null;

      const order = orderSnap.data() as CafeOrder;
      const historyEntry = {
        status: mappedStatus as OrderStatus,
        changedAt: now,
        changedByUid: 'petpooja-pos',
        changedByName: 'Petpooja POS',
        reason: reason || `Updated via Petpooja POS (${String(rawStatus)})`,
      };

      const orderUpdate: Partial<CafeOrder> = {
        status: mappedStatus,
        updatedAt: now,
        petpoojaSyncStatus: 'synced',
        ...(ppOrderId ? { petpoojaOrderId: ppOrderId } : {}),
        ...(mappedStatus === 'Cancelled' && reason ? { cancelReason: reason } : {}),
        statusHistory: [...(order.statusHistory || []), historyEntry],
      };

      tx.update(orderRef, orderUpdate);

      if (kotSnap.exists) {
        const kotUpdate: Partial<KotTicket> = {
          status: mappedStatus,
          updatedAt: now,
          ...(ppOrderId ? { petpoojaOrderId: ppOrderId } : {}),
          ...(mappedStatus === 'Accepted' ? { acceptedAt: now } : {}),
          ...(mappedStatus === 'Preparing' ? { preparingAt: now } : {}),
          ...(mappedStatus === 'Ready' ? { readyAt: now } : {}),
          ...(mappedStatus === 'Completed' ? { completedAt: now } : {}),
          ...(mappedStatus === 'Cancelled' && reason ? { cancelReason: reason } : {}),
        };
        tx.update(kotRef, kotUpdate);
      }

      if (order.customerId) {
        const copy = buildOrderStatusNotificationCopy(order.orderNumber, mappedStatus, reason);
        addNotificationInTx(tx, {
          userId: order.customerId,
          type: copy.type,
          title: copy.title,
          message: copy.message,
          orderId: order.id,
          href: `/orders/${order.id}`,
          createdAt: now,
        });
      }

      return { ...order, ...orderUpdate };
    });

    if (updatedOrder) {
      await writeAuditLog({
        actorUid: 'petpooja-pos',
        actorName: 'Petpooja POS',
        actorRole: 'kitchen_staff',
        action: 'petpooja_webhook_status',
        targetType: 'orders',
        targetId: orderDocId,
        details: `Order ${updatedOrder.orderNumber} updated to ${mappedStatus} via Petpooja POS`,
      });
    }

    return NextResponse.json({
      ok: true,
      orderId: orderDocId,
      status: mappedStatus,
    });
  } catch (err) {
    console.error('Petpooja webhook error:', err);
    return NextResponse.json({ ok: false, error: 'Webhook processing failed' }, { status: 500 });
  }
}
