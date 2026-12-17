'use client';

import React, { useState } from 'react';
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

export default function HomePage() {
  const { profile, loyalty } = useAuth();
  const { settings, items, loading: catalogLoading } = useCatalog();
  const [customizeItem, setCustomizeItem] = useState<MenuItem | null>(null);

  if (catalogLoading) {
    return <HomePageSkeleton cardCount={Math.min(6, Math.max(4, items.length))} />;
  }

  const specials = items.filter((i) => i.isSpecial && i.isAvailable).slice(0, 3);
  const featured = items.filter((i) => i.isFeatured).slice(0, 6);
  const activeOffers = (settings.offers || []).filter((o) => o.isActive);
  const stampThreshold = settings.defaultRewardThreshold || 10;
  const currentStamps = loyalty?.currentCycleStamps ?? 0;
  const stampPct = Math.min(100, Math.round((currentStamps / stampThreshold) * 100));

  return (
    <div className="space-y-10 md:space-y-16 pb-16">
      {/* Mobile Native App-Style Hero (hidden on md+) */}
      <section className="md:hidden px-4 pt-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6A4B42]">
          <span className="inline-flex items-center gap-1 font-medium text-[#8C5214] truncate">
            <MapPin className="w-3.5 h-3.5 text-[#45030D] shrink-0" />
            <span className="truncate">{settings.address}</span>
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
            <Clock className="w-3 h-3 text-[#45030D]" />
            {settings.openTime} – {settings.closeTime}
          </span>
        </div>

        {/* Signature Maroon App Card */}
        <div className="rounded-3xl bg-[#45030D] p-5 text-[#FCF5EB] shadow-[0_18px_40px_-18px_rgba(69,3,13,0.55)] space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#E2AA58] font-semibold">
                {profile ? `Welcome, ${profile.displayName.split(' ')[0]}` : 'Paris Café, Madikeri'}
              </p>
              <h1 className="font-display text-[1.75rem] font-semibold leading-[1.1] text-[#FCF5EB]">
                {settings.heroTitle}
              </h1>
            </div>
            <BrandMark variant="mark-dark" className="w-11 h-11 shrink-0" />
          </div>

          <p className="text-xs text-[#F9E4C6]/85 leading-relaxed line-clamp-2">
            {settings.heroSubtitle}
          </p>

          {/* Compact Loyalty Progress Bar inside App Card */}
          <Link
            href="/loyalty"
            className="block rounded-2xl bg-white/10 px-3.5 py-2.5 hover:bg-white/15 transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F9E4C6]">
                <Award className="w-3.5 h-3.5 text-[#E2AA58]" />
                {profile ? 'Your Loyalty Card' : 'Collect Stamps · Free Treat'}
              </span>
              <span className="font-mono font-bold text-[#E2AA58]">
                {profile ? `${currentStamps}/${stampThreshold}` : 'Open →'}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-black/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E2AA58] transition-all"
                style={{ width: `${profile ? Math.max(6, stampPct) : 30}%` }}
              />
            </div>
          </Link>

          <Link
            href="/menu"
            className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#FCF5EB] py-3 text-sm font-semibold text-[#45030D] shadow-xs active:scale-[0.99] transition-transform"
          >
            <UtensilsCrossed className="w-4 h-4" />
            Order Now
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Fast App Action Dock: Food Order / Review / Instagram */}
        <div className="grid grid-cols-3 gap-2.5">
          <Link
            href="/menu"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] py-3 px-2 text-center shadow-2xs active:scale-[0.98]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#45030D]/10 text-[#45030D]">
              <UtensilsCrossed className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-[#2B0E12] whitespace-nowrap">
              Food Order
            </span>
          </Link>

          {settings.reviewModuleEnabled ? (
            <Link
              href="/review"
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] py-3 px-2 text-center shadow-2xs active:scale-[0.98]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#B16A10]/15 text-[#B16A10]">
                <Star className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-[#2B0E12] whitespace-nowrap">
                Review
              </span>
            </Link>
          ) : (
            <Link
              href="/loyalty"
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] py-3 px-2 text-center shadow-2xs active:scale-[0.98]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#B16A10]/15 text-[#B16A10]">
                <Award className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-[#2B0E12] whitespace-nowrap">
                Loyalty
              </span>
            </Link>
          )}

          <a
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] py-3 px-2 text-center shadow-2xs active:scale-[0.98]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#8C5214]/15 text-[#8C5214]">
              <InstagramIcon className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-[#2B0E12] whitespace-nowrap">
              Instagram
            </span>
          </a>
        </div>
      </section>

      {/* Desktop / Tablet Editorial Arch-Inspired Hero */}
      <section className="hidden md:block relative overflow-hidden border-b border-[#8C5214]/15 bg-[#EAD0AE]/60">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid items-center gap-6 lg:gap-10 lg:grid-cols-12">
            {/* Visual Interior Frame */}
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

                <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB]/95 px-5 py-3.5 shadow-lg backdrop-blur-md -mt-10 mx-6 relative z-10">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C5214] font-semibold">
                      Collect Stamps · Unlock Treats
                    </p>
                    <p className="text-sm font-medium text-[#2B0E12]">
                      {settings.defaultRewardThreshold} Visits = {settings.defaultRewardItem}
                    </p>
                  </div>
                  <Link
                    href="/loyalty"
                    className="rounded-full bg-[#B16A10]/20 px-3.5 py-1.5 text-xs font-semibold text-[#45030D] hover:bg-[#45030D] hover:text-[#FCF5EB] transition-colors shrink-0 whitespace-nowrap"
                  >
                    Open Card
                  </Link>
                </div>
              </div>
            </div>

            {/* Hero Copy + Instant 3-Module Quick Strip */}
            <div className="lg:col-span-6 lg:order-1 space-y-5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#8C5214] max-w-full">
                <MapPin className="w-3.5 h-3.5 text-[#45030D] shrink-0" />
                <span className="truncate">{settings.address}</span>
              </div>

              <h1 className="font-display text-5xl lg:text-[3.35rem] font-semibold leading-[1.08] tracking-tight text-[#2B0E12]">
                {settings.heroTitle}
              </h1>

              <p className="text-base text-[#6A4B42] leading-relaxed max-w-lg">
                {settings.heroSubtitle}
              </p>

              {/* Fast Access Main Modules: Food Order / Review / Instagram */}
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
                    <span className="block text-[11px] text-[#FCF5EB]/75">
                      Live Menu
                    </span>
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
                      <span className="block text-[11px] text-[#6A4B42]">
                        Rate Visit
                      </span>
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
                      <span className="block text-[11px] text-[#6A4B42]">
                        Stamp Card
                      </span>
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
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-stretch overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 md:gap-4">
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
      {specials.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-6">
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

          <div className="flex items-stretch overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 md:gap-5 lg:grid-cols-3">
            {specials.map((item) => (
              <div
                key={item.id}
                className="flex w-[48vw] min-w-[170px] max-w-[215px] shrink-0 snap-start md:w-auto md:min-w-0 md:max-w-none"
              >
                <MenuItemCard
                  item={item}
                  orderingEnabled={settings.orderingEnabled}
                  onSelectForCustomize={setCustomizeItem}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Featured Dishes */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-6">
          <div className="flex flex-row items-center sm:items-end justify-between gap-2 sm:gap-3 border-b border-[#8C5214]/15 pb-3 sm:pb-4">
            <div>
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                Guest Favourites
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[#2B0E12]">
                Featured Signatures
              </h2>
            </div>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#45030D] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Full Menu</span>
              <span className="hidden sm:inline">Full Digital Menu</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            </Link>
          </div>

          <div className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-5 lg:grid-cols-3">
            {featured.map((item) => (
              <MenuItemCard
                key={item.id}
                item={item}
                orderingEnabled={settings.orderingEnabled}
                onSelectForCustomize={setCustomizeItem}
              />
            ))}
          </div>
        </section>
      )}

      {/* Visit & Google Review Strip */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
                className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 sm:px-5 sm:py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209]"
              >
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                Directions
              </a>
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full border border-[#8C5214]/30 px-4 py-2 sm:py-2.5 text-xs font-semibold text-[#2B0E12] hover:border-[#45030D]"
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
                  className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full bg-[#FCF5EB] px-4 py-2 sm:px-5 sm:py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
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
