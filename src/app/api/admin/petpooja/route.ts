import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  requireRole,
  verifyRequestAuth,
  writeAuditLog,
} from '@/lib/server/auth';
import {
  fetchPetpoojaMenu,
  getPetpoojaConfig,
  isPetpoojaConfigured,
  maskSecret,
  pushOrderToPetpooja,
} from '@/lib/server/petpooja';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import { CafeOrder, CafeSettings, MenuCategory, MenuItem, PetpoojaConfig } from '@/types';

const UpdatePetpoojaSchema = z.object({
  posMode: z.enum(['native', 'petpooja']).optional(),
  environment: z.enum(['sandbox', 'production']).optional(),
  apiBaseUrl: z.string().trim().url().optional(),
  restID: z.string().trim().max(120).optional(),
  appKey: z.string().trim().max(200).optional(),
  appSecret: z.string().trim().max(200).optional(),
  accessToken: z.string().trim().max(300).optional(),
  webhookSecret: z.string().trim().max(120).optional(),
  muteNativeKotRingWhenPetpooja: z.boolean().optional(),
});

function buildSafeResponse(config: PetpoojaConfig, posMode: 'native' | 'petpooja') {
  return {
    posMode,
    config: {
      enabled: posMode === 'petpooja',
      environment: config.environment,
      apiBaseUrl: config.apiBaseUrl,
      restID: config.restID,
      appKey: config.appKey,
      appSecretMasked: maskSecret(config.appSecret),
      accessTokenMasked: maskSecret(config.accessToken),
      webhookSecret: config.webhookSecret,
      hasAppSecret: Boolean(config.appSecret),
      hasAccessToken: Boolean(config.accessToken),
      configured: isPetpoojaConfigured(config),
      muteNativeKotRingWhenPetpooja: config.muteNativeKotRingWhenPetpooja,
      updatedAt: config.updatedAt,
    },
  };
}

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    const db = getAdminDb();
    const [config, settingsSnap] = await Promise.all([
      getPetpoojaConfig(),
      db.collection('cafe_settings').doc('main').get(),
    ]);
    const settings = settingsSnap.exists
      ? (settingsSnap.data() as CafeSettings)
      : DEFAULT_CAFE_SETTINGS;
    return NextResponse.json(buildSafeResponse(config, settings.posMode || 'native'));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json().catch(() => null);
    const parsed = UpdatePetpoojaSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid Petpooja settings', 400);
    }

    const db = getAdminDb();
    const existing = await getPetpoojaConfig();
    const settingsSnap = await db.collection('cafe_settings').doc('main').get();
    const currentMode: 'native' | 'petpooja' = settingsSnap.exists
      ? (settingsSnap.data() as CafeSettings).posMode || 'native'
      : 'native';

    const data = parsed.data;
    const now = new Date().toISOString();
    const nextMode = data.posMode ?? currentMode;

    const cleanSecret = (incoming: string | undefined, fallback: string) => {
      if (incoming === undefined) return fallback;
      const trimmed = incoming.trim();
      if (!trimmed || trimmed.startsWith('••')) return fallback;
      return trimmed;
    };

    const nextConfig: PetpoojaConfig = {
      ...existing,
      enabled: nextMode === 'petpooja',
      environment: data.environment ?? existing.environment,
      apiBaseUrl: data.apiBaseUrl ?? existing.apiBaseUrl,
      restID: data.restID ?? existing.restID,
      appKey: data.appKey ?? existing.appKey,
      appSecret: cleanSecret(data.appSecret, existing.appSecret),
      accessToken: cleanSecret(data.accessToken, existing.accessToken),
      webhookSecret: cleanSecret(data.webhookSecret, existing.webhookSecret),
      muteNativeKotRingWhenPetpooja:
        data.muteNativeKotRingWhenPetpooja ?? existing.muteNativeKotRingWhenPetpooja,
      updatedAt: now,
    };

    await Promise.all([
      db.collection('integrations').doc('petpooja').set(nextConfig, { merge: true }),
      db
        .collection('cafe_settings')
        .doc('main')
        .set(
          {
            posMode: nextMode,
            muteNativeKotRingWhenPetpooja: nextConfig.muteNativeKotRingWhenPetpooja,
            updatedAt: now,
          },
          { merge: true }
        ),
    ]);

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'petpooja_settings_updated',
      targetType: 'integrations',
      targetId: 'petpooja',
      details: `POS mode set to "${nextMode}" (${nextConfig.environment})`,
    });

    return NextResponse.json(buildSafeResponse(nextConfig, nextMode));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await verifyRequestAuth(request);
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'test_connection' | 'sync_menu' | 'retry_order';
      orderId?: string;
    };

    const action = body.action || 'test_connection';
    const isAdmin = ['super_admin', 'admin'].includes(ctx.user.role);
    const isKitchen = ctx.user.role === 'kitchen_staff';

    if (action === 'retry_order') {
      if (!isAdmin && !isKitchen) {
        throw new AuthError('Permission denied.', 403);
      }
      if (!body.orderId) {
        throw new AuthError('orderId is required.', 400);
      }

      const db = getAdminDb();
      const [config, orderSnap, itemsSnap] = await Promise.all([
        getPetpoojaConfig(),
        db.collection('orders').doc(body.orderId).get(),
        db.collection('menu_items').get(),
      ]);

      if (!orderSnap.exists) {
        throw new AuthError('Order not found.', 404);
      }

      const order = orderSnap.data() as CafeOrder;
      const menuMap = new Map(itemsSnap.docs.map((d) => [d.id, d.data() as MenuItem]));
      const pushRes = await pushOrderToPetpooja(order, config, menuMap);
      const now = new Date().toISOString();

      const updateFields = {
        petpoojaSyncStatus: pushRes.ok ? ('synced' as const) : ('failed' as const),
        ...(pushRes.petpoojaOrderId ? { petpoojaOrderId: pushRes.petpoojaOrderId } : {}),
        petpoojaSyncError: pushRes.ok ? '' : pushRes.error || 'Sync failed',
        ...(pushRes.ok ? { petpoojaSyncedAt: now } : {}),
        updatedAt: now,
      };

      await Promise.all([
        db.collection('orders').doc(order.id).set(updateFields, { merge: true }),
        db.collection('kot_tickets').doc(order.id).set(updateFields, { merge: true }),
      ]);

      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: pushRes.ok ? 'petpooja_order_synced' : 'petpooja_order_sync_failed',
        targetType: 'orders',
        targetId: order.id,
        details: pushRes.ok
          ? `Retried and synced ${order.orderNumber} to Petpooja`
          : `Petpooja retry failed for ${order.orderNumber}: ${pushRes.error}`,
      });

      if (!pushRes.ok) {
        return NextResponse.json(
          { ok: false, error: pushRes.error },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        petpoojaOrderId: pushRes.petpoojaOrderId,
      });
    }

    if (!isAdmin) {
      throw new AuthError('Only Administrators can test or sync Petpooja.', 403);
    }

    const config = await getPetpoojaConfig();
    const menuRes = await fetchPetpoojaMenu(config);
    if (!menuRes.ok || !menuRes.data) {
      return NextResponse.json(
        {
          ok: false,
          error: menuRes.error || 'Failed to connect to Petpooja.',
        },
        { status: 502 }
      );
    }

    const rawCategories = Array.isArray(menuRes.data.categories)
      ? (menuRes.data.categories as Array<Record<string, unknown>>)
      : [];
    const rawItems = Array.isArray(menuRes.data.items)
      ? (menuRes.data.items as Array<Record<string, unknown>>)
      : [];

    if (action === 'test_connection') {
      return NextResponse.json({
        ok: true,
        categoriesCount: rawCategories.length,
        itemsCount: rawItems.length,
        message: `Connected to Petpooja (${rawCategories.length} categories, ${rawItems.length} items detected).`,
      });
    }

    // action === 'sync_menu': Match or upsert Petpooja menu items & IDs cleanly
    const db = getAdminDb();
    const now = new Date().toISOString();
    const [existingCatsSnap, existingItemsSnap] = await Promise.all([
      db.collection('menu_categories').get(),
      db.collection('menu_items').get(),
    ]);

    const existingCats = existingCatsSnap.docs.map((d) => d.data() as MenuCategory);
    const existingItems = existingItemsSnap.docs.map((d) => d.data() as MenuItem);

    const catByName = new Map(existingCats.map((c) => [c.name.trim().toLowerCase(), c]));
    let matchedCount = 0;
    let createdCount = 0;

    for (let i = 0; i < rawCategories.length; i++) {
      const c = rawCategories[i];
      const name = String(c.categoryname || c.name || '').trim();
      if (!name) continue;
      if (!catByName.has(name.toLowerCase())) {
        const ref = db.collection('menu_categories').doc();
        const catDoc: MenuCategory = {
          id: ref.id,
          name,
          slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description: '',
          sortOrder: existingCats.length + catByName.size + 1,
          isActive: String(c.active ?? '1') !== '0',
          createdAt: now,
          updatedAt: now,
        };
        await ref.set(catDoc);
        catByName.set(name.toLowerCase(), catDoc);
      }
    }

    for (let i = 0; i < rawItems.length; i++) {
      const raw = rawItems[i];
      const ppId = String(raw.itemid || raw.item_id || raw.id || '').trim();
      const name = String(raw.itemname || raw.item_name || raw.name || '').trim();
      const price = Number(raw.price ?? 0);
      if (!ppId || !name || !Number.isFinite(price) || price <= 0) continue;

      const match =
        existingItems.find((m) => m.petpoojaItemId === ppId) ||
        existingItems.find((m) => m.name.trim().toLowerCase() === name.toLowerCase());

      if (match) {
        matchedCount += 1;
        await db
          .collection('menu_items')
          .doc(match.id)
          .set(
            {
              petpoojaItemId: ppId,
              price,
              isSoldOut: String(raw.in_stock ?? '1') === '0',
              isAvailable: String(raw.active ?? '1') !== '0',
              updatedAt: now,
            },
            { merge: true }
          );
      } else {
        createdCount += 1;
        const catNameRaw = String(raw.categoryname || raw.category_name || 'Menu').trim();
        const cat =
          catByName.get(catNameRaw.toLowerCase()) || Array.from(catByName.values())[0];
        const ref = db.collection('menu_items').doc();
        const newDoc: MenuItem = {
          id: ref.id,
          categoryId: cat?.id || 'cat-snacks',
          categoryName: cat?.name || catNameRaw,
          name,
          description: String(raw.itemdescription || raw.description || '').trim(),
          price,
          imageUrl: String(raw.item_image_url || '/images/coorg-cappuccino.jpg'),
          isVeg: String(raw.item_attributeid || '').toLowerCase() !== '2',
          isAvailable: String(raw.active ?? '1') !== '0',
          isSoldOut: String(raw.in_stock ?? '1') === '0',
          isFeatured: false,
          isSpecial: false,
          offerBadge: '',
          customizations: [],
          petpoojaItemId: ppId,
          sortOrder: existingItems.length + createdCount,
          createdAt: now,
          updatedAt: now,
        };
        await ref.set(newDoc);
      }
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'petpooja_menu_synced',
      targetType: 'menu_items',
      targetId: 'petpooja',
      details: `Synced menu from Petpooja: ${matchedCount} updated/mapped, ${createdCount} added`,
    });

    return NextResponse.json({
      ok: true,
      matchedCount,
      createdCount,
      message: `Menu synced from Petpooja (${matchedCount} mapped/updated, ${createdCount} newly added).`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
