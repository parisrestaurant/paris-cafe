'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Award, Gift, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useToast } from '@/components/Toast';
import { AuditLogEntry, StampTransaction } from '@/types';
import { formatDateTimeIST } from '@/lib/timezone';

export function LoyaltyAdminTab() {
  const { getToken } = useAuth();
  const { settings, rewards, refreshCatalog } = useCatalog();
  const { showToast } = useToast();

  const [maxStampsPerDay, setMaxStampsPerDay] = useState(settings.maxStampsPerDay);
  const [minInterval, setMinInterval] = useState(settings.minClaimIntervalMinutes);
  const [threshold, setThreshold] = useState(settings.defaultRewardThreshold);
  const [rewardItem, setRewardItem] = useState(settings.defaultRewardItem);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(settings.loyaltyEnabled);

  const [newRewardTitle, setNewRewardTitle] = useState('');
  const [newRewardItem, setNewRewardItem] = useState('');
  const [newRewardStamps, setNewRewardStamps] = useState(
    settings.defaultRewardThreshold || 10
  );

  const [manualUserId, setManualUserId] = useState('');
  const [manualMode, setManualMode] = useState<'manual_issue' | 'manual_reverse'>(
    'manual_issue'
  );
  const [manualDelta, setManualDelta] = useState(1);
  const [manualReason, setManualReason] = useState('');

  const [stampTxs, setStampTxs] = useState<StampTransaction[]>([]);
  const [suspicious, setSuspicious] = useState<StampTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const loadLogs = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch('/api/admin/analytics?days=30', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setStampTxs(data.stampTransactions || []);
      setSuspicious(data.suspiciousActivity || []);
      setAuditLogs(data.auditLogs || []);
    }
  }, [getToken]);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = await getToken();
      if (!token || !active) return;
      const res = await fetch('/api/admin/analytics?days=30', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok && active) {
        const data = await res.json();
        setStampTxs(data.stampTransactions || []);
        setSuspicious(data.suspiciousActivity || []);
        setAuditLogs(data.auditLogs || []);
      }
    })();
    return () => {
      active = false;
    };
  }, [getToken]);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        loyaltyEnabled,
        maxStampsPerDay,
        minClaimIntervalMinutes: minInterval,
        defaultRewardThreshold: threshold,
        defaultRewardItem: rewardItem,
      }),
    });
    if (res.ok) {
      await refreshCatalog();
      showToast('Loyalty rules saved', 'success');
    }
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
    const res = await fetch('/api/admin/rewards', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: newRewardTitle.trim(),
        rewardItemName: newRewardItem.trim(),
        requiredStamps: newRewardStamps,
        description: `Unlocked at ${newRewardStamps} verified Paris Cafe visits.`,
        expiryDays: settings.rewardExpiryDays || 30,
        isActive: true,
        sortOrder: rewards.length + 1,
      }),
    });
    if (res.ok) {
      setNewRewardTitle('');
      setNewRewardItem('');
      await refreshCatalog();
      showToast('Reward created', 'success');
    }
  };

  const handleDeleteReward = async (id: string) => {
    if (!window.confirm('Delete this loyalty reward?')) return;
    const token = await getToken();
    await fetch(`/api/admin/rewards?id=${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await refreshCatalog();
  };

  const handleManualAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Confirm ${manualMode} of ${manualDelta} stamp(s)?`)) return;
    const token = await getToken();
    const res = await fetch('/api/loyalty/stamp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        userId: manualUserId.trim(),
        mode: manualMode,
        delta: manualDelta,
        reason: manualReason.trim(),
        oneTimeTokenId: `ADMIN-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Adjustment failed', 'error');
      return;
    }
    setManualReason('');
    showToast('Manual stamp adjustment logged', 'success');
    loadLogs();
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSaveRules}
          className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Loyalty Rules ({settings.timezone})
            </h2>
            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={loyaltyEnabled}
                onChange={(e) => setLoyaltyEnabled(e.target.checked)}
              />
              Enabled
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                Max Stamps / Day
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxStampsPerDay}
                onChange={(e) => setMaxStampsPerDay(Number(e.target.value))}
                className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                Min Claim Interval (Mins)
              </label>
              <input
                type="number"
                min={0}
                max={1440}
                value={minInterval}
                onChange={(e) => setMinInterval(Number(e.target.value))}
                className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                Reward Threshold (Stamps)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#8C5214] mb-1">
                Default Reward Item
              </label>
              <input
                type="text"
                value={rewardItem}
                onChange={(e) => setRewardItem(e.target.value)}
                className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-full bg-[#45030D] px-6 py-2.5 text-xs font-semibold text-[#FCF5EB]"
          >
            Save Loyalty Settings
          </button>
        </form>

        {/* Manual Issue / Reverse */}
        <form
          onSubmit={handleManualAdjustment}
          className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#8C5214]" />
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Manual Stamp Adjustment (Audited)
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={manualUserId}
              onChange={(e) => setManualUserId(e.target.value)}
              placeholder="Customer UID"
              className="sm:col-span-2 rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={manualDelta}
              onChange={(e) => setManualDelta(Number(e.target.value))}
              className="rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={manualMode}
              onChange={(e) =>
                setManualMode(e.target.value as 'manual_issue' | 'manual_reverse')
              }
              className="rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            >
              <option value="manual_issue">Issue Stamps (+)</option>
              <option value="manual_reverse">Reverse Stamps (-)</option>
            </select>
            <input
              type="text"
              required
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="Mandatory audit reason..."
              className="sm:col-span-2 rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="rounded-full bg-[#8C5214] px-6 py-2.5 text-xs font-semibold text-[#FCF5EB]"
          >
            Execute Audited Adjustment
          </button>
        </form>
      </div>

      {/* Rewards Management */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-[#45030D]" />
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
            Configurable Rewards
          </h2>
        </div>

        <form onSubmit={handleCreateReward} className="grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={newRewardTitle}
            onChange={(e) => setNewRewardTitle(e.target.value)}
            placeholder="Reward Title"
            className="rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={newRewardItem}
            onChange={(e) => setNewRewardItem(e.target.value)}
            placeholder="Reward Food Item (e.g. Free Burger)"
            className="rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={1}
            value={newRewardStamps}
            onChange={(e) => setNewRewardStamps(Number(e.target.value))}
            className="rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-full bg-[#45030D] px-4 py-2 text-xs font-semibold text-[#FCF5EB]"
          >
            <Plus className="w-4 h-4" />
            Add Reward
          </button>
        </form>

        <div className="divide-y divide-[#8C5214]/12">
          {rewards.map((r) => (
            <div key={r.id} className="py-3 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-[#2B0E12]">
                  {r.title} — {r.rewardItemName}
                </p>
                <p className="text-[#6A4B42]">
                  Unlocks at {r.requiredStamps} stamps · Valid {r.expiryDays} days
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteReward(r.id)}
                className="text-red-600 p-1.5"
                aria-label="Delete reward"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Transactions, Suspicious Activity & Audit Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-3">
          <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
            Recent Stamp Transactions
          </h3>
          {suspicious.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {suspicious.length} manual or multi-stamp adjustment(s) flagged for review.
            </div>
          )}
          <div className="max-h-72 overflow-y-auto divide-y divide-[#8C5214]/10 text-xs">
            {stampTxs.map((tx) => (
              <div key={tx.id} className="py-2.5 flex justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#2B0E12]">
                    {tx.customerName} ({tx.type})
                  </p>
                  <p className="text-[#6A4B42]">
                    By {tx.staffName} · {tx.reason || 'Visit'} ·{' '}
                    {formatDateTimeIST(tx.createdAt)}
                  </p>
                </div>
                <span className="font-mono font-bold">
                  {tx.delta > 0 ? `+${tx.delta}` : tx.delta}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-3">
          <h3 className="font-display text-2xl font-semibold text-[#2B0E12]">
            System Audit Logs
          </h3>
          <div className="max-h-80 overflow-y-auto divide-y divide-[#8C5214]/10 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5">
                <p className="font-semibold text-[#2B0E12]">
                  [{log.action}] {log.actorName} ({log.actorRole})
                </p>
                <p className="text-[#6A4B42]">{log.details}</p>
                <p className="text-[10px] text-[#8C5214] font-mono">
                  {formatDateTimeIST(log.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
