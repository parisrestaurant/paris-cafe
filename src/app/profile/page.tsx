'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Clock,
  Coffee,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  ShieldCheck,
  Shuffle,
  UserCircle2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { PhoneOtpVerification } from '@/components/PhoneOtpVerification';
import { UserAvatar } from '@/components/UserAvatar';
import { AuthGateCard, ProfilePageSkeleton } from '@/components/PageSkeletons';
import { useToast } from '@/components/Toast';
import {
  formatINR,
  getOrderCancellationSummary,
  isAdminRole,
  resolveStampRewardRule,
} from '@/lib/utils';
import { formatDateTimeIST } from '@/lib/timezone';
import { OrderStatus } from '@/types';

const STATUS_BADGE: Record<OrderStatus, string> = {
  Received: 'bg-amber-100 text-amber-900 border-amber-300',
  Accepted: 'bg-[#B16A10]/20 text-[#2B0E12] border-[#B16A10]/40',
  Preparing: 'bg-sky-100 text-sky-900 border-sky-300',
  Ready: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Completed: 'bg-[#45030D]/15 text-[#45030D] border-[#45030D]/30',
  Cancelled: 'bg-red-100 text-red-900 border-red-300',
};

const PROGRESS_STEPS: OrderStatus[] = ['Received', 'Accepted', 'Preparing', 'Ready', 'Completed'];

const CAFE_AVATAR_STYLES = [
  { id: 'notionists', label: 'Editorial Ink' },
  { id: 'lorelei', label: 'Minimalist' },
  { id: 'micah', label: 'Boutique Cafe' },
  { id: 'croodles', label: 'Coffee Doodle' },
] as const;

const CAFE_BACKGROUNDS = [
  { hex: 'f5dfc2', label: 'Cream' },
  { hex: 'ead0ae', label: 'Sand' },
  { hex: 'fcf5eb', label: 'Ivory' },
  { hex: 'd89c52', label: 'Caramel' },
  { hex: '45030d', label: 'Maroon' },
] as const;

const CAFE_SEEDS = [
  'Espresso',
  'Croissant',
  'Coorg-Mist',
  'Tiramisu',
  'Latte-Art',
  'Mocha',
  'Madikeri',
  'Brioche',
];

function buildDiceBearUrl(style: string, seed: string, bgHex: string): string {
  return `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(
    seed
  )}&backgroundColor=${bgHex}`;
}

