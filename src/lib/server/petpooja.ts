import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase/admin';
import { CafeOrder, MenuItem, OrderStatus, PetpoojaConfig } from '@/types';

const DEFAULT_SANDBOX_URL = 'https://api.petpooja.com/V1';

export function getDefaultPetpoojaConfig(): PetpoojaConfig {
  return {
    enabled: false,
    environment: 'sandbox',
    apiBaseUrl: process.env.PETPOOJA_API_BASE_URL || DEFAULT_SANDBOX_URL,
    restID: process.env.PETPOOJA_REST_ID || '',
    appKey: process.env.PETPOOJA_APP_KEY || '',
    appSecret: process.env.PETPOOJA_APP_SECRET || '',
    accessToken: process.env.PETPOOJA_ACCESS_TOKEN || '',
    webhookSecret:
      process.env.PETPOOJA_WEBHOOK_SECRET || crypto.randomBytes(16).toString('hex'),
    muteNativeKotRingWhenPetpooja: false,
    updatedAt: new Date().toISOString(),
  };
}

export async function getPetpoojaConfig(): Promise<PetpoojaConfig> {
  const db = getAdminDb();
  const snap = await db.collection('integrations').doc('petpooja').get();
  const defaults = getDefaultPetpoojaConfig();
  if (!snap.exists) {
    return defaults;
  }
  return {
    ...defaults,
    ...(snap.data() as Partial<PetpoojaConfig>),
  };
}

export function maskSecret(secret: string): string {
  if (!secret) return '';
  if (secret.length <= 6) return '••••••';
  return `${'•'.repeat(Math.min(10, secret.length - 4))}${secret.slice(-4)}`;
}

export function isPetpoojaConfigured(cfg: PetpoojaConfig): boolean {
  return Boolean(
    cfg.apiBaseUrl?.trim() &&
      cfg.restID?.trim() &&
      cfg.appKey?.trim() &&
      cfg.appSecret?.trim() &&
      cfg.accessToken?.trim()
  );
}

export interface PetpoojaPushResult {
  ok: boolean;
  petpoojaOrderId?: string;
  error?: string;
  raw?: unknown;
}

export async function pushOrderToPetpooja(
  order: CafeOrder,
  config: PetpoojaConfig,
  menuItemMap?: Map<string, MenuItem>
): Promise<PetpoojaPushResult> {
  if (!isPetpoojaConfigured(config)) {
    return {
      ok: false,
      error: 'Petpooja credentials (restID, app_key, app_secret, access_token) are incomplete.',
    };
  }

  const baseUrl = config.apiBaseUrl.replace(/\/+$/, '');
  const nowDate = new Date(order.createdAt || Date.now());
  const dateStr = nowDate.toISOString().slice(0, 10);
  const timeStr = nowDate.toISOString().slice(11, 19);

  const itemsPayload = order.items
    .filter((i) => !i.cancelled)
    .map((line) => {
      const catalogItem = menuItemMap?.get(line.menuItemId);
      const addons = (line.selectedCustomizations || []).map((c) => {
        const matchedOpt = catalogItem?.customizations
          ?.flatMap((g) => g.options)
          .find((o) => o.id === c.optionId);
        return {
          id: matchedOpt?.petpoojaAddonId || c.optionId,
          name: c.optionLabel,
          group_name: c.groupName,
          price: String(c.priceDelta),
          quantity: String(line.quantity),
        };
      });

      return {
        id: catalogItem?.petpoojaItemId || line.menuItemId,
        name: line.name,
        quantity: String(line.quantity),
        price: String(line.unitPrice),
        final_price: String(line.lineTotal),
        variation_id: catalogItem?.petpoojaVariationId || '',
        item_notes: line.notes || '',
        AddonItem: addons,
      };
    });

  const payload = {
    app_key: config.appKey,
    app_secret: config.appSecret,
    access_token: config.accessToken,
    restID: config.restID,
    customer_details: {
      name: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
    },
    order_details: {
      orderID: order.orderNumber,
      clientorderID: order.id,
      preorder_date: dateStr,
      preorder_time: timeStr,
      advanced_order: 'N',
      order_type: order.orderType === 'dine_in' ? 'D' : 'P',
      table_no: order.orderType === 'dine_in' ? order.tableNumber || '' : '',
      subtotal: String(order.subtotal),
      tax_total: String(order.taxAmount),
      service_charge: String(order.serviceChargeAmount),
      packing_charge: String(order.packagingChargeAmount),
      total: String(order.totalAmount),
      order_notes: order.notes || '',
      items: itemsPayload,
    },
  };

  try {
    const res = await fetch(`${baseUrl}/save_order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'access-token': config.accessToken,
        app_key: config.appKey,
        app_secret: config.appSecret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const successFlag =
      res.ok &&
      (data.success === '1' ||
        data.success === 1 ||
        data.success === true ||
        String(data.status || '').toLowerCase() === 'success' ||
        !data.error);

    if (!successFlag) {
      return {
        ok: false,
        error: String(
          data.message || data.error || `Petpooja API responded with HTTP ${res.status}`
        ),
        raw: data,
      };
    }

    return {
      ok: true,
      petpoojaOrderId: String(
        data.petpooja_order_id || data.orderID || data.order_id || order.orderNumber
      ),
      raw: data,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Petpooja network error: ${err.message}`
          : 'Unable to reach Petpooja API.',
    };
  }
}

export async function fetchPetpoojaMenu(config: PetpoojaConfig): Promise<{
  ok: boolean;
  data?: Record<string, unknown>;
  error?: string;
}> {
  if (!isPetpoojaConfigured(config)) {
    return {
      ok: false,
      error: 'Petpooja credentials (restID, app_key, app_secret, access_token) are incomplete.',
    };
  }

  const baseUrl = config.apiBaseUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/mapped_restaurant_menus`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'access-token': config.accessToken,
        app_key: config.appKey,
        app_secret: config.appSecret,
      },
      body: JSON.stringify({
        restID: config.restID,
      }),
      signal: AbortSignal.timeout(12000),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error: String(data.message || data.error || `HTTP ${res.status}`),
      };
    }
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Petpooja menu API.',
    };
  }
}

export function mapPetpoojaStatusToOrderStatus(rawStatus: unknown): OrderStatus | null {
  const val = String(rawStatus ?? '').trim().toLowerCase();
  if (!val) return null;

  if (['1', 'accepted', 'accept', 'confirmed'].includes(val)) return 'Accepted';
  if (['4', 'preparing', 'in_kitchen', 'cooking', 'kot_generated'].includes(val)) {
    return 'Preparing';
  }
  if (['food ready', 'food_ready', 'ready', '6'].includes(val)) return 'Ready';
  if (['5', '10', 'completed', 'dispatched', 'delivered', 'settled'].includes(val)) {
    return 'Completed';
  }
  if (['2', '3', '-1', 'rejected', 'cancelled', 'canceled'].includes(val)) {
    return 'Cancelled';
  }
  return null;
}
