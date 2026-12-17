import { NextRequest, NextResponse } from 'next/server';
import { AuthError, handleApiError, requireRole } from '@/lib/server/auth';
import {
  deleteManagedAssetByUrl,
  getReferencedAssetMap,
  uploadManagedImage,
} from '@/lib/server/r2';

export async function POST(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const folder = formData.get('folder') === 'branding' ? 'branding' : 'menu';
    const discardUnsavedUrl = String(formData.get('discardUnsavedUrl') || '').trim();

    if (!file) {
      throw new AuthError('Image file is required.', 400);
    }

    const uploaded = await uploadManagedImage(file, folder);

    // Best-effort cleanup of an earlier unsaved temp upload from the same editing session
    if (discardUnsavedUrl && discardUnsavedUrl !== uploaded.url) {
      const refMap = await getReferencedAssetMap();
      if (!refMap.has(discardUnsavedUrl)) {
        await deleteManagedAssetByUrl(discardUnsavedUrl).catch(() => {});
      }
    }

    return NextResponse.json(
      {
        url: uploaded.url,
        path: uploaded.key,
        key: uploaded.key,
        size: uploaded.size,
        storage: uploaded.storage,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    let targetUrl = request.nextUrl.searchParams.get('url')?.trim() || '';

    if (!targetUrl) {
      const body = (await request.json().catch(() => null)) as { url?: string } | null;
      targetUrl = body?.url?.trim() || '';
    }

    if (!targetUrl) {
      throw new AuthError('url parameter is required.', 400);
    }

    // Never delete an asset that is actively saved in any dish or site setting
    const refMap = await getReferencedAssetMap();
    if (refMap.has(targetUrl)) {
      return NextResponse.json({
        ok: true,
        deleted: false,
        reason: 'Asset is currently referenced by a saved item or setting.',
      });
    }

    const res = await deleteManagedAssetByUrl(targetUrl);
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return handleApiError(err);
  }
}
