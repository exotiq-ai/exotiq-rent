import { createHmac, randomInt } from 'node:crypto';
import { safeEqual } from '@/domain/renters/tokens';
import { CODE_MINUTES, DEMO_ACCOUNTS_SECRET } from './config';

/** Six digits, uniformly random, zero-padded. */
export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** What is stored for a code: an HMAC bound to the address, so a code is useless for any other. */
export function hashCode(email: string, code: string, secret: string): string {
  return createHmac('sha256', secret).update(`${normalizeEmail(email)}:${code}`).digest('hex');
}

export function codeMatches(email: string, code: string, storedHash: string, secret: string): boolean {
  return safeEqual(hashCode(email, code, secret), storedHash);
}

export function looksLikeCode(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value);
}

/**
 * Demo only: the code is derived from the address and the current ten-minute window, so the demo
 * deploy (several serverless instances, no store) can check it without remembering it. The
 * previous window is accepted too, so a code shown at 10:09 still works at 10:11.
 */
export function demoCode(email: string, now = Date.now(), windowOffset = 0): string {
  const window = Math.floor(now / (CODE_MINUTES * 60_000)) - windowOffset;
  const digest = createHmac('sha256', DEMO_ACCOUNTS_SECRET).update(`${normalizeEmail(email)}:${window}`).digest();
  return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, '0');
}

export function demoCodeValid(email: string, code: string, now = Date.now()): boolean {
  return safeEqual(code, demoCode(email, now, 0)) || safeEqual(code, demoCode(email, now, 1));
}

export function looksLikeEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
