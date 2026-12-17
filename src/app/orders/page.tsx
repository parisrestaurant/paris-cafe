'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  ClipboardList,
  ArrowRight,
  Clock,
  CheckCircle2,
  ChefHat,
  Check,
  UtensilsCrossed,
  RotateCcw,
  Radio,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/components/Toast';
import { getClientDb } from '@/lib/firebase/client';
import { CafeOrder, OrderStatus } from '@/types';
import { formatINR, getOrderCancellationSummary } from '@/lib/utils';
import { formatDateTimeIST } from '@/lib/timezone';
import { AuthGateCard, OrdersPageSkeleton } from '@/components/PageSkeletons';

const STATUS_STYLE: Record<OrderStatus, string> = {
  Received: 'bg-amber-100 text-amber-900 border-amber-200',
  Accepted: 'bg-[#B16A10]/20 text-[#2B0E12] border-[#B16A10]/40',
  Preparing: 'bg-[#EAD0AE] text-[#45030D] border-[#8C5214]/30',
  Ready: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Completed: 'bg-[#45030D]/15 text-[#45030D] border-[#45030D]/25',
  Cancelled: 'bg-red-100 text-red-900 border-red-200',
};

const TIMELINE_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'Received', label: 'Received' },
  { status: 'Accepted', label: 'Accepted' },
  { status: 'Preparing', label: 'Preparing' },
  { status: 'Ready', label: 'Ready' },
  { status: 'Completed', label: 'Done' },
];

function getEstimatedEtaText(status: OrderStatus): string | null {
  if (status === 'Received') return '~ 12–15 mins';
  if (status === 'Accepted') return '~ 10–12 mins';
  if (status === 'Preparing') return '~ 6–8 mins';
  if (status === 'Ready') return 'Ready at Pass!';
  return null;
}

