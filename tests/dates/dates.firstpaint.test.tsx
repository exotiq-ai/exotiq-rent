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
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {} }),
  usePathname: () => '/',
  notFound: () => { throw new Error('notFound'); },
}));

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
});
