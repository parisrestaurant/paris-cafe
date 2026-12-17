import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    node: process.version,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null,
    hasServiceAccount: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_KEY),
  });
}