export default function OrdersPage() {
  const router = useRouter();
  const { firebaseUser, profile, loading, syncingProfile, getToken } = useAuth();
  const { items: menuItems } = useCatalog();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [fetching, setFetching] = useState(true);
  const [tab, setTab] = useState<'active' | 'past'>('active');

  const menuLookup = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );

  useEffect(() => {
    if (!profile) {
      return;
    }

    let active = true;
    let apiSettled = false;
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const controller = new AbortController();
    const safetyTimer = setTimeout(() => {
      controller.abort();
      apiSettled = true;
      if (active) setFetching(false);
    }, 12000);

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
        apiSettled = true;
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
        if (!active) return;
        const list = snap.docs
          .map((d) => d.data() as CafeOrder)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        if (list.length > 0 || apiSettled) {
          setOrders(list);
          setFetching(false);
        }
      },
      () => {
        if (!pollInterval && active) {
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

  const activeOrders = useMemo(
    () => orders.filter((o) => !['Completed', 'Cancelled'].includes(o.status)),
    [orders]
  );
  const pastOrders = useMemo(
    () => orders.filter((o) => ['Completed', 'Cancelled'].includes(o.status)),
    [orders]
  );

  // If user has no active orders on initial load but has past orders, allow viewing seamlessly
  const effectiveTab =
    tab === 'active' && activeOrders.length === 0 && pastOrders.length > 0 ? 'past' : tab;
  const visibleOrders = effectiveTab === 'active' ? activeOrders : pastOrders;

  const handleReorder = (order: CafeOrder) => {
    let added = 0;
    for (const line of order.items) {
      if (line.cancelled) continue;
      const liveItem = menuLookup.get(line.menuItemId);
      if (liveItem && liveItem.isAvailable && !liveItem.isSoldOut) {
        addItem(liveItem, line.quantity, line.selectedCustomizations || [], line.notes);
        added += 1;
      }
    }
    if (added > 0) {
      showToast(`Added ${added} item(s) from ${order.orderNumber} to cart`, 'success');
      router.push('/cart');
    } else {
      showToast('Items from that order are currently unavailable.', 'info');
    }
  };

  if (loading || (firebaseUser && syncingProfile && !profile) || (profile && fetching)) {
    return <OrdersPageSkeleton />;
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={<ClipboardList className="w-10 h-10 text-[#45030D]" />}
        title="Track Your Orders"
        subtitle="Sign in with the Google account you used to place your order to see live kitchen progress."
        buttonLabel="Continue with Google"
      />
    );
  }

  return (
    <div className="animate-app-enter mx-auto max-w-4xl px-3.5 py-4 sm:py-8 sm:px-6 space-y-4 sm:space-y-6 pb-32">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#2B0E12]">
          My Orders
        </h1>
        <Link
          href="/menu"
          className="whitespace-nowrap rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] tap-press"
        >
          New Order
        </Link>
      </div>

      {/* Segmented Control Tabs (Reference Screen 5) */}
      <div className="grid grid-cols-2 gap-2 rounded-full border border-[#8C5214]/18 bg-[#FCF5EB] p-1">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`min-h-[42px] rounded-full px-4 text-xs sm:text-sm font-semibold transition-colors tap-press ${
            effectiveTab === 'active'
              ? 'bg-[#45030D] text-[#FCF5EB] shadow-xs'
              : 'text-[#6A4B42] hover:text-[#2B0E12]'
          }`}
        >
          Active ({activeOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('past')}
          className={`min-h-[42px] rounded-full px-4 text-xs sm:text-sm font-semibold transition-colors tap-press ${
            effectiveTab === 'past'
              ? 'bg-[#45030D] text-[#FCF5EB] shadow-xs'
              : 'text-[#6A4B42] hover:text-[#2B0E12]'
          }`}
        >
          Past Orders ({pastOrders.length})
        </button>
      </div>

      {orders.length === 0 || visibleOrders.length === 0 ? (
        <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-8 sm:p-12 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5DFC2] text-[#45030D]">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12]">
              {orders.length === 0
                ? 'No orders placed yet'
                : effectiveTab === 'active'
                ? 'No active kitchen orders'
                : 'No past orders yet'}
            </h2>
            <p className="text-xs sm:text-sm text-[#6A4B42] max-w-sm mx-auto">
              Your freshly brewed coffee and kitchen plates from Paris Cafe will track here live.
            </p>
          </div>
          <Link
            href="/menu"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#45030D] px-6 py-2.5 text-sm font-semibold text-[#FCF5EB] tap-press"
          >
            Browse Menu
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((order) => {
            const { cancelledItems, cancelledToppings, hasPartialCancellation } =
              getOrderCancellationSummary(order);
            const activeItems = order.items.filter((i) => !i.cancelled);
            const currentStepIdx = TIMELINE_STEPS.findIndex(
              (s) => s.status === order.status
            );
            const etaText = getEstimatedEtaText(order.status);

            return (
              <div
                key={order.id}
                className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4 shadow-xs"
              >
                {/* Order Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-[#2B0E12] leading-tight">
                      Order {order.orderNumber}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#6A4B42] mt-0.5">
                      {formatDateTimeIST(order.createdAt)} ·{' '}
                      {order.orderType === 'dine_in'
                        ? `Dine-In (${order.tableNumber || 'Counter'})`
                        : 'Takeaway'}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold shrink-0 ${
                      STATUS_STYLE[order.status]
                    }`}
                  >
                    {order.status === 'Preparing' && <ChefHat className="w-3 h-3" />}
                    {order.status}
                  </span>
                </div>

                {/* Partial Cancellation Banner */}
                {hasPartialCancellation && (
                  <div className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-800 space-y-0.5">
                    {cancelledItems.length > 0 && (
                      <p>
                        Cancelled item: {cancelledItems.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </p>
                    )}
                    {cancelledToppings.length > 0 && (
                      <p>
                        Removed topping: {cancelledToppings.map((t) => `${t.optionLabel} (${t.itemName})`).join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {/* Item Preview Rows */}
                <div className="space-y-2.5 border-y border-[#8C5214]/12 py-3">
                  {(activeItems.length > 0 ? activeItems : order.items)
                    .slice(0, 3)
                    .map((item, idx) => {
                      const img =
                        menuLookup.get(item.menuItemId)?.imageUrl ||
                        '/images/coorg-cappuccino.jpg';
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={img}
                              alt={item.name}
                              className="h-10 w-10 rounded-xl object-cover bg-[#EAD0AE] shrink-0"
                            />
                            <span
                              className={`font-medium text-[#2B0E12] truncate ${
                                item.cancelled ? 'line-through text-red-700' : ''
                              }`}
                            >
                              {item.name} ×{item.quantity}
                            </span>
                          </div>
                          <span className="font-semibold text-[#2B0E12] shrink-0">
                            {formatINR(item.lineTotal)}
                          </span>
                        </div>
                      );
                    })}
                  {activeItems.length > 3 && (
                    <p className="text-[11px] font-medium text-[#8C5214]">
                      +{activeItems.length - 3} more item(s) · Total {formatINR(order.totalAmount)}
                    </p>
                  )}
                </div>

                {/* Horizontal Step Timeline for Active Orders (Reference Screen 5) */}
                {order.status !== 'Cancelled' && effectiveTab === 'active' && (
                  <div className="space-y-3">
                    <div className="relative flex items-start justify-between gap-1 pt-1">
                      <div className="absolute left-4 right-4 top-4 h-0.5 bg-[#8C5214]/20" />
                      {TIMELINE_STEPS.map((step, idx) => {
                        const completed = idx < currentStepIdx;
                        const current = idx === currentStepIdx;
                        return (
                          <div
                            key={step.status}
                            className="relative z-10 flex flex-1 flex-col items-center text-center gap-1"
                          >
                            <span
                              className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border text-xs transition-all ${
                                completed
                                  ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                                  : current
                                  ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB] ring-4 ring-[#45030D]/15'
                                  : 'border-[#8C5214]/25 bg-[#FCF5EB] text-[#8C5214]/60'
                              }`}
                            >
                              {completed ? (
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                              ) : current ? (
                                <ChefHat className="w-3.5 h-3.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <span
                              className={`text-[10px] leading-tight ${
                                current || completed
                                  ? 'font-bold text-[#2B0E12]'
                                  : 'font-medium text-[#6A4B42]'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {etaText && (
                      <div className="rounded-2xl bg-[#EAD0AE]/65 px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#2B0E12]">
                        <Clock className="w-4 h-4 text-[#45030D] shrink-0" />
                        <span>
                          Estimated Ready In:{' '}
                          <strong className="font-bold text-[#45030D]">{etaText}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Order Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="text-xs font-semibold text-[#2B0E12]">
                    Total: <span className="font-bold">{formatINR(order.totalAmount)}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                    {effectiveTab === 'past' && (
                      <button
                        type="button"
                        onClick={() => handleReorder(order)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] tap-press"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reorder
                      </button>
                    )}
                    <Link
                      href={`/orders/${order.id}`}
                      className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors tap-press ${
                        effectiveTab === 'active'
                          ? 'w-full sm:w-auto border-[#45030D]/30 bg-white text-[#2B0E12] hover:bg-[#45030D] hover:text-[#FCF5EB]'
                          : 'border-[#8C5214]/25 bg-white text-[#45030D] hover:bg-[#F5DFC2]'
                      }`}
                    >
                      {effectiveTab === 'active' ? (
                        <>
                          <Radio className="w-3.5 h-3.5 text-[#45030D]" />
                          Track in Kitchen (Live)
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          View Details
                        </>
                      )}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
