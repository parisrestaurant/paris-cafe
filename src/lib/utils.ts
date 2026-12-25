import { CafeOrder, CafeSettings, LoyaltyReward } from '@/types';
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

/**
 * Resolves the active stamp-card threshold and reward item using the Admin-configured
 * `defaultRewardThreshold` as the canonical threshold before falling back to reward tiers.
 */
export function resolveStampRewardRule(
  settings?: Partial<CafeSettings> | null,
  rewards: LoyaltyReward[] = []
): { threshold: number; rewardLabel: string; primaryReward?: LoyaltyReward } {
  const activeRewards = rewards
    .filter((r) => r.isActive)
    .sort((a, b) => a.requiredStamps - b.requiredStamps);
  const primaryReward = activeRewards[0];
  const configuredThreshold = Number(settings?.defaultRewardThreshold || 0);
  const threshold =
    configuredThreshold > 0
      ? configuredThreshold
      : primaryReward?.requiredStamps || 10;
  const rewardLabel =
    settings?.defaultRewardItem?.trim() ||
    primaryReward?.rewardItemName ||
    'Complimentary Signature Beverage';

  return { threshold, rewardLabel, primaryReward };
}

export function isAdminRole(role?: string | null): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function formatTime12h(hhmm: string): string {
  const [rawH, rawM] = (hhmm || '00:00').split(':').map((n) => parseInt(n, 10));
  const h = Number.isFinite(rawH) ? ((rawH % 24) + 24) % 24 : 0;
  const m = Number.isFinite(rawM) ? Math.min(59, Math.max(0, rawM)) : 0;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatOperatingHoursRange(openTime: string, closeTime: string): string {
  return `${formatTime12h(openTime || '08:30')} – ${formatTime12h(closeTime || '22:30')}`;
}

export function to12hParts(hhmm: string): { hour: number; minute: number; period: 'AM' | 'PM' } {
  const [rawH, rawM] = (hhmm || '00:00').split(':').map((n) => parseInt(n, 10));
  const h24 = Number.isFinite(rawH) ? ((rawH % 24) + 24) % 24 : 0;
  const minute = Number.isFinite(rawM) ? Math.min(59, Math.max(0, rawM)) : 0;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour, minute, period };
}

export function from12hParts(hour: number, minute: number, period: 'AM' | 'PM'): string {
  const h12 = Math.min(12, Math.max(1, hour));
  const m = Math.min(59, Math.max(0, minute));
  let h24 = h12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
