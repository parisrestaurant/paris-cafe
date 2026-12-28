import {
  CafeOrder,
  CafeSettings,
  KotTicket,
  PrinterSettings,
  PrintJob,
  PrintStatus,
} from '@/types';
import {
  buildBillHtml,
  buildEscPosBytes,
  buildKotHtml,
  buildTestHtml,
  formatBillPlainText,
  formatKotPlainText,
  formatTestPlainText,
  resolvePrinterSettings,
  uint8ToBase64,
} from './receiptFormatter';

export interface PrintableReceiptPayload {
  id: string;
  type: PrintJob['type'];
  referenceId: string;
  orderNumber: string;
  html: string;
  plainText: string;
  printer: PrinterSettings;
  isReprint?: boolean;
}

interface NativePrinterWindow extends Window {
  ParisCafePrinter?: {
    print: (payloadJson: string) => boolean | Promise<boolean>;
    getStatus?: () => string;
  };
  AndroidPrinter?: {
    printEscPos?: (base64: string) => boolean;
    printText?: (text: string) => boolean;
  };
  ReactNativeWebView?: {
    postMessage: (message: string) => void;
  };
}

let currentStatus: PrintStatus = 'ready';
let lastError: string | undefined;
const recentJobs: PrintJob[] = [];
const jobPayloads = new Map<string, PrintableReceiptPayload>();
const recentDedupKeys = new Map<string, number>();
const listeners = new Set<() => void>();

let queueChain: Promise<unknown> = Promise.resolve();
const DEDUP_WINDOW_MS = 3500;

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribePrintState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPrinterStatus(): {
  status: PrintStatus;
  error?: string;
  jobs: PrintJob[];
} {
  return {
    status: currentStatus,
    error: lastError,
    jobs: [...recentJobs],
  };
}

function setStatus(status: PrintStatus, error?: string) {
  currentStatus = status;
  lastError = error;
  notify();
}

function recordJob(job: PrintJob) {
  const idx = recentJobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) {
    recentJobs[idx] = job;
  } else {
    recentJobs.unshift(job);
    if (recentJobs.length > 25) recentJobs.pop();
  }
  notify();
}

function generateJobId(): string {
  return `pj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function printViaIsolatedIframe(html: string): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser printing is only available on the client.');
  }

  return new Promise<void>((resolve, reject) => {
    const FRAME_ID = 'paris-cafe-print-frame';
    let iframe = document.getElementById(FRAME_ID) as HTMLIFrameElement | null;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = FRAME_ID;
      iframe.setAttribute('aria-hidden', 'true');
      // Keep non-zero dimensions and full opacity off-screen so Edge/Chrome never render a blank preview
      iframe.style.position = 'fixed';
      iframe.style.left = '-10000px';
      iframe.style.top = '0';
      iframe.style.width = '80mm';
      iframe.style.height = '200mm';
      iframe.style.border = '0';
      iframe.style.background = '#ffffff';
      iframe.style.pointerEvents = 'none';
      document.body.appendChild(iframe);
    }

    const win = iframe.contentWindow;
    const doc = iframe.contentDocument || win?.document;
    if (!win || !doc) {
      reject(new Error('Could not access print frame.'));
      return;
    }

    try {
      doc.open();
      doc.write(html);
      doc.close();
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to write receipt HTML.'));
      return;
    }

    let fired = false;
    const triggerPrint = () => {
      if (fired) return;
      fired = true;
      try {
        win.focus();
        win.print();
        resolve();
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Browser print failed.'));
      }
    };

    const imgs = Array.from(doc.images || []);
    if (imgs.length === 0) {
      window.setTimeout(() => {
        win.requestAnimationFrame(() => triggerPrint());
      }, 150);
      return;
    }

    let pending = imgs.length;
    const onImgDone = () => {
      pending -= 1;
      if (pending <= 0) {
        window.setTimeout(() => triggerPrint(), 80);
      }
    };

    imgs.forEach((img) => {
      if (img.complete) {
        onImgDone();
      } else {
        img.addEventListener('load', onImgDone, { once: true });
        img.addEventListener('error', onImgDone, { once: true });
      }
    });

    // Safety fallback so print dialog always opens even if logo is slow
    window.setTimeout(() => triggerPrint(), 450);
  });
}

async function printViaLocalBridge(
  payload: PrintableReceiptPayload
): Promise<void> {
  const { printer, plainText, type, orderNumber } = payload;
  if (!printer.bridgeUrl?.trim()) {
    throw new Error('Local print bridge URL is not configured.');
  }

  const escPosBytes = buildEscPosBytes(plainText, {
    autoCut: printer.autoCut,
    feedLinesAfter: printer.feedLinesAfter,
    density: printer.printDensity,
  });
  const escPosBase64 = uint8ToBase64(escPosBytes);
  const targetPrinter =
    type === 'kot'
      ? printer.defaultKotPrinter || printer.printerName
      : printer.defaultBillPrinter || printer.printerName;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(printer.bridgeUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: payload.id,
        type,
        orderNumber,
        printerName: targetPrinter,
        paperWidthMm: printer.paperWidthMm,
        charWidth: printer.charWidth,
        autoCut: printer.autoCut,
        feedLinesAfter: printer.feedLinesAfter,
        plainText,
        escPosBase64,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Print bridge responded with HTTP ${res.status}`);
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new Error('Local print bridge timed out (is the bridge running?).');
    }
    throw err instanceof Error ? err : new Error('Printer bridge unreachable.');
  } finally {
    window.clearTimeout(timeout);
  }
}

