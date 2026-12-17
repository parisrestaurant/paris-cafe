import crypto from 'node:crypto';
import type { DecodedIdToken } from 'firebase-admin/auth';

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCacheEntry {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCacheEntry | null = null;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

async function fetchSecureTokenCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch Google public certificates (${response.status})`);
  }

  const certs = (await response.json()) as Record<string, string>;
  if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
    throw new Error('Google public certificates response was empty');
  }

  const maxAgeSec = parseMaxAgeSeconds(response.headers.get('cache-control'));
  certCache = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeJwtSegment<T>(segment: string, label: string): T {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`Malformed JWT ${label}`);
  }
}

/**
 * Cryptographically verifies a Firebase Auth ID token using Node's native `node:crypto`
 * and Google's public X.509 certificates, avoiding legacy CJS JWT/HttpClient dependencies
 * that break on newer Node.js runtimes (e.g. Node 25/26 without `SlowBuffer`).
 */
export async function verifyFirebaseIdTokenDirect(idToken: string): Promise<DecodedIdToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error('Malformed token format');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtSegment<{ alg?: string; kid?: string }>(headerB64, 'header');
  if (header.alg !== 'RS256') {
    throw new Error(`Unsupported token algorithm (${header.alg || 'none'})`);
  }
  if (!header.kid || typeof header.kid !== 'string') {
    throw new Error('Missing key id (kid)');
  }

  let certs = await fetchSecureTokenCerts(false);
  let pemCert = certs[header.kid];
  if (!pemCert) {
    certs = await fetchSecureTokenCerts(true);
    pemCert = certs[header.kid];
  }
  if (!pemCert) {
    throw new Error('Unknown signing key (kid)');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(pemCert, Buffer.from(signatureB64, 'base64url'));
  if (!signatureValid) {
    throw new Error('Invalid token signature');
  }

  const payload = decodeJwtSegment<Record<string, unknown>>(payloadB64, 'payload');
  const expectedProjectId =
    (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'paris-cafe-madikeri').trim();
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  if (payload.aud !== expectedProjectId) {
    throw new Error(`Audience mismatch (expected ${expectedProjectId})`);
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Issuer mismatch');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Invalid subject claim');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued in the future');
  }
  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300)
  ) {
    throw new Error('Invalid auth_time claim');
  }

  return {
    ...payload,
    uid: payload.sub,
  } as DecodedIdToken;
}
