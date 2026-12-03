// The frame's width at each screen size, read from the COMPILED stylesheet, not from its class
// string. Added 2026-12-02 after a tablet rule (a 720px column from 640px wide) was written as an
// arbitrary media variant: Tailwind emits those after the `lg:` rules, so it also won on every
// laptop and the storefront and car page shipped to a preview as a 720px strip. Every other frame
// test compares class strings or saved markup, and none of them could see it.
//
// How it reads the cascade: the frame is rendered with react-dom/server, its classes are compiled
// with the project's own Tailwind config, and the rules that match the element at a given viewport
// are applied in stylesheet order (each is a single class, so the last one wins). No browser and
// no DOM library, the house rule since MP-16.
import { createElement, type ComponentType, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/analytics/PostHogInit', () => ({
  useCookieConsent: () => ({ ready: false, visibility: 'hidden', choice: { analytics: false, marketing: false }, gpc: false, choose() {}, activeDetails: null, setActiveDetails() {} }),
}));
vi.mock('@/components/drive-exotiq/fonts', () => ({ driveFontClassName: 'font-vars' }));
vi.mock('next/navigation', () => ({ usePathname: () => '/exotiq', useRouter: () => ({ push() {}, back() {}, replace() {}, refresh() {} }) }));

import { BookingChrome, PhoneViewport } from '@/components/drive-exotiq/BookingChrome';
import config from '../../tailwind.config';
import { compileWith } from '../design/lib/scan.mjs';
import { classes, elements, parseHtml } from '../fees/fixtures';

type Viewport = { w: number; h: number };
type Node = { type: string; name?: string; params?: string; parent?: Node };

/** One media condition against a viewport. Lengths in px, or in em/rem at the default 16px. */
function conditionHolds(condition: string, v: Viewport): boolean {
  const m = /^\(\s*(min|max)-(width|height)\s*:\s*([\d.]+)(px|em|rem)\s*\)$/.exec(condition.trim());
  if (!m) throw new Error(`unreadable media condition: ${condition}`);
  const limit = Number(m[3]) * (m[4] === 'px' ? 1 : 16);
  const size = m[2] === 'width' ? v.w : v.h;
  return m[1] === 'min' ? size >= limit : size <= limit;
}
/** A media query as Tailwind writes them: conditions joined by `and`, optionally `not all and (...)`. */
function mediaHolds(params: string, v: Viewport): boolean {
  const negated = /^not all and /.test(params.trim());
  const body = params.trim().replace(/^not all and /, '');
  const all = body.split(/\s+and\s+/).every((c) => conditionHolds(c, v));
  return negated ? !all : all;
}

/** The value of `prop` on an element with these classes at this viewport, by stylesheet order. */
async function resolved(classList: string[], prop: string, v: Viewport): Promise<string | undefined> {
  const { rules } = await compileWith(config, classList);
  let value: string | undefined;
  for (const { selector, decls, rule } of rules) {
    const cls = selector.replace(/\\(.)/g, '$1').replace(/^\./, '');
    if (!classList.includes(cls)) continue;
    let applies = true;
    for (let p = (rule as Node).parent; p; p = p.parent) {
      // An arbitrary variant written without a space (`@media(min-height:600px)`) is parsed with its
      // condition inside the at-rule's name, so the condition is read from the name and the params.
      if (p.type !== 'atrule' || !p.name?.startsWith('media')) continue;
      if (!mediaHolds(`${p.name.slice('media'.length)} ${p.params ?? ''}`.trim(), v)) applies = false;
    }
    if (!applies) continue;
    const hit = decls.find((d: string) => d.startsWith(`${prop}:`));
    if (hit) value = hit.slice(prop.length + 1);
  }
  return value;
}

const Frame = PhoneViewport as unknown as ComponentType<Record<string, unknown>>;
const Chrome = BookingChrome as unknown as ComponentType<Record<string, unknown>>;
const child: ReactNode = <p data-probe>child</p>;
/** The frame is the one element that is a full-height column. */
function frameClasses(html: string): string[] {
  const frame = elements(parseHtml(html)).find((e) => e.tag === 'div' && classes(e).includes('h-dvh') && classes(e).includes('flex-col'));
  if (!frame) throw new Error('frame not found');
  return classes(frame);
}

