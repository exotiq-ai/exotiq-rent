// MP-26 AC15: the how-it-works order and the identity copy match the real lifecycle. Identity is
// offered from the moment a booking exists (ConfirmationScreen renders IdentityVerificationCard for
// every non-terminal booking), so it is step 03 and the payment link 04; DriverStep stops promising
// verification "right after payment". Renders with react-dom/server; the copy sweep reads source
// with comments stripped.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/analytics/PostHogInit', () => ({
  useCookieConsent: () => ({ ready: false, visibility: 'hidden', choice: { analytics: false, marketing: false }, gpc: false, choose() {}, activeDetails: null, setActiveDetails() {} }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {} }),
  usePathname: () => '/',
  notFound: () => { throw new Error('notFound'); },
}));

import { VehicleEntryPage } from '@/components/drive-exotiq/VehicleEntryPage';
import { DriverStep } from '@/components/drive-exotiq/flow/DriverStep';
import { stripComments } from '../design/lib/scan.mjs';
import { NOW_ISO, OPERATOR, VEHICLE, type El, classes, elements, fixture, norm, parseHtml, reviewCartOf, textOf } from './fixtures';
import { REPO } from './goldens';

const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8');
const VEP = 'components/drive-exotiq/VehicleEntryPage.tsx';
const DRIVER = 'components/drive-exotiq/flow/DriverStep.tsx';
const SENTENCE = "You'll verify your identity right after you request the booking — takes about two minutes, have your license ready.";
// The same four steps in the same order, in the 2026-12-02 wording.
const ORDER = ['Pick your dates and pickup time.', `${OPERATOR.name} reviews your request.`, 'Verify your ID (about 2 minutes).', 'Pay from the secure link we email once approved.'];

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW_ISO));
  vi.stubEnv('NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE', 'mock');
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/**
 * The how-it-works steps as rendered: [position|the list classes that number it, text].
 * 2026-12-02 (owner decision, look option A chosen from mockups): the four steps are a plain numbered
 * list, so the number is the list's own marker (an <ol> with list-decimal, its markers text-faint)
 * where it was a hand-set "01" span on each row. The four sentences and their order did not change.
 */
export function howItWorks(html: string): [string, string][] {
  const root = parseHtml(html);
  const heading = elements(root).find((e) => e.tag === 'h2' && norm(textOf(e)) === 'How it works');
  const list = heading?.parent?.children.find((c): c is El => typeof c !== 'string' && c.tag === 'ol');
  if (!list) return [];
  const numbering = classes(list).filter((c) => c === 'list-decimal' || c === 'marker:text-faint').sort().join(' ');
  return list.children
    .filter((c): c is El => typeof c !== 'string' && c.tag === 'li')
    .map((item, i) => [`${i + 1}|${numbering}`, norm(textOf(item))] as [string, string]);
}

/** "after payment" anywhere in the renter tree's comment-stripped source (literals and JSX text alike). */
export function afterPaymentHits(files: Record<string, string>): string[] {
  return Object.entries(files).filter(([, text]) => /after payment/i.test(stripComments(text))).map(([rel]) => rel);
}

function renterSources(): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const e of readdirSync(join(REPO, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (rel !== 'components/marketplace' && rel !== 'components/analytics') walk(rel); } else if (/\.tsx?$/.test(e.name)) out[rel] = read(rel);
    }
  };
  walk('components');
  walk('app');
  return out;
}

describe('MP-26 lifecycle copy (AC15)', () => {
  it('how it works puts identity at 03 and the payment link at 04 and the driver step stops saying after payment', async () => {
    const problems: string[] = [];

    // The vehicle page as rendered (mock mode).
    const page = renderToStaticMarkup(await VehicleEntryPage({ operatorSlug: OPERATOR.slug, vehicleSlug: VEHICLE.slug }));
    const rows = howItWorks(page);
    const want = ORDER.map((t, i) => [`${i + 1}|list-decimal marker:text-faint`, t]);
    if (JSON.stringify(rows) !== JSON.stringify(want)) problems.push(`how it works: ${JSON.stringify(rows)}`);
    // The numbers are the list's own (2026-12-02): no hand-set "01" span is left beside them.
    if (/0\{index \+ 1\}/.test(stripComments(read(VEP)))) problems.push('how it works: the hand-set 0{index + 1} numerals are back beside the numbered list');

    // The driver step: heading unchanged, the identity sentence true. Since 2026-12-02 the two are the
    // label and the value of one detail row (spans), where they were a div and its sibling p.
    const driver = parseHtml(renderToStaticMarkup(<DriverStep cart={reviewCartOf(fixture('FX-T1S1P1'))} setCart={() => {}} next={() => {}} />));
    const heading = elements(driver).find((e) => (e.tag === 'div' || e.tag === 'span') && norm(textOf(e)) === 'ID check comes after booking');
    if (!heading) problems.push('DriverStep: the heading "ID check comes after booking" changed');
    const sentence = heading?.parent?.children.find((c): c is El => typeof c !== 'string' && c !== heading && (c.tag === 'p' || c.tag === 'span'));
    if (!sentence || norm(textOf(sentence)) !== SENTENCE) problems.push(`DriverStep: identity sentence "${sentence ? norm(textOf(sentence)) : ''}"`);
    if (/post-payment/i.test(read(DRIVER))) problems.push('DriverStep: a comment still says identity is post-payment');

    // No "after payment" left in the renter tree (marketplace and analytics excluded).
    for (const rel of afterPaymentHits(renterSources())) problems.push(`${rel}: says "after payment"`);

    // Planted: third and fourth swapped back, a list that is not numbered, hand-set numerals, "after payment" in a literal.
    const list = (items: string[], cls = 'mt-2 list-decimal marker:text-faint') => `<div><h2>How it works</h2><ol class="${cls}">${items.map((t) => `<li class="pl-1">${t}</li>`).join('')}</ol></div>`;
    expect(howItWorks(list(ORDER))).toEqual(want);
    expect(howItWorks(list([ORDER[0], ORDER[1], ORDER[3], ORDER[2]]))).not.toEqual(want);
    expect(howItWorks(list(ORDER, 'mt-2 list-none'))).not.toEqual(want);
    expect(/0\{index \+ 1\}/.test('<span className="text-faint">0{index + 1}</span>')).toBe(true);
    expect(afterPaymentHits({ 'x.tsx': "const a = 'Verify right after payment';", 'y.tsx': '// after payment, in a comment' })).toEqual(['x.tsx']);
    expect(afterPaymentHits({ 'z.tsx': '<p>You&apos;ll verify your identity right after payment</p>' })).toEqual(['z.tsx']);

    expect(problems).toEqual([]);
  });
});
