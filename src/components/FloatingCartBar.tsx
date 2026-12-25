'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { useBackClose } from '@/lib/useBackClose';
import { formatINR, isAdminRole } from '@/lib/utils';

export function FloatingCartBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { items, totalItems, subtotal, updateQuantity, removeItem } = useCart();
  const { settings } = useCatalog();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const isAdmin = isAdminRole(profile?.role);

  const [expanded, setExpanded] = useState(false);
  const [bumpAnim, setBumpAnim] = useState(false);
  const prevCountRef = useRef(totalItems);

  useBackClose(expanded, () => setExpanded(false));

  // Hide on Checkout (/cart) and operational dashboards (/admin, /kot, /staff)
  const isHiddenRoute =
    pathname === '/cart' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/kot') ||
    pathname.startsWith('/staff');

  // Auto-collapse when cart empties or route becomes hidden
  const isOpen = expanded && totalItems > 0 && !isHiddenRoute;

  // Subtle pulse/pop when items are added
  useEffect(() => {
    if (totalItems > prevCountRef.current) {
      const t1 = setTimeout(() => setBumpAnim(true), 0);
      const t2 = setTimeout(() => setBumpAnim(false), 320);
      prevCountRef.current = totalItems;
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
    prevCountRef.current = totalItems;
  }, [totalItems]);

  const estimatedTotal = useMemo(() => {
    const tax = subtotal * ((settings.taxPercentage || 0) / 100);
    const service = subtotal * ((settings.serviceChargePercentage || 0) / 100);
    return Math.round((subtotal + tax + service) * 100) / 100;
  }, [subtotal, settings.taxPercentage, settings.serviceChargePercentage]);

  if (isHiddenRoute || totalItems <= 0 || !settings.orderingEnabled || isAdmin) return null;

  return (
    <>
      {/* Backdrop scrim when Expanded Quick Preview is open */}
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-[#2B0E12]/45 backdrop-blur-xs"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Cart Container pinned safely above Mobile Bottom Nav */}
      <div className="no-print fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] md:bottom-6 inset-x-0 z-40 mx-auto max-w-lg px-3.5 pointer-events-none">
        {isOpen ? (
          /* Expanded State: Quick Preview Bottom Sheet Card (Reference Design) */
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Quick Cart Preview"
            className="animate-sheet-up pointer-events-auto overflow-hidden rounded-[26px] border border-[#8C5214]/30 bg-[#45030D] text-[#FCF5EB] shadow-[0_20px_48px_-12px_rgba(43,14,18,0.68)]"
          >
            {/* Burgundy Top Bar */}
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left tap-press"
            >
              <div className="flex items-center gap-3">
                <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/12">
                  <ShoppingBag className="w-4 h-4 text-[#FCF5EB]" />
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FCF5EB] px-1 text-[10px] font-bold text-[#45030D]">
                    {totalItems}
                  </span>
                </span>
                <span className="text-sm font-semibold text-[#FCF5EB]">
                  {totalItems} {totalItems === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-base font-bold text-[#FCF5EB]">
                  {formatINR(subtotal)}
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-[#FCF5EB]">
                  <ChevronDown className="w-4 h-4" />
                </span>
              </div>
            </button>

            {/* Inner Warm Cream Cart Items List */}
            <div className="mx-2.5 rounded-2xl bg-[#FCF5EB] text-[#2B0E12] shadow-inner overflow-hidden">
              <div className="max-h-[40dvh] overflow-y-auto divide-y divide-[#8C5214]/12 px-3">
                {items.map((ci) => {
                  const customDelta = ci.selectedCustomizations.reduce(
                    (s, c) => s + c.priceDelta,
                    0
                  );
                  const unitPrice = ci.menuItem.price + customDelta;
                  const lineTotal = unitPrice * ci.quantity;

                  return (
                    <div
                      key={ci.cartLineId}
                      className="flex items-center justify-between gap-2.5 py-2.5 min-w-0"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={ci.menuItem.imageUrl || '/images/coorg-cappuccino.jpg'}
                          alt={ci.menuItem.name}
                          className="h-11 w-11 rounded-xl object-cover bg-[#EAD0AE] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-[#2B0E12] truncate">
                            {ci.menuItem.name}
                          </p>
                          {ci.selectedCustomizations.length > 0 && (
                            <p className="text-[10px] text-[#6A4B42] truncate">
                              {ci.selectedCustomizations
                                .map((c) => c.optionLabel)
                                .join(' · ')}
                            </p>
                          )}
                          <p className="text-[11px] font-medium text-[#8C5214]">
                            {formatINR(unitPrice)} each
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2] px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(ci.cartLineId, ci.quantity - 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[#2B0E12] hover:bg-white/60 tap-press"
                            aria-label={`Decrease ${ci.menuItem.name}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="min-w-4 text-center text-xs font-bold text-[#2B0E12]">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(ci.cartLineId, ci.quantity + 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[#2B0E12] hover:bg-white/60 tap-press"
                            aria-label={`Increase ${ci.menuItem.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="min-w-[46px] text-right text-xs font-bold text-[#2B0E12]">
                          {formatINR(lineTotal)}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            removeItem(ci.cartLineId);
                            showToast(`Removed ${ci.menuItem.name} from cart`, 'info');
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-[#6A4B42] hover:bg-red-50 hover:text-red-700"
                          aria-label={`Remove ${ci.menuItem.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-[#8C5214]/15 bg-[#F5DFC2]/50 px-3.5 py-2 text-xs">
                <span className="text-[#6A4B42] font-medium">
                  Subtotal{estimatedTotal > subtotal ? ` (Est. ${formatINR(estimatedTotal)} w/ tax)` : ''}
                </span>
                <span className="font-bold text-[#2B0E12]">{formatINR(subtotal)}</span>
              </div>
            </div>

            {/* Prominent Proceed to Checkout CTA */}
            <div className="p-3">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  router.push('/cart');
                }}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-[#FCF5EB] px-6 py-3 text-sm font-semibold text-[#2B0E12] shadow-sm hover:bg-[#F5DFC2] transition-colors tap-press"
              >
                Proceed to Checkout
                <ArrowRight className="w-4 h-4 text-[#45030D]" />
              </button>
            </div>
          </section>
        ) : (
          /* Collapsed State: Floating Burgundy Pill Summary (Reference Design) */
          <div
            className={`animate-sheet-up pointer-events-auto flex items-center justify-between gap-2 rounded-full border border-[#8C5214]/35 bg-[#45030D] p-1.5 pl-3.5 text-[#FCF5EB] shadow-[0_14px_34px_-10px_rgba(43,14,18,0.68)] transition-transform duration-200 ${
              bumpAnim ? 'scale-[1.03]' : 'scale-100'
            }`}
          >
            {/* Tap Summary Area to Open Expandable Quick Preview */}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-expanded={false}
              aria-label="Preview cart items"
              className="flex flex-1 items-center gap-3 min-w-0 py-1 text-left tap-press"
            >
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-white/12 shrink-0">
                <ShoppingBag className="w-4 h-4 text-[#FCF5EB]" />
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FCF5EB] px-1 text-[10px] font-bold text-[#45030D]">
                  {totalItems}
                </span>
              </span>

              <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
                <span className="font-semibold text-[#FCF5EB] whitespace-nowrap">
                  {totalItems} {totalItems === 1 ? 'Item' : 'Items'}
                </span>
                <span className="text-[#FCF5EB]/40">|</span>
                <span className="font-bold text-[#FCF5EB] whitespace-nowrap">
                  {formatINR(subtotal)}
                </span>
                <ChevronUp className="w-3.5 h-3.5 text-[#E2AA58] shrink-0" />
              </div>
            </button>

            {/* View Cart CTA */}
            <Link
              href="/cart"
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FCF5EB] px-4 py-2 text-xs font-semibold text-[#2B0E12] shadow-xs hover:bg-[#F5DFC2] transition-colors shrink-0 tap-press"
            >
              View Cart
              <ArrowRight className="w-3.5 h-3.5 text-[#45030D]" />
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
