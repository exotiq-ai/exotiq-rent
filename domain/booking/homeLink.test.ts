// MP-18 AC12: homeLink() is the 404's tenant-neutral CTA logic, lifted into config.ts so the 404
// and the error boundary share it. The 404's CTA (href and label) is identical before and after,
// in both modes, with and without the env slug; the old mock tenant slug (T-8) never comes back
// on a live deploy. Since defaultTeamSlug() (2026-12-02) the mock demo, which has no `exotiq`
// tenant, falls back to its own demo storefront instead of a 404 that links to another 404.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/drive-exotiq/fonts', () => ({ driveFontClassName: 'font-vars' }));

import { stripComments } from '../../tests/design/lib/scan.mjs';
import { ctaClassName } from '../../components/browse/tokens';
import * as config from './config';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const homeLink = () => (config as unknown as { homeLink: () => { href: string; label: string } }).homeLink();

afterEach(() => vi.unstubAllEnvs());

/** `data` is the data mode: 'supabase' is a live deploy, undefined the mock demo (its default). */
const mode = (site: 'booking' | 'marketplace', slug?: string, data?: 'supabase') => {
  vi.stubEnv('NEXT_PUBLIC_SITE_MODE', site);
  vi.stubEnv('NEXT_PUBLIC_DEFAULT_TEAM_SLUG', slug);
  vi.stubEnv('NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE', data);
};
const MOCK_SLUG = 'desert-exotic-rentals';

describe('MP-18 homeLink (AC12)', () => {
  it('homeLink in marketplace mode', () => {
    for (const slug of [undefined, 'acme']) {
      mode('marketplace', slug);
      expect(homeLink()).toEqual({ href: '/', label: 'Back to Drive Exotiq' });
    }
  });

  it('homeLink in booking mode uses the default team slug', () => {
    mode('booking', 'acme');
    expect(homeLink()).toEqual({ href: '/acme', label: 'Continue browsing' });
    mode('booking', 'exotiq');
    expect(homeLink()).toEqual({ href: '/exotiq', label: 'Continue browsing' });
  });

  it('homeLink falls back to exotiq without the env slug on a live deploy, and to the demo storefront on mock data', () => {
    mode('booking', undefined, 'supabase');
    expect(homeLink()).toEqual({ href: '/exotiq', label: 'Continue browsing' });
    // `??`, exactly as the 404 had it: an unset slug falls back, a set one is used as given.
    vi.unstubAllEnvs();
    vi.stubEnv('NEXT_PUBLIC_DEFAULT_TEAM_SLUG', undefined);
    vi.stubEnv('NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE', 'supabase');
    expect(homeLink()).toEqual({ href: '/exotiq', label: 'Continue browsing' });
    // The mock demo has no `exotiq` tenant: its fallback is its own demo storefront.
    mode('booking', undefined);
    expect(homeLink()).toEqual({ href: `/${MOCK_SLUG}`, label: 'Continue browsing' });
    mode('booking', 'acme');
    expect(homeLink()).toEqual({ href: '/acme', label: 'Continue browsing' });
  });

  it('not-found renders the same call to action in both modes', async () => {
    const NotFound = (await import('../../app/not-found')).default as ComponentType;
    const cases: [Parameters<typeof mode>, string, string][] = [
      [['booking', undefined, 'supabase'], '/exotiq', 'Continue browsing'],
      [['booking', undefined], `/${MOCK_SLUG}`, 'Continue browsing'],
      [['booking', 'acme'], '/acme', 'Continue browsing'],
      [['marketplace', undefined], '/', 'Back to Drive Exotiq'],
      [['marketplace', 'acme'], '/', 'Back to Drive Exotiq'],
    ];
    for (const [[site, slug, data], href, label] of cases) {
      mode(site, slug, data);
      const html = renderToStaticMarkup(createElement(NotFound));
      // The CTA as the 404 renders it (the 2026-12-02 pill shape; href and label as before the lift).
      expect(html, `${site} ${slug} ${data ?? 'mock'}`).toContain(`<a class="mt-6 rounded-full px-7 py-3.5 text-body font-semibold ${ctaClassName}" href="${href}">${label}</a>`);
      expect(html.split(`>${label}</a>`).length - 1).toBe(1);
    }
    // The 404 asks homeLink() instead of keeping its own copy of the rule.
    const notFound = stripComments(readFileSync(join(ROOT, 'app/not-found.tsx'), 'utf8'));
    expect(notFound).toContain('const home = homeLink();');
    expect(notFound).not.toContain('NEXT_PUBLIC_DEFAULT_TEAM_SLUG');
  });

  it('the old mock tenant slug never comes back on a live deploy (T-8)', () => {
    // T-8's harm was a LIVE 404 whose only button led to the mock tenant (itself a 404 there). The
    // failure surfaces never name the slug; config.ts names it once, as the mock arm of
    // defaultTeamSlug(), behind the same data-mode switch that picks mock data.
    for (const rel of ['app/not-found.tsx', 'app/error.tsx', 'app/booking/[bookingId]/not-found.tsx', 'app/[operatorSlug]/[vehicleSlug]/not-found.tsx']) {
      if (!existsSync(join(ROOT, rel))) continue;
      expect(stripComments(readFileSync(join(ROOT, rel), 'utf8')), rel).not.toContain(MOCK_SLUG);
    }
    const configSrc = stripComments(readFileSync(join(ROOT, 'domain/booking/config.ts'), 'utf8'));
    expect(configSrc.split(MOCK_SLUG).length - 1, 'config.ts names the mock slug once').toBe(1);
    expect(configSrc).toContain(`process.env.NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE === 'supabase' ? 'exotiq' : '${MOCK_SLUG}'`);
    // Live, no slug: the Exotiq tenant, never the mock one; a set slug is used as given.
    mode('booking', undefined, 'supabase');
    expect(homeLink().href).toBe('/exotiq');
    expect(homeLink().href).not.toContain(MOCK_SLUG);
    mode('booking', 'acme', 'supabase');
    expect(homeLink().href).toBe('/acme');
    // Mock data, no slug: the demo storefront the mock root redirect also lands on.
    mode('booking', undefined);
    expect(homeLink().href).toBe(`/${MOCK_SLUG}`);
  });
});
