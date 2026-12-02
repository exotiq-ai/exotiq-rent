import { NextResponse } from 'next/server';
import { siteUrl } from '@/domain/booking/config';
import { AccountError } from './service';

export const NO_STORE = { 'Cache-Control': 'no-store' };

/** Same rule as the renter capture route: a JSON body from one of this deploy's own origins. */
export function sameOrigin(request: Request): boolean {
  const type = (request.headers.get('content-type') ?? '').toLowerCase();
  if (!type.startsWith('application/json')) return false;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = request.headers.get('origin');
  if (origin) {
    const allowed = new Set([siteUrl(), new URL(request.url).origin, process.env.DEPLOY_PRIME_URL ?? '', process.env.DEPLOY_URL ?? ''].filter(Boolean).map((u) => u.replace(/\/+$/, '')));
    if (!allowed.has(origin)) return false;
  }
  return true;
}

export function clientIp(request: Request): string {
  return request.headers.get('x-nf-client-connection-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (raw.length > 4096) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function failure(error: unknown): NextResponse {
  if (error instanceof AccountError) return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
  console.error('[accounts] failed', error instanceof Error ? error.message : 'error');
  return NextResponse.json({ error: 'Something went wrong. Try again in a moment.' }, { status: 500, headers: NO_STORE });
}
