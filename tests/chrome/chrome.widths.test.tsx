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

import { ListingGrid } from '@/components/browse/ListingGrid';
import { BookingChrome, PhoneViewport } from '@/components/drive-exotiq/BookingChrome';
import { carSidewaysFrameClassName } from '@/components/drive-exotiq/VehicleEntryPage';
import { datesSidewaysFrameClassName, driverSidewaysFrameClassName, reviewSidewaysFrameClassName } from '@/components/drive-exotiq/flow/shared';
import { storefrontSidewaysFrameClassName } from '@/components/browse/storefrontFrame';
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

/** A selector as written in the stylesheet, back to the class as written in the markup: `\\2c ` is a comma, `\\[` is `[`. */
const unescapeCss = (selector: string) => selector.replace(/\\([0-9a-fA-F]{1,6}) ?/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16))).replace(/\\(.)/g, '$1');

/** The value of `prop` on an element with these classes at this viewport, by stylesheet order. */
async function resolved(classList: string[], prop: string, v: Viewport): Promise<string | undefined> {
  const { rules } = await compileWith(config, classList);
  let value: string | undefined;
  for (const { selector, decls, rule } of rules) {
    const cls = unescapeCss(selector).replace(/^\./, '');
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

/**
 * The value of `prop` that the frame gives one of its descendants at this viewport. The frame says
 * such things with selector variants (`lg:[&_[data-chrome=pinned-bar]]:sticky`), which compile to
 * the class followed by the rest of the selector; `resolved` above reads only the frame's own
 * rules. `descendant` is that rest as the stylesheet writes it, combinator included:
 * ` [data-chrome=pinned-bar]` for a descendant, `>div:last-child` for a child.
 */
async function resolvedInside(classList: string[], descendant: string, prop: string, v: Viewport): Promise<string | undefined> {
  const { rules } = await compileWith(config, classList);
  let value: string | undefined;
  for (const { selector, decls, rule } of rules) {
    if (!selector.endsWith(descendant) || !classList.includes(unescapeCss(selector.slice(1, -descendant.length)))) continue;
    let applies = true;
    for (let p = (rule as Node).parent; p; p = p.parent) {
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
    // A phone on its side is wide but short. It kept the phone column until the owner held his own
    // phone sideways (2026-12-02): now the frame takes the whole width there (see `sideways:`).
    expect(await resolved(frame, 'max-width', LANDSCAPE)).toBe('none');
    expect(await resolved(frame, 'max-width', TABLET)).toBe('720px');
    for (const laptop of LAPTOPS) expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('1200px');
  });

  it('a page that did not ask for the tablet column keeps the phone column up to the laptop layout', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq' }, child)));
    expect(await resolved(frame, 'max-width', TABLET)).toBe('480px');
    for (const laptop of LAPTOPS) expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('1200px');
  });

  it('booking steps: the phone column, the 720px tablet column, then the 540px panel on every laptop', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Chrome, { step: 1, closeHref: '/exotiq' }, child)));
    expect(await resolved(frame, 'max-width', PHONE)).toBe('480px');
    // 2026-12-03: an upright tablet showed the car page 720px wide and then the booking steps as a
    // 480px strip with a band of empty screen on each side. The steps take the tablet column too.
    expect(await resolved(frame, 'max-width', TABLET)).toBe('720px');
    for (const laptop of LAPTOPS) expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('540px');
  });

  // Owner decision 2026-12-02: a screen held sideways gets a layout of its own (`sideways:` in
  // tailwind.config.ts: at least 568px wide, under the laptop layout, and no taller than 45em).
  // The height bound was 31.25em until 2026-12-03: a window 500 to 720px tall and under 1024px wide
  // (a small tablet or a folding phone held sideways) then got neither this layout nor room for the
  // upright one. These read the frame's real display, height and width at such sizes, and at the
  // sizes on either side that must NOT get it: upright phones, an upright phone whose on-screen
  // keyboard has left a window wider than it is tall, upright tablets and laptops.
  const SIDEWAYS: Viewport[] = [LANDSCAPE, { w: 915, h: 300 }, { w: 667, h: 375 }, { w: 568, h: 320 }, { w: 932, h: 430 }, { w: 720, h: 540 }, { w: 960, h: 600 }, { w: 841, h: 673 }, { w: 1000, h: 720 }];
  const UPRIGHT_PHONES: Viewport[] = [PHONE, SMALL_PHONE, { w: 360, h: 300 }, { w: 412, h: 380 }, { w: 540, h: 720 }];
  const UPRIGHT_TABLETS: Viewport[] = [TABLET, { w: 600, h: 960 }, { w: 800, h: 721 }, { w: 834, h: 1194 }, { w: 1000, h: 1366 }];
  const NOT_SIDEWAYS: Viewport[] = [...UPRIGHT_PHONES, ...UPRIGHT_TABLETS];

  it('a page with no sideways layout of its own keeps its scroller sideways and takes the whole width', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq', roomy: true }, child)));
    for (const v of SIDEWAYS) {
      expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('none');
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('100dvh');
      expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('flex');
    }
    for (const v of UPRIGHT_PHONES) expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('480px');
    // The tablet column begins where the sideways layout ends: the two never both apply.
    for (const v of UPRIGHT_TABLETS) expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('720px');
  });

  it('the storefront scrolls with the window sideways, and inside its frame everywhere else below the laptop layout', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq', roomy: true, frameClassName: storefrontSidewaysFrameClassName }, child)));
    for (const v of SIDEWAYS) {
      expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('none');
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('auto');
      expect(await resolved(frame, 'overflow', v), `${v.w}x${v.h}`).toBe('visible');
      // The page is pulled up beside the lockup, whose bar shrinks to the lockup itself.
      expect(await resolvedInside(frame, '>div:last-child', 'margin-top', v), `${v.w}x${v.h}`).toBe('-3.25rem');
      expect(await resolvedInside(frame, '>[data-chrome=mobile-bar]', 'width', v), `${v.w}x${v.h}`).toBe('fit-content');
    }
    for (const v of NOT_SIDEWAYS) {
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('100dvh');
      expect(await resolved(frame, 'overflow', v), `${v.w}x${v.h}`).toBe('hidden');
      expect(await resolvedInside(frame, '>div:last-child', 'margin-top', v), `${v.w}x${v.h}`).toBeUndefined();
    }
  });

  // 2026-12-03: found on the live site with a full fleet. The grid said `sideways:grid-cols-3` beside
  // `sm:grid-cols-2`, and Tailwind emits the width variants after a plugin's own, so from 640px wide
  // a sideways phone got two cars across and only the narrowest (568 to 639px) got three, cramped.
  // No test read the grid's columns. This one reads them from the compiled stylesheet.
  it('the storefront grid: how many cars across at each screen size', async () => {
    const Grid = ListingGrid as unknown as ComponentType<Record<string, unknown>>;
    const gridClasses = (wide: boolean) => {
      const grid = elements(parseHtml(renderToStaticMarkup(createElement(Grid, { listings: [], variant: 'storefront', wide })))).find((e) => e.tag === 'div' && classes(e).includes('grid'));
      if (!grid) throw new Error('grid not found');
      return classes(grid);
    };
    const across = async (cls: string[], v: Viewport) => Number(/repeat\((\d+)/.exec((await resolved(cls, 'grid-template-columns', v)) ?? '')?.[1]);
    const full = gridClasses(true); // six cars or more
    const small = gridClasses(false);
    const want: [Viewport, number, number][] = [
      // viewport, a full fleet, a small fleet
      [SMALL_PHONE, 1, 1],
      [PHONE, 1, 1],
      [{ w: 568, h: 320 }, 2, 2],
      [{ w: 667, h: 375 }, 2, 2],
      [{ w: 740, h: 360 }, 2, 2],
      // Sideways from 768px: three for every fleet (2026-12-03). Two across there left each photo
      // taller than the screen had room for, with no name or price on the first screen.
      [LANDSCAPE, 3, 3],
      [{ w: 915, h: 412 }, 3, 3],
      [{ w: 932, h: 430 }, 3, 3],
      // Short and wide but not a phone: the same sideways rule since 2026-12-03.
      [{ w: 720, h: 540 }, 2, 2],
      [{ w: 960, h: 600 }, 3, 3],
      [{ w: 841, h: 673 }, 3, 3],
      [{ w: 600, h: 960 }, 1, 1],
      [TABLET, 2, 2],
      [{ w: 1024, h: 768 }, 2, 2],
      [{ w: 1280, h: 800 }, 3, 2],
      [{ w: 1440, h: 900 }, 3, 2],
    ];
    for (const [v, fullFleet, smallFleet] of want) {
      expect(await across(full, v), `full fleet at ${v.w}x${v.h}`).toBe(fullFleet);
      expect(await across(small, v), `small fleet at ${v.w}x${v.h}`).toBe(smallFleet);
    }
    // The fault this guards: the plain sideways rule loses to `sm:` from 640px wide.
    expect(await across(['grid', 'grid-cols-1', 'sm:grid-cols-2', 'sideways:grid-cols-3'], LANDSCAPE)).toBe(2);
  });

  it('the car page is a two-column grid on a scrolling page sideways, and the pinned-bar column everywhere else below the laptop layout', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Frame, { layout: 'page', closeHref: '/exotiq', roomy: true, frameClassName: carSidewaysFrameClassName }, child)));
    for (const v of SIDEWAYS) {
      expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('grid');
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('auto');
      expect(await resolved(frame, 'overflow', v), `${v.w}x${v.h}`).toBe('visible');
      expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('none');
    }
    for (const v of NOT_SIDEWAYS) {
      expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('flex');
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('100dvh');
      expect(await resolved(frame, 'overflow', v), `${v.w}x${v.h}`).toBe('hidden');
    }
    for (const laptop of [...LAPTOPS, { w: 1280, h: 480 }]) {
      expect(await resolved(frame, 'display', laptop), `${laptop.w}x${laptop.h}`).toBe('flex');
      expect(await resolved(frame, 'height', laptop), `${laptop.w}x${laptop.h}`).toBe('auto');
      expect(await resolved(frame, 'max-width', laptop), `${laptop.w}x${laptop.h}`).toBe('1200px');
    }
  });

  it('the Dates step is a two-column grid on a scrolling page sideways, the pinned column on phones and tablets, and a panel as tall as its step on laptops', async () => {
    const frame = frameClasses(renderToStaticMarkup(createElement(Chrome, { step: 1, closeHref: '/exotiq', frameClassName: datesSidewaysFrameClassName }, child)));
    for (const v of SIDEWAYS) {
      expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('grid');
      expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('none');
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('auto');
      expect(await resolved(frame, 'overflow', v), `${v.w}x${v.h}`).toBe('visible');
    }
    for (const v of UPRIGHT_PHONES) {
      expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('flex');
      expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('480px');
    }
    for (const v of UPRIGHT_TABLETS) {
      expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('flex');
      expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('720px');
      expect(await resolved(frame, 'height', v), `${v.w}x${v.h}`).toBe('100dvh');
      expect(await resolved(frame, 'overflow', v), `${v.w}x${v.h}`).toBe('hidden');
    }
    // 2026-12-03: from 1024px (a laptop, and a tablet held sideways) the panel was a fixed height
    // with the step scrolling inside it; at ordinary heights that cut the calendar's last weeks and
    // hid the pickup times under the bar. Now the panel is as tall as its step, the old height is
    // its floor, the page scrolls, and the bar stays at the foot of the window.
    for (const laptop of [...LAPTOPS, { w: 1024, h: 698 }, { w: 1180, h: 820 }]) {
      const at = `${laptop.w}x${laptop.h}`;
      expect(await resolved(frame, 'display', laptop), at).toBe('flex');
      expect(await resolved(frame, 'max-width', laptop), at).toBe('540px');
      expect(await resolved(frame, 'height', laptop), at).toBe('auto');
      expect(await resolved(frame, 'overflow', laptop), at).toBe('visible');
      expect((await resolved(frame, 'min-height', laptop))?.replace(/\s+/g, ''), at).toBe('min(880px,calc(100dvh-8.5rem))');
      expect(await resolvedInside(frame, ' [data-chrome=pinned-bar]', 'position', laptop), at).toBe('sticky');
      expect(await resolvedInside(frame, ' [data-chrome=pinned-bar]', 'bottom', laptop), at).toBe('0px');
    }
    // Below the laptop layout the frame gives the bar no position: it is the in-flow recipe alone.
    for (const v of [...UPRIGHT_PHONES, ...UPRIGHT_TABLETS, ...SIDEWAYS]) {
      expect(await resolvedInside(frame, ' [data-chrome=pinned-bar]', 'position', v), `${v.w}x${v.h}`).toBeUndefined();
      expect(await resolvedInside(frame, ' [data-chrome=pinned-bar]', 'bottom', v), `${v.w}x${v.h}`).toBeUndefined();
    }
  });

  it('the Driver and Review steps take the whole width sideways too', async () => {
    // Until 2026-12-03 they stayed a 480px column in the middle of a sideways screen.
    const driver = frameClasses(renderToStaticMarkup(createElement(Chrome, { step: 2, closeHref: '/exotiq', frameClassName: driverSidewaysFrameClassName }, child)));
    const review = frameClasses(renderToStaticMarkup(createElement(Chrome, { step: 3, closeHref: '/exotiq', frameClassName: reviewSidewaysFrameClassName }, child)));
    for (const v of SIDEWAYS) {
      const at = `${v.w}x${v.h}`;
      expect(await resolved(driver, 'display', v), at).toBe('grid');
      expect(await resolved(review, 'display', v), at).toBe('flex');
      for (const frame of [driver, review]) {
        expect(await resolved(frame, 'max-width', v), at).toBe('none');
        expect(await resolved(frame, 'height', v), at).toBe('auto');
        expect(await resolved(frame, 'overflow', v), at).toBe('visible');
      }
      // Continue sits beside the notes; the request button closes the right-hand column.
      expect(await resolvedInside(driver, ' [data-chrome=pinned-bar]', 'grid-column-start', v), at).toBe('2');
      expect((await resolvedInside(review, ' [data-chrome=pinned-bar]', 'width', v))?.replace(/\s+/g, ''), at).toBe('calc(50%-0.75rem)');
    }
    for (const frame of [driver, review]) {
      for (const v of UPRIGHT_PHONES) expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('480px');
      for (const v of UPRIGHT_TABLETS) expect(await resolved(frame, 'max-width', v), `${v.w}x${v.h}`).toBe('720px');
      for (const v of NOT_SIDEWAYS) expect(await resolved(frame, 'display', v), `${v.w}x${v.h}`).toBe('flex');
    }
  });

  it('the reader is honest: a rule that leaks past its band is caught', async () => {
    // The rule as it was first written: no upper bound, so it still applies on a laptop.
    const leaky = ['max-w-[480px]', 'sm:[@media(min-height:600px)]:max-w-[720px]', 'lg:max-w-[1200px]'];
    expect(await resolved(leaky, 'max-width', { w: 1440, h: 900 })).toBe('720px');
    const bounded = ['max-w-[480px]', 'sm:max-lg:[@media(min-height:600px)]:max-w-[720px]', 'lg:max-w-[1200px]'];
    expect(await resolved(bounded, 'max-width', { w: 1440, h: 900 })).toBe('1200px');
    expect(await resolved(bounded, 'max-width', TABLET)).toBe('720px');
    // The rule as it stands since 2026-12-03: from 568px wide, and only above the sideways height.
    const today = ['max-w-[480px]', 'min-[568px]:max-lg:[@media(min-height:45.01em)]:max-w-[720px]', 'sideways:max-w-none', 'lg:max-w-[1200px]'];
    expect(await resolved(today, 'max-width', { w: 1440, h: 900 })).toBe('1200px');
    expect(await resolved(today, 'max-width', TABLET)).toBe('720px');
    expect(await resolved(today, 'max-width', { w: 960, h: 600 })).toBe('none');
    expect(await resolved(today, 'max-width', { w: 960, h: 721 })).toBe('720px');
    // The old lower bound of 600px would have beaten the sideways rule in a window 600 to 720px tall.
    const overlapping = ['max-w-[480px]', 'sm:max-lg:[@media(min-height:600px)]:max-w-[720px]', 'sideways:max-w-none'];
    expect(await resolved(overlapping, 'max-width', { w: 960, h: 600 })).toBe('720px');
  });
});
