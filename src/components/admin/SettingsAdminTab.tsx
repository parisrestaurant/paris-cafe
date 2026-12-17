'use client';

import React, { useState } from 'react';
import { Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { CafeOffer, CafeSettings } from '@/types';
import { PetpoojaIntegrationCard } from './PetpoojaIntegrationCard';
import { R2StorageManagerCard } from './R2StorageManagerCard';

export function SettingsAdminTab() {
  const { settings, refreshCatalog } = useCatalog();
  const { getToken } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState<CafeSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [heroUploadError, setHeroUploadError] = useState<string | null>(null);
  const [unsavedHeroUploads, setUnsavedHeroUploads] = useState<string[]>([]);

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
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
          Operations, Taxes &amp; Charges ({form.currency} · {form.timezone})
        </h2>
        <div className="flex flex-wrap gap-5 text-xs font-semibold">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.orderingEnabled}
              onChange={(e) => setForm({ ...form, orderingEnabled: e.target.checked })}
            />
            Online Ordering Enabled
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.menuAvailable}
              onChange={(e) => setForm({ ...form, menuAvailable: e.target.checked })}
            />
            Digital Menu Available
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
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
