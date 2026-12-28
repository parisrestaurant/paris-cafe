'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { collection, onSnapshot, orderBy, query, limit } from 'firebase/firestore';
import { getClientDb } from '@/lib/firebase/client';
import {
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  History,
  Loader2,
  Lock,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Unlock,
  Users,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useToast } from '@/components/Toast';
import { useDialog } from '@/components/ConfirmDialog';
import { BrandMark } from '@/components/BrandMark';
import { VegBadge } from '@/components/MenuItemCard';
import { AuthGateCard, KotDashboardSkeleton } from '@/components/PageSkeletons';
import { printBill, printKOT } from '@/lib/printing/printService';
import { formatINR } from '@/lib/utils';
import { formatDateTimeIST, formatTimeIST } from '@/lib/timezone';
import {
  CafeOrder,
  KotTicket,
  MenuItem,
  PaymentMethod,
  SelectedCustomization,
} from '@/types';
import type { PosTableStatus, PosTableSummary } from '@/app/api/pos/tables/route';

interface PosDraftLine {
  lineId: string;
  menuItem: MenuItem;
  quantity: number;
  selectedCustomizations: SelectedCustomization[];
  notes?: string;
}

function makeLineKey(
  itemId: string,
  customizations: SelectedCustomization[],
  notes?: string
): string {
  const cKey = customizations
    .map((c) => `${c.groupId}:${c.optionId}`)
    .sort()
    .join('|');
  return `${itemId}__${cKey}__${(notes || '').trim()}`;
}

function unitPriceOf(line: PosDraftLine): number {
  const delta = line.selectedCustomizations.reduce(
    (s, c) => s + Number(c.priceDelta || 0),
    0
  );
  return Number(line.menuItem.price) + delta;
}

