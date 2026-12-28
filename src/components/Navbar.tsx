'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ShoppingBag,
  Award,
  UtensilsCrossed,
  ClipboardList,
  ChefHat,
  ShieldCheck,
  QrCode,
  Menu,
  X,
  LogOut,
  UserCircle2,
  Star,
  Home,
  ChevronRight,
  Loader2,
  RefreshCw,
  Bell,
  BellRing,
  VolumeX,
  CheckCircle2,
  Gift,
  Sparkles,
  Phone,
  Download,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { UserAvatar } from './UserAvatar';
import { FloatingCartBar } from './FloatingCartBar';
import { usePwaInstall } from './PwaInstallProvider';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useCatalog } from '@/context/CatalogContext';
import { useBackClose, markBackCloseNavigating } from '@/lib/useBackClose';
import { getOrderCancellationSummary } from '@/lib/utils';
import { AppNotification } from '@/types';
import { useToast } from './Toast';

function formatNotifTime(iso?: string): string {
  if (!iso) return 'Live';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function NotifTypeIcon({ type }: { type: AppNotification['type'] }) {
  if (type === 'order_ready') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'order_item_cancelled') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
        <X className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'reward_unlocked') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
        <Gift className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'loyalty_stamp') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B16A10]/15 text-[#8C5214]">
        <Award className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'reminder') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
        <Phone className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (type === 'offer') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B16A10]/15 text-[#B16A10]">
        <Sparkles className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#45030D]/10 text-[#45030D]">
      <ChefHat className="w-3.5 h-3.5" />
    </span>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const {
    firebaseUser,
    profile,
    latestOrder,
    notifications,
    potentialNotifications,
    unreadNotificationCount,
    alertsEnabled,
    signInWithGoogle,
    retrySync,
    signOut,
    refreshNotifications,
    markNotificationRead,
    clearNotifications,
    toggleAlerts,
    loading,
    signingIn,
    syncingProfile,
  } = useAuth();
  const { totalItems } = useCart();
  const { settings } = useCatalog();
  const { showToast } = useToast();
  const { isInstalled, promptInstall } = usePwaInstall();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const bellContainerRef = useRef<HTMLDivElement | null>(null);

  useBackClose(mobileMenuOpen, () => setMobileMenuOpen(false));
  useBackClose(notifOpen, () => setNotifOpen(false));

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (bellContainerRef.current && !bellContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  const authBusy = signingIn || syncingProfile;

  const isKitchenOrAdmin =
    profile && ['super_admin', 'admin', 'kitchen_staff'].includes(profile.role);
  const isStaffOrAdmin =
    profile && ['super_admin', 'admin', 'cafe_staff'].includes(profile.role);
  const isAdmin = profile && ['super_admin', 'admin'].includes(profile.role);

  const isOperationalRoute =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/kot') ||
    pathname.startsWith('/pos') ||
    pathname.startsWith('/staff');

  if (isOperationalRoute) {
    return null;
  }

  const hasActiveOrderAlert = Boolean(
    latestOrder && !['Completed', 'Cancelled'].includes(latestOrder.status)
  );
  const hasOrderReadyAlert = Boolean(
    latestOrder?.status === 'Ready' ||
      notifications.some(
        (n) => n.type === 'order_ready' && !(n.readBy || []).includes(profile?.uid || '')
      )
  );
  const hasAnyBellIndicator =
    unreadNotificationCount > 0 || hasActiveOrderAlert || potentialNotifications.length > 0;

  const handleLogin = async () => {
    try {
      if (firebaseUser && !profile) {
        const synced = await retrySync();
        if (synced) {
          showToast('Signed in to Paris Cafe', 'success');
        }
        return;
      }
      const synced = await signInWithGoogle();
      if (synced) {
        showToast('Signed in to Paris Cafe', 'success');
      } else {
        showToast('Continuing with Google Sign-In...', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in cancelled', 'error');
    }
  };

  const navLinks = [
    { href: '/', label: 'Home', desktopLabel: 'Home', icon: Home, drawerOnly: false },
    { href: '/menu', label: 'Menu', desktopLabel: 'Menu', icon: UtensilsCrossed, drawerOnly: false },
    ...(!isAdmin
      ? [
          { href: '/loyalty', label: 'Loyalty Card', desktopLabel: 'Loyalty', icon: Award, drawerOnly: false },
          { href: '/orders', label: 'My Orders', desktopLabel: 'Orders', icon: ClipboardList, drawerOnly: false },
        ]
      : []),
    { href: '/profile', label: 'My Profile', desktopLabel: 'Profile', icon: UserCircle2, drawerOnly: true },
    ...(settings.reviewModuleEnabled
      ? [{ href: '/review', label: 'Reviews', desktopLabel: 'Reviews', icon: Star, drawerOnly: false }]
      : []),
  ];

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-[#8C5214]/15 bg-[#FCF5EB]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-2 sm:px-6 sm:py-3 lg:px-8">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0 min-h-[44px]">
            <BrandMark className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 transition-transform group-hover:scale-105" />
            <div className="leading-tight">
              <span className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#2B0E12] block whitespace-nowrap">
                {settings.businessName}
              </span>
              <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#8C5214] block whitespace-nowrap">
                Madikeri
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-4 xl:gap-5">
            {navLinks
              .filter((link) => !link.drawerOnly)
              .map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'text-[#45030D] underline decoration-[#B16A10] underline-offset-8 decoration-2'
                        : 'text-[#6A4B42] hover:text-[#2B0E12]'
                    }`}
                  >
                    {link.desktopLabel}
                  </Link>
                );
              })}

            {isStaffOrAdmin && (
              <Link
                href="/pos"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  pathname.startsWith('/pos')
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'bg-[#45030D]/10 text-[#45030D] hover:bg-[#45030D]/20'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
                POS
              </Link>
            )}

            {isKitchenOrAdmin && (
              <Link
                href="/kot"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  pathname.startsWith('/kot')
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'bg-[#B16A10]/15 text-[#45030D] hover:bg-[#B16A10]/25'
                }`}
              >
                <ChefHat className="w-3.5 h-3.5 shrink-0" />
                KOT
              </Link>
            )}

            {isStaffOrAdmin && (
              <Link
                href="/staff/loyalty"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  pathname.startsWith('/staff')
                    ? 'bg-[#8C5214] text-[#FCF5EB]'
                    : 'bg-[#8C5214]/12 text-[#8C5214] hover:bg-[#8C5214]/20'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                Stamp Desk
              </Link>
            )}

            {isAdmin && (
              <Link
                href="/admin"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  pathname.startsWith('/admin')
                    ? 'bg-[#2B0E12] text-[#FCF5EB]'
                    : 'bg-[#2B0E12]/8 text-[#2B0E12] hover:bg-[#2B0E12]/15'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Admin
              </Link>
            )}
          </nav>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Notification Bell + Right-Half Anchored Popover Card */}
            {profile && (
              <div ref={bellContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => {
                      const next = !prev;
                      if (next) refreshNotifications();
                      return next;
                    });
                  }}
                  aria-expanded={notifOpen}
                  aria-haspopup="dialog"
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors tap-press ${
                    notifOpen
                      ? 'bg-[#F5DFC2] text-[#45030D]'
                      : 'text-[#2B0E12] hover:bg-[#F5DFC2]'
                  }`}
                  aria-label="Notifications"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  {unreadNotificationCount > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 flex min-w-[18px] h-[18px] items-center justify-center">
                      {hasOrderReadyAlert && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-65" />
                      )}
                      <span
                        className={`relative inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-[#FCF5EB] ring-2 ring-[#FCF5EB] ${
                          hasOrderReadyAlert ? 'bg-emerald-600' : 'bg-[#45030D]'
                        }`}
                      >
                        {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                      </span>
                    </span>
                  ) : (
                    hasAnyBellIndicator && (
                      <span className="absolute top-2 right-2 flex h-2.5 w-2.5">
                        {hasActiveOrderAlert && (
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#45030D] opacity-60" />
                        )}
                        <span
                          className={`relative inline-flex rounded-full h-2.5 w-2.5 ring-2 ring-[#FCF5EB] ${
                            hasActiveOrderAlert ? 'bg-[#45030D]' : 'bg-[#B16A10]'
                          }`}
                        />
                      </span>
                    )
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Notifications"
                    className="animate-popover-in absolute -right-12 sm:right-0 top-[calc(100%+10px)] z-50 w-[68vw] min-w-[248px] max-w-[310px] sm:w-[380px] sm:max-w-[380px] max-h-[72dvh] flex flex-col rounded-2xl border border-[#8C5214]/25 bg-[#FCF5EB] shadow-[0_18px_46px_-12px_rgba(43,14,18,0.34)]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1.5 right-[58px] sm:right-3.5 h-3 w-3 rotate-45 border-l border-t border-[#8C5214]/25 bg-[#FCF5EB]"
                    />

                    {/* Popover Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-[#8C5214]/15 px-3 py-2.5 rounded-t-2xl bg-[#FCF5EB]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-display text-base sm:text-lg font-semibold text-[#2B0E12] truncate">
                          Notifications
                        </span>
                        {unreadNotificationCount > 0 && (
                          <span className="rounded-full bg-[#45030D]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#45030D]">
                            {unreadNotificationCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(unreadNotificationCount > 0 ||
                          notifications.length > 0 ||
                          potentialNotifications.length > 0) && (
                          <button
                            type="button"
                            onClick={() =>
                              unreadNotificationCount > 0
                                ? markNotificationRead()
                                : clearNotifications()
                            }
                            className="whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-semibold text-[#45030D] hover:bg-[#F5DFC2] transition-colors"
                          >
                            {unreadNotificationCount > 0 ? 'Mark read' : 'Clear'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2]"
                          aria-label="Close notifications"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Order Ready Alert Sound & Push Toggle */}
                    <div className="border-b border-[#8C5214]/12 px-3 py-2 bg-[#F5DFC2]/35">
                      <button
                        type="button"
                        onClick={() => toggleAlerts()}
                        className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#FCF5EB] border border-[#8C5214]/15 px-2.5 py-1.5 text-left hover:border-[#45030D]/30 transition-colors tap-press"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {alertsEnabled ? (
                            <BellRing className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5 text-[#6A4B42] shrink-0" />
                          )}
                          <span className="text-[11px] font-semibold text-[#2B0E12] truncate">
                            Order Ready Alerts
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            alertsEnabled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-[#EAD0AE]/70 text-[#6A4B42]'
                          }`}
                        >
                          {alertsEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>

                    {/* Scrollable Notification Feed */}
                    <div className="flex-1 overflow-y-auto divide-y divide-[#8C5214]/10">
                      {potentialNotifications.length > 0 && (
                        <div>
                          <div className="px-3 py-1.5 bg-[#F5DFC2]/30 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8C5214]">
                            Live &amp; Potential
                          </div>
                          <div className="divide-y divide-[#8C5214]/10">
                            {potentialNotifications.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-start gap-1 px-3 py-2.5 hover:bg-[#F5DFC2]/45 transition-colors"
                              >
                                <Link
                                  href={item.href || '/orders'}
                                  onClick={() => {
                                    markBackCloseNavigating();
                                    markNotificationRead(item.id);
                                    setNotifOpen(false);
                                  }}
                                  className="flex items-start gap-2 min-w-0 flex-1"
                                >
                                  <NotifTypeIcon type={item.type} />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-1">
                                      <p className="text-[11px] font-semibold text-[#2B0E12] leading-snug truncate">
                                        {item.title}
                                      </p>
                                      <ChevronRight className="w-3 h-3 text-[#8C5214] shrink-0" />
                                    </div>
                                    <p className="text-[10px] text-[#6A4B42] leading-snug line-clamp-2 mt-0.5">
                                      {item.message}
                                    </p>
                                  </div>
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => clearNotifications(item.id)}
                                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#8C5214]/70 hover:bg-[#EAD0AE]/60 hover:text-[#45030D] transition-colors"
                                  aria-label={`Clear ${item.title}`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {notifications.length > 0 ? (
                        <div>
                          <div className="px-3 py-1.5 bg-[#F5DFC2]/20 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8C5214]">
                            Recent Activity
                          </div>
                          <div className="divide-y divide-[#8C5214]/10">
                            {notifications.map((item) => {
                              const isUnread = Boolean(
                                profile?.uid && !(item.readBy || []).includes(profile.uid)
                              );
                              return (
                                <div
                                  key={item.id}
                                  className={`flex items-start gap-1 px-3 py-2.5 transition-colors hover:bg-[#F5DFC2]/50 ${
                                    isUnread ? 'bg-[#F5DFC2]/35' : ''
                                  }`}
                                >
                                  <Link
                                    href={item.href || '/orders'}
                                    onClick={() => {
                                      markBackCloseNavigating();
                                      markNotificationRead(item.id);
                                      setNotifOpen(false);
                                    }}
                                    className="flex items-start gap-2 min-w-0 flex-1"
                                  >
                                    <NotifTypeIcon type={item.type} />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <p
                                          className={`text-[11px] leading-snug truncate ${
                                            isUnread
                                              ? 'font-bold text-[#2B0E12]'
                                              : 'font-medium text-[#2B0E12]'
                                          }`}
                                        >
                                          {item.title}
                                        </p>
                                        <span className="flex items-center gap-1 shrink-0">
                                          {isUnread && (
                                            <span className="h-1.5 w-1.5 rounded-full bg-[#45030D]" />
                                          )}
                                          <span className="text-[9px] text-[#8C5214]">
                                            {formatNotifTime(item.createdAt)}
                                          </span>
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-[#6A4B42] leading-snug line-clamp-2 mt-0.5">
                                        {item.message}
                                      </p>
                                    </div>
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => clearNotifications(item.id)}
                                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#8C5214]/70 hover:bg-[#EAD0AE]/60 hover:text-[#45030D] transition-colors"
                                    aria-label={`Clear ${item.title}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        potentialNotifications.length === 0 && (
                          <div className="px-3 py-6 text-center space-y-1.5">
                            <Bell className="w-5 h-5 text-[#8C5214] mx-auto" />
                            <p className="text-xs font-semibold text-[#2B0E12]">All caught up</p>
                            <p className="text-[10px] text-[#6A4B42] leading-relaxed">
                              Order updates, stamps &amp; cafe offers appear here.
                            </p>
                          </div>
                        )
                      )}
                    </div>

                    {/* Popover Footer */}
                    <div className="flex items-center justify-between gap-2 border-t border-[#8C5214]/15 px-3 py-2 bg-[#F5DFC2]/25 rounded-b-2xl text-[10px] font-semibold">
                      <div className="flex items-center gap-3">
                        {isAdmin ? (
                          <>
                            <Link
                              href="/admin"
                              onClick={() => {
                                markBackCloseNavigating();
                                setNotifOpen(false);
                              }}
                              className="text-[#45030D] hover:underline"
                            >
                              Admin
                            </Link>
                            <Link
                              href="/kot"
                              onClick={() => {
                                markBackCloseNavigating();
                                setNotifOpen(false);
                              }}
                              className="text-[#8C5214] hover:underline"
                            >
                              Kitchen KOT
                            </Link>
                          </>
                        ) : (
                          <>
                            <Link
                              href="/orders"
                              onClick={() => {
                                markBackCloseNavigating();
                                setNotifOpen(false);
                              }}
                              className="text-[#45030D] hover:underline"
                            >
                              My Orders
                            </Link>
                            <Link
                              href="/loyalty"
                              onClick={() => {
                                markBackCloseNavigating();
                                setNotifOpen(false);
                              }}
                              className="text-[#8C5214] hover:underline"
                            >
                              Loyalty Card
                            </Link>
                          </>
                        )}
                      </div>
                      {(notifications.length > 0 || potentialNotifications.length > 0) && (
                        <button
                          type="button"
                          onClick={() => clearNotifications()}
                          className="text-[#6A4B42] hover:text-[#45030D] hover:underline transition-colors"
                        >
                          Clear all
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Desktop Cart Pill (hidden for admins; mobile shows Cart tab for customers only) */}
            {!isAdmin && (
              <Link
                href="/cart"
                className="hidden md:inline-flex relative items-center gap-1.5 whitespace-nowrap rounded-full border border-[#45030D]/25 bg-[#F5DFC2] px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#B16A10]/15 transition-colors shrink-0"
                aria-label="View Cart"
              >
                <ShoppingBag className="w-4 h-4 text-[#45030D]" />
                <span>Cart</span>
                {totalItems > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#45030D] px-1.5 text-[11px] font-bold text-[#FCF5EB]">
                    {totalItems}
                  </span>
                )}
              </Link>
            )}

            {loading || (firebaseUser && syncingProfile && !profile) ? (
              <div
                aria-label="Loading account"
                className="skeleton-shimmer hidden sm:inline-flex h-9 w-24 items-center justify-center rounded-full px-3"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#45030D]" />
              </div>
            ) : profile ? (
              <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-[#8C5214]/20 bg-[#FCF5EB] pl-2.5 pr-1.5 py-1">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2B0E12] hover:text-[#45030D] min-w-0"
                  title="Open User Profile & Order Status"
                >
                  <UserAvatar
                    src={profile.photoURL}
                    name={profile.displayName}
                    className="h-6 w-6 rounded-full"
                    textClassName="text-[10px]"
                  />
                  <span className="max-w-[100px] truncate">{profile.displayName}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                      latestOrder
                        ? latestOrder.status === 'Cancelled'
                          ? 'bg-red-100 text-red-800'
                          : latestOrder.status === 'Ready'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#45030D]/12 text-[#45030D]'
                        : profile.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {latestOrder
                      ? `${latestOrder.status}${
                          getOrderCancellationSummary(latestOrder).hasPartialCancellation
                            ? ' · Edited'
                            : ''
                        }`
                      : profile.status === 'active'
                      ? 'Active'
                      : 'Suspended'}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="rounded-full p-1.5 text-[#6A4B42] hover:bg-[#F5DFC2] hover:text-[#2B0E12]"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : firebaseUser ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleLogin}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-400 bg-amber-100 px-3 sm:px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-60 transition-colors tap-press"
              >
                {authBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Finish Sign-In</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleLogin}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] px-3.5 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60 transition-colors tap-press"
              >
                {authBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <UserCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{authBusy ? 'Signing in...' : 'Sign In'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden flex h-11 w-11 items-center justify-center rounded-full text-[#2B0E12] hover:bg-[#F5DFC2] tap-press"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {notifOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#2B0E12]/10"
          onClick={() => setNotifOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-out Mobile Navigation Drawer (matches Reference Screen 6) */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-[#2B0E12]/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile menu"
            className="animate-drawer-in fixed inset-y-0 right-0 z-10 w-[82vw] max-w-[310px] border-l border-[#8C5214]/20 bg-[#FCF5EB] px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <div className="flex items-center justify-between pb-3 mb-1 border-b border-[#8C5214]/15">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                  Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#2B0E12] hover:bg-[#F5DFC2]"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-[#8C5214]/10">
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  const active = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => {
                        markBackCloseNavigating();
                        setMobileMenuOpen(false);
                      }}
                      className={`flex min-h-[48px] items-center justify-between py-2.5 text-sm transition-colors tap-press ${
                        active
                          ? 'font-semibold text-[#45030D]'
                          : 'font-medium text-[#2B0E12] hover:text-[#45030D]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#45030D]' : 'text-[#8C5214]'
                          }`}
                        />
                        <span className="truncate">{link.label}</span>
                      </span>
                      {active ? (
                        <span className="h-2 w-2 rounded-full bg-[#45030D] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#8C5214]/60 shrink-0" />
                      )}
                    </Link>
                  );
                })}

                {!isInstalled && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      promptInstall();
                    }}
                    className="w-full flex min-h-[48px] items-center justify-between py-2.5 text-sm font-semibold text-[#45030D] hover:text-[#2B0E12] transition-colors tap-press"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Download className="w-4 h-4 shrink-0 text-[#45030D]" />
                      <span className="truncate">Install App</span>
                    </span>
                    <span className="rounded-full bg-[#F5DFC2] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8C5214] shrink-0">
                      PWA
                    </span>
                  </button>
                )}
              </div>

              {(isKitchenOrAdmin || isStaffOrAdmin || isAdmin) && (
                <div className="mt-3 pt-3 border-t border-[#8C5214]/15 space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C5214]">
                    Staff
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {isKitchenOrAdmin && (
                      <Link
                        href="/kot"
                        onClick={() => {
                          markBackCloseNavigating();
                          setMobileMenuOpen(false);
                        }}
                        className="min-h-[44px] flex items-center justify-between gap-2 whitespace-nowrap rounded-xl border border-[#8C5214]/20 bg-[#F5DFC2]/55 px-3 py-2 text-xs font-semibold text-[#2B0E12] tap-press"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ChefHat className="w-4 h-4 text-[#45030D] shrink-0" />
                          KOT (Kitchen Orders)
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#8C5214]" />
                      </Link>
                    )}
                    {isStaffOrAdmin && (
                      <Link
                        href="/pos"
                        onClick={() => {
                          markBackCloseNavigating();
                          setMobileMenuOpen(false);
                        }}
                        className="min-h-[44px] flex items-center justify-between gap-2 whitespace-nowrap rounded-xl border border-[#8C5214]/20 bg-[#F5DFC2]/55 px-3 py-2 text-xs font-semibold text-[#2B0E12] tap-press"
                      >
                        <span className="inline-flex items-center gap-2">
                          <UtensilsCrossed className="w-4 h-4 text-[#45030D] shrink-0" />
                          Manual POS
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#8C5214]" />
                      </Link>
                    )}
                    {isStaffOrAdmin && (
                      <Link
                        href="/staff/loyalty"
                        onClick={() => {
                          markBackCloseNavigating();
                          setMobileMenuOpen(false);
                        }}
                        className="min-h-[44px] flex items-center justify-between gap-2 whitespace-nowrap rounded-xl border border-[#8C5214]/20 bg-[#F5DFC2]/55 px-3 py-2 text-xs font-semibold text-[#2B0E12] tap-press"
                      >
                        <span className="inline-flex items-center gap-2">
                          <QrCode className="w-4 h-4 text-[#8C5214] shrink-0" />
                          Stamp Desk
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#8C5214]" />
                      </Link>
                    )}
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => {
                          markBackCloseNavigating();
                          setMobileMenuOpen(false);
                        }}
                        className="min-h-[44px] inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#45030D] px-3.5 py-2.5 text-xs font-semibold text-[#FCF5EB] shadow-xs tap-press"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        Admin
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3.5 border-t border-[#8C5214]/15 space-y-2.5">
              {loading || (firebaseUser && syncingProfile && !profile) ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-[#8C5214]/15 bg-[#F5DFC2]/55 p-3 text-xs font-medium text-[#6A4B42]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#45030D]" />
                  Syncing account...
                </div>
              ) : profile ? (
                <>
                  <Link
                    href="/profile"
                    onClick={() => {
                      markBackCloseNavigating();
                      setMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-2.5 rounded-2xl border border-[#8C5214]/18 bg-[#F5DFC2]/55 p-2.5 hover:border-[#45030D]/40 transition-colors tap-press"
                  >
                    <UserAvatar
                      src={profile.photoURL}
                      name={profile.displayName}
                      className="h-10 w-10 rounded-full"
                      textClassName="text-xs"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <p className="text-xs font-semibold text-[#2B0E12] truncate">
                          {profile.displayName}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                            profile.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {profile.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6A4B42] truncate">
                        {profile.phoneNumber ? profile.phoneNumber : profile.email}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#8C5214]/25 bg-white/70 px-3 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] tap-press"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    Sign Out
                  </button>
                </>
              ) : firebaseUser ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => {
                      handleLogin();
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60 tap-press"
                  >
                    {authBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <RefreshCw className="w-4 h-4 shrink-0" />
                    )}
                    {authBusy ? 'Syncing...' : 'Finish Sign-In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#8C5214]/25 px-3 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    handleLogin();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60 tap-press"
                >
                  {authBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <UserCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  {authBusy ? 'Signing in...' : 'Sign In'}
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Persistent Floating Cart Bar above Bottom Nav */}
      <FloatingCartBar />

      {/* Persistent Android Bottom Navigation (Customer Screens) */}
      {!isOperationalRoute && (
        <nav
          aria-label="Mobile app navigation"
          className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#8C5214]/20 bg-[#FCF5EB]/96 backdrop-blur-lg px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-[0_-10px_28px_-12px_rgba(43,14,18,0.22)]"
        >
          {(isAdmin
            ? [
                { href: '/', label: 'Home', icon: Home, match: pathname === '/' },
                { href: '/menu', label: 'Menu', icon: UtensilsCrossed, match: pathname === '/menu' },
                { href: '/kot', label: 'KOT', icon: ChefHat, match: pathname.startsWith('/kot') },
                { href: '/staff/loyalty', label: 'Desk', icon: QrCode, match: pathname.startsWith('/staff') },
                { href: '/admin', label: 'Admin', icon: ShieldCheck, match: pathname.startsWith('/admin') },
              ]
            : [
                { href: '/', label: 'Home', icon: Home, match: pathname === '/' },
                { href: '/menu', label: 'Menu', icon: UtensilsCrossed, match: pathname === '/menu' },
                {
                  href: '/cart',
                  label: 'Cart',
                  icon: ShoppingBag,
                  match: pathname === '/cart',
                  badge: totalItems,
                },
                { href: '/loyalty', label: 'Loyalty', icon: Award, match: pathname === '/loyalty' },
                {
                  href: '/orders',
                  label: 'Orders',
                  icon: ClipboardList,
                  match: pathname.startsWith('/orders'),
                },
              ]
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="relative flex flex-col items-center justify-center gap-0.5 min-w-[58px] min-h-[48px] py-0.5 tap-press"
              >
                <span
                  className={`relative flex items-center justify-center rounded-full px-4 py-1.5 transition-all duration-200 ${
                    tab.match
                      ? 'bg-[#45030D] text-[#FCF5EB] shadow-xs'
                      : 'text-[#6A4B42]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  {Boolean(tab.badge && tab.badge > 0) && (
                    <span
                      className={`absolute -top-1 -right-0.5 h-4 min-w-4 rounded-full px-1 text-[9px] font-bold flex items-center justify-center ring-2 ring-[#FCF5EB] ${
                        tab.match
                          ? 'bg-[#E2AA58] text-[#2B0E12]'
                          : 'bg-[#45030D] text-[#FCF5EB]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] tracking-tight transition-colors ${
                    tab.match ? 'font-bold text-[#45030D]' : 'font-medium text-[#6A4B42]'
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}