async function printViaNativeWebView(
  payload: PrintableReceiptPayload
): Promise<void> {
  const win = window as NativePrinterWindow;
  const escPosBytes = buildEscPosBytes(payload.plainText, {
    autoCut: payload.printer.autoCut,
    feedLinesAfter: payload.printer.feedLinesAfter,
    density: payload.printer.printDensity,
  });
  const escPosBase64 = uint8ToBase64(escPosBytes);

  if (win.ParisCafePrinter?.print) {
    const ok = await win.ParisCafePrinter.print(
      JSON.stringify({
        jobId: payload.id,
        type: payload.type,
        orderNumber: payload.orderNumber,
        paperWidthMm: payload.printer.paperWidthMm,
        plainText: payload.plainText,
        escPosBase64,
        autoCut: payload.printer.autoCut,
      })
    );
    if (ok === false) throw new Error('Native printer rejected the job.');
    return;
  }

  if (win.AndroidPrinter?.printEscPos) {
    const ok = win.AndroidPrinter.printEscPos(escPosBase64);
    if (!ok) throw new Error('Android printer returned failure.');
    return;
  }

  if (win.AndroidPrinter?.printText) {
    const ok = win.AndroidPrinter.printText(payload.plainText);
    if (!ok) throw new Error('Android text printer returned failure.');
    return;
  }

  if (win.ReactNativeWebView?.postMessage) {
    win.ReactNativeWebView.postMessage(
      JSON.stringify({
        action: 'PRINT_RECEIPT',
        jobId: payload.id,
        type: payload.type,
        orderNumber: payload.orderNumber,
        plainText: payload.plainText,
        escPosBase64,
        paperWidthMm: payload.printer.paperWidthMm,
        autoCut: payload.printer.autoCut,
      })
    );
    return;
  }

  throw new Error(
    'No native WebView print bridge detected. Switch Connection Type to Browser Print or Local Bridge.'
  );
}

async function dispatchPrint(payload: PrintableReceiptPayload): Promise<void> {
  const mode = payload.printer.connectionType;
  if (mode === 'local_bridge') {
    await printViaLocalBridge(payload);
    return;
  }
  if (mode === 'native_webview') {
    await printViaNativeWebView(payload);
    return;
  }
  if (mode === 'qz_tray') {
    throw new Error(
      'QZ Tray requires installing the QZ Tray desktop service & signing cert. Use Local Bridge or Browser Print for now.'
    );
  }
  await printViaIsolatedIframe(payload.html);
}

export async function printReceipt(
  payload: PrintableReceiptPayload
): Promise<PrintJob> {
  const dedupKey = `${payload.type}:${payload.referenceId}`;
  const now = Date.now();
  const prevTs = recentDedupKeys.get(dedupKey);
  if (!payload.isReprint && prevTs && now - prevTs < DEDUP_WINDOW_MS) {
    const existing = recentJobs.find(
      (j) => j.type === payload.type && j.referenceId === payload.referenceId
    );
    if (existing) return existing;
  }
  recentDedupKeys.set(dedupKey, now);

  const job: PrintJob = {
    id: payload.id,
    type: payload.type,
    referenceId: payload.referenceId,
    orderNumber: payload.orderNumber,
    attempts: 1,
    isReprint: Boolean(payload.isReprint),
    status: 'connecting',
    createdAt: new Date().toISOString(),
  };

  jobPayloads.set(job.id, payload);
  recordJob(job);
  setStatus('connecting');

  const run = async (): Promise<PrintJob> => {
    try {
      job.status = 'printing';
      recordJob({ ...job });
      setStatus('printing');

      await dispatchPrint(payload);

      job.status = 'printed';
      job.completedAt = new Date().toISOString();
      recordJob({ ...job });
      setStatus('printed');
      return { ...job };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Printing failed.';
      const isUnavailable =
        /unreachable|timed out|no native|not configured|qz tray/i.test(msg);
      job.status = isUnavailable ? 'unavailable' : 'failed';
      job.error = msg;
      recordJob({ ...job });
      setStatus(job.status, msg);
      return { ...job };
    }
  };

  const queued = queueChain.then(run, run);
  queueChain = queued.catch(() => {});
  return queued;
}

