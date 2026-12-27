'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  Search,
  Sparkles,
  SlidersHorizontal,
  X,
  Check,
} from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { isAdminRole } from '@/lib/utils';
import { MenuItem } from '@/types';
import { MenuItemCard } from '@/components/MenuItemCard';
import { CustomizationModal } from '@/components/CustomizationModal';
import { TopLayerSheet } from '@/components/TopLayerSheet';
import { MenuPageSkeleton } from '@/components/PageSkeletons';

function MenuContent() {
  const searchParams = useSearchParams();
  const initialCat = searchParams.get('category') || 'all';

  const { settings, categories, items, loading: catalogLoading } = useCatalog();
  const { profile } = useAuth();
  const isAdmin = isAdminRole(profile?.role);

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');
  const [offersOnly, setOffersOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customizeItem, setCustomizeItem] = useState<MenuItem | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory === 'specials') {
        if (!item.isSpecial) return false;
      } else if (selectedCategory !== 'all') {
        if (item.categoryId !== selectedCategory) return false;
      }

      if (dietFilter === 'veg' && !item.isVeg) return false;
      if (dietFilter === 'nonveg' && item.isVeg) return false;
      if (offersOnly && !item.offerBadge) return false;

      if (q) {
        const hay = `${item.name} ${item.description} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategory, dietFilter, offersOnly, searchQuery]);

  if (catalogLoading) {
    return (
      <MenuPageSkeleton
        categoryCount={Math.max(5, activeCategories.length || 6)}
        cardCount={Math.min(6, Math.max(4, items.length || 6))}
      />
    );
  }

  const hasActiveFilters = dietFilter !== 'all' || offersOnly;

  return (
    <div className="animate-app-enter mx-auto max-w-7xl px-3.5 py-3.5 sm:py-8 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-6 pb-36">
      {/* Desktop Editorial Header (compact on mobile — Android search leads immediately like Screen 2) */}
      <div className="hidden md:flex flex-row items-end justify-between gap-4 border-b border-[#8C5214]/15 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
            {settings.businessName} · {settings.address}
          </p>
          <h1 className="font-display text-5xl font-semibold text-[#2B0E12]">
            Digital Menu
          </h1>
          <p className="text-sm text-[#6A4B42] mt-1">
            {!settings.menuAvailable
              ? 'The digital menu is currently hidden by the cafe.'
              : !settings.orderingEnabled
              ? settings.orderingPausedMessage?.trim() ||
                'Browse our menu below and please place your order directly with our staff.'
              : 'Freshly prepared to order. Browse freely—sign in with Google & add phone only at checkout.'}
          </p>
        </div>

        <div className="flex flex-row items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6A4B42] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, coffee, biriyani..."
              className="w-64 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] pl-10 pr-4 py-2 text-sm text-[#2B0E12] placeholder:text-[#6A4B42]/65 focus:border-[#45030D] focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] p-1">
            {(['all', 'veg', 'nonveg'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDietFilter(mode)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dietFilter === mode
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'text-[#6A4B42] hover:text-[#2B0E12]'
                }`}
              >
                {mode === 'all' ? 'All' : mode === 'veg' ? 'Veg' : 'Non-Veg'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOffersOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              offersOnly
                ? 'bg-[#8C5214] text-[#FCF5EB]'
                : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Offers
          </button>
        </div>
      </div>

      {/* Sticky Search + Filter + Category Rail (Reference Screen 2) */}
      {settings.menuAvailable && (
      <div className="sticky top-[57px] sm:top-[69px] z-30 bg-[#F5DFC2]/95 backdrop-blur-md -mx-3.5 px-3.5 pt-1.5 pb-2.5 border-b border-[#8C5214]/12 space-y-2.5 md:static md:bg-transparent md:backdrop-blur-none md:border-none md:p-0 md:m-0 md:space-y-0">
        {/* Mobile Search + Filter Icon */}
        <div className="flex md:hidden items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6A4B42] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, coffee, ..."
              className="w-full min-h-[44px] rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] pl-10 pr-4 py-2 text-sm text-[#2B0E12] placeholder:text-[#6A4B42]/70 focus:border-[#45030D] focus:outline-none shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            aria-label="Filter menu dishes"
            className={`relative flex h-11 w-11 items-center justify-center rounded-full border transition-colors shrink-0 tap-press ${
              hasActiveFilters
                ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                : 'border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {hasActiveFilters && (
              <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#E2AA58] ring-2 ring-[#F5DFC2]" />
            )}
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 md:pb-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors tap-press ${
              selectedCategory === 'all'
                ? 'bg-[#45030D] text-[#FCF5EB] shadow-2xs'
                : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12] hover:border-[#45030D]'
            }`}
          >
            All
          </button>

          <button
            type="button"
            onClick={() => setSelectedCategory('specials')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors tap-press ${
              selectedCategory === 'specials'
                ? 'bg-[#8C5214] text-[#FCF5EB] shadow-2xs'
                : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#8C5214] hover:bg-[#8C5214]/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            Specials
          </button>

          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors tap-press ${
                selectedCategory === cat.id
                  ? 'bg-[#45030D] text-[#FCF5EB] shadow-2xs'
                  : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12] hover:border-[#45030D]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>
      )}

      {/* Admin Mode Notice */}
      {isAdmin && (
        <div className="rounded-2xl border border-[#45030D]/25 bg-[#FCF5EB] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-semibold text-[#2B0E12]">
              Admin Account · Customer Ordering Disabled
            </p>
            <p className="text-[11px] sm:text-xs text-[#6A4B42]">
              Order placement and cart checkout are disabled for administrator accounts.
            </p>
          </div>
          <Link
            href="/admin"
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] shrink-0 tap-press"
          >
            Open Admin Dashboard
          </Link>
        </div>
      )}

      {/* Orders Paused Banner (browse-only mode: menu stays visible, place order with staff) */}
      {!isAdmin && settings.menuAvailable && !settings.orderingEnabled && (
        <div className="rounded-2xl border border-[#B16A10]/35 bg-[#FCF5EB] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-900 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs sm:text-sm font-semibold text-[#2B0E12]">
                Please Place Your Order with Our Staff
              </p>
              <p className="text-[11px] sm:text-xs text-[#6A4B42] leading-relaxed">
                {settings.orderingPausedMessage?.trim() ||
                  'App ordering is currently paused. Feel free to browse our full menu below and place your order directly with our staff.'}
              </p>
            </div>
          </div>
          <Link
            href="/loyalty"
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] shrink-0 tap-press"
          >
            <Award className="w-3.5 h-3.5 text-[#E2AA58]" />
            Loyalty Card
          </Link>
        </div>
      )}

      {/* Menu Grid */}
      {!settings.menuAvailable ? (
        <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-10 sm:p-12 text-center space-y-3">
          <h2 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Menu Currently Hidden
          </h2>
          <p className="text-sm text-[#6A4B42] max-w-md mx-auto">
            {settings.orderingPausedMessage?.trim() ||
              `Our digital menu is temporarily unavailable. Operating hours: ${settings.operatingHoursText}. Please check with our cafe staff.`}
          </p>
          <Link
            href="/loyalty"
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]"
          >
            <Award className="w-3.5 h-3.5 text-[#E2AA58]" />
            Open Loyalty Card
          </Link>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-10 sm:p-12 text-center space-y-3">
          <p className="font-display text-2xl font-semibold text-[#2B0E12]">
            No dishes match your filter
          </p>
          <p className="text-xs text-[#6A4B42]">
            Try clearing dietary filters or picking another category.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setDietFilter('all');
              setOffersOnly(false);
              setSearchQuery('');
            }}
            className="rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] tap-press"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-5 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <MenuItemCard
              key={item.id}
              item={item}
              orderingEnabled={settings.orderingEnabled}
              adminPreview={isAdmin}
              onSelectForCustomize={setCustomizeItem}
            />
          ))}
        </div>
      )}

      {/* Mobile Diet & Offers Filter Bottom Sheet */}
      <TopLayerSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        ariaLabel="Filter Menu"
        dialogClassName="md:hidden sm:items-end sm:p-0"
        panelClassName="w-full rounded-t-[28px] border-t border-[#8C5214]/25 bg-[#FCF5EB] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 shadow-2xl"
      >
            <div className="flex justify-center -mt-2">
              <span className="w-10 h-1 rounded-full bg-[#8C5214]/30" />
            </div>

            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
                Filter Menu
              </h2>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2]"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C5214]">
                Dietary Preference
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['all', 'veg', 'nonveg'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDietFilter(mode)}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors tap-press ${
                      dietFilter === mode
                        ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                        : 'border-[#8C5214]/20 bg-white text-[#2B0E12]'
                    }`}
                  >
                    {mode === 'all' ? 'All' : mode === 'veg' ? 'Veg Only' : 'Non-Veg'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOffersOnly((v) => !v)}
              className={`w-full min-h-[48px] flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition-colors tap-press ${
                offersOnly
                  ? 'border-[#45030D] bg-[#45030D]/10 text-[#2B0E12]'
                  : 'border-[#8C5214]/20 bg-white text-[#6A4B42]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#8C5214]" />
                Special Offers Only
              </span>
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                  offersOnly
                    ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                    : 'border-[#8C5214]/35'
                }`}
              >
                {offersOnly && <Check className="w-3 h-3" />}
              </span>
            </button>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDietFilter('all');
                  setOffersOnly(false);
                }}
                className="min-h-[48px] rounded-full border border-[#8C5214]/25 px-5 text-xs font-semibold text-[#2B0E12] tap-press"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                className="flex-1 min-h-[48px] rounded-full bg-[#45030D] text-sm font-semibold text-[#FCF5EB] tap-press"
              >
                Show {filteredItems.length} Dish{filteredItems.length === 1 ? '' : 'es'}
              </button>
            </div>
      </TopLayerSheet>

      <CustomizationModal item={customizeItem} onClose={() => setCustomizeItem(null)} />
    </div>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<MenuPageSkeleton />}>
      <MenuContent />
    </Suspense>
  );
}
