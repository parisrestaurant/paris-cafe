'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Award,
  Check,
  Coffee,
  Gift,
  History,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useBackClose } from '@/lib/useBackClose';
import { RewardRedemption, StampTransaction } from '@/types';
import { formatDateTimeIST } from '@/lib/timezone';
import { useToast } from '@/components/Toast';
import { BrandMark } from '@/components/BrandMark';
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
  const [qrSheetOpen, setQrSheetOpen] = useState(false);

  useBackClose(qrSheetOpen, () => setQrSheetOpen(false));

  useEffect(() => {
    if (!profile) {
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
          setTransactions(data.transactions || []);
          setRedemptions(data.redemptions || []);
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
  }, [profile, getToken, loyalty?.updatedAt]);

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

  if (
    loading ||
    catalogLoading ||
    (firebaseUser && syncingProfile && !profile) ||
    (profile && fetchingHistory)
  ) {
    return <LoyaltyPageSkeleton stampCount={settings.defaultRewardThreshold || 10} />;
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
        subtitle={`Collect ${settings.defaultRewardThreshold} verified visit stamps in-cafe to unlock ${settings.defaultRewardItem}. Sign in with Google to open your personal loyalty card.`}
      />
    );
  }

  const activeReward =
    rewards.filter((r) => r.isActive).sort((a, b) => a.requiredStamps - b.requiredStamps)[0];
  const threshold = activeReward?.requiredStamps || settings.defaultRewardThreshold || 10;
  const currentStamps = loyalty?.currentCycleStamps ?? 0;
  const unlockedRedemptions = redemptions.filter((r) => r.status === 'unlocked');
  const redeemedHistory = redemptions.filter((r) => r.status !== 'unlocked');
  const rewardLabel = activeReward?.rewardItemName || settings.defaultRewardItem;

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

      {/* Physical-Inspired Circular 10-Stamp Card + Desktop Counter QR */}
      <div className="grid gap-5 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 rounded-3xl border border-[#8C5214]/22 bg-[#FCF5EB] p-4 sm:p-7 flex flex-col justify-between shadow-sm space-y-5">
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

          {/* 5x2 Circular Stamp Tokens Grid */}
          <div className="grid grid-cols-5 gap-2.5 sm:gap-4">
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
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#2B0E12]">
          Available Rewards ({unlockedRedemptions.length})
        </h2>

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
      <div className="grid gap-5 md:grid-cols-2">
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
      {qrSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#2B0E12]/55 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrSheetOpen(false);
          }}
        >
          <div className="animate-sheet-up w-full max-w-md rounded-t-[28px] border-t border-[#8C5214]/25 bg-[#FCF5EB] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center space-y-4 shadow-2xl">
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
          </div>
        </div>
      )}
    </div>
  );
}
