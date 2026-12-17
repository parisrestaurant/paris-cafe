'use client';

import React from 'react';
import { Loader2, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';

export function SkeletonBox({
  className = '',
  tone = 'light',
}: {
  className?: string;
  tone?: 'light' | 'dark';
}) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-xl ${
        tone === 'dark' ? 'skeleton-shimmer-dark' : 'skeleton-shimmer'
      } ${className}`}
    />
  );
}

/** Matches MenuItemCard.tsx 1:1 (mobile 2-col compact & desktop 3-col editorial) */
export function MenuCardSkeleton() {
  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] shadow-[0_6px_24px_-12px_rgba(41,45,41,0.12)]">
      <SkeletonBox className="aspect-[4/3] w-full shrink-0 rounded-none" />
      <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-4 lg:p-5 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <SkeletonBox className="h-3.5 w-20" />
            <SkeletonBox className="h-4 w-12" />
          </div>
          <SkeletonBox className="h-4 sm:h-5 w-4/5 mb-1.5" />
          <SkeletonBox className="h-3 sm:h-3.5 w-full mb-1" />
          <SkeletonBox className="h-3 sm:h-3.5 w-2/3 mb-3 sm:mb-4" />
        </div>
        <div className="mt-auto flex items-center justify-between gap-1.5 pt-2 sm:pt-3 border-t border-[#8C5214]/12">
          <SkeletonBox className="h-3 w-16 hidden sm:block" />
          <SkeletonBox className="ml-auto h-7 sm:h-8 w-16 sm:w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** Matches src/app/page.tsx layout 1:1 on both Mobile App view and Desktop Editorial view */
export function HomePageSkeleton({ cardCount = 6 }: { cardCount?: number }) {
  return (
    <div aria-label="Loading Paris Cafe" className="space-y-10 md:space-y-16 pb-16">
      {/* Mobile App Hero Skeleton (matches lines 37-158 of page.tsx) */}
      <section className="md:hidden px-4 pt-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBox className="h-3.5 w-40" />
          <SkeletonBox className="h-3.5 w-24" />
        </div>

        <div className="rounded-3xl bg-[#45030D] p-5 space-y-4 shadow-[0_18px_40px_-18px_rgba(69,3,13,0.55)]">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <SkeletonBox tone="dark" className="h-3 w-28" />
              <SkeletonBox tone="dark" className="h-7 w-48" />
            </div>
            <SkeletonBox tone="dark" className="h-11 w-11 rounded-full shrink-0" />
          </div>
          <SkeletonBox tone="dark" className="h-3.5 w-5/6" />
          <SkeletonBox tone="dark" className="h-14 w-full rounded-2xl" />
          <SkeletonBox tone="dark" className="h-11 w-full rounded-full" />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] py-2.5 px-1.5"
            >
              <SkeletonBox className="h-5 w-5 rounded-md" />
              <SkeletonBox className="h-3 w-11" />
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <SkeletonBox className="h-8 w-8 rounded-xl shrink-0" />
              <div className="space-y-1">
                <SkeletonBox className="h-3.5 w-28" />
                <SkeletonBox className="h-3 w-40" />
              </div>
            </div>
            <SkeletonBox className="h-6 w-12 rounded-full shrink-0" />
          </div>
          <SkeletonBox className="h-2 w-full rounded-full" />
        </div>

        <div className="rounded-3xl bg-[#45030D] p-4 flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1">
            <SkeletonBox tone="dark" className="h-5 w-24 rounded-full" />
            <SkeletonBox tone="dark" className="h-6 w-40" />
            <SkeletonBox tone="dark" className="h-3.5 w-32" />
          </div>
          <SkeletonBox tone="dark" className="h-20 w-20 rounded-full shrink-0" />
        </div>
      </section>

      {/* Desktop / Tablet Editorial Hero Skeleton (matches lines 161-305 of page.tsx) */}
      <section className="hidden md:block border-b border-[#8C5214]/15 bg-[#EAD0AE]/60">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid items-center gap-6 lg:gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6 lg:order-2">
              <div className="relative mx-auto max-w-xl lg:max-w-none">
                <div className="rounded-t-[4.5rem] rounded-b-2xl overflow-hidden border border-[#8C5214]/25 bg-[#FCF5EB] p-2.5">
                  <SkeletonBox className="rounded-t-[4rem] rounded-b-xl aspect-[4/3] w-full" />
                </div>
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB]/95 px-5 py-3.5 shadow-lg -mt-10 mx-6 relative z-10">
                  <div className="space-y-1.5">
                    <SkeletonBox className="h-3 w-36" />
                    <SkeletonBox className="h-4 w-44" />
                  </div>
                  <SkeletonBox className="h-8 w-24 rounded-full" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 lg:order-1 space-y-5">
              <SkeletonBox className="h-6 w-52 rounded-full" />
              <SkeletonBox className="h-12 lg:h-14 w-4/5" />
              <SkeletonBox className="h-5 w-full max-w-lg" />
              <SkeletonBox className="h-5 w-2/3 max-w-md" />
              <div className="grid grid-cols-3 gap-3 pt-1">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className={`rounded-2xl p-4 space-y-3 ${
                      i === 0
                        ? 'bg-[#45030D]'
                        : 'border border-[#8C5214]/25 bg-[#FCF5EB]'
                    }`}
                  >
                    <SkeletonBox tone={i === 0 ? 'dark' : 'light'} className="h-5 w-5 rounded-md" />
                    <div className="space-y-1.5">
                      <SkeletonBox tone={i === 0 ? 'dark' : 'light'} className="h-4 w-20" />
                      <SkeletonBox tone={i === 0 ? 'dark' : 'light'} className="h-3 w-16" />
                    </div>
                  </div>
                ))}
              </div>
              <SkeletonBox className="h-12 w-full max-w-xl rounded-r-xl" />
              <div className="flex flex-wrap gap-6 pt-1">
                <SkeletonBox className="h-4 w-32" />
                <SkeletonBox className="h-4 w-28" />
                <SkeletonBox className="h-4 w-24" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured / Specials Grid Skeleton */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-2">
            <SkeletonBox className="h-3 w-28" />
            <SkeletonBox className="h-8 w-52" />
          </div>
          <SkeletonBox className="h-8 w-24 rounded-full" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
          {Array.from({ length: cardCount }).map((_, i) => (
            <MenuCardSkeleton key={i} />
          ))}
        </div>
      </section>
    </div>
  );
}

/** Matches src/app/menu/page.tsx layout 1:1 (mobile sticky search + diet pills + category rail + grid) */
export function MenuPageSkeleton({
  cardCount = 6,
  categoryCount = 6,
}: {
  cardCount?: number;
  categoryCount?: number;
}) {
  return (
    <div
      aria-label="Loading Digital Menu"
      className="mx-auto max-w-7xl px-4 py-4 sm:py-8 sm:px-6 lg:px-8 space-y-4 sm:space-y-8 pb-32"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 border-b border-[#8C5214]/15 pb-3 sm:pb-6">
        <div className="space-y-2">
          <SkeletonBox className="h-3 w-48" />
          <SkeletonBox className="h-9 sm:h-12 w-48 sm:w-64" />
          <SkeletonBox className="hidden md:block h-4 w-96" />
        </div>
        <div className="hidden md:flex items-center gap-3">
          <SkeletonBox className="h-10 w-64 rounded-full" />
          <SkeletonBox className="h-10 w-44 rounded-full" />
        </div>
      </div>

      <div className="space-y-2.5 md:space-y-0">
        {/* Mobile search + veg toggle */}
        <div className="flex md:hidden items-center gap-2">
          <SkeletonBox className="h-9 flex-1 rounded-full" />
          <SkeletonBox className="h-9 w-32 rounded-full shrink-0" />
        </div>

        {/* Category Pill Rail */}
        <div className="flex items-center gap-2 overflow-hidden">
          {Array.from({ length: categoryCount }).map((_, i) => (
            <SkeletonBox key={i} className="h-8 sm:h-9 w-20 sm:w-24 rounded-full shrink-0" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
        {Array.from({ length: cardCount }).map((_, i) => (
          <MenuCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/** Matches src/app/loyalty/page.tsx layout 1:1 (avatar header + 5x2 stamp grid + QR card) */
export function LoyaltyPageSkeleton({ stampCount = 10 }: { stampCount?: number }) {
  return (
    <div
      aria-label="Loading Loyalty Card"
      className="mx-auto max-w-5xl px-4 py-4 sm:py-8 sm:px-6 lg:px-8 space-y-5 sm:space-y-8 pb-28"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 border-b border-[#8C5214]/15 pb-3.5 sm:pb-4">
        <div className="flex items-start gap-3">
          <SkeletonBox className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl shrink-0" />
          <div className="space-y-2">
            <SkeletonBox className="h-3 w-40" />
            <SkeletonBox className="h-8 sm:h-11 w-48 sm:w-64" />
            <SkeletonBox className="h-3.5 w-36" />
          </div>
        </div>
        <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3">
          <SkeletonBox className="h-16 sm:w-32 rounded-2xl" />
          <SkeletonBox className="h-16 sm:w-32 rounded-2xl" />
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-4 sm:p-8 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 mb-4 sm:mb-6">
            <div className="flex items-center gap-3">
              <SkeletonBox className="w-10 h-10 rounded-full" />
              <div className="space-y-1.5">
                <SkeletonBox className="h-6 w-44" />
                <SkeletonBox className="h-3.5 w-52" />
              </div>
            </div>
            <SkeletonBox className="h-6 w-14 rounded-full" />
          </div>

          <div className="grid grid-cols-5 gap-2.5 sm:gap-4">
            {Array.from({ length: stampCount }).map((_, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1">
                <SkeletonBox className="w-full aspect-square max-w-[62px] rounded-full" />
                <SkeletonBox className="h-2.5 w-5" />
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-[#8C5214]/15 flex items-center justify-between gap-2">
            <SkeletonBox className="h-3.5 w-48" />
            <SkeletonBox className="h-3.5 w-28" />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-3xl border border-[#8C5214]/25 bg-[#EAD0AE]/70 p-6 sm:p-8 flex flex-col items-center justify-between space-y-4">
          <div className="space-y-2 flex flex-col items-center">
            <SkeletonBox className="h-6 w-28 rounded-full" />
            <SkeletonBox className="h-7 w-48" />
            <SkeletonBox className="h-3.5 w-56" />
          </div>
          <div className="rounded-3xl border border-[#8C5214]/20 bg-white p-5">
            <SkeletonBox className="h-[180px] w-[180px] rounded-xl" />
          </div>
          <SkeletonBox className="h-8 w-40 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** Matches src/app/orders/page.tsx layout 1:1 */
export function OrdersPageSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      aria-label="Loading Orders"
      className="mx-auto max-w-4xl px-4 py-4 sm:py-8 sm:px-6 space-y-4 sm:space-y-6 pb-28"
    >
      <div className="flex items-center justify-between">
        <SkeletonBox className="h-9 w-36" />
        <SkeletonBox className="h-9 w-24 rounded-full" />
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-full border border-[#8C5214]/15 bg-[#FCF5EB] p-1">
        <SkeletonBox className="h-10 w-full rounded-full" />
        <SkeletonBox className="h-10 w-full rounded-full" />
      </div>

      <div className="space-y-4">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <SkeletonBox className="h-5 w-28" />
                <SkeletonBox className="h-5 w-20 rounded-full" />
              </div>
              <SkeletonBox className="h-5 w-16" />
            </div>
            <div className="flex flex-wrap gap-2">
              <SkeletonBox className="h-6 w-28 rounded-full" />
              <SkeletonBox className="h-6 w-32 rounded-full" />
            </div>
            <div className="pt-2 border-t border-[#8C5214]/12 flex items-center justify-between">
              <SkeletonBox className="h-3.5 w-36" />
              <SkeletonBox className="h-7 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Matches src/app/orders/[id]/page.tsx single live tracking card 1:1 */
export function OrderDetailSkeleton() {
  return (
    <div
      aria-label="Loading Order Status"
      className="mx-auto max-w-3xl px-4 py-6 sm:py-8 sm:px-6 space-y-6 pb-28"
    >
      <SkeletonBox className="h-4 w-24" />
      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#8C5214]/15 pb-5">
          <div className="space-y-2">
            <SkeletonBox className="h-3 w-44" />
            <SkeletonBox className="h-8 w-40" />
            <SkeletonBox className="h-3.5 w-52" />
          </div>
          <SkeletonBox className="h-7 w-24 rounded-full" />
        </div>

        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((step) => (
            <div
              key={step}
              className="flex items-center justify-between rounded-2xl border border-[#8C5214]/15 px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <SkeletonBox className="h-5 w-5 rounded-full shrink-0" />
                <div className="space-y-1.5">
                  <SkeletonBox className="h-4 w-32" />
                  <SkeletonBox className="h-3 w-44" />
                </div>
              </div>
              <SkeletonBox className="h-3.5 w-14" />
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-[#8C5214]/15 space-y-3">
          <SkeletonBox className="h-6 w-36" />
          <SkeletonBox className="h-5 w-full" />
          <SkeletonBox className="h-5 w-4/5" />
        </div>
      </div>
    </div>
  );
}

/** Matches src/app/profile/page.tsx layout 1:1 */
export function ProfilePageSkeleton() {
  return (
    <div
      aria-label="Loading Profile"
      className="mx-auto max-w-4xl px-4 py-4 sm:py-8 sm:px-6 space-y-5 sm:space-y-6 pb-28"
    >
      <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <SkeletonBox className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl shrink-0" />
          <div className="space-y-2">
            <SkeletonBox className="h-7 w-40 sm:w-52" />
            <SkeletonBox className="h-3.5 w-48" />
            <SkeletonBox className="h-3 w-44" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBox className="h-9 w-36 rounded-full" />
          <SkeletonBox className="h-9 w-24 rounded-full" />
        </div>
      </div>

      <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <SkeletonBox className="h-6 w-40" />
          <SkeletonBox className="h-4 w-20" />
        </div>
        <SkeletonBox className="h-28 w-full rounded-2xl" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-5 space-y-3">
          <SkeletonBox className="h-5 w-36" />
          <SkeletonBox className="h-12 w-full rounded-xl" />
        </div>
        <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-5 space-y-3">
          <SkeletonBox className="h-5 w-36" />
          <SkeletonBox className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/** Matches src/app/review/page.tsx centered arch card 1:1 */
export function ReviewPageSkeleton() {
  return (
    <div
      aria-label="Loading Review Page"
      className="mx-auto max-w-3xl px-4 py-8 sm:py-12 sm:px-6 pb-24"
    >
      <div className="rounded-3xl sm:rounded-t-[6rem] sm:rounded-b-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-6 sm:p-10 flex flex-col items-center text-center space-y-5 shadow-sm">
        <SkeletonBox className="h-14 w-36 rounded-2xl" />
        <SkeletonBox className="h-6 w-48 rounded-full" />
        <SkeletonBox className="h-10 sm:h-12 w-4/5" />
        <SkeletonBox className="h-4 w-3/4" />
        <SkeletonBox className="h-7 w-44" />
        <SkeletonBox className="h-12 w-48 rounded-full" />
        <div className="w-full pt-6 border-t border-[#8C5214]/15 grid gap-3 sm:grid-cols-2">
          <SkeletonBox className="h-20 w-full rounded-2xl" />
          <SkeletonBox className="h-20 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** Matches src/app/admin/page.tsx sidebar + content layout 1:1 */
export function AdminDashboardSkeleton() {
  return (
    <div
      aria-label="Loading Admin Control Center"
      className="w-full min-h-[calc(100vh-4rem)] px-3 py-4 sm:px-5 lg:px-6 lg:py-5 pb-20 lg:pb-6"
    >
      <div className="grid gap-5 lg:grid-cols-[260px_1fr] items-start">
        <aside className="hidden lg:flex flex-col justify-between rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 min-h-[calc(100vh-6rem)]">
          <div className="space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-[#8C5214]/15">
              <SkeletonBox className="w-10 h-10 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <SkeletonBox className="h-5 w-28" />
                <SkeletonBox className="h-3 w-20" />
              </div>
            </div>
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <SkeletonBox key={i} className="h-10 w-full rounded-xl" />
              ))}
            </div>
          </div>
          <SkeletonBox className="h-12 w-full rounded-xl" />
        </aside>

        <div className="space-y-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <SkeletonBox className="h-8 w-64" />
              <SkeletonBox className="h-3.5 w-72" />
            </div>
            <SkeletonBox className="h-10 w-64 rounded-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] p-5 flex items-center justify-between"
              >
                <div className="space-y-2">
                  <SkeletonBox className="h-3 w-24" />
                  <SkeletonBox className="h-8 w-20" />
                </div>
                <SkeletonBox className="h-11 w-11 rounded-2xl" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Matches src/app/kot/page.tsx Kanban 4-column board 1:1 */
export function KotDashboardSkeleton() {
  return (
    <div
      aria-label="Loading Kitchen Display"
      className="w-full min-h-[calc(100vh-4rem)] px-3 py-4 sm:px-5 lg:px-6 lg:py-5 space-y-5 pb-20 lg:pb-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5">
        <div className="flex items-center gap-3.5">
          <SkeletonBox className="h-12 w-12 rounded-2xl shrink-0" />
          <div className="space-y-2">
            <SkeletonBox className="h-8 w-56" />
            <SkeletonBox className="h-3.5 w-64" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SkeletonBox className="h-9 w-52 rounded-full" />
          <SkeletonBox className="h-9 w-28 rounded-full" />
          <SkeletonBox className="h-9 w-40 rounded-full" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 items-start">
        {[0, 1, 2, 3].map((col) => (
          <div
            key={col}
            className="rounded-3xl border border-[#8C5214]/20 bg-[#EAD0AE]/70 p-3.5 space-y-3 min-h-[320px]"
          >
            <div className="flex items-center justify-between px-1.5 py-1">
              <SkeletonBox className="h-4 w-24" />
              <SkeletonBox className="h-5 w-7 rounded-full" />
            </div>
            {[0, 1].map((card) => (
              <div
                key={card}
                className="rounded-2xl border border-[#8C5214]/15 bg-[#FCF5EB] p-4 space-y-3"
              >
                <div className="flex justify-between">
                  <div className="space-y-1.5">
                    <SkeletonBox className="h-5 w-24" />
                    <SkeletonBox className="h-3.5 w-32" />
                  </div>
                  <SkeletonBox className="h-5 w-16 rounded-full" />
                </div>
                <SkeletonBox className="h-12 w-full rounded-xl" />
                <SkeletonBox className="h-9 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Matches src/app/staff/loyalty/page.tsx layout 1:1 */
export function StaffDeskSkeleton() {
  return (
    <div
      aria-label="Loading Staff Loyalty Desk"
      className="mx-auto max-w-5xl px-4 py-6 sm:py-8 sm:px-6 space-y-6 pb-24"
    >
      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SkeletonBox className="h-12 w-12 rounded-2xl" />
          <div className="space-y-2">
            <SkeletonBox className="h-7 w-56" />
            <SkeletonBox className="h-3.5 w-64" />
          </div>
        </div>
        <div className="flex gap-2">
          <SkeletonBox className="h-10 w-28 rounded-2xl" />
          <SkeletonBox className="h-10 w-28 rounded-2xl" />
        </div>
      </div>
      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <SkeletonBox className="h-11 w-full rounded-full" />
        <SkeletonBox className="h-44 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function TableSkeletonRows({
  rows = 5,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="space-y-2.5 py-2">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="grid gap-3 py-2.5 border-b border-[#8C5214]/10"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <SkeletonBox key={c} className="h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

interface AuthGateCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  buttonLabel?: string;
  darkButton?: boolean;
}

export function AuthGateCard({
  icon,
  title,
  subtitle,
  buttonLabel = 'Sign In with Google',
  darkButton = false,
}: AuthGateCardProps) {
  const {
    firebaseUser,
    signingIn,
    syncingProfile,
    authError,
    signInWithGoogle,
    retrySync,
    signOut,
  } = useAuth();
  const { showToast } = useToast();

  const busy = signingIn || syncingProfile;

  const handleSignIn = async () => {
    try {
      const synced = await signInWithGoogle();
      if (synced) {
        showToast('Signed in to Paris Cafe', 'success');
      } else {
        showToast('Continuing with Google Sign-In...', 'info');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Sign-in failed', 'error');
    }
  };

  const handleRetrySync = async () => {
    try {
      const synced = await retrySync();
      if (synced) {
        showToast('Signed in to Paris Cafe', 'success');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Account sync failed', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-14 sm:py-16 text-center space-y-4">
      <div className="mx-auto flex items-center justify-center">{icon}</div>
      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#2B0E12]">
        {title}
      </h1>
      <p className="text-sm text-[#6A4B42] max-w-md mx-auto leading-relaxed">
        {firebaseUser
          ? `Signed in with Google (${firebaseUser.email || 'Account'}). Finishing your Paris Cafe profile sync...`
          : subtitle}
      </p>

      {authError && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800 max-w-md mx-auto">
          {authError}
        </p>
      )}

      {firebaseUser ? (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleRetrySync}
            className="inline-flex items-center gap-2 rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60 transition-colors"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            {busy ? 'Syncing Account...' : 'Finish Sign-In'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-5 py-3 text-sm font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] disabled:opacity-60 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={handleSignIn}
          className={`inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-semibold text-[#FCF5EB] disabled:opacity-60 transition-colors ${
            darkButton
              ? 'bg-[#2B0E12] hover:bg-[#45030D]'
              : 'bg-[#45030D] hover:bg-[#320209]'
          }`}
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {busy ? 'Signing in...' : buttonLabel}
        </button>
      )}
    </div>
  );
}
