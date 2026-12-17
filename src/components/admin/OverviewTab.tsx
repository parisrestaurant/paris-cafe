'use client';

import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Users,
  Award,
  Gift,
  TrendingUp,
  IndianRupee,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { formatINR } from '@/lib/utils';
import { SkeletonBox } from '@/components/PageSkeletons';

interface AnalyticsData {
  kpis: {
    totalOrders: number;
    todaysOrders: number;
    activeOrders: number;
    completedOrders: number;
    totalCustomers: number;
    newCustomers: number;
    loyaltyStampsIssued: number;
    rewardsRedeemed: number;
    revenue: number;
  };
  popularItems: Array<{ name: string; count: number; revenue: number }>;
  dailySeries: Array<{ date: string; orders: number; revenue: number }>;
}

export function OverviewTab() {
  const { getToken } = useAuth();
  const [days, setDays] = useState<1 | 7 | 30 | 90>(7);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      if (active) setLoading(false);
    }, 8000);

    (async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch(`/api/admin/analytics?days=${days}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (res.ok && active) {
          const json = await res.json();
          setData(json);
        }
      } catch {
        // ignore abort/network error
      } finally {
        clearTimeout(timer);
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [days, getToken]);

  const kpis = data?.kpis;
  const maxDailyOrders = Math.max(
    1,
    ...(data?.dailySeries || []).map((d) => d.orders)
  );

  const cards = [
    { label: "Today's Orders", value: kpis?.todaysOrders ?? 0, icon: Clock },
    { label: 'Active Orders', value: kpis?.activeOrders ?? 0, icon: ShoppingBag },
    { label: 'Total Orders', value: kpis?.totalOrders ?? 0, icon: TrendingUp },
    { label: 'Completed Orders', value: kpis?.completedOrders ?? 0, icon: CheckCircle2 },
    { label: 'Revenue', value: formatINR(kpis?.revenue ?? 0), icon: IndianRupee },
    { label: 'Total Customers', value: kpis?.totalCustomers ?? 0, icon: Users },
    { label: 'New Customers', value: kpis?.newCustomers ?? 0, icon: Users },
    { label: 'Stamps Issued', value: kpis?.loyaltyStampsIssued ?? 0, icon: Award },
    { label: 'Rewards Redeemed', value: kpis?.rewardsRedeemed ?? 0, icon: Gift },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Cafe Performance Overview
          </h2>
          <p className="text-xs text-[#6A4B42]">
            Real-time metrics across orders, kitchen pass, customers, and loyalty
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] p-1">
          {([
            { label: 'Today', val: 1 },
            { label: '7 Days', val: 7 },
            { label: '30 Days', val: 30 },
            { label: '90 Days', val: 90 },
          ] as const).map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() => setDays(opt.val)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                days === opt.val
                  ? 'bg-[#45030D] text-[#FCF5EB]'
                  : 'text-[#6A4B42] hover:text-[#2B0E12]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="space-y-6">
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
          <div className="grid gap-6 lg:grid-cols-12">
            <SkeletonBox className="lg:col-span-7 h-64 rounded-3xl" />
            <SkeletonBox className="lg:col-span-5 h-64 rounded-3xl" />
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] p-5 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8C5214]">
                      {card.label}
                    </p>
                    <p className="font-display text-3xl font-bold text-[#2B0E12] mt-1">
                      {card.value}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#B16A10]/15 p-3 text-[#45030D]">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Order Volume Chart */}
            <div className="lg:col-span-7 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
                Daily Order Volume &amp; Revenue
              </h3>
              <div className="flex items-end gap-2 h-48 pt-4">
                {(data?.dailySeries || []).map((day) => {
                  const pct = Math.max(6, Math.round((day.orders / maxDailyOrders) * 100));
                  return (
                    <div
                      key={day.date}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                      title={`${day.date}: ${day.orders} orders (${formatINR(day.revenue)})`}
                    >
                      <span className="text-[10px] font-mono text-[#6A4B42]">
                        {day.orders}
                      </span>
                      <div
                        className="w-full max-w-[34px] rounded-t-lg bg-[#45030D] transition-all"
                        style={{ height: `${pct}%` }}
                      />
                      <span className="text-[10px] font-mono text-[#8C5214]">
                        {day.date}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Popular Menu Items */}
            <div className="lg:col-span-5 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
                Popular Dishes
              </h3>
              {(data?.popularItems || []).length === 0 ? (
                <p className="text-xs text-[#6A4B42]">
                  Popular items will populate as orders arrive.
                </p>
              ) : (
                <div className="divide-y divide-[#8C5214]/12">
                  {(data?.popularItems || []).map((item, idx) => (
                    <div
                      key={item.name}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-bold text-[#8C5214]">
                          #{idx + 1}
                        </span>
                        <span className="font-medium text-[#2B0E12] truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-semibold text-[#45030D]">
                          {item.count} sold
                        </span>
                        <span className="block text-[11px] text-[#6A4B42]">
                          {formatINR(item.revenue)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
