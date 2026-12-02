/**
 * Renter accounts (2026-12-02): ask for a code, check it, know who is signed in, sign out.
 * Server only. See config.ts for the three modes.
 */
if (typeof window !== 'undefined') throw new Error('domain/accounts/service is server-only');

import { hashIp, hashToken, newToken } from '@/domain/renters/tokens';
import { rentersTokenSecret } from '@/domain/renters/config';
import {
  countRecentLoginCodes,
  deleteSession,
  findRenterByEmail,
  findSessionEmail,
  insertLoginCode,
  insertRenter,
  insertSession,
  latestLoginCode,
  patchLoginCode,
  patchRenter,
} from '@/domain/renters/store';
import { accountsMode, accountsSecret, CODE_MAX_ATTEMPTS, CODE_MINUTES, CODES_PER_EMAIL_PER_HOUR, CODES_PER_IP_PER_HOUR, SESSION_DAYS } from './config';
import { codeMatches, demoCode, demoCodeValid, hashCode, newCode, normalizeEmail } from './codes';
import { sendCodeEmail } from './email';
import { demoSessionValue, readDemoSession } from './session';

export class AccountError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

/** Sends (live) or shows (demo) a six-digit code. The answer never says whether an account exists. */
export async function requestCode(rawEmail: string, ip: string): Promise<{ demoCode?: string }> {
  const email = normalizeEmail(rawEmail);
  const mode = accountsMode();
  if (mode === 'off') throw new AccountError('Sign-in is not available right now.', 503);
  if (mode === 'demo') return { demoCode: demoCode(email) };
  const since = new Date(Date.now() - 3600_000).toISOString();
  const ipHash = ip ? hashIp(ip, rentersTokenSecret()) : null;
  if ((await countRecentLoginCodes({ email }, since)) >= CODES_PER_EMAIL_PER_HOUR) throw new AccountError('Too many codes for this address. Try again in an hour.', 429);
  if (ipHash && (await countRecentLoginCodes({ ip_hash: ipHash }, since)) >= CODES_PER_IP_PER_HOUR) throw new AccountError('Too many requests. Try again later.', 429);
  const code = newCode();
  await insertLoginCode({ email, code_hash: hashCode(email, code, accountsSecret()), expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(), ip_hash: ipHash });
  await sendCodeEmail(email, code);
  return {};
}

/** Checks a code; on success returns the cookie value for a new session. */
export async function verifyCode(rawEmail: string, code: string, userAgent: string): Promise<string> {
  const email = normalizeEmail(rawEmail);
  const mode = accountsMode();
  if (mode === 'off') throw new AccountError('Sign-in is not available right now.', 503);
  if (mode === 'demo') {
    if (!demoCodeValid(email, code)) throw new AccountError('That code is not right. Check it and try again.', 400);
    return demoSessionValue(email);
  }
  const row = await latestLoginCode(email);
  const now = Date.now();
  if (!row || row.consumed_at || Date.parse(row.expires_at) <= now || row.attempts >= CODE_MAX_ATTEMPTS) {
    throw new AccountError('That code has expired. Ask for a new one.', 400);
  }
  if (!codeMatches(email, code, row.code_hash, accountsSecret())) {
    await patchLoginCode(row.id, { attempts: row.attempts + 1 });
    throw new AccountError('That code is not right. Check it and try again.', 400);
  }
  await patchLoginCode(row.id, { consumed_at: new Date(now).toISOString() });
  const renter = (await findRenterByEmail(email)) ?? (await insertRenter({ email, first_source: 'account' }));
  if (!renter.confirmed_at) await patchRenter(renter.id, { confirmed_at: new Date(now).toISOString() });
  const token = newToken();
  await insertSession({ renter_id: renter.id, token_hash: hashToken(token), expires_at: new Date(now + SESSION_DAYS * 86_400_000).toISOString(), user_agent: userAgent.slice(0, 300) || null });
  return token;
}

/** The signed-in address, or null. */
export async function currentEmail(cookieValue: string | undefined): Promise<string | null> {
  if (!cookieValue) return null;
  const mode = accountsMode();
  if (mode === 'demo') return readDemoSession(cookieValue);
  if (mode === 'off' || !/^[A-Za-z0-9_-]{40,48}$/.test(cookieValue)) return null;
  return findSessionEmail(hashToken(cookieValue), new Date().toISOString());
}

export async function endSession(cookieValue: string | undefined): Promise<void> {
  if (cookieValue && accountsMode() === 'live' && /^[A-Za-z0-9_-]{40,48}$/.test(cookieValue)) await deleteSession(hashToken(cookieValue));
}
