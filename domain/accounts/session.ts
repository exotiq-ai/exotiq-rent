import { createHmac } from 'node:crypto';
import { safeEqual } from '@/domain/renters/tokens';
import { DEMO_ACCOUNTS_SECRET, SESSION_DAYS } from './config';
import { normalizeEmail } from './codes';

/**
 * Demo sessions are a signed cookie: base64url(email).expiry.signature. Live sessions are a random
 * token whose SHA-256 is a row in renter_sessions (see store.ts), so they can be revoked.
 */
export function demoSessionValue(email: string, now = Date.now()): string {
  const expires = now + SESSION_DAYS * 86_400_000;
  const body = `${Buffer.from(normalizeEmail(email)).toString('base64url')}.${expires}`;
  return `${body}.${createHmac('sha256', DEMO_ACCOUNTS_SECRET).update(body).digest('base64url')}`;
}

export function readDemoSession(value: string | undefined, now = Date.now()): string | null {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [emailPart, expires, signature] = parts;
  const body = `${emailPart}.${expires}`;
  if (!safeEqual(signature, createHmac('sha256', DEMO_ACCOUNTS_SECRET).update(body).digest('base64url'))) return null;
  if (!(Number(expires) > now)) return null;
  return Buffer.from(emailPart, 'base64url').toString('utf8');
}

export function sessionCookie(value: string, secure: boolean) {
  return { name: 'dx_renter', value, httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: SESSION_DAYS * 86_400 };
}
