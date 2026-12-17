import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, checkRateLimit, handleApiError } from '@/lib/server/auth';
import { CafeTable } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'unknown';

    const rl = checkRateLimit(`resolve-table:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      throw new AuthError(
        `Too many table scan attempts. Try again in ${rl.retryAfterSeconds}s.`,
        429
      );
    }

    const code = request.nextUrl.searchParams.get('code')?.trim();
    if (!code || code.length < 6 || code.length > 80) {
      return NextResponse.json(
        { valid: false, error: 'Invalid table QR code.' },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const snap = await db
      .collection('cafe_tables')
      .where('qrCodeToken', '==', code)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json(
        { valid: false, error: 'Table QR code is invalid or not found.' },
        { status: 404 }
      );
    }

    const table = snap.docs[0].data() as CafeTable;
    if (!table.isActive) {
      return NextResponse.json(
        {
          valid: false,
          error: `${table.tableNumber} is currently inactive. Enable it in Admin → Tables or scan another table QR.`,
        },
        { status: 403 }
      );
    }
    return NextResponse.json({
      valid: true,
      table: {
        id: table.id,
        tableNumber: table.tableNumber,
        label: table.label || null,
        qrCodeToken: table.qrCodeToken,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
