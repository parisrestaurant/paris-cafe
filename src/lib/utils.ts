import { CafeOrder } from '@/types';
import { formatInTimeZone } from './timezone';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function getDayKey(date: Date = new Date(), timeZone = 'Asia/Kolkata'): string {
  return formatInTimeZone(date, timeZone);
}

export function generateShortCode(prefix: string, length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${result}`;
}

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatElapsedTimer(isoString: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getOrderCancellationSummary(order: CafeOrder) {
  const cancelledItems = (order.items || []).filter((i) => i.cancelled);
  const cancelledToppings: Array<{ itemName: string; optionLabel: string; priceDelta: number }> = [];
  for (const item of order.items || []) {
    if (item.cancelled) continue;
    for (const c of item.cancelledCustomizations || []) {
      cancelledToppings.push({
        itemName: item.name,
        optionLabel: c.optionLabel,
        priceDelta: c.priceDelta,
      });
    }
  }
  const hasPartialCancellation =
    order.status !== 'Cancelled' &&
    (cancelledItems.length > 0 || cancelledToppings.length > 0);

  const partialReasons = (order.statusHistory || [])
    .map((h) => h.reason)
    .filter((r): r is string => Boolean(r && r.startsWith('Cancelled ')));

  return {
    cancelledItems,
    cancelledToppings,
    hasPartialCancellation,
    partialReasons,
  };
}
