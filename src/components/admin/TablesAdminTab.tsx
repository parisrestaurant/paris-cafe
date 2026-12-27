'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { useDialog } from '@/components/ConfirmDialog';
import { BrandMark } from '@/components/BrandMark';
import { SkeletonBox } from '@/components/PageSkeletons';
import { CafeTable } from '@/types';

export function TablesAdminTab() {
  const { getToken } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useDialog();

  const [tables, setTables] = useState<CafeTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableNumber, setTableNumber] = useState('');
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewTable, setPreviewTable] = useState<CafeTable | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/admin/tables', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!active) return;
        if (res.ok) {
          setTables(data.tables || []);
        } else {
          showToast(data.error || 'Could not load tables', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [getToken, showToast]);

  const getTableUrl = (tbl: CafeTable) => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    return `${base}/menu?table=${tbl.qrCodeToken}`;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableNumber.trim()) return;
    setCreating(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/tables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tableNumber: tableNumber.trim(),
          label: label.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add table');

      setTables((prev) =>
        [...prev, data.table as CafeTable].sort((a, b) =>
          a.tableNumber.localeCompare(b.tableNumber, undefined, {
            numeric: true,
            sensitivity: 'base',
          })
        )
      );
      setTableNumber('');
      setLabel('');
      setPreviewTable(data.table as CafeTable);
      showToast(`Table "${data.table.tableNumber}" created with unique QR code`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create table', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (tbl: CafeTable) => {
    setBusyId(tbl.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/tables', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: tbl.id, isActive: !tbl.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update table');
      setTables((prev) => prev.map((t) => (t.id === tbl.id ? data.table : t)));
      showToast(
        `Table "${tbl.tableNumber}" ${data.table.isActive ? 'activated' : 'disabled'}`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegenerate = async (tbl: CafeTable) => {
    const ok = await confirm({
      title: 'Regenerate Table QR?',
      message: `Regenerate QR code for "${tbl.tableNumber}"? Any previously printed QR sticker for this table will stop working immediately.`,
      confirmLabel: 'Regenerate',
      tone: 'danger',
    });
    if (!ok) return;
    setBusyId(tbl.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/tables', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: tbl.id, regenerateCode: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to regenerate QR');
      setTables((prev) => prev.map((t) => (t.id === tbl.id ? data.table : t)));
      if (previewTable?.id === tbl.id) {
        setPreviewTable(data.table);
      }
      showToast(`New unique QR generated for "${tbl.tableNumber}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to regenerate', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (tbl: CafeTable) => {
    const ok = await confirm({
      title: 'Delete Table?',
      message: `Delete "${tbl.tableNumber}" and invalidate its QR code?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    setBusyId(tbl.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/tables?id=${encodeURIComponent(tbl.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to delete table');
      }
      setTables((prev) => prev.filter((t) => t.id !== tbl.id));
      if (previewTable?.id === tbl.id) setPreviewTable(null);
      showToast(`Table "${tbl.tableNumber}" deleted`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyUrl = async (tbl: CafeTable) => {
    try {
      await navigator.clipboard.writeText(getTableUrl(tbl));
      setCopiedId(tbl.id);
      showToast(`Copied QR link for ${tbl.tableNumber}`, 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  const handleDownloadSticker = async (tbl: CafeTable) => {
    try {
      const qrDataUrl = await QRCode.toDataURL(getTableUrl(tbl), {
        width: 560,
        margin: 2,
        color: { dark: '#2B0E12', light: '#FCF5EB' },
      });

      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Cream & Maroon branded table sticker
      ctx.fillStyle = '#FCF5EB';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#45030D';
      ctx.lineWidth = 12;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

      ctx.fillStyle = '#45030D';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('PARIS CAFÉ', canvas.width / 2, 110);

      ctx.fillStyle = '#8C5214';
      ctx.font = '600 20px sans-serif';
      ctx.fillText('MADIKERI · SCAN TO ORDER', canvas.width / 2, 150);

      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 100, 185, 520, 520);

        ctx.fillStyle = '#2B0E12';
        ctx.font = 'bold 54px Georgia, serif';
        ctx.fillText(tbl.tableNumber, canvas.width / 2, 775);

        if (tbl.label) {
          ctx.fillStyle = '#6A4B42';
          ctx.font = '26px sans-serif';
          ctx.fillText(tbl.label, canvas.width / 2, 820);
        }

        ctx.fillStyle = '#8C5214';
        ctx.font = '18px monospace';
        ctx.fillText(`Code: ${tbl.qrCodeToken}`, canvas.width / 2, 868);

        const link = document.createElement('a');
        link.download = `paris-cafe-${tbl.tableNumber.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      };
      img.src = qrDataUrl;
    } catch {
      showToast('Failed to generate PNG sticker', 'error');
    }
  };

  const handlePrintSticker = async (tbl: CafeTable) => {
    try {
      const qrDataUrl = await QRCode.toDataURL(getTableUrl(tbl), {
        width: 480,
        margin: 2,
        color: { dark: '#2B0E12', light: '#FCF5EB' },
      });
      const printWin = window.open('', '_blank', 'width=520,height=720');
      if (!printWin) {
        showToast('Please allow pop-ups to print table sticker', 'error');
        return;
      }
      printWin.document.write(`
        <!doctype html>
        <html>
          <head>
            <title>Paris Cafe - ${tbl.tableNumber} QR Sticker</title>
            <style>
              body { margin: 0; font-family: system-ui, -apple-system, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; background: #fff; }
              .card { width: 340px; padding: 28px 24px; border: 4px solid #45030D; border-radius: 20px; background: #FCF5EB; text-align: center; color: #2B0E12; }
              .brand { font-family: Georgia, serif; font-size: 26px; font-weight: bold; letter-spacing: 0.14em; color: #45030D; margin: 0; }
              .sub { font-size: 11px; letter-spacing: 0.18em; color: #8C5214; margin: 6px 0 18px; text-transform: uppercase; font-weight: 600; }
              img { width: 240px; height: 240px; display: block; margin: 0 auto 16px; border-radius: 12px; }
              .tbl { font-family: Georgia, serif; font-size: 30px; font-weight: bold; margin: 0; }
              .lbl { font-size: 13px; color: #6A4B42; margin: 4px 0 0; }
              .code { font-family: monospace; font-size: 11px; color: #8C5214; margin-top: 12px; }
              @media print { body { min-height: auto; padding: 16px; } }
            </style>
          </head>
          <body>
            <div class="card">
              <p class="brand">PARIS CAFÉ</p>
              <p class="sub">Madikeri · Scan Menu &amp; Order</p>
              <img src="${qrDataUrl}" alt="Table QR" />
              <p class="tbl">${tbl.tableNumber}</p>
              ${tbl.label ? `<p class="lbl">${tbl.label}</p>` : ''}
              <p class="code">${tbl.qrCodeToken}</p>
            </div>
            <script>window.onload = () => { setTimeout(() => window.print(), 150); };</script>
          </body>
        </html>
      `);
      printWin.document.close();
    } catch {
      showToast('Failed to prepare printable sticker', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Table Form */}
      <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
              Tables &amp; Anti-Tamper QR Codes
            </h2>
            <p className="text-xs sm:text-sm text-[#6A4B42] mt-0.5">
              Each table receives a unique, non-guessable code so URLs cannot be tampered with (e.g. changing tbl1 to tbl2). Print and stick the generated QR on each table.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
          <div>
            <label
              htmlFor="new-table-number"
              className="block text-xs font-semibold uppercase tracking-wider text-[#8C5214] mb-1"
            >
              Table Number / Name
            </label>
            <input
              id="new-table-number"
              type="text"
              required
              maxLength={30}
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="e.g. Table 1, Table 2, Patio A"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="new-table-label"
              className="block text-xs font-semibold uppercase tracking-wider text-[#8C5214] mb-1"
            >
              Seating Area (Optional)
            </label>
            <input
              id="new-table-label"
              type="text"
              maxLength={60}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Window Booth, Garden"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm text-[#2B0E12] focus:border-[#45030D] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#45030D] px-5 py-2.5 text-sm font-semibold text-[#FCF5EB] hover:bg-[#320209] disabled:opacity-50"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add Table &amp; QR
          </button>
        </form>
      </div>

      {/* Table QR Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 space-y-3"
            >
              <SkeletonBox className="h-5 w-32" />
              <SkeletonBox className="h-36 w-full rounded-xl" />
              <SkeletonBox className="h-9 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : tables.length === 0 ? (
        <div className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-10 text-center space-y-2">
          <QrCode className="w-9 h-9 text-[#8C5214] mx-auto" />
          <p className="font-display text-2xl font-semibold text-[#2B0E12]">No tables configured yet</p>
          <p className="text-sm text-[#6A4B42]">
            Add your first cafe table above to generate its unique anti-tamper QR sticker.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tables.map((tbl) => (
            <div
              key={tbl.id}
              className="rounded-2xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPreviewTable(tbl)}
                    className="rounded-xl border border-[#8C5214]/20 bg-white p-1.5 shrink-0 hover:border-[#45030D]"
                    title="Click to enlarge & print QR"
                  >
                    <QRCodeSVG value={getTableUrl(tbl)} size={64} bgColor="#ffffff" fgColor="#2B0E12" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-2xl font-semibold text-[#2B0E12] truncate">
                        {tbl.tableNumber}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          tbl.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {tbl.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    {tbl.label && (
                      <p className="text-xs text-[#6A4B42] truncate">{tbl.label}</p>
                    )}
                    <p className="text-[11px] font-mono text-[#8C5214] truncate mt-0.5">
                      {tbl.qrCodeToken}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#8C5214]/12">
                <button
                  type="button"
                  onClick={() => setPreviewTable(tbl)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#45030D] px-3 py-1.5 text-[11px] font-semibold text-[#FCF5EB] hover:bg-[#320209]"
                >
                  <QrCode className="w-3 h-3" />
                  QR Sticker
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadSticker(tbl)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
                >
                  <Download className="w-3 h-3" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyUrl(tbl)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#2B0E12] hover:bg-[#F5DFC2]"
                >
                  {copiedId === tbl.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  Link
                </button>
                <button
                  type="button"
                  disabled={busyId === tbl.id}
                  onClick={() => handleRegenerate(tbl)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#6A4B42] hover:text-[#45030D]"
                  title="Regenerate QR code token"
                >
                  <RefreshCw className="w-3 h-3" />
                  New Code
                </button>
                <button
                  type="button"
                  disabled={busyId === tbl.id}
                  onClick={() => handleToggleActive(tbl)}
                  className="inline-flex items-center rounded-full border border-[#8C5214]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#6A4B42] hover:text-[#2B0E12]"
                >
                  {tbl.isActive ? 'Pause' : 'Enable'}
                </button>
                <button
                  type="button"
                  disabled={busyId === tbl.id}
                  onClick={() => handleDelete(tbl)}
                  className="ml-auto inline-flex items-center rounded-full p-1.5 text-[#6A4B42] hover:text-red-600"
                  title="Delete table"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Printable Sticker Modal */}
      {previewTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B0E12]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#8C5214]/25 bg-[#FCF5EB] p-6 shadow-2xl space-y-5 text-center relative">
            <button
              type="button"
              onClick={() => setPreviewTable(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#6A4B42] hover:bg-[#F5DFC2]"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center gap-1 pt-2">
              <BrandMark variant="mark-light" className="w-10 h-10" />
              <p className="font-display text-2xl font-semibold tracking-widest text-[#45030D] uppercase">
                Paris Café
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8C5214]">
                Scan to View Menu &amp; Order
              </p>
            </div>

            <div className="mx-auto inline-block rounded-2xl border-2 border-[#45030D]/20 bg-white p-4">
              <QRCodeSVG
                value={getTableUrl(previewTable)}
                size={210}
                bgColor="#ffffff"
                fgColor="#2B0E12"
              />
            </div>

            <div>
              <h3 className="font-display text-3xl font-bold text-[#2B0E12]">
                {previewTable.tableNumber}
              </h3>
              {previewTable.label && (
                <p className="text-xs text-[#6A4B42] mt-0.5">{previewTable.label}</p>
              )}
              <p className="text-[11px] font-mono text-[#8C5214] mt-1">
                Token: {previewTable.qrCodeToken}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleDownloadSticker(previewTable)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-4 py-2.5 text-xs font-semibold text-[#FCF5EB] hover:bg-[#320209]"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => handlePrintSticker(previewTable)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#45030D]/30 bg-[#F5DFC2] px-4 py-2.5 text-xs font-semibold text-[#2B0E12] hover:bg-[#EAD0AE]"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Card
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
