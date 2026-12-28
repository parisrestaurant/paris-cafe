import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { CafeOrder, CafeTable } from '@/types';

export type PosTableStatus =
  | 'available'
  | 'occupied'
  | 'payment_pending'
  | 'paid_awaiting_clearance'
  | 'blocked';

export interface PosTableSummary extends CafeTable {
  isBlocked?: boolean;
  blockedAt?: string | null;
  liveStatus: PosTableStatus;
  activeOrder: CafeOrder | null;
  activeAmount: number;
  activeItemCount: number;
}

const ToggleBlockSchema = z.object({
  id: z.string().min(1),
  isBlocked: z.boolean(),
});

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin', 'cafe_staff', 'kitchen_staff']);
    const db = getAdminDb();

    const [tablesSnap, ordersSnap] = await Promise.all([
      db.collection('cafe_tables').get(),
      db.collection('orders').orderBy('createdAt', 'desc').limit(150).get(),
    ]);

    const allTables = tablesSnap.docs
      .map((d) => d.data() as CafeTable)
      .filter((t) => t.isActive !== false)
      .sort((a, b) =>
        a.tableNumber.localeCompare(b.tableNumber, undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      );

    const activeOrdersByTable = new Map<string, CafeOrder>();
    for (const d of ordersSnap.docs) {
      const order = d.data() as CafeOrder;
      if (order.orderType !== 'dine_in') continue;
      if (order.status === 'Cancelled') continue;
      if (order.tableReleasedAt) continue;
      // Treat already-Completed legacy orders (no paymentStatus field) as closed
      if (order.status === 'Completed' && order.paymentStatus !== 'unpaid') continue;

      const key = (order.tableNumber || '').trim().toLowerCase();
      if (!key) continue;
      if (!activeOrdersByTable.has(key)) {
        activeOrdersByTable.set(key, order);
      }
    }

    const tables: PosTableSummary[] = allTables.map((t) => {
      const activeOrder =
        activeOrdersByTable.get(t.tableNumber.trim().toLowerCase()) || null;
      const tableMeta = t as CafeTable & { isBlocked?: boolean; blockedAt?: string | null };
      const isBlocked = Boolean(tableMeta.isBlocked);
      const blockedAt = isBlocked ? tableMeta.blockedAt || null : null;

      let liveStatus: PosTableStatus = isBlocked ? 'blocked' : 'available';
      let activeAmount = 0;
      let activeItemCount = 0;

      if (activeOrder) {
        activeAmount = activeOrder.totalAmount || 0;
        activeItemCount = activeOrder.items
          .filter((i) => !i.cancelled)
          .reduce((sum, i) => sum + i.quantity, 0);

        if (activeOrder.paymentStatus === 'paid') {
          liveStatus = 'paid_awaiting_clearance';
        } else if (activeOrder.status === 'Completed' || activeOrder.status === 'Ready') {
          liveStatus = 'payment_pending';
        } else {
          liveStatus = 'occupied';
        }
      }

      return {
        ...t,
        isBlocked,
        blockedAt,
        liveStatus,
        activeOrder,
        activeAmount,
        activeItemCount,
      };
    });

    return NextResponse.json({ tables });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin', 'cafe_staff']);
    const body = await request.json();
    const parsed = ToggleBlockSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid table payload', 400);
    }

    const db = getAdminDb();
    const ref = db.collection('cafe_tables').doc(parsed.data.id);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AuthError('Table not found.', 404);
    }

    const table = snap.data() as CafeTable & { blockedAt?: string | null };
    const now = new Date().toISOString();
    let durationMinutes: number | null = null;

    if (!parsed.data.isBlocked && table.blockedAt) {
      const diffMs = Date.now() - new Date(table.blockedAt).getTime();
      if (Number.isFinite(diffMs) && diffMs > 0) {
        durationMinutes = Math.max(1, Math.round(diffMs / 60_000));
      }
    }

    await ref.set(
      {
        isBlocked: parsed.data.isBlocked,
        blockedAt: parsed.data.isBlocked ? now : null,
        ...(durationMinutes !== null ? { lastSessionDurationMinutes: durationMinutes } : {}),
        updatedAt: now,
      },
      { merge: true }
    );

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: parsed.data.isBlocked ? 'pos_table_blocked' : 'pos_table_unblocked',
      targetType: 'cafe_tables',
      targetId: table.id,
      details: `${parsed.data.isBlocked ? 'Blocked' : 'Unblocked'} ${table.tableNumber}${
        durationMinutes !== null ? ` (time spent: ${durationMinutes}m)` : ''
      }`,
    });

    return NextResponse.json({
      ok: true,
      id: table.id,
      isBlocked: parsed.data.isBlocked,
      durationMinutes,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
