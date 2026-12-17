import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { cleanupReplacedAssetIfUnused } from '@/lib/server/r2';
import { MenuCategory, MenuItem } from '@/types';

const CategorySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(60),
  slug: z.string().min(1).max(60).optional(),
  description: z.string().max(240).default(''),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

const CustomizationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  required: z.boolean().default(false),
  maxSelect: z.number().int().min(1).default(1),
  options: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      priceDelta: z.number().min(0),
      petpoojaAddonId: z.string().max(120).optional(),
    })
  ),
});

const MenuItemSchema = z.object({
  id: z.string().optional(),
  categoryId: z.string().min(1),
  categoryName: z.string().optional(),
  name: z.string().min(1).max(100),
  description: z.string().max(400).default(''),
  price: z.number().min(1).max(50000),
  imageUrl: z.string().min(1).default('/images/coorg-cappuccino.jpg'),
  isVeg: z.boolean().default(true),
  isAvailable: z.boolean().default(true),
  isSoldOut: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isSpecial: z.boolean().default(false),
  offerBadge: z.string().max(40).default(''),
  customizations: z.array(CustomizationSchema).default([]),
  petpoojaItemId: z.string().max(120).optional(),
  petpoojaVariationId: z.string().max(120).optional(),
  sortOrder: z.number().int().min(0).default(0),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json();
    const { entity } = body as { entity?: 'category' | 'item' };
    const db = getAdminDb();
    const now = new Date().toISOString();

    if (entity === 'category') {
      const parsed = CategorySchema.safeParse(body.data);
      if (!parsed.success) {
        throw new AuthError(parsed.error.issues[0]?.message || 'Invalid category data', 400);
      }
      const ref = parsed.data.id
        ? db.collection('menu_categories').doc(parsed.data.id)
        : db.collection('menu_categories').doc();
      const slug =
        parsed.data.slug ||
        parsed.data.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      const doc: MenuCategory = {
        id: ref.id,
        name: parsed.data.name.trim(),
        slug,
        description: parsed.data.description.trim(),
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
        createdAt: now,
        updatedAt: now,
      };
      await ref.set(doc);
      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'category_created',
        targetType: 'menu_categories',
        targetId: ref.id,
        details: `Created category "${doc.name}"`,
      });
      return NextResponse.json({ category: doc }, { status: 201 });
    }

    const parsed = MenuItemSchema.safeParse(body.data);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid menu item data', 400);
    }

    const catSnap = await db
      .collection('menu_categories')
      .doc(parsed.data.categoryId)
      .get();
    const categoryName = catSnap.exists
      ? (catSnap.data() as MenuCategory).name
      : parsed.data.categoryName || 'Menu';

    const ref = parsed.data.id
      ? db.collection('menu_items').doc(parsed.data.id)
      : db.collection('menu_items').doc();
    const doc: MenuItem = {
      ...parsed.data,
      id: ref.id,
      categoryName,
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(doc);

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'menu_item_created',
      targetType: 'menu_items',
      targetId: ref.id,
      details: `Created menu item "${doc.name}" (₹${doc.price})`,
    });

    return NextResponse.json({ item: doc }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json();
    const { entity, id, data } = body as {
      entity: 'category' | 'item' | 'reorder_categories';
      id?: string;
      data: Record<string, unknown>;
    };
    const db = getAdminDb();
    const now = new Date().toISOString();

    if (entity === 'reorder_categories') {
      const order = (data.order as Array<{ id: string; sortOrder: number }>) || [];
      const batch = db.batch();
      for (const entry of order) {
        batch.update(db.collection('menu_categories').doc(entry.id), {
          sortOrder: entry.sortOrder,
          updatedAt: now,
        });
      }
      await batch.commit();
      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'categories_reordered',
        targetType: 'menu_categories',
        targetId: 'batch',
        details: `Reordered ${order.length} menu categories`,
      });
      return NextResponse.json({ ok: true });
    }

    if (!id) throw new AuthError('Document id is required.', 400);

    if (entity === 'category') {
      const ref = db.collection('menu_categories').doc(id);
      const snap = await ref.get();
      if (!snap.exists) throw new AuthError('Category not found.', 404);
      await ref.update({ ...data, updatedAt: now });
      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'category_updated',
        targetType: 'menu_categories',
        targetId: id,
        details: `Updated category ${String(data.name || id)}`,
      });
      return NextResponse.json({ category: (await ref.get()).data() });
    }

    const ref = db.collection('menu_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new AuthError('Menu item not found.', 404);
    const existingItem = snap.data() as MenuItem;

    const updatePayload: Record<string, unknown> = { ...data, updatedAt: now };
    if (typeof data.categoryId === 'string') {
      const catSnap = await db.collection('menu_categories').doc(data.categoryId).get();
      if (catSnap.exists) {
        updatePayload.categoryName = (catSnap.data() as MenuCategory).name;
      }
    }

    await ref.update(updatePayload);
    const updated = (await ref.get()).data() as MenuItem;

    if (
      typeof updatePayload.imageUrl === 'string' &&
      existingItem.imageUrl &&
      existingItem.imageUrl !== updatePayload.imageUrl
    ) {
      await cleanupReplacedAssetIfUnused(
        existingItem.imageUrl,
        updatePayload.imageUrl
      ).catch(() => {});
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'menu_item_updated',
      targetType: 'menu_items',
      targetId: id,
      details: `Updated "${updated.name}"`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const entity = request.nextUrl.searchParams.get('entity');
    const id = request.nextUrl.searchParams.get('id');
    if (!id || !entity) throw new AuthError('entity and id query params are required.', 400);

    const db = getAdminDb();
    const collectionName = entity === 'category' ? 'menu_categories' : 'menu_items';
    const docRef = db.collection(collectionName).doc(id);
    const existingSnap = await docRef.get();
    const oldImageUrl =
      entity !== 'category' && existingSnap.exists
        ? (existingSnap.data() as MenuItem).imageUrl
        : undefined;

    await docRef.delete();

    if (oldImageUrl) {
      await cleanupReplacedAssetIfUnused(oldImageUrl, undefined).catch(() => {});
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: `${entity}_deleted`,
      targetType: collectionName,
      targetId: id,
      details: `Deleted ${entity} ${id}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
