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
  adminPreview?: boolean;
  onSelectForCustomize: (item: MenuItem) => void;
}

export function VegBadge({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border shrink-0 ${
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
  adminPreview = false,
  onSelectForCustomize,
}: MenuItemCardProps) {
  const { items: cartItems, addItem, updateQuantity } = useCart();
  const { showToast } = useToast();

  const isUnavailable = !item.isAvailable || item.isSoldOut;
  const canOrder = !isUnavailable && orderingEnabled && !adminPreview;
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
    if (!canOrder) return;
    if (hasCustomizations) {
      onSelectForCustomize(item);
    } else {
      addItem(item, 1, []);
      showToast(`Added ${item.name} to cart`, 'success');
    }
  };

  const badgeText =
    item.offerBadge ||
    (item.isSpecial ? "Today's Special" : item.isFeatured ? 'Bestseller' : '');

  return (
    <article
      className={`group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border transition-all ${
        isUnavailable || !orderingEnabled
          ? 'border-[#8C5214]/15 bg-[#FCF5EB]/70 opacity-80'
          : 'border-[#8C5214]/18 bg-[#FCF5EB] shadow-[0_8px_24px_-14px_rgba(43,14,18,0.16)] hover:border-[#B16A10]'
      }`}
    >
      <div
        className={`relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-[#EAD0AE] ${
          hasCustomizations && canOrder ? 'cursor-pointer' : ''
        }`}
        onClick={() => {
          if (hasCustomizations && canOrder) {
            onSelectForCustomize(item);
          }
        }}
      >
        <img
          src={item.imageUrl || '/images/coorg-cappuccino.jpg'}
          alt={item.name}
          loading="lazy"
          className={`h-full w-full object-cover transition-transform duration-500 ${
            isUnavailable || !orderingEnabled
              ? 'grayscale-[35%]'
              : 'group-hover:scale-[1.03]'
          }`}
        />

        {badgeText && (
          <div className="absolute top-2 left-2 sm:top-3 sm:left-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#45030D]/92 px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-[#FCF5EB] backdrop-blur-xs shadow-xs max-w-[140px] truncate">
              {item.offerBadge && <Sparkles className="w-2.5 h-2.5 shrink-0" />}
              <span className="truncate">{badgeText}</span>
            </span>
          </div>
        )}

        {totalQtyInCart > 0 && !isUnavailable && (
          <span className="absolute top-2 right-2 sm:top-3 sm:right-3 rounded-full bg-[#2B0E12]/90 px-2 py-0.5 text-[10px] font-bold text-[#FCF5EB] backdrop-blur-xs">
            {totalQtyInCart} in tray
          </span>
        )}

        {isUnavailable ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2B0E12]/45 backdrop-blur-[1px] p-2">
            <span className="rounded-full bg-[#FCF5EB] px-2.5 py-1 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#2B0E12] whitespace-nowrap">
              {item.isSoldOut ? 'Sold Out' : 'Unavailable'}
            </span>
          </div>
        ) : !orderingEnabled ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2B0E12]/35 backdrop-blur-[1px] p-2">
            <span className="rounded-full bg-[#FCF5EB]/95 border border-[#8C5214]/25 px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-[#45030D] whitespace-nowrap shadow-xs">
              Ordering Paused
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3 sm:p-4 min-w-0">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <VegBadge isVeg={item.isVeg} />
              <span className="text-[10px] font-medium uppercase tracking-wider text-[#8C5214] truncate">
                {item.categoryName}
              </span>
            </div>
            {hasCustomizations && (
              <button
                type="button"
                onClick={() => canOrder && onSelectForCustomize(item)}
                disabled={!canOrder}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8C5214] hover:text-[#45030D] disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                title={
                  adminPreview
                    ? 'Ordering disabled for admin accounts'
                    : !orderingEnabled
                    ? 'Online ordering is currently paused'
                    : 'Customize options'
                }
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span className="hidden sm:inline">Options</span>
              </button>
            )}
          </div>

          <h3 className="font-display text-base sm:text-xl font-semibold leading-snug text-[#2B0E12] line-clamp-2">
            {item.name}
          </h3>

          <p className="text-[11px] sm:text-xs text-[#6A4B42] leading-relaxed line-clamp-2">
            {item.description}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-[#8C5214]/12 min-w-0">
          <span className="font-sans text-sm sm:text-base font-bold text-[#2B0E12] shrink-0">
            {formatINR(item.price)}
          </span>

          {isUnavailable ? (
            <span className="rounded-full bg-[#EAD0AE] px-2.5 py-1 text-[10px] sm:text-xs font-medium text-[#6A4B42] whitespace-nowrap">
              {item.isSoldOut ? 'Sold Out' : 'Unavailable'}
            </span>
          ) : !orderingEnabled ? (
            <span className="rounded-full border border-[#8C5214]/25 bg-[#EAD0AE]/80 px-2.5 py-1 text-[10px] sm:text-xs font-semibold text-[#6A4B42] whitespace-nowrap">
              Orders Off
            </span>
          ) : adminPreview ? (
            <span className="rounded-full border border-[#45030D]/20 bg-[#F5DFC2] px-2.5 py-1 text-[10px] sm:text-xs font-semibold text-[#45030D] whitespace-nowrap">
              Live (Admin)
            </span>
          ) : !hasCustomizations && simpleCartLine ? (
            <div className="inline-flex items-center gap-1 rounded-full bg-[#45030D] px-1.5 py-1 text-[#FCF5EB] shadow-xs">
              <button
                type="button"
                onClick={() =>
                  updateQuantity(simpleCartLine.cartLineId, simpleCartLine.quantity - 1)
                }
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 tap-press"
                aria-label="Decrease quantity"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-4 text-center text-xs font-bold">
                {simpleCartLine.quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateQuantity(simpleCartLine.cartLineId, simpleCartLine.quantity + 1)
                }
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 tap-press"
                aria-label="Increase quantity"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAddClick}
              aria-label={`Add ${item.name} to cart`}
              className="flex h-9 w-9 sm:w-auto sm:px-3.5 items-center justify-center gap-1.5 rounded-full bg-[#45030D] text-[#FCF5EB] hover:bg-[#320209] shadow-xs transition-colors tap-press"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline text-xs font-semibold">
                {totalQtyInCart > 0 ? `Add (${totalQtyInCart})` : 'Add'}
              </span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
