'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CartItem, MenuItem, SelectedCustomization } from '@/types';
import { useCatalog } from './CatalogContext';

export interface TableSessionInfo {
  tableNumber: string;
  tableLabel: string | null;
  tableToken: string | null;
  verifiedByQr: boolean;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  tableInfo: TableSessionInfo | null;
  tableResolving: boolean;
  tableError: string | null;
  resolveTableCode: (rawScanned: string) => Promise<TableSessionInfo | null>;
  clearTableSelection: () => void;
  addItem: (
    menuItem: MenuItem,
    quantity?: number,
    selectedCustomizations?: SelectedCustomization[],
    notes?: string
  ) => void;
  updateQuantity: (cartLineId: string, quantity: number) => void;
  removeItem: (cartLineId: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = 'paris_cafe_cart_v1';
const TABLE_STORAGE_KEY = 'paris_cafe_table_v1';
const CartContext = createContext<CartContextValue | undefined>(undefined);

function buildCartLineId(
  menuItemId: string,
  customizations: SelectedCustomization[],
  notes?: string
): string {
  const customKey = customizations
    .map((c) => `${c.groupId}:${c.optionId}`)
    .sort()
    .join('|');
  return `${menuItemId}__${customKey}__${(notes || '').trim()}`;
}

function extractTableCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsedUrl = new URL(trimmed);
    const param = parsedUrl.searchParams.get('table')?.trim();
    if (param) return param;
  } catch {
    // Not a full URL; treat as direct token or query snippet
    const match = trimmed.match(/[?&]table=([^&#]+)/i);
    if (match?.[1]) return decodeURIComponent(match[1]).trim();
  }
  return trimmed;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { items: liveMenuItems } = useCatalog();
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [tableInfo, setTableInfo] = useState<TableSessionInfo | null>(null);
  const [tableResolving, setTableResolving] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);

  const resolveTableCode = useCallback(async (rawScanned: string): Promise<TableSessionInfo | null> => {
    const code = extractTableCode(rawScanned);
    if (!code) {
      setTableError('Invalid table QR code.');
      return null;
    }

    setTableResolving(true);
    setTableError(null);
    try {
      const res = await fetch(`/api/tables/resolve?code=${encodeURIComponent(code)}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.valid && data.table) {
        const resolved: TableSessionInfo = {
          tableNumber: data.table.tableNumber,
          tableLabel: data.table.label || null,
          tableToken: data.table.qrCodeToken,
          verifiedByQr: true,
        };
        setTableInfo(resolved);
        try {
          localStorage.setItem(TABLE_STORAGE_KEY, JSON.stringify(resolved));
        } catch {
          // ignore
        }
        return resolved;
      }
      setTableError(data.error || 'Scanned table QR code is invalid or inactive.');
      return null;
    } catch {
      setTableError('Could not verify scanned table QR code.');
      return null;
    } finally {
      setTableResolving(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setItems(parsed);
        }
      } catch {
        // ignore corrupted storage
      } finally {
        setHydrated(true);
      }

      // Check for sticked table QR token in URL (?table=<code>) or fall back to stored QR table
      try {
        const url = new URL(window.location.href);
        const qrCode = url.searchParams.get('table')?.trim();
        if (qrCode) {
          url.searchParams.delete('table');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          resolveTableCode(qrCode);
        } else {
          const savedTable = localStorage.getItem(TABLE_STORAGE_KEY);
          if (savedTable) {
            const parsedTable = JSON.parse(savedTable) as TableSessionInfo;
            if (parsedTable?.verifiedByQr && parsedTable?.tableToken && parsedTable?.tableNumber) {
              setTableInfo(parsedTable);
            } else {
              localStorage.removeItem(TABLE_STORAGE_KEY);
            }
          }
        }
      } catch {
        // ignore URL/storage issues
      }
    }, 0);
    return () => clearTimeout(id);
  }, [resolveTableCode]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore quota errors
    }
  }, [items, hydrated]);

  // Keep cart prices/availability synchronized with live menu
  const syncedItems = useMemo(() => {
    if (liveMenuItems.length === 0) return items;
    const liveMap = new Map(liveMenuItems.map((m) => [m.id, m]));
    return items.map((ci) => {
      const fresh = liveMap.get(ci.menuItem.id);
      return fresh ? { ...ci, menuItem: fresh } : ci;
    });
  }, [items, liveMenuItems]);

  const addItem = useCallback(
    (
      menuItem: MenuItem,
      quantity = 1,
      selectedCustomizations: SelectedCustomization[] = [],
      notes = ''
    ) => {
      if (!menuItem.isAvailable || menuItem.isSoldOut) return;
      const cartLineId = buildCartLineId(menuItem.id, selectedCustomizations, notes);

      setItems((prev) => {
        const idx = prev.findIndex((x) => x.cartLineId === cartLineId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            quantity: next[idx].quantity + quantity,
          };
          return next;
        }
        return [
          ...prev,
          {
            cartLineId,
            menuItem,
            quantity,
            selectedCustomizations,
            notes: notes.trim() || undefined,
          },
        ];
      });
    },
    []
  );

  const updateQuantity = useCallback((cartLineId: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) return prev.filter((x) => x.cartLineId !== cartLineId);
      return prev.map((x) => (x.cartLineId === cartLineId ? { ...x, quantity } : x));
    });
  }, []);

  const removeItem = useCallback((cartLineId: string) => {
    setItems((prev) => prev.filter((x) => x.cartLineId !== cartLineId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const clearTableSelection = useCallback(() => {
    setTableInfo(null);
    setTableError(null);
    try {
      localStorage.removeItem(TABLE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const totalItems = useMemo(
    () => syncedItems.reduce((sum, item) => sum + item.quantity, 0),
    [syncedItems]
  );

  const subtotal = useMemo(() => {
    const raw = syncedItems.reduce((sum, item) => {
      const customTotal = item.selectedCustomizations.reduce(
        (s, c) => s + c.priceDelta,
        0
      );
      return sum + (item.menuItem.price + customTotal) * item.quantity;
    }, 0);
    return Math.round(raw * 100) / 100;
  }, [syncedItems]);

  return (
    <CartContext.Provider
      value={{
        items: syncedItems,
        totalItems,
        subtotal,
        tableInfo,
        tableResolving,
        tableError,
        resolveTableCode,
        clearTableSelection,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
