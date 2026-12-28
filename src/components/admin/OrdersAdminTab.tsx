'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Loader2, Printer, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useToast } from '@/components/Toast';
import { useDialog } from '@/components/ConfirmDialog';
import { CafeOrder, KotTicket, OrderStatus } from '@/types';
import { formatINR } from '@/lib/utils';
import { formatDateTimeIST } from '@/lib/timezone';
import { TableSkeletonRows } from '@/components/PageSkeletons';
import { printBill, printKOT } from '@/lib/printing/printService';

export function OrdersAdminTab() {
  const { getToken } = useAuth();
  const { settings, refreshCatalog } = useCatalog();
  const { showToast } = useToast();
  const { prompt } = useDialog();

  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [selectedOrder, setSelectedOrder] = useState<CafeOrder | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [togglingKotKey, setTogglingKotKey] = useState<'kotSoundEnabled' | 'kotAutoAccept' | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/orders?scope=all', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } finally {
      setLoading(false);
    }
  }, [getToken]);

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
        const res = await fetch('/api/orders?scope=all', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (res.ok && active) {
          const data = await res.json();
          setOrders(data.orders || []);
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
  }, [getToken]);

  const handleStatusChange = async (order: CafeOrder, nextStatus: OrderStatus) => {
    if (updatingOrderId) return;
    let reason: string | undefined;
    if (nextStatus === 'Cancelled') {
      const promptReason = await prompt({
        title: `Cancel ${order.orderNumber}`,
        message: 'Provide a short reason for cancelling this order. This is recorded in the order history.',
        placeholder: 'e.g., Item unavailable / Guest requested cancellation',
        confirmLabel: 'Cancel Order',
        minLength: 3,
      });
      if (!promptReason) return;
      reason = promptReason;
    }
    setUpdatingOrderId(order.id);
    try {
      const token = await getToken();
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to update status', 'error');
        return;
      }
      showToast(`${order.orderNumber} updated to ${nextStatus}`, 'success');
      await loadOrders();
    } catch {
      showToast('Network error updating status', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const toggleKotSetting = async (
    key: 'kotSoundEnabled' | 'kotAutoAccept',
    val: boolean
  ) => {
    if (togglingKotKey) return;
    setTogglingKotKey(key);
    try {
      const token = await getToken();
      await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ [key]: val }),
      });
      await refreshCatalog();
      showToast('KOT operational setting updated', 'success');
    } catch {
      showToast('Failed to update KOT setting', 'error');
    } finally {
      setTogglingKotKey(null);
    }
  };

  const handleRetryPetpooja = async (order: CafeOrder) => {
    setRetryingId(order.id);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch('/api/admin/petpooja', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'retry_order', orderId: order.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Petpooja push failed');
      showToast(data.message || `${order.orderNumber} pushed to Petpooja`, 'success');
      await loadOrders();
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) =>
          prev
            ? {
                ...prev,
                petpoojaSyncStatus: 'synced',
                petpoojaOrderId: data.petpoojaOrderId || prev.petpoojaOrderId,
                petpoojaSyncError: undefined,
              }
            : null
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Retry failed', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.customerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
            KOT &amp; Kitchen Operations
          </h2>
          <p className="text-xs text-[#6A4B42]">
            Configure kitchen alert behavior or open the live Kanban KOT display
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-full border border-[#8C5214]/20 bg-[#F5DFC2] px-3.5 py-1.5 text-xs font-medium">
            <input
              type="checkbox"
              disabled={togglingKotKey === 'kotSoundEnabled'}
              checked={settings.kotSoundEnabled}
              onChange={(e) => toggleKotSetting('kotSoundEnabled', e.target.checked)}
            />
            {togglingKotKey === 'kotSoundEnabled' && (
              <Loader2 className="w-3 h-3 animate-spin" />
            )}
            KOT Sound Alerts
          </label>
          <label className="inline-flex items-center gap-2 rounded-full border border-[#8C5214]/20 bg-[#F5DFC2] px-3.5 py-1.5 text-xs font-medium">
            <input
              type="checkbox"
              disabled={togglingKotKey === 'kotAutoAccept'}
              checked={settings.kotAutoAccept}
              onChange={(e) => toggleKotSetting('kotAutoAccept', e.target.checked)}
            />
            {togglingKotKey === 'kotAutoAccept' && (
              <Loader2 className="w-3 h-3 animate-spin" />
            )}
            Auto-Accept Orders
          </label>
          <Link
            href="/kot"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB]"
          >
            Open Live KOT Board
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6A4B42] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, name, phone..."
              className="rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/50 pl-9 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              ['all', 'Received', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Cancelled'] as const
            ).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  statusFilter === s
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'bg-[#F5DFC2] text-[#6A4B42]'
                }`}
              >
                {s === 'all' ? 'All' : s}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <TableSkeletonRows rows={6} cols={6} />
        ) : filtered.length === 0 ? (
          <p className="text-sm text-[#6A4B42] py-6 text-center">No matching orders.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#8C5214]/15 text-[#8C5214] uppercase">
                <tr>
                  <th className="py-2.5 pr-4">Order</th>
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Items</th>
                  <th className="py-2.5 pr-4">Total</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#8C5214]/10">
                {filtered.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4">
                      <span className="font-mono font-bold text-[#2B0E12]">
                        {o.orderNumber}
                      </span>
                      <span className="block text-[11px] text-[#6A4B42]">
                        {formatDateTimeIST(o.createdAt)}
                      </span>
                      {(o.posMode === 'petpooja' || o.petpoojaSyncStatus) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span
                            title={o.petpoojaSyncError || undefined}
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              o.petpoojaSyncStatus === 'synced'
                                ? 'bg-emerald-100 text-emerald-800'
                                : o.petpoojaSyncStatus === 'failed'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {o.petpoojaSyncStatus === 'synced'
                              ? `Petpooja${o.petpoojaOrderId ? ` #${o.petpoojaOrderId}` : ''}`
                              : o.petpoojaSyncStatus === 'failed'
                              ? 'PP Failed'
                              : 'PP Pending'}
                          </span>
                          {o.petpoojaSyncStatus === 'failed' && (
                            <button
                              type="button"
                              disabled={retryingId === o.id}
                              onClick={() => handleRetryPetpooja(o)}
                              className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-2 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-2.5 h-2.5 ${
                                  retryingId === o.id ? 'animate-spin' : ''
                                }`}
                              />
                              Retry
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="font-medium text-[#2B0E12] block">
                        {o.customerName}
                      </span>
                      <span className="font-mono text-[#6A4B42]">{o.customerPhone}</span>
                    </td>
                    <td className="py-3 pr-4 max-w-xs">
                      {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </td>
                    <td className="py-3 pr-4 font-semibold">{formatINR(o.totalAmount)}</td>
                    <td className="py-3 pr-4">
                      <div className="inline-flex items-center gap-1.5">
                        <select
                          disabled={updatingOrderId === o.id}
                          value={o.status}
                          onChange={(e) =>
                            handleStatusChange(o, e.target.value as OrderStatus)
                          }
                          className="rounded-lg border border-[#8C5214]/25 bg-[#F5DFC2] px-2.5 py-1 text-xs font-semibold disabled:opacity-60"
                        >
                          {(
                            [
                              'Received',
                              'Accepted',
                              'Preparing',
                              'Ready',
                              'Completed',
                              'Cancelled',
                            ] as OrderStatus[]
                          ).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        {updatingOrderId === o.id && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
                        )}
                      </div>
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(o)}
                        className="text-[#45030D] font-semibold hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/50 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-mono text-2xl font-bold text-[#2B0E12]">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-[#6A4B42]">
                  {selectedOrder.customerName} · {selectedOrder.customerPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-full bg-[#F5DFC2] px-3 py-1 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <div className="space-y-2 border-y border-[#8C5214]/15 py-3 text-xs">
              {selectedOrder.items.map((i, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className={i.cancelled ? 'line-through text-red-700' : ''}>
                      {i.quantity}x {i.name} {i.cancelled ? '(Cancelled)' : ''}
                    </span>
                    <span className="font-semibold">{formatINR(i.lineTotal)}</span>
                  </div>
                  {i.cancelledCustomizations && i.cancelledCustomizations.length > 0 && (
                    <p className="text-[11px] text-red-700 line-through">
                      Removed: {i.cancelledCustomizations.map((c) => c.optionLabel).join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-between text-sm font-bold">
              <span>Grand Total</span>
              <span>{formatINR(selectedOrder.totalAmount)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#8C5214]/15">
              <button
                type="button"
                onClick={async () => {
                  const job = await printBill(selectedOrder, settings, {
                    isReprint: true,
                  });
                  if (job.status === 'printed') {
                    showToast(`Printed Bill ${selectedOrder.orderNumber}`, 'success');
                  } else {
                    showToast(job.error || 'Bill print failed', 'error');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Bill
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ticket: KotTicket = {
                    id: selectedOrder.id,
                    orderId: selectedOrder.id,
                    orderNumber: selectedOrder.orderNumber,
                    customerId: selectedOrder.customerId,
                    status: selectedOrder.status,
                    orderType: selectedOrder.orderType,
                    tableNumber: selectedOrder.tableNumber,
                    customerName: selectedOrder.customerName,
                    customerPhone: selectedOrder.customerPhone,
                    items: selectedOrder.items,
                    notes: selectedOrder.notes,
                    createdAt: selectedOrder.createdAt,
                    updatedAt: selectedOrder.updatedAt,
                  };
                  const job = await printKOT(ticket, settings, { isReprint: true });
                  if (job.status === 'printed') {
                    showToast(`Printed KOT ${selectedOrder.orderNumber}`, 'success');
                  } else {
                    showToast(job.error || 'KOT print failed', 'error');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-white px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
              >
                <Printer className="w-3.5 h-3.5 text-[#45030D]" />
                Print KOT
              </button>
            </div>
            {(selectedOrder.posMode === 'petpooja' || selectedOrder.petpoojaSyncStatus) && (
              <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/50 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#2B0E12]">
                    POS Mode: Petpooja Middleware
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      selectedOrder.petpoojaSyncStatus === 'synced'
                        ? 'bg-emerald-100 text-emerald-800'
                        : selectedOrder.petpoojaSyncStatus === 'failed'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {selectedOrder.petpoojaSyncStatus || 'pending'}
                  </span>
                </div>
                {selectedOrder.petpoojaOrderId && (
                  <p className="font-mono text-[11px] text-[#6A4B42]">
                    Petpooja Order ID: {selectedOrder.petpoojaOrderId}
                  </p>
                )}
                {selectedOrder.petpoojaSyncError && (
                  <p className="text-[11px] text-red-700">
                    Error: {selectedOrder.petpoojaSyncError}
                  </p>
                )}
                {selectedOrder.petpoojaSyncStatus === 'failed' && (
                  <button
                    type="button"
                    disabled={retryingId === selectedOrder.id}
                    onClick={() => handleRetryPetpooja(selectedOrder)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-3 py-1.5 text-[11px] font-semibold text-[#FCF5EB] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${
                        retryingId === selectedOrder.id ? 'animate-spin' : ''
                      }`}
                    />
                    Retry Petpooja Push
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
