'use client';

import React from 'react';
import { Plus, Minus, Sparkles, SlidersHorizontal } from 'lucide-react';
import { MenuItem } from '@/types';
import { formatINR } from '@/lib/utils';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/components/Toast';

interface MenuItemCardProps {
  item: MenuItem;
  orderingEnabled?: boolean;
  onSelectForCustomize: (item: MenuItem) => void;
}

export function VegBadge({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border ${
        isVeg ? 'border-emerald-700' : 'border-amber-800'
      }`}
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    >
      <span
        className={`h-2 w-2 rounded-full ${isVeg ? 'bg-emerald-700' : 'bg-amber-800'}`}
      />
    </span>
  );
}

export function MenuItemCard({
  item,
  orderingEnabled = true,
  onSelectForCustomize,
}: MenuItemCardProps) {
  const { items: cartItems, addItem, updateQuantity } = useCart();
  const { showToast } = useToast();

  const isUnavailable = !item.isAvailable || item.isSoldOut;
  const hasCustomizations = (item.customizations || []).length > 0;
  const simpleCartLine = cartItems.find(
    (c) =>
      c.menuItem.id === item.id &&
      c.selectedCustomizations.length === 0 &&
      !c.notes
  );
  const totalQtyInCart = cartItems
    .filter((c) => c.menuItem.id === item.id)
    .reduce((s, c) => s + c.quantity, 0);

  const handleAddClick = () => {
    if (isUnavailable || !orderingEnabled) return;
    if (hasCustomizations) {
      onSelectForCustomize(item);
    } else {
      addItem(item, 1, []);
      showToast(`Added ${item.name} to cart`, 'success');
    }
  };

  return (
    <article
      className={`group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border transition-all ${
        isUnavailable
          ? 'border-[#8C5214]/15 bg-[#FCF5EB]/65 opacity-75'
          : 'border-[#8C5214]/18 bg-[#FCF5EB] shadow-[0_6px_24px_-12px_rgba(41,45,41,0.12)] hover:border-[#B16A10]'
      }`}
    >
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-[#EAD0AE]">
        <img
          src={item.imageUrl || '/images/coorg-cappuccino.jpg'}
          alt={item.name}
          loading="lazy"
          className={`h-full w-full object-cover transition-transform duration-500 ${
            isUnavailable ? 'grayscale-[40%]' : 'group-hover:scale-[1.03]'
          }`}
        />

        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex flex-wrap gap-1">
          {item.offerBadge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#45030D]/92 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-semibold text-[#FCF5EB] backdrop-blur-sm max-w-[140px] truncate">
              <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
              <span className="truncate">{item.offerBadge}</span>
            </span>
          )}
          {item.isSpecial && !item.offerBadge && (
            <span className="inline-flex items-center rounded-full bg-[#8C5214]/92 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-semibold text-[#FCF5EB] backdrop-blur-sm">
              Special
            </span>
          )}
        </div>

        {isUnavailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2B0E12]/45 backdrop-blur-[1px] p-2">
            <span className="rounded-full bg-[#FCF5EB] px-2.5 py-1 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#2B0E12] whitespace-nowrap">
              {item.isSoldOut ? 'Sold Out' : 'Unavailable'}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-4 lg:p-5 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1.5 mb-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <VegBadge isVeg={item.isVeg} />
              <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#8C5214] truncate">
                {item.categoryName}
              </span>
            </div>
            <span className="font-bold text-xs sm:text-base text-[#2B0E12] shrink-0">
              {formatINR(item.price)}
            </span>
          </div>

          <h3 className="font-display text-base sm:text-xl font-semibold leading-tight sm:leading-snug text-[#2B0E12] line-clamp-2 min-h-[2.45rem] sm:min-h-[3.25rem] mb-1 sm:mb-1.5">
            {item.name}
          </h3>

          <p className="text-[11px] sm:text-sm text-[#6A4B42] leading-snug sm:leading-relaxed line-clamp-2 min-h-[2rem] sm:min-h-[2.75rem] mb-2.5 sm:mb-4">
            {item.description}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-1.5 pt-2 sm:pt-3 border-t border-[#8C5214]/12 min-w-0">
          {hasCustomizations ? (
            <button
              type="button"
              onClick={() => onSelectForCustomize(item)}
              disabled={isUnavailable}
              className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-medium text-[#8C5214] hover:text-[#2B0E12] disabled:opacity-50 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="sm:hidden">Options</span>
              <span className="hidden sm:inline">Customizable</span>
            </button>
          ) : (
            <span className="hidden sm:inline text-xs text-[#6A4B42]">
              {isUnavailable ? 'Unavailable' : 'Fresh to order'}
            </span>
          )}

          {isUnavailable ? (
            <span className="ml-auto rounded-full bg-[#EAD0AE] px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[10px] sm:text-xs font-medium text-[#6A4B42] whitespace-nowrap">
              Unavailable
            </span>
          ) : !orderingEnabled ? (
            <span className="ml-auto rounded-full bg-[#EAD0AE] px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-[10px] sm:text-xs font-medium text-[#6A4B42] whitespace-nowrap">
              Paused
            </span>
          ) : !hasCustomizations && simpleCartLine ? (
            <div className="ml-auto inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[#45030D] bg-[#45030D] px-1.5 py-0.5 sm:px-2 sm:py-1 text-[#FCF5EB]">
              <button
                type="button"
                onClick={() =>
                  updateQuantity(simpleCartLine.cartLineId, simpleCartLine.quantity - 1)
                }
                className="rounded-full p-1 hover:bg-white/15"
                aria-label="Decrease quantity"
              >
                <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
              <span className="min-w-3.5 text-center text-[11px] sm:text-xs font-bold">
                {simpleCartLine.quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateQuantity(simpleCartLine.cartLineId, simpleCartLine.quantity + 1)
                }
                className="rounded-full p-1 hover:bg-white/15"
                aria-label="Increase quantity"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAddClick}
              className="ml-auto inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-[#45030D] px-3 py-1 sm:px-4 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              {totalQtyInCart > 0 ? `Add (${totalQtyInCart})` : 'Add'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
