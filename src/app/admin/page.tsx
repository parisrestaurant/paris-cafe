'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  BarChart3,
  ChefHat,
  ClipboardList,
  Info,
  LogOut,
  QrCode,
  Settings,
  ShieldCheck,
  Users,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { BrandMark } from '@/components/BrandMark';
import { PoweredByAurex } from '@/components/PoweredByAurex';
import { AdminDashboardSkeleton, AuthGateCard } from '@/components/PageSkeletons';
import { OverviewTab } from '@/components/admin/OverviewTab';
import { MenuAdminTab } from '@/components/admin/MenuAdminTab';
import { OrdersAdminTab } from '@/components/admin/OrdersAdminTab';
import { CustomersAdminTab } from '@/components/admin/CustomersAdminTab';
import { LoyaltyAdminTab } from '@/components/admin/LoyaltyAdminTab';
import { SettingsAdminTab } from '@/components/admin/SettingsAdminTab';
import { TablesAdminTab } from '@/components/admin/TablesAdminTab';

type AdminTab =
  | 'overview'
  | 'menu'
  | 'tables'
  | 'orders'
  | 'customers'
  | 'loyalty'
  | 'settings'
  | 'about';

export default function AdminDashboardPage() {
  const { firebaseUser, profile, loading, syncingProfile, signOut } = useAuth();
  const { settings, loading: catalogLoading } = useCatalog();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  const isAdmin = profile && ['super_admin', 'admin'].includes(profile.role);

  if (loading || catalogLoading || (firebaseUser && syncingProfile && !profile)) {
    return <AdminDashboardSkeleton />;
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={<ShieldCheck className="w-10 h-10 text-[#45030D]" />}
        title="Paris Cafe Admin Portal"
        subtitle="Sign in with an authorized Administrator or Super Admin Google account."
        darkButton
      />
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen min-h-dvh flex items-center justify-center px-4 py-16">
        <div className="mx-auto max-w-xl text-center space-y-4">
          <XCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Administrator Privileges Required
          </h1>
          <p className="text-sm text-[#6A4B42]">
            Signed in as {profile.email} ({profile.role}). Administrative controls are restricted to Super Admins and Admins.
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

  const tabs: Array<{
    id: AdminTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: BarChart3 },
    { id: 'menu', label: 'Menu & Offers', shortLabel: 'Menu', icon: UtensilsCrossed },
    { id: 'tables', label: 'Tables & QR', shortLabel: 'Tables', icon: QrCode },
    { id: 'orders', label: 'Orders & KOT', shortLabel: 'Orders', icon: ClipboardList },
    { id: 'customers', label: 'Customers & Roles', shortLabel: 'Users', icon: Users },
    { id: 'loyalty', label: 'Loyalty & Audit', shortLabel: 'Loyalty', icon: Award },
    { id: 'settings', label: 'Website & Settings', shortLabel: 'Settings', icon: Settings },
    { id: 'about', label: 'Product Info', shortLabel: 'About', icon: Info },
  ];

  return (
    <div className="w-full min-h-screen min-h-dvh px-3 py-3 sm:px-5 lg:px-6 lg:py-4 pb-6">
      <div className="grid gap-5 lg:grid-cols-[260px_1fr] items-start">
        {/* Desktop Admin Sidebar with Sidebar Footer Attribution */}
        <aside className="hidden lg:flex flex-col justify-between rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] overflow-hidden sticky top-4 min-h-[calc(100dvh-2rem)] shadow-xs">
          <div className="p-5 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[#8C5214]/15">
              <BrandMark variant="mark-light" className="w-10 h-10 shrink-0" />
              <div className="min-w-0">
                <p className="font-display text-xl font-semibold text-[#2B0E12] truncate">
                  {settings.businessName}
                </p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C5214] truncate">
                  {profile.role.replace('_', ' ')}
                </p>
              </div>
            </div>

            <nav className="space-y-1.5" aria-label="Admin sections">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#45030D] text-[#FCF5EB]'
                        : 'text-[#2B0E12] hover:bg-[#F5DFC2]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-[#8C5214]/15 space-y-1.5">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C5214]">
                Operations &amp; Storefront
              </p>
              <Link
                href="/pos"
                className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] transition-colors"
              >
                <UtensilsCrossed className="w-4 h-4 shrink-0 text-[#45030D]" />
                Manual POS
              </Link>
              <Link
                href="/kot"
                className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] transition-colors"
              >
                <ChefHat className="w-4 h-4 shrink-0 text-[#45030D]" />
                Kitchen KOT
              </Link>
              <Link
                href="/staff/loyalty"
                className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] transition-colors"
              >
                <QrCode className="w-4 h-4 shrink-0 text-[#8C5214]" />
                Stamp Desk
              </Link>
              <Link
                href="/"
                className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] transition-colors"
              >
                <ArrowLeft className="w-4 h-4 shrink-0 text-[#6A4B42]" />
                Customer App
              </Link>
              <button
                type="button"
                onClick={() => signOut()}
                className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Sign Out
              </button>
            </div>
          </div>

          <div className="bg-[#2B0E12] p-4 border-t border-[#8C5214]/20 space-y-2">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#FCF5EB]/55">
              Paris Café Digital Experience
            </p>
            <PoweredByAurex variant="admin" surface="dark" />
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="space-y-6 min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#8C5214]/15 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                Centralized Ecosystem Control · {profile.role.replace('_', ' ')}
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#2B0E12]">
                Admin Dashboard
              </h1>
            </div>

            <div className="flex lg:hidden items-center gap-1.5 flex-wrap">
              <Link
                href="/pos"
                className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] transition-colors"
              >
                <UtensilsCrossed className="w-4 h-4 shrink-0 text-[#45030D]" />
                Manual POS
              </Link>
              <Link
                href="/kot"
                className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#2B0E12]"
              >
                <ChefHat className="w-3.5 h-3.5 text-[#45030D]" />
                KOT
              </Link>
              <Link
                href="/staff/loyalty"
                className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#2B0E12]"
              >
                <QrCode className="w-3.5 h-3.5 text-[#8C5214]" />
                Desk
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#2B0E12]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Cafe
              </Link>
              <button
                type="button"
                onClick={() => signOut()}
                className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                Out
              </button>
            </div>

            {/* Mobile/Tablet Tab Pills */}
            <div className="flex lg:hidden flex-wrap gap-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#2B0E12] text-[#FCF5EB]'
                        : 'border border-[#8C5214]/20 bg-[#FCF5EB] text-[#2B0E12] hover:border-[#45030D]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {tab.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'overview' && <OverviewTab />}
          {activeTab === 'menu' && <MenuAdminTab />}
          {activeTab === 'tables' && <TablesAdminTab />}
          {activeTab === 'orders' && <OrdersAdminTab />}
          {activeTab === 'customers' && <CustomersAdminTab />}
          {activeTab === 'loyalty' && <LoyaltyAdminTab key={settings.updatedAt} />}
          {activeTab === 'settings' && <SettingsAdminTab key={settings.updatedAt} />}

          {activeTab === 'about' && (
            <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 sm:p-8 space-y-6 max-w-3xl">
              <div className="flex items-center gap-4 pb-5 border-b border-[#8C5214]/15">
                <BrandMark variant="mark-light" className="w-12 h-12 shrink-0" />
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#2B0E12]">
                    Paris Café Digital Experience
                  </h2>
                  <p className="text-xs text-[#6A4B42]">
                    Smart Cafe Management &amp; Customer Experience Platform
                  </p>
                </div>
              </div>

              <dl className="grid gap-4 sm:grid-cols-2 text-sm">
                <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/60 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[#8C5214]">
                    Product
                  </dt>
                  <dd className="mt-1 font-semibold text-[#2B0E12]">
                    Paris Café Digital Experience
                  </dd>
                </div>
                <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/60 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[#8C5214]">
                    Brand
                  </dt>
                  <dd className="mt-1 font-semibold text-[#2B0E12]">Paris Café</dd>
                </div>
                <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/60 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[#8C5214]">
                    Developed &amp; Managed By
                  </dt>
                  <dd className="mt-1 font-semibold text-[#2B0E12]">Aurex Digitals</dd>
                </div>
                <div className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/60 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[#8C5214]">
                    Technology Partner
                  </dt>
                  <dd className="mt-1 font-semibold text-[#2B0E12]">Aurex Digitals</dd>
                </div>
              </dl>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#8C5214]/15">
                <PoweredByAurex variant="admin" surface="light" showProductLabel />
                <span className="text-xs text-[#6A4B42]">
                  {settings.address} · {settings.phone}
                </span>
              </div>
            </section>
          )}

          {/* Mobile/Tablet Admin Attribution Footer */}
          <div className="lg:hidden rounded-2xl bg-[#2B0E12] p-4 flex items-center justify-between">
            <PoweredByAurex variant="admin" surface="dark" showProductLabel />
          </div>
        </div>
      </div>
    </div>
  );
}
