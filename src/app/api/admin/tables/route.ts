import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AuthError,
  handleApiError,
  requireRole,
  writeAuditLog,
} from '@/lib/server/auth';
import { CafeTable } from '@/types';

const CreateTableSchema = z.object({
  tableNumber: z.string().trim().min(1, 'Table number is required').max(30),
  label: z.string().trim().max(60).optional(),
});

const UpdateTableSchema = z.object({
  id: z.string().min(1),
  tableNumber: z.string().trim().min(1).max(30).optional(),
  label: z.string().trim().max(60).optional(),
  isActive: z.boolean().optional(),
  regenerateCode: z.boolean().optional(),
});

function generateOpaqueTableToken(): string {
  // 20-char cryptographically random hex string (cannot be enumerated like tbl1/tbl2)
  return `pc_${crypto.randomBytes(9).toString('hex')}`;
}

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    const db = getAdminDb();
    const snap = await db.collection('cafe_tables').orderBy('createdAt', 'asc').get();
    const tables = snap.docs.map((d) => d.data() as CafeTable);
    tables.sort((a, b) =>
      a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true, sensitivity: 'base' })
    );
    return NextResponse.json({ tables });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json().catch(() => null);
    const parsed = CreateTableSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid table payload', 400);
    }

    const db = getAdminDb();
    const existingSnap = await db.collection('cafe_tables').get();
    const normalizedNew = parsed.data.tableNumber.toLowerCase();
    const duplicate = existingSnap.docs.find(
      (d) => ((d.data() as CafeTable).tableNumber || '').trim().toLowerCase() === normalizedNew
    );
    if (duplicate) {
      throw new AuthError(
        `Table "${parsed.data.tableNumber}" already exists. Regenerate or view its QR code below.`,
        409
      );
    }

    const now = new Date().toISOString();
    const ref = db.collection('cafe_tables').doc();
    const table: CafeTable = {
      id: ref.id,
      tableNumber: parsed.data.tableNumber,
      label: parsed.data.label || undefined,
      qrCodeToken: generateOpaqueTableToken(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(table);

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'table_created',
      targetType: 'cafe_tables',
      targetId: table.id,
      details: `Created table "${table.tableNumber}" with unique QR code`,
    });

    return NextResponse.json({ table }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json().catch(() => null);
    const parsed = UpdateTableSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid update payload', 400);
    }

    const db = getAdminDb();
    const ref = db.collection('cafe_tables').doc(parsed.data.id);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AuthError('Table not found', 404);
    }

    const existing = snap.data() as CafeTable;
    const now = new Date().toISOString();
    const updates: Partial<CafeTable> = {
      updatedAt: now,
    };

    if (parsed.data.tableNumber !== undefined) {
      updates.tableNumber = parsed.data.tableNumber;
    }
    if (parsed.data.label !== undefined) {
      updates.label = parsed.data.label || undefined;
    }
    if (parsed.data.isActive !== undefined) {
      updates.isActive = parsed.data.isActive;
    }
    if (parsed.data.regenerateCode) {
      updates.qrCodeToken = generateOpaqueTableToken();
    }

    await ref.set({ ...existing, ...updates }, { merge: true });
    const updatedSnap = await ref.get();

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: parsed.data.regenerateCode ? 'table_qr_regenerated' : 'table_updated',
      targetType: 'cafe_tables',
      targetId: parsed.data.id,
      details: parsed.data.regenerateCode
        ? `Regenerated QR code for table "${existing.tableNumber}"`
        : `Updated table "${updates.tableNumber || existing.tableNumber}"`,
    });

    return NextResponse.json({ table: updatedSnap.data() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      throw new AuthError('Missing table id', 400);
    }

    const db = getAdminDb();
    const ref = db.collection('cafe_tables').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AuthError('Table not found', 404);
    }
    const existing = snap.data() as CafeTable;

    await ref.delete();

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'table_deleted',
      targetType: 'cafe_tables',
      targetId: id,
      details: `Deleted table "${existing.tableNumber}"`,
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
