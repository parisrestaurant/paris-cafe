'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, ShoppingBag, Sparkles, ArrowRight } from 'lucide-react';
import { useCatalog } from '@/context/CatalogContext';
import { useCart } from '@/context/CartContext';
import { MenuItem } from '@/types';
import { MenuItemCard } from '@/components/MenuItemCard';
import { CustomizationModal } from '@/components/CustomizationModal';
import { MenuPageSkeleton } from '@/components/PageSkeletons';
import { formatINR } from '@/lib/utils';

function MenuContent() {
  const searchParams = useSearchParams();
  const initialCat = searchParams.get('category') || 'all';

  const { settings, categories, items, loading: catalogLoading } = useCatalog();
  const { totalItems, subtotal } = useCart();

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customizeItem, setCustomizeItem] = useState<MenuItem | null>(null);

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

      if (q) {
        const hay = `${item.name} ${item.description} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategory, dietFilter, searchQuery]);

  if (catalogLoading) {
    return (
      <MenuPageSkeleton
        categoryCount={Math.max(5, activeCategories.length || 6)}
        cardCount={Math.min(6, Math.max(4, items.length || 6))}
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 sm:py-8 sm:px-6 lg:px-8 space-y-4 sm:space-y-8 pb-32">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 border-b border-[#8C5214]/15 pb-3 sm:pb-6">
        <div>
          <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
            {settings.businessName} · {settings.address}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#2B0E12]">
            Digital Menu
          </h1>
          <p className="hidden md:block text-sm text-[#6A4B42] mt-1">
            {settings.menuAvailable
              ? 'Freshly prepared to order. Browse freely—sign in with Google & verify mobile only at checkout.'
              : 'Menu ordering is currently paused by the cafe.'}
          </p>
        </div>

        <div className="hidden md:flex flex-row items-center gap-3">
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
        </div>
      </div>

      {/* Mobile Sticky Filter & Category Rail */}
      <div className="sticky top-[57px] z-30 bg-[#F5DFC2]/95 backdrop-blur-md -mx-4 px-4 pt-2 pb-2.5 border-b border-[#8C5214]/12 space-y-2.5 md:static md:bg-transparent md:backdrop-blur-none md:border-none md:p-0 md:m-0 md:space-y-0">
        <div className="flex md:hidden items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6A4B42] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes..."
              className="w-full rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] pl-9 pr-3 py-1.5 text-sm text-[#2B0E12] placeholder:text-[#6A4B42]/65 focus:border-[#45030D] focus:outline-none"
            />
          </div>
          <div className="inline-flex rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] p-0.5 shrink-0">
            {(['all', 'veg', 'nonveg'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDietFilter(mode)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  dietFilter === mode
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'text-[#6A4B42] hover:text-[#2B0E12]'
                }`}
              >
                {mode === 'all' ? 'All' : mode === 'veg' ? 'Veg' : 'Non-Veg'}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 md:pb-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            selectedCategory === 'all'
              ? 'bg-[#45030D] text-[#FCF5EB]'
              : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12] hover:border-[#45030D]'
          }`}
        >
          All
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('specials')}
          className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            selectedCategory === 'specials'
              ? 'bg-[#8C5214] text-[#FCF5EB]'
              : 'border border-[#8C5214]/25 bg-[#FCF5EB] text-[#8C5214] hover:bg-[#8C5214]/10'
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
            className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              selectedCategory === cat.id
                ? 'bg-[#45030D] text-[#FCF5EB]'
                : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12] hover:border-[#45030D]'
            }`}
          >
            {cat.name}
          </button>
        ))}
        </div>
      </div>

      {!settings.menuAvailable ? (
        <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-12 text-center space-y-2">
          <h2 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Kitchen Menu Temporarily Closed
          </h2>
          <p className="text-sm text-[#6A4B42]">
            Operating hours: {settings.operatingHoursText}. Please check back shortly.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-12 text-center space-y-3">
          <p className="font-display text-2xl font-semibold text-[#2B0E12]">
            No dishes match your filter
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setDietFilter('all');
              setSearchQuery('');
            }}
            className="rounded-full bg-[#45030D] px-5 py-2 text-xs font-semibold text-[#FCF5EB]"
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
              onSelectForCustomize={setCustomizeItem}
            />
          ))}
        </div>
      )}

      {/* Floating Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-[74px] md:bottom-6 inset-x-0 z-30 mx-auto max-w-xl px-4">
          <Link
            href="/cart"
            className="flex items-center justify-between rounded-full bg-[#2B0E12] px-5 py-3.5 text-[#FCF5EB] shadow-xl hover:bg-[#45030D] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#B16A10] text-xs font-bold text-[#2B0E12]">
                {totalItems}
              </span>
              <div className="leading-tight">
                <span className="text-xs text-[#FCF5EB]/75 block">Ready to checkout</span>
                <span className="text-sm font-semibold">{formatINR(subtotal)} subtotal</span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
              <ShoppingBag className="w-4 h-4" />
              View Cart
              <ArrowRight className="w-4 h-4" />
            </span>
          </Link>
        </div>
      )}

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
