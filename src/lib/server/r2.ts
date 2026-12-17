import crypto from 'crypto';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import { CafeSettings, MenuItem, R2Config, StorageAssetItem } from '@/types';

const SAFE_PREFIXES = ['menu/', 'branding/'] as const;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ORPHAN_GRACE_MS = 10 * 60 * 1000;

export function getDefaultR2Config(): R2Config {
  return {
    accountId: (process.env.R2_ACCOUNT_ID || '').trim(),
    accessKeyId: (process.env.R2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    bucketName: (process.env.R2_BUCKET_NAME || '').trim(),
    publicUrl: (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, ''),
    fallbackToFirebase: true,
    updatedAt: '',
  };
}

export async function getR2Config(): Promise<R2Config> {
  const defaults = getDefaultR2Config();
  try {
    const db = getAdminDb();
    const snap = await db.collection('integrations').doc('r2').get();
    if (!snap.exists) return defaults;
    const saved = snap.data() as Partial<R2Config>;
    return {
      accountId: (saved.accountId || defaults.accountId || '').trim(),
      accessKeyId: (saved.accessKeyId || defaults.accessKeyId || '').trim(),
      secretAccessKey: (saved.secretAccessKey || defaults.secretAccessKey || '').trim(),
      bucketName: (saved.bucketName || defaults.bucketName || '').trim(),
      publicUrl: (saved.publicUrl || defaults.publicUrl || '').trim().replace(/\/+$/, ''),
      fallbackToFirebase:
        typeof saved.fallbackToFirebase === 'boolean'
          ? saved.fallbackToFirebase
          : defaults.fallbackToFirebase,
      updatedAt: saved.updatedAt || '',
    };
  } catch {
    return defaults;
  }
}

export function maskR2Secret(val: string): string {
  if (!val) return '';
  if (val.length <= 6) return '******';
  return `${val.slice(0, 3)}••••••${val.slice(-4)}`;
}

export function isR2Configured(cfg: R2Config): boolean {
  return Boolean(
    cfg.accountId &&
      cfg.accessKeyId &&
      cfg.secretAccessKey &&
      cfg.bucketName &&
      cfg.publicUrl
  );
}

function buildS3Client(cfg: R2Config): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle: true,
  });
}

function isSafeManagedKey(key: string): boolean {
  return SAFE_PREFIXES.some((prefix) => key.startsWith(prefix)) && !key.includes('..');
}

export function detectImageFormat(
  buffer: Buffer,
  claimedMime?: string
): { contentType: string; ext: 'jpg' | 'png' | 'webp' | 'avif' } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { contentType: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { contentType: 'image/png', ext: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { contentType: 'image/webp', ext: 'webp' };
  }

  // AVIF: ....ftypavif or ....ftypavis
  const ftyp = buffer.subarray(4, 12).toString('ascii');
  if (ftyp === 'ftypavif' || ftyp === 'ftypavis') {
    return { contentType: 'image/avif', ext: 'avif' };
  }

  // Fallback for valid MIME types if header variant differs slightly
  if (claimedMime === 'image/avif') {
    return { contentType: 'image/avif', ext: 'avif' };
  }

  return null;
}

export function extractR2KeyFromUrl(url: string, cfg: R2Config): string | null {
  const raw = (url || '').trim();
  if (!raw || raw.startsWith('/')) return null;

  try {
    const parsed = new URL(raw);
    const decodedPath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');

    // Check configured publicUrl host & optional base path
    if (cfg.publicUrl) {
      const pub = new URL(cfg.publicUrl);
      const pubBase = pub.pathname.replace(/^\/+|\/+$/g, '');
      if (parsed.hostname.toLowerCase() === pub.hostname.toLowerCase()) {
        const key = pubBase && decodedPath.startsWith(`${pubBase}/`)
          ? decodedPath.slice(pubBase.length + 1)
          : decodedPath;
        if (isSafeManagedKey(key)) return key;
      }
    }

    // Check direct r2.dev or r2.cloudflarestorage.com path
    if (parsed.hostname.endsWith('.r2.dev')) {
      if (isSafeManagedKey(decodedPath)) return decodedPath;
    }

    if (parsed.hostname.endsWith('.r2.cloudflarestorage.com')) {
      const withoutBucket =
        cfg.bucketName && decodedPath.startsWith(`${cfg.bucketName}/`)
          ? decodedPath.slice(cfg.bucketName.length + 1)
          : decodedPath;
      if (isSafeManagedKey(withoutBucket)) return withoutBucket;
    }
  } catch {
    return null;
  }

  return null;
}

export function extractFirebaseStoragePathFromUrl(url: string): string | null {
  const raw = (url || '').trim();
  if (!raw || raw.startsWith('/')) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.hostname !== 'firebasestorage.googleapis.com' &&
      !parsed.hostname.includes('127.0.0.1') &&
      !parsed.hostname.includes('localhost')
    ) {
      return null;
    }
    const marker = '/o/';
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    const encodedObj = parsed.pathname.slice(idx + marker.length);
    const objectPath = decodeURIComponent(encodedObj).replace(/^\/+/, '');
    if (isSafeManagedKey(objectPath)) return objectPath;
  } catch {
    return null;
  }
  return null;
}

