'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { BookingChrome, Money } from './BookingChrome';
import { createBookingCart, createRenterBooking } from '@/domain/booking/service';
import { getDataMode } from '@/domain/booking/config';
import { FadeImage } from '@/components/browse/FadeImage';
import { displayDailyRateCents, feesIncludedInDailyRate } from '@/domain/booking/displayPrice';
import { track } from '@/components/analytics/posthog';
import { loadQuote, quoteKey, quotingEnabled, QuoteUnavailableError, type QuoteState } from '@/domain/booking/quote';
import { defaultProtection } from '@/domain/booking/protect';
import { addDays, formatWeekdayDate } from '@/domain/booking/dates';
import { daysBetween } from '@/domain/booking/marketplaceQuery';
import { localTodayIso, rangeIsBookable } from '@/domain/booking/availability';
import { recomputeBookingCart } from './flow/state';
import type { BookingCart, Operator, Vehicle } from '@/domain/booking/types';
import { DatesStep, type DatesPhase } from './flow/DatesStep';
import { datesSidewaysFrameClassName, driverSidewaysFrameClassName, reviewSidewaysFrameClassName } from './flow/shared';
import { CarName } from '@/components/browse/CarName';
import { DriverStep } from './flow/DriverStep';
import { ReviewStep } from './flow/ReviewStep';
import { FLOW_STEPS, shouldRequestQuote } from './flow/steps';
import { captureBooking } from '@/components/renters/bookingCapture';
import { eyebrowClassName, serifStyle } from '@/components/browse/tokens';

/**
 * Dates carried from a grid filter (MP-10 / T-13) seed the dates step; a
 * window shorter than the car's minimum stay is stretched to it. The
 * seed then passes the SAME bookability rule the calendar applies (not
 * past, no blocked day, drop-off day included) or it is dropped — a
 * stale link, or a grid that could not check availability, must never
 * land the renter on a selection the calendar shows crossed out.
 */
function seededDates(vehicle: Vehicle, initialDates: { start: string; end: string } | undefined, todayIso: string): { start: string; end: string } | null {
  if (!initialDates) return null;
  const stretched = {
    start: initialDates.start,
    end: daysBetween(initialDates.start, initialDates.end) >= vehicle.minRentalDays ? initialDates.end : addDays(initialDates.start, vehicle.minRentalDays),
  };
  return rangeIsBookable(vehicle, stretched.start, stretched.end, todayIso) ? stretched : null;
}

/** The date in UTC: what a server says "today" is, and what a browser can say too. */
const utcTodayIso = (): string => new Date().toISOString().slice(0, 10);

