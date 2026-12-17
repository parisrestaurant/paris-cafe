import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { addNotificationInTx } from '@/lib/server/notifications';
import { CafeOrder, KotTicket, OrderLineItem, OrderStatus } from '@/types';

const CancelPartsSchema = z.object({
  mode: z.enum(['entire_order', 'partial']),
  reason: z.string().trim().min(3, 'Please provide a cancellation reason').max(300),
  cancelItemIndices: z.array(z.number().int().min(0)).default([]),
  cancelToppings: z
    .array(
      z.object({
        itemIndex: z.number().int().min(0),
        optionId: z.string().min(1),
      })
    )
    .default([]),
  acceptRemaining: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'kitchen_staff']);
    const { id } = await context.params;

    const body = await request.json().catch(() => null);
    const parsed = CancelPartsSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid cancellation payload', 400);
    }

    const { mode, reason, cancelItemIndices, cancelToppings, acceptRemaining } = parsed.data;
    const cleanReason = reason.trim();
    const db = getAdminDb();
    const now = new Date().toISOString();

    const result = await db.runTransaction(async (tx) => {
      const orderRef = db.collection('orders').doc(id);
      const kotRef = db.collection('kot_tickets').doc(id);
      const [orderSnap, kotSnap] = await Promise.all([tx.get(orderRef), tx.get(kotRef)]);

      if (!orderSnap.exists) {
        throw new AuthError('Order not found.', 404);
      }

      const order = orderSnap.data() as CafeOrder;
      if (['Completed', 'Cancelled'].includes(order.status)) {
        throw new AuthError(`Cannot modify an order that is already ${order.status}.`, 400);
      }

      if (mode === 'entire_order') {
        const updatedItems: OrderLineItem[] = order.items.map((item) => ({
          ...item,
          cancelled: true,
          cancelReason: item.cancelReason || cleanReason,
          lineTotal: 0,
        }));
        const historyEntry = {
          status: 'Cancelled' as OrderStatus,
          changedAt: now,
          changedByUid: ctx.uid,
          changedByName: ctx.user.displayName,
          reason: cleanReason,
        };
        const orderUpdate: Partial<CafeOrder> = {
          status: 'Cancelled',
          cancelReason: cleanReason,
          items: updatedItems,
          subtotal: 0,
          taxAmount: 0,
          serviceChargeAmount: 0,
          packagingChargeAmount: 0,
          totalAmount: 0,
          updatedAt: now,
          statusHistory: [...(order.statusHistory || []), historyEntry],
        };
        tx.update(orderRef, orderUpdate);

        if (kotSnap.exists) {
          tx.update(kotRef, {
            status: 'Cancelled',
            cancelReason: cleanReason,
            items: updatedItems,
            updatedAt: now,
          } satisfies Partial<KotTicket>);
        }

        return {
          order: { ...order, ...orderUpdate },
          summary: `Cancelled entire order (${cleanReason})`,
        };
      }

      if (cancelItemIndices.length === 0 && cancelToppings.length === 0) {
        throw new AuthError('Select at least one item or topping to cancel.', 400);
      }

      const cancelIdxSet = new Set(cancelItemIndices);
      const removedLabels: string[] = [];

      const updatedItems: OrderLineItem[] = order.items.map((item, idx) => {
        if (item.cancelled) return item;

        if (cancelIdxSet.has(idx)) {
          removedLabels.push(`${item.quantity}x ${item.name}`);
          return {
            ...item,
            cancelled: true,
            cancelReason: cleanReason,
            lineTotal: 0,
          };
        }

        const toppingsToRemove = new Set(
          cancelToppings.filter((t) => t.itemIndex === idx).map((t) => t.optionId)
        );
        if (toppingsToRemove.size === 0) return item;

        const remainingCustomizations = [];
        const newlyCancelledCustomizations = [...(item.cancelledCustomizations || [])];

        for (const opt of item.selectedCustomizations || []) {
          if (toppingsToRemove.has(opt.optionId)) {
            newlyCancelledCustomizations.push(opt);
            removedLabels.push(`${opt.optionLabel} (${item.name})`);
          } else {
            remainingCustomizations.push(opt);
          }
        }

        if (newlyCancelledCustomizations.length === (item.cancelledCustomizations || []).length) {
          return item;
        }

        const customizationTotal = remainingCustomizations.reduce((s, c) => s + c.priceDelta, 0);
        const lineTotal = Math.round((item.unitPrice + customizationTotal) * item.quantity * 100) / 100;

        return {
          ...item,
          selectedCustomizations: remainingCustomizations,
          cancelledCustomizations: newlyCancelledCustomizations,
          customizationTotal,
          lineTotal,
        };
      });

      if (removedLabels.length === 0) {
        throw new AuthError('No matching active items or toppings were selected.', 400);
      }

      const activeItems = updatedItems.filter((i) => !i.cancelled);
      const allCancelled = activeItems.length === 0;

      const subtotal = Math.round(activeItems.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
      const taxAmount = Math.round(subtotal * (order.taxPercentage / 100) * 100) / 100;
      const serviceChargeAmount =
        Math.round(subtotal * (order.serviceChargePercentage / 100) * 100) / 100;
      const packagingChargeAmount = allCancelled ? 0 : order.packagingChargeAmount;
      const totalAmount =
        Math.round((subtotal + taxAmount + serviceChargeAmount + packagingChargeAmount) * 100) /
        100;

      let nextStatus: OrderStatus = order.status;
      if (allCancelled) {
        nextStatus = 'Cancelled';
      } else if (acceptRemaining && order.status === 'Received') {
        nextStatus = 'Accepted';
      }

      const summaryNote = `Cancelled ${removedLabels.join(', ')} — ${cleanReason}`;
      const historyEntry = {
        status: nextStatus,
        changedAt: now,
        changedByUid: ctx.uid,
        changedByName: ctx.user.displayName,
        reason: summaryNote,
      };

      const orderUpdate: Partial<CafeOrder> = {
        items: updatedItems,
        subtotal,
        taxAmount,
        serviceChargeAmount,
        packagingChargeAmount,
        totalAmount,
        status: nextStatus,
        updatedAt: now,
        statusHistory: [...(order.statusHistory || []), historyEntry],
        ...(allCancelled ? { cancelReason: cleanReason } : {}),
      };

      tx.update(orderRef, orderUpdate);

      if (kotSnap.exists) {
        const kotUpdate: Partial<KotTicket> = {
          items: updatedItems,
          status: nextStatus,
          updatedAt: now,
          ...(nextStatus === 'Accepted' && order.status === 'Received'
            ? { acceptedAt: now, assignedStaffId: ctx.uid, assignedStaffName: ctx.user.displayName }
            : {}),
          ...(allCancelled ? { cancelReason: cleanReason } : {}),
        };
        tx.update(kotRef, kotUpdate);
      }

      if (order.customerId) {
        addNotificationInTx(tx, {
          userId: order.customerId,
          type: allCancelled ? 'order_status' : 'order_item_cancelled',
          title: allCancelled
            ? `Order ${order.orderNumber} Cancelled`
            : `Order ${order.orderNumber} Updated`,
          message: summaryNote,
          orderId: order.id,
          href: `/orders/${order.id}`,
          createdAt: now,
        });
      }

      return {
        order: { ...order, ...orderUpdate },
        summary: summaryNote,
      };
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'order_parts_cancelled',
      targetType: 'orders',
      targetId: id,
      details: `${result.order.orderNumber}: ${result.summary}`,
    });

    return NextResponse.json({ order: result.order });
  } catch (err) {
    return handleApiError(err);
  }
}
