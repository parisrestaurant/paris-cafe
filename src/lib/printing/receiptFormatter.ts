import {
  CafeOrder,
  CafeSettings,
  KotTicket,
  PrinterSettings,
} from '@/types';
import { formatTimeIST, formatDateTimeIST } from '@/lib/timezone';
import { formatINR } from '@/lib/utils';

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  printerName: 'Paris Cafe Thermal',
  connectionType: 'browser_iframe',
  paperWidthMm: 58,
  charWidth: 32,
  printDensity: 'normal',
  autoCut: true,
  feedLinesAfter: 2,
  logoEnabled: true,
  showCustomerPhoneOnKot: false,
  bridgeUrl: 'http://127.0.0.1:9100/print',
  defaultKotPrinter: '',
  defaultBillPrinter: '',
  autoPrintKotOnAccept: false,
};

export function resolvePrinterSettings(
  settings?: Partial<CafeSettings> | null
): PrinterSettings {
  const raw = settings?.printerSettings;
  const paperWidthMm: 58 | 80 = raw?.paperWidthMm === 80 ? 80 : 58;
  const defaultChars = paperWidthMm === 80 ? 48 : 32;
  const charWidth =
    typeof raw?.charWidth === 'number' && raw.charWidth >= 24 && raw.charWidth <= 64
      ? Math.round(raw.charWidth)
      : defaultChars;

  return {
    ...DEFAULT_PRINTER_SETTINGS,
    ...raw,
    paperWidthMm,
    charWidth,
    feedLinesAfter:
      typeof raw?.feedLinesAfter === 'number'
        ? Math.max(0, Math.min(8, Math.round(raw.feedLinesAfter)))
        : DEFAULT_PRINTER_SETTINGS.feedLinesAfter,
  };
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hr(width: number, char = '-'): string {
  return char.repeat(Math.max(16, width));
}

function centerText(text: string, width: number): string {
  const clean = text.trim();
  if (clean.length >= width) return clean;
  const pad = Math.floor((width - clean.length) / 2);
  return ' '.repeat(pad) + clean;
}

function wrapText(text: string, width: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      if (word.length <= width) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += width) {
          lines.push(word.slice(i, i + width));
        }
      }
    } else if (current.length + 1 + word.length <= width) {
      current += ' ' + word;
    } else {
      lines.push(current);
      if (word.length <= width) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += width) {
          const chunk = word.slice(i, i + width);
          if (i + width < word.length) lines.push(chunk);
          else current = chunk;
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function twoCol(left: string, right: string, width: number): string {
  const r = right.trim();
  const maxLeft = Math.max(8, width - r.length - 1);
  const wrapped = wrapText(left, maxLeft);
  if (wrapped.length === 0) return r.padStart(width);
  const first =
    wrapped[0].padEnd(maxLeft, ' ') + ' ' + r;
  const rest = wrapped.slice(1);
  return [first, ...rest].join('\n');
}

function formatMoneyPlain(amount: number): string {
  const n = Number(amount || 0);
  const rounded = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return `Rs.${rounded}`;
}

export function formatKotPlainText(
  ticket: KotTicket,
  settings: CafeSettings,
  printer: PrinterSettings
): string {
  const w = printer.charWidth;
  const lines: string[] = [];
  const activeItems = ticket.items.filter((i) => !i.cancelled);

  lines.push(centerText((settings.businessName || 'PARIS CAFE').toUpperCase(), w));
  lines.push(centerText('KITCHEN ORDER TICKET', w));
  lines.push(hr(w, '='));
  lines.push(centerText(`ORDER: ${ticket.orderNumber}`, w));
  lines.push(centerText(formatTimeIST(ticket.createdAt), w));
  lines.push(hr(w));

  const orderTypeLabel =
    ticket.orderType === 'dine_in'
      ? `DINE-IN${ticket.tableNumber ? ` · ${ticket.tableNumber}` : ''}`
      : ticket.orderType === 'takeaway'
      ? 'TAKEAWAY'
      : String(ticket.orderType).toUpperCase();

  lines.push(`TYPE : ${orderTypeLabel}`);
  if (ticket.customerName) lines.push(`GUEST: ${ticket.customerName}`);
  if (printer.showCustomerPhoneOnKot && ticket.customerPhone) {
    lines.push(`PHONE: ${ticket.customerPhone}`);
  }
  lines.push(hr(w));
  lines.push(twoCol('ITEM', 'QTY', w));
  lines.push(hr(w));

  activeItems.forEach((item, idx) => {
    const vegTag = item.isVeg ? '(V)' : '(NV)';
    const label = `${idx + 1}. ${item.name} ${vegTag}`;
    lines.push(twoCol(label, `x${item.quantity}`, w));

    if (item.selectedCustomizations && item.selectedCustomizations.length > 0) {
      const custStr = item.selectedCustomizations
        .map((c) => c.optionLabel)
        .join(', ');
      wrapText(`  + ${custStr}`, w).forEach((l) => lines.push(l));
    }
    if (item.notes) {
      wrapText(`  * ${item.notes}`, w).forEach((l) => lines.push(l));
    }
  });

  if (ticket.notes) {
    lines.push(hr(w));
    lines.push('SPECIAL INSTRUCTIONS:');
    wrapText(ticket.notes, w).forEach((l) => lines.push(l));
  }

  lines.push(hr(w));
  lines.push(centerText('END OF KOT', w));
  lines.push(centerText('A Product By Aurex', w));
  return lines.join('\n');
}

export function formatBillPlainText(
  order: CafeOrder,
  settings: CafeSettings,
  printer: PrinterSettings
): string {
  const w = printer.charWidth;
  const lines: string[] = [];
  const activeItems = order.items.filter((i) => !i.cancelled);

  lines.push(centerText((settings.businessName || 'PARIS CAFE').toUpperCase(), w));
  if (settings.address) {
    wrapText(settings.address, w).forEach((l) => lines.push(centerText(l, w)));
  }
  if (settings.phone) {
    lines.push(centerText(`Ph: ${settings.phone}`, w));
  }
  lines.push(hr(w, '='));
  lines.push(`INVOICE: ${order.orderNumber}`);
  lines.push(`DATE   : ${formatDateTimeIST(order.createdAt)}`);
  const orderTypeLabel =
    order.orderType === 'dine_in'
      ? `DINE-IN${order.tableNumber ? ` (${order.tableNumber})` : ''}`
      : 'TAKEAWAY';
  lines.push(`TYPE   : ${orderTypeLabel}`);
  if (order.customerName) lines.push(`GUEST  : ${order.customerName}`);
  lines.push(hr(w));
  lines.push(twoCol('ITEM / QTY', 'AMOUNT', w));
  lines.push(hr(w));

  activeItems.forEach((item) => {
    const lineTotal = item.lineTotal ?? item.unitPrice * item.quantity;
    const label = `${item.quantity}x ${item.name}`;
    lines.push(twoCol(label, formatMoneyPlain(lineTotal), w));
    if (item.selectedCustomizations?.length) {
      const cust = item.selectedCustomizations.map((c) => c.optionLabel).join(', ');
      wrapText(`  + ${cust}`, w).forEach((l) => lines.push(l));
    }
  });

  lines.push(hr(w));
  lines.push(twoCol('Subtotal', formatMoneyPlain(order.subtotal), w));
  if ((order.discountAmount || 0) > 0) {
    lines.push(twoCol('Discount', `-${formatMoneyPlain(order.discountAmount || 0)}`, w));
  }
  if (order.taxAmount > 0) {
    lines.push(
      twoCol(`GST (${order.taxPercentage ?? settings.taxPercentage}%)`, formatMoneyPlain(order.taxAmount), w)
    );
  }
  if (order.serviceChargeAmount > 0) {
    lines.push(
      twoCol(
        `Service (${order.serviceChargePercentage ?? settings.serviceChargePercentage}%)`,
        formatMoneyPlain(order.serviceChargeAmount),
        w
      )
    );
  }
  if (order.packagingChargeAmount > 0) {
    lines.push(twoCol('Packaging', formatMoneyPlain(order.packagingChargeAmount), w));
  }
  lines.push(hr(w, '='));
  lines.push(twoCol('GRAND TOTAL', formatMoneyPlain(order.totalAmount), w));
  lines.push(hr(w, '='));
  lines.push(`STATUS : ${order.status.toUpperCase()}`);
  lines.push(
    `PAYMENT: ${(order.paymentStatus || 'unpaid').toUpperCase()}${
      order.paymentMethod ? ` (${order.paymentMethod.toUpperCase()})` : ''
    }`
  );
  lines.push('');
  lines.push(centerText('Thank you for visiting!', w));
  lines.push(centerText('A Product By Aurex', w));
  return lines.join('\n');
}

export function formatTestPlainText(
  settings: CafeSettings,
  printer: PrinterSettings
): string {
  const w = printer.charWidth;
  return [
    centerText((settings.businessName || 'PARIS CAFE').toUpperCase(), w),
    centerText('PRINTER TEST TICKET', w),
    hr(w, '='),
    `Printer : ${printer.printerName}`,
    `Mode    : ${printer.connectionType}`,
    `Width   : ${printer.paperWidthMm}mm (${w} chars)`,
    `AutoCut : ${printer.autoCut ? 'YES' : 'NO'}`,
    `Feed    : ${printer.feedLinesAfter} lines`,
    `Time    : ${formatDateTimeIST(new Date().toISOString())}`,
    hr(w),
    centerText('12345678901234567890', w),
    centerText('Alignment OK', w),
    hr(w),
    centerText('A Product By Aurex', w),
  ].join('\n');
}

/**
 * Generates standard ESC/POS binary bytes for direct thermal printers
 * (QZ Tray, local HTTP print bridge, or Android/WebView native bridge).
 */
export function buildEscPosBytes(
  plainText: string,
  options: { autoCut: boolean; feedLinesAfter: number; density?: PrinterSettings['printDensity'] }
): Uint8Array {
  const encoder = new TextEncoder();
  const body = encoder.encode(plainText + '\n');

  const init = [0x1b, 0x40]; // ESC @ initialize
  const densityCmd =
    options.density === 'dark'
      ? [0x1b, 0x45, 0x01] // ESC E 1 emphasized
      : [0x1b, 0x45, 0x00];
  const feedCmd = [0x1b, 0x64, Math.max(0, Math.min(8, options.feedLinesAfter))]; // ESC d n
  const cutCmd = options.autoCut ? [0x1d, 0x56, 0x42, 0x00] : []; // GS V B 0 partial cut

  const totalLen = init.length + densityCmd.length + body.length + feedCmd.length + cutCmd.length;
  const out = new Uint8Array(totalLen);
  let offset = 0;
  out.set(init, offset);
  offset += init.length;
  out.set(densityCmd, offset);
  offset += densityCmd.length;
  out.set(body, offset);
  offset += body.length;
  out.set(feedCmd, offset);
  offset += feedCmd.length;
  if (cutCmd.length) out.set(cutCmd, offset);
  return out;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
}

function estimateHeightMm(lineCount: number, printer: PrinterSettings): number {
  const logoMm = printer.logoEnabled ? 11 : 0;
  const feedMm = printer.feedLinesAfter * 4.2;
  const bodyMm = lineCount * 4.4;
  return Math.max(48, Math.ceil(logoMm + bodyMm + feedMm + 10));
}

function wrapReceiptShellHtml(
  innerHtml: string,
  title: string,
  printer: PrinterSettings,
  estimatedLines: number
): string {
  const widthMm = printer.paperWidthMm;
  const heightMm = estimateHeightMm(estimatedLines, printer);
  const baseFontPx = widthMm === 80 ? 12 : 10.5;
  const feedPadMm = Math.max(1, printer.feedLinesAfter * 2.2);
  const weight = printer.printDensity === 'dark' ? 700 : 500;

  const baseTag =
    typeof window !== 'undefined' && window.location?.origin
      ? `<base href="${escapeHtml(window.location.origin)}/" />`
      : '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
${baseTag}
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: ${widthMm}mm ${heightMm}mm;
    margin: 0mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: ${widthMm}mm;
    background: #fff;
    color: #000;
    font-family: "JetBrains Mono", "Courier New", Courier, monospace;
    font-size: ${baseFontPx}px;
    font-weight: ${weight};
    line-height: 1.3;
  }
  .receipt {
    width: 100%;
    padding: 2mm 2.2mm ${feedPadMm}mm 2.2mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .center { text-align: center; }
  .bold { font-weight: 800; }
  .title { font-size: ${baseFontPx + 3}px; font-weight: 800; letter-spacing: 0.4px; margin: 0; }
  .order-no { font-size: ${baseFontPx + 6}px; font-weight: 800; margin: 2px 0; letter-spacing: 0.6px; }
  .sub { font-size: ${baseFontPx - 1}px; margin: 1px 0; }
  .divider { border-top: 1px dashed #000; margin: 4px 0; }
  .divider-double { border-top: 2px solid #000; margin: 4px 0; }
  .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; margin: 2px 0; }
  .row-left { flex: 1; min-width: 0; word-break: break-word; }
  .row-right { flex-shrink: 0; white-space: nowrap; text-align: right; }
  .indent { padding-left: 8px; font-size: ${baseFontPx - 1}px; }
  .meta p { margin: 1px 0; font-size: ${baseFontPx - 0.5}px; }
  .logo { display: block; width: 10mm; height: 10mm; margin: 0 auto 2px auto; filter: grayscale(100%) contrast(200%); }
  .brand-footer { text-align: center; font-size: ${baseFontPx - 1.5}px; margin-top: 3px; letter-spacing: 0.3px; }
</style>
</head>
<body>
  <div class="receipt">
    ${innerHtml}
  </div>
</body>
</html>`;
}

export function buildKotHtml(
  ticket: KotTicket,
  settings: CafeSettings,
  printer: PrinterSettings
): string {
  const activeItems = ticket.items.filter((i) => !i.cancelled);
  const orderTypeLabel =
    ticket.orderType === 'dine_in'
      ? `DINE-IN${ticket.tableNumber ? ` · ${ticket.tableNumber}` : ''}`
      : 'TAKEAWAY';

  const itemsHtml = activeItems
    .map((item, idx) => {
      const cust =
        item.selectedCustomizations?.length > 0
          ? `<div class="indent">+ ${escapeHtml(
              item.selectedCustomizations.map((c) => c.optionLabel).join(', ')
            )}</div>`
          : '';
      const note = item.notes
        ? `<div class="indent">Note: ${escapeHtml(item.notes)}</div>`
        : '';
      return `<div>
        <div class="row bold">
          <span class="row-left">${idx + 1}. ${escapeHtml(item.name)} ${
        item.isVeg ? '(V)' : '(NV)'
      }</span>
          <span class="row-right">x${item.quantity}</span>
        </div>
        ${cust}${note}
      </div>`;
    })
    .join('');

  const logoHtml = printer.logoEnabled
    ? `<img src="/Logo/logo-mark-light.svg" alt="" class="logo" />`
    : '';

  const phoneHtml =
    printer.showCustomerPhoneOnKot && ticket.customerPhone
      ? `<p><strong>Phone:</strong> ${escapeHtml(ticket.customerPhone)}</p>`
      : '';

  const noteBlock = ticket.notes
    ? `<div class="divider"></div>
       <div class="sub bold">SPECIAL INSTRUCTIONS:</div>
       <div class="sub">${escapeHtml(ticket.notes)}</div>`
    : '';

  const inner = `
    <div class="center">
      ${logoHtml}
      <p class="title">${escapeHtml((settings.businessName || 'PARIS CAFE').toUpperCase())}</p>
      <p class="sub">KITCHEN ORDER TICKET</p>
      <div class="divider-double"></div>
      <p class="order-no">${escapeHtml(ticket.orderNumber)}</p>
      <p class="sub bold">${escapeHtml(orderTypeLabel)}</p>
      <p class="sub">${escapeHtml(formatTimeIST(ticket.createdAt))}</p>
    </div>
    <div class="divider"></div>
    <div class="meta">
      ${ticket.customerName ? `<p><strong>Guest:</strong> ${escapeHtml(ticket.customerName)}</p>` : ''}
      ${phoneHtml}
    </div>
    <div class="divider"></div>
    <div class="row bold sub">
      <span class="row-left">ITEM</span>
      <span class="row-right">QTY</span>
    </div>
    <div class="divider"></div>
    ${itemsHtml}
    ${noteBlock}
    <div class="divider"></div>
    <p class="center bold sub">END OF KOT</p>
    <p class="brand-footer">A Product By Aurex</p>
  `;

  const estLines = 12 + activeItems.length * 2 + (ticket.notes ? 3 : 0);
  return wrapReceiptShellHtml(inner, `KOT ${ticket.orderNumber}`, printer, estLines);
}

export function buildBillHtml(
  order: CafeOrder,
  settings: CafeSettings,
  printer: PrinterSettings
): string {
  const activeItems = order.items.filter((i) => !i.cancelled);
  const orderTypeLabel =
    order.orderType === 'dine_in'
      ? `DINE-IN${order.tableNumber ? ` (${order.tableNumber})` : ''}`
      : 'TAKEAWAY';

  const itemsHtml = activeItems
    .map((item) => {
      const lineTotal = item.lineTotal ?? item.unitPrice * item.quantity;
      const cust =
        item.selectedCustomizations?.length > 0
          ? `<div class="indent">+ ${escapeHtml(
              item.selectedCustomizations.map((c) => c.optionLabel).join(', ')
            )}</div>`
          : '';
      return `<div>
        <div class="row">
          <span class="row-left"><strong>${item.quantity}x</strong> ${escapeHtml(item.name)}</span>
          <span class="row-right">${escapeHtml(formatINR(lineTotal))}</span>
        </div>
        ${cust}
      </div>`;
    })
    .join('');

  const logoHtml = printer.logoEnabled
    ? `<img src="/Logo/logo-mark-light.svg" alt="" class="logo" />`
    : '';

  const inner = `
    <div class="center">
      ${logoHtml}
      <p class="title">${escapeHtml((settings.businessName || 'PARIS CAFE').toUpperCase())}</p>
      ${settings.address ? `<p class="sub">${escapeHtml(settings.address)}</p>` : ''}
      ${settings.phone ? `<p class="sub">Ph: ${escapeHtml(settings.phone)}</p>` : ''}
    </div>
    <div class="divider-double"></div>
    <div class="meta">
      <p><strong>Invoice:</strong> ${escapeHtml(order.orderNumber)}</p>
      <p><strong>Date:</strong> ${escapeHtml(formatDateTimeIST(order.createdAt))}</p>
      <p><strong>Type:</strong> ${escapeHtml(orderTypeLabel)}</p>
      ${order.customerName ? `<p><strong>Guest:</strong> ${escapeHtml(order.customerName)}</p>` : ''}
    </div>
    <div class="divider"></div>
    <div class="row bold sub">
      <span class="row-left">ITEM</span>
      <span class="row-right">AMT</span>
    </div>
    <div class="divider"></div>
    ${itemsHtml}
    <div class="divider"></div>
    <div class="row sub"><span class="row-left">Subtotal</span><span class="row-right">${escapeHtml(formatINR(order.subtotal))}</span></div>
    ${(order.discountAmount || 0) > 0 ? `<div class="row sub"><span class="row-left">Discount</span><span class="row-right">-${escapeHtml(formatINR(order.discountAmount || 0))}</span></div>` : ''}
    ${order.taxAmount > 0 ? `<div class="row sub"><span class="row-left">GST (${order.taxPercentage ?? settings.taxPercentage}%)</span><span class="row-right">${escapeHtml(formatINR(order.taxAmount))}</span></div>` : ''}
    ${order.serviceChargeAmount > 0 ? `<div class="row sub"><span class="row-left">Service (${order.serviceChargePercentage ?? settings.serviceChargePercentage}%)</span><span class="row-right">${escapeHtml(formatINR(order.serviceChargeAmount))}</span></div>` : ''}
    ${order.packagingChargeAmount > 0 ? `<div class="row sub"><span class="row-left">Packaging</span><span class="row-right">${escapeHtml(formatINR(order.packagingChargeAmount))}</span></div>` : ''}
    <div class="divider-double"></div>
    <div class="row bold"><span class="row-left">GRAND TOTAL</span><span class="row-right">${escapeHtml(formatINR(order.totalAmount))}</span></div>
    <div class="divider-double"></div>
    <p class="sub center">Status: ${escapeHtml(order.status.toUpperCase())} · ${escapeHtml((order.paymentStatus || 'unpaid').toUpperCase())}${order.paymentMethod ? ` (${escapeHtml(order.paymentMethod.toUpperCase())})` : ''}</p>
    <p class="center sub bold" style="margin-top:4px;">Thank you for visiting!</p>
    <p class="brand-footer">A Product By Aurex</p>
  `;

  const estLines = 18 + activeItems.length * 2;
  return wrapReceiptShellHtml(inner, `Bill ${order.orderNumber}`, printer, estLines);
}

export function buildTestHtml(
  settings: CafeSettings,
  printer: PrinterSettings
): string {
  const logoHtml = printer.logoEnabled
    ? `<img src="/Logo/logo-mark-light.svg" alt="" class="logo" />`
    : '';
  const inner = `
    <div class="center">
      ${logoHtml}
      <p class="title">${escapeHtml((settings.businessName || 'PARIS CAFE').toUpperCase())}</p>
      <p class="sub bold">PRINTER TEST TICKET</p>
    </div>
    <div class="divider-double"></div>
    <div class="meta">
      <p><strong>Printer:</strong> ${escapeHtml(printer.printerName)}</p>
      <p><strong>Mode:</strong> ${escapeHtml(printer.connectionType)}</p>
      <p><strong>Paper:</strong> ${printer.paperWidthMm}mm (${printer.charWidth} chars)</p>
      <p><strong>Auto-Cut:</strong> ${printer.autoCut ? 'Enabled' : 'Disabled'}</p>
      <p><strong>Feed Lines:</strong> ${printer.feedLinesAfter}</p>
      <p><strong>Time:</strong> ${escapeHtml(formatDateTimeIST(new Date().toISOString()))}</p>
    </div>
    <div class="divider"></div>
    <p class="center bold sub">Thermal Alignment OK</p>
    <p class="brand-footer">A Product By Aurex</p>
  `;
  return wrapReceiptShellHtml(inner, 'Paris Cafe Test Print', printer, 16);
}
