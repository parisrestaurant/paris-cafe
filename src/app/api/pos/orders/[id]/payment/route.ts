import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  requireRole,
  writeAuditLog,
} from '@/lib/server/auth';
import { CafeOrder } from '@/types';

const PaymentSchema = z.object({
  action: z.enum(['mark_paid', 'release_table']).default('mark_paid'),
  method: z.enum(['cash', 'upi', 'card', 'other']).optional(),
  reference: z.string().max(120).optional(),
  releaseTable: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'cafe_staff']);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = PaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid payment payload', 400);
    }

    const db = getAdminDb();
    const orderRef = db.collection('orders').doc(id);
    const snap = await orderRef.get();
    if (!snap.exists) {
      throw new AuthError('Order not found.', 404);
    }

    const order = snap.data() as CafeOrder;
    const now = new Date().toISOString();

    if (parsed.data.action === 'release_table') {
      if (order.paymentStatus !== 'paid') {
        throw new AuthError(
          'Cannot release table while an unpaid balance remains. Record payment first.',
          400
        );
      }
      const updated: CafeOrder = {
        ...order,
        status: 'Completed',
        tableReleasedAt: now,
        updatedAt: now,
        statusHistory: [
          ...(order.statusHistory || []),
          {
            status: 'Completed',
            changedAt: now,
            changedByUid: ctx.uid,
            changedByName: ctx.user.displayName,
            reason: 'Table released after payment',
          },
        ],
      };
      await orderRef.set(updated);
      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'pos_table_released',
        targetType: 'orders',
        targetId: order.id,
        details: `Released ${order.tableNumber || 'table'} (${order.orderNumber})`,
      });
      return NextResponse.json({ order: updated });
    }

    if (!parsed.data.method) {
      throw new AuthError('Select a payment method (Cash, UPI, Card, or Other).', 400);
    }

    const shouldRelease = Boolean(parsed.data.releaseTable);
    const updated: CafeOrder = {
      ...order,
      paymentStatus: 'paid',
      paymentMethod: parsed.data.method,
      ...(parsed.data.reference?.trim()
        ? { paymentReference: parsed.data.reference.trim() }
        : {}),
      paidAt: now,
      status: shouldRelease ? 'Completed' : order.status,
      ...(shouldRelease ? { tableReleasedAt: now } : {}),
      billPrintCount: (order.billPrintCount || 0),
      updatedAt: now,
      statusHistory: [
        ...(order.statusHistory || []),
        {
          status: shouldRelease ? 'Completed' : order.status,
          changedAt: now,
          changedByUid: ctx.uid,
          changedByName: ctx.user.displayName,
          reason: `Paid via ${parsed.data.method.toUpperCase()}${
            parsed.data.reference?.trim() ? ` (${parsed.data.reference.trim()})` : ''
          }`,
        },
      ],
    };

    await orderRef.set(updated);
    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'pos_payment_recorded',
      targetType: 'orders',
      targetId: order.id,
      details: `Payment ₹${order.totalAmount} via ${parsed.data.method.toUpperCase()} for ${order.orderNumber}`,
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
