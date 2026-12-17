import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { ensureCatalogSeeded } from '@/lib/server/seed';
import { handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { cleanupReplacedAssetIfUnused } from '@/lib/server/r2';
import { CafeSettings } from '@/types';

export async function PATCH(request: NextRequest) {
  try {
    await ensureCatalogSeeded();
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = (await request.json()) as Partial<CafeSettings>;

    const db = getAdminDb();
    const settingsRef = db.collection('cafe_settings').doc('main');
    const existingSnap = await settingsRef.get();
    const oldHeroUrl = existingSnap.exists
      ? (existingSnap.data() as CafeSettings).heroImageUrl
      : undefined;
    const now = new Date().toISOString();

    const sanitized: Partial<CafeSettings> = {
      ...body,
      id: 'main',
      updatedAt: now,
    };

    await settingsRef.set(sanitized, { merge: true });
    const updatedSnap = await settingsRef.get();

    if (
      typeof body.heroImageUrl === 'string' &&
      oldHeroUrl &&
      oldHeroUrl !== body.heroImageUrl
    ) {
      await cleanupReplacedAssetIfUnused(oldHeroUrl, body.heroImageUrl).catch(() => {});
    }

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'settings_updated',
      targetType: 'cafe_settings',
      targetId: 'main',
      details: `Updated settings keys: ${Object.keys(body).join(', ')}`,
    });

    return NextResponse.json({ settings: updatedSnap.data() });
  } catch (err) {
    return handleApiError(err);
  }
}