function formatDurationFrom(isoStart?: string | null, nowMs?: number): string | null {
  if (!isoStart || !nowMs) return null;
  const startMs = new Date(isoStart).getTime();
  if (!Number.isFinite(startMs) || nowMs < startMs) return null;
  const totalMins = Math.floor((nowMs - startMs) / 60_000);
  if (totalMins < 1) return '<1m';
  if (totalMins < 60) return `${totalMins}m`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function tableStatusStyle(status: PosTableStatus): {
  label: string;
  pill: string;
  card: string;
} {
  if (status === 'blocked') {
    return {
      label: 'Blocked',
      pill: 'bg-zinc-200 text-zinc-700',
      card: 'border-zinc-300 bg-zinc-100/80 opacity-85',
    };
  }
  if (status === 'available') {
    return {
      label: 'Available',
      pill: 'bg-emerald-100 text-emerald-800',
      card: 'border-emerald-300/70 bg-[#FCF5EB] hover:border-emerald-600',
    };
  }
  if (status === 'payment_pending') {
    return {
      label: 'Bill Pending',
      pill: 'bg-amber-100 text-amber-900',
      card: 'border-amber-400 bg-amber-50/70 hover:border-amber-600',
    };
  }
  if (status === 'paid_awaiting_clearance') {
    return {
      label: 'Paid · Clear',
      pill: 'bg-blue-100 text-blue-800',
      card: 'border-blue-400 bg-blue-50/60 hover:border-blue-600',
    };
  }
  return {
    label: 'Occupied',
    pill: 'bg-[#45030D]/12 text-[#45030D]',
    card: 'border-[#45030D]/45 bg-[#F5DFC2]/65 hover:border-[#45030D]',
  };
}

export default function ManualPosPage() {
  const { firebaseUser, profile, loading, syncingProfile, authFetch } = useAuth();
  const { settings, categories, items, loading: catalogLoading } = useCatalog();
  const { showToast } = useToast();
  const { confirm } = useDialog();

  const hasAccess =
    profile &&
    ['super_admin', 'admin', 'cafe_staff', 'kitchen_staff'].includes(profile.role);

  // Petpooja 2-screen flow: 'tables' (Screen 1) -> 'order' (Screen 2) | 'history'
  const [viewMode, setViewMode] = useState<'tables' | 'order' | 'history'>('tables');
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Tables state
  const [tables, setTables] = useState<PosTableSummary[]>([]);
  const [tablesLoading, setTablesLoading] = useState(true);
  const [togglingTableId, setTogglingTableId] = useState<string | null>(null);
  const [tableFilter, setTableFilter] = useState<
    'all' | 'available' | 'occupied' | 'blocked'
  >('all');
  const [tableSearch, setTableSearch] = useState('');

  // Selected target
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway'>('dine_in');
  const [selectedTableNumber, setSelectedTableNumber] = useState<string>('');
  const [guestCount, setGuestCount] = useState<number>(2);

  // Menu browser state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [menuSearch, setMenuSearch] = useState('');

  // Draft cart
  const [draftLines, setDraftLines] = useState<PosDraftLine[]>([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [discountInput, setDiscountInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Customization modal
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [modalSelections, setModalSelections] = useState<Record<string, string[]>>({});
  const [modalNote, setModalNote] = useState('');

  // Payment modal
  const [paymentOrder, setPaymentOrder] = useState<CafeOrder | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [paymentRef, setPaymentRef] = useState('');
  const [releaseAfterPay, setReleaseAfterPay] = useState(true);
  const [payingBusy, setPayingBusy] = useState(false);

  // Reserved / Blocked table action popup + live timer clock
  const [reservedPromptTable, setReservedPromptTable] =
    useState<PosTableSummary | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const init = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(id);
    };
  }, []);

  // History state
  const [historyOrders, setHistoryOrders] = useState<CafeOrder[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDateFilter, setHistoryDateFilter] = useState<
    'today' | 'yesterday' | 'all'
  >('today');
  const [historySourceFilter, setHistorySourceFilter] = useState<
    'all' | 'online' | 'manual_pos'
  >('all');
  const [historyPayFilter, setHistoryPayFilter] = useState<'all' | 'paid' | 'unpaid'>(
    'all'
  );
  const [historySearch, setHistorySearch] = useState('');

  const loadTables = useCallback(async () => {
    if (!hasAccess) return;
    setTablesLoading(true);
    try {
      const res = await authFetch('/api/pos/tables');
      if (res.ok) {
        const data = (await res.json()) as { tables?: PosTableSummary[] };
        setTables(data.tables || []);
      }
    } catch {
      // ignore transient error
    } finally {
      setTablesLoading(false);
    }
  }, [authFetch, hasAccess]);

  const loadHistory = useCallback(async () => {
    if (!hasAccess) return;
    setHistoryLoading(true);
    try {
      const res = await authFetch('/api/orders?scope=all');
      if (res.ok) {
        const data = (await res.json()) as { orders?: CafeOrder[] };
        setHistoryOrders(data.orders || []);
      }
    } catch {
      // ignore
    } finally {
      setHistoryLoading(false);
    }
  }, [authFetch, hasAccess]);

  useEffect(() => {
    if (!hasAccess) return;
    let active = true;
    let pollTimer: number | null = null;
    let debounceTimer: number | null = null;

    const fetchTablesLive = () => {
      authFetch('/api/pos/tables')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { tables?: PosTableSummary[] } | null) => {
          if (active && data?.tables) setTables(data.tables);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setTablesLoading(false);
        });
    };

    const scheduleSync = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (active) fetchTablesLive();
      }, 200);
    };

    const startFallbackPoll = () => {
      if (pollTimer || !active) return;
      pollTimer = window.setInterval(() => {
        if (active) fetchTablesLive();
      }, 6000);
    };

    // Initial load
    fetchTablesLive();

    // Real-time Firestore listeners for instant multi-waiter table sync
    const db = getClientDb();
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(60)),
      () => scheduleSync(),
      () => startFallbackPoll()
    );
    const unsubTables = onSnapshot(
      collection(db, 'cafe_tables'),
      () => scheduleSync(),
      () => startFallbackPoll()
    );

    return () => {
      active = false;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      unsubOrders();
      unsubTables();
    };
  }, [hasAccess, authFetch]);

  useEffect(() => {
    if (viewMode !== 'history' || !hasAccess) return;
    let active = true;
    authFetch('/api/orders?scope=all')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { orders?: CafeOrder[] } | null) => {
        if (active && data?.orders) setHistoryOrders(data.orders);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [viewMode, hasAccess, authFetch]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const selectedTable = useMemo(
    () =>
      orderType === 'dine_in'
        ? tables.find((t) => t.tableNumber === selectedTableNumber) || null
        : null,
    [orderType, selectedTableNumber, tables]
  );

  const existingActiveOrder = selectedTable?.activeOrder || null;

  const filteredTables = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return tables.filter((t) => {
      if (tableFilter === 'available' && t.liveStatus !== 'available') return false;
      if (
        tableFilter === 'occupied' &&
        (t.liveStatus === 'available' || t.liveStatus === 'blocked')
      ) {
        return false;
      }
      if (tableFilter === 'blocked' && t.liveStatus !== 'blocked') return false;
      if (q && !`${t.tableNumber} ${t.label || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tables, tableFilter, tableSearch]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (q) {
        const hay = `${item.name} ${item.description} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategory, menuSearch]);

  const draftSubtotal = useMemo(
    () => draftLines.reduce((sum, l) => sum + unitPriceOf(l) * l.quantity, 0),
    [draftLines]
  );

  const discountVal = Math.max(0, Number(discountInput) || 0);
  const effectiveSubtotal =
    (existingActiveOrder ? existingActiveOrder.subtotal : 0) + draftSubtotal;
  const effectiveDiscount = Math.min(effectiveSubtotal, discountVal);
  const taxableBase = Math.max(0, effectiveSubtotal - effectiveDiscount);
  const taxPct = Number(settings.taxPercentage || 0);
  const servicePct =
    orderType === 'dine_in' ? Number(settings.serviceChargePercentage || 0) : 0;
  const packagingFlat =
    orderType === 'takeaway' ? Number(settings.packagingChargeFlat || 0) : 0;
  const estimatedTax = Math.round(taxableBase * taxPct) / 100;
  const estimatedService = Math.round(taxableBase * servicePct) / 100;
  const estimatedTotal =
    Math.round((taxableBase + estimatedTax + estimatedService + packagingFlat) * 100) /
    100;

  const draftCount = draftLines.reduce((s, l) => s + l.quantity, 0);

  const openTableForOrder = (table: PosTableSummary) => {
    if (table.liveStatus === 'blocked') {
      setReservedPromptTable(table);
      return;
    }
    setOrderType('dine_in');
    setSelectedTableNumber(table.tableNumber);
    setDraftLines([]);
    setOrderNotes('');
    setDiscountInput('');
    setViewMode('order');
    setMobileCartOpen(false);
  };

  const handleToggleBlockTable = async (
    table: PosTableSummary,
    options?: { openAfterUnblock?: boolean }
  ) => {
    if (table.activeOrder) {
      setReservedPromptTable(table);
      return;
    }
    setTogglingTableId(table.id);
    try {
      const nextBlocked = !table.isBlocked;
      const res = await authFetch('/api/pos/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: table.id, isBlocked: nextBlocked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update table');
      const durText =
        typeof data.durationMinutes === 'number'
          ? ` · Time spent: ${data.durationMinutes}m`
          : '';
      showToast(
        `${table.tableNumber} ${nextBlocked ? 'blocked' : 'unblocked'}${durText}`,
        'success'
      );
      await loadTables();
      setReservedPromptTable(null);
      if (!nextBlocked && options?.openAfterUnblock) {
        setOrderType('dine_in');
        setSelectedTableNumber(table.tableNumber);
        setDraftLines([]);
        setOrderNotes('');
        setDiscountInput('');
        setViewMode('order');
        setMobileCartOpen(false);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setTogglingTableId(null);
    }
  };

  const handleItemBoxTap = (item: MenuItem) => {
    if (!item.isAvailable || item.isSoldOut) return;
    if ((item.customizations || []).length > 0) {
      const defaults: Record<string, string[]> = {};
      for (const g of item.customizations || []) {
        if (g.required && g.options[0]) defaults[g.id] = [g.options[0].id];
      }
      setCustomizingItem(item);
      setModalQty(1);
      setModalSelections(defaults);
      setModalNote('');
      return;
    }

    const lineId = makeLineKey(item.id, [], '');
    setDraftLines((prev) => {
      const idx = prev.findIndex((p) => p.lineId === lineId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { lineId, menuItem: item, quantity: 1, selectedCustomizations: [] }];
    });
  };

  const decrementItemFromGrid = (item: MenuItem) => {
    setDraftLines((prev) => {
      // Find last matching draft line for this item and decrement by 1
      let matchIdx = -1;
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (prev[i].menuItem.id === item.id) {
          matchIdx = i;
          break;
        }
      }
      if (matchIdx < 0) return prev;
      const next = [...prev];
      const target = next[matchIdx];
      if (target.quantity <= 1) {
        next.splice(matchIdx, 1);
      } else {
        next[matchIdx] = { ...target, quantity: target.quantity - 1 };
      }
      return next;
    });
  };

  const confirmCustomItem = () => {
    if (!customizingItem) return;
    const resolved: SelectedCustomization[] = [];
    for (const g of customizingItem.customizations || []) {
      const picked = modalSelections[g.id] || [];
      if (g.required && picked.length === 0) {
        showToast(`Select ${g.name}`, 'error');
        return;
      }
      for (const optId of picked) {
        const opt = g.options.find((o) => o.id === optId);
        if (opt) {
          resolved.push({
            groupId: g.id,
            groupName: g.name,
            optionId: opt.id,
            optionLabel: opt.label,
            priceDelta: opt.priceDelta,
          });
        }
      }
    }
    const lineId = makeLineKey(customizingItem.id, resolved, modalNote);
    setDraftLines((prev) => {
      const idx = prev.findIndex((p) => p.lineId === lineId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + modalQty };
        return next;
      }
      return [
        ...prev,
        {
          lineId,
          menuItem: customizingItem,
          quantity: modalQty,
          selectedCustomizations: resolved,
          notes: modalNote.trim() || undefined,
        },
      ];
    });
    setCustomizingItem(null);
  };

  const updateDraftQty = (lineId: string, delta: number) => {
    setDraftLines((prev) =>
      prev
        .map((l) => (l.lineId === lineId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
  };

  const handleClearDraft = async () => {
    if (draftLines.length === 0) return;
    const ok = await confirm({
      title: 'Clear Draft Order?',
      message: 'Remove all unsent items from the current cart?',
      confirmLabel: 'Clear Draft',
      tone: 'danger',
    });
    if (!ok) return;
    setDraftLines([]);
    setOrderNotes('');
    setDiscountInput('');
  };

  const handleConfirmOrder = async () => {
    if (submitting) return;
    if (orderType === 'dine_in' && !selectedTableNumber) {
      showToast('Select a table first', 'error');
      setViewMode('tables');
      return;
    }
    if (draftLines.length === 0) {
      showToast('Tap dishes to add them first', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `pos_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const isAppend = Boolean(existingActiveOrder);

      const res = await authFetch('/api/pos/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: isAppend ? 'append' : 'create',
          orderId: isAppend ? existingActiveOrder?.id : undefined,
          orderType,
          tableNumber: orderType === 'dine_in' ? selectedTableNumber : undefined,
          guestCount: orderType === 'dine_in' ? guestCount : undefined,
          notes: orderNotes.trim() || undefined,
          discountAmount: discountVal > 0 ? discountVal : undefined,
          idempotencyKey,
          items: draftLines.map((l) => ({
            menuItemId: l.menuItem.id,
            quantity: l.quantity,
            selectedCustomizations: l.selectedCustomizations.map((c) => ({
              groupId: c.groupId,
              optionId: c.optionId,
            })),
            notes: l.notes,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to place POS order');

      const savedOrder = data.order as CafeOrder;
      const kotTicket = data.kotTicket as KotTicket | undefined;

      showToast(
        isAppend
          ? `Added items to ${savedOrder.orderNumber}`
          : `Order ${savedOrder.orderNumber} sent to kitchen`,
        'success'
      );

      setDraftLines([]);
      setOrderNotes('');
      setDiscountInput('');
      setMobileCartOpen(false);
      await loadTables();

      if (kotTicket) {
        const job = await printKOT(kotTicket, settings);
        if (job.status !== 'printed') {
          showToast(job.error || 'KOT saved — tap Reprint KOT to retry', 'error');
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!paymentOrder || payingBusy) return;
    setPayingBusy(true);
    try {
      const res = await authFetch(`/api/pos/orders/${paymentOrder.id}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_paid',
          method: paymentMethod,
          reference: paymentRef.trim() || undefined,
          releaseTable: releaseAfterPay,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment failed');

      showToast(
        `Payment recorded for ${paymentOrder.orderNumber}${
          releaseAfterPay ? ' · Table released' : ''
        }`,
        'success'
      );
      setPaymentOrder(null);
      setPaymentRef('');
      await loadTables();
      if (releaseAfterPay && viewMode === 'order') setViewMode('tables');
      if (viewMode === 'history') await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment error', 'error');
    } finally {
      setPayingBusy(false);
    }
  };

  const handleReleaseTable = async (order: CafeOrder) => {
    try {
      const res = await authFetch(`/api/pos/orders/${order.id}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'release_table' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cannot release table');
      const elapsed = formatDurationFrom(order.createdAt, nowMs);
      showToast(
        `${order.tableNumber || 'Table'} released${elapsed ? ` · Time spent: ${elapsed}` : ''}`,
        'success'
      );
      await loadTables();
      if (viewMode === 'order') setViewMode('tables');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Release failed', 'error');
    }
  };

  const handleCancelActiveOrder = async (order: CafeOrder) => {
    const ok = await confirm({
      title: `Cancel ${order.orderNumber}?`,
      message: `Cancel this active order on ${
        order.tableNumber || 'this table'
      } and free the table immediately?`,
      confirmLabel: 'Cancel Order',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await authFetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Cancelled',
          reason: 'Cancelled from Manual POS',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel order');
      showToast(`${order.orderNumber} cancelled · Table freed`, 'success');
      await loadTables();
      if (viewMode === 'order') setViewMode('tables');
      if (viewMode === 'history') await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancel failed', 'error');
    }
  };

  const handlePrintOrderBill = async (order: CafeOrder) => {
    const job = await printBill(order, settings, { isReprint: true });
    if (job.status === 'printed') {
      showToast(`Printed Bill ${order.orderNumber}`, 'success');
    } else {
      showToast(job.error || 'Bill print failed', 'error');
    }
  };

  const handleReprintOrderKot = async (order: CafeOrder) => {
    const ticket: KotTicket = {
      id: order.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      orderType: order.orderType,
      tableNumber: order.tableNumber,
      items: order.items,
      notes: order.notes,
      status: order.status,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
    const job = await printKOT(ticket, settings, { isReprint: true });
    if (job.status === 'printed') {
      showToast(`Printed KOT ${order.orderNumber}`, 'success');
    } else {
      showToast(job.error || 'KOT print failed', 'error');
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const todayDate = new Date();
    const todayStr = todayDate.toISOString().slice(0, 10);
    const yesterdayDate = new Date(todayDate);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = yesterdayDate.toISOString().slice(0, 10);

    return historyOrders.filter((o) => {
      const dateStr = (o.createdAt || '').slice(0, 10);
      if (historyDateFilter === 'today' && dateStr !== todayStr) return false;
      if (historyDateFilter === 'yesterday' && dateStr !== yesterdayStr) return false;
      if (
        historySourceFilter !== 'all' &&
        (o.source || 'online') !== historySourceFilter
      ) {
        return false;
      }
      if (
        historyPayFilter !== 'all' &&
        (o.paymentStatus || 'unpaid') !== historyPayFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${o.orderNumber} ${o.tableNumber || ''} ${o.customerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    historyOrders,
    historyDateFilter,
    historySourceFilter,
    historyPayFilter,
    historySearch,
  ]);

  if (loading || catalogLoading || (firebaseUser && syncingProfile && !profile)) {
    return <KotDashboardSkeleton />;
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={<UtensilsCrossed className="w-10 h-10 text-[#45030D]" />}
        title="Paris Cafe Manual POS"
        subtitle="Sign in with an authorized Staff or Administrator account."
      />
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen min-h-dvh flex items-center justify-center px-4 py-16">
        <div className="mx-auto max-w-md text-center space-y-4">
          <XCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
            POS Access Restricted
          </h1>
          <p className="text-sm text-[#6A4B42]">
            Manual order taking is restricted to Paris Cafe staff and administrators.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Cafe
          </Link>
        </div>
      </div>
    );
  }

  const cartPanel = (
    <div className="space-y-3 min-w-0 overflow-x-hidden">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#8C5214]/15">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#2B0E12]">
            {orderType === 'takeaway' ? 'Takeaway Order' : selectedTableNumber}
          </h2>
          {orderType === 'dine_in' && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#6A4B42]">
              <Users className="w-3 h-3" />
              <select
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value))}
                className="bg-transparent font-semibold text-[#45030D] focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} Guests
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <span className="rounded-full bg-[#45030D]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#45030D]">
          {draftCount} new
        </span>
      </div>

      {/* Active Occupied Table Order Summary */}
      {existingActiveOrder && (
        <div className="rounded-2xl border border-[#45030D]/25 bg-[#F5DFC2]/65 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C5214]">
                Active · {existingActiveOrder.orderNumber}
              </p>
              <p className="text-xs font-semibold text-[#2B0E12]">
                {existingActiveOrder.status} ·{' '}
                <span
                  className={
                    existingActiveOrder.paymentStatus === 'paid'
                      ? 'text-emerald-800'
                      : 'text-amber-900'
                  }
                >
                  {(existingActiveOrder.paymentStatus || 'unpaid').toUpperCase()}
                </span>
              </p>
            </div>
            <p className="font-mono text-sm font-bold text-[#45030D]">
              {formatINR(existingActiveOrder.totalAmount)}
            </p>
          </div>

          <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-[#4A322C]">
            {existingActiveOrder.items
              .filter((i) => !i.cancelled)
              .map((it, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span className="truncate">
                    {it.quantity}× {it.name}
                  </span>
                  <span className="font-mono shrink-0">{formatINR(it.lineTotal)}</span>
                </div>
              ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => handlePrintOrderBill(existingActiveOrder)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#8C5214]/25 bg-white py-1.5 text-[11px] font-semibold text-[#2B0E12]"
            >
              <Printer className="w-3.5 h-3.5 text-[#45030D]" />
              Print Bill
            </button>
            <button
              type="button"
              onClick={() => handleReprintOrderKot(existingActiveOrder)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#8C5214]/25 bg-white py-1.5 text-[11px] font-semibold text-[#2B0E12]"
            >
              <ChefHat className="w-3.5 h-3.5 text-[#45030D]" />
              Reprint KOT
            </button>
            {existingActiveOrder.paymentStatus === 'paid' ? (
              <button
                type="button"
                onClick={() => handleReleaseTable(existingActiveOrder)}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Release Table
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPaymentOrder(existingActiveOrder);
                  setPaymentMethod('upi');
                  setPaymentRef('');
                  setReleaseAfterPay(true);
                }}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B0E12] py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#45030D]"
              >
                <CreditCard className="w-3.5 h-3.5 text-[#E2AA58]" />
                Collect Payment ({formatINR(existingActiveOrder.totalAmount)})
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCancelActiveOrder(existingActiveOrder)}
              className="col-span-2 inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="w-3 h-3" />
              Cancel Order &amp; Free Table
            </button>
          </div>
        </div>
      )}

      {/* Draft Items */}
      {draftLines.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#8C5214]/25 p-5 text-center text-xs text-[#6A4B42]">
          Tap any dish box to add it to this order.
        </div>
      ) : (
        <div className="space-y-2 max-h-[38vh] overflow-y-auto overflow-x-hidden pr-1">
          {draftLines.map((line) => (
            <div
              key={line.lineId}
              className="flex items-center gap-2 rounded-2xl border border-[#8C5214]/15 bg-white p-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#2B0E12] truncate">
                  {line.menuItem.name}
                </p>
                {line.selectedCustomizations.length > 0 && (
                  <p className="text-[10px] text-[#6A4B42] truncate">
                    {line.selectedCustomizations.map((c) => c.optionLabel).join(', ')}
                  </p>
                )}
                {line.notes && (
                  <p className="text-[10px] text-[#8C5214] italic truncate">
                    * {line.notes}
                  </p>
                )}
                <p className="font-mono text-[11px] font-bold text-[#45030D] mt-0.5">
                  {formatINR(unitPriceOf(line) * line.quantity)}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-[#F5DFC2] px-1.5 py-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateDraftQty(line.lineId, -1)}
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="min-w-4 text-center text-xs font-bold">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateDraftQty(line.lineId, 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <textarea
          rows={2}
          value={orderNotes}
          onChange={(e) => setOrderNotes(e.target.value)}
          placeholder="Kitchen instructions (optional)..."
          className="w-full rounded-xl border border-[#8C5214]/20 bg-white px-3 py-2 text-xs text-[#2B0E12]"
        />
        <div className="flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-[#8C5214] shrink-0 whitespace-nowrap">
            Discount (₹)
          </label>
          <input
            type="number"
            min={0}
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
            placeholder="0"
            className="flex-1 min-w-0 w-full rounded-xl border border-[#8C5214]/20 bg-white px-3 py-1.5 text-xs font-mono text-[#2B0E12]"
          />
          {draftLines.length > 0 && (
            <button
              type="button"
              onClick={handleClearDraft}
              className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1 pt-2 border-t border-[#8C5214]/15 text-xs text-[#4A322C]">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="font-mono">{formatINR(effectiveSubtotal)}</span>
        </div>
        {effectiveDiscount > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>Discount</span>
            <span className="font-mono">-{formatINR(effectiveDiscount)}</span>
          </div>
        )}
        {estimatedTax > 0 && (
          <div className="flex justify-between">
            <span>Tax ({taxPct}%)</span>
            <span className="font-mono">{formatINR(estimatedTax)}</span>
          </div>
        )}
        {estimatedService > 0 && (
          <div className="flex justify-between">
            <span>Service ({servicePct}%)</span>
            <span className="font-mono">{formatINR(estimatedService)}</span>
          </div>
        )}
        {packagingFlat > 0 && (
          <div className="flex justify-between">
            <span>Packaging</span>
            <span className="font-mono">{formatINR(packagingFlat)}</span>
          </div>
        )}
        <div className="flex justify-between text-base font-bold text-[#2B0E12] pt-1.5 border-t border-[#8C5214]/15">
          <span>Total</span>
          <span className="font-mono">{formatINR(estimatedTotal)}</span>
        </div>
      </div>

      <button
        type="button"
        disabled={submitting || draftLines.length === 0}
        onClick={handleConfirmOrder}
        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#45030D] py-3.5 text-xs sm:text-sm font-bold text-[#FCF5EB] shadow-md hover:bg-[#2B0E12] disabled:opacity-50 tap-press"
      >
        {submitting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <ChefHat className="w-4 h-4 text-[#E2AA58]" />
        )}
        {submitting
          ? 'Sending...'
          : existingActiveOrder
          ? 'Add Items & Send New KOT'
          : 'Confirm Order & Send to Kitchen'}
      </button>
    </div>
  );

  return (
    <div className="w-full min-h-screen min-h-dvh bg-[#F5DFC2] flex flex-col">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 border-b border-[#8C5214]/20 bg-[#FCF5EB]/95 backdrop-blur-md px-3 sm:px-5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {viewMode === 'order' ? (
              <button
                type="button"
                onClick={() => setViewMode('tables')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-3.5 py-2 text-xs font-bold text-[#FCF5EB] hover:bg-[#2B0E12] shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Tables
              </button>
            ) : (
              <Link href="/admin" className="shrink-0">
                <BrandMark variant="mark-light" className="w-9 h-9" />
              </Link>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-semibold leading-tight text-[#2B0E12] truncate">
                {viewMode === 'order'
                  ? orderType === 'takeaway'
                    ? 'Takeaway Order'
                    : `${selectedTableNumber} · Order`
                  : viewMode === 'history'
                  ? 'Order History'
                  : 'Tables & Floor POS'}
              </h1>
              <p className="hidden sm:block text-[11px] text-[#6A4B42]">
                {viewMode === 'order'
                  ? 'Tap any item box to add · Quantity updates instantly'
                  : 'Select an unlocked table, or block / release tables directly'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {viewMode === 'order' && (
              <button
                type="button"
                onClick={() => setMobileCartOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-3 py-1.5 text-xs font-bold text-[#FCF5EB] tap-press"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#E2AA58]" />
                <span>{draftCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'history' ? 'tables' : 'history')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'history'
                  ? 'bg-[#45030D] text-[#FCF5EB]'
                  : 'border border-[#8C5214]/25 bg-white text-[#2B0E12] hover:bg-[#F5DFC2]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              {viewMode === 'history' ? 'Tables' : 'History'}
            </button>

            <Link
              href="/kot"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
            >
              <ChefHat className="w-3.5 h-3.5 text-[#45030D]" />
              KOT
            </Link>
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#45030D]" />
              Admin
            </Link>
          </div>
        </div>
      </header>

      {/* SCREEN 1: PETPOOJA FULL-SCREEN TABLE FLOOR GRID */}
      {viewMode === 'tables' && (
        <div className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'available', 'occupied', 'blocked'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTableFilter(f)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                    tableFilter === f
                      ? 'bg-[#45030D] text-[#FCF5EB]'
                      : 'bg-[#F5DFC2]/70 text-[#2B0E12] hover:bg-[#EAD0AE]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#6A4B42] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search table..."
                  className="w-full rounded-full border border-[#8C5214]/20 bg-white pl-8 pr-3 py-1.5 text-xs text-[#2B0E12]"
                />
              </div>
              <button
                type="button"
                onClick={loadTables}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#8C5214]/20 bg-white hover:bg-[#F5DFC2] shrink-0"
                aria-label="Refresh tables"
              >
                <RefreshCw
                  className={`w-4 h-4 text-[#45030D] ${
                    tablesLoading ? 'animate-spin' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-4">
            {/* Takeaway Shortcut Card */}
            <button
              type="button"
              onClick={() => {
                setOrderType('takeaway');
                setSelectedTableNumber('');
                setDraftLines([]);
                setViewMode('order');
              }}
              className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-[#45030D] bg-[#45030D] p-4 sm:p-5 text-[#FCF5EB] shadow-md hover:bg-[#2B0E12] transition-colors min-h-[148px] sm:min-h-[168px] tap-press"
            >
              <ShoppingBag className="w-7 h-7 text-[#E2AA58]" />
              <span className="font-display text-xl sm:text-2xl font-semibold">Takeaway</span>
              <span className="rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                Counter Order
              </span>
            </button>

            {filteredTables.map((table) => {
              const st = tableStatusStyle(table.liveStatus);
              const isBusy = togglingTableId === table.id;
              return (
                <div
                  key={table.id}
                  onClick={() => openTableForOrder(table)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') openTableForOrder(table);
                  }}
                  className={`cursor-pointer min-w-0 overflow-hidden flex flex-col justify-between rounded-3xl border-2 p-3 sm:p-4 shadow-xs transition-all min-h-[148px] sm:min-h-[168px] ${st.card}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-[#2B0E12] leading-tight">
                        {table.tableNumber}
                      </h2>
                      {table.label && (
                        <p className="text-[11px] text-[#6A4B42] truncate">
                          {table.label}
                        </p>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0 ${st.pill}`}
                    >
                      {st.label}
                    </span>
                  </div>

                  <div className="my-2 space-y-1">
                    {table.activeAmount > 0 ? (
                      <>
                        <p className="font-mono text-xl font-bold text-[#45030D]">
                          {formatINR(table.activeAmount)}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#6A4B42]">
                          <span>
                            {table.activeItemCount} item(s) ·{' '}
                            {table.activeOrder?.createdAt
                              ? formatTimeIST(table.activeOrder.createdAt)
                              : ''}
                          </span>
                          {formatDurationFrom(table.activeOrder?.createdAt, nowMs) && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#45030D]/10 px-1.5 py-0.5 font-mono font-bold text-[#45030D]">
                              <Clock className="w-2.5 h-2.5" />
                              {formatDurationFrom(table.activeOrder?.createdAt, nowMs)}
                            </span>
                          )}
                        </div>
                      </>
                    ) : table.liveStatus === 'blocked' ? (
                      <div className="space-y-1">
                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600">
                          <Lock className="w-3.5 h-3.5" />
                          Reserved / Locked
                        </p>
                        {formatDurationFrom(table.blockedAt, nowMs) && (
                          <p className="inline-flex items-center gap-1 rounded-full bg-zinc-200 px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-800">
                            <Clock className="w-2.5 h-2.5" />
                            {formatDurationFrom(table.blockedAt, nowMs)} spent
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-emerald-800">
                        Tap to start order
                      </p>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-1.5 pt-2 border-t border-[#8C5214]/15"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {table.activeOrder && table.activeOrder.paymentStatus === 'paid' ? (
                      <button
                        type="button"
                        onClick={() => handleReleaseTable(table.activeOrder!)}
                        className="flex-1 rounded-full bg-emerald-700 py-1.5 text-[10px] font-bold uppercase text-white hover:bg-emerald-800"
                      >
                        Release Table
                      </button>
                    ) : !table.activeOrder ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleBlockTable(table)}
                        className={`flex-1 inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[10px] font-bold uppercase transition-colors ${
                          table.isBlocked
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'border border-[#8C5214]/25 bg-white text-[#2B0E12] hover:bg-[#F5DFC2]'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : table.isBlocked ? (
                          <Unlock className="w-3 h-3" />
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                        {table.isBlocked ? 'Unblock' : 'Block Table'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openTableForOrder(table)}
                        className="flex-1 rounded-full bg-[#45030D] py-1.5 text-[10px] font-bold uppercase text-[#FCF5EB]"
                      >
                        Open Order
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SCREEN 2: PETPOOJA ORDERING SCREEN (LEFT CATEGORIES SIDEBAR + BIG ITEM BOXES + CART) */}
      {viewMode === 'order' && (
        <div className="flex-1 grid lg:grid-cols-[210px_1fr_340px] gap-3 p-3 sm:p-4 pb-24 lg:pb-4 items-start">
          {/* LEFT: Vertical All Categories Sidebar (Desktop) */}
          <aside className="hidden lg:flex flex-col gap-1 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-2.5 sticky top-[76px] max-h-[calc(100dvh-92px)] overflow-y-auto">
            <p className="px-3 pt-1 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8C5214]">
              Categories ({activeCategories.length})
            </p>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`w-full text-left rounded-2xl px-3.5 py-2.5 text-xs font-bold transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-[#45030D] text-[#FCF5EB] shadow-xs'
                  : 'text-[#2B0E12] hover:bg-[#F5DFC2]'
              }`}
            >
              All Items
            </button>
            {activeCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`w-full text-left rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-[#45030D] text-[#FCF5EB] shadow-xs'
                    : 'text-[#2B0E12] hover:bg-[#F5DFC2]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </aside>

          {/* CENTER: Search + BIG Tap-to-Add Item Boxes (NO small + button!) */}
          <main className="space-y-3 min-w-0">
            {/* Mobile Sticky Horizontal Categories Strip */}
            <div className="lg:hidden sticky top-[57px] z-20 -mx-3 px-3 py-2 bg-[#F5DFC2]/95 backdrop-blur-md border-b border-[#8C5214]/12 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold ${
                  selectedCategory === 'all'
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12]'
                }`}
              >
                All
              </button>
              {activeCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold ${
                    selectedCategory === cat.id
                      ? 'bg-[#45030D] text-[#FCF5EB]'
                      : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#6A4B42] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search item name..."
                className="w-full rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] pl-11 pr-4 py-3 text-sm text-[#2B0E12] shadow-2xs focus:border-[#45030D] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {filteredMenu.map((item) => {
                const unavailable = !item.isAvailable || item.isSoldOut;
                const qtyInDraft = draftLines
                  .filter((l) => l.menuItem.id === item.id)
                  .reduce((s, l) => s + l.quantity, 0);

                return (
                  <div
                    key={item.id}
                    className={`relative flex flex-col justify-between rounded-2xl border-2 transition-all overflow-hidden min-h-[116px] ${
                      unavailable
                        ? 'border-[#8C5214]/15 bg-[#FCF5EB]/55 opacity-55'
                        : qtyInDraft > 0
                        ? 'border-[#45030D] bg-[#FCF5EB] shadow-md'
                        : 'border-[#8C5214]/18 bg-[#FCF5EB] hover:border-[#45030D]/60 shadow-xs'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={unavailable}
                      onClick={() => handleItemBoxTap(item)}
                      className="flex-1 w-full p-3.5 text-left flex flex-col justify-between gap-2 disabled:cursor-not-allowed tap-press"
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <p className="font-sans text-sm sm:text-[15px] font-bold leading-snug text-[#2B0E12] line-clamp-2">
                          {item.name}
                        </p>
                        <VegBadge isVeg={item.isVeg} />
                      </div>

                      <div className="flex items-center justify-between gap-2 w-full pt-1">
                        <span className="font-mono text-sm font-bold text-[#45030D]">
                          {formatINR(item.price)}
                        </span>
                        {unavailable ? (
                          <span className="rounded-full bg-[#EAD0AE] px-2 py-0.5 text-[9px] font-bold uppercase text-[#6A4B42]">
                            Sold Out
                          </span>
                        ) : qtyInDraft > 0 ? (
                          <span className="rounded-full bg-[#45030D] px-2.5 py-0.5 font-mono text-xs font-bold text-[#FCF5EB]">
                            ×{qtyInDraft}
                          </span>
                        ) : null}
                      </div>
                    </button>

                    {/* Quick decrement strip only shown once added */}
                    {qtyInDraft > 0 && (
                      <div className="flex items-center justify-between bg-[#45030D] text-[#FCF5EB] text-xs font-bold px-1.5 py-1 min-h-[38px]">
                        <button
                          type="button"
                          onClick={() => decrementItemFromGrid(item)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded tap-press"
                          aria-label={`Remove one ${item.name}`}
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="px-2 font-mono text-sm">{qtyInDraft}</span>
                        <button
                          type="button"
                          onClick={() => handleItemBoxTap(item)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded tap-press"
                          aria-label={`Add one more ${item.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </main>

          {/* RIGHT: Live Cart Panel (Desktop) */}
          <aside className="hidden lg:block rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sticky top-[76px] max-h-[calc(100dvh-92px)] overflow-y-auto overflow-x-hidden min-w-0">
            {cartPanel}
          </aside>
        </div>
      )}

      {/* SCREEN 3: ORDER HISTORY */}
      {viewMode === 'history' && (
        <div className="mx-auto w-full max-w-6xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['today', 'yesterday', 'all'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setHistoryDateFilter(d)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                    historyDateFilter === d
                      ? 'bg-[#45030D] text-[#FCF5EB]'
                      : 'bg-[#F5DFC2] text-[#2B0E12]'
                  }`}
                >
                  {d}
                </button>
              ))}
              <select
                value={historySourceFilter}
                onChange={(e) =>
                  setHistorySourceFilter(e.target.value as 'all' | 'online' | 'manual_pos')
                }
                className="rounded-full border border-[#8C5214]/20 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Sources</option>
                <option value="manual_pos">Manual POS</option>
                <option value="online">Online QR</option>
              </select>
              <select
                value={historyPayFilter}
                onChange={(e) =>
                  setHistoryPayFilter(e.target.value as 'all' | 'paid' | 'unpaid')
                }
                className="rounded-full border border-[#8C5214]/20 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Payments</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <input
              type="search"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search order #, table, guest..."
              className="w-full sm:w-60 rounded-full border border-[#8C5214]/20 bg-white px-3.5 py-1.5 text-xs"
            />
          </div>

          <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] overflow-hidden">
            {historyLoading ? (
              <div className="p-8 text-center text-xs text-[#6A4B42]">
                Loading orders...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6A4B42]">
                No orders match these filters.
              </div>
            ) : (
              <div className="divide-y divide-[#8C5214]/12">
                {filteredHistory.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#45030D]">
                          {o.orderNumber}
                        </span>
                        <span className="rounded-full bg-[#F5DFC2] px-2 py-0.5 text-[10px] font-bold text-[#2B0E12]">
                          {o.tableNumber || 'Takeaway'}
                        </span>
                        <span className="rounded-full bg-[#EAD0AE] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#6A4B42]">
                          {o.source === 'manual_pos' ? 'POS' : 'Online'}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            o.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {o.paymentStatus || 'unpaid'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6A4B42]">
                        {formatDateTimeIST(o.createdAt)} · {o.items.length} item(s) ·{' '}
                        {o.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#2B0E12]">
                        {formatINR(o.totalAmount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePrintOrderBill(o)}
                        className="rounded-full border border-[#8C5214]/25 bg-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        Bill
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReprintOrderKot(o)}
                        className="rounded-full border border-[#8C5214]/25 bg-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        KOT
                      </button>
                      {o.paymentStatus !== 'paid' && o.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentOrder(o);
                            setPaymentMethod('upi');
                            setPaymentRef('');
                            setReleaseAfterPay(false);
                          }}
                          className="rounded-full bg-[#45030D] px-3 py-1.5 text-[11px] font-semibold text-[#FCF5EB]"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Sticky Express Waiter Cart Bar (Safe-Area + 1-Tap Send KOT) */}
      {viewMode === 'order' && (draftCount > 0 || existingActiveOrder) && (
        <div className="lg:hidden fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30">
          <div className="flex items-center gap-2 rounded-full bg-[#2B0E12] p-1.5 pl-4 text-[#FCF5EB] shadow-2xl border border-[#E2AA58]/30">
            <button
              type="button"
              onClick={() => setMobileCartOpen(true)}
              className="flex-1 min-w-0 text-left py-1.5 tap-press"
            >
              <p className="text-[11px] font-bold truncate">
                {draftCount > 0
                  ? `${draftCount} item${draftCount === 1 ? '' : 's'} · ${formatINR(estimatedTotal)}`
                  : `Active ${existingActiveOrder?.orderNumber}`}
              </p>
              <p className="text-[10px] text-[#E2AA58] truncate">
                {draftCount > 0 ? 'Tap to review cart' : `Total ${formatINR(existingActiveOrder?.totalAmount || 0)} · Tap to manage`}
              </p>
            </button>
            {draftCount > 0 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmOrder}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#E2AA58] px-4 py-2.5 text-xs font-bold text-[#2B0E12] hover:bg-[#F5DFC2] disabled:opacity-60 tap-press"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ChefHat className="w-3.5 h-3.5" />
                )}
                {submitting ? 'Sending' : 'Send KOT'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMobileCartOpen(true)}
                className="shrink-0 rounded-full bg-[#E2AA58] px-4 py-2.5 text-xs font-bold text-[#2B0E12] tap-press"
              >
                View
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Cart Sheet */}
      {mobileCartOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-[#2B0E12]/55 backdrop-blur-xs"
          onClick={() => setMobileCartOpen(false)}
        >
          <div
            className="w-full max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-[#FCF5EB] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end pb-1">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="p-1 rounded-full hover:bg-[#F5DFC2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {cartPanel}
          </div>
        </div>
      )}

      {/* Item Customization Modal */}
      {customizingItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B0E12]/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setCustomizingItem(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FCF5EB] p-5 space-y-4 max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
                  {customizingItem.name}
                </h3>
                <p className="font-mono text-xs font-bold text-[#45030D]">
                  Base {formatINR(customizingItem.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                className="p-1 rounded-full hover:bg-[#F5DFC2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(customizingItem.customizations || []).map((g) => {
              const picked = modalSelections[g.id] || [];
              return (
                <div key={g.id} className="space-y-1.5">
                  <p className="text-xs font-bold text-[#8C5214] uppercase tracking-wider">
                    {g.name} {g.required ? '(Required)' : `(Up to ${g.maxSelect || 1})`}
                  </p>
                  <div className="space-y-1">
                    {g.options.map((opt) => {
                      const active = picked.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setModalSelections((prev) => {
                              const cur = prev[g.id] || [];
                              if ((g.maxSelect || 1) === 1) {
                                return { ...prev, [g.id]: [opt.id] };
                              }
                              if (active) {
                                return {
                                  ...prev,
                                  [g.id]: cur.filter((x) => x !== opt.id),
                                };
                              }
                              if (cur.length >= (g.maxSelect || 1)) return prev;
                              return { ...prev, [g.id]: [...cur, opt.id] };
                            });
                          }}
                          className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                            active
                              ? 'border-[#45030D] bg-[#F5DFC2] font-semibold'
                              : 'border-[#8C5214]/20 bg-white'
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className="font-mono text-[11px]">
                            {opt.priceDelta > 0 ? `+${formatINR(opt.priceDelta)}` : 'Free'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <input
              type="text"
              value={modalNote}
              onChange={(e) => setModalNote(e.target.value)}
              placeholder="Item note (e.g. less spicy, no ice)"
              className="w-full rounded-xl border border-[#8C5214]/20 bg-white px-3 py-2 text-xs"
            />

            <div className="flex items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 rounded-full bg-[#F5DFC2] px-2 py-1">
                <button
                  type="button"
                  onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                  className="p-1"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-bold text-sm min-w-5 text-center">{modalQty}</span>
                <button
                  type="button"
                  onClick={() => setModalQty((q) => q + 1)}
                  className="p-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={confirmCustomItem}
                className="flex-1 rounded-full bg-[#45030D] py-2.5 text-xs font-bold text-[#FCF5EB]"
              >
                Add to Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Reserved / Blocked Dialog */}
      {reservedPromptTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/55 backdrop-blur-xs p-4"
          onClick={() => setReservedPromptTable(null)}
        >
          <div
            role="dialog"
            aria-label="Table Reserved"
            className="w-full max-w-sm rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#45030D]/10 text-[#45030D] shrink-0">
                <Lock className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-semibold text-[#2B0E12] leading-tight">
                  {reservedPromptTable.tableNumber} is Reserved
                </h3>
                <p className="text-xs text-[#6A4B42] leading-relaxed">
                  {reservedPromptTable.activeOrder
                    ? `Active order ${reservedPromptTable.activeOrder.orderNumber} (${formatINR(
                        reservedPromptTable.activeOrder.totalAmount
                      )}) is on this table. Do you want to add items to the existing order, or release the table first before placing a new order?`
                    : `This table is currently locked${
                        formatDurationFrom(reservedPromptTable.blockedAt, nowMs)
                          ? ` (${formatDurationFrom(
                              reservedPromptTable.blockedAt,
                              nowMs
                            )} elapsed)`
                          : ''
                      }. Do you want to unblock it to add items or start a new order?`}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {reservedPromptTable.activeOrder ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const t = reservedPromptTable;
                      setReservedPromptTable(null);
                      setOrderType('dine_in');
                      setSelectedTableNumber(t.tableNumber);
                      setDraftLines([]);
                      setViewMode('order');
                    }}
                    className="w-full rounded-full bg-[#45030D] py-2.5 text-xs font-bold text-[#FCF5EB] hover:bg-[#2B0E12]"
                  >
                    Add Items to Existing Order
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ord = reservedPromptTable.activeOrder!;
                      setReservedPromptTable(null);
                      if (ord.paymentStatus === 'paid') {
                        handleReleaseTable(ord);
                      } else {
                        setPaymentOrder(ord);
                        setPaymentMethod('upi');
                        setPaymentRef('');
                        setReleaseAfterPay(true);
                      }
                    }}
                    className="w-full rounded-full border border-[#8C5214]/30 bg-white py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
                  >
                    Take New Order
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleBlockTable(reservedPromptTable, {
                        openAfterUnblock: true,
                      })
                    }
                    className="w-full rounded-full bg-[#45030D] py-2.5 text-xs font-bold text-[#FCF5EB] hover:bg-[#2B0E12]"
                  >
                    Add Items to Existing Order
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleBlockTable(reservedPromptTable, {
                        openAfterUnblock: true,
                      })
                    }
                    className="w-full rounded-full border border-[#8C5214]/30 bg-white py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
                  >
                    Take New Order
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setReservedPromptTable(null)}
                className="w-full rounded-full py-2 text-xs font-semibold text-[#6A4B42] hover:text-[#2B0E12]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      {paymentOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/55 backdrop-blur-xs p-4"
          onClick={() => !payingBusy && setPaymentOrder(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C5214]">
                Collect Payment · {paymentOrder.orderNumber}
              </p>
              <h3 className="font-display text-3xl font-semibold text-[#2B0E12]">
                {formatINR(paymentOrder.totalAmount)}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['upi', 'cash', 'card', 'other'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`rounded-xl border py-2.5 text-xs font-bold uppercase ${
                    paymentMethod === m
                      ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                      : 'border-[#8C5214]/25 bg-white text-[#2B0E12]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder="Transaction ref / note (optional)"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs"
            />

            {paymentOrder.orderType === 'dine_in' && !paymentOrder.tableReleasedAt && (
              <label className="flex items-center gap-2 text-xs font-semibold text-[#2B0E12]">
                <input
                  type="checkbox"
                  checked={releaseAfterPay}
                  onChange={(e) => setReleaseAfterPay(e.target.checked)}
                />
                Release {paymentOrder.tableNumber || 'table'} immediately
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={payingBusy}
                onClick={() => setPaymentOrder(null)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-[#6A4B42]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={payingBusy}
                onClick={handleRecordPayment}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] disabled:opacity-60"
              >
                {payingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Mark as Paid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
