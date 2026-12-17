'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { UserAvatar } from './UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useCatalog } from '@/context/CatalogContext';
import { getOrderCancellationSummary } from '@/lib/utils';
import { useToast } from './Toast';

export function Navbar() {
  const pathname = usePathname();
  const {
    firebaseUser,
    profile,
    latestOrder,
    signInWithGoogle,
    retrySync,
    signOut,
    loading,
    signingIn,
    syncingProfile,
  } = useAuth();
  const { totalItems } = useCart();
  const { settings } = useCatalog();
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const authBusy = signingIn || syncingProfile;

  const isKitchenOrAdmin =
    profile && ['super_admin', 'admin', 'kitchen_staff'].includes(profile.role);
  const isStaffOrAdmin =
    profile && ['super_admin', 'admin', 'cafe_staff'].includes(profile.role);
  const isAdmin = profile && ['super_admin', 'admin'].includes(profile.role);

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
    { href: '/loyalty', label: 'Loyalty Card', desktopLabel: 'Loyalty', icon: Award, drawerOnly: false },
    { href: '/orders', label: 'My Orders', desktopLabel: 'Orders', icon: ClipboardList, drawerOnly: false },
    { href: '/profile', label: 'My Profile', desktopLabel: 'Profile', icon: UserCircle2, drawerOnly: true },
    ...(settings.reviewModuleEnabled
      ? [{ href: '/review', label: 'Reviews', desktopLabel: 'Reviews', icon: Star, drawerOnly: false }]
      : []),
  ];

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-[#8C5214]/15 bg-[#FCF5EB]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0">
            <BrandMark className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 transition-transform group-hover:scale-105" />
            <div className="leading-tight">
              <span className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#2B0E12] block whitespace-nowrap">
                {settings.businessName}
              </span>
              <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-[#8C5214] block whitespace-nowrap">
                Madikeri
              </span>
            </div>
          </Link>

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

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/cart"
              className="relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#45030D]/25 bg-[#F5DFC2] px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#B16A10]/15 transition-colors shrink-0"
              aria-label="View Cart"
            >
              <ShoppingBag className="w-4 h-4 text-[#45030D]" />
              <span className="hidden sm:inline">Cart</span>
              {totalItems > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#45030D] px-1.5 text-[11px] font-bold text-[#FCF5EB]">
                  {totalItems}
                </span>
              )}
            </Link>

            {loading || (firebaseUser && syncingProfile && !profile) ? (
              <div
                aria-label="Loading account"
                className="skeleton-shimmer inline-flex h-9 w-24 items-center justify-center rounded-full px-3"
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
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-400 bg-amber-100 px-3 sm:px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-60 transition-colors"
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
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] px-3 sm:px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60 transition-colors"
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
              className="lg:hidden rounded-lg p-2 text-[#2B0E12] hover:bg-[#F5DFC2]"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Right-half Mobile Navigation Drawer (rendered outside <header> so backdrop-blur doesn't trap fixed positioning) */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-[#2B0E12]/35 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile menu"
            className="fixed inset-y-0 right-0 z-10 w-[55%] min-w-[220px] max-w-[300px] border-l border-[#8C5214]/20 bg-[#FCF5EB] px-4 py-4 shadow-2xl flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <div className="flex items-center justify-between pb-3 mb-1 border-b border-[#8C5214]/15">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                  Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-[#2B0E12] hover:bg-[#F5DFC2]"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-[#8C5214]/12">
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  const active = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between py-3 text-sm transition-colors ${
                        active
                          ? 'font-semibold text-[#45030D]'
                          : 'font-medium text-[#2B0E12] hover:text-[#45030D]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#45030D]' : 'text-[#8C5214]'
                          }`}
                        />
                        <span className="truncate">{link.label}</span>
                      </span>
                      {active ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#45030D] shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#8C5214]/60 shrink-0" />
                      )}
                    </Link>
                  );
                })}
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
                        onClick={() => setMobileMenuOpen(false)}
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#45030D]/20 bg-[#F5DFC2]/65 px-3 py-2 text-xs font-semibold text-[#45030D]"
                      >
                        <ChefHat className="w-3.5 h-3.5 shrink-0" />
                        KOT
                      </Link>
                    )}
                    {isStaffOrAdmin && (
                      <Link
                        href="/staff/loyalty"
                        onClick={() => setMobileMenuOpen(false)}
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/65 px-3 py-2 text-xs font-semibold text-[#8C5214]"
                      >
                        <QrCode className="w-3.5 h-3.5 shrink-0" />
                        Stamp Desk
                      </Link>
                    )}
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileMenuOpen(false)}
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#45030D] px-3 py-2 text-xs font-semibold text-[#FCF5EB]"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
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
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl border border-[#8C5214]/18 bg-[#F5DFC2]/55 p-2.5 hover:border-[#45030D]/40 transition-colors"
                  >
                    <UserAvatar
                      src={profile.photoURL}
                      name={profile.displayName}
                      className="h-9 w-9 rounded-xl"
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
                  {latestOrder && (
                    <Link
                      href={`/orders/${latestOrder.id}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block rounded-xl border border-[#45030D]/20 bg-[#45030D]/8 px-2.5 py-2 text-[11px] font-semibold text-[#45030D] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono">{latestOrder.orderNumber}</span>
                        <span className="rounded-full bg-[#45030D] px-2 py-0.5 text-[10px] text-[#FCF5EB] shrink-0">
                          {latestOrder.status}
                        </span>
                      </div>
                      {getOrderCancellationSummary(latestOrder).hasPartialCancellation && (
                        <p className="text-[10px] font-semibold text-red-700">
                          Item / Topping cancelled — tap to view
                        </p>
                      )}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#8C5214]/25 px-3 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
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
                    className="w-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60"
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
                    className="w-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#8C5214]/25 px-3 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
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
                  className="w-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#45030D] py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-60"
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

      {/* Mobile Bottom App Tab Bar */}
      <nav
        aria-label="Mobile app navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#8C5214]/20 bg-[#FCF5EB]/96 backdrop-blur-lg px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-[0_-8px_24px_-12px_rgba(43,14,18,0.18)]"
      >
        {[
          { href: '/', label: 'Home', icon: Home, match: pathname === '/' },
          { href: '/menu', label: 'Menu', icon: UtensilsCrossed, match: pathname === '/menu' },
          { href: '/cart', label: 'Cart', icon: ShoppingBag, match: pathname === '/cart', badge: totalItems },
          { href: '/loyalty', label: 'Loyalty', icon: Award, match: pathname === '/loyalty' },
          { href: '/orders', label: 'Orders', icon: ClipboardList, match: pathname.startsWith('/orders') },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] py-0.5 active:scale-95 transition-transform"
            >
              <span
                className={`relative flex items-center justify-center rounded-full px-3 py-1 transition-colors ${
                  tab.match
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'text-[#6A4B42]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {Boolean(tab.badge && tab.badge > 0) && (
                  <span
                    className={`absolute -top-1 -right-1 h-4 min-w-4 rounded-full px-1 text-[9px] font-bold flex items-center justify-center ${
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
                className={`text-[10px] tracking-tight ${
                  tab.match ? 'font-bold text-[#45030D]' : 'font-medium text-[#6A4B42]'
                }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
