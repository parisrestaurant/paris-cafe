import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { AuthError, handleApiError, requireRole, writeAuditLog } from '@/lib/server/auth';
import { LoyaltyReward } from '@/types';

const RewardSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2).max(120),
  description: z.string().max(400).default(''),
  requiredStamps: z.number().int().min(1).max(100),
  rewardItemName: z.string().min(2).max(120),
  expiryDays: z.number().int().min(1).max(365).default(30),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(1),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const body = await request.json();
    const parsed = RewardSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthError(parsed.error.issues[0]?.message || 'Invalid reward data', 400);
    }

    const db = getAdminDb();
    const now = new Date().toISOString();
    const ref = parsed.data.id
      ? db.collection('rewards').doc(parsed.data.id)
      : db.collection('rewards').doc();

    const doc: LoyaltyReward = {
      ...parsed.data,
      id: ref.id,
      createdAt: now,
      updatedAt: now,
    };

    await ref.set(doc, { merge: true });
    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'reward_saved',
      targetType: 'rewards',
      targetId: ref.id,
      details: `Saved reward "${doc.title}" (${doc.requiredStamps} stamps)`,
    });

    return NextResponse.json({ reward: doc }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireRole(request, ['super_admin', 'admin']);
    const id = request.nextUrl.searchParams.get('id');
    if (!id) throw new AuthError('Reward id is required.', 400);

    const db = getAdminDb();
    await db.collection('rewards').doc(id).delete();

    await writeAuditLog({
      actorUid: ctx.uid,
      actorName: ctx.user.displayName,
      actorRole: ctx.user.role,
      action: 'reward_deleted',
      targetType: 'rewards',
      targetId: id,
      details: `Deleted reward ${id}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