const PHONE: Viewport = { w: 390, h: 844 };
const SMALL_PHONE: Viewport = { w: 320, h: 568 };
const LANDSCAPE: Viewport = { w: 844, h: 390 };
const TABLET: Viewport = { w: 768, h: 1024 };
const LAPTOPS: Viewport[] = [{ w: 1024, h: 768 }, { w: 1280, h: 800 }, { w: 1366, h: 768 }, { w: 1440, h: 900 }, { w: 1920, h: 1080 }];

describe('the frame is as wide as each screen size means it to be (compiled stylesheet)', () => {
  it('storefront and car page: a phone column, a 720px tablet column, and the full page on every laptop', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq', roomy: true }, child)));
    expect(await resolved(frame, 'max-width', PHONE)).toBe('480px');
    expect(await resolved(frame, 'max-width', SMALL_PHONE)).toBe('480px');
    // A phone on its side is wide but short: it keeps the phone column.
    expect(await resolved(frame, 'max-width', LANDSCAPE)).toBe('480px');
    expect(await resolved(frame, 'max-width', TABLET)).toBe('720px');
    for (const laptop of LAPTOPS) expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('1200px');
  });

  it('a page that did not ask for the tablet column keeps the phone column up to the laptop layout', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq' }, child)));
    expect(await resolved(frame, 'max-width', TABLET)).toBe('480px');
    for (const laptop of LAPTOPS) expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('1200px');
  });

  it('booking steps: the phone column, then the 540px panel on every laptop', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Chrome, { step: 1, closeHref: '/exotiq' }, child)));
    expect(await resolved(frame, 'max-width', PHONE)).toBe('480px');
    expect(await resolved(frame, 'max-width', TABLET)).toBe('480px');
    for (const laptop of LAPTOPS) expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('540px');
  });

  it('the car page lets go of its fixed height in a short phone window, and nowhere else', async () => {
    // 2026-12-02 (design review, round 3): held sideways, a phone gave the car page 220px between its
    // header and its bar. There the frame takes its content's height and the page scrolls, as the
    // booking steps do. The storefront does not ask for it: its list keeps its own scroller.
    const car = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq', roomy: true, loose: true }, child)));
    expect(await resolved(car, 'height', LANDSCAPE)).toBe('auto');
    expect(await resolved(car, 'overflow', LANDSCAPE)).toBe('visible');
    expect(await resolved(car, 'max-width', LANDSCAPE)).toBe('480px');
    for (const upright of [PHONE, SMALL_PHONE, TABLET]) {
      expect(await resolved(car, 'height', upright), `${upright.w}x${upright.h}`).toBe('100dvh');
      expect(await resolved(car, 'overflow', upright), `${upright.w}x${upright.h}`).toBe('hidden');
    }
    for (const laptop of [...LAPTOPS, { w: 1280, h: 480 }]) expect(await resolved(car, 'height', laptop), `${laptop.w}x${laptop.h}`).toBe('auto');
    const storefront = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq', roomy: true }, child)));
    expect(await resolved(storefront, 'height', LANDSCAPE)).toBe('100dvh');
  });

  it('the reader is honest: a rule that leaks past its band is caught', async () => {
    // The rule as it was first written: no upper bound, so it still applies on a laptop.
    const leaky = ['max-w-[480px]', 'sm:[@media(min-height:600px)]:max-w-[720px]', 'lg:max-w-[1200px]'];
    expect(await resolved(leaky, 'max-width', { w: 1440, h: 900 })).toBe('720px');
    const bounded = ['max-w-[480px]', 'sm:max-lg:[@media(min-height:600px)]:max-w-[720px]', 'lg:max-w-[1200px]'];
    expect(await resolved(bounded, 'max-width', { w: 1440, h: 900 })).toBe('1200px');
    expect(await resolved(bounded, 'max-width', TABLET)).toBe('720px');
  });
});
