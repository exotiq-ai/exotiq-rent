import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { accountsMode, SESSION_COOKIE } from '@/domain/accounts/config';
import { NO_STORE } from '@/domain/accounts/http';
import { currentEmail } from '@/domain/accounts/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/account/me — whether accounts are on here, whether this is the demo, and who is signed in. */
export async function GET() {
  const mode = accountsMode();
  let email: string | null = null;
  try {
    email = await currentEmail(cookies().get(SESSION_COOKIE)?.value);
  } catch {
    email = null;
  }
  return NextResponse.json({ enabled: mode !== 'off', demo: mode === 'demo', email }, { headers: NO_STORE });
}