export async function uploadManagedImage(
  file: File,
  folder: 'menu' | 'branding'
): Promise<{ url: string; key: string; size: number; storage: 'r2' | 'firebase' }> {
  if (file.size <= 0) {
    throw new Error('Selected image file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Image is ${mb} MB. Maximum allowed size is 5 MB.`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectImageFormat(buffer, file.type);
  if (!detected) {
    throw new Error('Invalid or unsupported image file. Please upload JPG, PNG, WebP, or AVIF.');
  }

  const safeFolder = folder === 'branding' ? 'branding' : 'menu';
  const objectKey = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${detected.ext}`;

  const cfg = await getR2Config();
  if (isR2Configured(cfg)) {
    const client = buildS3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: objectKey,
        Body: buffer,
        ContentType: detected.contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
    const base = cfg.publicUrl.replace(/\/+$/, '');
    return {
      url: `${base}/${objectKey}`,
      key: objectKey,
      size: buffer.length,
      storage: 'r2',
    };
  }

  if (!cfg.fallbackToFirebase) {
    throw new Error(
      'Cloudflare R2 is not configured yet. Enter your R2 credentials under Admin → Website & Settings → Cloudflare R2 Media Storage.'
    );
  }

  // Fallback to Firebase Storage when R2 is not configured yet
  const downloadToken = crypto.randomUUID();
  const bucket = getAdminStorage().bucket();
  await bucket.file(objectKey).save(buffer, {
    metadata: {
      contentType: detected.contentType,
      metadata: { firebaseStorageDownloadTokens: downloadToken },
    },
  });

  const isEmulator = Boolean(process.env.FIREBASE_STORAGE_EMULATOR_HOST);
  const baseHost = isEmulator
    ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`
    : 'https://firebasestorage.googleapis.com';
  const url = `${baseHost}/v0/b/${bucket.name}/o/${encodeURIComponent(
    objectKey
  )}?alt=media&token=${downloadToken}`;

  return { url, key: objectKey, size: buffer.length, storage: 'firebase' };
}

export async function deleteManagedAssetByUrl(url: string): Promise<{
  deleted: boolean;
  storage?: 'r2' | 'firebase';
  key?: string;
}> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl || cleanUrl.startsWith('/')) {
    return { deleted: false };
  }

  const cfg = await getR2Config();
  const r2Key = extractR2KeyFromUrl(cleanUrl, cfg);
  if (r2Key && isR2Configured(cfg)) {
    try {
      const client = buildS3Client(cfg);
      await client.send(
        new DeleteObjectCommand({
          Bucket: cfg.bucketName,
          Key: r2Key,
        })
      );
      return { deleted: true, storage: 'r2', key: r2Key };
    } catch {
      return { deleted: false };
    }
  }

  const fbPath = extractFirebaseStoragePathFromUrl(cleanUrl);
  if (fbPath) {
    try {
      await getAdminStorage().bucket().file(fbPath).delete({ ignoreNotFound: true });
      return { deleted: true, storage: 'firebase', key: fbPath };
    } catch {
      return { deleted: false };
    }
  }

  return { deleted: false };
}

