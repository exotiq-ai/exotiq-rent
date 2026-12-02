/**
 * Renter accounts (2026-12-02): which mode the account routes run in. Server only.
 *
 * live  — the renter store, Resend and the accounts secret are all configured: real codes are
 *         e-mailed and sessions are rows in `renter_sessions`.
 * demo  — mock data (the demo deploys): the code is shown on screen instead of e-mailed and the
 *         session is a signed cookie. Never used with live booking data.
 * off   — live booking data without the accounts setup: the routes answer "not available" and
 *         the booking flow does not ask for a code, so nothing is blocked.
 */
if (typeof window !== 'undefined') throw new Error('domain/accounts/config is server-only');

import { getDataMode } from '@/domain/booking/config';
import { renterCaptureEnabled } from '@/domain/renters/config';

export type AccountsMode = 'live' | 'demo' | 'off';

export function accountsSecret(): string {
  return process.env.RENTER_ACCOUNTS_SECRET ?? '';
}

export function accountsMode(): AccountsMode {
  if (renterCaptureEnabled() && accountsSecret().length >= 32) return 'live';
  if (getDataMode() !== 'supabase') return 'demo';
  return 'off';
}

/** The demo's signing key. Public on purpose: it signs nothing but demo sessions on demo data. */
export const DEMO_ACCOUNTS_SECRET = 'drive-exotiq-demo-accounts-not-a-secret';

export const SESSION_COOKIE = 'dx_renter';
export const SESSION_DAYS = 30;
export const CODE_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;
export const CODES_PER_EMAIL_PER_HOUR = 5;
export const CODES_PER_IP_PER_HOUR = 20;
