'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  FileJson,
  Plus,
  Trash2,
  Upload,
  Loader2,
  X,
} from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { useDialog } from '@/components/ConfirmDialog';
import { MenuCategory, MenuItem } from '@/types';
import { formatINR } from '@/lib/utils';
import { MenuCategoryPlaceholder } from '@/components/MenuCategoryPlaceholder';

export function MenuAdminTab() {
  const { categories, items, refreshCatalog } = useCatalog();
  const { getToken } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useDialog();

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [busyCatId, setBusyCatId] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [unsavedUploads, setUnsavedUploads] = useState<string[]>([]);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importMode, setImportMode] = useState<'upsert' | 'add_only'>('upsert');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const importPreview = useMemo(() => {
    const raw = importText.trim();
    if (!raw) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        parseError: 'Invalid JSON syntax. Check commas, quotes, and brackets.',
        rows: [],
        addCount: 0,
        updateCount: 0,
        skipCount: 0,
        invalidCount: 0,
        newCategories: [] as string[],
      };
    }

    const rawItems = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { items?: unknown }).items)
      ? ((parsed as { items: unknown[] }).items)
      : null;

    if (!rawItems) {
      return {
        parseError:
          'JSON must be an array of items or an object containing an "items" array.',
        rows: [],
        addCount: 0,
        updateCount: 0,
        skipCount: 0,
        invalidCount: 0,
        newCategories: [] as string[],
      };
    }

    const existingCatNames = new Set(
      categories.map((c) => c.name.trim().toLowerCase())
    );
    const existingCatIds = new Set(categories.map((c) => c.id));
    const existingCatSlugs = new Set(categories.map((c) => (c.slug || '').toLowerCase()));
    const explicitCats = Array.isArray((parsed as { categories?: unknown }).categories)
      ? ((parsed as { categories: Array<{ name?: string; slug?: string }> }).categories)
      : [];

    const newCatNames = new Set<string>();
    const slugify = (v: string) =>
      v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    for (const c of explicitCats) {
      const nm = (c?.name || '').trim();
      if (!nm) continue;
      const sl = c?.slug ? slugify(c.slug) : slugify(nm);
      if (!existingCatNames.has(nm.toLowerCase()) && !existingCatSlugs.has(sl)) {
        newCatNames.add(nm);
      }
    }

    const existingById = new Map(items.map((it) => [it.id, it]));
    const existingByName = new Map(
      items.map((it) => [it.name.trim().toLowerCase(), it])
    );

    const rows = rawItems.map((entry, idx) => {
      const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<
        string,
        unknown
      >;
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const priceNum = Number(obj.price);
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const categoryLabel =
        (typeof obj.categoryName === 'string' && obj.categoryName.trim()) ||
        (typeof obj.category === 'string' && obj.category.trim()) ||
        (typeof obj.categoryId === 'string' && obj.categoryId.trim()) ||
        'Menu';
      const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
      const isVeg = typeof obj.isVeg === 'boolean' ? obj.isVeg : true;
      const customizationCount = Array.isArray(obj.customizations)
        ? obj.customizations.length
        : 0;

      const rowError = !name
        ? 'Missing "name"'
        : !Number.isFinite(priceNum) || priceNum < 1
        ? 'Price must be ≥ 1'
        : null;

      const existing =
        (id && existingById.get(id)) ||
        (name && existingByName.get(name.toLowerCase())) ||
        undefined;

      let action: 'add' | 'update' | 'skip' | 'invalid' = 'add';
      if (rowError) {
        action = 'invalid';
      } else if (existing) {
        action = importMode === 'add_only' ? 'skip' : 'update';
      }

      const catKey = categoryLabel.toLowerCase();
      const catSlug = slugify(categoryLabel);
      const isNewCategory =
        !rowError &&
        !existingCatIds.has(categoryLabel) &&
        !existingCatNames.has(catKey) &&
        !existingCatSlugs.has(catSlug);
      if (isNewCategory) {
        newCatNames.add(categoryLabel);
      }

      return {
        idx,
        name: name || `Row ${idx + 1}`,
        price: Number.isFinite(priceNum) ? priceNum : 0,
        oldPrice: existing?.price,
        categoryLabel,
        isNewCategory,
        imageUrl,
        isVeg,
        customizationCount,
        action,
        rowError,
      };
    });

    const addCount = rows.filter((r) => r.action === 'add').length;
    const updateCount = rows.filter((r) => r.action === 'update').length;
    const skipCount = rows.filter((r) => r.action === 'skip').length;
    const invalidCount = rows.filter((r) => r.action === 'invalid').length;

    return {
      parseError: null as string | null,
      rows,
      addCount,
      updateCount,
      skipCount,
      invalidCount,
      newCategories: Array.from(newCatNames),
    };
  }, [importText, importMode, categories, items]);

  const handleDownloadSampleJson = () => {
    const sample = {
      categories: [
        {
          name: 'Beverages',
          slug: 'beverages',
          description: 'Single-origin Coorg coffee & cold brews',
          isActive: true,
        },
      ],
      items: [
        {
          name: 'Coorg Estate Cappuccino',
          categoryName: 'Beverages',
          description: 'Rich double espresso with velvety steamed milk.',
          price: 170,
          imageUrl: '/images/coorg-cappuccino.jpg',
          isVeg: true,
          isAvailable: true,
          isSoldOut: false,
          isFeatured: true,
          isSpecial: false,
          offerBadge: 'Bestseller',
          customizations: [
            {
              name: 'Milk Choice',
              required: false,
              maxSelect: 1,
              options: [
                { label: 'Regular Milk', priceDelta: 0 },
                { label: 'Oat Milk', priceDelta: 45 },
              ],
            },
          ],
        },
      ],
    };
    const blob = new Blob([JSON.stringify(sample, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paris-cafe-menu-sample.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleJsonFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      JSON.parse(text);
      setImportText(text);
    } catch {
      setImportError('Selected file is not valid JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportSubmit = async () => {
    setImportError(null);
    if (!importText.trim()) {
      setImportError('Upload a .json file or paste JSON first.');
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(importText);
    } catch {
      setImportError('Invalid JSON syntax. Please check commas, quotes, and brackets.');
      return;
    }

    const payload = Array.isArray(parsedJson)
      ? { mode: importMode, items: parsedJson }
      : { ...(parsedJson as Record<string, unknown>), mode: importMode };

    setImporting(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/menu/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');

      await refreshCatalog();
      showToast(
        `Imported: ${data.created} added, ${data.updated} updated${
          data.skipped ? `, ${data.skipped} skipped` : ''
        }`,
        'success'
      );
      setImportOpen(false);
      setImportText('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import JSON');
    } finally {
      setImporting(false);
    }
  };

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCat(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/menu', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entity: 'category',
          data: {
            name: catName.trim(),
            description: catDesc.trim(),
            sortOrder: sortedCategories.length + 1,
            isActive: true,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCatName('');
      setCatDesc('');
      await refreshCatalog();
      showToast('Category added', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add category', 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleMoveCategory = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length || busyCatId) return;
    const movingCat = sortedCategories[index];
    setBusyCatId(movingCat.id);
    try {
      const copy = [...sortedCategories];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);

      const order = copy.map((c, idx) => ({ id: c.id, sortOrder: idx + 1 }));
      const token = await getToken();
      const res = await fetch('/api/admin/menu', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ entity: 'reorder_categories', data: { order } }),
      });
      if (res.ok) {
        await refreshCatalog();
        showToast('Category order saved', 'success');
      } else {
        showToast('Failed to reorder categories', 'error');
      }
    } finally {
      setBusyCatId(null);
    }
  };

  const handleToggleCategoryActive = async (cat: MenuCategory) => {
    if (busyCatId) return;
    setBusyCatId(cat.id);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/menu', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entity: 'category',
          id: cat.id,
          data: { isActive: !cat.isActive },
        }),
      });
      if (!res.ok) {
        showToast('Failed to update category', 'error');
        return;
      }
      await refreshCatalog();
      showToast(`${cat.name} updated`, 'success');
    } finally {
      setBusyCatId(null);
    }
  };

  const handleDeleteCategory = async (cat: MenuCategory) => {
    if (busyCatId) return;
    const ok = await confirm({
      title: 'Delete Category?',
      message: `Delete category "${cat.name}" from your menu?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    setBusyCatId(cat.id);
    try {
      const token = await getToken();
      const res = await fetch(`/api/admin/menu?entity=category&id=${cat.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showToast('Failed to delete category', 'error');
        return;
      }
      await refreshCatalog();
      showToast(`Deleted category ${cat.name}`, 'info');
    } finally {
      setBusyCatId(null);
    }
  };

  const cleanupUnsavedUrls = async (urls: string[]) => {
    if (urls.length === 0) return;
    try {
      const token = await getToken();
      if (!token) return;
      await Promise.all(
        urls.map((u) =>
          fetch('/api/admin/upload', {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ url: u }),
          }).catch(() => {})
        )
      );
    } catch {
      // best-effort orphan cleanup
    }
  };

  const openNewItem = () => {
    setUploadError(null);
    setUnsavedUploads([]);
    setEditingItem({
      categoryId: sortedCategories[0]?.id || '',
      name: '',
      description: '',
      price: 180,
      imageUrl: '/images/coorg-cappuccino.jpg',
      isVeg: true,
      isAvailable: true,
      isSoldOut: false,
      isFeatured: false,
      isSpecial: false,
      offerBadge: '',
      customizations: [],
      sortOrder: items.length + 1,
    });
  };

  const handleUploadImage = async (file: File) => {
    setUploadError(null);
    if (file.size > 5 * 1024 * 1024) {
      const msg = `Image is ${(file.size / (1024 * 1024)).toFixed(1)} MB — maximum allowed is 5 MB.`;
      setUploadError(msg);
      showToast(msg, 'error');
      return;
    }

    setUploadingImg(true);
    try {
      const token = await getToken();
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'menu');
      const currentImg = editingItem?.imageUrl || '';
      if (currentImg && unsavedUploads.includes(currentImg)) {
        fd.append('discardUnsavedUrl', currentImg);
      }

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setUnsavedUploads((prev) => [
        ...prev.filter((u) => u !== currentImg),
        data.url,
      ]);
      setEditingItem((prev) => (prev ? { ...prev, imageUrl: data.url } : prev));
      showToast(
        data.storage === 'r2'
          ? 'Image uploaded to Cloudflare R2'
          : 'Image uploaded to Firebase Storage',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setUploadError(msg);
      showToast(msg, 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleCancelEdit = async () => {
    const toDelete = [...unsavedUploads];
    setUnsavedUploads([]);
    setUploadError(null);
    setEditingItem(null);
    await cleanupUnsavedUrls(toDelete);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingItem(true);
    try {
      const token = await getToken();
      const isEdit = Boolean(editingItem.id);
      const res = await fetch('/api/admin/menu', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          isEdit
            ? { entity: 'item', id: editingItem.id, data: editingItem }
            : { entity: 'item', data: editingItem }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const finalUrl = editingItem.imageUrl || '';
      const unusedTempUrls = unsavedUploads.filter((u) => u !== finalUrl);
      setUnsavedUploads([]);
      setUploadError(null);
      setEditingItem(null);
      await cleanupUnsavedUrls(unusedTempUrls);
      await refreshCatalog();
      showToast(isEdit ? 'Menu item updated' : 'Menu item added', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const quickToggleItem = async (item: MenuItem, patch: Partial<MenuItem>) => {
    if (busyItemId) return;
    setBusyItemId(item.id);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/menu', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ entity: 'item', id: item.id, data: patch }),
      });
      if (res.ok) {
        await refreshCatalog();
        showToast(`Updated ${item.name}`, 'success');
      } else {
        showToast(`Failed to update ${item.name}`, 'error');
      }
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (busyItemId) return;
    const ok = await confirm({
      title: 'Delete Menu Dish?',
      message: `Delete "${item.name}" from the menu? This cannot be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    setBusyItemId(item.id);
    try {
      const token = await getToken();
      const res = await fetch(`/api/admin/menu?entity=item&id=${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showToast(`Failed to remove ${item.name}`, 'error');
        return;
      }
      await refreshCatalog();
      showToast(`Removed ${item.name}`, 'info');
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Categories Section */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-5 overflow-hidden">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
            Menu Categories &amp; Order
          </h2>
          <p className="text-xs text-[#6A4B42]">
            Reorder or toggle categories displayed on the customer menu
          </p>
        </div>

        <form onSubmit={handleCreateCategory} className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Category name (e.g. Pastries)"
            className="w-full min-w-0 rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
            placeholder="Short description"
            className="w-full min-w-0 rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={savingCat}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {savingCat ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Plus className="w-4 h-4 shrink-0" />
            )}
            {savingCat ? 'Adding...' : 'Add Category'}
          </button>
        </form>

        <div className="divide-y divide-[#8C5214]/12">
          {sortedCategories.map((cat, idx) => (
            <div
              key={cat.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#2B0E12] break-words">
                  {cat.name}
                </p>
                {cat.description && (
                  <p className="text-xs text-[#6A4B42] line-clamp-2 break-words">
                    {cat.description}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMoveCategory(idx, -1)}
                  disabled={idx === 0 || busyCatId !== null}
                  className="rounded-lg border border-[#8C5214]/20 p-1.5 disabled:opacity-40"
                  aria-label="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveCategory(idx, 1)}
                  disabled={idx === sortedCategories.length - 1 || busyCatId !== null}
                  className="rounded-lg border border-[#8C5214]/20 p-1.5 disabled:opacity-40"
                  aria-label="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busyCatId !== null}
                  onClick={() => handleToggleCategoryActive(cat)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-60 ${
                    cat.isActive
                      ? 'bg-[#B16A10]/20 text-[#45030D]'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {busyCatId === cat.id && <Loader2 className="w-3 h-3 animate-spin" />}
                  {cat.isActive ? 'Visible' : 'Hidden'}
                </button>
                <button
                  type="button"
                  disabled={busyCatId !== null}
                  onClick={() => handleDeleteCategory(cat)}
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                  aria-label="Delete category"
                >
                  {busyCatId === cat.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Menu Items Section */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Menu Dishes &amp; Availability ({items.length})
            </h2>
            <p className="text-xs text-[#6A4B42]">
              Edit prices, mark sold out, feature dishes, or set Today&apos;s Specials
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setImportError(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#45030D]/25 bg-white px-4 py-2.5 text-xs font-semibold text-[#45030D] hover:bg-[#F5DFC2]"
            >
              <FileJson className="w-4 h-4" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={openNewItem}
              className="inline-flex items-center gap-2 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB]"
            >
              <Plus className="w-4 h-4" />
              Add New Dish
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#8C5214]/18 bg-[#F5DFC2]/45 p-3 sm:p-4 flex gap-3 min-w-0"
            >
              {item.imageUrl?.trim() ? (
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl object-cover shrink-0 bg-[#EAD0AE]"
                />
              ) : (
                <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden shrink-0">
                  <MenuCategoryPlaceholder categoryName={item.categoryName} compact />
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#2B0E12] truncate">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#6A4B42]">
                      {item.categoryName} · {formatINR(item.price)} ·{' '}
                      {item.isVeg ? 'Veg' : 'Non-Veg'}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadError(null);
                        setUnsavedUploads([]);
                        setEditingItem(item);
                      }}
                      className="rounded-lg p-1.5 text-[#45030D] hover:bg-white"
                      aria-label="Edit item"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyItemId === item.id}
                      onClick={() => handleDeleteItem(item)}
                      className="rounded-lg p-1.5 text-red-600 hover:bg-white disabled:opacity-40"
                      aria-label="Delete item"
                    >
                      {busyItemId === item.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {busyItemId === item.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
                  )}
                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() =>
                      quickToggleItem(item, { isAvailable: !item.isAvailable })
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold disabled:opacity-50 ${
                      item.isAvailable
                        ? 'bg-[#45030D] text-white'
                        : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {item.isAvailable ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() => quickToggleItem(item, { isSoldOut: !item.isSoldOut })}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold disabled:opacity-50 ${
                      item.isSoldOut
                        ? 'bg-red-600 text-white'
                        : 'bg-white border border-[#8C5214]/20 text-[#6A4B42]'
                    }`}
                  >
                    {item.isSoldOut ? 'Sold Out' : 'In Stock'}
                  </button>
                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() => quickToggleItem(item, { isFeatured: !item.isFeatured })}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold disabled:opacity-50 ${
                      item.isFeatured
                        ? 'bg-[#8C5214] text-white'
                        : 'bg-white border border-[#8C5214]/20 text-[#6A4B42]'
                    }`}
                  >
                    Featured
                  </button>
                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() => quickToggleItem(item, { isSpecial: !item.isSpecial })}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold disabled:opacity-50 ${
                      item.isSpecial
                        ? 'bg-amber-600 text-white'
                        : 'bg-white border border-[#8C5214]/20 text-[#6A4B42]'
                    }`}
                  >
                    Special
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Edit / Create Dish Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/50 p-4">
          <form
            onSubmit={handleSaveItem}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-3xl font-semibold text-[#2B0E12]">
              {editingItem.id ? 'Edit Menu Dish' : 'Add Menu Dish'}
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                  Dish Name
                </label>
                <input
                  type="text"
                  required
                  value={editingItem.name || ''}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, name: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                  Category
                </label>
                <select
                  value={editingItem.categoryId || ''}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, categoryId: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
                >
                  {sortedCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={editingItem.description || ''}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, description: e.target.value })
                }
                className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                  Price (INR ₹)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editingItem.price ?? 0}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, price: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                  Special Offer Badge (Optional)
                </label>
                <input
                  type="text"
                  value={editingItem.offerBadge || ''}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, offerBadge: e.target.value })
                  }
                  placeholder="e.g. Chef's Pick, 10% Off"
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/35 p-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8C5214] mb-1">
                  Petpooja Item ID (Optional POS Mapping)
                </label>
                <input
                  type="text"
                  value={editingItem.petpoojaItemId || ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      petpoojaItemId: e.target.value,
                    })
                  }
                  placeholder="e.g. 104258"
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#8C5214] mb-1">
                  Petpooja Variation ID (Optional)
                </label>
                <input
                  type="text"
                  value={editingItem.petpoojaVariationId || ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      petpoojaVariationId: e.target.value,
                    })
                  }
                  placeholder="Optional variation ID"
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#8C5214]">
                Dish Image URL or Upload (Max 5 MB · JPG, PNG, WebP, AVIF)
              </label>
              <div className="flex items-center gap-2.5">
                {editingItem.imageUrl && (
                  <img
                    src={editingItem.imageUrl}
                    alt="Dish preview"
                    className="h-11 w-11 rounded-xl object-cover border border-[#8C5214]/20 bg-[#EAD0AE] shrink-0"
                  />
                )}
                <input
                  type="text"
                  value={editingItem.imageUrl || ''}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, imageUrl: e.target.value })
                  }
                  className="flex-1 min-w-0 rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
                />
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#45030D] bg-[#F5DFC2] px-3.5 py-2 text-xs font-semibold text-[#45030D] cursor-pointer shrink-0">
                  {uploadingImg ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {uploadingImg ? 'Uploading...' : 'Upload'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={uploadingImg}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleUploadImage(f);
                    }}
                  />
                </label>
                {editingItem.imageUrl &&
                  editingItem.imageUrl !== '/images/coorg-cappuccino.jpg' && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingItem({
                          ...editingItem,
                          imageUrl: '/images/coorg-cappuccino.jpg',
                        })
                      }
                      className="rounded-xl border border-[#8C5214]/25 px-2.5 py-2 text-[11px] font-semibold text-[#6A4B42] hover:bg-[#F5DFC2] shrink-0"
                    >
                      Reset
                    </button>
                  )}
              </div>
              {uploadError && (
                <p className="text-[11px] font-medium text-red-700">{uploadError}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isVeg)}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, isVeg: e.target.checked })
                  }
                />
                Vegetarian
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isAvailable)}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, isAvailable: e.target.checked })
                  }
                />
                Enabled
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isSoldOut)}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, isSoldOut: e.target.checked })
                  }
                />
                Sold Out
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isFeatured)}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, isFeatured: e.target.checked })
                  }
                />
                Featured on Homepage
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isSpecial)}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, isSpecial: e.target.checked })
                  }
                />
                Today&apos;s Special
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#8C5214]/15">
              <button
                type="button"
                disabled={savingItem || uploadingImg}
                onClick={handleCancelEdit}
                className="rounded-full px-4 py-2 text-xs font-semibold text-[#6A4B42] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-6 py-2.5 text-xs font-semibold text-[#FCF5EB]"
              >
                {savingItem && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Dish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk JSON Menu Import Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/55 backdrop-blur-xs p-4"
          onClick={() => !importing && setImportOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Import Menu JSON"
            className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#8C5214]/15 px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <FileJson className="w-5 h-5 text-[#45030D] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-semibold text-[#2B0E12] leading-tight">
                    Import Menu JSON
                  </h3>
                  <p className="text-[11px] text-[#6A4B42]">
                    Bulk add new dishes or update existing prices, descriptions, &amp; options
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2] shrink-0"
                aria-label="Close import modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]">
                    <Upload className="w-3.5 h-3.5" />
                    Choose .json File
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleJsonFilePick}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleDownloadSampleJson}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-white px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
                  >
                    <Download className="w-3.5 h-3.5 text-[#45030D]" />
                    Sample JSON
                  </button>
                </div>

                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'upsert' | 'add_only')}
                  className="rounded-full border border-[#8C5214]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#2B0E12]"
                >
                  <option value="upsert">Update existing &amp; add new</option>
                  <option value="add_only">Add new only (skip matches)</option>
                </select>
              </div>

              <textarea
                rows={importPreview && !importPreview.parseError ? 5 : 8}
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  setImportError(null);
                }}
                placeholder='Paste JSON array [ { "name": "...", "price": 170, "categoryName": "Beverages" } ] or { "categories": [...], "items": [...] }'
                className="w-full rounded-2xl border border-[#8C5214]/25 bg-white p-3.5 font-mono text-xs text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
              />

              {/* Live Preview Before Import */}
              {importPreview?.parseError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {importPreview.parseError}
                </p>
              )}

              {importPreview && !importPreview.parseError && (
                <div className="space-y-2.5 rounded-2xl border border-[#8C5214]/20 bg-white/80 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#45030D]">
                      Preview ({importPreview.rows.length} item
                      {importPreview.rows.length === 1 ? '' : 's'})
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      {importPreview.addCount > 0 && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                          +{importPreview.addCount} New
                        </span>
                      )}
                      {importPreview.updateCount > 0 && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                          {importPreview.updateCount} Update
                        </span>
                      )}
                      {importPreview.skipCount > 0 && (
                        <span className="rounded-full bg-[#EAD0AE] px-2.5 py-0.5 text-[#6A4B42]">
                          {importPreview.skipCount} Skip
                        </span>
                      )}
                      {importPreview.invalidCount > 0 && (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-red-700">
                          {importPreview.invalidCount} Invalid
                        </span>
                      )}
                      {importPreview.newCategories.length > 0 && (
                        <span className="rounded-full bg-[#45030D]/10 px-2.5 py-0.5 text-[#45030D]">
                          +{importPreview.newCategories.length} New Cat
                        </span>
                      )}
                    </div>
                  </div>

                  {importPreview.newCategories.length > 0 && (
                    <p className="text-[11px] text-[#6A4B42]">
                      New categories to create:{' '}
                      <strong className="text-[#2B0E12]">
                        {importPreview.newCategories.join(', ')}
                      </strong>
                    </p>
                  )}

                  <div className="max-h-60 overflow-y-auto divide-y divide-[#8C5214]/10 rounded-xl border border-[#8C5214]/12 bg-[#FCF5EB]">
                    {importPreview.rows.map((row) => (
                      <div
                        key={`${row.idx}-${row.name}`}
                        className={`flex items-center gap-2.5 p-2.5 text-xs ${
                          row.action === 'invalid' ? 'bg-red-50/70' : ''
                        }`}
                      >
                        <div className="h-10 w-10 rounded-lg overflow-hidden shrink-0 bg-[#EAD0AE]">
                          {row.imageUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={row.imageUrl}
                              alt={row.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <MenuCategoryPlaceholder
                              categoryName={row.categoryLabel}
                              compact
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`inline-block h-2 w-2 rounded-full shrink-0 ${
                                row.isVeg ? 'bg-emerald-700' : 'bg-amber-800'
                              }`}
                            />
                            <p className="font-semibold text-[#2B0E12] truncate">
                              {row.name}
                            </p>
                          </div>
                          <p className="text-[11px] text-[#6A4B42] truncate">
                            {row.categoryLabel}
                            {row.isNewCategory ? ' (new)' : ''}
                            {row.customizationCount > 0
                              ? ` · ${row.customizationCount} option group${
                                  row.customizationCount === 1 ? '' : 's'
                                }`
                              : ''}
                            {row.rowError ? ` · ${row.rowError}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] font-semibold text-[#2B0E12]">
                            {row.action === 'update' &&
                            row.oldPrice !== undefined &&
                            row.oldPrice !== row.price ? (
                              <span>
                                <span className="line-through text-[#6A4B42] mr-1">
                                  {formatINR(row.oldPrice)}
                                </span>
                                {formatINR(row.price)}
                              </span>
                            ) : row.price > 0 ? (
                              formatINR(row.price)
                            ) : (
                              '—'
                            )}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              row.action === 'add'
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.action === 'update'
                                ? 'bg-amber-100 text-amber-900'
                                : row.action === 'skip'
                                ? 'bg-[#EAD0AE] text-[#6A4B42]'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {row.action}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/45 p-3 text-[11px] text-[#4A322C] space-y-1">
                <p className="font-semibold text-[#2B0E12]">Required fields per item:</p>
                <p>
                  <code className="rounded bg-white px-1 py-0.5">name</code> (string) and{' '}
                  <code className="rounded bg-white px-1 py-0.5">price</code> (number ≥ 1).
                  Matching existing items works by{' '}
                  <code className="rounded bg-white px-1 py-0.5">id</code> or case-insensitive{' '}
                  <code className="rounded bg-white px-1 py-0.5">name</code>. Missing categories are auto-created from{' '}
                  <code className="rounded bg-white px-1 py-0.5">categoryName</code>.
                </p>
              </div>

              {importError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {importError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#8C5214]/15 px-5 py-3.5 bg-[#F5DFC2]/30">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-[#6A4B42] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  importing ||
                  !importPreview ||
                  Boolean(importPreview.parseError) ||
                  importPreview.invalidCount > 0 ||
                  importPreview.addCount + importPreview.updateCount === 0
                }
                onClick={handleImportSubmit}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-6 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] disabled:opacity-50"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {importing
                  ? 'Importing...'
                  : importPreview &&
                    !importPreview.parseError &&
                    importPreview.addCount + importPreview.updateCount > 0
                  ? `Import ${importPreview.addCount + importPreview.updateCount} Item${
                      importPreview.addCount + importPreview.updateCount === 1 ? '' : 's'
                    }`
                  : 'Import Menu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
