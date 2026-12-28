'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { ExternalLink, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { CafeOffer, CafeSettings } from '@/types';
import { PrinterSettingsCard } from '@/components/admin/PrinterSettingsCard';
import { formatOperatingHoursRange, from12hParts, to12hParts } from '@/lib/utils';

function TimePicker12h({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next24h: string) => void;
}) {
  const { hour, minute, period } = to12hParts(value);
  const minuteOptions = Array.from(new Set([0, 15, 30, 45, minute])).sort((a, b) => a - b);

  return (
    <div>
      <label className="block text-xs font-semibold text-[#8C5214] mb-1">
        {label}
      </label>
      <div className="grid grid-cols-3 gap-1.5">
        <select
          aria-label={`${label} hour`}
          value={hour}
          onChange={(e) => onChange(from12hParts(Number(e.target.value), minute, period))}
          className="rounded-xl border border-[#8C5214]/25 bg-white px-2 py-2 text-sm text-[#2B0E12]"
        >
          {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} minute`}
          value={minute}
          onChange={(e) => onChange(from12hParts(hour, Number(e.target.value), period))}
          className="rounded-xl border border-[#8C5214]/25 bg-white px-2 py-2 text-sm text-[#2B0E12]"
        >
          {minuteOptions.map((m) => (
            <option key={m} value={m}>
              {String(m).padStart(2, '0')}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} AM or PM`}
          value={period}
          onChange={(e) =>
            onChange(from12hParts(hour, minute, e.target.value as 'AM' | 'PM'))
          }
          className="rounded-xl border border-[#8C5214]/25 bg-white px-2 py-2 text-sm font-semibold text-[#45030D]"
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </div>
  );
}
import { PetpoojaIntegrationCard } from './PetpoojaIntegrationCard';
import { R2StorageManagerCard } from './R2StorageManagerCard';

