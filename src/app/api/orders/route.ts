import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  checkRateLimit,
  handleApiError,
  verifyRequestAuth,
  writeAuditLog,
} from '@/lib/server/auth';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import { addNotificationInTx } from '@/lib/server/notifications';
import {
  CafeOrder,
  CafeSettings,
  CafeTable,
  KotTicket,
  MenuItem,
  OrderLineItem,
  SelectedCustomization,
} from '@/types';
import { generateShortCode, isAdminRole } from '@/lib/utils';
import { getPetpoojaConfig, pushOrderToPetpooja } from '@/lib/server/petpooja';

const OrderItemInputSchema = z.object({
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

const CreateOrderSchema = z.object({
  orderType: z.enum(['dine_in', 'takeaway']),
  tableNumber: z.string().max(30).optional(),
  tableToken: z.string().max(80).optional(),
  notes: z.string().max(400).optional(),
  idempotencyKey: z.string().min(8).max(120),
  items: z.array(OrderItemInputSchema).min(1).max(40),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);
    const scope = request.nextUrl.searchParams.get('scope');
    const db = getAdminDb();

    if (
      scope === 'all' &&
      ['super_admin', 'admin', 'kitchen_staff'].includes(ctx.user.role)
    ) {
      const snap = await db
        .collection('orders')
        .orderBy('createdAt', 'desc')
        .limit(150)
        .get();
      return NextResponse.json({ orders: snap.docs.map((d) => d.data()) });
    }

    const snap = await db
      .collection('orders')
      .where('customerId', '==', ctx.uid)
      .get();

    const orders = snap.docs
      .map((d) => d.data() as CafeOrder)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 50);

    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);

    if (isAdminRole(ctx.user.role)) {
      throw new AuthError(
        'Order placement is disabled for administrator accounts. Please use a customer account to place orders.',
        403
      );
    }

    if (!ctx.user.phoneNumber) {
      throw new AuthError(
        'Please enter your mobile number before placing an order.',
        403
      );
    }

    const rl = checkRateLimit(`create-order:${ctx.uid}`, 8, 60_000);
    if (!rl.allowed) {
      throw new AuthError(
        `Please wait ${rl.retryAfterSeconds}s before placing another order.`,
        429
      );
    }

    const body = await request.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid order payload', 400);
    }

    const payload = parsed.data;
    const db = getAdminDb();

    // Prevent duplicate submissions with same idempotencyKey
    const existingOrderQuery = await db
      .collection('orders')
      .where('customerId', '==', ctx.uid)
      .where('idempotencyKey', '==', payload.idempotencyKey)
      .limit(1)
      .get();

    if (!existingOrderQuery.empty) {
      return NextResponse.json({
        order: existingOrderQuery.docs[0].data(),
        deduplicated: true,
      });
    }

    const now = new Date().toISOString();
    const menuItemMap = new Map<string, MenuItem>();

    const createdOrder = await db.runTransaction(async (tx) => {
      const settingsSnap = await tx.get(db.collection('cafe_settings').doc('main'));
      const settings = settingsSnap.exists
        ? (settingsSnap.data() as CafeSettings)
        : DEFAULT_CAFE_SETTINGS;

      if (!settings.orderingEnabled || !settings.menuAvailable) {
        throw new AuthError(
          settings.orderingPausedMessage?.trim() ||
            'Online ordering is currently paused at Paris Cafe. Please check with our counter staff.',
          400
        );
      }

      const itemRefs = payload.items.map((i) => db.collection('menu_items').doc(i.menuItemId));
      const itemSnaps = await tx.getAll(...itemRefs);

      const lineItems: OrderLineItem[] = [];
      let subtotal = 0;

      for (let idx = 0; idx < payload.items.length; idx++) {
        const input = payload.items[idx];
        const snap = itemSnaps[idx];
        if (!snap.exists) {
          throw new AuthError('One or more selected menu items could not be found.', 400);
        }
        const menuItem = snap.data() as MenuItem;
        menuItemMap.set(menuItem.id, menuItem);
        if (!menuItem.isAvailable || menuItem.isSoldOut) {
          throw new AuthError(
            `${menuItem.name} is currently unavailable or sold out.`,
            400
          );
        }

        const resolvedCustomizations: SelectedCustomization[] = [];
        let customizationTotal = 0;

        for (const group of menuItem.customizations || []) {
          const chosenForGroup = input.selectedCustomizations.filter(
            (c) => c.groupId === group.id
          );
          if (group.required && chosenForGroup.length === 0) {
            throw new AuthError(
              `Please select a required option for ${group.name} on ${menuItem.name}.`,
              400
            );
          }
          if (chosenForGroup.length > group.maxSelect) {
            throw new AuthError(
              `Too many options selected for ${group.name} on ${menuItem.name}.`,
              400
            );
          }
          for (const chosen of chosenForGroup) {
            const option = group.options.find((o) => o.id === chosen.optionId);
            if (!option) {
              throw new AuthError(`Invalid customization option on ${menuItem.name}.`, 400);
            }
            customizationTotal += option.priceDelta;
            resolvedCustomizations.push({
              groupId: group.id,
              groupName: group.name,
              optionId: option.id,
              optionLabel: option.label,
              priceDelta: option.priceDelta,
            });
          }
        }

        const unitTotal = menuItem.price + customizationTotal;
        const lineTotal = Math.round(unitTotal * input.quantity * 100) / 100;
        subtotal += lineTotal;

        lineItems.push({
          menuItemId: menuItem.id,
          name: menuItem.name,
          imageUrl: menuItem.imageUrl,
          isVeg: menuItem.isVeg,
          quantity: input.quantity,
          unitPrice: menuItem.price,
          customizationTotal,
          lineTotal,
          selectedCustomizations: resolvedCustomizations,
          notes: input.notes?.trim() || undefined,
        });
      }

      subtotal = Math.round(subtotal * 100) / 100;
      const taxAmount = Math.round(subtotal * (settings.taxPercentage / 100) * 100) / 100;
      const serviceChargeAmount =
        Math.round(subtotal * (settings.serviceChargePercentage / 100) * 100) / 100;
      const packagingChargeAmount =
        payload.orderType === 'takeaway' ? settings.packagingChargeFlat : 0;
      const totalAmount =
        Math.round(
          (subtotal + taxAmount + serviceChargeAmount + packagingChargeAmount) * 100
        ) / 100;

      const orderRef = db.collection('orders').doc();
      const kotRef = db.collection('kot_tickets').doc(orderRef.id);
      const orderNumber = generateShortCode('PC', 5);
      const initialStatus = settings.kotAutoAccept ? 'Accepted' : 'Received';

      // Require a valid active table QR token for dine-in orders
      let resolvedTableNumber: string | undefined;
      let tableVerifiedByQr: boolean | undefined;
      if (payload.orderType === 'dine_in') {
        const tokenCode = payload.tableToken?.trim();
        if (!tokenCode) {
          throw new AuthError(
            'Table number is not scanned. Please scan your table QR code before ordering.',
            400
          );
        }
        const tableSnap = await tx.get(
          db
            .collection('cafe_tables')
            .where('qrCodeToken', '==', tokenCode)
            .where('isActive', '==', true)
            .limit(1)
        );
        if (tableSnap.empty) {
          throw new AuthError(
            'Scanned table QR code is invalid or inactive. Please scan a valid table QR.',
            400
          );
        }
        const tbl = tableSnap.docs[0].data() as CafeTable;
        resolvedTableNumber = tbl.tableNumber;
        tableVerifiedByQr = true;
      }

      const posMode = settings.posMode || 'native';
      const initialSyncStatus = posMode === 'petpooja' ? 'pending' : 'not_applicable';

      const order: CafeOrder = {
        id: orderRef.id,
        orderNumber,
        customerId: ctx.uid,
        customerName: ctx.user.displayName,
        customerEmail: ctx.user.email,
        customerPhone: ctx.user.phoneNumber!,
        orderType: payload.orderType,
        tableNumber: resolvedTableNumber,
        tableVerifiedByQr,
        notes: payload.notes?.trim() || undefined,
        items: lineItems,
        subtotal,
        taxPercentage: settings.taxPercentage,
        taxAmount,
        serviceChargePercentage: settings.serviceChargePercentage,
        serviceChargeAmount,
        packagingChargeAmount,
        totalAmount,
        status: initialStatus,
        posMode,
        petpoojaSyncStatus: initialSyncStatus,
        idempotencyKey: payload.idempotencyKey,
        statusHistory: [
          {
            status: initialStatus,
            changedAt: now,
            changedByUid: ctx.uid,
            changedByName: ctx.user.displayName,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      const kotTicket: KotTicket = {
        id: kotRef.id,
        orderId: orderRef.id,
        orderNumber,
        customerId: ctx.uid,
        customerName: ctx.user.displayName,
        customerPhone: ctx.user.phoneNumber!,
        orderType: payload.orderType,
        tableNumber: order.tableNumber,
        tableVerifiedByQr: order.tableVerifiedByQr,
        notes: order.notes,
        items: lineItems,
        status: initialStatus,
        posMode,
        petpoojaSyncStatus: initialSyncStatus,
        createdAt: now,
        updatedAt: now,
        acceptedAt: initialStatus === 'Accepted' ? now : undefined,
      };

      tx.set(orderRef, order);
      tx.set(kotRef, kotTicket);

      for (let i = 0; i < lineItems.length; i++) {
        const line = lineItems[i];
        const oiRef = db.collection('order_items').doc();
        tx.set(oiRef, {
          id: oiRef.id,
          orderId: orderRef.id,
          customerId: ctx.uid,
          ...line,
          createdAt: now,
        });
      }

      const notifRef = db.collection('notifications').doc();
      tx.set(notifRef, {
        id: notifRef.id,
        targetRole: 'kitchen_staff',
        type: 'order_status',
        title: `New KOT ${orderNumber}`,
        message: `${ctx.user.displayName} placed a ${
          payload.orderType === 'dine_in' ? 'Dine-In' : 'Takeaway'
        } order (${lineItems.reduce((s, x) => s + x.quantity, 0)} items)`,
        orderId: orderRef.id,
        href: '/kot',
        readBy: [],
        createdAt: now,
      });

      addNotificationInTx(tx, {
        userId: ctx.uid,
        type: 'order_status',
        title: `Order ${orderNumber} Sent to Kitchen`,
        message: 'Your order is in the kitchen queue. We will alert you when it is ready.',
        orderId: orderRef.id,
        href: `/orders/${orderRef.id}`,
        createdAt: now,
      });

      return order;
    });

    let finalOrder = createdOrder;

    // Push order to Petpooja middleware when POS mode is set to 'petpooja'
    if (createdOrder.posMode === 'petpooja') {
      const ppConfig = await getPetpoojaConfig();
      const pushRes = await pushOrderToPetpooja(createdOrder, ppConfig, menuItemMap);
      const syncNow = new Date().toISOString();

      const syncPatch = {
        petpoojaSyncStatus: pushRes.ok ? ('synced' as const) : ('failed' as const),
        ...(pushRes.petpoojaOrderId ? { petpoojaOrderId: pushRes.petpoojaOrderId } : {}),
        ...(pushRes.ok ? { petpoojaSyncedAt: syncNow } : { petpoojaSyncError: pushRes.error || 'Sync failed' }),
        updatedAt: syncNow,
      };

      await Promise.all([
        db.collection('orders').doc(createdOrder.id).set(syncPatch, { merge: true }),
        db.collection('kot_tickets').doc(createdOrder.id).set(syncPatch, { merge: true }),
      ]);

      finalOrder = { ...createdOrder, ...syncPatch };

      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: pushRes.ok ? 'petpooja_order_pushed' : 'petpooja_order_failed',
        targetType: 'orders',
        targetId: createdOrder.id,
        details: pushRes.ok
          ? `Pushed ${createdOrder.orderNumber} to Petpooja (${pushRes.petpoojaOrderId})`
          : `Petpooja push failed for ${createdOrder.orderNumber}: ${pushRes.error}`,
      });
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'order_created',
      targetType: 'orders',
      targetId: createdOrder.id,
      details: `Order ${createdOrder.orderNumber} placed for ₹${createdOrder.totalAmount} [${
        createdOrder.posMode || 'native'
      }]`,
    });

    return NextResponse.json({ order: finalOrder }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
