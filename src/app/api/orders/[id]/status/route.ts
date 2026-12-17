import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { addNotificationInTx, buildOrderStatusNotificationCopy } from '@/lib/server/notifications';
import { CafeOrder, KotTicket, OrderStatus } from '@/types';

const UpdateStatusSchema = z.object({
  status: z.enum(['Received', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Cancelled']),
  reason: z.string().max(300).optional(),
  assignedStaffId: z.string().optional(),
  assignedStaffName: z.string().optional(),
});

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Received: ['Accepted', 'Preparing', 'Cancelled'],
  Accepted: ['Preparing', 'Ready', 'Cancelled'],
  Preparing: ['Ready', 'Cancelled'],
  Ready: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'kitchen_staff']);
    const { id } = await context.params;

    const body = await request.json();
    const parsed = UpdateStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid status update', 400);
    }

    const { status: nextStatus, reason, assignedStaffId, assignedStaffName } = parsed.data;
    if (nextStatus === 'Cancelled' && (!reason || reason.trim().length < 3)) {
      throw new AuthError('Please provide a reason for cancelling this order.', 400);
    }

    const db = getAdminDb();
    const now = new Date().toISOString();

    const updated = await db.runTransaction(async (tx) => {
      const orderRef = db.collection('orders').doc(id);
      const kotRef = db.collection('kot_tickets').doc(id);

      const [orderSnap, kotSnap] = await Promise.all([tx.get(orderRef), tx.get(kotRef)]);
      if (!orderSnap.exists) {
        throw new AuthError('Order not found.', 404);
      }

      const order = orderSnap.data() as CafeOrder;
      const isAdminOverride = ['super_admin', 'admin'].includes(ctx.user.role);

      if (
        order.status !== nextStatus &&
        !isAdminOverride &&
        !ALLOWED_TRANSITIONS[order.status].includes(nextStatus)
      ) {
        throw new AuthError(
          `Cannot move ticket from ${order.status} directly to ${nextStatus}.`,
          400
        );
      }

      const historyEntry = {
        status: nextStatus,
        changedAt: now,
        changedByUid: ctx.uid,
        changedByName: ctx.user.displayName,
        reason: reason?.trim() || undefined,
      };

      const orderUpdate: Partial<CafeOrder> = {
        status: nextStatus,
        updatedAt: now,
        statusHistory: [...(order.statusHistory || []), historyEntry],
        ...(nextStatus === 'Cancelled' ? { cancelReason: reason?.trim() } : {}),
      };

      tx.update(orderRef, orderUpdate);

      if (kotSnap.exists) {
        const kotUpdate: Partial<KotTicket> = {
          status: nextStatus,
          updatedAt: now,
          ...(assignedStaffId ? { assignedStaffId, assignedStaffName } : {}),
          ...(nextStatus === 'Accepted' ? { acceptedAt: now } : {}),
          ...(nextStatus === 'Preparing' ? { preparingAt: now } : {}),
          ...(nextStatus === 'Ready' ? { readyAt: now } : {}),
          ...(nextStatus === 'Completed' ? { completedAt: now } : {}),
          ...(nextStatus === 'Cancelled' ? { cancelReason: reason?.trim() } : {}),
        };
        tx.update(kotRef, kotUpdate);
      }

      if (order.customerId) {
        const copy = buildOrderStatusNotificationCopy(order.orderNumber, nextStatus, reason?.trim());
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

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'order_status_updated',
      targetType: 'orders',
      targetId: id,
      details: `Order ${updated.orderNumber} updated to ${nextStatus}${
        reason ? ` (${reason.trim()})` : ''
      }`,
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
