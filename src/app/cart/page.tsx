'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
  UserCheck,
  AlertTriangle,
  X,
  RefreshCw,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useCatalog } from '@/context/CatalogContext';
import { useAuth } from '@/context/AuthContext';
import { formatINR, isAdminRole } from '@/lib/utils';
import { VegBadge } from '@/components/MenuItemCard';
import { PhoneOtpVerification } from '@/components/PhoneOtpVerification';
import { SkeletonBox } from '@/components/PageSkeletons';
import { useToast } from '@/components/Toast';
import { OrderType } from '@/types';

export default function CartPage() {
  const router = useRouter();
  const {
    items,
    subtotal,
    tableInfo,
    tableResolving,
    tableError,
    resolveTableCode,
    clearTableSelection,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();
  const { settings, loading: catalogLoading } = useCatalog();
  const {
    firebaseUser,
    profile,
    loading: authLoading,
    signingIn,
    syncingProfile,
    authError,
    signInWithGoogle,
    retrySync,
    authFetch,
  } = useAuth();
  const { showToast } = useToast();

  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [scannerOpen, setScannerOpen] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear?: () => void } | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const idempotencyKeyRef = useRef<string>('');

  const hasScannedTable = Boolean(
    tableInfo?.verifiedByQr && tableInfo?.tableToken && tableInfo?.tableNumber
  );
  const isAdmin = isAdminRole(profile?.role);
  const dineInNeedsTableScan = orderType === 'dine_in' && !hasScannedTable;

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        try {
          scannerRef.current.clear?.();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopScanner = async () => {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      try {
        scannerRef.current.clear?.();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    const readerEl = document.getElementById('cart-table-qr-reader');
    if (readerEl) readerEl.innerHTML = '';
    setScannerOpen(false);
  };

  const toggleTableScanner = async () => {
    if (scannerOpen) {
      await stopScanner();
      return;
    }

    setScannerOpen(true);
    setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const qr = new Html5Qrcode('cart-table-qr-reader');
        scannerRef.current = qr;
        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            await qr.stop().catch(() => {});
            try {
              qr.clear();
            } catch {
              // ignore
            }
            scannerRef.current = null;
            const readerEl = document.getElementById('cart-table-qr-reader');
            if (readerEl) readerEl.innerHTML = '';
            setScannerOpen(false);
            const resolved = await resolveTableCode(decodedText);
            if (resolved) {
              showToast(`Table ${resolved.tableNumber} verified!`, 'success');
            } else {
              showToast('Invalid or inactive table QR code.', 'error');
            }
          },
          () => {}
        );
      } catch {
        showToast('Camera permission denied or unavailable on this device.', 'error');
        setScannerOpen(false);
      }
    }, 150);
  };
  const getIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    return idempotencyKeyRef.current;
  };

  const unavailableItems = items.filter(
    (ci) => !ci.menuItem.isAvailable || ci.menuItem.isSoldOut
  );

  const charges = useMemo(() => {
    const taxAmount = Math.round(subtotal * (settings.taxPercentage / 100) * 100) / 100;
    const serviceChargeAmount =
      Math.round(subtotal * (settings.serviceChargePercentage / 100) * 100) / 100;
    const packagingChargeAmount =
      orderType === 'takeaway' ? settings.packagingChargeFlat : 0;
    const total =
      Math.round((subtotal + taxAmount + serviceChargeAmount + packagingChargeAmount) * 100) /
      100;
    return { taxAmount, serviceChargeAmount, packagingChargeAmount, total };
  }, [subtotal, settings, orderType]);

  const handlePlaceOrder = async () => {
    if (!profile) {
      showToast('Please sign in with Google to place your order.', 'error');
      return;
    }
    if (!profile.phoneNumber) {
      showToast('Please enter and save your mobile number before ordering.', 'error');
      return;
    }
    if (dineInNeedsTableScan) {
      showToast('Please scan your table QR code before placing a Dine-In order.', 'error');
      return;
    }
    if (unavailableItems.length > 0) {
      showToast('Please remove sold-out or unavailable items from your cart.', 'error');
      return;
    }

    setPlacing(true);
    try {
      const payload = {
        orderType,
        tableToken:
          orderType === 'dine_in' && tableInfo?.verifiedByQr && tableInfo.tableToken
            ? tableInfo.tableToken
            : undefined,
        tableNumber:
          orderType === 'dine_in' && tableInfo?.verifiedByQr
            ? tableInfo.tableNumber
            : undefined,
        notes: orderNotes.trim() || undefined,
        idempotencyKey: getIdempotencyKey(),
        items: items.map((ci) => ({
          menuItemId: ci.menuItem.id,
          quantity: ci.quantity,
          selectedCustomizations: ci.selectedCustomizations.map((c) => ({
            groupId: c.groupId,
            optionId: c.optionId,
          })),
          notes: ci.notes,
        })),
      };

      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Could not place order (${res.status}).`);
      }

      clearCart();
      showToast(`Order ${data.order.orderNumber} sent to Paris Cafe kitchen!`, 'success');
      router.push(`/orders/${data.order.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order failed', 'error');
    } finally {
      setPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16 pb-28 text-center space-y-4 sm:space-y-5">
        <div className="mx-auto flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-[#B16A10]/15 text-[#45030D]">
          <ShoppingBag className="w-6 h-6 sm:w-7 sm:h-7" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#2B0E12]">
          Your Tray Is Empty
        </h1>
        <p className="text-xs sm:text-sm text-[#6A4B42] max-w-md mx-auto">
          Browse our Madikeri kitchen menu for freshly brewed Coorg coffee, biriyani bowls, burgers, and warm viennoiserie.
        </p>
        <Link
          href="/menu"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-5 py-2.5 sm:px-6 sm:py-3 text-xs sm:text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209]"
        >
          Explore Menu
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip px-4 py-4 sm:py-8 sm:px-6 lg:px-8 pb-40 md:pb-24">
      <div className="mb-4 sm:mb-6 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          <Link
            href="/menu"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12] hover:border-[#45030D] shrink-0 tap-press"
            aria-label="Back to Menu"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#2B0E12] leading-tight truncate">
            Review &amp; Checkout
          </h1>
        </div>
        <span className="shrink-0 rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] px-3 py-1 text-[11px] font-semibold text-[#45030D]">
          {items.reduce((s, ci) => s + ci.quantity, 0)}{' '}
          {items.reduce((s, ci) => s + ci.quantity, 0) === 1 ? 'Item' : 'Items'}
        </span>
      </div>

      {isAdmin && (
        <div className="mb-4 sm:mb-6 rounded-2xl border border-[#45030D]/25 bg-[#FCF5EB] p-3.5 sm:p-4 text-xs sm:text-sm text-[#2B0E12] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-[#45030D] shrink-0" />
            <span>Order placement is disabled for administrator accounts.</span>
          </div>
          <Link
            href="/admin"
            className="rounded-full bg-[#45030D] px-3.5 py-1.5 text-xs font-semibold text-[#FCF5EB] shrink-0"
          >
            Admin Dashboard
          </Link>
        </div>
      )}

      {!isAdmin && !settings.orderingEnabled && (
        <div className="mb-4 sm:mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 sm:p-4 text-xs sm:text-sm text-amber-900 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span>
            {settings.orderingPausedMessage?.trim() ||
              'Online ordering is currently paused at Paris Cafe. Please speak with our counter team.'}
          </span>
        </div>
      )}

      {unavailableItems.length > 0 && (
        <div className="mb-4 sm:mb-6 rounded-2xl border border-red-200 bg-red-50 p-3.5 sm:p-4 text-xs sm:text-sm text-red-800 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span>Some items in your tray just sold out or became unavailable. Remove them to proceed.</span>
        </div>
      )}

      <div className="grid gap-4 sm:gap-8 lg:grid-cols-12">
        {/* Left: Items & Order Details */}
        <div className="lg:col-span-7 min-w-0 space-y-4 sm:space-y-6">
          <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] divide-y divide-[#8C5214]/12 overflow-hidden">
            {items.map((ci) => {
              const customDelta = ci.selectedCustomizations.reduce(
                (s, c) => s + c.priceDelta,
                0
              );
              const lineTotal = (ci.menuItem.price + customDelta) * ci.quantity;
              const isUnavailable = !ci.menuItem.isAvailable || ci.menuItem.isSoldOut;

              return (
                <div key={ci.cartLineId} className="p-3 sm:p-5 flex gap-3 sm:gap-4 min-w-0">
                  <img
                    src={ci.menuItem.imageUrl || '/images/coorg-cappuccino.jpg'}
                    alt={ci.menuItem.name}
                    className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl object-cover bg-[#EAD0AE] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                        <VegBadge isVeg={ci.menuItem.isVeg} />
                        <h3 className="font-display text-base sm:text-xl font-semibold text-[#2B0E12] truncate">
                          {ci.menuItem.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          removeItem(ci.cartLineId);
                          showToast(`Removed ${ci.menuItem.name} from cart`, 'info');
                        }}
                        className="text-[#6A4B42] hover:text-red-600 p-1 shrink-0"
                        aria-label={`Remove ${ci.menuItem.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {ci.selectedCustomizations.length > 0 && (
                      <p className="text-[11px] sm:text-xs text-[#6A4B42] mt-0.5 sm:mt-1 break-words">
                        {ci.selectedCustomizations
                          .map((c) => c.optionLabel)
                          .join(' · ')}
                      </p>
                    )}

                    {ci.notes && (
                      <p className="text-[11px] sm:text-xs italic text-[#8C5214] mt-0.5 sm:mt-1 break-words">
                        Note: {ci.notes}
                      </p>
                    )}

                    {isUnavailable && (
                      <p className="text-[11px] sm:text-xs font-semibold text-red-700 mt-1">
                        Sold out / unavailable — remove to continue
                      </p>
                    )}

                    <div className="mt-2 sm:mt-3 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 sm:gap-2.5 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2] px-2 sm:px-2.5 py-0.5 sm:py-1">
                        <button
                          type="button"
                          onClick={() => updateQuantity(ci.cartLineId, ci.quantity - 1)}
                          className="p-0.5 text-[#2B0E12]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <span className="min-w-4 text-center text-xs font-bold">
                          {ci.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(ci.cartLineId, ci.quantity + 1)}
                          className="p-0.5 text-[#2B0E12]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                      <span className="text-xs sm:text-sm font-semibold text-[#2B0E12] shrink-0">
                        {formatINR(lineTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-3.5 sm:p-5 space-y-3 sm:space-y-4">
            <h2 className="font-display text-lg sm:text-2xl font-semibold text-[#2B0E12]">
              Service Preference
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setOrderType('dine_in')}
                className={`relative rounded-xl sm:rounded-2xl border p-3 sm:p-3.5 text-center transition-colors tap-press ${
                  orderType === 'dine_in'
                    ? 'border-[#45030D] bg-[#45030D]/10'
                    : 'border-[#8C5214]/20 bg-[#F5DFC2]/40'
                }`}
              >
                {orderType === 'dine_in' && (
                  <CheckCircle2 className="w-4 h-4 text-[#45030D] absolute top-2 right-2" />
                )}
                <span className="text-xs sm:text-sm font-semibold text-[#2B0E12] block">
                  Dine-In
                </span>
                <span className="text-[11px] sm:text-xs text-[#6A4B42]">Served at table</span>
              </button>
              <button
                type="button"
                onClick={() => setOrderType('takeaway')}
                className={`relative rounded-xl sm:rounded-2xl border p-3 sm:p-3.5 text-center transition-colors tap-press ${
                  orderType === 'takeaway'
                    ? 'border-[#45030D] bg-[#45030D]/10'
                    : 'border-[#8C5214]/20 bg-[#F5DFC2]/40'
                }`}
              >
                {orderType === 'takeaway' && (
                  <CheckCircle2 className="w-4 h-4 text-[#45030D] absolute top-2 right-2" />
                )}
                <span className="text-xs sm:text-sm font-semibold text-[#2B0E12] block">
                  Takeaway
                </span>
                <span className="text-[11px] sm:text-xs text-[#6A4B42]">Packed for pickup</span>
              </button>
            </div>

            {orderType === 'dine_in' && (
              <div className="space-y-2.5">
                {tableResolving ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#8C5214]/20 bg-[#F5DFC2]/50 px-3 py-2.5 text-xs text-[#6A4B42]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
                    Verifying scanned table QR code...
                  </div>
                ) : hasScannedTable && !scannerOpen ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#45030D]/25 bg-[#FCF5EB] px-3 py-2.5 shadow-2xs">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <CheckCircle2 className="w-4 h-4 text-[#45030D] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#2B0E12] truncate">
                          Table: {tableInfo?.tableNumber}
                          {tableInfo?.tableLabel ? ` · ${tableInfo.tableLabel}` : ''}
                        </p>
                        <p className="text-[10px] text-[#8C5214] uppercase tracking-wider font-semibold">
                          Verified via Table QR
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={toggleTableScanner}
                        className="inline-flex items-center gap-1 rounded-full border border-[#45030D]/30 bg-[#FCF5EB] px-2.5 py-1 text-[11px] font-semibold text-[#45030D] hover:bg-[#45030D] hover:text-[#FCF5EB] transition-colors"
                      >
                        <Camera className="w-3 h-3" />
                        Rescan
                      </button>
                      <button
                        type="button"
                        onClick={clearTableSelection}
                        className="text-[11px] font-medium text-[#6A4B42] hover:text-[#2B0E12]"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/90 p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2 min-w-0">
                        <QrCode className="w-4 h-4 text-[#45030D] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#2B0E12]">
                            Table number is not scanned
                          </p>
                          <p className="text-[11px] text-[#6A4B42] leading-snug mt-0.5">
                            Scan the QR code on your table to add your table number and enable ordering.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={toggleTableScanner}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors shrink-0 ${
                          scannerOpen
                            ? 'bg-red-600 text-white'
                            : 'bg-[#45030D] text-[#FCF5EB] hover:bg-[#320209]'
                        }`}
                      >
                        {scannerOpen ? (
                          <>
                            <X className="w-3.5 h-3.5" />
                            Close
                          </>
                        ) : (
                          <>
                            <Camera className="w-3.5 h-3.5" />
                            Scan
                          </>
                        )}
                      </button>
                    </div>

                    {tableError && (
                      <p className="text-[11px] font-medium text-red-800 bg-red-100/80 rounded-lg px-2.5 py-1.5">
                        {tableError}
                      </p>
                    )}

                    {scannerOpen && (
                      <div
                        id="cart-table-qr-reader"
                        className="overflow-hidden rounded-xl border border-[#8C5214]/25 bg-black/5"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="pt-1">
              <label
                htmlFor="order-notes"
                className="block text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#8C5214] mb-1.5"
              >
                Order Notes for Kitchen (Optional)
              </label>
              <textarea
                id="order-notes"
                rows={3}
                maxLength={300}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Allergies, cutlery preference, or timing notes..."
                className="block w-full min-h-[84px] resize-y rounded-xl border border-[#8C5214]/30 bg-white px-3.5 py-2.5 text-base sm:text-sm leading-relaxed text-[#2B0E12] placeholder:text-[#6A4B42]/70 scroll-mb-48 focus:border-[#45030D] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right: Authentication + OTP + Bill Summary */}
        <div className="lg:col-span-5 min-w-0 space-y-4 sm:space-y-6">
          {/* Mandatory Auth Gate */}
          <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-3.5 sm:p-5 space-y-3 sm:space-y-4">
            <h2 className="font-display text-lg sm:text-2xl font-semibold text-[#2B0E12]">
              Guest Verification
            </h2>

            {authLoading || catalogLoading || (firebaseUser && syncingProfile && !profile) ? (
              <div className="space-y-2.5 py-1">
                <SkeletonBox className="h-4 w-44" />
                <SkeletonBox className="h-10 w-full rounded-full" />
              </div>
            ) : !profile && firebaseUser ? (
              <div className="space-y-2.5 sm:space-y-3">
                <p className="text-xs sm:text-sm text-[#6A4B42]">
                  Signed in with Google ({firebaseUser.email || 'Account'}). Tap below to finish syncing your account.
                </p>
                {authError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 break-words">
                    {authError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={signingIn || syncingProfile}
                  onClick={() =>
                    retrySync()
                      .then((u) => {
                        if (u) showToast('Account synced!', 'success');
                      })
                      .catch((e) =>
                        showToast(e instanceof Error ? e.message : 'Sync failed', 'error')
                      )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60 transition-colors"
                >
                  {syncingProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <RefreshCw className="w-4 h-4 shrink-0" />
                  )}
                  {syncingProfile ? 'Syncing Account...' : 'Finish Sign-In'}
                </button>
              </div>
            ) : !profile ? (
              <div className="space-y-2.5 sm:space-y-3">
                <p className="text-xs sm:text-sm text-[#6A4B42]">
                  Step 1 of 2: Sign in with Google to confirm your order and earn loyalty stamps.
                </p>
                {authError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 break-words">
                    {authError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() =>
                    signInWithGoogle()
                      .then((u) => {
                        if (u) showToast('Signed in to Paris Cafe', 'success');
                      })
                      .catch((e) =>
                        showToast(e instanceof Error ? e.message : 'Sign-in failed', 'error')
                      )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#2B0E12] px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-[#FCF5EB] hover:bg-[#45030D] disabled:opacity-60 transition-colors"
                >
                  {signingIn && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                  {signingIn ? 'Signing in...' : 'Sign In with Google'}
                </button>
              </div>
            ) : (
              <div className="space-y-3 sm:space-y-4">
                <div className="flex items-center gap-2.5 sm:gap-3 rounded-xl sm:rounded-2xl bg-[#F5DFC2] p-2.5 sm:p-3.5 min-w-0">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-[#45030D] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-[#2B0E12] truncate">
                      {profile.displayName}
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#6A4B42] truncate">{profile.email}</p>
                  </div>
                </div>

                <PhoneOtpVerification />
              </div>
            )}
          </div>

          {/* Bill Summary */}
          <div className="rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-3.5 sm:p-5 space-y-3 sm:space-y-4">
            <h2 className="font-display text-lg sm:text-2xl font-semibold text-[#2B0E12]">
              Order Summary
            </h2>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between text-[#6A4B42]">
                <span>Item Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {settings.taxPercentage > 0 && (
                <div className="flex justify-between text-[#6A4B42]">
                  <span>GST / Taxes ({settings.taxPercentage}%)</span>
                  <span>{formatINR(charges.taxAmount)}</span>
                </div>
              )}
              {settings.serviceChargePercentage > 0 && (
                <div className="flex justify-between text-[#6A4B42]">
                  <span>Service Charge ({settings.serviceChargePercentage}%)</span>
                  <span>{formatINR(charges.serviceChargeAmount)}</span>
                </div>
              )}
              {orderType === 'takeaway' && settings.packagingChargeFlat > 0 && (
                <div className="flex justify-between text-[#6A4B42]">
                  <span>Eco Packaging Charge</span>
                  <span>{formatINR(charges.packagingChargeAmount)}</span>
                </div>
              )}
              <div className="pt-3 border-t border-[#8C5214]/15 flex justify-between text-base font-bold text-[#2B0E12]">
                <span>Total Payable</span>
                <span>{formatINR(charges.total)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={
                placing ||
                isAdmin ||
                !profile ||
                !profile.phoneNumber ||
                dineInNeedsTableScan ||
                !settings.orderingEnabled ||
                unavailableItems.length > 0
              }
              onClick={handlePlaceOrder}
              className="hidden md:inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-5 py-3.5 text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50 transition-colors"
            >
              {placing && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              {placing
                ? 'Sending...'
                : isAdmin
                ? 'Disabled for Admin'
                : dineInNeedsTableScan
                ? 'Scan Table QR to Order'
                : `Place Order · ${formatINR(charges.total)}`}
            </button>

            <p className="text-[11px] text-center text-[#6A4B42]">
              {dineInNeedsTableScan
                ? 'Table QR scan is required before placing a Dine-In order.'
                : 'Orders are transmitted live to the Paris Cafe kitchen pass. Settle payment at the counter or table.'}
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Checkout Bar */}
      <div className="fixed bottom-[64px] inset-x-0 z-30 md:hidden border-t border-[#8C5214]/20 bg-[#FCF5EB]/98 backdrop-blur-md px-4 py-3 shadow-[0_-10px_24px_rgba(43,14,18,0.12)]">
        <div className="mx-auto max-w-xl flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#8C5214]">
              Total Payable
            </span>
            <span className="font-display text-2xl font-bold text-[#2B0E12] leading-none">
              {formatINR(charges.total)}
            </span>
          </div>
          <button
            type="button"
            disabled={
              placing ||
              isAdmin ||
              !profile ||
              !profile.phoneNumber ||
              dineInNeedsTableScan ||
              !settings.orderingEnabled ||
              unavailableItems.length > 0
            }
            onClick={handlePlaceOrder}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-6 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50 transition-colors shrink-0 shadow-sm tap-press"
          >
            {placing && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            {placing
              ? 'Sending...'
              : isAdmin
              ? 'Admin Disabled'
              : dineInNeedsTableScan
              ? 'Scan Table QR'
              : !profile
              ? 'Sign In Above'
              : !profile.phoneNumber
              ? 'Add Phone Above'
              : 'Place Order'}
            {!placing && !isAdmin && profile && profile.phoneNumber && !dineInNeedsTableScan && (
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
