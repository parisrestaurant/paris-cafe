'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  Calendar,
  Camera,
  CheckCircle2,
  ChefHat,
  Gift,
  Loader2,
  LogOut,
  Mail,
  Phone,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { LoyaltyAccount, RewardRedemption, UserProfile } from '@/types';
import { useToast } from '@/components/Toast';
import { AuthGateCard, StaffDeskSkeleton } from '@/components/PageSkeletons';
import { formatDateTimeIST } from '@/lib/timezone';

interface CustomerDailyStats {
  dayKey: string;
  stampsToday: number;
  maxStampsPerDay: number;
  redemptionsToday: number;
  totalRedeemed: number;
  rewardThreshold: number;
  rewardItemName: string;
}

interface StaffShiftSummary {
  dayKey: string;
  stampsIssuedByMeToday: number;
  cafeStampsToday: number;
  redemptionsTodayByMe: number;
}

export default function StaffLoyaltyDeskPage() {
  const { firebaseUser, profile, loading, syncingProfile, getToken, signOut } = useAuth();
  const { settings } = useCatalog();
  const { showToast } = useToast();

  const [lookupInput, setLookupInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [foundCustomer, setFoundCustomer] = useState<UserProfile | null>(null);
  const [foundLoyalty, setFoundLoyalty] = useState<LoyaltyAccount | null>(null);
  const [unlockedRewards, setUnlockedRewards] = useState<RewardRedemption[]>([]);
  const [dailyStats, setDailyStats] = useState<CustomerDailyStats | null>(null);
  const [staffSummary, setStaffSummary] = useState<StaffShiftSummary | null>(null);

  const [issuing, setIssuing] = useState(false);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);

  const hasAccess = Boolean(
    profile && ['super_admin', 'admin', 'cafe_staff'].includes(profile.role)
  );

  useEffect(() => {
    if (!hasAccess) return;
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/loyalty/lookup?mode=staff_summary', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (active && res.ok && data.staffSummary) {
          setStaffSummary(data.staffSummary);
        }
      } catch {
        // non-blocking shift summary
      }
    })();
    return () => {
      active = false;
    };
  }, [hasAccess, getToken]);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const performLookup = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;

    if (q.startsWith('PARIS-REDEEM:')) {
      setRedeemCodeInput(q.replace('PARIS-REDEEM:', ''));
      showToast('Reward voucher scanned! Tap Redeem Voucher.', 'info');
      return;
    }

    setSearching(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch(`/api/loyalty/lookup?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Customer not found');

      setFoundCustomer(data.customer);
      setFoundLoyalty(data.loyalty);
      setUnlockedRewards(data.unlockedRewards || []);
      setDailyStats(data.dailyStats || null);
      showToast(`Loaded ${data.customer.displayName}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lookup failed', 'error');
      setFoundCustomer(null);
      setFoundLoyalty(null);
      setUnlockedRewards([]);
      setDailyStats(null);
    } finally {
      setSearching(false);
    }
  };

  const toggleScanner = async () => {
    if (scannerOpen) {
      if (scannerRef.current) {
        await scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
      setScannerOpen(false);
      return;
    }

    setScannerOpen(true);
    setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const qr = new Html5Qrcode('staff-qr-reader');
        scannerRef.current = qr;
        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            setLookupInput(decodedText);
            qr.stop().catch(() => {});
            scannerRef.current = null;
            setScannerOpen(false);
            performLookup(decodedText);
          },
          () => {}
        );
      } catch {
        showToast('Camera permission denied or unavailable on this device.', 'error');
        setScannerOpen(false);
      }
    }, 150);
  };

  const handleIssueStamp = async () => {
    if (!foundCustomer) return;
    setIssuing(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');

      const oneTimeTokenId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `STMP-${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const res = await fetch('/api/loyalty/stamp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: foundCustomer.uid,
          qrToken: foundLoyalty?.qrToken,
          oneTimeTokenId,
          mode: 'earn',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to issue stamp');

      setFoundLoyalty(data.account);
      setDailyStats((prev) =>
        prev
          ? {
              ...prev,
              stampsToday: prev.stampsToday + 1,
            }
          : prev
      );
      setStaffSummary((prev) =>
        prev
          ? {
              ...prev,
              stampsIssuedByMeToday: prev.stampsIssuedByMeToday + 1,
              cafeStampsToday: prev.cafeStampsToday + 1,
            }
          : prev
      );

      if (data.unlockedReward) {
        setUnlockedRewards((prev) => [data.unlockedReward, ...prev]);
        showToast(
          `Stamp issued! ${foundCustomer.displayName} unlocked ${data.unlockedReward.rewardItemName}!`,
          'success'
        );
      } else {
        showToast(
          `+1 Stamp issued to ${foundCustomer.displayName} (${data.account.currentCycleStamps} stamps)`,
          'success'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Stamp issuance failed', 'error');
    } finally {
      setIssuing(false);
    }
  };

  const handleRedeemCode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setRedeeming(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');

      const res = await fetch('/api/loyalty/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ redemptionCode: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Redemption failed');

      showToast(
        data.stampReset
          ? `Redeemed ${data.redemption.rewardItemName} for ${data.redemption.customerName} — stamp card reset to 0!`
          : `Redeemed ${data.redemption.rewardItemName} for ${data.redemption.customerName}!`,
        'success'
      );
      setRedeemCodeInput('');
      setUnlockedRewards((prev) =>
        prev.filter((r) => r.redemptionCode !== data.redemption.redemptionCode)
      );
      setDailyStats((prev) =>
        prev
          ? {
              ...prev,
              redemptionsToday: prev.redemptionsToday + 1,
              totalRedeemed: prev.totalRedeemed + 1,
            }
          : prev
      );
      if (data.account) {
        setFoundLoyalty(data.account);
      } else {
        setFoundLoyalty((prev) =>
          prev
            ? {
                ...prev,
                lifetimeRedemptions: prev.lifetimeRedemptions + 1,
                ...(data.stampReset
                  ? { currentCycleStamps: 0, cycleRewardUnlocked: false }
                  : {}),
              }
            : prev
        );
      }
      setStaffSummary((prev) =>
        prev
          ? {
              ...prev,
              redemptionsTodayByMe: prev.redemptionsTodayByMe + 1,
            }
          : prev
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Redemption error', 'error');
    } finally {
      setRedeeming(false);
    }
  };

  if (loading || (firebaseUser && syncingProfile && !profile)) {
    return <StaffDeskSkeleton />;
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={<QrCode className="w-10 h-10 text-[#8C5214]" />}
        title="Staff Loyalty Verification Desk"
        subtitle="Sign in with an authorized Cafe Staff or Admin account to issue stamps and validate rewards."
      />
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen min-h-dvh flex items-center justify-center px-4 py-16">
        <div className="mx-auto max-w-xl text-center space-y-4">
          <XCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-display text-3xl font-semibold text-[#2B0E12]">
            Staff Access Required
          </h1>
          <p className="text-sm text-[#6A4B42]">
            Customers cannot issue stamps themselves. Ask a Paris Cafe Admin to assign Cafe Staff access if needed.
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

  const maxPerDay = dailyStats?.maxStampsPerDay || settings.maxStampsPerDay || 2;
  const stampsToday = dailyStats?.stampsToday ?? 0;
  const remainingToday = Math.max(0, maxPerDay - stampsToday);
  const dailyPct = Math.min(100, Math.round((stampsToday / Math.max(1, maxPerDay)) * 100));
  const dailyLimitReached = dailyStats !== null && stampsToday >= maxPerDay;

  const rewardThreshold = dailyStats?.rewardThreshold || settings.defaultRewardThreshold || 10;
  const rewardItemName = dailyStats?.rewardItemName || settings.defaultRewardItem || 'Free Reward';
  const currentCycle = foundLoyalty?.currentCycleStamps ?? 0;
  const rewardPct = Math.min(100, Math.round((currentCycle / Math.max(1, rewardThreshold)) * 100));
  const stampsLeftForReward = Math.max(0, rewardThreshold - currentCycle);

  return (
    <div className="w-full min-h-screen min-h-dvh px-3 py-3 sm:px-5 lg:px-6 lg:py-4 space-y-5 sm:space-y-6 pb-8">
      <div className="border-b border-[#8C5214]/15 pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1 text-[11px] font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
            >
              <ArrowLeft className="w-3 h-3" />
              Cafe
            </Link>
            {['super_admin', 'admin', 'kitchen_staff'].includes(profile.role) && (
              <Link
                href="/kot"
                className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1 text-[11px] font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
              >
                <ChefHat className="w-3 h-3 text-[#45030D]" />
                KOT
              </Link>
            )}
            {['super_admin', 'admin'].includes(profile.role) && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#FCF5EB] px-2.5 py-1 text-[11px] font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
              >
                <ShieldCheck className="w-3 h-3 text-[#45030D]" />
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
            >
              <LogOut className="w-3 h-3" />
              Sign Out
            </button>
          </div>
          <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
            Waiter &amp; Counter Desk · {profile.displayName}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#2B0E12]">
            Loyalty Stamp &amp; Redemption
          </h1>
          <p className="text-xs text-[#6A4B42] mt-0.5">
            Max {settings.maxStampsPerDay} stamps/customer/day · Min gap{' '}
            {settings.minClaimIntervalMinutes} mins
          </p>
        </div>

        {/* Waiter Shift Counts for the Day */}
        <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:gap-2.5">
          <div className="rounded-xl border border-[#8C5214]/20 bg-[#FCF5EB] px-3 py-2 text-center">
            <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
              My Stamps Today
            </span>
            <span className="font-display text-xl font-bold text-[#45030D]">
              {staffSummary?.stampsIssuedByMeToday ?? 0}
            </span>
          </div>
          <div className="rounded-xl border border-[#8C5214]/20 bg-[#FCF5EB] px-3 py-2 text-center">
            <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
              Cafe Today
            </span>
            <span className="font-display text-xl font-bold text-[#2B0E12]">
              {staffSummary?.cafeStampsToday ?? 0}
            </span>
          </div>
          <div className="rounded-xl border border-[#8C5214]/20 bg-[#FCF5EB] px-3 py-2 text-center">
            <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
              Redeemed Today
            </span>
            <span className="font-display text-xl font-bold text-[#2B0E12]">
              {staffSummary?.redemptionsTodayByMe ?? 0}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Left: Scan or Search Customer */}
        <div className="lg:col-span-7 min-w-0 rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
              1. Scan Customer QR
            </h2>
            <button
              type="button"
              onClick={toggleScanner}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                scannerOpen
                  ? 'bg-red-600 text-white'
                  : 'bg-[#45030D] text-[#FCF5EB] hover:bg-[#320209]'
              }`}
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              {scannerOpen ? 'Stop Camera' : 'Scan QR'}
            </button>
          </div>

          {scannerOpen && (
            <div
              id="staff-qr-reader"
              className="overflow-hidden rounded-2xl border border-[#8C5214]/25 bg-black/5"
            />
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              performLookup(lookupInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6A4B42] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="QR token (PC-QR-...), phone, or email"
                className="w-full rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/50 pl-10 pr-4 py-2.5 sm:py-3 text-base sm:text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-full bg-[#45030D] px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50 shrink-0"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lookup'}
            </button>
          </form>

          {foundCustomer && foundLoyalty && (
            <div className="rounded-2xl border border-[#45030D]/25 bg-[#F5DFC2]/70 p-4 sm:p-5 space-y-4">
              {/* Customer User Details */}
              <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#8C5214]/15">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="rounded-2xl bg-[#45030D] p-2.5 sm:p-3 text-[#FCF5EB] shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-2xl font-semibold text-[#2B0E12] leading-tight">
                        {foundCustomer.displayName}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          foundCustomer.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {foundCustomer.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6A4B42]">
                      {foundCustomer.phoneNumber && (
                        <span className="inline-flex items-center gap-1 font-mono text-[#2B0E12] font-medium">
                          <Phone className="w-3 h-3 text-[#8C5214]" />
                          {foundCustomer.phoneNumber}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 truncate">
                        <Mail className="w-3 h-3 text-[#8C5214] shrink-0" />
                        {foundCustomer.email}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#8C5214] shrink-0" />
                        Joined {formatDateTimeIST(foundCustomer.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Lifetime Stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#8C5214]/15 bg-[#FCF5EB] px-3 py-2 text-center">
                  <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
                    Stamps Today
                  </span>
                  <span className="font-display text-xl font-bold text-[#45030D]">
                    {stampsToday}/{maxPerDay}
                  </span>
                </div>
                <div className="rounded-xl border border-[#8C5214]/15 bg-[#FCF5EB] px-3 py-2 text-center">
                  <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
                    Lifetime Stamps
                  </span>
                  <span className="font-display text-xl font-bold text-[#2B0E12]">
                    {foundLoyalty.lifetimeStamps}
                  </span>
                </div>
                <div className="rounded-xl border border-[#8C5214]/15 bg-[#FCF5EB] px-3 py-2 text-center">
                  <span className="block text-[10px] uppercase tracking-wider text-[#8C5214]">
                    Rewards Claimed
                  </span>
                  <span className="font-display text-xl font-bold text-[#2B0E12]">
                    {foundLoyalty.lifetimeRedemptions}
                  </span>
                </div>
              </div>

              {/* Progress Bars: Daily Stamp Allowance & Reward Redemption Progress */}
              <div className="space-y-3 rounded-xl border border-[#8C5214]/15 bg-[#FCF5EB] p-3.5">
                {/* 1. Today's Stamp Count Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#2B0E12]">
                      Daily Stamp Count ({dailyStats?.dayKey || 'Today'})
                    </span>
                    <span className="font-mono font-semibold text-[#45030D]">
                      {stampsToday} / {maxPerDay} ({remainingToday} left today)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAD0AE]/70">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        dailyLimitReached ? 'bg-amber-600' : 'bg-[#8C5214]'
                      }`}
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                </div>

                {/* 2. Reward Redemption Progress Bar */}
                <div className="space-y-1.5 pt-2 border-t border-[#8C5214]/12">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2B0E12] truncate">
                      <Award className="w-3.5 h-3.5 text-[#45030D] shrink-0" />
                      Reward Progress ({rewardItemName})
                    </span>
                    <span className="font-mono font-semibold text-[#45030D] shrink-0">
                      {currentCycle} / {rewardThreshold} ({rewardPct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#EAD0AE]/70">
                    <div
                      className="h-full rounded-full bg-[#45030D] transition-all duration-300"
                      style={{ width: `${rewardPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6A4B42]">
                    <span>
                      {stampsLeftForReward === 0
                        ? 'Reward threshold reached!'
                        : `${stampsLeftForReward} more stamp${stampsLeftForReward === 1 ? '' : 's'} to unlock reward`}
                    </span>
                    <span>Redeemed today: {dailyStats?.redemptionsToday ?? 0}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  issuing ||
                  dailyLimitReached ||
                  stampsLeftForReward === 0 ||
                  foundCustomer.status === 'suspended'
                }
                onClick={handleIssueStamp}
                className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#45030D] px-5 py-3.5 text-sm sm:text-base font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50 shadow-sm"
              >
                {issuing ? (
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                ) : (
                  <Sparkles className="w-5 h-5 shrink-0" />
                )}
                {stampsLeftForReward === 0
                  ? 'All Stamps Collected · Claim / Start Over'
                  : dailyLimitReached
                  ? `Daily Limit Reached (${stampsToday}/${maxPerDay})`
                  : 'Issue +1 Stamp'}
              </button>

              {unlockedRewards.length > 0 && (
                <div className="pt-3 border-t border-[#8C5214]/15 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8C5214]">
                    Unlocked Rewards Ready to Redeem ({unlockedRewards.length})
                  </p>
                  {unlockedRewards.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#45030D]/25 bg-[#FCF5EB] p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2B0E12] truncate">
                          {r.rewardItemName}
                        </p>
                        <p className="font-mono text-xs text-[#6A4B42] truncate">
                          {r.redemptionCode} · Exp {formatDateTimeIST(r.expiresAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={redeeming}
                        onClick={() => handleRedeemCode(r.redemptionCode)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#8C5214] px-4 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#705843] disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
                      >
                        {redeeming && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                        {redeeming ? 'Redeeming...' : 'Redeem Now'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Direct Voucher Redemption */}
        <div className="lg:col-span-5 min-w-0 rounded-2xl sm:rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-[#8C5214]/15 p-3 text-[#8C5214]">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
                2. Validate Reward Voucher
              </h2>
              <p className="text-xs text-[#6A4B42]">
                Enter or scan a customer&apos;s PC-RWD code to mark one-time redemption.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRedeemCode(redeemCodeInput);
            }}
            className="space-y-3"
          >
            <input
              type="text"
              required
              value={redeemCodeInput}
              onChange={(e) => setRedeemCodeInput(e.target.value.toUpperCase())}
              placeholder="PC-RWD-XXXXXX"
              className="w-full rounded-2xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-4 py-3.5 text-center font-mono text-base font-bold tracking-wider text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
            />
            <button
              type="submit"
              disabled={redeeming}
              className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#2B0E12] px-6 py-3.5 text-sm font-semibold text-[#FCF5EB] hover:bg-[#45030D] disabled:opacity-50"
            >
              {redeeming ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              Redeem Voucher
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
