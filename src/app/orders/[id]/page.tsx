'use client';

import React, { Suspense, use, useEffect, useState } from 'react';
import Link from 'next/link';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  Star,
  Award,
  XCircle,
} from 'lucide-react';
import { getClientDb } from '@/lib/firebase/client';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { CafeOrder, OrderStatus } from '@/types';
import { formatINR, getOrderCancellationSummary } from '@/lib/utils';
import { formatDateTimeIST, formatTimeIST } from '@/lib/timezone';
import { VegBadge } from '@/components/MenuItemCard';
import { useToast } from '@/components/Toast';

const STEPS: Array<{ status: OrderStatus; label: string; desc: string }> = [
  { status: 'Received', label: 'Order Received', desc: 'Sent to Paris Cafe kitchen' },
  { status: 'Accepted', label: 'Accepted', desc: 'Confirmed by kitchen staff' },
  { status: 'Preparing', label: 'Preparing', desc: 'Freshly cooking & brewing' },
  { status: 'Ready', label: 'Ready', desc: 'Ready at pass / table service' },
  { status: 'Completed', label: 'Completed', desc: 'Handed over — enjoy!' },
];

function OrderDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { profile, loading: authLoading, authError, signInWithGoogle, getToken } = useAuth();
  const { settings } = useCatalog();
  const { showToast } = useToast();
  const [order, setOrder] = useState<CafeOrder | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) {
      return;
    }

    let active = true;
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const controller = new AbortController();
    const safetyTimer = setTimeout(() => {
      controller.abort();
      if (active) setLoading(false);
    }, 8000);

    // Fetch via server API immediately so it works even before Firestore client rules are deployed
    const fetchOrderFromApi = async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/orders', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (res.ok && active) {
          const data = await res.json();
          const found = (data.orders || []).find((o: CafeOrder) => o.id === id);
          if (found) setOrder(found);
        }
      } catch {
        // ignore abort/network error
      } finally {
        clearTimeout(safetyTimer);
        if (active) setLoading(false);
      }
    };
    fetchOrderFromApi();

    const db = getClientDb();
    const unsub = onSnapshot(
      doc(db, 'orders', id),
      (snap) => {
        if (snap.exists() && active) {
          setOrder(snap.data() as CafeOrder);
        }
        if (active) setLoading(false);
      },
      () => {
        if (active) {
          setLoading(false);
          if (!pollInterval) {
            pollInterval = setInterval(fetchOrderFromApi, 5000);
          }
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
  }, [id, profile, getToken]);

  if (authLoading || (profile && loading)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center text-sm text-[#6A4B42]">
        Loading live order status...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
          Sign In to View Order
        </h1>
        <p className="text-sm text-[#6A4B42]">
          Sign in with the Google account used for this order to track live kitchen updates.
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
          Sign In with Google
        </button>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
          Order Not Found
        </h1>
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB]"
        >
          Back to My Orders
        </Link>
      </div>
    );
  }

  const currentIdx = STEPS.findIndex((s) => s.status === order.status);
  const { cancelledItems, cancelledToppings, hasPartialCancellation } =
    getOrderCancellationSummary(order);
  const showReviewPrompt =
    settings.reviewModuleEnabled &&
    (settings.reviewPromptTiming === 'always' ||
      (settings.reviewPromptTiming === 'after_order' &&
        ['Ready', 'Completed'].includes(order.status)));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6 pb-24">
      <Link
        href="/orders"
        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#45030D] hover:underline"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        All Orders
      </Link>

      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#8C5214]/15 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
              Order Confirmation · Live Sync
            </p>
            <h1 className="font-mono text-3xl font-bold text-[#2B0E12] mt-1">
              {order.orderNumber}
            </h1>
            <p className="text-xs text-[#6A4B42] mt-1">
              Placed {formatDateTimeIST(order.createdAt)} ·{' '}
              {order.orderType === 'dine_in'
                ? `Dine-In (${order.tableNumber || 'Counter'})`
                : 'Takeaway'}
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
                order.status === 'Cancelled'
                  ? 'bg-red-100 text-red-900'
                  : order.status === 'Ready'
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-[#45030D] text-[#FCF5EB]'
              }`}
            >
              {order.status === 'Preparing' && <ChefHat className="w-3.5 h-3.5" />}
              {order.status}
            </span>
          </div>
        </div>

        {/* Partial Item / Topping Cancellation Notice */}
        {hasPartialCancellation && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-xs text-amber-950">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-red-800">
                <XCircle className="w-4 h-4 shrink-0" />
                Some items or toppings were unavailable
              </span>
              <span className="font-mono font-bold text-[#2B0E12]">
                Updated Total: {formatINR(order.totalAmount)}
              </span>
            </div>
            <ul className="space-y-1 pl-5 list-disc">
              {cancelledItems.map((ci, i) => (
                <li key={`ci-${i}`}>
                  <span className="font-semibold line-through">
                    {ci.quantity} × {ci.name}
                  </span>{' '}
                  — Item cancelled{ci.cancelReason ? ` (${ci.cancelReason})` : ''}
                </li>
              ))}
              {cancelledToppings.map((ct, i) => (
                <li key={`ct-${i}`}>
                  Topping removed from <span className="font-semibold">{ct.itemName}</span>:{' '}
                  <span className="line-through font-semibold">{ct.optionLabel}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Status Stepper */}
        {order.status === 'Cancelled' ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-900">Order Cancelled</p>
              <p className="text-xs text-red-800 mt-0.5">
                Reason: {order.cancelReason || 'Cancelled by kitchen staff'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {STEPS.map((step, idx) => {
              const reached = idx <= currentIdx;
              const isCurrent = idx === currentIdx;
              const historyMatch = (order.statusHistory || []).find(
                (h) => h.status === step.status
              );
              return (
                <div
                  key={step.status}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors ${
                    isCurrent
                      ? 'border-[#45030D] bg-[#B16A10]/14'
                      : reached
                        ? 'border-[#8C5214]/15 bg-[#F5DFC2]/60'
                        : 'border-transparent bg-transparent opacity-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {reached ? (
                      <CheckCircle2 className="w-5 h-5 text-[#45030D] shrink-0" />
                    ) : (
                      <Clock className="w-5 h-5 text-[#8C5214] shrink-0" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-[#2B0E12]">{step.label}</p>
                      <p className="text-xs text-[#6A4B42]">{step.desc}</p>
                    </div>
                  </div>
                  {historyMatch && (
                    <span className="font-mono text-xs text-[#6A4B42]">
                      {formatTimeIST(historyMatch.changedAt)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Ordered Items */}
        <div className="pt-4 border-t border-[#8C5214]/15 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
            Ordered Items
          </h2>
          <div className="space-y-2.5">
            {order.items.map((item, idx) => (
              <div
                key={idx}
                className={`flex items-start justify-between gap-3 text-sm ${
                  item.cancelled ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <VegBadge isVeg={item.isVeg} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`font-medium text-[#2B0E12] ${item.cancelled ? 'line-through text-red-800' : ''}`}>
                        {item.quantity} × {item.name}
                      </p>
                      {item.cancelled && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-800">
                          Cancelled
                        </span>
                      )}
                    </div>
                    {item.cancelled && item.cancelReason && (
                      <p className="text-xs text-red-700 mt-0.5">
                        Reason: {item.cancelReason}
                      </p>
                    )}
                    {item.selectedCustomizations?.length > 0 && (
                      <p className="text-xs text-[#6A4B42]">
                        {item.selectedCustomizations
                          .map((c) => c.optionLabel)
                          .join(' · ')}
                      </p>
                    )}
                    {item.cancelledCustomizations && item.cancelledCustomizations.length > 0 && (
                      <p className="text-xs text-red-700 mt-0.5">
                        <span className="line-through">
                          {item.cancelledCustomizations.map((c) => c.optionLabel).join(' · ')}
                        </span>{' '}
                        <span>(Removed by kitchen)</span>
                      </p>
                    )}
                    {item.notes && (
                      <p className="text-xs italic text-[#8C5214]">Note: {item.notes}</p>
                    )}
                  </div>
                </div>
                <span className={`font-semibold shrink-0 ${item.cancelled ? 'line-through text-[#6A4B42]' : 'text-[#2B0E12]'}`}>
                  {formatINR(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#8C5214]/12 space-y-1.5 text-xs text-[#6A4B42]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatINR(order.subtotal)}</span>
            </div>
            {order.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>Taxes ({order.taxPercentage}%)</span>
                <span>{formatINR(order.taxAmount)}</span>
              </div>
            )}
            {order.serviceChargeAmount > 0 && (
              <div className="flex justify-between">
                <span>Service Charge ({order.serviceChargePercentage}%)</span>
                <span>{formatINR(order.serviceChargeAmount)}</span>
              </div>
            )}
            {order.packagingChargeAmount > 0 && (
              <div className="flex justify-between">
                <span>Packaging Charge</span>
                <span>{formatINR(order.packagingChargeAmount)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 text-base font-bold text-[#2B0E12]">
              <span>Total</span>
              <span>{formatINR(order.totalAmount)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Loyalty & Google Review Follow-up */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/loyalty"
          className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 flex items-center gap-3.5 hover:border-[#45030D] transition-colors"
        >
          <div className="rounded-xl bg-[#B16A10]/15 p-3 text-[#45030D]">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#2B0E12]">Open Loyalty Card</p>
            <p className="text-xs text-[#6A4B42]">
              Show your QR code at the counter to earn a visit stamp.
            </p>
          </div>
        </Link>

        {showReviewPrompt && (
          <Link
            href="/review"
            className="rounded-2xl border border-[#45030D]/30 bg-[#45030D] p-5 text-[#FCF5EB] flex items-center gap-3.5 hover:bg-[#320209] transition-colors"
          >
            <div className="rounded-xl bg-white/15 p-3">
              <Star className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">Enjoyed Paris Cafe?</p>
              <p className="text-xs text-[#FCF5EB]/85">
                Leave a genuine Google Review on our Madikeri page.
              </p>
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-14 text-center text-sm text-[#6A4B42]">
          Loading order details...
        </div>
      }
    >
      <OrderDetailContent params={params} />
    </Suspense>
  );
}
