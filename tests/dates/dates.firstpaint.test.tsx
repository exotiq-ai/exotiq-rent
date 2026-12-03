// The Dates step's first paint must not depend on the time zone it is rendered in.
//
// Added 2026-12-02 (design review, round 4). The step read "today" from the clock in local time
// while it rendered. The server renders in UTC, and through an evening in the Americas UTC is
// already tomorrow, so the page the server sent and the page the browser built disagreed about
// which days are past, which day is today and which day holds the Tab stop. React reported the
// mismatch (error 418) and rebuilt the whole page in the browser, on every load from about
// 4pm Pacific or 7pm Eastern until local midnight. No test rendered the step in two zones, and
// every review captured its evidence earlier in the day.
//
// The rule now: the first paint uses the UTC date on both sides; the renter's own date takes over
// in an effect after mount. This test renders the first paint as a server in UTC and as a browser
// in Los Angeles at an instant when the two disagree about the date, and wants the same markup.
// react-dom/server, no browser and no DOM library (the house rule since MP-16).
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/analytics/PostHogInit', () => ({
  useCookieConsent: () => ({ ready: false, visibility: 'hidden', choice: { analytics: false, marketing: false }, gpc: false, choose() {}, activeDetails: null, setActiveDetails() {} }),
}));
vi.mock('@/components/drive-exotiq/fonts', () => ({ driveFontClassName: 'font-vars' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {} }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error('notFound'); },
}));

import { createElement } from 'react';
import { BookingFlow } from '@/components/drive-exotiq/BookingFlow';
import { DatesStep } from '@/components/drive-exotiq/flow/DatesStep';
import { createInitialCart } from '@/domain/booking/mockData';
import { OPERATOR, VEHICLE } from '../fees/fixtures';

const noop = () => {};
// 00:30 UTC on December 3 is 19:30 on December 2 in New York and 16:30 in Los Angeles.
const EVENING_IN_THE_AMERICAS = '2026-12-03T00:30:00.000Z';
const zoneBefore = process.env.TZ;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(EVENING_IN_THE_AMERICAS));
  vi.stubEnv('NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE', 'mock');
});
afterAll(() => {
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('the Dates step paints the same first frame in every time zone', () => {
  it('a server in UTC and a browser in an American evening agree', () => {
    process.env.TZ = 'UTC';
    expect(new Date().getDate(), 'the clock is not where this test needs it').toBe(3);
    // One cart for both renders: this test is about the step, not about the mock cart's own dates.
    const cart = createInitialCart({ operator: OPERATOR, vehicle: VEHICLE });
    const server = renderToStaticMarkup(<DatesStep cart={cart} setCart={noop} next={noop} />);

    process.env.TZ = 'America/Los_Angeles';
    // The condition is live: at this instant the two zones name different days.
    expect(new Date().getDate(), 'the zone switch did not take effect').toBe(2);
    const browser = renderToStaticMarkup(<DatesStep cart={cart} setCart={noop} next={noop} />);

    expect(browser).toBe(server);
    // And the frame is a real calendar, with the UTC day as its "today" until the effect runs.
    expect(server).toContain('data-iso="2026-12-03"');
    expect(server).toMatch(/aria-current="date"[^>]*data-iso="2026-12-03"|data-iso="2026-12-03"[^>]*aria-current="date"/);
  });

  // Round 5 of the same review: the step alone was not the whole page. The flow around it also read
  // the local date while it rendered, to decide whether dates carried in the address are still
  // bookable. A pickup "today" is today in Los Angeles and yesterday in UTC, so the server dropped
  // the dates and the browser kept them: a different first frame again. Both sides now judge by the
  // UTC date at first paint, and the renter's own date decides in an effect after mount.
  it('the whole flow, opened with a pickup today in the address, paints the same first frame in both zones', () => {
    const carried = { start: '2026-12-02', end: '2026-12-05' };
    const paint = () => renderToStaticMarkup(createElement(BookingFlow, { operator: OPERATOR, vehicle: VEHICLE, initialDates: carried }));
    process.env.TZ = 'UTC';
    expect(new Date().getDate()).toBe(3);
    const server = paint();
    process.env.TZ = 'America/Los_Angeles';
    expect(new Date().getDate()).toBe(2);
    const browser = paint();
    expect(browser).toBe(server);
    // The first frame is the empty step on both sides (the pickup day is past in UTC); the effect
    // then restores the range for the renter in Los Angeles.
    expect(server).toContain('Choose a day');
  });

  it('and with dates that are bookable in both zones it paints them in both', () => {
    const carried = { start: '2026-12-10', end: '2026-12-13' };
    const paint = () => renderToStaticMarkup(createElement(BookingFlow, { operator: OPERATOR, vehicle: VEHICLE, initialDates: carried }));
    process.env.TZ = 'UTC';
    const server = paint();
    process.env.TZ = 'America/Los_Angeles';
    const browser = paint();
    expect(browser).toBe(server);
    expect(server).not.toContain('Choose a day');
  });
});
