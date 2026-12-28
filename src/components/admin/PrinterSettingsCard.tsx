'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import {
  CafeSettings,
  PrintDensity,
  PrinterConnectionType,
  PrinterSettings,
  PrintStatus,
} from '@/types';
import { resolvePrinterSettings } from '@/lib/printing/receiptFormatter';
import {
  getPrinterStatus,
  subscribePrintState,
  testPrint,
  testPrinterConnection,
} from '@/lib/printing/printService';
import { useToast } from '@/components/Toast';

interface PrinterSettingsCardProps {
  settings: CafeSettings;
  onChange: (next: PrinterSettings) => void;
}

export function PrinterSettingsCard({
  settings,
  onChange,
}: PrinterSettingsCardProps) {
  const { showToast } = useToast();
  const printer = resolvePrinterSettings(settings);

  const [printStatus, setPrintStatus] = useState<PrintStatus>(
    () => getPrinterStatus().status
  );
  const [testingConn, setTestingConn] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);

  useEffect(() => {
    return subscribePrintState(() => {
      setPrintStatus(getPrinterStatus().status);
    });
  }, []);

  const update = (patch: Partial<PrinterSettings>) => {
    onChange({ ...printer, ...patch });
  };

  const handlePaperWidthChange = (paperWidthMm: 58 | 80) => {
    update({
      paperWidthMm,
      charWidth: paperWidthMm === 80 ? 48 : 32,
    });
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const res = await testPrinterConnection(settings, printer);
      showToast(res.message, res.ok ? 'success' : 'error');
    } finally {
      setTestingConn(false);
    }
  };

  const handleTestPrint = async () => {
    setTestingPrint(true);
    try {
      const job = await testPrint(settings, printer);
      if (job.status === 'printed') {
        showToast('Test ticket sent to printer', 'success');
      } else {
        showToast(job.error || 'Test print failed', 'error');
      }
    } finally {
      setTestingPrint(false);
    }
  };

  const statusTone =
    printStatus === 'printed' || printStatus === 'ready'
      ? 'bg-emerald-100 text-emerald-800'
      : printStatus === 'printing' || printStatus === 'connecting'
      ? 'bg-amber-100 text-amber-900'
      : 'bg-red-100 text-red-800';

  return (
    <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12] flex items-center gap-2">
            <Printer className="w-5 h-5 text-[#45030D]" />
            Thermal Printer &amp; One-Tap Printing
          </h2>
          <p className="text-xs text-[#6A4B42] mt-0.5">
            Content-driven thermal layout (no A4 padding or browser URLs) for 58mm &amp; 80mm rolls.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${statusTone}`}
        >
          {printStatus === 'printed' || printStatus === 'ready' ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : printStatus === 'unavailable' || printStatus === 'failed' ? (
            <WifiOff className="w-3.5 h-3.5" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          )}
          {printStatus}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Printer Name
          </label>
          <input
            type="text"
            value={printer.printerName}
            onChange={(e) => update({ printerName: e.target.value })}
            placeholder="Paris Cafe Thermal"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Connection Type
          </label>
          <select
            value={printer.connectionType}
            onChange={(e) =>
              update({ connectionType: e.target.value as PrinterConnectionType })
            }
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          >
            <option value="browser_iframe">Browser Print (Isolated Thermal)</option>
            <option value="local_bridge">Local Print Bridge (Silent ESC/POS)</option>
            <option value="native_webview">Native / WebView Bridge (Silent)</option>
            <option value="qz_tray">QZ Tray (Desktop Agent)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Paper Width
          </label>
          <div className="grid grid-cols-2 gap-2">
            {([58, 80] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => handlePaperWidthChange(w)}
                className={`rounded-xl border py-2 text-xs font-bold transition-colors ${
                  printer.paperWidthMm === w
                    ? 'border-[#45030D] bg-[#45030D] text-[#FCF5EB]'
                    : 'border-[#8C5214]/25 bg-white text-[#2B0E12] hover:bg-[#F5DFC2]'
                }`}
              >
                {w}mm Roll
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Characters Per Line
          </label>
          <input
            type="number"
            min={24}
            max={64}
            value={printer.charWidth}
            onChange={(e) => update({ charWidth: Number(e.target.value) })}
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          />
          <p className="text-[10px] text-[#6A4B42] mt-0.5">
            Default: 32 (58mm) · 48 (80mm)
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Print Density
          </label>
          <select
            value={printer.printDensity}
            onChange={(e) => update({ printDensity: e.target.value as PrintDensity })}
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          >
            <option value="light">Light</option>
            <option value="normal">Normal</option>
            <option value="dark">Dark (Bold Thermal)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Feed Lines After Print (0–8)
          </label>
          <input
            type="number"
            min={0}
            max={8}
            value={printer.feedLinesAfter}
            onChange={(e) => update({ feedLinesAfter: Number(e.target.value) })}
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Default KOT Printer
          </label>
          <input
            type="text"
            value={printer.defaultKotPrinter}
            onChange={(e) => update({ defaultKotPrinter: e.target.value })}
            placeholder="Kitchen Thermal"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#8C5214] mb-1">
            Default Billing Printer
          </label>
          <input
            type="text"
            value={printer.defaultBillPrinter}
            onChange={(e) => update({ defaultBillPrinter: e.target.value })}
            placeholder="Counter Thermal"
            className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 text-sm text-[#2B0E12]"
          />
        </div>

        {printer.connectionType === 'local_bridge' && (
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-[#8C5214] mb-1">
              Local ESC/POS Bridge URL
            </label>
            <input
              type="url"
              value={printer.bridgeUrl}
              onChange={(e) => update({ bridgeUrl: e.target.value })}
              placeholder="http://127.0.0.1:9100/print"
              className="w-full rounded-xl border border-[#8C5214]/25 bg-white px-3 py-2 font-mono text-xs text-[#2B0E12]"
            />
          </div>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-center gap-2 rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/45 px-3.5 py-2.5 text-xs font-semibold text-[#2B0E12]">
          <input
            type="checkbox"
            checked={printer.autoCut}
            onChange={(e) => update({ autoCut: e.target.checked })}
          />
          Auto-Cut Paper
        </label>
        <label className="flex items-center gap-2 rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/45 px-3.5 py-2.5 text-xs font-semibold text-[#2B0E12]">
          <input
            type="checkbox"
            checked={printer.logoEnabled}
            onChange={(e) => update({ logoEnabled: e.target.checked })}
          />
          Show Logo
        </label>
        <label className="flex items-center gap-2 rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/45 px-3.5 py-2.5 text-xs font-semibold text-[#2B0E12]">
          <input
            type="checkbox"
            checked={printer.showCustomerPhoneOnKot}
            onChange={(e) => update({ showCustomerPhoneOnKot: e.target.checked })}
          />
          Phone on KOT
        </label>
        <label className="flex items-center gap-2 rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/45 px-3.5 py-2.5 text-xs font-semibold text-[#2B0E12]">
          <input
            type="checkbox"
            checked={printer.autoPrintKotOnAccept}
            onChange={(e) => update({ autoPrintKotOnAccept: e.target.checked })}
          />
          Auto-Print on Accept
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={testingConn}
          onClick={handleTestConnection}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#8C5214]/25 bg-white px-4 py-2 text-xs font-semibold text-[#2B0E12] hover:bg-[#F5DFC2] disabled:opacity-60"
        >
          {testingConn ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5 text-[#45030D]" />
          )}
          Test Connection
        </button>
        <button
          type="button"
          disabled={testingPrint}
          onClick={handleTestPrint}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2 text-xs font-semibold text-[#FCF5EB] hover:bg-[#2B0E12] disabled:opacity-60"
        >
          {testingPrint ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Printer className="w-3.5 h-3.5" />
          )}
          Test Print
        </button>
        <span className="text-[11px] text-[#6A4B42]">
          Click <strong>Save All Changes</strong> below to persist printer settings.
        </span>
      </div>
    </section>
  );
}