export async function retryPrintJob(jobId: string): Promise<PrintJob | null> {
  const payload = jobPayloads.get(jobId);
  if (!payload) return null;
  const existing = recentJobs.find((j) => j.id === jobId);
  const attempts = (existing?.attempts || 0) + 1;
  const retriedPayload: PrintableReceiptPayload = {
    ...payload,
    isReprint: true,
  };
  const job = await printReceipt(retriedPayload);
  job.attempts = attempts;
  recordJob(job);
  return job;
}

export async function testPrinterConnection(
  settings?: Partial<CafeSettings> | null,
  overridePrinter?: PrinterSettings
): Promise<{ ok: boolean; status: PrintStatus; message: string }> {
  const printer = overridePrinter || resolvePrinterSettings(settings);
  if (typeof window === 'undefined') {
    return { ok: false, status: 'unavailable', message: 'Client-only check.' };
  }

  if (printer.connectionType === 'browser_iframe') {
    setStatus('ready');
    return {
      ok: true,
      status: 'ready',
      message: 'Browser print engine ready (uses isolated thermal iframe).',
    };
  }

  if (printer.connectionType === 'native_webview') {
    const win = window as NativePrinterWindow;
    const found = Boolean(
      win.ParisCafePrinter?.print ||
        win.AndroidPrinter?.printEscPos ||
        win.AndroidPrinter?.printText ||
        win.ReactNativeWebView?.postMessage
    );
    setStatus(found ? 'ready' : 'unavailable');
    return {
      ok: found,
      status: found ? 'ready' : 'unavailable',
      message: found
        ? 'Native WebView print bridge detected.'
        : 'No native WebView print bridge found in this browser.',
    };
  }

  if (printer.connectionType === 'local_bridge') {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3000);
      const res = await fetch(printer.bridgeUrl.trim(), {
        method: 'HEAD',
        signal: controller.signal,
      }).catch(() => null);
      window.clearTimeout(timer);
      if (res) {
        setStatus('ready');
        return {
          ok: true,
          status: 'ready',
          message: `Reachable at ${printer.bridgeUrl}`,
        };
      }
      setStatus('unavailable', 'Bridge unreachable');
      return {
        ok: false,
        status: 'unavailable',
        message: `Cannot reach ${printer.bridgeUrl}`,
      };
    } catch {
      setStatus('unavailable', 'Bridge unreachable');
      return {
        ok: false,
        status: 'unavailable',
        message: `Cannot reach ${printer.bridgeUrl}`,
      };
    }
  }

  setStatus('unavailable', 'QZ Tray not initialized');
  return {
    ok: false,
    status: 'unavailable',
    message: 'QZ Tray desktop service is not connected.',
  };
}

export async function printKOT(
  ticket: KotTicket,
  settings: CafeSettings,
  options?: { isReprint?: boolean; printer?: PrinterSettings }
): Promise<PrintJob> {
  const printer = options?.printer || resolvePrinterSettings(settings);
  return printReceipt({
    id: generateJobId(),
    type: 'kot',
    referenceId: ticket.orderId || ticket.orderNumber,
    orderNumber: ticket.orderNumber,
    html: buildKotHtml(ticket, settings, printer),
    plainText: formatKotPlainText(ticket, settings, printer),
    printer,
    isReprint: options?.isReprint,
  });
}

export async function printBill(
  order: CafeOrder,
  settings: CafeSettings,
  options?: { isReprint?: boolean; printer?: PrinterSettings }
): Promise<PrintJob> {
  const printer = options?.printer || resolvePrinterSettings(settings);
  return printReceipt({
    id: generateJobId(),
    type: 'bill',
    referenceId: order.id || order.orderNumber,
    orderNumber: order.orderNumber,
    html: buildBillHtml(order, settings, printer),
    plainText: formatBillPlainText(order, settings, printer),
    printer,
    isReprint: options?.isReprint,
  });
}

export async function testPrint(
  settings: CafeSettings,
  overridePrinter?: PrinterSettings
): Promise<PrintJob> {
  const printer = overridePrinter || resolvePrinterSettings(settings);
  return printReceipt({
    id: generateJobId(),
    type: 'test',
    referenceId: `test-${Date.now()}`,
    orderNumber: 'TEST',
    html: buildTestHtml(settings, printer),
    plainText: formatTestPlainText(settings, printer),
    printer,
    isReprint: true,
  });
}
