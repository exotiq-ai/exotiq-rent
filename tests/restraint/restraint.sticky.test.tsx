// MP-16 B1 (auto-review, attempt 2): the Dates sticky bar once drew two hairlines 13px apart: the
// bar's own top border, then a rule on the total inside it, kept to separate the total from the
// cookie row that sat above it.
//
// Owner decision 2026-12-02: the cookie row left the action bars for the foot of each page. The bar
// now holds its content and nothing else, the pinned row draws no rule of its own, and the
// invariant is the simple one: the bar draws exactly one rule at its top, whatever it holds and
// whether or not the cookie row renders (it renders in the step's scroller, never in the bar).
//
// This renders the real Sticky / PinnedRow / PrimaryButton markup with react-dom/server (node env,
// no DOM library in the repo), rebuilds the element tree and counts the elements that draw a top rule.
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const cookie = vi.hoisted(() => ({ renders: false }));
// vitest has no `@/` alias (vitest.config.mts is frozen), so the app's aliased imports are stubbed
// here; tokens stay real. The cookie row is the one switch under test.
vi.mock('@/components/analytics/CookieControls', () => ({
  CookieControls: () => (cookie.renders ? <div data-cookie-controls="row" className="relative -mt-1 mb-1.5">Privacy preferences</div> : null),
}));
vi.mock('@/components/browse/tokens', () => import('../../components/browse/tokens'));
vi.mock('@/components/browse/SiteBar', () => ({ SiteBar: () => null }));
vi.mock('@/components/renters/SavedLink', () => ({ SavedLink: () => null }));
vi.mock('@/domain/booking/config', () => ({ browseEnabled: () => false }));

import { PrimaryButton } from '../../components/drive-exotiq/BookingChrome';
import { BarSummary, PinnedRow, Sticky } from '../../components/drive-exotiq/flow/shared';

type El = { tag: string; cls: string[]; children: El[]; parent: El | null };
const VOID = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);

/** The element tree of server-rendered markup (enough for our own components: no comments, no raw text tags). */
function tree(html: string): El {
  const root: El = { tag: '#root', cls: [], children: [], parent: null };
  let cur = root;
  for (const m of Array.from(html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g))) {
    const [, close, tag, attrs, self] = m;
    if (close) { cur = cur.parent ?? root; continue; }
    const decoded = (/class="([^"]*)"/.exec(attrs)?.[1] ?? '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
    const el: El = { tag, cls: decoded.split(/\s+/).filter(Boolean), children: [], parent: cur };
    cur.children.push(el);
    if (!self && !VOID.has(tag)) cur = el;
  }
  return root;
}
const walk = (el: El): El[] => [el, ...el.children.flatMap(walk)];
const isFirstChild = (el: El | null): boolean => Boolean(el?.parent && el.parent.children[0] === el);

const render = (children: ReactNode, withCookieRow: boolean) => {
  cookie.renders = withCookieRow;
  return tree(renderToStaticMarkup(<Sticky>{children}</Sticky>)).children[0];
};

/** Elements that draw a top rule. */
const topRules = (bar: El): El[] => walk(bar).filter((el) => el.cls.some((c) => c === 'border-t' || c === 'border-y'));

describe('MP-16 B1: one rule at the top of the action bar', () => {
  it('the bar draws one rule whatever it holds, and never holds the cookie row', () => {
    const button = <PrimaryButton>Continue</PrimaryButton>;
    const total = <PinnedRow summary={<BarSummary amountCents={359700} caption="3 days, all fees included" />}>{button}</PinnedRow>;

    for (const cookieRenders of [false, true]) {
      for (const [name, content] of [['total and button', total], ['button only', button]] as const) {
        const bar = render(content, cookieRenders);
        // The bar's own border is the one rule; nothing inside it draws another.
        expect(bar.cls, name).toContain('border-t');
        expect(topRules(bar), `${name}, cookie row ${cookieRenders ? 'rendering' : 'absent'}`).toEqual([bar]);
        // The mocked cookie row is recognisable by its `mb-1.5`: it is not in the bar.
        expect(walk(bar).some((el) => el.cls.includes('mb-1.5')), `${name}: a cookie row in the bar`).toBe(false);
        // The content wrapper is the bar's only child.
        expect(bar.children.map((el) => el.cls.join(' '))).toEqual(['space-y-3']);
      }
    }

    // The button keeps its own padding and gains no positional variants.
    const buttonEl = walk(render(button, false)).find((el) => el.tag === 'button')!;
    expect(buttonEl.cls).toContain('py-4');
    expect(buttonEl.cls.some((c) => c.startsWith('[:first-child>&]') || c.startsWith('first:'))).toBe(false);

    // Planted: a row that draws its own rule doubles the line, and the count catches it.
    const planted = tree('<div class="relative border-t border-line"><div class="space-y-3"><div class="border-t border-line pt-3">x</div></div></div>').children[0];
    expect(topRules(planted)).toHaveLength(2);
  });
});
