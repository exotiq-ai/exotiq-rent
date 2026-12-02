import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/domain/accounts/config';
import { NO_STORE, sameOrigin } from '@/domain/accounts/http';
import { endSession } from '@/domain/accounts/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/account/sign-out — ends the session and clears the cookie. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Rejected.' }, { status: 403, headers: NO_STORE });
  await endSession(cookies().get(SESSION_COOKIE)?.value).catch(() => undefined);
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set({ name: SESSION_COOKIE, value: '', path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' });
  return response;
}
