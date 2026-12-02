/**
 * Renter accounts (2026-12-02): a short-lived proof that this site verified a renter's address. Server only.
 *
 * The browser sends it to the backend with a booking request (rent-create-booking marks the booking
 * renter_email_verified) and, later, to list the renter's bookings (rent-renter-bookings). The backend checks it
 * with the same secret, RENTER_PROOF_SECRET (32 characters or more), in Command Center
 * supabase/functions/_shared/renterProof.ts. Both sides test the same vector (proof.test.ts).
 *
 *   v1.<payload>.<signature>
 *   payload   = base64url(JSON.stringify({ e: <address, trimmed and lower-cased>, x: <expiry, unix seconds> }))
 *   signature = base64url(HMAC-SHA256(secret, "v1." + payload))
 *
 * The backend accepts at most 15 minutes; this site mints 10.
 */
if (typeof window !== 'undefined') throw new Error('domain/accounts/proof is server-only');

import { createHmac } from 'node:crypto';
import { normalizeEmail } from './codes';

export const PROOF_SECONDS = 10 * 60;

export function proofSecret(): string {
  return process.env.RENTER_PROOF_SECRET ?? '';
}

export function proofsEnabled(): boolean {
  return proofSecret().length >= 32;
}

export function mintRenterProof(email: string, expiresAtSeconds: number, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ e: normalizeEmail(email), x: expiresAtSeconds })).toString('base64url');
  const signature = createHmac('sha256', secret).update(`v1.${payload}`).digest('base64url');
  return `v1.${payload}.${signature}`;
}