export async function deleteR2Keys(keys: string[]): Promise<number> {
  const safeKeys = keys.filter((k) => isSafeManagedKey(k));
  if (safeKeys.length === 0) return 0;

  const cfg = await getR2Config();
  if (!isR2Configured(cfg)) return 0;

  const client = buildS3Client(cfg);
  let deleted = 0;

  // S3 DeleteObjects supports up to 1000 keys per request
  for (let i = 0; i < safeKeys.length; i += 500) {
    const chunk = safeKeys.slice(i, i + 500);
    const res = await client.send(
      new DeleteObjectsCommand({
        Bucket: cfg.bucketName,
        Delete: {
          Objects: chunk.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
    const errorCount = res.Errors?.length || 0;
    deleted += chunk.length - errorCount;
  }

  return deleted;
}

export async function getReferencedAssetMap(): Promise<Map<string, string[]>> {
  const db = getAdminDb();
  const [itemsSnap, settingsSnap] = await Promise.all([
    db.collection('menu_items').get(),
    db.collection('cafe_settings').doc('main').get(),
  ]);

  const refMap = new Map<string, string[]>();
  const addRef = (url: string | undefined, label: string) => {
    const trimmed = (url || '').trim();
    if (!trimmed) return;
    const list = refMap.get(trimmed) || [];
    list.push(label);
    refMap.set(trimmed, list);
  };

  itemsSnap.docs.forEach((doc) => {
    const item = doc.data() as MenuItem;
    addRef(item.imageUrl, `Dish: ${item.name}`);
  });

  if (settingsSnap.exists) {
    const settings = settingsSnap.data() as CafeSettings;
    addRef(settings.heroImageUrl, 'Hero Interior Banner');
  }

  return refMap;
}

export async function cleanupReplacedAssetIfUnused(
  oldUrl: string | undefined,
  newUrl: string | undefined
): Promise<{ deleted: boolean; key?: string }> {
  const prev = (oldUrl || '').trim();
  const next = (newUrl || '').trim();
  if (!prev || prev === next) return { deleted: false };

  const refMap = await getReferencedAssetMap();
  const remainingRefs = refMap.get(prev);
  if (remainingRefs && remainingRefs.length > 0) {
    return { deleted: false };
  }

  const res = await deleteManagedAssetByUrl(prev);
  return { deleted: res.deleted, key: res.key };
}

export async function testR2Connection(override?: Partial<R2Config>): Promise<{
  ok: boolean;
  message: string;
}> {
  const base = await getR2Config();
  const cfg: R2Config = {
    ...base,
    ...override,
    accountId: (override?.accountId ?? base.accountId).trim(),
    accessKeyId: (override?.accessKeyId ?? base.accessKeyId).trim(),
    secretAccessKey: (override?.secretAccessKey ?? base.secretAccessKey).trim(),
    bucketName: (override?.bucketName ?? base.bucketName).trim(),
    publicUrl: (override?.publicUrl ?? base.publicUrl).trim().replace(/\/+$/, ''),
  };

  if (!isR2Configured(cfg)) {
    return {
      ok: false,
      message: 'All R2 fields (Account ID, Access Key ID, Secret Access Key, Bucket Name, Public URL) are required.',
    };
  }

  try {
    new URL(cfg.publicUrl);
  } catch {
    return { ok: false, message: 'R2 Public URL must be a valid https:// URL.' };
  }

  try {
    const client = buildS3Client(cfg);
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucketName }));
    return {
      ok: true,
      message: `Connected to Cloudflare R2 bucket "${cfg.bucketName}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `R2 connection failed: ${err.message}`
          : 'Unable to connect to Cloudflare R2 bucket.',
    };
  }
}

export async function listR2Assets(): Promise<{
  configured: boolean;
  assets: StorageAssetItem[];
  totalBytes: number;
  orphanCount: number;
  orphanBytes: number;
}> {
  const cfg = await getR2Config();
  if (!isR2Configured(cfg)) {
    return {
      configured: false,
      assets: [],
      totalBytes: 0,
      orphanCount: 0,
      orphanBytes: 0,
    };
  }

  const client = buildS3Client(cfg);
  const [listRes, refMap] = await Promise.all([
    client.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucketName,
        MaxKeys: 500,
      })
    ),
    getReferencedAssetMap(),
  ]);

  const base = cfg.publicUrl.replace(/\/+$/, '');
  const assets: StorageAssetItem[] = [];
  let totalBytes = 0;
  let orphanCount = 0;
  let orphanBytes = 0;

  for (const obj of listRes.Contents || []) {
    const key = obj.Key || '';
    if (!isSafeManagedKey(key)) continue;
    const size = obj.Size || 0;
    const url = `${base}/${key}`;
    const usedBy = refMap.get(url) || [];
    const inUse = usedBy.length > 0;
    const folder: 'menu' | 'branding' = key.startsWith('branding/') ? 'branding' : 'menu';

    totalBytes += size;
    if (!inUse) {
      orphanCount += 1;
      orphanBytes += size;
    }

    assets.push({
      key,
      url,
      size,
      lastModified: obj.LastModified ? obj.LastModified.toISOString() : '',
      folder,
      inUse,
      usedBy,
    });
  }

  assets.sort((a, b) => (b.lastModified || '').localeCompare(a.lastModified || ''));

  return {
    configured: true,
    assets,
    totalBytes,
    orphanCount,
    orphanBytes,
  };
}

export async function purgeOrphanedR2Assets(options?: {
  includeRecent?: boolean;
}): Promise<{ deletedCount: number; skippedRecentCount: number; freedBytes: number }> {
  const listing = await listR2Assets();
  if (!listing.configured) {
    return { deletedCount: 0, skippedRecentCount: 0, freedBytes: 0 };
  }

  const nowMs = Date.now();
  const keysToDelete: string[] = [];
  let skippedRecentCount = 0;
  let freedBytes = 0;

  for (const asset of listing.assets) {
    if (asset.inUse) continue;
    const ageMs = asset.lastModified ? nowMs - new Date(asset.lastModified).getTime() : ORPHAN_GRACE_MS + 1;
    if (!options?.includeRecent && ageMs < ORPHAN_GRACE_MS) {
      skippedRecentCount += 1;
      continue;
    }
    keysToDelete.push(asset.key);
    freedBytes += asset.size;
  }

  const deletedCount = await deleteR2Keys(keysToDelete);
  return { deletedCount, skippedRecentCount, freedBytes };
}
