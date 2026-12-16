import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getAdminStorage } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole } from '@/lib/server/auth';

export async function POST(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const folder = (formData.get('folder') as string) || 'menu';

    if (!file) {
      throw new AuthError('Image file is required.', 400);
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!allowedTypes.includes(file.type)) {
      throw new AuthError('Only JPG, PNG, WebP, or AVIF images are supported.', 400);
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new AuthError('Image file must be under 5 MB.', 400);
    }

    const ext = file.name.split('.').pop() || 'jpg';
    const safeFolder = folder === 'branding' ? 'branding' : 'menu';
    const objectPath = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const downloadToken = crypto.randomUUID();

    const buffer = Buffer.from(await file.arrayBuffer());
    const bucket = getAdminStorage().bucket();
    const bucketFile = bucket.file(objectPath);

    await bucketFile.save(buffer, {
      metadata: {
        contentType: file.type,
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
        },
      },
    });

    const isEmulator = Boolean(process.env.FIREBASE_STORAGE_EMULATOR_HOST);
    const baseHost = isEmulator
      ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`
      : 'https://firebasestorage.googleapis.com';

    const url = `${baseHost}/v0/b/${bucket.name}/o/${encodeURIComponent(
      objectPath
    )}?alt=media&token=${downloadToken}`;

    return NextResponse.json({ url, path: objectPath }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
