'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  BellRing,
  Check,
  ChefHat,
  Clock,
  LogOut,
  Printer,
  Search,
  ShieldCheck,
  Volume2,
  VolumeX,
  XCircle,
  History,
  LayoutGrid,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { getClientDb } from '@/lib/firebase/client';
import { KotTicket, OrderStatus } from '@/types';
import { formatElapsedTimer } from '@/lib/utils';
import { formatTimeIST } from '@/lib/timezone';
import { useToast } from '@/components/Toast';
import { VegBadge } from '@/components/MenuItemCard';
import { BrandMark } from '@/components/BrandMark';
import { AuthGateCard, KotDashboardSkeleton } from '@/components/PageSkeletons';

export default function KotDashboardPage() {
  const { firebaseUser, profile, loading, syncingProfile, authFetch, signOut } = useAuth();
  const { settings } = useCatalog();
  const { showToast } = useToast();

  const [tickets, setTickets] = useState<KotTicket[]>([]);
  const [viewMode, setViewMode] = useState<'kanban' | 'history'>('kanban');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [soundOverride, setSoundOverride] = useState<boolean | null>(null);
  const isPetpoojaMode = settings.posMode === 'petpooja';
  const ringSuppressedByPetpooja =
    isPetpoojaMode && Boolean(settings.muteNativeKotRingWhenPetpooja);
  const soundEnabled =
    soundOverride ?? (settings.kotSoundEnabled && !ringSuppressedByPetpooja);
  const [nowTick, setNowTick] = useState(0);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KotTicket | null>(null);
  const [cancelMode, setCancelMode] = useState<'partial' | 'entire_order'>('partial');
  const [cancelItemIndices, setCancelItemIndices] = useState<number[]>([]);
  const [cancelToppingKeys, setCancelToppingKeys] = useState<string[]>([]);
  const [acceptRemaining, setAcceptRemaining] = useState(true);
  const [cancelReason, setCancelReason] = useState('');
  const [cancellingBusy, setCancellingBusy] = useState(false);
  const [printTicket, setPrintTicket] = useState<KotTicket | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const ringAudioRef = useRef<HTMLAudioElement | null>(null);
  const knownReceivedIds = useRef<Set<string>>(new Set());
  const initialSnapshotDone = useRef(false);

  const hasAccess = Boolean(
    profile && ['super_admin', 'admin', 'kitchen_staff'].includes(profile.role)
  );
  const newOrderCount = useMemo(
    () => tickets.filter((t) => t.status === 'Received').length,
    [tickets]
  );

  // Initialize continuous loud ring audio (/Audio/ring.mp3)
  useEffect(() => {
    const audio = new Audio('/Audio/ring.mp3');
    audio.loop = true;
    audio.volume = 1.0;
    audio.preload = 'auto';
    ringAudioRef.current = audio;

    return () => {
      audio.pause();
      audio.currentTime = 0;
      ringAudioRef.current = null;
    };
  }, []);

  // Ring loudly until every Received order is accepted or rejected/cancelled
  useEffect(() => {
    const audio = ringAudioRef.current;
    if (!audio) return;

    const shouldRing = Boolean(hasAccess && soundEnabled && newOrderCount > 0);
    if (!shouldRing) {
      if (!audio.paused) {
        audio.pause();
        audio.currentTime = 0;
      }
      return;
    }

    const attemptPlay = () => {
      if (!ringAudioRef.current) return;
      ringAudioRef.current.volume = 1.0;
      const playPromise = ringAudioRef.current.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    };

    attemptPlay();

    const handleUserGesture = () => {
      attemptPlay();
    };
    window.addEventListener('pointerdown', handleUserGesture);
    window.addEventListener('keydown', handleUserGesture);

    return () => {
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
    };
  }, [hasAccess, soundEnabled, newOrderCount]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!hasAccess) return;

    let active = true;
    let pollInterval: ReturnType<typeof setInterval> | null = null;

    const applyTickets = (list: KotTicket[]) => {
      if (!active) return;
      setTickets(list);
      const newReceived = list.filter((t) => t.status === 'Received');
      if (initialSnapshotDone.current) {
        const newlyArrived = newReceived.some(
          (t) => !knownReceivedIds.current.has(t.id)
        );
        if (newlyArrived) {
          showToast('New Kitchen Order Ticket received!', 'info');
        }
      }
      knownReceivedIds.current = new Set(newReceived.map((t) => t.id));
      initialSnapshotDone.current = true;
    };

    const fetchFromApi = async () => {
      try {
        const res = await authFetch('/api/orders?scope=all');
        if (!res.ok || !active) return;
        const data = await res.json().catch(() => ({}));
        const mapped: KotTicket[] = (data.orders || []).map((o: KotTicket & { id: string }) => ({
          ...o,
          orderId: o.orderId || o.id,
        }));
        applyTickets(mapped);
      } catch {
        // ignore transient error
      }
    };

    fetchFromApi();

    const db = getClientDb();
    const q = query(collection(db, 'kot_tickets'), orderBy('createdAt', 'desc'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        applyTickets(snap.docs.map((d) => d.data() as KotTicket));
      },
      () => {
        // Fallback polling if client Firestore rules aren't deployed yet
        if (!pollInterval) {
          pollInterval = setInterval(fetchFromApi, 5000);
        }
      }
    );

    return () => {
      active = false;
      if (pollInterval) clearInterval(pollInterval);
      unsub();
    };
  }, [hasAccess, soundEnabled, showToast, authFetch]);

  const updateTicketStatus = async (
    ticket: KotTicket,
    nextStatus: OrderStatus,
    reason?: string
  ) => {
    setUpdatingId(ticket.id);
    try {
      const res = await authFetch(`/api/orders/${ticket.orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          reason,
          assignedStaffId: profile?.uid,
          assignedStaffName: profile?.displayName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update ticket');
      showToast(`${ticket.orderNumber} → ${nextStatus}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const retryPetpoojaPush = async (ticket: KotTicket) => {
    setRetryingOrderId(ticket.orderId);
    try {
      const res = await authFetch('/api/admin/petpooja', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'retry_order',
          orderId: ticket.orderId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Petpooja push failed');
      setTickets((prev) =>
        prev.map((t) =>
          t.orderId === ticket.orderId
            ? {
                ...t,
                petpoojaSyncStatus: 'synced',
                petpoojaOrderId: data.petpoojaOrderId || t.petpoojaOrderId,
                petpoojaSyncError: undefined,
              }
            : t
        )
      );
      showToast(data.message || `${ticket.orderNumber} pushed to Petpooja`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Retry failed', 'error');
    } finally {
      setRetryingOrderId(null);
    }
  };

  const openCancelModal = (ticket: KotTicket) => {
    const activeItems = ticket.items.filter((i) => !i.cancelled);
    const hasToppings = activeItems.some((i) => (i.selectedCustomizations || []).length > 0);
    setCancelTarget(ticket);
    setCancelMode(activeItems.length > 1 || hasToppings ? 'partial' : 'entire_order');
    setCancelItemIndices([]);
    setCancelToppingKeys([]);
    setAcceptRemaining(ticket.status === 'Received');
    setCancelReason('');
  };

  const toggleCancelItemIndex = (idx: number) => {
    setCancelItemIndices((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const toggleCancelTopping = (itemIdx: number, optionId: string) => {
    const key = `${itemIdx}::${optionId}`;
    setCancelToppingKeys((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 3) {
      showToast('Enter a cancellation reason', 'error');
      return;
    }
    if (
      cancelMode === 'partial' &&
      cancelItemIndices.length === 0 &&
      cancelToppingKeys.length === 0
    ) {
      showToast('Select at least one item or topping to cancel, or choose Cancel Entire Order.', 'error');
      return;
    }

    setCancellingBusy(true);
    try {
      const cancelToppings = cancelToppingKeys
        .map((key) => {
          const [idxStr, optionId] = key.split('::');
          return { itemIndex: Number(idxStr), optionId };
        })
        .filter((t) => !cancelItemIndices.includes(t.itemIndex));

      const res = await authFetch(`/api/orders/${cancelTarget.orderId}/cancel-parts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: cancelMode,
          reason: cancelReason.trim(),
          cancelItemIndices: cancelMode === 'partial' ? cancelItemIndices : [],
          cancelToppings: cancelMode === 'partial' ? cancelToppings : [],
          acceptRemaining: cancelMode === 'partial' ? acceptRemaining : false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Cancellation failed');

      if (data.order) {
        setTickets((prev) =>
          prev.map((t) =>
            t.orderId === cancelTarget.orderId
              ? {
                  ...t,
                  items: data.order.items,
                  status: data.order.status,
                  cancelReason: data.order.cancelReason,
                  updatedAt: data.order.updatedAt,
                }
              : t
          )
        );
      }

      showToast(
        cancelMode === 'entire_order'
          ? `${cancelTarget.orderNumber} cancelled`
          : `Updated items on ${cancelTarget.orderNumber}`,
        'success'
      );
      setCancelTarget(null);
      setCancelReason('');
      setCancelItemIndices([]);
      setCancelToppingKeys([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed', 'error');
    } finally {
      setCancellingBusy(false);
    }
  };

  const handlePrint = (ticket: KotTicket) => {
    setPrintTicket(ticket);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.orderNumber} ${t.customerName} ${t.customerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, searchQuery]);

  if (loading || (firebaseUser && syncingProfile && !profile)) {
    return <KotDashboardSkeleton />;
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={<ChefHat className="w-10 h-10 text-[#45030D]" />}
        title="Kitchen Order Tickets (KOT)"
        subtitle="Sign in with an authorized Paris Cafe Kitchen Staff or Administrator account."
      />
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen min-h-dvh flex items-center justify-center px-4 py-16">
        <div className="mx-auto max-w-xl text-center space-y-4">
          <XCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Kitchen Access Restricted
          </h1>
          <p className="text-sm text-[#6A4B42]">
            Your account ({profile.email}) is currently assigned the <strong>{profile.role}</strong> role. Ask an Admin to grant Kitchen Staff access.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Cafe
            </Link>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-4 py-2.5 text-xs font-semibold text-[#2B0E12]"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const columns: Array<{
    status: OrderStatus;
    title: string;
    nextStatus?: OrderStatus;
    actionLabel?: string;
    accent: string;
  }> = [
    {
      status: 'Received',
      title: 'New Orders',
      nextStatus: 'Accepted',
      actionLabel: 'Accept Ticket',
      accent: 'border-amber-300 bg-amber-50/70',
    },
    {
      status: 'Accepted',
      title: 'Accepted',
      nextStatus: 'Preparing',
      actionLabel: 'Start Preparing',
      accent: 'border-[#B16A10]/40 bg-[#FCF5EB]',
    },
    {
      status: 'Preparing',
      title: 'Preparing',
      nextStatus: 'Ready',
      actionLabel: 'Mark Ready',
      accent: 'border-sky-300 bg-sky-50/50',
    },
    {
      status: 'Ready',
      title: 'Ready for Handover',
      nextStatus: 'Completed',
      actionLabel: 'Mark Completed',
      accent: 'border-emerald-300 bg-emerald-50/50',
    },
  ];

  return (
    <>
      <div className="no-print w-full min-h-screen min-h-dvh px-3 py-3 sm:px-5 lg:px-6 lg:py-4 space-y-5 pb-6">
        {soundEnabled && newOrderCount > 0 && (
          <button
            type="button"
            onClick={() => {
              if (ringAudioRef.current) {
                ringAudioRef.current.volume = 1.0;
                ringAudioRef.current
                  .play()
                  .then(() => setAudioBlocked(false))
                  .catch(() => setAudioBlocked(true));
              }
            }}
            className={`w-full flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm transition-colors ${
              audioBlocked
                ? 'border-red-500 bg-red-600 text-white animate-pulse'
                : 'border-amber-400 bg-amber-100 text-amber-950'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold">
              <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
              {audioBlocked
                ? `${newOrderCount} pending order${newOrderCount > 1 ? 's' : ''} — Tap anywhere here to start loud kitchen ring!`
                : `Loud Ring Active — ${newOrderCount} new order${newOrderCount > 1 ? 's' : ''} waiting for Accept or Reject`}
            </span>
            <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
              {audioBlocked ? 'Tap to Ring' : 'Ringing'}
            </span>
          </button>
        )}

        {/* Top Control Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5">
          <div className="flex items-center gap-3.5">
            <div className="rounded-2xl bg-[#45030D] p-3 text-[#FCF5EB]">
              <ChefHat className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
                  Kitchen Order Tickets
                </h1>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                    isPetpoojaMode
                      ? 'bg-[#8C5214]/15 text-[#8C5214] border border-[#8C5214]/30'
                      : 'bg-[#45030D]/10 text-[#45030D] border border-[#45030D]/20'
                  }`}
                >
                  {isPetpoojaMode ? 'POS: Petpooja' : 'POS: Native'}
                </span>
                {newOrderCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white animate-pulse">
                    <BellRing className="w-3.5 h-3.5" />
                    {newOrderCount} New
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6A4B42]">
                Real-time pass · Synced directly with customer order screens
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-[#6A4B42] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Order ID or guest..."
                className="w-full sm:w-56 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 pl-9 pr-3.5 py-2 text-xs text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setSoundOverride((s) => !(s ?? settings.kotSoundEnabled))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold ${
                soundEnabled
                  ? 'border-[#45030D] bg-[#45030D]/10 text-[#45030D]'
                  : 'border-[#8C5214]/25 bg-[#F5DFC2] text-[#6A4B42]'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>

            <div className="inline-flex rounded-full border border-[#8C5214]/20 bg-[#F5DFC2] p-1">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  viewMode === 'kanban'
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'text-[#6A4B42]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Board
              </button>
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  viewMode === 'history'
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'text-[#6A4B42]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                All &amp; History
              </button>
            </div>

            {['super_admin', 'admin'].includes(profile.role) && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/70 px-3 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#45030D]" />
                Admin
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Cafe
            </Link>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              aria-label="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {viewMode === 'kanban' ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 items-start">
            {columns.map((col) => {
              const colTickets = filteredTickets.filter((t) => t.status === col.status);
              return (
                <section
                  key={col.status}
                  className="rounded-3xl border border-[#8C5214]/20 bg-[#EAD0AE]/70 p-3.5 space-y-3 min-h-[320px]"
                >
                  <div className="flex items-center justify-between px-1.5 py-1">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#2B0E12]">
                      {col.title}
                    </h2>
                    <span className="rounded-full bg-[#2B0E12] px-2.5 py-0.5 text-xs font-bold text-[#FCF5EB]">
                      {colTickets.length}
                    </span>
                  </div>

                  {colTickets.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#8C5214]/25 p-6 text-center text-xs text-[#6A4B42]">
                      No tickets in {col.title}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {colTickets.map((ticket) => {
                        void nowTick;
                        const isNew = ticket.status === 'Received';
                        return (
                          <article
                            key={ticket.id}
                            className={`rounded-2xl border p-4 space-y-3 shadow-xs transition-all ${
                              col.accent
                            } ${isNew ? 'ring-2 ring-amber-400/70' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-base font-bold text-[#2B0E12]">
                                    {ticket.orderNumber}
                                  </span>
                                  <span className="rounded-full bg-[#2B0E12]/8 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#2B0E12]">
                                    {ticket.orderType === 'dine_in'
                                      ? ticket.tableNumber || 'Dine-In'
                                      : 'Takeaway'}
                                  </span>
                                </div>
                                <p className="text-xs font-medium text-[#2B0E12] mt-0.5">
                                  {ticket.customerName}
                                </p>
                                <p className="font-mono text-[11px] text-[#6A4B42]">
                                  {ticket.customerPhone}
                                </p>
                                {(ticket.posMode === 'petpooja' || ticket.petpoojaSyncStatus) && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <span
                                      title={ticket.petpoojaSyncError || undefined}
                                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        ticket.petpoojaSyncStatus === 'synced'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : ticket.petpoojaSyncStatus === 'failed'
                                          ? 'bg-red-100 text-red-800'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}
                                    >
                                      {ticket.petpoojaSyncStatus === 'synced'
                                        ? `Petpooja Synced${ticket.petpoojaOrderId ? ` #${ticket.petpoojaOrderId}` : ''}`
                                        : ticket.petpoojaSyncStatus === 'failed'
                                        ? 'Petpooja Sync Failed'
                                        : 'Petpooja Pending'}
                                    </span>
                                    {ticket.petpoojaSyncStatus === 'failed' && (
                                      <button
                                        type="button"
                                        disabled={retryingOrderId === ticket.orderId}
                                        onClick={() => retryPetpoojaPush(ticket)}
                                        className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-2 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                      >
                                        <RefreshCw
                                          className={`w-2.5 h-2.5 ${
                                            retryingOrderId === ticket.orderId ? 'animate-spin' : ''
                                          }`}
                                        />
                                        Retry Push
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="text-right">
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FCF5EB] border border-[#8C5214]/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#8C5214]">
                                  <Clock className="w-3 h-3" />
                                  {formatElapsedTimer(ticket.createdAt)}
                                </span>
                                <span className="block text-[10px] text-[#6A4B42] mt-1">
                                  {formatTimeIST(ticket.createdAt)}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-2 border-y border-[#8C5214]/15 py-2.5">
                              {ticket.items.map((item, idx) => (
                                <div
                                  key={idx}
                                  className={`text-xs space-y-0.5 ${
                                    item.cancelled ? 'opacity-55' : ''
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2 font-semibold text-[#2B0E12]">
                                    <div className="flex items-start gap-2 min-w-0">
                                      <VegBadge isVeg={item.isVeg} />
                                      <span className={item.cancelled ? 'line-through text-red-800' : ''}>
                                        {item.quantity} × {item.name}
                                      </span>
                                    </div>
                                    {item.cancelled && (
                                      <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-red-700 shrink-0">
                                        Cancelled
                                      </span>
                                    )}
                                  </div>
                                  {item.selectedCustomizations?.length > 0 && (
                                    <p className="pl-6 text-[11px] text-[#6A4B42]">
                                      {item.selectedCustomizations
                                        .map((c) => c.optionLabel)
                                        .join(', ')}
                                    </p>
                                  )}
                                  {item.cancelledCustomizations &&
                                    item.cancelledCustomizations.length > 0 && (
                                      <p className="pl-6 text-[11px] text-red-700 line-through">
                                        Removed:{' '}
                                        {item.cancelledCustomizations
                                          .map((c) => c.optionLabel)
                                          .join(', ')}
                                      </p>
                                    )}
                                  {item.notes && (
                                    <p className="pl-6 text-[11px] font-medium text-[#8C5214]">
                                      Note: {item.notes}
                                    </p>
                                  )}
                                </div>
                              ))}

                              {ticket.notes && (
                                <p className="rounded-lg bg-[#8C5214]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#8C5214]">
                                  Order Note: {ticket.notes}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {col.nextStatus && (
                                <button
                                  type="button"
                                  disabled={updatingId === ticket.id}
                                  onClick={() =>
                                    updateTicketStatus(ticket, col.nextStatus!)
                                  }
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#45030D] px-3 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {col.actionLabel}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePrint(ticket)}
                                className="rounded-xl border border-[#8C5214]/25 bg-[#FCF5EB] p-2.5 text-[#2B0E12] hover:bg-[#F5DFC2]"
                                title="Print KOT"
                                aria-label="Print KOT"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openCancelModal(ticket)}
                                className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-700 hover:bg-red-100"
                                title={isNew ? 'Cancel / Reject Item or Order' : 'Cancel Item, Topping, or Order'}
                                aria-label={isNew ? 'Cancel / Reject Item or Order' : 'Cancel Item, Topping, or Order'}
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                ['all', 'Received', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Cancelled'] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    statusFilter === st
                      ? 'bg-[#45030D] text-[#FCF5EB]'
                      : 'bg-[#F5DFC2] text-[#6A4B42]'
                  }`}
                >
                  {st === 'all' ? 'All Tickets' : st}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#8C5214]/15 text-[#8C5214] uppercase">
                  <tr>
                    <th className="py-2.5 pr-4">Order ID</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Items</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Time</th>
                    <th className="py-2.5">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#8C5214]/10">
                  {filteredTickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-4 font-mono font-bold text-[#2B0E12]">
                        {t.orderNumber}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[#2B0E12]">{t.customerName}</div>
                        <div className="font-mono text-[#6A4B42]">{t.customerPhone}</div>
                      </td>
                      <td className="py-3 pr-4">
                        {t.orderType === 'dine_in'
                          ? `Dine-In (${t.tableNumber || 'Counter'})`
                          : 'Takeaway'}
                      </td>
                      <td className="py-3 pr-4 max-w-xs">
                        {t.items
                          .filter((i) => !i.cancelled)
                          .map((i) => `${i.quantity}x ${i.name}`)
                          .join(', ') || 'All items cancelled'}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-[#F5DFC2] px-2.5 py-1 font-semibold">
                          {t.status}
                        </span>
                        {t.cancelReason && (
                          <div className="text-red-700 mt-0.5">{t.cancelReason}</div>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[#6A4B42]">
                        {formatTimeIST(t.createdAt)}
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => handlePrint(t)}
                          className="rounded-lg border border-[#8C5214]/25 p-1.5 hover:bg-[#F5DFC2]"
                          aria-label="Print ticket"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Cancel / Partial Item & Topping Modal */}
        {cancelTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/55 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleConfirmCancel}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-6 space-y-4 shadow-xl"
            >
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
                  Cancel Items or Order · {cancelTarget.orderNumber}
                </h3>
                <p className="text-xs text-[#6A4B42] mt-0.5">
                  Cancel only an unavailable item or topping, or cancel the full ticket. {cancelTarget.customerName}&apos;s bill and tracking screen update automatically.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#8C5214]/20 bg-[#F5DFC2]/55 p-1">
                <button
                  type="button"
                  onClick={() => setCancelMode('partial')}
                  className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                    cancelMode === 'partial'
                      ? 'bg-[#45030D] text-[#FCF5EB]'
                      : 'text-[#6A4B42] hover:text-[#2B0E12]'
                  }`}
                >
                  Single Item / Topping
                </button>
                <button
                  type="button"
                  onClick={() => setCancelMode('entire_order')}
                  className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                    cancelMode === 'entire_order'
                      ? 'bg-red-600 text-white'
                      : 'text-[#6A4B42] hover:text-[#2B0E12]'
                  }`}
                >
                  Cancel Entire Order
                </button>
              </div>

              {cancelMode === 'partial' && (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {cancelTarget.items.map((item, idx) => {
                    if (item.cancelled) {
                      return (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#8C5214]/15 bg-[#F5DFC2]/30 p-3 opacity-55 text-xs"
                        >
                          <span className="line-through font-semibold">
                            {item.quantity} × {item.name}
                          </span>{' '}
                          <span className="text-red-700 font-semibold">(Already cancelled)</span>
                        </div>
                      );
                    }

                    const wholeItemChecked = cancelItemIndices.includes(idx);
                    const hasActiveToppings = (item.selectedCustomizations || []).length > 0;

                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#8C5214]/20 bg-white/80 p-3 space-y-2"
                      >
                        <label className="flex items-center justify-between gap-2 cursor-pointer text-xs font-semibold text-[#2B0E12]">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={wholeItemChecked}
                              onChange={() => toggleCancelItemIndex(idx)}
                              className="h-4 w-4 accent-[#45030D]"
                            />
                            <span>
                              Cancel Item: {item.quantity} × {item.name}
                            </span>
                          </span>
                          <span className="text-[11px] text-[#8C5214]">
                            {wholeItemChecked ? 'Removing item' : 'Active'}
                          </span>
                        </label>

                        {hasActiveToppings && (
                          <div className="pl-6 pt-1 border-t border-[#8C5214]/12 space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C5214]">
                              Or cancel specific toppings / add-ons:
                            </p>
                            {item.selectedCustomizations.map((opt) => {
                              const checked =
                                wholeItemChecked ||
                                cancelToppingKeys.includes(`${idx}::${opt.optionId}`);
                              return (
                                <label
                                  key={opt.optionId}
                                  className={`flex items-center justify-between gap-2 text-xs ${
                                    wholeItemChecked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer text-[#6A4B42]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      disabled={wholeItemChecked}
                                      checked={checked}
                                      onChange={() => toggleCancelTopping(idx, opt.optionId)}
                                      className="h-3.5 w-3.5 accent-[#45030D]"
                                    />
                                    <span>{opt.optionLabel}</span>
                                  </span>
                                  {opt.priceDelta > 0 && (
                                    <span className="font-mono text-[11px]">+₹{opt.priceDelta}</span>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {cancelTarget.status === 'Received' && (
                    <label className="flex items-center gap-2 rounded-xl border border-[#45030D]/20 bg-[#45030D]/8 px-3 py-2 text-xs font-medium text-[#2B0E12] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptRemaining}
                        onChange={(e) => setAcceptRemaining(e.target.checked)}
                        className="h-4 w-4 accent-[#45030D]"
                      />
                      Also accept remaining items immediately (stops ring alert)
                    </label>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Item out of stock',
                    'Topping unavailable',
                    'Kitchen rush',
                    'Customer requested',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCancelReason(preset)}
                      className="rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 px-2.5 py-1 text-[11px] font-medium text-[#2B0E12] hover:bg-[#F5DFC2]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  required
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Enter reason (shown to guest)..."
                  className="w-full rounded-xl border border-[#8C5214]/25 bg-white p-3 text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={cancellingBusy}
                  onClick={() => {
                    setCancelTarget(null);
                    setCancelReason('');
                  }}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[#6A4B42]"
                >
                  Keep Ticket
                </button>
                <button
                  type="submit"
                  disabled={cancellingBusy}
                  className="rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {cancellingBusy
                    ? 'Updating...'
                    : cancelMode === 'entire_order'
                    ? 'Cancel Entire Order'
                    : 'Update & Cancel Selected'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Dedicated Full-Width Thermal KOT Receipt */}
      {printTicket && (
        <div className="hidden print-only kot-print-receipt font-mono text-[12px] leading-snug text-black w-full">
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <BrandMark variant="mono-print" className="w-11 h-11 mx-auto mb-1" />
            <p className="text-[15px] font-bold tracking-wide">
              {settings.businessName.toUpperCase()}
            </p>
            <p className="text-[11px]">KITCHEN ORDER TICKET</p>
            <p className="text-[20px] font-bold leading-tight mt-1">
              {printTicket.orderNumber}
            </p>
            <p className="text-[11px]">{formatTimeIST(printTicket.createdAt)}</p>
          </div>
          <div className="border-b border-dashed border-black pb-2 mb-2 space-y-0.5 text-[11px]">
            <p>
              <strong>Type:</strong>{' '}
              {printTicket.orderType === 'dine_in'
                ? `DINE-IN (${printTicket.tableNumber || 'Counter'})`
                : 'TAKEAWAY'}
            </p>
            <p>
              <strong>Guest:</strong> {printTicket.customerName}
            </p>
            <p>
              <strong>Phone:</strong> {printTicket.customerPhone}
            </p>
          </div>
          <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1.5">
            {printTicket.items
              .filter((item) => !item.cancelled)
              .map((item, i) => (
                <div key={i} className="w-full">
                  <p className="font-bold text-[12px]">
                    {item.quantity} x {item.name} ({item.isVeg ? 'VEG' : 'NON-VEG'})
                  </p>
                  {item.selectedCustomizations?.length > 0 && (
                    <p className="pl-2 text-[11px]">
                      + {item.selectedCustomizations.map((c) => c.optionLabel).join(', ')}
                    </p>
                  )}
                  {item.notes && <p className="pl-2 text-[11px]">Note: {item.notes}</p>}
                </div>
              ))}
          </div>
          {printTicket.notes && (
            <p className="border-b border-dashed border-black pb-2 mb-2 text-[11px]">
              <strong>Order Note:</strong> {printTicket.notes}
            </p>
          )}
          <p className="text-center text-[11px] font-semibold">--- END OF KOT ---</p>
          <p className="text-center text-[10px] mt-1 tracking-wide">A Product By Aurex</p>
        </div>
      )}
    </>
  );
}
