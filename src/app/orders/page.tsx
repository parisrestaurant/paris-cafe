'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ClipboardList, ArrowRight, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getClientDb } from '@/lib/firebase/client';
import { CafeOrder, OrderStatus } from '@/types';
import { formatINR, getOrderCancellationSummary } from '@/lib/utils';
import { formatDateTimeIST } from '@/lib/timezone';
import { useToast } from '@/components/Toast';

const STATUS_STYLE: Record<OrderStatus, string> = {
  Received: 'bg-amber-100 text-amber-900 border-amber-200',
  Accepted: 'bg-[#B16A10]/20 text-[#2B0E12] border-[#B16A10]/40',
  Preparing: 'bg-sky-100 text-sky-900 border-sky-200',
  Ready: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Completed: 'bg-[#45030D]/15 text-[#45030D] border-[#45030D]/25',
  Cancelled: 'bg-red-100 text-red-900 border-red-200',
};

export default function OrdersPage() {
  const { profile, loading, authError, signInWithGoogle, getToken } = useAuth();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!profile) {
      return;
    }

    let active = true;
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const controller = new AbortController();
    const safetyTimer = setTimeout(() => {
      controller.abort();
      if (active) setFetching(false);
    }, 8000);

    const loadOrders = async (useSignal = false) => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/orders', {
          headers: { Authorization: `Bearer ${token}` },
          ...(useSignal ? { signal: controller.signal } : {}),
        });
        if (res.ok && active) {
          const data = await res.json();
          setOrders(data.orders || []);
        }
      } catch {
        // Fallback to snapshot or empty state
      } finally {
        clearTimeout(safetyTimer);
        if (active) setFetching(false);
      }
    };
    loadOrders(true);

    const db = getClientDb();
    const q = query(
      collection(db, 'orders'),
      where('customerId', '==', profile.uid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CafeOrder)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setOrders(list);
        setFetching(false);
      },
      () => {
        setFetching(false);
        if (!pollInterval) {
          pollInterval = setInterval(() => loadOrders(false), 8000);
        }
      }
    );

    return () => {
      active = false;
      clearTimeout(safetyTimer);
      if (pollInterval) clearInterval(pollInterval);
      controller.abort();
      unsub();
    };
  }, [profile, getToken]);

  if (loading || (profile && fetching)) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 text-center text-sm text-[#6A4B42]">
        Loading your Paris Cafe orders...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <ClipboardList className="w-10 h-10 text-[#45030D] mx-auto" />
        <h1 className="font-display text-4xl font-semibold text-[#2B0E12]">
          Track Your Orders
        </h1>
        <p className="text-sm text-[#6A4B42]">
          Sign in with the Google account you used to place your order to see live kitchen progress.
        </p>
        {authError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            {authError}
          </p>
        )}
        <button
          type="button"
          onClick={() =>
            signInWithGoogle().catch((e) =>
              showToast(e instanceof Error ? e.message : 'Sign-in failed', 'error')
            )
          }
          className="rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB]"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-4 sm:py-8 sm:px-6 space-y-4 sm:space-y-6 pb-28">
      <div className="flex items-end justify-between border-b border-[#8C5214]/15 pb-3.5 sm:pb-4">
        <div>
          <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
            Live Kitchen Updates
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#2B0E12]">My Orders</h1>
        </div>
        <Link
          href="/menu"
          className="whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB]"
        >
          New Order
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-8 sm:p-12 text-center space-y-3">
          <p className="font-display text-2xl font-semibold text-[#2B0E12]">
            No orders placed yet
          </p>
          <p className="text-sm text-[#6A4B42]">
            Your upcoming orders from Paris Cafe will appear here with real-time kitchen tracking.
          </p>
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB]"
          >
            Browse Menu
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {orders.map((order) => {
            const { cancelledItems, cancelledToppings, hasPartialCancellation } =
              getOrderCancellationSummary(order);

            return (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="block rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-5 hover:border-[#45030D] transition-colors shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-[#2B0E12]">
                      {order.orderNumber}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${
                        STATUS_STYLE[order.status]
                      }`}
                    >
                      {order.status}
                    </span>
                    {hasPartialCancellation && (
                      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                        Item/Topping Cancelled
                      </span>
                    )}
                  </div>
                  <span className="text-base font-bold text-[#2B0E12]">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>

                <div className="text-sm text-[#6A4B42] mb-3 space-y-1">
                  <p>
                    {order.items
                      .filter((item) => !item.cancelled)
                      .map((item) => `${item.quantity}x ${item.name}`)
                      .join(', ') || 'Order cancelled'}
                  </p>
                  {hasPartialCancellation && (
                    <p className="text-xs font-medium text-red-700">
                      {[
                        cancelledItems.length > 0
                          ? `Cancelled item: ${cancelledItems.map((i) => `${i.quantity}x ${i.name}`).join(', ')}`
                          : null,
                        cancelledToppings.length > 0
                          ? `Removed topping: ${cancelledToppings.map((t) => `${t.optionLabel} (${t.itemName})`).join(', ')}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6A4B42] pt-3 border-t border-[#8C5214]/12">
                  <span className="inline-flex items-center gap-1.5">
                    {order.status === 'Completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#45030D]" />
                    ) : order.status === 'Cancelled' ? (
                      <XCircle className="w-3.5 h-3.5 text-red-600" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#8C5214]" />
                    )}
                    {formatDateTimeIST(order.createdAt)} ·{' '}
                    {order.orderType === 'dine_in'
                      ? `Dine-In (${order.tableNumber || 'Counter'})`
                      : 'Takeaway'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#45030D]">
                    Live Status
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
