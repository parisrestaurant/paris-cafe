import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  requireRole,
  writeAuditLog,
} from '@/lib/server/auth';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import {
  CafeOrder,
  CafeSettings,
  KotTicket,
  MenuItem,
  OrderLineItem,
  SelectedCustomization,
} from '@/types';
import { generateShortCode } from '@/lib/utils';

const PosItemInputSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  selectedCustomizations: z
    .array(
      z.object({
        groupId: z.string(),
        optionId: z.string(),
      })
    )
    .default([]),
  notes: z.string().max(240).optional(),
});

const PosOrderPayloadSchema = z.object({
  mode: z.enum(['create', 'append']).default('create'),
  orderId: z.string().optional(),
  orderType: z.enum(['dine_in', 'takeaway']).default('dine_in'),
  tableNumber: z.string().max(30).optional(),
  guestCount: z.number().int().min(1).max(40).optional(),
  customerName: z.string().max(80).optional(),
  customerPhone: z.string().max(24).optional(),
  notes: z.string().max(400).optional(),
  discountAmount: z.number().min(0).max(50000).optional(),
  discountReason: z.string().max(120).optional(),
  idempotencyKey: z.string().min(8).max(120),
  items: z.array(PosItemInputSchema).min(1).max(50),
});

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, [
      'super_admin',
      'admin',
      'cafe_staff',
      'kitchen_staff',
    ]);
    const body = await request.json();
    const parsed = PosOrderPayloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid POS order payload', 400);
    }

    const payload = parsed.data;
    const db = getAdminDb();
    const now = new Date().toISOString();

    // Prevent duplicate submission
    const dupSnap = await db
      .collection('orders')
      .where('idempotencyKey', '==', payload.idempotencyKey)
      .limit(1)
      .get();
    if (!dupSnap.empty) {
      return NextResponse.json({
        order: dupSnap.docs[0].data() as CafeOrder,
        deduplicated: true,
      });
    }

    const result = await db.runTransaction(async (tx) => {
      const settingsSnap = await tx.get(db.collection('cafe_settings').doc('main'));
      const settings = settingsSnap.exists
        ? (settingsSnap.data() as CafeSettings)
        : DEFAULT_CAFE_SETTINGS;

      const itemRefs = payload.items.map((i) =>
        db.collection('menu_items').doc(i.menuItemId)
      );
      const itemSnaps = await tx.getAll(...itemRefs);

      const newLineItems: OrderLineItem[] = [];
      let addedSubtotal = 0;

      for (let idx = 0; idx < payload.items.length; idx += 1) {
        const input = payload.items[idx];
        const snap = itemSnaps[idx];
        if (!snap.exists) {
          throw new AuthError('One or more selected menu items could not be found.', 400);
        }
        const menuItem = snap.data() as MenuItem;
        if (!menuItem.isAvailable || menuItem.isSoldOut) {
          throw new AuthError(`${menuItem.name} is currently unavailable or sold out.`, 400);
        }

        const resolvedCustomizations: SelectedCustomization[] = [];
        let custTotal = 0;

        for (const group of menuItem.customizations || []) {
          const chosen = input.selectedCustomizations.filter(
            (c) => c.groupId === group.id
          );
          if (group.required && chosen.length === 0) {
            throw new AuthError(
              `Please select ${group.name} for ${menuItem.name}.`,
              400
            );
          }
          for (const c of chosen.slice(0, group.maxSelect || 1)) {
            const opt = group.options.find((o) => o.id === c.optionId);
            if (opt) {
              resolvedCustomizations.push({
                groupId: group.id,
                groupName: group.name,
                optionId: opt.id,
                optionLabel: opt.label,
                priceDelta: opt.priceDelta,
              });
              custTotal += Number(opt.priceDelta || 0);
            }
          }
        }

        const unitPrice = round2(Number(menuItem.price) + custTotal);
        const lineTotal = round2(unitPrice * input.quantity);
        addedSubtotal = round2(addedSubtotal + lineTotal);

        newLineItems.push({
          menuItemId: menuItem.id,
          name: menuItem.name,
          imageUrl: menuItem.imageUrl || '',
          isVeg: menuItem.isVeg,
          unitPrice,
          customizationTotal: round2(custTotal),
          quantity: input.quantity,
          lineTotal,
          selectedCustomizations: resolvedCustomizations,
          ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
        });
      }

      const taxPct = Number(settings.taxPercentage || 0);
      const servicePct =
        payload.orderType === 'dine_in'
          ? Number(settings.serviceChargePercentage || 0)
          : 0;
      const packagingFlat =
        payload.orderType === 'takeaway'
          ? Number(settings.packagingChargeFlat || 0)
          : 0;

      // APPEND TO EXISTING OCCUPIED TABLE ORDER
      if (payload.mode === 'append' && payload.orderId) {
        const orderRef = db.collection('orders').doc(payload.orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) {
          throw new AuthError('Active table order not found.', 404);
        }
        const existing = orderSnap.data() as CafeOrder;
        if (existing.status === 'Cancelled' || existing.tableReleasedAt) {
          throw new AuthError('This table session is already closed.', 400);
        }

        const mergedItems = [...existing.items, ...newLineItems];
        const subtotal = round2(
          mergedItems
            .filter((i) => !i.cancelled)
            .reduce((sum, i) => sum + i.lineTotal, 0)
        );
        const discount = Math.min(
          subtotal,
          round2(payload.discountAmount ?? existing.discountAmount ?? 0)
        );
        const taxableBase = Math.max(0, round2(subtotal - discount));
        const taxAmount = round2((taxableBase * taxPct) / 100);
        const serviceChargeAmount = round2((taxableBase * servicePct) / 100);
        const packagingChargeAmount = existing.packagingChargeAmount ?? packagingFlat;
        const totalAmount = round2(
          taxableBase + taxAmount + serviceChargeAmount + packagingChargeAmount
        );

        const nextBatch = (existing.kotPrintCount || 1) + 1;
        const updatedOrder: CafeOrder = {
          ...existing,
          items: mergedItems,
          subtotal,
          discountAmount: discount,
          discountReason: payload.discountReason ?? existing.discountReason,
          taxAmount,
          serviceChargeAmount,
          totalAmount,
          notes:
            payload.notes?.trim()
              ? existing.notes
                ? `${existing.notes} | ${payload.notes.trim()}`
                : payload.notes.trim()
              : existing.notes,
          kotPrintCount: nextBatch,
          status: existing.status === 'Ready' ? 'Preparing' : existing.status,
          updatedAt: now,
        };

        tx.set(orderRef, updatedOrder);

        // Incremental KOT ticket with ONLY newly added items
        const kotRef = db.collection('kot_tickets').doc();
        const kotTicket: KotTicket = {
          id: kotRef.id,
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          customerId: existing.customerId,
          batchNumber: nextBatch,
          source: 'manual_pos',
          customerName: existing.customerName,
          customerPhone: existing.customerPhone,
          orderType: existing.orderType,
          tableNumber: existing.tableNumber,
          items: newLineItems,
          notes: payload.notes?.trim(),
          status: 'Accepted',
          createdAt: now,
          updatedAt: now,
        };
        tx.set(kotRef, kotTicket);

        return { order: updatedOrder, kotTicket };
      }

      // CREATE NEW MANUAL ORDER
      if (payload.orderType === 'dine_in' && payload.tableNumber?.trim()) {
        const activeSnap = await db
          .collection('orders')
          .where('tableNumber', '==', payload.tableNumber.trim())
          .get();
        const existingActive = activeSnap.docs
          .map((d) => d.data() as CafeOrder)
          .find(
            (o) =>
              o.orderType === 'dine_in' &&
              o.status !== 'Cancelled' &&
              !o.tableReleasedAt &&
              !(o.status === 'Completed' && o.paymentStatus !== 'unpaid')
          );
        if (existingActive) {
          throw new AuthError(
            `${payload.tableNumber} already has an active order (${existingActive.orderNumber}). Open it to add more items.`,
            409
          );
        }
      }

      const discount = Math.min(addedSubtotal, round2(payload.discountAmount || 0));
      const taxableBase = Math.max(0, round2(addedSubtotal - discount));
      const taxAmount = round2((taxableBase * taxPct) / 100);
      const serviceChargeAmount = round2((taxableBase * servicePct) / 100);
      const totalAmount = round2(
        taxableBase + taxAmount + serviceChargeAmount + packagingFlat
      );

      const orderRef = db.collection('orders').doc();
      const orderNumber = generateShortCode('PC', 5);

      const newOrder: CafeOrder = {
        id: orderRef.id,
        orderNumber,
        customerId: ctx.uid,
        customerName:
          payload.customerName?.trim() ||
          (payload.orderType === 'dine_in'
            ? `${payload.tableNumber || 'Dine-In'} Guest`
            : 'Walk-in Guest'),
        customerEmail: '',
        customerPhone: payload.customerPhone?.trim() || '',
        orderType: payload.orderType,
        ...(payload.tableNumber?.trim()
          ? { tableNumber: payload.tableNumber.trim() }
          : {}),
        tableVerifiedByQr: false,
        ...(payload.notes?.trim() ? { notes: payload.notes.trim() } : {}),
        items: newLineItems,
        subtotal: addedSubtotal,
        discountAmount: discount,
        ...(payload.discountReason?.trim()
          ? { discountReason: payload.discountReason.trim() }
          : {}),
        taxPercentage: taxPct,
        taxAmount,
        serviceChargePercentage: servicePct,
        serviceChargeAmount,
        packagingChargeAmount: packagingFlat,
        totalAmount,
        status: 'Accepted',
        source: 'manual_pos',
        paymentStatus: 'unpaid',
        guestCount: payload.guestCount,
        staffUid: ctx.uid,
        staffName: ctx.user.displayName,
        kotPrintCount: 1,
        billPrintCount: 0,
        posMode: settings.posMode || 'native',
        idempotencyKey: payload.idempotencyKey,
        statusHistory: [
          {
            status: 'Accepted',
            changedAt: now,
            changedByUid: ctx.uid,
            changedByName: ctx.user.displayName,
            reason: 'Created via Manual POS',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      tx.set(orderRef, newOrder);

      // Matching KOT ticket using orderRef.id (same convention as online orders)
      const kotRef = db.collection('kot_tickets').doc(orderRef.id);
      const kotTicket: KotTicket = {
        id: kotRef.id,
        orderId: newOrder.id,
        orderNumber: newOrder.orderNumber,
        customerId: newOrder.customerId,
        batchNumber: 1,
        source: 'manual_pos',
        customerName: newOrder.customerName,
        customerPhone: newOrder.customerPhone,
        orderType: newOrder.orderType,
        tableNumber: newOrder.tableNumber,
        items: newLineItems,
        notes: newOrder.notes,
        status: 'Accepted',
        createdAt: now,
        updatedAt: now,
      };
      tx.set(kotRef, kotTicket);

      return { order: newOrder, kotTicket };
    });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: payload.mode === 'append' ? 'pos_order_appended' : 'pos_order_created',
      targetType: 'orders',
      targetId: result.order.id,
      details: `${result.order.orderNumber} (${result.order.tableNumber || 'Takeaway'}) ₹${result.order.totalAmount}`,
    });

    return NextResponse.json(result, { status: payload.mode === 'append' ? 200 : 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
