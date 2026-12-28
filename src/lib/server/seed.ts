import { getAdminDb } from '@/lib/firebase/admin';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';

let seedPromise: Promise<void> | null = null;

export async function ensureCatalogSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const db = getAdminDb();
      const settingsRef = db.collection('cafe_settings').doc('main');
      const settingsSnap = await settingsRef.get();

      if (!settingsSnap.exists) {
        await settingsRef.set(DEFAULT_CAFE_SETTINGS);
      }
    } catch (error) {
      seedPromise = null;
      throw error;
    }
  })();

  return seedPromise;
}
