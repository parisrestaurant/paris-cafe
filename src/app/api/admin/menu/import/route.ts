import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  requireRole,
  writeAuditLog,
} from '@/lib/server/auth';
import { MenuCategory, MenuItem } from '@/types';

const CustomizationOptionSchema = z.object({
  id: z.string().min(1).optional(),
  label: z.string().min(1),
  priceDelta: z.number().min(0).default(0),
  petpoojaAddonId: z.string().max(120).optional(),
});

const CustomizationGroupSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  required: z.boolean().default(false),
  maxSelect: z.number().int().min(1).default(1),
  options: z.array(CustomizationOptionSchema).default([]),
});

const ImportCategorySchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1).max(60),
  slug: z.string().min(1).max(60).optional(),
  description: z.string().max(240).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const ImportItemSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1).max(100),
  categoryId: z.string().min(1).optional(),
  categoryName: z.string().min(1).max(60).optional(),
  category: z.string().min(1).max(60).optional(),
  description: z.string().max(400).optional(),
  price: z.number().min(1).max(50000),
  imageUrl: z.string().optional(),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  isSoldOut: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isSpecial: z.boolean().optional(),
  offerBadge: z.string().max(40).optional(),
  customizations: z.array(CustomizationGroupSchema).optional(),
  petpoojaItemId: z.string().max(120).optional(),
  petpoojaVariationId: z.string().max(120).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const ImportPayloadSchema = z.object({
  mode: z.enum(['upsert', 'add_only']).default('upsert'),
  categories: z.array(ImportCategorySchema).optional(),
  items: z.array(ImportItemSchema).min(1, 'JSON must include at least 1 menu item.'),
});

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const rawBody = (await request.json()) as unknown;

    const normalizedInput = Array.isArray(rawBody)
      ? { mode: 'upsert', items: rawBody }
      : rawBody;

    const parsed = ImportPayloadSchema.safeParse(normalizedInput);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const pathStr = firstIssue?.path?.length
        ? `${firstIssue.path.join('.')}: `
        : '';
      throw new AuthError(
        `${pathStr}${firstIssue?.message || 'Invalid JSON structure'}`,
        400
      );
    }

    const { mode, categories: inputCategories, items: inputItems } = parsed.data;
    const db = getAdminDb();
    const now = new Date().toISOString();

    const [existingCatsSnap, existingItemsSnap] = await Promise.all([
      db.collection('menu_categories').get(),
      db.collection('menu_items').get(),
    ]);

    const catsById = new Map<string, MenuCategory>();
    const catsBySlug = new Map<string, MenuCategory>();
    const catsByName = new Map<string, MenuCategory>();
    let maxCatSort = 0;

    for (const d of existingCatsSnap.docs) {
      const c = d.data() as MenuCategory;
      catsById.set(c.id, c);
      catsBySlug.set((c.slug || toSlug(c.name)).toLowerCase(), c);
      catsByName.set(c.name.trim().toLowerCase(), c);
      if ((c.sortOrder || 0) > maxCatSort) maxCatSort = c.sortOrder || 0;
    }

    const itemsById = new Map<string, MenuItem>();
    const itemsByName = new Map<string, MenuItem>();
    let maxItemSort = 0;

    for (const d of existingItemsSnap.docs) {
      const it = d.data() as MenuItem;
      itemsById.set(it.id, it);
      itemsByName.set(it.name.trim().toLowerCase(), it);
      if ((it.sortOrder || 0) > maxItemSort) maxItemSort = it.sortOrder || 0;
    }

    const writes: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }> = [];
    let categoriesCreated = 0;
    let categoriesUpdated = 0;

    // 1. Upsert explicitly provided categories
    if (inputCategories && inputCategories.length > 0) {
      for (const rawCat of inputCategories) {
        const slug = rawCat.slug ? toSlug(rawCat.slug) : toSlug(rawCat.name);
        const existing =
          (rawCat.id && catsById.get(rawCat.id)) ||
          catsBySlug.get(slug) ||
          catsByName.get(rawCat.name.trim().toLowerCase());

        if (existing) {
          if (mode === 'upsert') {
            const updated: MenuCategory = {
              ...existing,
              name: rawCat.name.trim(),
              slug: slug || existing.slug,
              description: rawCat.description ?? existing.description,
              sortOrder: rawCat.sortOrder ?? existing.sortOrder,
              isActive: rawCat.isActive ?? existing.isActive,
              updatedAt: now,
            };
            writes.push({
              ref: db.collection('menu_categories').doc(existing.id),
              data: updated as unknown as Record<string, unknown>,
            });
            catsById.set(existing.id, updated);
            catsBySlug.set(updated.slug.toLowerCase(), updated);
            catsByName.set(updated.name.trim().toLowerCase(), updated);
            categoriesUpdated += 1;
          }
        } else {
          const ref = rawCat.id
            ? db.collection('menu_categories').doc(rawCat.id)
            : db.collection('menu_categories').doc();
          maxCatSort += 1;
          const doc: MenuCategory = {
            id: ref.id,
            name: rawCat.name.trim(),
            slug: slug || ref.id,
            description: (rawCat.description || '').trim(),
            sortOrder: rawCat.sortOrder ?? maxCatSort,
            isActive: rawCat.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          writes.push({ ref, data: doc as unknown as Record<string, unknown> });
          catsById.set(doc.id, doc);
          catsBySlug.set(doc.slug.toLowerCase(), doc);
          catsByName.set(doc.name.trim().toLowerCase(), doc);
          categoriesCreated += 1;
        }
      }
    }

    const resolveCategory = (rawItem: z.infer<typeof ImportItemSchema>): MenuCategory => {
      const catLabel = (rawItem.categoryName || rawItem.category || '').trim();
      const byId = rawItem.categoryId ? catsById.get(rawItem.categoryId) : undefined;
      if (byId) return byId;

      const bySlug =
        (catLabel && catsBySlug.get(toSlug(catLabel))) ||
        (rawItem.categoryId && catsBySlug.get(toSlug(rawItem.categoryId)));
      if (bySlug) return bySlug;

      const byName = catLabel ? catsByName.get(catLabel.toLowerCase()) : undefined;
      if (byName) return byName;

      // Auto-create category if not found
      const nameToUse = catLabel || rawItem.categoryId || 'Menu';
      const slug = toSlug(nameToUse) || 'menu';
      const ref = db.collection('menu_categories').doc();
      maxCatSort += 1;
      const newCat: MenuCategory = {
        id: ref.id,
        name: nameToUse,
        slug,
        description: '',
        sortOrder: maxCatSort,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      writes.push({ ref, data: newCat as unknown as Record<string, unknown> });
      catsById.set(newCat.id, newCat);
      catsBySlug.set(slug, newCat);
      catsByName.set(nameToUse.toLowerCase(), newCat);
      categoriesCreated += 1;
      return newCat;
    };

    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const rawItem of inputItems) {
      const existing =
        (rawItem.id && itemsById.get(rawItem.id)) ||
        itemsByName.get(rawItem.name.trim().toLowerCase());

      if (existing && mode === 'add_only') {
        skipped += 1;
        continue;
      }

      const category = resolveCategory(rawItem);
      const customizations = rawItem.customizations
        ? rawItem.customizations.map((g, gIdx) => ({
            id: g.id || `${toSlug(g.name) || 'group'}-${gIdx + 1}`,
            name: g.name.trim(),
            required: g.required ?? false,
            maxSelect: g.maxSelect ?? 1,
            options: g.options.map((opt, oIdx) => ({
              id: opt.id || `${toSlug(opt.label) || 'opt'}-${oIdx + 1}`,
              label: opt.label.trim(),
              priceDelta: opt.priceDelta ?? 0,
              ...(opt.petpoojaAddonId ? { petpoojaAddonId: opt.petpoojaAddonId } : {}),
            })),
          }))
        : undefined;

      if (existing) {
        const merged: MenuItem = {
          ...existing,
          categoryId: category.id,
          categoryName: category.name,
          name: rawItem.name.trim(),
          description: rawItem.description ?? existing.description,
          price: rawItem.price,
          imageUrl: rawItem.imageUrl ?? existing.imageUrl,
          isVeg: rawItem.isVeg ?? existing.isVeg,
          isAvailable: rawItem.isAvailable ?? existing.isAvailable,
          isSoldOut: rawItem.isSoldOut ?? existing.isSoldOut,
          isFeatured: rawItem.isFeatured ?? existing.isFeatured,
          isSpecial: rawItem.isSpecial ?? existing.isSpecial,
          offerBadge: rawItem.offerBadge ?? existing.offerBadge,
          customizations: customizations ?? existing.customizations ?? [],
          petpoojaItemId: rawItem.petpoojaItemId ?? existing.petpoojaItemId,
          petpoojaVariationId:
            rawItem.petpoojaVariationId ?? existing.petpoojaVariationId,
          sortOrder: rawItem.sortOrder ?? existing.sortOrder,
          updatedAt: now,
        };
        writes.push({
          ref: db.collection('menu_items').doc(existing.id),
          data: merged as unknown as Record<string, unknown>,
        });
        itemsById.set(existing.id, merged);
        itemsByName.set(merged.name.trim().toLowerCase(), merged);
        updated += 1;
      } else {
        const ref = rawItem.id
          ? db.collection('menu_items').doc(rawItem.id)
          : db.collection('menu_items').doc();
        maxItemSort += 1;
        const doc: MenuItem = {
          id: ref.id,
          categoryId: category.id,
          categoryName: category.name,
          name: rawItem.name.trim(),
          description: (rawItem.description || '').trim(),
          price: rawItem.price,
          imageUrl: rawItem.imageUrl ?? '',
          isVeg: rawItem.isVeg ?? true,
          isAvailable: rawItem.isAvailable ?? true,
          isSoldOut: rawItem.isSoldOut ?? false,
          isFeatured: rawItem.isFeatured ?? false,
          isSpecial: rawItem.isSpecial ?? false,
          offerBadge: (rawItem.offerBadge || '').trim(),
          customizations: customizations || [],
          ...(rawItem.petpoojaItemId ? { petpoojaItemId: rawItem.petpoojaItemId } : {}),
          ...(rawItem.petpoojaVariationId
            ? { petpoojaVariationId: rawItem.petpoojaVariationId }
            : {}),
          sortOrder: rawItem.sortOrder ?? maxItemSort,
          createdAt: now,
          updatedAt: now,
        };
        writes.push({ ref, data: doc as unknown as Record<string, unknown> });
        itemsById.set(doc.id, doc);
        itemsByName.set(doc.name.trim().toLowerCase(), doc);
        created += 1;
      }
    }

    // Commit in safe Firestore batch chunks (max 500 ops per batch)
    const CHUNK_SIZE = 400;
    for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
      const batch = db.batch();
      for (const w of writes.slice(i, i + CHUNK_SIZE)) {
        batch.set(w.ref, w.data);
      }
      await batch.commit();
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'menu_json_imported',
      targetType: 'menu_items',
      targetId: 'bulk-import',
      details: `JSON import (${mode}): ${created} added, ${updated} updated, ${skipped} skipped, ${categoriesCreated} categories created.`,
    });

    return NextResponse.json({
      ok: true,
      created,
      updated,
      skipped,
      categoriesCreated,
      categoriesUpdated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
