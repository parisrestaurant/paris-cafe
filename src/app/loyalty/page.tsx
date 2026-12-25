'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Gift,
  History,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { RewardRedemption, StampTransaction } from '@/types';
import { formatDateTimeIST } from '@/lib/timezone';
import { resolveStampRewardRule, isAdminRole } from '@/lib/utils';
import { useToast } from '@/components/Toast';
import { BrandMark } from '@/components/BrandMark';
import { TopLayerSheet } from '@/components/TopLayerSheet';
import { UserAvatar } from '@/components/UserAvatar';
import { AuthGateCard, LoyaltyPageSkeleton } from '@/components/PageSkeletons';

export default function LoyaltyPage() {
  const { firebaseUser, profile, loyalty, loading, syncingProfile, getToken } =
    useAuth();
  const { settings, rewards, loading: catalogLoading } = useCatalog();
  const { showToast } = useToast();

  const [transactions, setTransactions] = useState<StampTransaction[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [fetchingHistory, setFetchingHistory] = useState(true);
  const [rotating, setRotating] = useState(false);
  const [claimingReward, setClaimingReward] = useState(false);
  const [startingOver, setStartingOver] = useState(false);
  const [qrSheetOpen, setQrSheetOpen] = useState(false);
  const [claimSheetReward, setClaimSheetReward] = useState<RewardRedemption | null>(null);
  const [milestonePopup, setMilestonePopup] = useState<{
    added: number;
    current: number;
    threshold: number;
  } | null>(null);
  const prevLifetimeStampsRef = useRef<number | null>(null);

  const isAdmin = isAdminRole(profile?.role);
  const { threshold, rewardLabel } = resolveStampRewardRule(settings, rewards);

  // When staff scans the customer QR and issues a stamp, close the QR sheet & celebrate live
  useEffect(() => {
    if (!loyalty || isAdmin) return;
    const nextLifetime = loyalty.lifetimeStamps ?? 0;
    const prevLifetime = prevLifetimeStampsRef.current;

    if (prevLifetime === null) {
      prevLifetimeStampsRef.current = nextLifetime;
      return;
    }

    if (nextLifetime > prevLifetime) {
      const added = nextLifetime - prevLifetime;
      prevLifetimeStampsRef.current = nextLifetime;
      const t = setTimeout(() => {
        setQrSheetOpen(false);
        setMilestonePopup({
          added,
          current: loyalty.currentCycleStamps ?? 0,
          threshold,
        });
      }, 0);
      return () => clearTimeout(t);
    }

    prevLifetimeStampsRef.current = nextLifetime;
  }, [loyalty, isAdmin, threshold]);

  useEffect(() => {
    if (!milestonePopup) return;
    const timer = setTimeout(() => setMilestonePopup(null), 9000);
    return () => clearTimeout(timer);
  }, [milestonePopup]);

  useEffect(() => {
    if (!profile || isAdmin) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/loyalty', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          const nextRedemptions = (data.redemptions || []) as RewardRedemption[];
          setTransactions(data.transactions || []);
          setRedemptions(nextRedemptions);
          setClaimSheetReward((openVoucher) => {
            if (!openVoucher) return null;
            const refreshed = nextRedemptions.find((r) => r.id === openVoucher.id);
            if (refreshed && refreshed.status !== 'unlocked') {
              showToast('Reward redeemed! Your stamp card is ready for a fresh start.', 'success');
              return null;
            }
            return openVoucher;
          });
        }
      } catch {
        // ignore transient errors
      } finally {
        if (!cancelled) setFetchingHistory(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile, isAdmin, getToken, loyalty?.updatedAt, showToast]);

  const handleRotateQr = async () => {
    setRotating(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const res = await fetch('/api/loyalty', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        showToast('Loyalty QR code refreshed', 'success');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Unable to refresh QR code', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to refresh QR code', 'error');
    } finally {
      setRotating(false);
    }
  };

  const handleClaimReward = async () => {
    const existing = redemptions.find((r) => r.status === 'unlocked');
    if (existing) {
      setClaimSheetReward(existing);
      return;
    }

    setClaimingReward(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const res = await fetch('/api/loyalty', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'claim_reward' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not unlock reward voucher');
      }
      if (data.redemption) {
        const unlocked = data.redemption as RewardRedemption;
        setRedemptions((prev) =>
          prev.some((r) => r.id === unlocked.id) ? prev : [unlocked, ...prev]
        );
        setClaimSheetReward(unlocked);
      } else {
        showToast('Reward already claimed for this card. Tap Start New Card!', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to claim reward', 'error');
    } finally {
      setClaimingReward(false);
    }
  };

  const handleStartOver = async () => {
    setStartingOver(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      const res = await fetch('/api/loyalty', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'start_over' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not reset stamp card');
      }
      showToast('Fresh stamp card started! Collect your next stamps.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start a new card', 'error');
    } finally {
      setStartingOver(false);
    }
  };

  if (
    loading ||
    catalogLoading ||
    (firebaseUser && syncingProfile && !profile) ||
    (profile && !isAdmin && fetchingHistory)
  ) {
    return <LoyaltyPageSkeleton stampCount={threshold} />;
  }

  if (profile && isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <div className="rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-6 sm:p-10 text-center space-y-5 shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#45030D] text-[#E2AA58]">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8C5214]">
              Administrator Account
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#2B0E12]">
              Customer Loyalty Card Disabled
            </h1>
            <p className="text-sm text-[#6A4B42] max-w-md mx-auto">
              Personal stamp cards, reward claims, and customer orders are disabled for admin accounts. Use the management tools below to oversee loyalty rules or issue stamps to guests.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12]"
            >
              Open Admin Dashboard
            </Link>
            <Link
              href="/staff/loyalty"
              className="inline-flex items-center gap-2 rounded-full border border-[#8C5214]/30 bg-[#F5DFC2]/70 px-5 py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#EAD0AE]"
            >
              <QrCode className="w-4 h-4 text-[#8C5214]" />
              Open Stamp Desk
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!settings.loyaltyEnabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-3">
        <Award className="w-10 h-10 text-[#8C5214] mx-auto" />
        <h1 className="font-display text-4xl font-semibold text-[#2B0E12]">
          Loyalty Program Temporarily Paused
        </h1>
        <p className="text-sm text-[#6A4B42]">
          Our stamp card program is currently being updated by Paris Cafe management.
        </p>
      </div>
    );
  }

  if (!profile) {
    return (
      <AuthGateCard
        icon={
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#B16A10]/18 text-[#45030D]">
            <Award className="w-8 h-8" />
          </div>
        }
        title="Paris Cafe Digital Stamp Card"
        subtitle={`Collect ${threshold} verified visit stamps in-cafe to unlock ${rewardLabel}. Sign in with Google to open your personal loyalty card.`}
      />
    );
  }

  const currentStamps = loyalty?.currentCycleStamps ?? 0;
  const isCardComplete = currentStamps >= threshold;
  const unlockedRedemptions = redemptions.filter((r) => r.status === 'unlocked');
  const primaryUnlockedReward = unlockedRedemptions[0] || null;
  const redeemedHistory = redemptions.filter((r) => r.status !== 'unlocked');
  const stampGridColsClass =
    threshold === 3
      ? 'grid-cols-3'
      : threshold === 4 || threshold === 8
      ? 'grid-cols-4'
      : 'grid-cols-5';

  return (
    <div className="animate-app-enter mx-auto max-w-5xl px-3.5 py-4 sm:py-8 sm:px-6 lg:px-8 space-y-4 sm:space-y-7 pb-32">
      {/* Eyebrow + Profile Identity Row (Reference Screen 4) */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-[#45030D] tracking-wide">
          {settings.businessName} Loyalty Club
        </p>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] p-3.5 sm:p-5 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              src={profile.photoURL}
              name={profile.displayName}
              className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border border-[#8C5214]/25 shrink-0"
              textClassName="text-base"
            />
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12] truncate leading-tight">
                {profile.displayName}
              </h1>
              <p className="text-xs text-[#6A4B42] font-mono truncate mt-0.5">
                {profile.phoneNumber || profile.email}
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
              profile.status === 'active'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-red-100 text-red-800'
            }`}
          >
            {profile.status}
          </span>
        </div>

        {/* 2 KPI Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5DFC2] text-[#45030D] shrink-0">
              <Coffee className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-[#6A4B42] block truncate">
                Lifetime Stamps
              </span>
              <span className="font-display text-2xl font-bold text-[#2B0E12] leading-none">
                {loyalty?.lifetimeStamps ?? 0}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5DFC2] text-[#8C5214] shrink-0">
              <Gift className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-[#6A4B42] block truncate">
                Rewards Claimed
              </span>
              <span className="font-display text-2xl font-bold text-[#45030D] leading-none">
                {loyalty?.lifetimeRedemptions ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Physical-Inspired Circular Stamp Card OR Reference Celebration Card + Desktop Counter QR */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-4">
          {isCardComplete ? (
            <>
              {/* Celebration Hero Card (Reference Mockup) */}
              <div className="relative overflow-hidden rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] px-5 py-6 sm:px-8 sm:py-8 text-center shadow-sm space-y-4">
                {/* Gift Box + Sparkle Rays + Curved Burgundy Ribbon */}
                <div className="relative mx-auto flex flex-col items-center justify-center pt-1">
                  <div className="relative flex items-center justify-center">
                    <svg
                      viewBox="0 0 220 130"
                      className="w-48 h-28 sm:w-56 sm:h-32 overflow-visible"
                      aria-hidden="true"
                    >
                      {/* Radial celebration bursts */}
                      <g stroke="#C47E2C" strokeWidth="2.5" strokeLinecap="round" className="animate-pulse">
                        <line x1="56" y1="30" x2="40" y2="18" />
                        <line x1="50" y1="46" x2="31" y2="43" />
                        <line x1="60" y1="62" x2="44" y2="70" />
                        <line x1="164" y1="30" x2="180" y2="18" />
                        <line x1="170" y1="46" x2="189" y2="43" />
                        <line x1="160" y1="62" x2="176" y2="70" />
                      </g>
                      {/* Confetti pieces */}
                      <g className="animate-confetti-float">
                        <rect x="28" y="26" width="6" height="4" rx="1" fill="#45030D" transform="rotate(-22 28 26)" />
                        <circle cx="48" cy="14" r="2.5" fill="#E2AA58" />
                        <rect x="184" y="28" width="6" height="4" rx="1" fill="#45030D" transform="rotate(24 184 28)" />
                        <circle cx="172" cy="14" r="2.5" fill="#E2AA58" />
                        <circle cx="32" cy="58" r="2" fill="#8C5214" />
                        <circle cx="190" cy="58" r="2" fill="#8C5214" />
                      </g>
                      {/* Gift Box Base */}
                      <rect x="74" y="44" width="72" height="52" rx="6" fill="#F5DFC2" stroke="#D89C52" strokeWidth="1.5" />
                      {/* Gift Box Lid */}
                      <rect x="69" y="34" width="82" height="16" rx="5" fill="#FCF5EB" stroke="#D89C52" strokeWidth="1.5" />
                      {/* Shadow under lid */}
                      <rect x="74" y="49" width="72" height="4" fill="#D89C52" fillOpacity="0.35" />
                      {/* Vertical Burgundy Ribbon */}
                      <rect x="103" y="34" width="14" height="62" fill="#630816" />
                      <rect x="108" y="34" width="4" height="62" fill="#45030D" fillOpacity="0.35" />
                      {/* Bow Loops */}
                      <path
                        d="M110 34 C96 14, 78 24, 92 34 Z"
                        fill="#7A0B1C"
                        stroke="#45030D"
                        strokeWidth="1.2"
                      />
                      <path
                        d="M110 34 C124 14, 142 24, 128 34 Z"
                        fill="#7A0B1C"
                        stroke="#45030D"
                        strokeWidth="1.2"
                      />
                      <circle cx="110" cy="34" r="5.5" fill="#45030D" />
                    </svg>
                  </div>

                  {/* Curved Burgundy Ribbon Banner */}
                  <div className="relative -mt-5 w-full max-w-[300px] sm:max-w-[330px] animate-stamp-celebrate">
                    <div className="relative mx-auto rounded-xl bg-gradient-to-r from-[#5E0614] via-[#7A0B1C] to-[#5E0614] px-6 py-2.5 shadow-[0_10px_24px_-8px_rgba(69,3,13,0.55)] border border-[#E2AA58]/30">
                      <p className="font-display text-2xl sm:text-[28px] font-semibold tracking-wide text-[#FCF5EB] leading-none">
                        Reward Unlocked!
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="inline-flex items-center justify-center gap-2 text-[#2B0E12]">
                    <h2 className="text-base sm:text-lg font-bold tracking-tight">
                      All {threshold} stamps collected
                    </h2>
                    <CheckCircle2 className="w-5 h-5 text-[#45030D] shrink-0" />
                  </div>
                  <p className="mx-auto max-w-xs text-xs sm:text-sm text-[#6A4B42] leading-relaxed">
                    {primaryUnlockedReward || !loyalty?.cycleRewardUnlocked
                      ? `You've completed this stamp card. Claim your free ${rewardLabel.toLowerCase()} now!`
                      : 'Reward claimed for this cycle! Start a new stamp card to earn again.'}
                  </p>
                </div>

                <div className="space-y-2.5 pt-1 max-w-md mx-auto">
                  {(primaryUnlockedReward || !loyalty?.cycleRewardUnlocked) && (
                    <button
                      type="button"
                      disabled={claimingReward}
                      onClick={handleClaimReward}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB] shadow-md hover:bg-[#2B0E12] disabled:opacity-60 tap-press"
                    >
                      {claimingReward ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Gift className="w-4 h-4 shrink-0" />
                      )}
                      <span>Claim Free Reward</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={startingOver}
                    onClick={handleStartOver}
                    aria-label="Start Over with a new stamp card"
                    className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 tap-press ${
                      primaryUnlockedReward || !loyalty?.cycleRewardUnlocked
                        ? 'border border-[#8C5214]/30 bg-[#FCF5EB] text-[#2B0E12] hover:bg-[#F5DFC2]/60'
                        : 'bg-[#45030D] text-[#FCF5EB] shadow-md hover:bg-[#2B0E12]'
                    }`}
                  >
                    {startingOver ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#8C5214] shrink-0" />
                    ) : (
                      <RotateCcw className="w-4 h-4 text-[#8C5214] shrink-0" />
                    )}
                    <span>Start New Card</span>
                  </button>
                </div>
              </div>

              {/* Your Progress Connected Stamps Card (Reference Mockup) */}
              <div className="rounded-3xl border border-[#8C5214]/18 bg-[#FCF5EB] p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#2B0E12]">
                    <Clock className="w-4 h-4 text-[#6A4B42] shrink-0" />
                    <h3 className="font-display text-lg sm:text-xl font-semibold">
                      Your Progress
                    </h3>
                  </div>
                  <span className="rounded-full bg-[#F5DFC2] border border-[#8C5214]/15 px-3 py-1 text-[11px] font-semibold text-[#45030D] shrink-0">
                    {threshold}/{threshold} Completed
                  </span>
                </div>

                <div className="relative flex flex-wrap items-center justify-between gap-2 pt-1">
                  {threshold <= 6 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-6 right-6 top-[26px] h-[2px] bg-[#D89C52]/55"
                    />
                  )}
                  {Array.from({ length: threshold }).map((_, index) => (
                    <div
                      key={index}
                      style={{ animationDelay: `${index * 85}ms` }}
                      className="animate-stamp-celebrate relative z-10 flex flex-col items-center gap-1.5 min-w-[48px] flex-1"
                    >
                      <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#45030D] text-[#FCF5EB] shadow-sm">
                        <Coffee className="w-5 h-5" />
                        <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#C47E2C] text-white ring-2 ring-[#FCF5EB]">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-[#2B0E12]">
                        #{index + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-[#8C5214]/22 bg-[#FCF5EB] p-4 sm:p-7 flex flex-col justify-between shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandMark className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
                      Cafe Visit Stamp Card
                    </h2>
                    <p className="text-xs text-[#6A4B42]">
                      Collect {threshold} stamps to unlock{' '}
                      <strong className="text-[#45030D]">{rewardLabel}</strong>.
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#EAD0AE] px-3 py-1 text-xs font-bold text-[#45030D] shrink-0">
                  {currentStamps}/{threshold}
                </span>
              </div>

              {/* Circular Stamp Tokens Grid */}
              <div className={`grid ${stampGridColsClass} gap-2.5 sm:gap-4`}>
                {Array.from({ length: threshold }).map((_, index) => {
                  const filled = index < currentStamps;
                  const isNext = index === currentStamps;
                  const isFinal = index === threshold - 1;
                  return (
                    <div
                      key={index}
                      className="flex flex-col items-center justify-center gap-1"
                    >
                      <div
                        className={`w-full aspect-square max-w-[62px] rounded-full flex items-center justify-center transition-all ${
                          filled
                            ? 'bg-[#45030D] text-[#FCF5EB] shadow-sm scale-[1.02]'
                            : isFinal
                            ? 'border-2 border-dashed border-[#B16A10] bg-[#E2AA58]/25 text-[#8C5214]'
                            : isNext
                            ? 'border-2 border-dashed border-[#45030D]/60 bg-[#F5DFC2] text-[#45030D]'
                            : 'border border-[#8C5214]/20 bg-[#F5DFC2]/70 text-[#8C5214]/55'
                        }`}
                      >
                        {filled ? (
                          <Coffee className="w-4 h-4 sm:w-5 sm:h-5" />
                        ) : isFinal ? (
                          <Gift className="w-4 h-4 sm:w-5 sm:h-5" />
                        ) : (
                          <Coffee className="w-4 h-4 sm:w-5 sm:h-5 opacity-70" />
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-mono font-semibold ${
                          filled
                            ? 'text-[#45030D]'
                            : isFinal
                            ? 'text-[#8C5214]'
                            : 'text-[#6A4B42]'
                        }`}
                      >
                        {isFinal ? 'FREE' : `#${index + 1}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3 pt-3 border-t border-[#8C5214]/15">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6A4B42]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#45030D] shrink-0" />
                    Staff-validated in-cafe only · Max {settings.maxStampsPerDay} stamps/day
                  </span>
                  <span className="font-semibold text-[#45030D]">
                    {Math.max(0, threshold - currentStamps)} more to unlock
                  </span>
                </div>

                {/* Mobile Counter QR Action Button (Reference Screen 4) */}
                <button
                  type="button"
                  onClick={() => setQrSheetOpen(true)}
                  className="lg:hidden w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-[#45030D] px-6 py-3 text-sm font-semibold text-[#FCF5EB] shadow-sm hover:bg-[#320209] tap-press"
                >
                  <QrCode className="w-4 h-4" />
                  Counter QR
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Inline Counter QR Panel */}
        <div className="hidden lg:flex lg:col-span-5 rounded-3xl border border-[#8C5214]/25 bg-[#EAD0AE]/70 p-8 flex-col items-center justify-between text-center space-y-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#FCF5EB] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#8C5214]">
              <Sparkles className="w-3 h-3 shrink-0" />
              Counter QR
            </span>
            <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Show to Barista / Staff
            </h3>
            <p className="text-xs text-[#6A4B42]">
              Token rotates automatically after every stamp for security.
            </p>
          </div>

          <div className="rounded-3xl border border-[#8C5214]/20 bg-white p-5 shadow-sm">
            {loyalty?.qrToken ? (
              <QRCodeSVG
                value={loyalty.qrToken}
                size={180}
                fgColor="#2B0E12"
                bgColor="#FFFFFF"
                level="M"
              />
            ) : (
              <div className="h-[180px] w-[180px] flex items-center justify-center text-xs text-[#6A4B42]">
                Generating QR...
              </div>
            )}
          </div>

          <div className="space-y-2 w-full">
            <p className="font-mono text-xs font-semibold text-[#2B0E12] bg-[#FCF5EB] rounded-full py-1.5 px-4 border border-[#8C5214]/15 inline-block">
              {loyalty?.qrToken || '---'}
            </p>
            <div>
              <button
                type="button"
                disabled={rotating}
                onClick={handleRotateQr}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#45030D] hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
                Refresh QR Token
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Unlocked Rewards Ready to Redeem */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12]">
            Available Rewards ({unlockedRedemptions.length})
          </h2>
          <a
            href="#reward-history"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B0E12] hover:text-[#45030D] transition-colors shrink-0"
          >
            View History
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        {unlockedRedemptions.length === 0 ? (
          <div className="rounded-2xl border border-[#8C5214]/18 bg-[#FCF5EB] p-5 text-xs sm:text-sm text-[#6A4B42]">
            No unlocked rewards right now. Collect {threshold} stamps to unlock{' '}
            <strong className="text-[#2B0E12]">{rewardLabel}</strong>.
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {unlockedRedemptions.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-[#45030D]/35 bg-[#FCF5EB] p-4 sm:p-5 flex items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1.5 min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                    <Gift className="w-3 h-3" />
                    Unlocked Voucher
                  </span>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
                    {r.rewardItemName}
                  </h3>
                  <p className="font-mono text-sm font-bold text-[#45030D]">
                    Code: {r.redemptionCode}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#6A4B42]">
                    Valid until {formatDateTimeIST(r.expiresAt)} · Present to staff
                  </p>
                </div>
                <div className="rounded-xl border border-[#8C5214]/15 bg-white p-2 shrink-0">
                  <QRCodeSVG value={r.qrPayload} size={84} fgColor="#2B0E12" />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Stamp & Redemption History */}
      <div id="reward-history" className="grid gap-5 md:grid-cols-2 scroll-mt-20">
        <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#45030D]" />
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Stamp History
            </h2>
          </div>

          {transactions.length === 0 ? (
            <p className="text-xs text-[#6A4B42]">No stamp activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#8C5214]/12">
              {transactions.map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#2B0E12]">
                      {tx.reason || 'Cafe Visit Stamp'}
                    </p>
                    <p className="text-[#6A4B42]">
                      Issued by {tx.staffName} · {formatDateTimeIST(tx.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-bold px-2.5 py-1 rounded-full ${
                      tx.delta > 0
                        ? 'bg-[#B16A10]/20 text-[#45030D]'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {tx.delta > 0 ? `+${tx.delta}` : tx.delta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#8C5214]" />
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Reward Redemption History
            </h2>
          </div>

          {redeemedHistory.length === 0 ? (
            <p className="text-xs text-[#6A4B42]">No past redemptions yet.</p>
          ) : (
            <div className="divide-y divide-[#8C5214]/12">
              {redeemedHistory.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#2B0E12]">{r.rewardItemName}</p>
                    <p className="text-[#6A4B42]">
                      Code {r.redemptionCode} ·{' '}
                      {r.redeemedAt
                        ? `Redeemed ${formatDateTimeIST(r.redeemedAt)}`
                        : r.status}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EAD0AE] px-2.5 py-1 font-semibold capitalize text-[#6A4B42]">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Counter QR Bottom Sheet (Mobile & Tablet) */}
      <TopLayerSheet
        open={qrSheetOpen}
        onClose={() => setQrSheetOpen(false)}
        ariaLabel="Counter QR"
        dialogClassName="lg:hidden sm:items-end sm:p-0"
        panelClassName="w-full max-w-md rounded-t-[28px] border-t border-[#8C5214]/25 bg-[#FCF5EB] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center space-y-4 shadow-2xl"
      >
            <div className="flex justify-center -mt-3">
              <span className="w-10 h-1 rounded-full bg-[#8C5214]/30" />
            </div>

            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAD0AE] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#45030D]">
                <Check className="w-3 h-3" />
                Counter QR
              </span>
              <button
                type="button"
                onClick={() => setQrSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#6A4B42] hover:bg-[#F5DFC2]"
                aria-label="Close QR"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
                Show to Barista / Staff
              </h3>
              <p className="text-xs text-[#6A4B42] mt-0.5">
                Rotates automatically after every verified stamp.
              </p>
            </div>

            <div className="mx-auto inline-block rounded-3xl border border-[#8C5214]/20 bg-white p-5 shadow-sm">
              {loyalty?.qrToken ? (
                <QRCodeSVG
                  value={loyalty.qrToken}
                  size={200}
                  fgColor="#2B0E12"
                  bgColor="#FFFFFF"
                  level="M"
                />
              ) : (
                <div className="h-[200px] w-[200px] flex items-center justify-center text-xs text-[#6A4B42]">
                  Generating QR...
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-xs font-semibold text-[#2B0E12] bg-[#F5DFC2] rounded-full py-2 px-5 border border-[#8C5214]/20 inline-block">
                {loyalty?.qrToken || '---'}
              </p>
              <div>
                <button
                  type="button"
                  disabled={rotating}
                  onClick={handleRotateQr}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#8C5214]/25 px-4 py-2 text-xs font-semibold text-[#45030D] hover:bg-[#F5DFC2] disabled:opacity-50 tap-press"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
                  Refresh QR Token
                </button>
              </div>
            </div>
      </TopLayerSheet>

      {/* Claim Your Reward QR Sheet */}
      <TopLayerSheet
        open={Boolean(claimSheetReward)}
        onClose={() => setClaimSheetReward(null)}
        ariaLabel="Claim Your Reward"
        dialogClassName="p-3 sm:p-6 bg-[#2B0E12]/60 backdrop-blur-sm"
        panelClassName="w-full max-w-md rounded-3xl border border-[#E2AA58]/45 bg-[#FCF5EB] overflow-hidden text-center shadow-2xl"
      >
        {claimSheetReward && (
          <div>
            <div className="bg-[#45030D] px-5 py-4 text-[#FCF5EB] flex items-center justify-between gap-2 text-left">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E2AA58]">
                  Reward Unlocked
                </p>
                <h3 className="font-display text-2xl font-semibold truncate">
                  {claimSheetReward.rewardItemName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setClaimSheetReward(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCF5EB]/10 text-[#FCF5EB] hover:bg-[#FCF5EB]/20"
                aria-label="Close Reward QR"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-[#6A4B42]">
                Show this reward QR to Paris Cafe counter staff to claim your complimentary reward.
              </p>

              <div className="mx-auto inline-block rounded-3xl border border-[#8C5214]/20 bg-white p-5 shadow-sm">
                <QRCodeSVG
                  value={claimSheetReward.qrPayload}
                  size={190}
                  fgColor="#2B0E12"
                  bgColor="#FFFFFF"
                  level="M"
                />
              </div>

              <div className="space-y-1">
                <p className="font-mono text-sm font-bold text-[#45030D] bg-[#F5DFC2] rounded-full py-2 px-5 border border-[#8C5214]/20 inline-block">
                  {claimSheetReward.redemptionCode}
                </p>
                <p className="text-[11px] text-[#6A4B42]">
                  Valid until {formatDateTimeIST(claimSheetReward.expiresAt)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setClaimSheetReward(null)}
                className="w-full min-h-[46px] rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] tap-press"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </TopLayerSheet>

      {/* Live Stamp Added Milestone Popup (triggers when staff scans Counter QR) */}
      <TopLayerSheet
        open={Boolean(milestonePopup)}
        onClose={() => setMilestonePopup(null)}
        ariaLabel="Badge added to your milestone"
        dialogClassName="p-4 sm:p-6 bg-[#2B0E12]/60 backdrop-blur-sm"
        panelClassName="w-full max-w-sm overflow-hidden rounded-3xl border border-[#E2AA58]/50 bg-[#FCF5EB] text-center shadow-[0_28px_70px_-14px_rgba(43,14,18,0.55)]"
      >
        {milestonePopup && (
          <div>
            <div className="relative overflow-hidden bg-[#45030D] px-6 pt-7 pb-6 text-[#FCF5EB]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
              >
                <span className="animate-confetti-float absolute top-4 left-8 h-2 w-2 rounded-full bg-[#E2AA58]" />
                <span
                  className="animate-confetti-float absolute top-6 right-10 h-2.5 w-2.5 rounded-sm bg-[#F5DFC2]/80"
                  style={{ animationDelay: '300ms' }}
                />
                <span
                  className="animate-confetti-float absolute bottom-5 left-1/4 h-2 w-2 rounded-full bg-[#E2AA58]"
                  style={{ animationDelay: '600ms' }}
                />
              </div>

              <button
                type="button"
                onClick={() => setMilestonePopup(null)}
                className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#FCF5EB]/10 text-[#FCF5EB] hover:bg-[#FCF5EB]/20"
                aria-label="Close milestone popup"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E2AA58] text-[#2B0E12] shadow-lg animate-stamp-celebrate">
                {milestonePopup.current >= milestonePopup.threshold ? (
                  <Gift className="w-8 h-8" />
                ) : (
                  <Award className="w-8 h-8" />
                )}
              </div>

              <p className="relative mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-[#E2AA58]">
                +{milestonePopup.added} Stamp{milestonePopup.added > 1 ? 's' : ''} Verified
              </p>
              <h3 className="relative mt-1 font-display text-2xl sm:text-3xl font-semibold leading-tight text-[#FCF5EB]">
                Badge Added to Your Milestone!
              </h3>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#6A4B42]">Milestone Progress</span>
                  <span className="font-mono text-[#45030D]">
                    {Math.min(milestonePopup.current, milestonePopup.threshold)}/{milestonePopup.threshold}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAD0AE]">
                  <div
                    className="h-full rounded-full bg-[#45030D] transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (milestonePopup.current / Math.max(1, milestonePopup.threshold)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-[#6A4B42] pt-1">
                  {milestonePopup.current >= milestonePopup.threshold
                    ? `All stamps collected! Your ${rewardLabel} is ready to claim.`
                    : `${Math.max(
                        0,
                        milestonePopup.threshold - milestonePopup.current
                      )} more stamp${
                        milestonePopup.threshold - milestonePopup.current === 1 ? '' : 's'
                      } to unlock ${rewardLabel}.`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setMilestonePopup(null)}
                className="w-full min-h-[46px] rounded-full bg-[#45030D] px-5 py-2.5 text-sm font-semibold text-[#FCF5EB] shadow-md hover:bg-[#2B0E12] tap-press"
              >
                {milestonePopup.current >= milestonePopup.threshold
                  ? 'View My Reward'
                  : 'Awesome!'}
              </button>
            </div>
          </div>
        )}
      </TopLayerSheet>
    </div>
  );
}
