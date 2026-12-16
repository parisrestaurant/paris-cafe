'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getClientDb } from '@/lib/firebase/client';
import {
  DEFAULT_CAFE_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_REWARDS,
} from '@/lib/seed-data';
import { CafeSettings, LoyaltyReward, MenuCategory, MenuItem } from '@/types';

interface CatalogContextValue {
  settings: CafeSettings;
  categories: MenuCategory[];
  items: MenuItem[];
  rewards: LoyaltyReward[];
  loading: boolean;
  refreshCatalog: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue | undefined>(undefined);

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<CafeSettings>(DEFAULT_CAFE_SETTINGS);
  const [categories, setCategories] = useState<MenuCategory[]>(DEFAULT_CATEGORIES);
  const [items, setItems] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [rewards, setRewards] = useState<LoyaltyReward[]>(DEFAULT_REWARDS);
  const [loading, setLoading] = useState(true);

  const refreshCatalog = useCallback(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch('/api/catalog', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
      if (Array.isArray(data.items) && data.items.length > 0) {
        setItems(data.items);
      }
      if (Array.isArray(data.rewards) && data.rewards.length > 0) {
        setRewards(data.rewards);
      }
    } catch {
      // Fallback to live listeners or defaults
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    (async () => {
      try {
        const res = await fetch('/api/catalog', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;
        if (data.settings) setSettings(data.settings);
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
        if (Array.isArray(data.items) && data.items.length > 0) {
          setItems(data.items);
        }
        if (Array.isArray(data.rewards) && data.rewards.length > 0) {
          setRewards(data.rewards);
        }
      } catch {
        // Fallback to live listeners or defaults
      } finally {
        clearTimeout(timer);
        if (active) setLoading(false);
      }
    })();

    const db = getClientDb();
    const unsubSettings = onSnapshot(
      doc(db, 'cafe_settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as CafeSettings);
        }
      },
      () => {}
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'menu_categories'), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setCategories(snap.docs.map((d) => d.data() as MenuCategory));
        }
      },
      () => {}
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'menu_items'), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setItems(snap.docs.map((d) => d.data() as MenuItem));
        }
      },
      () => {}
    );

    const unsubRewards = onSnapshot(
      query(collection(db, 'rewards'), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setRewards(snap.docs.map((d) => d.data() as LoyaltyReward));
        }
      },
      () => {}
    );

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
      unsubSettings();
      unsubCategories();
      unsubItems();
      unsubRewards();
    };
  }, []);

  return (
    <CatalogContext.Provider
      value={{
        settings,
        categories,
        items,
        rewards,
        loading,
        refreshCatalog,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error('useCatalog must be used inside CatalogProvider');
  }
  return ctx;
}
