'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Clock,
  MapPin,
  Phone,
  Sparkles,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import { BrandMark, InstagramIcon } from '@/components/BrandMark';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { MenuItem } from '@/types';
import { MenuItemCard } from '@/components/MenuItemCard';
import { CustomizationModal } from '@/components/CustomizationModal';
import { HomePageSkeleton } from '@/components/PageSkeletons';
import {
  formatINR,
  formatOperatingHoursRange,
  isAdminRole,
  resolveStampRewardRule,
} from '@/lib/utils';

function isCafeOpenNow(openTime: string, closeTime: string, orderingEnabled: boolean): boolean {
  if (!orderingEnabled) return false;
  try {
    const nowStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    const toMins = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    const nowM = toMins(nowStr);
    const openM = toMins(openTime || '08:30');
    const closeM = toMins(closeTime || '22:30');
    if (closeM < openM) {
      return nowM >= openM || nowM <= closeM;
    }
    return nowM >= openM && nowM <= closeM;
  } catch {
    return orderingEnabled;
  }
}

export default function HomePage() {
  const { profile, loyalty } = useAuth();
  const { settings, items, rewards, loading: catalogLoading } = useCatalog();
  const isAdmin = isAdminRole(profile?.role);
  const [customizeItem, setCustomizeItem] = useState<MenuItem | null>(null);
  const [heroSlide, setHeroSlide] = useState(0);

  const specials = useMemo(
    () => items.filter((i) => i.isSpecial && i.isAvailable).slice(0, 4),
    [items]
  );
  const featured = useMemo(() => items.filter((i) => i.isFeatured).slice(0, 6), [items]);
  const homeMenuItems = useMemo(
    () =>
      featured.length > 0
        ? featured
        : items.filter((i) => i.isAvailable && !i.isSoldOut).slice(0, 8),
    [featured, items]
  );
  const activeOffers = useMemo(
    () => (settings.offers || []).filter((o) => o.isActive),
    [settings.offers]
  );

  if (catalogLoading) {
    return <HomePageSkeleton cardCount={Math.min(6, Math.max(4, items.length))} />;
  }

  const { threshold: stampThreshold, rewardLabel: stampRewardLabel } = resolveStampRewardRule(
    settings,
    rewards
  );
  const currentStamps = loyalty?.currentCycleStamps ?? 0;
  const stampPct = Math.min(100, Math.round((currentStamps / stampThreshold) * 100));
  const stampsRemaining = Math.max(0, stampThreshold - currentStamps);
  const isOpen = isCafeOpenNow(settings.openTime, settings.closeTime, settings.orderingEnabled);
  const spotlightSpecial = specials[0] || featured[0] || items[0] || null;
  const firstName = profile?.displayName ? profile.displayName.split(' ')[0].toUpperCase() : '';

  const heroSlides = [
    {
      eyebrow: firstName ? `WELCOME, ${firstName}` : 'PARIS CAFÉ · MADIKERI',
      title: settings.heroTitle,
      subtitle: settings.heroSubtitle,
      ctaLabel: 'Order Now',
      ctaHref: '/menu',
      imageUrl: settings.heroImageUrl || '/images/paris-cafe-interior.png',
    },
    {
      eyebrow: 'LOYALTY CLUB',
      title: profile
        ? `${currentStamps} of ${stampThreshold} Stamps`
        : `Collect ${stampThreshold} Stamps`,
      subtitle: `Unlock ${stampRewardLabel} on your verified Madikeri cafe visits.`,
      ctaLabel: 'Open Card',
      ctaHref: '/loyalty',
      imageUrl: settings.heroImageUrl || '/images/paris-cafe-interior.png',
    },
    ...(spotlightSpecial
      ? [
          {
            eyebrow: "CHEF'S SPOTLIGHT",
            title: spotlightSpecial.name,
            subtitle: spotlightSpecial.description,
            ctaLabel: `Order · ${formatINR(spotlightSpecial.price)}`,
            ctaHref: '/menu?category=specials',
            imageUrl: spotlightSpecial.imageUrl || '/images/coorg-cappuccino.jpg',
          },
        ]
      : []),
  ];

  const activeSlide = heroSlides[heroSlide % heroSlides.length] || heroSlides[0];

  return (
    <div className="animate-app-enter space-y-6 md:space-y-14 pb-32 md:pb-24">
      {/* Mobile Native App-Style Screen (Reference Screen 1) */}
      <section className="md:hidden px-3.5 pt-3 space-y-3.5">
        {/* Cafe Info Strip */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6A4B42]">
          <span className="inline-flex items-center gap-1 font-medium text-[#2B0E12] truncate">
            <MapPin className="w-3.5 h-3.5 text-[#45030D] shrink-0" />
            <span className="truncate">{settings.address}</span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="w-3 h-3 text-[#45030D]" />
              {formatOperatingHoursRange(settings.openTime, settings.closeTime)}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                isOpen
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-800'
              }`}
            >
              {isOpen ? 'Open' : 'Closed'}
            </span>
          </div>
        </div>

        {/* Photographic Editorial Hero Card */}
        <div className="relative overflow-hidden rounded-3xl bg-[#2B0E12] min-h-[224px] flex flex-col justify-between p-5 text-[#FCF5EB] shadow-[0_18px_40px_-18px_rgba(43,14,18,0.6)]">
          <img
            src={activeSlide.imageUrl}
            alt={activeSlide.title}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-75 transition-opacity duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#2B0E12]/95 via-[#45030D]/80 to-[#2B0E12]/25" />

          <div className="relative z-10 max-w-[78%] space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E2AA58]">
              {activeSlide.eyebrow}
            </p>
            <h1 className="font-display text-[1.75rem] font-semibold leading-[1.08] text-[#FCF5EB]">
              {activeSlide.title}
            </h1>
            <p className="text-xs text-[#F9E4C6]/88 leading-relaxed line-clamp-2">
              {activeSlide.subtitle}
            </p>
          </div>

          <div className="relative z-10 flex items-end justify-between gap-3 pt-4">
            <Link
              href={activeSlide.ctaHref}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FCF5EB] px-4 py-2 text-xs font-semibold text-[#2B0E12] shadow-md tap-press"
            >
              {activeSlide.ctaLabel}
              <ArrowRight className="w-3.5 h-3.5 text-[#45030D]" />
            </Link>

            <div className="flex items-center gap-1.5" role="tablist" aria-label="Hero highlights">
              {heroSlides.map((s, idx) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  role="tab"
                  aria-selected={heroSlide % heroSlides.length === idx}
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setHeroSlide(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    heroSlide % heroSlides.length === idx
                      ? 'w-5 bg-[#FCF5EB]'
                      : 'w-1.5 bg-[#FCF5EB]/45'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 4-Tile Quick Actions Dock (Reference Screen 1) */}
        <div className="grid grid-cols-4 gap-2">
          <Link
            href="/menu"
            className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] py-2.5 px-1.5 text-center shadow-2xs tap-press"
          >
            <UtensilsCrossed className="w-[18px] h-[18px] text-[#45030D]" />
            <span className="text-[11px] font-semibold text-[#2B0E12] whitespace-nowrap">
              Food Order
            </span>
          </Link>

          <Link
            href="/loyalty"
            className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] py-2.5 px-1.5 text-center shadow-2xs tap-press"
          >
            <Award className="w-[18px] h-[18px] text-[#8C5214]" />
            <span className="text-[11px] font-semibold text-[#2B0E12] whitespace-nowrap">
              Loyalty
            </span>
          </Link>

          {settings.reviewModuleEnabled ? (
            <Link
              href="/review"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] py-2.5 px-1.5 text-center shadow-2xs tap-press"
            >
              <Star className="w-[18px] h-[18px] text-[#B16A10]" />
              <span className="text-[11px] font-semibold text-[#2B0E12] whitespace-nowrap">
                Review
              </span>
            </Link>
          ) : (
            <Link
              href="/orders"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] py-2.5 px-1.5 text-center shadow-2xs tap-press"
            >
              <Clock className="w-[18px] h-[18px] text-[#45030D]" />
              <span className="text-[11px] font-semibold text-[#2B0E12] whitespace-nowrap">
                Orders
              </span>
            </Link>
          )}

          <a
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] py-2.5 px-1.5 text-center shadow-2xs tap-press"
          >
            <InstagramIcon className="w-[18px] h-[18px] text-[#8C5214]" />
            <span className="text-[11px] font-semibold text-[#2B0E12] whitespace-nowrap">
              Instagram
            </span>
          </a>
        </div>

        {/* Loyalty Card Progress Bar (Customers Only — hidden for admins) */}
        {settings.loyaltyEnabled && !isAdmin && (
          <Link
            href="/loyalty"
            className="block rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-3.5 shadow-2xs hover:border-[#45030D]/40 transition-colors tap-press space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#45030D] text-[#FCF5EB] shrink-0">
                  <Award className="w-4 h-4 text-[#E2AA58]" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#2B0E12] truncate">
                    {profile
                      ? stampsRemaining === 0
                        ? 'Claim Your Reward!'
                        : 'Your Loyalty Card'
                      : 'Paris Café Loyalty Card'}
                  </p>
                  <p className="text-[11px] text-[#6A4B42] truncate">
                    {profile
                      ? stampsRemaining === 0
                        ? `All ${stampThreshold} stamps collected · ${stampRewardLabel}`
                        : `${stampsRemaining} more stamp${stampsRemaining === 1 ? '' : 's'} for ${stampRewardLabel}`
                      : `Collect ${stampThreshold} stamps · Unlock ${stampRewardLabel}`}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold shrink-0 ${
                  profile && stampsRemaining === 0
                    ? 'bg-[#45030D] text-[#E2AA58]'
                    : 'bg-[#F5DFC2] border border-[#8C5214]/20 text-[#45030D]'
                }`}
              >
                {profile && stampsRemaining === 0 ? 'Claim' : `${currentStamps}/${stampThreshold}`}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-[#EAD0AE] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#45030D] transition-all duration-500"
                style={{ width: `${profile ? Math.max(8, stampPct) : 20}%` }}
              />
            </div>
          </Link>
        )}

        {/* Today's Special Featured Dark Banner (Reference Screen 1 bottom card) */}
        {settings.menuAvailable && spotlightSpecial && (
          <Link
            href="/menu?category=specials"
            className="flex items-center justify-between gap-3 rounded-3xl bg-[#45030D] p-4 text-[#FCF5EB] shadow-md tap-press"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#B16A10]/30 px-2.5 py-0.5 text-[10px] font-semibold text-[#F9E4C6]">
                <Sparkles className="w-3 h-3 text-[#E2AA58]" />
                {spotlightSpecial.isSpecial ? "Today's Special" : 'Popular Pick'}
              </span>
              <h2 className="font-display text-xl font-semibold leading-tight text-[#FCF5EB] line-clamp-2">
                {spotlightSpecial.name}
              </h2>
              <p className="text-xs font-medium text-[#E2AA58]">
                at {formatINR(spotlightSpecial.price)} · Tap to explore →
              </p>
            </div>
            <img
              src={spotlightSpecial.imageUrl || '/images/coorg-cappuccino.jpg'}
              alt={spotlightSpecial.name}
              className="h-20 w-20 rounded-full object-cover ring-2 ring-[#E2AA58]/50 shrink-0 bg-[#EAD0AE]"
            />
          </Link>
        )}
      </section>

      {/* Desktop / Tablet Editorial Arch-Inspired Hero */}
      <section className="hidden md:block relative overflow-hidden border-b border-[#8C5214]/15 bg-[#EAD0AE]/60">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid items-center gap-6 lg:gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6 lg:order-2">
              <div className="relative mx-auto max-w-xl lg:max-w-none">
                <div className="rounded-t-[4.5rem] rounded-b-2xl overflow-hidden border border-[#8C5214]/25 bg-[#FCF5EB] p-2.5 shadow-[0_24px_60px_-24px_rgba(41,45,41,0.28)]">
                  <div className="rounded-t-[4rem] rounded-b-xl overflow-hidden aspect-[4/3] bg-[#EAD0AE]">
                    <img
                      src={settings.heroImageUrl || '/images/paris-cafe-interior.png'}
                      alt={`${settings.businessName} interior in Madikeri`}
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB]/95 px-5 py-3.5 shadow-lg backdrop-blur-md -mt-10 mx-6 relative z-10 space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C5214] font-semibold">
                        {profile ? `Your Loyalty Card · ${currentStamps}/${stampThreshold} Stamps` : 'Collect Stamps · Unlock Treats'}
                      </p>
                      <p className="text-sm font-medium text-[#2B0E12] truncate">
                        {stampThreshold} Visits = {stampRewardLabel}
                      </p>
                    </div>
                    <Link
                      href="/loyalty"
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors shrink-0 whitespace-nowrap ${
                        profile && stampsRemaining === 0
                          ? 'bg-[#45030D] text-[#E2AA58] hover:bg-[#2B0E12]'
                          : 'bg-[#B16A10]/20 text-[#45030D] hover:bg-[#45030D] hover:text-[#FCF5EB]'
                      }`}
                    >
                      {profile && stampsRemaining === 0 ? 'Claim Reward' : 'Open Card'}
                    </Link>
                  </div>
                  {settings.loyaltyEnabled && (
                    <div className="h-1.5 w-full rounded-full bg-[#EAD0AE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#45030D] transition-all duration-500"
                        style={{ width: `${profile ? Math.max(8, stampPct) : 20}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 lg:order-1 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#8C5214] max-w-full">
                <MapPin className="w-3.5 h-3.5 text-[#45030D] shrink-0" />
                <span className="truncate">{settings.address}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                    isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                  }`}
                >
                  {isOpen ? 'Open' : 'Closed'}
                </span>
              </div>

              <h1 className="font-display text-5xl lg:text-[3.35rem] font-semibold leading-[1.08] tracking-tight text-[#2B0E12]">
                {settings.heroTitle}
              </h1>

              <p className="text-base text-[#6A4B42] leading-relaxed max-w-lg">
                {settings.heroSubtitle}
              </p>

              <div className="grid grid-cols-3 gap-3 pt-1">
                <Link
                  href="/menu"
                  className="group flex flex-col items-start justify-between rounded-2xl bg-[#45030D] p-4 text-[#FCF5EB] shadow-sm hover:bg-[#320209] transition-colors"
                >
                  <UtensilsCrossed className="w-5 h-5 text-[#E2AA58] mb-2" />
                  <div>
                    <span className="block text-sm font-semibold whitespace-nowrap">
                      Order Food
                    </span>
                    <span className="block text-[11px] text-[#FCF5EB]/75">Live Menu</span>
                  </div>
                </Link>

                {settings.reviewModuleEnabled ? (
                  <Link
                    href="/review"
                    className="group flex flex-col items-start justify-between rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] p-4 text-[#2B0E12] hover:border-[#45030D] transition-colors"
                  >
                    <Star className="w-5 h-5 text-[#B16A10] mb-2" />
                    <div>
                      <span className="block text-sm font-semibold whitespace-nowrap">
                        Review
                      </span>
                      <span className="block text-[11px] text-[#6A4B42]">Rate Visit</span>
                    </div>
                  </Link>
                ) : (
                  <Link
                    href="/loyalty"
                    className="group flex flex-col items-start justify-between rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] p-4 text-[#2B0E12] hover:border-[#45030D] transition-colors"
                  >
                    <Award className="w-5 h-5 text-[#B16A10] mb-2" />
                    <div>
                      <span className="block text-sm font-semibold whitespace-nowrap">
                        Loyalty
                      </span>
                      <span className="block text-[11px] text-[#6A4B42]">Stamp Card</span>
                    </div>
                  </Link>
                )}

                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col items-start justify-between rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] p-4 text-[#2B0E12] hover:border-[#45030D] transition-colors"
                >
                  <InstagramIcon className="w-5 h-5 text-[#8C5214] mb-2" />
                  <div>
                    <span className="block text-sm font-semibold whitespace-nowrap">
                      Instagram
                    </span>
                    <span className="block text-[11px] text-[#6A4B42] truncate max-w-full">
                      @{settings.instagramHandle}
                    </span>
                  </div>
                </a>
              </div>

              <p className="text-sm text-[#45030D] bg-[#FCF5EB]/80 border-l-2 border-[#B16A10] pl-4 py-2 rounded-r-xl max-w-xl">
                {settings.welcomeMessage}
              </p>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs text-[#6A4B42]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#45030D]" />
                  {settings.operatingHoursText}
                </span>
                <a
                  href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 hover:text-[#2B0E12]"
                >
                  <Phone className="w-3.5 h-3.5 text-[#45030D]" />
                  {settings.phone}
                </a>
                <Link
                  href="/loyalty"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#45030D] hover:underline"
                >
                  <Award className="w-3.5 h-3.5 text-[#B16A10]" />
                  Loyalty Card
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Current Offers */}
      {activeOffers.length > 0 && (
        <section className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
          <div className="flex items-stretch overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 -mx-3.5 px-3.5 md:mx-0 md:px-0 md:grid md:grid-cols-2 md:gap-4">
            {activeOffers.map((offer) => (
              <div
                key={offer.id}
                className="w-[78vw] max-w-[300px] shrink-0 snap-start md:w-auto md:max-w-none flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-5 shadow-xs"
              >
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#B16A10]/18 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#45030D]">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    {offer.badge}
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12] leading-snug">
                    {offer.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#6A4B42] line-clamp-2">
                    {offer.description}
                  </p>
                </div>
                <Link
                  href="/menu"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#45030D]/30 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-[#45030D] hover:bg-[#45030D] hover:text-[#FCF5EB] transition-colors shrink-0 self-start sm:self-center"
                >
                  Explore
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Today's Specials */}
      {settings.menuAvailable && specials.length > 0 && (
        <section className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-6">
          <div className="flex flex-row items-center sm:items-end justify-between gap-2 sm:gap-3 border-b border-[#8C5214]/15 pb-3 sm:pb-4">
            <div>
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                Madikeri Kitchen
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[#2B0E12]">
                Today&apos;s Specials
              </h2>
            </div>
            <Link
              href="/menu?category=specials"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#45030D] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">See all</span>
              <span className="hidden sm:inline">View all specials</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            </Link>
          </div>

          <div className="flex items-stretch overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 -mx-3.5 px-3.5 md:mx-0 md:px-0 md:grid md:grid-cols-2 md:gap-5 lg:grid-cols-3">
            {specials.map((item) => (
              <div
                key={item.id}
                className="flex w-[48vw] min-w-[172px] max-w-[215px] shrink-0 snap-start md:w-auto md:min-w-0 md:max-w-none"
              >
                <MenuItemCard
                  item={item}
                  orderingEnabled={settings.orderingEnabled}
                  adminPreview={isAdmin}
                  onSelectForCustomize={setCustomizeItem}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Featured Dishes / From Our Menu */}
      {settings.menuAvailable && homeMenuItems.length > 0 && (
        <section className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-6">
          <div className="flex flex-row items-center sm:items-end justify-between gap-2 sm:gap-3 border-b border-[#8C5214]/15 pb-3 sm:pb-4">
            <div>
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                {featured.length > 0 ? 'Guest Favourites' : 'Fresh From Our Kitchen'}
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[#2B0E12]">
                {featured.length > 0 ? 'Featured Signatures' : 'Explore Our Menu'}
              </h2>
            </div>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#45030D] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">More</span>
              <span className="hidden sm:inline">View Full Menu</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            </Link>
          </div>

          <div className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-5 lg:grid-cols-4">
            {homeMenuItems.map((item) => (
              <MenuItemCard
                key={item.id}
                item={item}
                orderingEnabled={settings.orderingEnabled}
                adminPreview={isAdmin}
                onSelectForCustomize={setCustomizeItem}
              />
            ))}
          </div>

          <div className="flex justify-center pt-1">
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-full bg-[#45030D] px-6 py-3 text-xs sm:text-sm font-semibold text-[#FCF5EB] shadow-sm hover:bg-[#2B0E12] transition-colors tap-press"
            >
              <span>
                More Items · View Full Menu ({items.length})
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        </section>
      )}

      {/* Visit & Google Review Strip */}
      <section className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
        <div className="grid gap-3.5 sm:gap-6 lg:grid-cols-2">
          <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-9 space-y-2.5 sm:space-y-4">
            <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
              Find Us in Madikeri
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12]">
              {settings.address}
            </h2>
            <p className="text-xs sm:text-sm text-[#6A4B42]">
              {settings.landmark} · {settings.operatingHoursText}
            </p>
            <div className="flex flex-wrap gap-2 pt-1 sm:pt-2">
              <a
                href={settings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 sm:px-5 sm:py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] tap-press"
              >
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                Directions
              </a>
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full border border-[#8C5214]/30 px-4 py-2 sm:py-2.5 text-xs font-semibold text-[#2B0E12] hover:border-[#45030D] tap-press"
              >
                <InstagramIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#8C5214] shrink-0" />
                @{settings.instagramHandle}
              </a>
            </div>
          </div>

          {settings.reviewModuleEnabled && (
            <div className="rounded-2xl sm:rounded-3xl border border-[#45030D]/25 bg-[#45030D] p-4 sm:p-9 text-[#FCF5EB] flex flex-col justify-between space-y-3 sm:space-y-4">
              <div className="space-y-1.5 sm:space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">
                    <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    Share Review
                  </span>
                  <BrandMark variant="mark-dark" className="w-8 h-8 sm:w-10 sm:h-10" />
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold">
                  {settings.reviewHeadline}
                </h2>
                <p className="text-xs sm:text-sm text-[#FCF5EB]/85 leading-relaxed line-clamp-2 sm:line-clamp-none">
                  {settings.reviewInvitationText}
                </p>
              </div>
              <div>
                <Link
                  href="/review"
                  className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full bg-[#FCF5EB] px-4 py-2 sm:px-5 sm:py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] tap-press"
                >
                  Leave Review
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <CustomizationModal item={customizeItem} onClose={() => setCustomizeItem(null)} />
    </div>
  );
}