export default function ProfilePage() {
  const {
    firebaseUser,
    profile,
    loyalty,
    latestOrder,
    loading,
    syncingProfile,
    signOut,
    refreshProfile,
    getToken,
  } = useAuth();
  const { settings, rewards, loading: catalogLoading } = useCatalog();
  const { showToast } = useToast();

  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [avatarStyle, setAvatarStyle] = useState<string>('notionists');
  const [avatarBg, setAvatarBg] = useState<string>('f5dfc2');
  const [avatarSeed, setAvatarSeed] = useState<string>('Espresso');
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string>('');
  const [savingProfile, setSavingProfile] = useState(false);

  const openProfileEditor = () => {
    if (!profile) return;
    setNameInput(profile.displayName || '');
    const initialSeed = profile.displayName || 'Espresso';
    setAvatarSeed(initialSeed);
    setSelectedAvatarUrl(
      profile.photoURL || buildDiceBearUrl('notionists', initialSeed, 'f5dfc2')
    );
    setEditingProfile(true);
  };

  const applyPresetAvatar = (seed: string, style = avatarStyle, bg = avatarBg) => {
    setAvatarSeed(seed);
    setSelectedAvatarUrl(buildDiceBearUrl(style, seed, bg));
  };

  const handleShuffleAvatar = () => {
    const randomWord = CAFE_SEEDS[Math.floor(Math.random() * CAFE_SEEDS.length)];
    const suffix = Math.floor(100 + Math.random() * 900);
    applyPresetAvatar(`${randomWord}-${suffix}`, avatarStyle, avatarBg);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const trimmedName = nameInput.trim();
    if (trimmedName.length < 2) {
      showToast('Display name must be at least 2 characters.', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          displayName: trimmedName,
          photoURL: selectedAvatarUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update profile.');

      await refreshProfile();
      setEditingProfile(false);
      showToast('Profile updated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Profile update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading || catalogLoading || (firebaseUser && syncingProfile && !profile)) {
    return <ProfilePageSkeleton />;
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={<UserCircle2 className="w-12 h-12 text-[#45030D]" />}
        title="Guest Profile"
        subtitle="Sign in with Google to view your profile details, live order status, and loyalty progress."
      />
    );
  }

  const isAdmin = isAdminRole(profile.role);
  const { threshold: rewardThreshold } = resolveStampRewardRule(settings, rewards);
  const stepIndex = latestOrder ? PROGRESS_STEPS.indexOf(latestOrder.status) : -1;
  const cancellationInfo = latestOrder ? getOrderCancellationSummary(latestOrder) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-4 sm:py-8 sm:px-6 space-y-5 sm:space-y-6 pb-28">
      {/* Header */}
      <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar
            src={profile.photoURL}
            name={profile.displayName}
            className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border border-[#8C5214]/25"
            textClassName="text-xl"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12] truncate">
                {profile.displayName}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  profile.status === 'active'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {profile.status}
              </span>
            </div>
            <p className="text-xs text-[#6A4B42] inline-flex items-center gap-1.5 mt-0.5 truncate max-w-full">
              <Mail className="w-3.5 h-3.5 text-[#8C5214] shrink-0" />
              <span className="truncate">{profile.email}</span>
            </p>
            <p className="text-[11px] text-[#8C5214] mt-0.5">
              Role: {profile.role.replace('_', ' ')} · Joined {formatDateTimeIST(profile.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (editingProfile ? setEditingProfile(false) : openProfileEditor())}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209]"
          >
            {editingProfile ? (
              <>
                <X className="w-3.5 h-3.5" />
                Close Editor
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" />
                Edit Name &amp; Avatar
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Customize Display Name & Cafe-Vibe DiceBear Avatar */}
      {editingProfile && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl sm:rounded-3xl border border-[#45030D]/25 bg-[#FCF5EB] p-4 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#8C5214]/15 pb-3.5">
            <div className="flex items-center gap-3">
              <UserAvatar
                src={selectedAvatarUrl}
                name={nameInput || profile.displayName}
                className="h-14 w-14 rounded-2xl border border-[#8C5214]/25"
                textClassName="text-lg"
              />
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
                  Customize Cafe Profile
                </h2>
                <p className="text-xs text-[#6A4B42]">
                  Update your display name and pick a warm Paris Café avatar.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleShuffleAvatar}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/30 bg-[#F5DFC2]/70 px-3.5 py-1.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#45030D]" />
              Shuffle Look
            </button>
          </div>

          {/* Display Name */}
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-semibold uppercase tracking-wider text-[#8C5214] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              minLength={2}
              maxLength={50}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Your name for orders & loyalty card"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
            />
          </div>

          {/* DiceBear Cafe Vibe Style & Background */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#8C5214]">
                Cafe Art Style
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CAFE_AVATAR_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setAvatarStyle(st.id);
                      applyPresetAvatar(avatarSeed, st.id, avatarBg);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      avatarStyle === st.id
                        ? 'bg-[#45030D] text-[#FCF5EB]'
                        : 'border border-[#8C5214]/20 bg-[#F5DFC2]/50 text-[#2B0E12]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#8C5214]">
                Backdrop Tone
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {CAFE_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.hex}
                    type="button"
                    onClick={() => {
                      setAvatarBg(bg.hex);
                      applyPresetAvatar(avatarSeed, avatarStyle, bg.hex);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                      avatarBg === bg.hex
                        ? 'border-[#45030D] bg-[#45030D]/10 text-[#2B0E12] font-semibold'
                        : 'border-[#8C5214]/20 bg-white text-[#6A4B42]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: `#${bg.hex}` }}
                    />
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Preset Cafe Gallery */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C5214]">
              <Coffee className="w-3.5 h-3.5" />
              Cafe Character Presets
            </span>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
              {CAFE_SEEDS.map((seed) => {
                const url = buildDiceBearUrl(avatarStyle, seed, avatarBg);
                const active = selectedAvatarUrl === url;
                return (
                  <button
                    key={seed}
                    type="button"
                    onClick={() => applyPresetAvatar(seed)}
                    className={`relative aspect-square rounded-2xl overflow-hidden border-2 p-0.5 transition-all ${
                      active
                        ? 'border-[#45030D] ring-2 ring-[#45030D]/25 scale-105'
                        : 'border-[#8C5214]/20 hover:border-[#B16A10]'
                    }`}
                    title={seed.replace('-', ' ')}
                  >
                    <img
                      src={url}
                      alt={seed}
                      className="h-full w-full rounded-xl object-cover"
                    />
                    {active && (
                      <span className="absolute right-1 bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#45030D] text-[#FCF5EB]">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#8C5214]/15">
            <button
              type="button"
              onClick={() => setEditingProfile(false)}
              className="rounded-full px-4 py-2 text-xs font-semibold text-[#6A4B42]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-6 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50"
            >
              {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {/* Live Order Status (Customers Only) */}
      {!isAdmin && (
      <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ChefHat className="w-5 h-5 text-[#45030D]" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
              Live Order Status
            </h2>
          </div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#45030D] hover:underline"
          >
            All Orders
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {!latestOrder ? (
          <div className="rounded-2xl border border-dashed border-[#8C5214]/25 bg-[#F5DFC2]/35 p-5 text-center space-y-2.5">
            <p className="text-sm font-medium text-[#2B0E12]">No recent orders yet</p>
            <p className="text-xs text-[#6A4B42]">
              When you place an order, its real-time kitchen status will appear right here.
            </p>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB]"
            >
              Browse Menu
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#45030D]/20 bg-[#F5DFC2]/45 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-bold text-[#2B0E12]">
                  {latestOrder.orderNumber}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    STATUS_BADGE[latestOrder.status]
                  }`}
                >
                  {latestOrder.status === 'Completed' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : latestOrder.status === 'Cancelled' ? (
                    <XCircle className="w-3 h-3" />
                  ) : (
                    <Clock className="w-3 h-3" />
                  )}
                  {latestOrder.status}
                </span>
                {cancellationInfo?.hasPartialCancellation && (
                  <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                    Item/Topping Cancelled
                  </span>
                )}
              </div>
              <span className="text-sm font-bold text-[#2B0E12]">
                {formatINR(latestOrder.totalAmount)}
              </span>
            </div>

            {cancellationInfo?.hasPartialCancellation && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                <p className="font-semibold text-red-800">
                  Kitchen Update — Unavailable Item/Topping Removed:
                </p>
                {cancellationInfo.cancelledItems.map((ci, i) => (
                  <p key={`ci-${i}`}>
                    <span className="line-through font-medium">
                      {ci.quantity}x {ci.name}
                    </span>{' '}
                    cancelled{ci.cancelReason ? ` (${ci.cancelReason})` : ''}
                  </p>
                ))}
                {cancellationInfo.cancelledToppings.map((ct, i) => (
                  <p key={`ct-${i}`}>
                    Removed topping on <strong>{ct.itemName}</strong>:{' '}
                    <span className="line-through font-medium">{ct.optionLabel}</span>
                  </p>
                ))}
              </div>
            )}

            {latestOrder.status !== 'Cancelled' ? (
              <div className="grid grid-cols-5 gap-1.5 pt-1">
                {PROGRESS_STEPS.map((st, idx) => {
                  const done = stepIndex >= idx;
                  return (
                    <div key={st} className="space-y-1 text-center">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          done ? 'bg-[#45030D]' : 'bg-[#EAD0AE]'
                        }`}
                      />
                      <span
                        className={`block text-[10px] font-semibold truncate ${
                          done ? 'text-[#2B0E12]' : 'text-[#6A4B42]/70'
                        }`}
                      >
                        {st}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              latestOrder.cancelReason && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                  Reason: {latestOrder.cancelReason}
                </p>
              )
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#8C5214]/15 text-xs text-[#6A4B42]">
              <span>
                {latestOrder.orderType === 'dine_in'
                  ? `Dine-In (${latestOrder.tableNumber || 'Table QR'})`
                  : 'Takeaway'}
                {' · '}
                {latestOrder.items
                  .filter((i) => !i.cancelled)
                  .map((i) => `${i.quantity}x ${i.name}`)
                  .join(', ') || 'Order cancelled'}
              </span>
              <Link
                href={`/orders/${latestOrder.id}`}
                className="inline-flex items-center gap-1 font-semibold text-[#45030D] hover:underline shrink-0"
              >
                Track Live
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Contact & Loyalty Grid */}
      <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
        <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#45030D]" />
            <h2 className="font-display text-xl font-semibold text-[#2B0E12]">
              Contact Details
            </h2>
          </div>
          <PhoneOtpVerification />
        </div>

        {isAdmin ? (
          <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#45030D]" />
                <h2 className="font-display text-xl font-semibold text-[#2B0E12]">
                  Administrator Workspace
                </h2>
              </div>
              <p className="text-xs text-[#6A4B42] leading-relaxed">
                Customer ordering and personal loyalty cards are disabled for admin accounts. Use the operational portals below to manage Paris Cafe.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2.5 text-xs font-semibold text-[#FCF5EB]"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin Dashboard
              </Link>
              <Link
                href="/kot"
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 px-4 py-2.5 text-xs font-semibold text-[#2B0E12]"
              >
                <ChefHat className="w-3.5 h-3.5" />
                Kitchen KOT
              </Link>
              <Link
                href="/staff/loyalty"
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 px-4 py-2.5 text-xs font-semibold text-[#2B0E12]"
              >
                <Award className="w-3.5 h-3.5" />
                Stamp Desk
              </Link>
            </div>
          </div>
        ) : (
        <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#45030D]" />
              <h2 className="font-display text-xl font-semibold text-[#2B0E12]">
                Loyalty Card Snapshot
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
                  Active Card
                </span>
                <span className="font-display text-2xl font-bold text-[#45030D]">
                  {loyalty?.currentCycleStamps ?? 0}/{rewardThreshold}
                </span>
              </div>
              <div className="rounded-xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
                  Rewards Claimed
                </span>
                <span className="font-display text-2xl font-bold text-[#2B0E12]">
                  {loyalty?.lifetimeRedemptions ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/loyalty"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2.5 text-xs font-semibold text-[#FCF5EB]"
            >
              <Award className="w-3.5 h-3.5" />
              Loyalty Card
            </Link>
            <Link
              href="/orders"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 px-4 py-2.5 text-xs font-semibold text-[#2B0E12]"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              My Orders
            </Link>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
