import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { looksLikeEmail, normalizeEmail } from '@/domain/accounts/codes';
import { accountsMode, SESSION_COOKIE } from '@/domain/accounts/config';
import { NO_STORE, readJson, sameOrigin } from '@/domain/accounts/http';
import { mintRenterProof, PROOF_SECONDS, proofSecret, proofsEnabled } from '@/domain/accounts/proof';
import { currentEmail } from '@/domain/accounts/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/account/proof { email } — for a renter signed in with that address, a short-lived proof the backend
 * accepts (domain/accounts/proof.ts). Otherwise { proof: null }: the booking request then goes without one, as
 * before accounts, so nothing is ever blocked.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Rejected.' }, { status: 403, headers: NO_STORE });
  const body = await readJson(request);
  if (!body || !looksLikeEmail(body.email)) return NextResponse.json({ proof: null }, { headers: NO_STORE });
  if (accountsMode() !== 'live' || !proofsEnabled()) return NextResponse.json({ proof: null }, { headers: NO_STORE });
  let signedIn: string | null = null;
  try {
    signedIn = await currentEmail(cookies().get(SESSION_COOKIE)?.value);
  } catch {
    signedIn = null;
  }
  const email = normalizeEmail(String(body.email));
  if (!signedIn || normalizeEmail(signedIn) !== email) return NextResponse.json({ proof: null }, { headers: NO_STORE });
  const expiresAt = Math.floor(Date.now() / 1000) + PROOF_SECONDS;
  return NextResponse.json({ proof: mintRenterProof(email, expiresAt, proofSecret()), expires_at: expiresAt }, { headers: NO_STORE });
}
