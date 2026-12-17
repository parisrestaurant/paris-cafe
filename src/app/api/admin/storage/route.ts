import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import {
  deleteR2Keys,
  getR2Config,
  getReferencedAssetMap,
  isR2Configured,
  listR2Assets,
  maskR2Secret,
  purgeOrphanedR2Assets,
  testR2Connection,
} from '@/lib/server/r2';
import { R2Config } from '@/types';

const UpdateR2Schema = z.object({
  accountId: z.string().trim().max(120).optional(),
  accessKeyId: z.string().trim().max(160).optional(),
  secretAccessKey: z.string().trim().max(200).optional(),
  bucketName: z.string().trim().max(120).optional(),
  publicUrl: z.string().trim().max(300).optional(),
  fallbackToFirebase: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    const cfg = await getR2Config();
    const includeAssets = request.nextUrl.searchParams.get('includeAssets') === '1';

    let listing: Awaited<ReturnType<typeof listR2Assets>> | null = null;
    let listingError = '';
    if (includeAssets && isR2Configured(cfg)) {
      try {
        listing = await listR2Assets();
      } catch (err) {
        listingError = err instanceof Error ? err.message : 'Unable to list R2 objects.';
      }
    }

    return NextResponse.json({
      configured: isR2Configured(cfg),
      config: {
        accountId: cfg.accountId,
        accessKeyId: cfg.accessKeyId,
        hasSecretAccessKey: Boolean(cfg.secretAccessKey),
        secretAccessKeyMasked: maskR2Secret(cfg.secretAccessKey),
        bucketName: cfg.bucketName,
        publicUrl: cfg.publicUrl,
        fallbackToFirebase: cfg.fallbackToFirebase,
        updatedAt: cfg.updatedAt || '',
      },
      listing,
      listingError,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const raw = await request.json().catch(() => null);
    const parsed = UpdateR2Schema.safeParse(raw);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid R2 configuration', 400);
    }

    const existing = await getR2Config();
    const nextPublicUrl = (parsed.data.publicUrl ?? existing.publicUrl)
      .trim()
      .replace(/\/+$/, '');
    if (nextPublicUrl) {
      try {
        const u = new URL(nextPublicUrl);
        if (!['https:', 'http:'].includes(u.protocol)) {
          throw new Error('Invalid protocol');
        }
      } catch {
        throw new AuthError('R2 Public URL must be a valid https:// URL.', 400);
      }
    }

    const nextSecret =
      parsed.data.secretAccessKey && !parsed.data.secretAccessKey.includes('••••')
        ? parsed.data.secretAccessKey.trim()
        : existing.secretAccessKey;

    const now = new Date().toISOString();
    const nextConfig: R2Config = {
      accountId: (parsed.data.accountId ?? existing.accountId).trim(),
      accessKeyId: (parsed.data.accessKeyId ?? existing.accessKeyId).trim(),
      secretAccessKey: nextSecret,
      bucketName: (parsed.data.bucketName ?? existing.bucketName).trim(),
      publicUrl: nextPublicUrl,
      fallbackToFirebase:
        typeof parsed.data.fallbackToFirebase === 'boolean'
          ? parsed.data.fallbackToFirebase
          : existing.fallbackToFirebase,
      updatedAt: now,
    };

    const db = getAdminDb();
    await db.collection('integrations').doc('r2').set(nextConfig, { merge: true });

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'r2_config_updated',
      targetType: 'integrations',
      targetId: 'r2',
      details: `Updated Cloudflare R2 storage settings (bucket: ${nextConfig.bucketName || 'unset'})`,
    });

    return NextResponse.json({
      ok: true,
      configured: isR2Configured(nextConfig),
      config: {
        accountId: nextConfig.accountId,
        accessKeyId: nextConfig.accessKeyId,
        hasSecretAccessKey: Boolean(nextConfig.secretAccessKey),
        secretAccessKeyMasked: maskR2Secret(nextConfig.secretAccessKey),
        bucketName: nextConfig.bucketName,
        publicUrl: nextConfig.publicUrl,
        fallbackToFirebase: nextConfig.fallbackToFirebase,
        updatedAt: nextConfig.updatedAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'test_connection' | 'purge_orphans' | 'delete_asset';
      includeRecent?: boolean;
      key?: string;
      url?: string;
      overrideConfig?: Partial<R2Config>;
    };

    const action = body.action || 'test_connection';

    if (action === 'test_connection') {
      const override = body.overrideConfig
        ? {
            ...body.overrideConfig,
            secretAccessKey:
              body.overrideConfig.secretAccessKey &&
              !body.overrideConfig.secretAccessKey.includes('••••')
                ? body.overrideConfig.secretAccessKey
                : undefined,
          }
        : undefined;
      const result = await testR2Connection(override);
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }

    if (action === 'purge_orphans') {
      const res = await purgeOrphanedR2Assets({
        includeRecent: Boolean(body.includeRecent),
      });

      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'r2_orphans_purged',
        targetType: 'integrations',
        targetId: 'r2',
        details: `Purged ${res.deletedCount} unused R2 asset(s), freed ${Math.round(
          res.freedBytes / 1024
        )} KB`,
      });

      return NextResponse.json({
        ok: true,
        ...res,
        message:
          res.deletedCount > 0
            ? `Cleaned up ${res.deletedCount} unused image(s).`
            : res.skippedRecentCount > 0
              ? `No stale orphans removed (${res.skippedRecentCount} recent upload(s) under 10m kept).`
              : 'Storage is already clean — zero orphaned images found.',
      });
    }

    if (action === 'delete_asset') {
      const key = (body.key || '').trim();
      const url = (body.url || '').trim();
      if (!key) {
        throw new AuthError('Asset key is required.', 400);
      }

      if (url) {
        const refMap = await getReferencedAssetMap();
        if (refMap.has(url)) {
          throw new AuthError(
            `Cannot delete: still used by ${refMap.get(url)!.join(', ')}.`,
            409
          );
        }
      }

      const deleted = await deleteR2Keys([key]);
      await writeAuditLog({
        actorUid: ctx.uid,
        actorName: ctx.user.displayName,
        actorRole: ctx.user.role,
        action: 'r2_asset_deleted',
        targetType: 'integrations',
        targetId: 'r2',
        details: `Deleted R2 object ${key}`,
      });

      return NextResponse.json({
        ok: true,
        deleted,
        message: deleted > 0 ? 'Image deleted from Cloudflare R2.' : 'Object not found.',
      });
    }

    throw new AuthError('Unsupported storage action.', 400);
  } catch (err) {
    return handleApiError(err);
  }
}
