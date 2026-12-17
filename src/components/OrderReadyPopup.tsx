'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BellRing, CheckCircle2, Sparkles, UtensilsCrossed, X } from 'lucide-react';
import { TopLayerSheet } from '@/components/TopLayerSheet';
import { CafeOrder } from '@/types';
import { formatINR } from '@/lib/utils';

interface OrderReadyPopupProps {
  order: CafeOrder | null;
  onClose: () => void;
  durationMs?: number;
}

export function OrderReadyPopup({
  order,
  onClose,
  durationMs = 15000,
}: OrderReadyPopupProps) {
  const [remainingMs, setRemainingMs] = useState(durationMs);

  useEffect(() => {
    if (!order) return;

    const startedAt = Date.now();
    const resetTimer = setTimeout(() => {
      setRemainingMs(durationMs);
    }, 0);

    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const next = Math.max(0, durationMs - elapsed);
      setRemainingMs(next);
      if (next <= 0) {
        clearInterval(interval);
        onClose();
      }
    }, 150);

    return () => {
      clearTimeout(resetTimer);
      clearInterval(interval);
    };
  }, [order, durationMs, onClose]);

  if (!order) return null;

  const activeItems = (order.items || []).filter((item) => !item.cancelled);
  const displayItems = activeItems.length > 0 ? activeItems : order.items || [];
  const totalCount = displayItems.reduce((sum, item) => sum + item.quantity, 0);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / durationMs) * 100));
  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));

  const isDineIn = order.orderType === 'dine_in';
  const serviceHint = isDineIn
    ? `${order.tableNumber ? `Table ${order.tableNumber}` : 'Dine-In'} · Fresh at the pass / table service`
    : 'Takeaway · Ready for collection at the counter';

  return (
    <TopLayerSheet
      open={Boolean(order)}
      onClose={onClose}
      ariaLabel={`Order ${order.orderNumber} is ready`}
      dialogClassName="p-3 sm:p-6 bg-[#2B0E12]/60 backdrop-blur-sm"
      panelClassName="animate-sheet-up sm:animate-app-enter w-full max-w-md overflow-hidden rounded-3xl border border-[#E2AA58]/40 bg-[#FCF5EB] shadow-[0_28px_70px_-14px_rgba(43,14,18,0.55)] mb-[max(0.75rem,env(safe-area-inset-bottom))] sm:mb-0"
    >
      {/* Signature Burgundy Celebration Header */}
      <div className="relative overflow-hidden bg-[#45030D] px-5 pt-5 pb-5 text-[#FCF5EB]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-14 h-44 w-44 rounded-full bg-[#E2AA58]/15 blur-2xl"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E2AA58]/35 bg-[#E2AA58]/15 text-[#E2AA58]">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl border border-[#E2AA58]/45 motion-safe:animate-ping"
              />
              <BellRing className="relative w-6 h-6" />
            </div>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#E2AA58]">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>Order Ready Now</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-tight text-[#FCF5EB] truncate">
                {order.orderNumber}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCF5EB]/10 text-[#FCF5EB]/85 hover:bg-[#FCF5EB]/20 transition-colors"
            aria-label="Dismiss Order Ready popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#2B0E12]/55 border border-[#E2AA58]/25 px-3 py-1 text-xs font-medium text-[#F5DFC2]">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#E2AA58] shrink-0" />
          <span>{serviceHint}</span>
        </p>

        {/* Smooth Auto-Dismiss Countdown Track */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1 bg-[#2B0E12]/50"
        >
          <div
            className="h-full bg-[#E2AA58] transition-[width] duration-150 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Warm Ivory Body */}
      <div className="p-5 space-y-4 text-[#2B0E12]">
        <div className="rounded-2xl border border-[#8C5214]/20 bg-[#F5DFC2]/55 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8C5214]">
            <span className="inline-flex items-center gap-1.5">
              <UtensilsCrossed className="w-3.5 h-3.5" />
              {totalCount} {totalCount === 1 ? 'Item' : 'Items'} Prepared
            </span>
            <span className="font-mono text-[#45030D]">{formatINR(order.totalAmount)}</span>
          </div>

          <ul className="space-y-1 text-xs sm:text-sm text-[#2B0E12]">
            {displayItems.slice(0, 3).map((item, idx) => (
              <li
                key={`${item.menuItemId}-${idx}`}
                className="flex items-center justify-between gap-2 font-medium"
              >
                <span className="truncate">
                  {item.quantity}× {item.name}
                </span>
                <span className="shrink-0 font-mono text-xs text-[#6A4B42]">
                  {formatINR(item.lineTotal)}
                </span>
              </li>
            ))}
            {displayItems.length > 3 && (
              <li className="text-[11px] font-semibold text-[#8C5214]">
                +{displayItems.length - 3} more item{displayItems.length - 3 > 1 ? 's' : ''}
              </li>
            )}
          </ul>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] text-xs font-semibold text-[#6A4B42] hover:bg-[#F5DFC2]/60 transition-colors whitespace-nowrap tap-press"
          >
            Got it · {secondsLeft}s
          </button>

          <Link
            href={`/orders/${order.id}`}
            onClick={onClose}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#45030D] px-4 text-xs sm:text-sm font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] shadow-md transition-colors whitespace-nowrap tap-press"
          >
            <span>View Order</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        </div>
      </div>
    </TopLayerSheet>
  );
}
