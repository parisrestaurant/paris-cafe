import { getAdminDb } from '@/lib/firebase/admin';
import {
  DEFAULT_CAFE_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_REWARDS,
} from '@/lib/seed-data';

let seedPromise: Promise<void> | null = null;

export async function ensureCatalogSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const db = getAdminDb();
      const settingsRef = db.collection('cafe_settings').doc('main');
      const settingsSnap = await settingsRef.get();

      if (!settingsSnap.exists) {
        const batch = db.batch();
        batch.set(settingsRef, DEFAULT_CAFE_SETTINGS);

        for (const cat of DEFAULT_CATEGORIES) {
          batch.set(db.collection('menu_categories').doc(cat.id), cat);
        }
        for (const item of DEFAULT_MENU_ITEMS) {
          batch.set(db.collection('menu_items').doc(item.id), item);
        }
        for (const reward of DEFAULT_REWARDS) {
          batch.set(db.collection('rewards').doc(reward.id), reward);
        }

        await batch.commit();
      }
    } catch (error) {
      // Reset promise on failure so subsequent requests can retry
      seedPromise = null;
      throw error;
    }
  })();

  return seedPromise;
}
