'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  HardDrive,
  Loader2,
  RefreshCw,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { useDialog } from '@/components/ConfirmDialog';
import { SkeletonBox } from '@/components/PageSkeletons';
import { StorageAssetItem } from '@/types';

interface SafeR2Response {
  configured: boolean;
  config: {
    accountId: string;
    accessKeyId: string;
    hasSecretAccessKey: boolean;
    secretAccessKeyMasked: string;
    bucketName: string;
    publicUrl: string;
    fallbackToFirebase: boolean;
    updatedAt?: string;
  };
  listing?: {
    configured: boolean;
    assets: StorageAssetItem[];
    totalBytes: number;
    orphanCount: number;
    orphanBytes: number;
  } | null;
  listingError?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function R2StorageManagerCard() {
  const { getToken } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useDialog();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [purging, setPurging] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [configured, setConfigured] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [hasSecret, setHasSecret] = useState(false);
  const [bucketName, setBucketName] = useState('');
  const [publicUrl, setPublicUrl] = useState('');
  const [fallbackToFirebase, setFallbackToFirebase] = useState(true);

  const [showAssets, setShowAssets] = useState(false);
  const [listing, setListing] = useState<SafeR2Response['listing']>(null);
  const [listingError, setListingError] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const loadStorage = useCallback(
    async (withAssets = false) => {
      try {
        const token = await getToken();
        if (!token) return;
        const res = await fetch(
          `/api/admin/storage${withAssets ? '?includeAssets=1' : ''}`,
          { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = (await res.json()) as SafeR2Response;
        setConfigured(data.configured);
        setAccountId(data.config.accountId || '');
        setAccessKeyId(data.config.accessKeyId || '');
        setHasSecret(data.config.hasSecretAccessKey);
        setSecretAccessKey(data.config.secretAccessKeyMasked || '');
        setBucketName(data.config.bucketName || '');
        setPublicUrl(data.config.publicUrl || '');
        setFallbackToFirebase(data.config.fallbackToFirebase);
        if (withAssets) {
          setListing(data.listing || null);
          setListingError(data.listingError || '');
        }
      } finally {
        setLoading(false);
        setScanning(false);
      }
    },
    [getToken]
  );

  useEffect(() => {
    loadStorage(false);
  }, [loadStorage]);

  const handleSave = async () => {
    setSaving(true);
    setTestResult(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch('/api/admin/storage', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          accountId,
          accessKeyId,
          secretAccessKey: secretAccessKey.includes('••••') ? undefined : secretAccessKey,
          bucketName,
          publicUrl,
          fallbackToFirebase,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save R2 configuration');
      setConfigured(Boolean(data.configured));
      setHasSecret(Boolean(data.config?.hasSecretAccessKey));
      if (data.config?.secretAccessKeyMasked) {
        setSecretAccessKey(data.config.secretAccessKeyMasked);
      }
      showToast('Cloudflare R2 storage configuration saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch('/api/admin/storage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'test_connection',
          overrideConfig: {
            accountId,
            accessKeyId,
            secretAccessKey,
            bucketName,
            publicUrl,
          },
        }),
      });
      const data = await res.json();
      setTestResult({ ok: Boolean(data.ok), message: data.message || data.error || 'Done' });
      showToast(data.message || data.error, data.ok ? 'success' : 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Connection test failed', 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleScanAssets = async () => {
    setShowAssets(true);
    setScanning(true);
    await loadStorage(true);
  };

  const handlePurgeOrphans = async (includeRecent = false) => {
    const ok = await confirm({
      title: 'Purge Unused R2 Images?',
      message: includeRecent
        ? 'Delete ALL unused images in R2 (including files uploaded within the last 10 minutes)?'
        : 'Delete all unused orphaned images in R2 older than 10 minutes?',
      confirmLabel: 'Purge Images',
      tone: 'danger',
    });
    if (!ok) return;
    setPurging(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch('/api/admin/storage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'purge_orphans', includeRecent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Purge failed');
      showToast(data.message || 'Orphan cleanup finished', 'success');
      await loadStorage(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Purge failed', 'error');
    } finally {
      setPurging(false);
    }
  };

  const handleDeleteAsset = async (asset: StorageAssetItem) => {
    const ok = await confirm({
      title: 'Delete R2 Asset?',
      message: `Delete "${asset.key}" permanently from Cloudflare R2?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletingKey(asset.key);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required');
      const res = await fetch('/api/admin/storage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'delete_asset',
          key: asset.key,
          url: asset.url,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showToast(data.message || 'Deleted asset', 'success');
      await loadStorage(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeletingKey(null);
    }
  };

  if (loading) {
    return (
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <SkeletonBox className="h-6 w-60" />
        <div className="grid gap-3 sm:grid-cols-2">
          <SkeletonBox className="h-11 w-full rounded-xl" />
          <SkeletonBox className="h-11 w-full rounded-xl" />
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#8C5214]/15 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-[#45030D]" />
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Cloudflare R2 Media Storage &amp; Cleanup
            </h2>
          </div>
          <p className="text-xs text-[#6A4B42]">
            Stores menu &amp; hero images on Cloudflare R2 with automatic cleanup when images are replaced, cancelled, or deleted.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            configured
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              : 'bg-amber-100 text-amber-900 border border-amber-200'
          }`}
        >
          {configured ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              R2 Connected
            </>
          ) : (
            <>
              <HardDrive className="w-3.5 h-3.5" />
              {fallbackToFirebase ? 'Firebase Fallback Active' : 'R2 Setup Required'}
            </>
          )}
        </span>
      </div>

      {/* Credentials Form */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
        <div>
          <label className="block font-semibold text-[#8C5214] mb-1">
            Cloudflare Account ID
          </label>
          <input
            type="text"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            placeholder="32-char Cloudflare Account ID"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#8C5214] mb-1">
            R2 Bucket Name
          </label>
          <input
            type="text"
            value={bucketName}
            onChange={(e) => setBucketName(e.target.value)}
            placeholder="e.g. paris-cafe-media"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#8C5214] mb-1">
            Public Bucket / Custom CDN URL
          </label>
          <input
            type="url"
            value={publicUrl}
            onChange={(e) => setPublicUrl(e.target.value)}
            placeholder="https://pub-xxxx.r2.dev"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#8C5214] mb-1">
            R2 Access Key ID
          </label>
          <input
            type="text"
            value={accessKeyId}
            onChange={(e) => setAccessKeyId(e.target.value)}
            placeholder="R2 S3 Access Key ID"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 font-mono text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block font-semibold text-[#8C5214] mb-1">
            R2 Secret Access Key {hasSecret ? '(saved — leave masked to keep)' : ''}
          </label>
          <input
            type="password"
            value={secretAccessKey}
            onChange={(e) => setSecretAccessKey(e.target.value)}
            placeholder="Paste R2 Secret Access Key"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 font-mono text-xs"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-[#2B0E12]">
        <input
          type="checkbox"
          checked={fallbackToFirebase}
          onChange={(e) => setFallbackToFirebase(e.target.checked)}
        />
        <span>
          Fallback to Firebase Storage if R2 credentials are not set yet
        </span>
      </label>

      {testResult && (
        <div
          className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
            testResult.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{testResult.message}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save R2 Config
        </button>

        <button
          type="button"
          disabled={testing}
          onClick={handleTest}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/30 bg-white px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] disabled:opacity-50"
        >
          {testing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Check className="w-3.5 h-3.5 text-[#45030D]" />
          )}
          Test R2 Connection
        </button>

        <button
          type="button"
          disabled={scanning || !configured}
          onClick={handleScanAssets}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#45030D]/25 bg-[#F5DFC2] px-4 py-2 text-xs font-semibold text-[#45030D] hover:bg-[#EAD0AE] disabled:opacity-50"
        >
          {scanning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          {showAssets ? 'Refresh R2 Media' : 'Inspect R2 Media & Orphans'}
        </button>
      </div>

      {/* R2 Media Browser & Orphan Cleanup */}
      {showAssets && (
        <div className="rounded-2xl border border-[#8C5214]/20 bg-white/80 p-4 space-y-4">
          {scanning ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <SkeletonBox className="h-24 w-full rounded-xl" />
              <SkeletonBox className="h-24 w-full rounded-xl" />
              <SkeletonBox className="h-24 w-full rounded-xl" />
            </div>
          ) : listingError ? (
            <p className="text-xs text-red-700">{listingError}</p>
          ) : !listing || !listing.configured ? (
            <p className="text-xs text-[#6A4B42]">
              Save valid Cloudflare R2 credentials first to inspect stored files.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-[#F5DFC2] px-3 py-1 font-semibold text-[#2B0E12]">
                    {listing.assets.length} files ({formatBytes(listing.totalBytes)})
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 font-semibold ${
                      listing.orphanCount > 0
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {listing.orphanCount} unused ({formatBytes(listing.orphanBytes)})
                  </span>
                </div>

                {listing.orphanCount > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={purging}
                      onClick={() => handlePurgeOrphans(false)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-3.5 py-1.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50"
                    >
                      {purging ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Purge Stale Orphans
                    </button>
                    <button
                      type="button"
                      disabled={purging}
                      onClick={() => handlePurgeOrphans(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      Purge All Unused
                    </button>
                  </div>
                )}
              </div>

              {listing.assets.length === 0 ? (
                <p className="text-xs text-[#6A4B42] py-4 text-center">
                  No uploaded menu or branding images in this R2 bucket yet.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 max-h-[380px] overflow-y-auto pr-1">
                  {listing.assets.map((asset) => (
                    <div
                      key={asset.key}
                      className="flex gap-2.5 rounded-xl border border-[#8C5214]/15 bg-[#FCF5EB] p-2.5 text-xs"
                    >
                      <img
                        src={asset.url}
                        alt={asset.key}
                        className="h-14 w-14 rounded-lg object-cover bg-[#EAD0AE] shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-mono text-[10px] font-semibold text-[#2B0E12] truncate">
                          {asset.key}
                        </p>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] text-[#6A4B42]">
                            {formatBytes(asset.size)}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              asset.inUse
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {asset.inUse ? 'In Use' : 'Unused'}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#6A4B42] truncate">
                          {asset.inUse ? asset.usedBy.join(', ') : 'Safe to delete'}
                        </p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(asset.url);
                              setCopiedKey(asset.key);
                              setTimeout(() => setCopiedKey(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#45030D] hover:underline"
                          >
                            {copiedKey === asset.key ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedKey === asset.key ? 'Copied' : 'URL'}
                          </button>
                          {!asset.inUse && (
                            <button
                              type="button"
                              disabled={deletingKey === asset.key}
                              onClick={() => handleDeleteAsset(asset)}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 hover:underline disabled:opacity-50"
                            >
                              {deletingKey === asset.key ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
