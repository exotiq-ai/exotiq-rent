import { NextResponse } from 'next/server';
import { looksLikeCode, looksLikeEmail, normalizeEmail } from '@/domain/accounts/codes';
import { NO_STORE, failure, readJson, sameOrigin } from '@/domain/accounts/http';
import { verifyCode } from '@/domain/accounts/service';
import { sessionCookie } from '@/domain/accounts/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/account/verify { email, code } — on a right code, signs the renter in (httpOnly cookie). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Rejected.' }, { status: 403, headers: NO_STORE });
  const body = await readJson(request);
  if (!body || !looksLikeEmail(body.email) || !looksLikeCode(body.code)) return NextResponse.json({ error: 'Enter the six-digit code from the e-mail.' }, { status: 400, headers: NO_STORE });
  try {
    const value = await verifyCode(body.email, body.code, request.headers.get('user-agent') ?? '');
    const response = NextResponse.json({ ok: true, email: normalizeEmail(body.email) }, { headers: NO_STORE });
    response.cookies.set(sessionCookie(value, new URL(request.url).protocol === 'https:'));
    return response;
  } catch (error) {
    return failure(error);
  }
}
