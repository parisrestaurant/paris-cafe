'use client';

import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  ClipboardList,
  Info,
  QrCode,
  Settings,
  ShieldCheck,
  Users,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useToast } from '@/components/Toast';
import { BrandMark } from '@/components/BrandMark';
import { PoweredByAurex } from '@/components/PoweredByAurex';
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
  const { profile, loading, authError, signInWithGoogle } = useAuth();
  const { settings } = useCatalog();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  const isAdmin = profile && ['super_admin', 'admin'].includes(profile.role);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 text-center text-sm text-[#6A4B42]">
        Loading Paris Cafe Admin Control Center...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-[#45030D] mx-auto" />
        <h1 className="font-display text-4xl font-semibold text-[#2B0E12]">
          Paris Cafe Admin Portal
        </h1>
        <p className="text-sm text-[#6A4B42]">
          Sign in with an authorized Administrator or Super Admin Google account.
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
          className="rounded-full bg-[#2B0E12] px-7 py-3 text-sm font-semibold text-[#FCF5EB]"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-3">
        <XCircle className="w-10 h-10 text-red-600 mx-auto" />
        <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
          Administrator Privileges Required
        </h1>
        <p className="text-sm text-[#6A4B42]">
          Signed in as {profile.email} ({profile.role}). Administrative controls are restricted to Super Admins and Admins.
        </p>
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
    <div className="w-full min-h-[calc(100vh-4rem)] px-3 py-4 sm:px-5 lg:px-6 lg:py-5 pb-20 lg:pb-6">
      <div className="grid gap-5 lg:grid-cols-[260px_1fr] items-start">
        {/* Desktop Admin Sidebar with Sidebar Footer Attribution */}
        <aside className="hidden lg:flex flex-col justify-between rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] overflow-hidden sticky top-[76px] min-h-[calc(100vh-6rem)] shadow-xs">
          <div className="p-5 space-y-6">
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
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
                Centralized Ecosystem Control · {profile.role.replace('_', ' ')}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#2B0E12]">
                Admin Dashboard
              </h1>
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
