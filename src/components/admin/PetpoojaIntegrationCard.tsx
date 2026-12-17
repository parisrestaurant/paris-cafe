'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  Server,
  ToggleLeft,
  ToggleRight,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCatalog } from '@/context/CatalogContext';
import { useToast } from '@/components/Toast';
import { SkeletonBox } from '@/components/PageSkeletons';
import { PosMode } from '@/types';

interface SafePetpoojaResponse {
  posMode: PosMode;
  config: {
    enabled: boolean;
    environment: 'sandbox' | 'production';
    apiBaseUrl: string;
    restID: string;
    appKey: string;
    appSecretMasked: string;
    accessTokenMasked: string;
    webhookSecret: string;
    hasAppSecret: boolean;
    hasAccessToken: boolean;
    configured: boolean;
    muteNativeKotRingWhenPetpooja: boolean;
    updatedAt: string;
  };
}

export function PetpoojaIntegrationCard() {
  const { getToken } = useAuth();
  const { refreshCatalog } = useCatalog();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [posMode, setPosMode] = useState<PosMode>('native');
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [apiBaseUrl, setApiBaseUrl] = useState('https://api.petpooja.com/V1');
  const [restID, setRestID] = useState('');
  const [appKey, setAppKey] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [muteRing, setMuteRing] = useState(false);
  const [configured, setConfigured] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncingMenu, setSyncingMenu] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/admin/petpooja', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as SafePetpoojaResponse;
        if (!res.ok || !active) return;
        setPosMode(data.posMode || 'native');
        setEnvironment(data.config.environment || 'sandbox');
        setApiBaseUrl(data.config.apiBaseUrl || 'https://api.petpooja.com/V1');
        setRestID(data.config.restID || '');
        setAppKey(data.config.appKey || '');
        setAppSecret(data.config.appSecretMasked || '');
        setAccessToken(data.config.accessTokenMasked || '');
        setWebhookSecret(data.config.webhookSecret || '');
        setMuteRing(Boolean(data.config.muteNativeKotRingWhenPetpooja));
        setConfigured(Boolean(data.config.configured));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [getToken]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const webhookUrl = `${origin}/api/webhooks/petpooja?secret=${encodeURIComponent(
    webhookSecret
  )}`;

  const saveSettings = async (overrideMode?: PosMode) => {
    const targetMode = overrideMode ?? posMode;
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired');

      const res = await fetch('/api/admin/petpooja', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          posMode: targetMode,
          environment,
          apiBaseUrl: apiBaseUrl.trim(),
          restID: restID.trim(),
          appKey: appKey.trim(),
          appSecret: appSecret.trim(),
          accessToken: accessToken.trim(),
          webhookSecret: webhookSecret.trim(),
          muteNativeKotRingWhenPetpooja: muteRing,
        }),
      });

      const data = (await res.json()) as SafePetpoojaResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not update POS mode');

      setPosMode(data.posMode);
      setConfigured(Boolean(data.config.configured));
      setAppSecret(data.config.appSecretMasked || '');
      setAccessToken(data.config.accessTokenMasked || '');
      await refreshCatalog();
      showToast(
        data.posMode === 'petpooja'
          ? 'Switched to Petpooja POS Middleware Mode'
          : 'Switched to Native Paris Café KOT Mode',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (action: 'test_connection' | 'sync_menu') => {
    if (action === 'test_connection') setTesting(true);
    else setSyncingMenu(true);

    try {
      const token = await getToken();
      if (!token) throw new Error('Session expired');

      const res = await fetch('/api/admin/petpooja', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Petpooja request failed');
      }

      if (action === 'sync_menu') {
        await refreshCatalog();
      }
      showToast(data.message || 'Petpooja action succeeded', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setTesting(false);
      setSyncingMenu(false);
    }
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      showToast('Webhook URL copied', 'success');
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      showToast('Failed to copy URL', 'error');
    }
  };

  if (loading) {
    return (
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <SkeletonBox className="h-6 w-56" />
        <div className="grid gap-3 sm:grid-cols-2">
          <SkeletonBox className="h-24 w-full rounded-2xl" />
          <SkeletonBox className="h-24 w-full rounded-2xl" />
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-[#45030D]/20 bg-[#FCF5EB] p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#8C5214]/15 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-[#45030D]" />
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              POS &amp; KOT Integration Mode
            </h2>
          </div>
          <p className="text-xs text-[#6A4B42]">
            Run independently on Paris Café&apos;s built-in KOT system or toggle on Petpooja middleware to push orders directly to Petpooja Billing &amp; KOT.
          </p>
        </div>

        {/* One-Tap Mode Toggle */}
        <button
          type="button"
          disabled={saving}
          onClick={() => saveSettings(posMode === 'native' ? 'petpooja' : 'native')}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            posMode === 'petpooja'
              ? 'bg-[#45030D] text-[#FCF5EB]'
              : 'border border-[#8C5214]/30 bg-[#F5DFC2] text-[#2B0E12]'
          }`}
        >
          {posMode === 'petpooja' ? (
            <ToggleRight className="w-4 h-4 text-[#F5DFC2]" />
          ) : (
            <ToggleLeft className="w-4 h-4 text-[#8C5214]" />
          )}
          {posMode === 'petpooja' ? 'Petpooja Mode: ON' : 'Petpooja Mode: OFF (Native)'}
        </button>
      </div>

      {/* 2 Mode Selector Cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => saveSettings('native')}
          className={`rounded-2xl border p-4 text-left transition-all ${
            posMode === 'native'
              ? 'border-[#45030D] bg-[#45030D]/8 ring-2 ring-[#45030D]/15'
              : 'border-[#8C5214]/20 bg-white/70 hover:border-[#8C5214]/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-sm font-bold text-[#2B0E12]">1. Native Mode</span>
            {posMode === 'native' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#45030D] px-2.5 py-0.5 text-[10px] font-semibold text-[#FCF5EB]">
                <CheckCircle2 className="w-3 h-3" />
                Active
              </span>
            )}
          </div>
          <p className="text-xs text-[#6A4B42] leading-relaxed">
            Runs independently with Paris Café&apos;s built-in Menu, Orders, and Live `/kot` Kanban &amp; audio ring system. Zero third-party POS dependency.
          </p>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => saveSettings('petpooja')}
          className={`rounded-2xl border p-4 text-left transition-all ${
            posMode === 'petpooja'
              ? 'border-[#45030D] bg-[#45030D]/8 ring-2 ring-[#45030D]/15'
              : 'border-[#8C5214]/20 bg-white/70 hover:border-[#8C5214]/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-sm font-bold text-[#2B0E12]">2. Petpooja POS Middleware</span>
            {posMode === 'petpooja' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#45030D] px-2.5 py-0.5 text-[10px] font-semibold text-[#FCF5EB]">
                <CheckCircle2 className="w-3 h-3" />
                Active
              </span>
            ) : (
              <span className="rounded-full bg-[#F5DFC2] px-2.5 py-0.5 text-[10px] font-semibold text-[#8C5214]">
                POS Sync
              </span>
            )}
          </div>
          <p className="text-xs text-[#6A4B42] leading-relaxed">
            Pushes online/table QR orders directly to Petpooja Billing &amp; KOT (`save_order`) and syncs status callbacks back to customer profiles.
          </p>
        </button>
      </div>

      {/* Petpooja Credentials & Webhook Configuration */}
      <div className="rounded-2xl border border-[#8C5214]/20 bg-[#F5DFC2]/45 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#45030D]" />
            <h3 className="text-sm font-bold text-[#2B0E12]">
              Petpooja Middleware Credentials &amp; Sync
            </h3>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              configured
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {configured ? (
              <>
                <CheckCircle2 className="w-3 h-3" />
                Keys Configured
              </>
            ) : (
              <>
                <AlertTriangle className="w-3 h-3" />
                Needs Petpooja Keys
              </>
            )}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <div>
            <label className="block font-semibold text-[#8C5214] mb-1">Environment</label>
            <select
              value={environment}
              onChange={(e) =>
                setEnvironment(e.target.value as 'sandbox' | 'production')
              }
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs"
            >
              <option value="sandbox">Sandbox / Staging</option>
              <option value="production">Production Live POS</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block font-semibold text-[#8C5214] mb-1">
              Petpooja API Base URL
            </label>
            <input
              type="url"
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              placeholder="https://api.petpooja.com/V1"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#8C5214] mb-1">
              restID (Menu Sharing Code)
            </label>
            <input
              type="text"
              value={restID}
              onChange={(e) => setRestID(e.target.value)}
              placeholder="e.g. PP12345XYZ"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#8C5214] mb-1">app_key</label>
            <input
              type="text"
              value={appKey}
              onChange={(e) => setAppKey(e.target.value)}
              placeholder="Partner App Key"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#8C5214] mb-1">app_secret</label>
            <input
              type="password"
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              placeholder="Enter app_secret"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-[#8C5214] mb-1">access_token</label>
            <input
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Enter access_token"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#8C5214] mb-1">
              Webhook Secret
            </label>
            <input
              type="text"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#8C5214]/20 bg-white p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8C5214]">
              Petpooja Status Callback Webhook URL
            </span>
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="inline-flex items-center gap-1 rounded-full bg-[#F5DFC2] px-2.5 py-1 text-[11px] font-semibold text-[#2B0E12]"
            >
              {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              Copy URL
            </button>
          </div>
          <p className="font-mono text-[11px] text-[#6A4B42] break-all">{webhookUrl}</p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#2B0E12] cursor-pointer">
          <input
            type="checkbox"
            checked={muteRing}
            onChange={(e) => setMuteRing(e.target.checked)}
          />
          Mute built-in `/kot` browser ring sound while Petpooja POS is active
        </label>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#8C5214]/15">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSettings()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Petpooja Config
          </button>

          <button
            type="button"
            disabled={testing || !configured}
            onClick={() => handleAction('test_connection')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#45030D]/30 bg-white px-4 py-2 text-xs font-semibold text-[#45030D] hover:bg-[#F5DFC2] disabled:opacity-50"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Test Connection
          </button>

          <button
            type="button"
            disabled={syncingMenu || !configured}
            onClick={() => handleAction('sync_menu')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/30 bg-white px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] disabled:opacity-50"
          >
            {syncingMenu ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Sync Menu from Petpooja
          </button>
        </div>
      </div>
    </section>
  );
}