export function BookingFlow({ operator, vehicle, initialDates }: { operator: Operator; vehicle: Vehicle; initialDates?: { start: string; end: string } }) {
  const [step, setStep] = useState(1);
  // Nothing is chosen for the renter (owner decision, 2026-12-01): without dates from a grid
  // the calendar opens empty and Continue waits for a pickup day AND a return day. The cart
  // still carries a valid placeholder range underneath, because totals and the quote key are
  // computed from it; no surface shows that placeholder while the phase says it is not chosen.
  // "Not past" is judged against the UTC date for the first paint, on the server and in the browser
  // alike: judged against the renter's own date it gave two answers for a pickup today opened in
  // an evening in the Americas (UTC is a day ahead there), and React rebuilt the page. The renter's
  // own date decides right after mount (see the effect below).
  const [datesPhase, setDatesPhase] = useState<DatesPhase>(() => (seededDates(vehicle, initialDates, utcTodayIso()) ? 'range' : 'empty'));
  const [cart, setCart] = useState<BookingCart>(() => {
    const base = createBookingCart({ operator, vehicle });
    // TODO(PROTECT_ENABLED): see domain/booking/protect.ts. The tier follows the build's flag:
    // declined while Protect is off, today's premium when it is on. Extras are gone (both steps
    // removed). Pinned here so the cart is correct from the first render in BOTH modes, mock
    // included. The tier is always sent: both backend endpoints treat an omitted tier as
    // premium (rent-create-booking 400s only on an unknown value), so "no selection" would buy it.
    const seeded = seededDates(vehicle, initialDates, utcTodayIso()) ?? base.dates;
    const base5 = recomputeBookingCart({ ...base, dates: seeded, protection: defaultProtection(), extras: [] });
    // The driver form starts empty in both modes (demo 2026-12-02, owner: "start empty"): the base
    // cart's demo identity is for /preview only, and a demo reviewer should try the real form.
    return recomputeBookingCart({ ...base5, driver: { name: '', dob: '', phone: '', email: '' } });
  });
  useEffect(() => {
    const first = seededDates(vehicle, initialDates, utcTodayIso());
    const own = seededDates(vehicle, initialDates, localTodayIso());
    if (Boolean(first) === Boolean(own)) return;
    if (own) {
      // Dropped at first paint only because UTC had moved on: the dates are good where the renter is.
      setCart((held) => recomputeBookingCart({ ...held, dates: own }));
      setDatesPhase('range');
    } else {
      // Kept at first paint only because UTC was a day behind: the pickup day is already past here.
      setDatesPhase('empty');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, after the first paint
  }, []);
  const [reserving, setReserving] = useState(false);
  // MP-18 (driver errata #2): the flow's polite status region, mounted from the first paint so a
  // screen reader announces what a step writes into it. The Driver step writes its missing-field
  // summary here; a new step starts it empty.
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    setAnnouncement('');
  }, [step]);
  // A step opens at its top. Where the step is its own scroller (a phone or tablet held upright)
  // it does anyway: the scroller is new with each step. Where the page itself scrolls (a phone
  // held sideways, a laptop, large text) the page kept the last step's place, so Review opened
  // part-way down with its heading, Back and the progress line above the screen (seen in Safari
  // on an iPhone 16e and measured at 1280x720, 2026-12-03). This moves the page once, when the
  // step changes, as a new page would; nothing here follows the renter's taps inside a step.
  const stepShown = useRef(step);
  useEffect(() => {
    if (stepShown.current === step) return;
    stepShown.current = step;
    if (window.scrollY > 0) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [step]);
  const [reserveError, setReserveError] = useState<string | undefined>();
  const next = () => setStep((value) => Math.min(value + 1, FLOW_STEPS.length));
  // Back freezes with the step while a request is in flight (AC21 driver ruling).
  const back = step > 1 && !reserving ? () => setStep((value) => value - 1) : undefined;

  // Funnel: one event per step reached after the first (the book page's own
  // mount already records book_start). Renter details never ride along.
  useEffect(() => {
    if (step > 1) track('book_step', { step, team: operator.slug, vehicle: vehicle.slug });
  }, [step, operator.slug, vehicle.slug]);

  // Server-authoritative pricing for the commit steps (review + reserve).
  // The state carries the key it was fetched for, and readers only trust it
  // when that key still matches the cart: showing a stale total for a changed
  // selection is the worst failure here, because it looks correct.
  const [quoteState, setQuoteState] = useState<QuoteState>({ status: 'idle' });
  const currentKey = quoteKey(cart);
  const quote = quoteState.status === 'ready' && quoteState.key === currentKey ? quoteState.quote : null;

  // The key of the newest request. A slower answer for a selection the renter has already
  // left must not land on top of the newer one: it would show the wrong figure for a moment
  // and, worse, make the effect below fetch the newer selection a second time.
  const latestQuoteKey = useRef<string | null>(null);
  const refreshQuote = useCallback(async () => {
    if (!quotingEnabled()) return;
    const key = quoteKey(cart);
    latestQuoteKey.current = key;
    setQuoteState({ status: 'loading', key });
    try {
      const fresh = await loadQuote(cart);
      if (latestQuoteKey.current !== key) return;
      setQuoteState({ status: 'ready', key, quote: fresh });
    } catch (error) {
      if (latestQuoteKey.current !== key) return;
      setQuoteState({
        status: 'error',
        key,
        message: error instanceof QuoteUnavailableError
          ? error.message
          : "We couldn't confirm final pricing. Please try again.",
      });
    }
  }, [cart]);

  // Quote once the renter has a complete date range (the real total shows from the Dates
  // step on), and re-quote whenever the priced selection changes (they pick other dates,
  // or flip Protect: the tier is part of quoteKey). One request per completed range, never
  // per tap: shouldRequestQuote holds the rule. A failed quote for the current selection
  // waits for the renter's retry; Review keeps blocking the request until one succeeds.
  const datesReady = datesPhase === 'range';
  useEffect(() => {
    if (!shouldRequestQuote({ step, enabled: quotingEnabled(), state: quoteState, currentKey, datesReady })) return;
    void refreshQuote();
  }, [step, currentKey, quoteState, refreshQuote, datesReady]);

  // The one total every pinned bar shows: the server's figure in live mode (nothing while it
  // loads or fails — never the base rate dressed up as a total), the demo engine's in mock.
  const shownTotal: { amountCents?: number; pending: boolean } = quotingEnabled()
    ? { amountCents: quote?.grandTotalCents, pending: quoteState.status === 'loading' && quoteState.key === currentKey }
    : { amountCents: cart.totals.grandTotalCents, pending: false };

  // In live mode the renter must never commit against unconfirmed numbers.
  const quoteBlocking = quotingEnabled() && !quote;

  const reserve = async () => {
    if (reserving) return;
    setReserving(true);
    setReserveError(undefined);
    // No driver email is stashed for the confirmation page: identity
    // verification is authorized by the booking's confirmation_token, which
    // travels on the ?t= link below.
    try {
      // Mock mode: fixed demo ref. Supabase mode: rent-create-booking with a
      // server-side re-quote and transactional double-booking guard.
      const result = await createRenterBooking(cart);
      // Demo 2026-12-02, mock mode only: the confirmation is told which car, dates and pickup time
      // were requested (no personal details). Live bookings carry these on the booking itself.
      const demo = getDataMode() === 'supabase' ? '' : `?demo=${encodeURIComponent(JSON.stringify({ v: vehicle.slug, s: cart.dates.start, e: cart.dates.end, p: cart.pickupTime }))}`;
      const query = result.confirmationToken ? `?t=${encodeURIComponent(result.confirmationToken)}` : demo;
      // The ref only — the confirmation token is the renter's credential.
      track('booking_created', { booking: result.bookingRef, team: operator.slug, vehicle: vehicle.slug });
      // MP-14: the renter store learns the address + consent now; keepalive, never awaited.
      captureBooking(cart, result.bookingRef, result.confirmationToken);
      // A new document unloads public-page advertising scripts before the
      // credential-bearing confirmation URL becomes the current location.
      window.location.assign(`/booking/${encodeURIComponent(result.bookingRef)}${query}`);
    } catch (error) {
      setReserveError(error instanceof Error ? error.message : 'Something went wrong — please try again.');
      setReserving(false);
    }
  };

  // Desktop summary rail (M7d), rebuilt for the demo (2026-12-02): the car large, then the trip as
  // the renter builds it. The total is the SAME figure the pinned bar shows (shownTotal), so the
  // rail is never a second source for money; until both days are picked it shows nothing.
  const railDays = cart.totals.days;
  const rail = (
    <div className="overflow-hidden rounded-3xl border border-line bg-panel">
      <div className="relative aspect-[16/10] bg-surface">
        {/* No `priority`: this summary is shown from 1024px only, and a preload fetched its photo on every phone as well. */}
        {vehicle.heroImage && <FadeImage src={vehicle.heroImage} alt={vehicle.name} fill sizes="420px" className="object-cover object-[50%_55%]" />}
      </div>
      <div className="p-6">
        <div className="text-body-sm text-faint">{operator.name} · {operator.city}, {operator.state}</div>
        {/* A paragraph, not a heading: the rail comes before the step in the markup, and the step's title is the page's first heading. */}
        <p className="mt-1.5 text-title leading-[1.15] text-ink" style={serifStyle}><CarName name={vehicle.name} make={vehicle.make} /></p>
        <dl className="mt-5 divide-y divide-line border-y border-line text-body">
          <div className="flex items-baseline justify-between gap-4 py-3">
            <dt className="text-muted">Dates</dt>
            <dd className="text-right text-ink">{datesReady ? `${formatWeekdayDate(cart.dates.start)} to ${formatWeekdayDate(cart.dates.end)}` : <span className="text-faint">Not picked yet</span>}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-3">
            <dt className="text-muted">Pickup</dt>
            <dd className="text-ink">{cart.pickupTime}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-3">
            <dt className="text-muted">{feesIncludedInDailyRate() ? 'Per day, fees included' : 'Daily rate'}</dt>
            <dd className="tabular-nums text-ink"><Money cents={displayDailyRateCents(vehicle.dailyRateCents, operator)} /></dd>
          </div>
        </dl>
        <div className="mt-5 flex items-end justify-between gap-4">
          <div>
            <div className="text-body text-ink">Total</div>
            <div className="text-body-sm text-faint">{datesReady ? `${railDays} ${railDays === 1 ? 'day' : 'days'}, all fees included` : 'Shown once you pick dates'}</div>
          </div>
          <div className="text-title font-semibold tabular-nums text-gold" aria-live="polite">
            {datesReady && shownTotal.amountCents != null ? <Money cents={shownTotal.amountCents} /> : datesReady && shownTotal.pending ? <span aria-hidden className="animate-shimmer inline-block h-6 w-28 rounded bg-surface2" /> : <span className="text-faint">—</span>}
          </div>
        </div>
        <p className="mt-5 text-body-sm leading-5 text-faint">Nothing is charged until {operator.name} approves your request and you pay from the secure link.</p>
      </div>
    </div>
  );

  return (
    <BookingChrome
      frameClassName={step === 1 ? datesSidewaysFrameClassName : step === 2 ? driverSidewaysFrameClassName : reviewSidewaysFrameClassName}
      step={step}
      onBack={back}
      closeHref={`/${cart.operator.slug}`}
      rail={rail}
      // The first step has no step behind it: Back returns to the car, with the dates chosen so far.
      backHref={step === 1 ? `/${operator.slug}/${vehicle.slug}${datesReady ? `?start=${cart.dates.start}&end=${cart.dates.end}` : ''}` : undefined}
      backLabel={`Back to ${vehicle.shortName}`}
    >
      {step === 1 && <DatesStep cart={cart} setCart={setCart} next={next} phase={datesPhase} setPhase={setDatesPhase} total={shownTotal} />}
      {step === 2 && <DriverStep cart={cart} setCart={setCart} next={next} announce={setAnnouncement} total={shownTotal} />}
      {step === 3 && (
        <ReviewStep
          cart={cart}
          goTo={setStep}
          onRequest={reserve}
          requesting={reserving}
          requestError={reserveError}
          quote={quote}
          quotePending={quoteState.status === 'loading'}
          quoteError={quoteState.status === 'error' && quoteState.key === currentKey ? quoteState.message : undefined}
          onRetryQuote={refreshQuote}
          blocked={quoteBlocking}
          // T-12: premium stays the default; the renter may decline. quoteKey
          // includes the tier, so this recompute invalidates the current quote
          // and the blocked state holds the renter until fresh numbers arrive —
          // no path to committing against the old tier's total.
          onProtectionChange={(tier) => setCart(recomputeBookingCart({ ...cart, protection: tier }))}
          onMarketingConsentChange={(checked) => setCart({ ...cart, driver: { ...cart.driver, marketingConsent: checked } })}
        />
      )}
      <p id="flow-status" role="status" aria-live="polite" className="sr-only">{announcement}</p>
    </BookingChrome>
  );
}
