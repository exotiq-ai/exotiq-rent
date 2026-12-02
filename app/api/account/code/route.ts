import { NextResponse } from 'next/server';
import { looksLikeEmail } from '@/domain/accounts/codes';
import { NO_STORE, clientIp, failure, readJson, sameOrigin } from '@/domain/accounts/http';
import { requestCode } from '@/domain/accounts/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/account/code { email } — e-mails a six-digit sign-in code (the demo shows it instead). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Rejected.' }, { status: 403, headers: NO_STORE });
  const body = await readJson(request);
  if (!body || !looksLikeEmail(body.email)) return NextResponse.json({ error: 'Enter a valid e-mail address.' }, { status: 400, headers: NO_STORE });
  try {
    const result = await requestCode(body.email, clientIp(request));
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (error) {
    return failure(error);
  }
}