export function SettingsAdminTab() {
  const { settings, refreshCatalog } = useCatalog();
  const { getToken } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState<CafeSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [togglingKey, setTogglingKey] = useState<'orderingEnabled' | 'menuAvailable' | null>(null);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [heroUploadError, setHeroUploadError] = useState<string | null>(null);
  const [unsavedHeroUploads, setUnsavedHeroUploads] = useState<string[]>([]);

  const handleInstantToggle = async (key: 'orderingEnabled' | 'menuAvailable') => {
    if (togglingKey) return;
    const nextValue = !form[key];
    setTogglingKey(key);
    setForm((prev) => ({ ...prev, [key]: nextValue }));
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ [key]: nextValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save toggle');
      await refreshCatalog();
      if (key === 'orderingEnabled') {
        showToast(
          nextValue
            ? 'Online ordering is now LIVE for customers'
            : 'Online ordering is now PAUSED',
          'success'
        );
      } else {
        showToast(
          nextValue ? 'Digital menu is now visible' : 'Digital menu is now hidden',
          'success'
        );
      }
    } catch (err) {
      setForm((prev) => ({ ...prev, [key]: !nextValue }));
      showToast(err instanceof Error ? err.message : 'Failed to update setting', 'error');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleHeroUpload = async (file: File) => {
    setHeroUploadError(null);
    if (file.size > 5 * 1024 * 1024) {
      const msg = `Hero image is ${(file.size / (1024 * 1024)).toFixed(1)} MB — max allowed is 5 MB.`;
      setHeroUploadError(msg);
      showToast(msg, 'error');
      return;
    }

    setUploadingHero(true);
    try {
      const token = await getToken();
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'branding');
      if (form.heroImageUrl && unsavedHeroUploads.includes(form.heroImageUrl)) {
        fd.append('discardUnsavedUrl', form.heroImageUrl);
      }

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setUnsavedHeroUploads((prev) => [
        ...prev.filter((u) => u !== form.heroImageUrl),
        data.url,
      ]);
      setForm((prev) => ({ ...prev, heroImageUrl: data.url }));
      showToast(
        data.storage === 'r2'
          ? 'Hero image uploaded to Cloudflare R2'
          : 'Hero image uploaded to Firebase Storage',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setHeroUploadError(msg);
      showToast(msg, 'error');
    } finally {
      setUploadingHero(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const unusedTemp = unsavedHeroUploads.filter((u) => u !== form.heroImageUrl);
      setUnsavedHeroUploads([]);
      if (unusedTemp.length > 0 && token) {
        await Promise.all(
          unusedTemp.map((u) =>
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
      }

      await refreshCatalog();
      showToast('All website & cafe settings saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addOffer = () => {
    const next: CafeOffer = {
      id: `offer-${Date.now()}`,
      title: 'New Cafe Offer',
      description: 'Describe this seasonal offer...',
      badge: 'Limited Time',
      isActive: true,
    };
    setForm((prev) => ({ ...prev, offers: [...(prev.offers || []), next] }));
  };

  const updateOffer = (idx: number, patch: Partial<CafeOffer>) => {
    setForm((prev) => {
      const copy = [...(prev.offers || [])];
      copy[idx] = { ...copy[idx], ...patch };
      return { ...prev, offers: copy };
    });
  };

  const removeOffer = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      offers: (prev.offers || []).filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-6">
      <PetpoojaIntegrationCard />
      <R2StorageManagerCard />
      <form onSubmit={handleSave} className="space-y-6">
      {/* Branding & Hero Content */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
          Branding, Contact &amp; Homepage Content
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Business Name
            </label>
            <input
              type="text"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Contact Phone
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Address
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Landmark
            </label>
            <input
              type="text"
              value={form.landmark}
              onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Instagram Handle
            </label>
            <input
              type="text"
              value={form.instagramHandle}
              onChange={(e) => setForm({ ...form, instagramHandle: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Instagram URL
            </label>
            <input
              type="url"
              value={form.instagramUrl}
              onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Google Maps Directions URL
            </label>
            <input
              type="url"
              value={form.googleMapsUrl}
              onChange={(e) => setForm({ ...form, googleMapsUrl: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-[#8C5214]">
              Hero Interior Image URL or Upload (Max 5 MB · JPG, PNG, WebP, AVIF)
            </label>
            <div className="flex items-center gap-2.5">
              {form.heroImageUrl && (
                <img
                  src={form.heroImageUrl}
                  alt="Hero preview"
                  className="h-11 w-14 rounded-xl object-cover border border-[#8C5214]/20 bg-[#EAD0AE] shrink-0"
                />
              )}
              <input
                type="text"
                value={form.heroImageUrl}
                onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })}
                className="flex-1 min-w-0 rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
              />
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#45030D] bg-[#F5DFC2] px-3.5 py-2 text-xs font-semibold text-[#45030D] cursor-pointer shrink-0">
                {uploadingHero ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                {uploadingHero ? 'Uploading...' : 'Upload Hero'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={uploadingHero}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleHeroUpload(f);
                  }}
                />
              </label>
              {form.heroImageUrl &&
                form.heroImageUrl !== '/images/paris-cafe-interior.png' && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, heroImageUrl: '/images/paris-cafe-interior.png' })
                    }
                    className="rounded-xl border border-[#8C5214]/25 px-2.5 py-2 text-[11px] font-semibold text-[#6A4B42] hover:bg-[#F5DFC2] shrink-0"
                  >
                    Reset
                  </button>
                )}
            </div>
            {heroUploadError && (
              <p className="text-[11px] font-medium text-red-700">{heroUploadError}</p>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Hero Title
            </label>
            <input
              type="text"
              value={form.heroTitle}
              onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Welcome Message
            </label>
            <textarea
              rows={2}
              value={form.welcomeMessage}
              onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Footer Content
            </label>
            <input
              type="text"
              value={form.footerText}
              onChange={(e) => setForm({ ...form, footerText: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Operations, Taxes & Charges */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              App Ordering Mode &amp; Operations
            </h2>
            <p className="text-xs text-[#6A4B42] mt-0.5">
              Turn online ordering off anytime to use the app strictly for Loyalty Cards, menu browsing &amp; cafe info.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
              form.orderingEnabled
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {form.orderingEnabled ? 'Orders Active' : 'Orders Paused'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            role="switch"
            disabled={togglingKey === 'orderingEnabled'}
            aria-checked={form.orderingEnabled}
            onClick={() => handleInstantToggle('orderingEnabled')}
            className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors disabled:opacity-70 ${
              form.orderingEnabled
                ? 'border-emerald-300 bg-emerald-50/60'
                : 'border-amber-300 bg-amber-50/70'
            }`}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2B0E12] flex items-center gap-1.5">
                Online Ordering
                {togglingKey === 'orderingEnabled' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
                )}
              </p>
              <p className="text-[11px] text-[#6A4B42]">
                {form.orderingEnabled
                  ? 'Live for guests (admin accounts stay view-only). Saves instantly.'
                  : 'Browse-only: menu stays visible, guests see "Order with Staff". Saves instantly.'}
              </p>
            </div>
            <span
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                form.orderingEnabled ? 'bg-emerald-600' : 'bg-[#8C5214]/35'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                  form.orderingEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            disabled={togglingKey === 'menuAvailable'}
            aria-checked={form.menuAvailable}
            onClick={() => handleInstantToggle('menuAvailable')}
            className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors disabled:opacity-70 ${
              form.menuAvailable
                ? 'border-[#8C5214]/25 bg-white/80'
                : 'border-red-200 bg-red-50/60'
            }`}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2B0E12] flex items-center gap-1.5">
                Digital Menu Visible
                {togglingKey === 'menuAvailable' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
                )}
              </p>
              <p className="text-[11px] text-[#6A4B42]">
                {form.menuAvailable
                  ? 'Menu dishes & prices are visible to guests. Saves instantly.'
                  : 'Completely hides all menu items across Home & Menu pages. Saves instantly.'}
              </p>
            </div>
            <span
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                form.menuAvailable ? 'bg-[#45030D]' : 'bg-[#8C5214]/35'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                  form.menuAvailable ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Message Shown When Orders Are Turned Off
          </label>
          <input
            type="text"
            value={form.orderingPausedMessage || ''}
            onChange={(e) => setForm({ ...form, orderingPausedMessage: e.target.value })}
            placeholder="Orders from the app are temporarily disabled. Enjoy our loyalty card & cafe info!"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3.5 py-2.5 text-sm text-[#2B0E12]"
          />
        </div>

        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8C5214] pt-2 border-t border-[#8C5214]/15">
          Hours, Taxes &amp; Charges ({form.currency} · {form.timezone})
        </h3>

        <div className="grid gap-4 sm:grid-cols-3">
          <TimePicker12h
            label="Opening Time"
            value={form.openTime || '08:30'}
            onChange={(nextOpen) =>
              setForm({
                ...form,
                openTime: nextOpen,
                operatingHoursText: `Daily · ${formatOperatingHoursRange(
                  nextOpen,
                  form.closeTime || '22:30'
                )}`,
              })
            }
          />
          <TimePicker12h
            label="Closing Time"
            value={form.closeTime || '22:30'}
            onChange={(nextClose) =>
              setForm({
                ...form,
                closeTime: nextClose,
                operatingHoursText: `Daily · ${formatOperatingHoursRange(
                  form.openTime || '08:30',
                  nextClose
                )}`,
              })
            }
          />
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Operating Hours Text
            </label>
            <input
              type="text"
              value={form.operatingHoursText}
              onChange={(e) => setForm({ ...form, operatingHoursText: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              GST / Tax (%)
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              value={form.taxPercentage}
              onChange={(e) =>
                setForm({ ...form, taxPercentage: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Service Charge (%)
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              value={form.serviceChargePercentage}
              onChange={(e) =>
                setForm({ ...form, serviceChargePercentage: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Takeaway Packaging (₹)
            </label>
            <input
              type="number"
              min={0}
              value={form.packagingChargeFlat}
              onChange={(e) =>
                setForm({ ...form, packagingChargeFlat: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Google Review Module */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
            Google Review Module
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={form.reviewModuleEnabled}
              onChange={(e) =>
                setForm({ ...form, reviewModuleEnabled: e.target.checked })
              }
            />
            Module Enabled
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Official Google Review URL
            </label>
            <input
              type="url"
              value={form.googleReviewUrl}
              onChange={(e) => setForm({ ...form, googleReviewUrl: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Google Place ID (Optional)
            </label>
            <input
              type="text"
              value={form.googlePlaceId || ''}
              onChange={(e) => setForm({ ...form, googlePlaceId: e.target.value })}
              placeholder="ChIJ..."
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
            <p className="mt-1 text-[11px] text-[#6A4B42]">
              Leave blank to auto-detect Paris Cafe, Madikeri, or paste your Google Place ID.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Prompt Timing
            </label>
            <select
              value={form.reviewPromptTiming}
              onChange={(e) =>
                setForm({
                  ...form,
                  reviewPromptTiming: e.target.value as 'after_order' | 'always' | 'manual',
                })
              }
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            >
              <option value="after_order">Show after order is Ready / Completed</option>
              <option value="always">Show on all order tracking pages</option>
              <option value="manual">Dedicated Review page only</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Review Headline
            </label>
            <input
              type="text"
              value={form.reviewHeadline}
              onChange={(e) => setForm({ ...form, reviewHeadline: e.target.value })}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Invitation Message
            </label>
            <textarea
              rows={2}
              value={form.reviewInvitationText}
              onChange={(e) =>
                setForm({ ...form, reviewInvitationText: e.target.value })
              }
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>

        {form.googleReviewUrl?.trim() && (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#8C5214]/20 bg-[#F5DFC2]/50 p-4">
            <div className="rounded-xl border border-[#8C5214]/15 bg-white p-2.5 shrink-0">
              <QRCodeSVG
                value={form.googleReviewUrl.trim()}
                size={88}
                fgColor="#2B0E12"
                bgColor="#FFFFFF"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-sm font-semibold text-[#2B0E12]">
                Google Review QR Code Ready
              </p>
              <p className="text-xs text-[#6A4B42]">
                Open the Review page to display, download, or print the full &ldquo;Rate Us on Google&rdquo; standee QR code.
              </p>
              <Link
                href="/review"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-3.5 py-1.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]"
              >
                Open Review Standee
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Homepage Offers */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
            Homepage Offers
          </h2>
          <button
            type="button"
            onClick={addOffer}
            className="inline-flex items-center gap-1 rounded-full border border-[#45030D] px-3.5 py-1.5 text-xs font-semibold text-[#45030D]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Offer
          </button>
        </div>

        <div className="space-y-3">
          {(form.offers || []).map((offer, idx) => (
            <div
              key={offer.id}
              className="grid gap-3 sm:grid-cols-12 items-center rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/50 p-3.5"
            >
              <input
                type="text"
                value={offer.badge}
                onChange={(e) => updateOffer(idx, { badge: e.target.value })}
                placeholder="Badge"
                className="sm:col-span-2 rounded-lg border border-[#8C5214]/20 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={offer.title}
                onChange={(e) => updateOffer(idx, { title: e.target.value })}
                placeholder="Offer Title"
                className="sm:col-span-4 rounded-lg border border-[#8C5214]/20 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={offer.description}
                onChange={(e) => updateOffer(idx, { description: e.target.value })}
                placeholder="Offer Description"
                className="sm:col-span-4 rounded-lg border border-[#8C5214]/20 bg-white px-2.5 py-1.5 text-xs"
              />
              <div className="sm:col-span-2 flex items-center justify-end gap-2">
                <input
                  type="checkbox"
                  checked={offer.isActive}
                  onChange={(e) => updateOffer(idx, { isActive: e.target.checked })}
                  title="Active"
                />
                <button
                  type="button"
                  onClick={() => removeOffer(idx)}
                  className="text-red-600 p-1"
                  aria-label="Remove offer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <PrinterSettingsCard
        settings={form}
        onChange={(printerSettings) => setForm({ ...form, printerSettings })}
      />

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-full bg-[#45030D] px-8 py-3.5 text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] shadow-md disabled:opacity-50"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save All Changes
        </button>
      </div>
    </form>
    </div>
  );
}
