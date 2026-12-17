import { NextResponse } from 'next/server';

export async function GET() {
  const clientProjectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '').trim() || null;
  let saKeyParsed = false;
  let saMatchesProjectId = false;

  const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (rawSa) {
    try {
      const cleaned = rawSa.trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
      const parsed = JSON.parse(cleaned) as { project_id?: string };
      saKeyParsed = Boolean(parsed && typeof parsed.project_id === 'string');
      saMatchesProjectId = Boolean(clientProjectId && parsed?.project_id === clientProjectId);
    } catch {
      saKeyParsed = false;
    }
  }

  return NextResponse.json({
    ok: true,
    node: process.version,
    projectId: clientProjectId,
    hasServiceAccount: Boolean(rawSa),
    saKeyParsed,
    saMatchesProjectId,
  });
}
