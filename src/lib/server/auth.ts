import { NextRequest } from 'next/server';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { AuditLogEntry, LoyaltyAccount, UserProfile, UserRole } from '@/types';
import { generateShortCode } from '@/lib/utils';

export interface AuthenticatedContext {
  uid: string;
  decoded: DecodedIdToken;
  user: UserProfile;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function normalizePhoneToE164(raw: string, defaultCountry: 'IN' = 'IN'): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

export async function verifyRequestAuth(request: NextRequest): Promise<AuthenticatedContext> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthError('Missing authentication token', 401);
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new AuthError('Empty authentication token', 401);
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getAdminAuth().verifyIdToken(idToken);
  } catch (err) {
    const errCode = (err as { code?: string })?.code || '';
    console.warn(
      'verifyIdToken failed:',
      errCode,
      (err as Error)?.message || err
    );

    if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      throw new AuthError(`Invalid or expired authentication token (${errCode || 'emulator'})`, 401);
    }

    try {
      const { verifyFirebaseIdTokenDirect } = await import('@/lib/server/firebase-jwt');
      decoded = await verifyFirebaseIdTokenDirect(idToken);
    } catch (fallbackErr) {
      const fallbackMsg =
        fallbackErr instanceof Error ? fallbackErr.message : 'Verification failed';
      console.warn('verifyFirebaseIdTokenDirect failed:', fallbackMsg);
      throw new AuthError(`Invalid or expired authentication token (${fallbackMsg})`, 401);
    }
  }

  const db = getAdminDb();
  const userRef = db.collection('users').doc(decoded.uid);
  const userSnap = await userRef.get();
  const now = new Date().toISOString();

  let user: UserProfile;

  if (!userSnap.exists) {
    const email = (decoded.email || '').toLowerCase();
    const defaultAdminEmail = (
      process.env.NEXT_PUBLIC_DEFAULT_ADMIN_EMAIL || 'admin@pariscafecoorg.in'
    ).toLowerCase();

    // Check if pre-registered in staff collection by email
    let initialRole: UserRole = 'customer';
    if (email && email === defaultAdminEmail) {
      initialRole = 'super_admin';
    } else if (email) {
      const staffQuery = await db
        .collection('staff')
        .where('email', '==', email)
        .where('isActive', '==', true)
        .limit(1)
        .get();
      if (!staffQuery.empty) {
        const staffDoc = staffQuery.docs[0].data();
        initialRole = (staffDoc.role as UserRole) || 'customer';
      }
    }

    const tokenPhone = decoded.phone_number
      ? normalizePhoneToE164(decoded.phone_number)
      : null;

    user = {
      uid: decoded.uid,
      email: decoded.email || '',
      displayName: decoded.name || decoded.email?.split('@')[0] || 'Paris Cafe Guest',
      photoURL: decoded.picture || '',
      phoneNumber: tokenPhone,
      phoneVerified: Boolean(tokenPhone),
      role: initialRole,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    await userRef.set(user);

    // Ensure loyalty account exists
    const loyaltyRef = db.collection('loyalty_accounts').doc(decoded.uid);
    const loyaltySnap = await loyaltyRef.get();
    if (!loyaltySnap.exists) {
      const loyaltyAccount: LoyaltyAccount = {
        userId: decoded.uid,
        customerName: user.displayName,
        customerPhone: user.phoneNumber,
        totalStamps: 0,
        currentCycleStamps: 0,
        lifetimeStamps: 0,
        lifetimeRedemptions: 0,
        qrToken: generateShortCode('PC-QR', 12),
        qrTokenUpdatedAt: now,
        lastClaimAt: null,
        updatedAt: now,
      };
      await loyaltyRef.set(loyaltyAccount);
    }
  } else {
    user = userSnap.data() as UserProfile;
    if (user.status === 'suspended') {
      throw new AuthError('This account has been suspended. Please contact Paris Cafe management.', 403);
    }
  }

  return { uid: decoded.uid, decoded, user };
}

export async function requireRole(
  request: NextRequest,
  allowedRoles: UserRole[]
): Promise<AuthenticatedContext> {
  const ctx = await verifyRequestAuth(request);
  if (!allowedRoles.includes(ctx.user.role)) {
    throw new AuthError('You do not have permission to perform this action', 403);
  }
  return ctx;
}

export async function writeAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<void> {
  const db = getAdminDb();
  const ref = db.collection('audit_logs').doc();
  const doc: AuditLogEntry = {
    id: ref.id,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  await ref.set(doc);
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof Error) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  return Response.json({ error: 'Unexpected server error' }, { status: 500 });
}
