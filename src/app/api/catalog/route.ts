import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ensureCatalogSeeded } from '@/lib/server/seed';
import { DEFAULT_CAFE_SETTINGS } from '@/lib/seed-data';
import { CafeSettings, LoyaltyReward, MenuCategory, MenuItem } from '@/types';

export async function GET() {
  await connection();
  try {
    await ensureCatalogSeeded();
    const db = getAdminDb();

    const [settingsSnap, catsSnap, itemsSnap, rewardsSnap] = await Promise.all([
      db.collection('cafe_settings').doc('main').get(),
      db.collection('menu_categories').orderBy('sortOrder', 'asc').get(),
      db.collection('menu_items').orderBy('sortOrder', 'asc').get(),
      db.collection('rewards').orderBy('sortOrder', 'asc').get(),
    ]);

    const settings = settingsSnap.exists
      ? (settingsSnap.data() as CafeSettings)
      : DEFAULT_CAFE_SETTINGS;
    const categories = catsSnap.docs.map((d) => d.data() as MenuCategory);
    const items = itemsSnap.docs.map((d) => d.data() as MenuItem);
    const rewards = rewardsSnap.docs.map((d) => d.data() as LoyaltyReward);

    return NextResponse.json({ settings, categories, items, rewards });
  } catch (err) {
    console.error('Catalog GET error:', err);
    return NextResponse.json(
      { error: 'Failed to load Paris Cafe catalog' },
      { status: 500 }
    );
  }
}
