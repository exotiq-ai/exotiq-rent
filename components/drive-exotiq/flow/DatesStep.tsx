'use client';

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GoldPill, GoldTitle, goldCard } from './gold';
import { countRentalDays, formatMoney } from '@/domain/booking/totals';
import type { BookingCart } from '@/domain/booking/types';
import {
  addDays,
  addMonths,
  compareMonthKeys,
  daysInMonth,
  firstWeekdayOfMonth,
  formatRangeLabel,
  formatShortDate,
  isoDate,
  monthKeyFromIso,
  monthLabel,
  type MonthKey,
} from '@/domain/booking/dates';
import { BarSummary, PinnedRow, ScreenShell, Sticky } from './shared';
import { EmailCaptureForm } from '@/components/renters/EmailCaptureForm';
import { renterCaptureUiEnabled } from '@/domain/renters/flags';
import { MAX_WINDOW_DAYS, daysBetween } from '@/domain/booking/marketplaceQuery';
import { recomputeBookingCart } from './state';
import { stepEyebrow } from './steps';
import { SETTLE_MS, SWALLOW_MS, type PageDir, type Sample, dragOffset, lockAxis, markInert, pageDecision, prefersReducedMotion, releaseVelocity, settleTransition, swallowsClick } from './monthPager';
import { microLabelClassName } from '@/components/browse/tokens';
import { displayDailyRateCents, feesIncludedInDailyRate } from '@/domain/booking/displayPrice';
import { calendarKeyTarget, calendarTabStop, isCalendarKey } from '@/components/browse/calendarKeys';

// value is what the booking stores and what the backend casts into a
// timestamp (`<date> <value>`), so every value MUST be a parseable time.
// The after-hours option therefore submits a concrete evening time (the
// operator "reaches out before pickup" to confirm exact timing); it must
// never send free text like "Request after-hours pickup", which crashes the
// booking SQL with an invalid-timestamp cast. Backend hardening (regex
// validation of pickup_time + a real after-hours flag) is tracked in the
// Lovable handoff.
const PICKUP_TIMES: Array<{ value: string; label: string }> = [
  { value: '8:00 AM', label: '8:00 AM' },
  { value: '9:00 AM', label: '9:00 AM' },
  { value: '10:00 AM', label: '10:00 AM' },
  { value: '11:00 AM', label: '11:00 AM' },
  { value: '12:00 PM', label: '12:00 PM' },
  { value: '1:00 PM', label: '1:00 PM' },
  { value: '2:00 PM', label: '2:00 PM' },
  { value: '3:00 PM', label: '3:00 PM' },
  { value: '4:00 PM', label: '4:00 PM' },
  { value: '5:00 PM', label: '5:00 PM' },
  { value: '8:00 PM', label: 'After-hours pickup (8:00 PM+, operator confirms)' },
];

/** Full date for a day cell's accessible name — the bare digit told a screen reader nothing. */
function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/** "Thu, Dec 10": the Figma pills' date, weekday first. */
function pillDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function todayIsoDate(): string {
  const now = new Date();
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The date in UTC: what a server says "today" is, and what a browser can say too. */
function utcTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * What the renter has chosen so far. 'empty': nothing (the calendar shows no selection);
 * 'start': a pickup day, waiting for the return day; 'range': both. Held by BookingFlow so it
 * survives a trip to the Driver step and back. The cart always carries a valid range
 * underneath (totals and the quote key need one); below 'range' none of it is shown.
 */
export type DatesPhase = 'empty' | 'start' | 'range';

export function DatesStep({
  cart,
  setCart,
  next,
  phase: phaseProp,
  setPhase: setPhaseProp,
  total = { pending: false },
}: {
  cart: BookingCart;
  setCart: (cart: BookingCart) => void;
  next: () => void;
  /** BookingFlow owns the phase; a caller without one (a test rendering the step) gets the cart's range, chosen. */
  phase?: DatesPhase;
  setPhase?: (phase: DatesPhase) => void;
  /** The trip total for the chosen range (server quote in live mode), or pending while it loads. */
  total?: { amountCents?: number; pending: boolean };
}) {
  const [localPhase, setLocalPhase] = useState<DatesPhase>('range');
  const phase = phaseProp ?? localPhase;
  const setPhase = setPhaseProp ?? setLocalPhase;
  // Calendar opens on the month of the selected start date (this month when
  // nothing is chosen) and browses up to six months out.
  // "Today" is the renter's own date. The server cannot know it: it renders in UTC, which is already
  // tomorrow through an evening in the Americas. A first paint that disagreed with the server's page
  // made React discard that page and build it again in the browser, on every evening load. So the
  // first paint uses the UTC date, on both sides, and the renter's own date takes over right after
  // (with the month on screen, if nothing is chosen and it was still the opening month).
  const [todayIso, setTodayIso] = useState(utcTodayIsoDate);
  const [visibleMonth, setVisibleMonth] = useState<MonthKey>(() => monthKeyFromIso(phase === 'empty' ? todayIso : cart.dates.start));
  useEffect(() => {
    const local = todayIsoDate();
    if (local === todayIso) return;
    const opened = monthKeyFromIso(todayIso);
    setTodayIso(local);
    if (phase === 'empty') setVisibleMonth((shown) => (compareMonthKeys(shown, opened) === 0 ? monthKeyFromIso(local) : shown));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, after the first paint
  }, []);
  const minMonth = monthKeyFromIso(todayIso);
  const maxMonth = addMonths(minMonth, 6);
  // What the calendar draws: nothing until a day is tapped, the pickup day alone until the
  // return day is tapped. The cart's placeholder range is never drawn.
  const startIso = phase === 'empty' ? '' : cart.dates.start;
  const endIso = phase === 'range' ? cart.dates.end : '';

  const isBlocked = (iso: string) =>
    iso < todayIso || (cart.vehicle.unavailableRanges ?? []).some((range) => range.start <= iso && iso <= range.end);
  // Does the month on screen hold a day that is taken, from today on? The line under the calendar
  // explains the crossed-out mark, so it shows only when such a mark is in view.
  const monthFirstIso = isoDate(visibleMonth.year, visibleMonth.month, 1);
  const monthLastIso = isoDate(visibleMonth.year, visibleMonth.month, daysInMonth(visibleMonth));
  const monthHasTakenDay = (cart.vehicle.unavailableRanges ?? []).some((range) => range.end >= (monthFirstIso > todayIso ? monthFirstIso : todayIso) && range.start <= monthLastIso);

  const rangeCrossesBlocked = (fromIso: string, toIso: string) => {
    for (let iso = fromIso; iso <= toIso; iso = addDays(iso, 1)) if (isBlocked(iso)) return true;
    return false;
  };
  // Belt and braces for a seeded selection (MP-10): whatever wrote cart.dates,
  // Continue is only offered for a range the calendar itself would allow — and
  // only once the renter has chosen both days.
  const canContinue = phase === 'range' && cart.totals.days >= cart.vehicle.minRentalDays && !rangeCrossesBlocked(cart.dates.start, cart.dates.end);

  // Explicit two-tap selection. The phase is tracked directly rather than
  // inferred from totals — the old inference (days >= min) meant the second
  // tap always reset instead of extending, capping every booking at the
  // minimum stay. First tap sets the pickup day (the cart takes a
  // minimum-length provisional range underneath so totals stay valid, but
  // nothing shows it); second tap sets the return day when it is after the
  // pickup, long enough, and crosses no blocked day; anything else restarts.
  const awaitingEnd = phase === 'start';
  const minDays = cart.vehicle.minRentalDays;

  const startNewRange = (iso: string) => {
    let end = addDays(iso, minDays);
    while (end > iso && rangeCrossesBlocked(iso, end)) end = addDays(end, -1);
    setCart(recomputeBookingCart({ ...cart, dates: { start: iso, end } }));
    setPhase('start');
  };

  // MP-14: a taken day (not a past one) answers a tap with an alert offer.
  // The window is the range the renter was building when they hit it —
  // start already chosen and this day after it — else a minimum-stay
  // window from the tapped day.
  const captureOn = renterCaptureUiEnabled();
  const [alertWindow, setAlertWindow] = useState<{ start: string; end: string } | null>(null);
  const offerAlert = (start: string, end: string) => {
    if (!captureOn) return;
    if (daysBetween(todayIso, end) > MAX_WINDOW_DAYS) return;
    setAlertWindow({ start, end });
  };
  const selectDay = (iso: string) => {
    if (isBlocked(iso)) {
      if (iso >= todayIso) offerAlert(awaitingEnd && iso > startIso ? startIso : iso, awaitingEnd && iso > startIso ? iso : addDays(iso, minDays));
      return;
    }
    setAlertWindow(null);
    if (!awaitingEnd || iso <= startIso) {
      startNewRange(iso);
      return;
    }
    // Second tap, iso > startIso: extend if valid, else start over at iso —
    // but first offer an alert for the range that a taken day just broke.
    if (rangeCrossesBlocked(startIso, iso)) {
      offerAlert(startIso, iso);
      startNewRange(iso);
      return;
    }
    if (countRentalDays(startIso, iso) < minDays) {
      // Too short to satisfy the minimum — snap the end to the minimum stay.
      startNewRange(startIso);
      return;
    }
    setCart(recomputeBookingCart({ ...cart, dates: { start: startIso, end: iso } }));
    setPhase('range');
  };

  // MP-25: the month pager. visibleMonth is the one reachable month; `neighbor` is the month sliding
  // in (mid-swipe or mid-slide), inert and out of the accessibility tree until it lands.
  const [neighbor, setNeighbor] = useState<{ month: MonthKey; dir: 1 | -1 } | null>(null);
  // The day just tapped: only its disc springs (never on paging, first render or other re-renders).
  const [springIso, setSpringIso] = useState<string | null>(null);
  const [washFrom, setWashFrom] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x0: number; y0: number; axis: 'x' | 'y' | null; dx: number; samples: Sample[] } | null>(null);
  const settling = useRef(false);
  const settleId = useRef(0);
  const settleTarget = useRef<MonthKey | null>(null);
  const settleTimer = useRef<number | undefined>(undefined);
  // The deadline a swipe's release arms for its own click (0 when none is pending).
  const swallowClick = useRef(0);

  const canGoPrev = compareMonthKeys(visibleMonth, minMonth) > 0;
  const canGoNext = compareMonthKeys(visibleMonth, maxMonth) < 0;

  // Keyboard: the grid is one Tab stop. `cursor` is the keyboard's place in it; a day that cannot
  // take focus (past, or taken with alerts off) is stepped over in the direction of travel.
  const [cursor, setCursor] = useState('');
  const focusCursor = useRef(false);
  const lastIso = isoDate(maxMonth.year, maxMonth.month, daysInMonth(maxMonth));
  const dayTakesFocus = (iso: string) => iso >= todayIso && iso <= lastIso && !(isBlocked(iso) && !captureOn);
  useEffect(() => {
    if (!focusCursor.current) return;
    focusCursor.current = false;
    trackRef.current?.querySelector<HTMLElement>(`[data-iso="${cursor}"]`)?.focus();
  }, [cursor, visibleMonth]);
  // A pill is a button only while pressing it changes something, so the one just pressed is
  // replaced by a plain readout and the keyboard's place would fall to the page. It goes to the
  // calendar's own Tab stop instead: the day the next key acts on. No scrolling comes with it.
  const pillPressed = useRef(false);
  useEffect(() => {
    if (!pillPressed.current) return;
    pillPressed.current = false;
    trackRef.current?.querySelector<HTMLElement>('[data-iso][tabindex="0"]')?.focus({ preventScroll: true });
  }, [phase]);
  const onGridKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const from = e.target instanceof HTMLElement ? e.target.getAttribute('data-iso') : null;
    if (!from || !isCalendarKey(e.key)) return;
    e.preventDefault();
    let target = calendarKeyTarget(e.key, from, todayIso, lastIso);
    const step = target && target < from ? -1 : 1;
    while (target && !dayTakesFocus(target)) {
      const nextDay = addDays(target, step);
      target = nextDay < todayIso || nextDay > lastIso ? null : nextDay;
    }
    if (!target || target === from) return;
    // A month change from the keyboard lands at once: a slide would leave focus on a day that is leaving.
    if (settling.current) finishSettle();
    focusCursor.current = true;
    setCursor(target);
    const targetMonth = monthKeyFromIso(target);
    if (compareMonthKeys(targetMonth, visibleMonth) !== 0) {
      setVisibleMonth(targetMonth);
      setSpringIso(null);
    }
  };

  const setTrack = (transform: string, transition: string) => {
    const el = trackRef.current;
    if (!el) return;
    el.style.transition = transition;
    el.style.transform = transform;
  };
  const commit = (to: MonthKey | null) => {
    settling.current = false;
    window.clearTimeout(settleTimer.current);
    flushSync(() => {
      if (to) {
        setVisibleMonth(to);
        setSpringIso(null);
      }
      setNeighbor(null);
    });
    setTrack('', 'none');
  };
  /** Slide to rest (dir 0 settles back) and commit; at once under reduced motion. Chevrons and swipes share it. */
  const settle = (dir: PageDir, to: MonthKey | null) => {
    const track = trackRef.current;
    const width = viewportRef.current?.clientWidth ?? 0;
    const target = dir === 0 ? null : to;
    if (!track || prefersReducedMotion() || width === 0) {
      commit(target);
      return;
    }
    settling.current = true;
    settleTarget.current = target;
    // Only this settle may land it: a later tap or swipe finishes it first and starts its own.
    const id = ++settleId.current;
    const finish = () => {
      if (settling.current && settleId.current === id) commit(target);
    };
    // The day buttons' colour changes end here too (the event bubbles): only the track's own slide lands the page.
    const onEnd = (e: TransitionEvent) => {
      if (e.target !== track || e.propertyName !== 'transform') return;
      track.removeEventListener('transitionend', onEnd);
      finish();
    };
    track.addEventListener('transitionend', onEnd);
    settleTimer.current = window.setTimeout(finish, SETTLE_MS + 120);
    setTrack(`translateX(${-dir * width}px)`, settleTransition(false));
  };
  /** A tap or a touch during a slide lands it at once, so no tap is lost. */
  const finishSettle = (): MonthKey => {
    const shown = settleTarget.current ?? visibleMonth;
    commit(settleTarget.current);
    return shown;
  };
  const page = (dir: 1 | -1) => {
    if (drag.current) return;
    const from = settling.current ? finishSettle() : visibleMonth;
    const to = addMonths(from, dir);
    if (compareMonthKeys(to, minMonth) < 0 || compareMonthKeys(to, maxMonth) > 0) return;
    if (prefersReducedMotion()) {
      setVisibleMonth(to);
      setSpringIso(null);
      return;
    }
    flushSync(() => setNeighbor({ month: to, dir }));
    settle(dir, to);
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    swallowClick.current = 0;
    if (e.pointerType === 'mouse' || drag.current) return;
    if (settling.current) finishSettle();
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, axis: null, dx: 0, samples: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0;
    if (d.axis === null) {
      d.axis = lockAxis(dx, e.clientY - d.y0);
      if (d.axis === null) return;
      if (d.axis === 'y') {
        drag.current = null;
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.dx = dx;
    d.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    const dir = dx < 0 ? 1 : -1;
    if ((dir === 1 ? canGoNext : canGoPrev) && neighbor?.dir !== dir) setNeighbor({ month: addMonths(visibleMonth, dir), dir });
    const offset = dragOffset(dx, canGoPrev, canGoNext, viewportRef.current?.clientWidth ?? 0);
    setTrack(`translateX(${offset}px)`, 'none');
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (d.axis !== 'x') return;
    swallowClick.current = e.timeStamp + SWALLOW_MS;
    if (e.type === 'pointercancel') {
      settle(0, null);
      return;
    }
    const dir = pageDecision({ dx: d.dx, width: viewportRef.current?.clientWidth ?? 0, velocity: releaseVelocity(d.samples), canPrev: canGoPrev, canNext: canGoNext });
    settle(dir, dir === 0 ? null : addMonths(visibleMonth, dir));
  };
  // A swipe that started on a day selects nothing; a keyboard or assistive click right after one still selects.
  const onClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    const deadline = swallowClick.current;
    swallowClick.current = 0;
    if (!swallowsClick(deadline, e)) return;
    e.stopPropagation();
    e.preventDefault();
  };
  const minEndIso = startIso ? addDays(startIso, cart.vehicle.minRentalDays) : '';
  const days = cart.totals.days;
  const rangeLine = `${formatRangeLabel(cart.dates.start, cart.dates.end)} · ${days} ${days === 1 ? 'day' : 'days'}`;
  // Owner decision 2026-12-02: under the total the bar says what the laptop rail already says
  // under its own ("3 days, all fees included"). The dates themselves are in the pills above.
  const totalLine = `${days} ${days === 1 ? 'day' : 'days'}, all fees included`;
  // Demo 2026-12-02: the same fee-included daily figure the car page showed (see displayPrice).
  const shownRate = formatMoney(displayDailyRateCents(cart.vehicle.dailyRateCents, cart.operator));
  const rateLine = `From ${shownRate}/day${feesIncludedInDailyRate() ? ', fees included' : ''}`;
  // The pinned bar says what is still needed until both days are chosen, then shows the total.
  // With the quote failed there is no figure: the range alone, and Review offers the retry.
  const barSummary =
    phase === 'empty' ? (
      <BarSummary title="Choose your dates" caption={<span className="lg:hidden">{rateLine}</span>} />
    ) : phase === 'start' ? (
      <BarSummary title={`Pickup ${formatShortDate(cart.dates.start)}`} caption="Now choose your return day" />
    ) : total.amountCents != null || total.pending ? (
      <BarSummary amountCents={total.amountCents} pending={total.pending} caption={totalLine} />
    ) : (
      <BarSummary title={rangeLine} caption="Total confirmed at review" />
    );
  // The closing tap: its end disc is the one just tapped and the range is no longer awaiting an end.
  const washIn = springIso !== null && springIso === endIso && !awaitingEnd;

  /** One month's day grid. Six week rows always (42 cells, 44px tall: a full-size tap target that is shorter than the old
   *  square, which gave the legibility pass its room back), so paging never moves what sits below. */
  const renderMonth = (month: MonthKey) => {
    const totalDays = daysInMonth(month);
    const leadingBlanks = firstWeekdayOfMonth(month);
    const monthPrefix = isoDate(month.year, month.month, 1).slice(0, 7);
    const tabStop = calendarTabStop([cursor, startIso, todayIso], monthPrefix, dayTakesFocus, isoDate(month.year, month.month, 1), isoDate(month.year, month.month, totalDays));
    return (
      <div data-calendar="month" className="grid grid-cols-7 px-0.5 text-center text-body">
        {Array.from({ length: leadingBlanks }).map((_, index) => <span key={`blank-${index}`} className="h-11 sideways:h-10" />)}
        {Array.from({ length: totalDays }, (_, i) => i + 1).map((day) => {
          const iso = isoDate(month.year, month.month, day);
          const blocked = isBlocked(iso);
          const isStart = iso === startIso;
          const isEnd = iso === endIso;
          const inRange = !blocked && iso >= startIso && iso <= endIso;
          const isMinHint = cart.vehicle.minRentalDays > 1 && iso === minEndIso && countRentalDays(startIso, iso) === cart.vehicle.minRentalDays;
          return (
            <button
              key={day}
              type="button"
              onClick={() => {
                if (!blocked) {
                  setSpringIso(iso);
                  setWashFrom(endIso);
                }
                setCursor(iso);
                selectDay(iso);
              }}
              // Past days are disabled. With capture on, a taken future day is
              // a real control that offers an alert, and says so in its name;
              // with capture off it is disabled like before (MP-14).
              disabled={iso < todayIso || (blocked && !captureOn)}
              tabIndex={iso === tabStop ? 0 : -1}
              data-iso={iso}
              data-taken={blocked && iso >= todayIso ? '' : undefined}
              // MP-11: hover fill and keyboard ring are drawn on the same 34px
              // disc the selected/today states use (a `before:` layer under
              // the number), so the grid never mixes two circle sizes.
              className="relative h-11 text-muted outline-none transition-colors sideways:h-10 before:pointer-events-none before:absolute before:left-1/2 before:top-1/2 before:h-[34px] before:w-[34px] before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full enabled:hover:text-ink enabled:hover:before:bg-surface focus-visible:before:ring-2 focus-visible:before:ring-gold/60 disabled:cursor-not-allowed disabled:text-dim data-[taken]:text-dim data-[taken]:hover:text-dim2 before:transition-transform before:duration-100 enabled:active:before:bg-surface active:before:scale-[0.96] motion-reduce:active:before:scale-100"
              aria-pressed={inRange}
              aria-label={`${longDate(iso)}${blocked ? (iso >= todayIso && captureOn ? ', taken — get an alert' : ', unavailable') : isStart ? ', pickup day' : isEnd ? ', return day' : ''}`}
              aria-current={iso === todayIso ? 'date' : undefined}
            >
              {iso === todayIso && !inRange && !blocked && <span className="absolute left-1/2 top-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dim2" aria-hidden />}
              {inRange && !isStart && !isEnd && <span className={`absolute inset-y-[5px] left-0 right-0 bg-gold/15${washIn && iso > (washFrom ?? '') ? ' animate-wash-in' : ''}`} />}
              {isStart && !isEnd && endIso !== '' && <span className={`absolute inset-y-[5px] left-1/2 right-0 bg-gold/15${washIn && iso > (washFrom ?? '') ? ' animate-wash-in' : ''}`} />}
              {isEnd && !isStart && <span className={`absolute inset-y-[5px] left-0 right-1/2 bg-gold/15${washIn && iso > (washFrom ?? '') ? ' animate-wash-in' : ''}`} />}
              {(isStart || isEnd) && <span className={`absolute left-1/2 top-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold${iso === springIso ? ' animate-day-spring' : ''}`} onAnimationEnd={() => setSpringIso(null)} />}
              {!inRange && !blocked && isMinHint && <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 translate-y-[15px] rounded-full bg-faint" />}
              {/* The numeral follows the reader's text size up to 22px and no further: the columns are a seventh of the card and cannot grow, and past that size two-digit days ran into each other and out of their discs. */}
              <span className={`absolute inset-0 grid place-items-center tabular-nums [font-size:min(1em,22px)]${isStart || isEnd ? ' font-semibold text-goldInk' : inRange ? ' text-ink' : ''}${blocked && iso >= todayIso ? ' line-through decoration-dim2' : ''}`}>{day}</span>
            </button>
          );
        })}
        {Array.from({ length: 42 - leadingBlanks - totalDays }).map((_, index) => <span key={`tail-${index}`} className="h-11 sideways:h-10" />)}
      </div>
    );
  };

  return (
    <>
      <ScreenShell>
        {/* Below 1024px there is no summary rail, so the step names the car itself. The daily rate
            shows once per screen (owner decision 2026-12-02): in the bar below, and in the rail
            from 1024px. A minimum stay is still said here, on every size. */}
        <GoldTitle
          eyebrow={stepEyebrow(1)}
          title="When are you driving?"
          // Two lines at most where the step is pinned between the header and the bar; where the
          // page scrolls (sideways, or large text: `data-cramped`) the line wraps as far as it needs.
          sub={<><span className="line-clamp-2 sideways:line-clamp-none group-data-[cramped]/frame:line-clamp-none lg:hidden">{cart.vehicle.name} · {cart.operator.name}</span>{cart.vehicle.minRentalDays > 1 && <span className="block">{cart.vehicle.minRentalDays}-day minimum</span>}</>}
        />
        {/* The two pills show what is chosen so far, and a lighter edge marks the one the next tap on
            the calendar fills (owner decision 2026-12-02: not gold, which is for the price, the one
            action and the chosen days). Each is also a button: Pickup starts the choice again, Return asks
            for the return day again and keeps the pickup day. The pickup time is not on the Pickup
            pill: pressing that pill starts the dates again, and a renter who pressed it to change
            the time lost both days. The time has its own line under the calendar (chips on a
            laptop, where the summary beside the step says it too). */}
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { key: 'pickup', label: 'Pickup', value: phase === 'empty' ? null : pillDate(cart.dates.start), next: phase === 'empty', change: phase === 'empty' ? undefined : () => { pillPressed.current = true; setPhase('empty'); }, name: 'Change pickup day' },
            { key: 'return', label: 'Return', value: phase === 'range' ? pillDate(cart.dates.end) : null, next: phase === 'start', change: phase === 'range' ? () => { pillPressed.current = true; setPhase('start'); } : undefined, name: 'Change return day' },
          ].map((p) => {
            // The radius is half the pill's height at ordinary text sizes, set in rem: with large text, where
            // the words wrap, it stays a rounded box instead of closing into a circle.
            const shape = `rounded-[1.75rem] border bg-surface px-3 py-2 text-center ${p.next ? 'border-faint' : 'border-line'}`;
            const words = (
              <>
                <span className="block text-body-sm text-faint">{p.label}</span>
                <span className={`block text-body font-medium ${p.value ? 'text-ink' : 'text-faint'}`}>{p.value ?? (p.next ? 'Choose a day' : '—')}</span>
              </>
            );
            // A button only once it holds a day to change; before that it is a plain readout.
            return p.change ? (
              <button key={p.key} type="button" data-dates-pill={p.key} onClick={p.change} aria-label={`${p.label}, ${p.value}. ${p.name}`} className={`${shape} transition-colors hover:bg-surface2`}>{words}</button>
            ) : (
              <div key={p.key} data-dates-pill={p.key} className={shape}>{words}</div>
            );
          })}
        </div>
        <div className={`mt-4 px-2 pb-2 pt-1 max-[359px]:px-0 sideways:col-start-2 sideways:row-start-1 sideways:row-end-[span_20] sideways:mt-1 ${goldCard}`}>
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => page(-1)} disabled={!canGoPrev} className="relative grid h-11 w-11 place-items-center rounded-full text-muted transition hover:bg-surface2 hover:text-ink disabled:opacity-30 duration-100 active:scale-[0.96] motion-reduce:active:scale-100" aria-label="Previous month"><ChevronLeft size={18} /></button>
            <span className={`${microLabelClassName} whitespace-nowrap text-muted`} aria-live="polite">{monthLabel(visibleMonth)}</span>
            <button type="button" onClick={() => page(1)} disabled={!canGoNext} className="relative grid h-11 w-11 place-items-center rounded-full text-muted transition hover:bg-surface2 hover:text-ink disabled:opacity-30 duration-100 active:scale-[0.96] motion-reduce:active:scale-100" aria-label="Next month"><ChevronRight size={18} /></button>
          </div>
          <div aria-hidden className={`grid grid-cols-7 px-0.5 text-center ${microLabelClassName} text-faint`}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, index) => <span key={`${d}-${index}`} className="py-1.5">{d}</span>)}
          </div>
          <div ref={viewportRef} data-calendar="viewport" className="relative overflow-hidden touch-pan-y" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onClickCapture={onClickCapture} onKeyDown={onGridKey}>
            <div ref={trackRef} className="relative">
              {renderMonth(visibleMonth)}
              {neighbor && (
                <div ref={markInert} aria-hidden="true" className={`absolute inset-y-0 w-full ${neighbor.dir === 1 ? 'left-full' : 'right-full'}`}>
                  {renderMonth(neighbor.month)}
                </div>
              )}
            </div>
          </div>
        </div>
        {/* The pills and the bar already say what to tap next. This line only explains the two
            marks a renter cannot guess: crossed-out days, and the dot on the earliest return day. */}
        {(monthHasTakenDay || (cart.vehicle.minRentalDays > 1 && phase === 'start')) && (
          <div className="mt-3 text-center text-body-sm leading-5 text-faint sideways:col-start-2 sideways:row-start-[21] sideways:mt-2">
            {[monthHasTakenDay ? (captureOn ? 'Crossed-out dates are taken — choose one for an alert' : 'Crossed-out dates are unavailable') : null, cart.vehicle.minRentalDays > 1 && phase === 'start' ? 'The dot marks the earliest return day' : null].filter(Boolean).join(' · ')}
          </div>
        )}
        {/* Owner decision 2026-12-02: the rail's own sentence, on the sizes that have no rail. Right
            under the calendar, so it is read before the choice is made rather than after the last scroll. */}
        <p className="mt-3 text-body leading-6 text-muted sideways:order-1 sideways:mt-1 sideways:text-body-sm lg:hidden">Nothing is charged until {cart.operator.name} approves your request and you pay from the secure link.</p>
        {/* One sentence announces the card's arrival; the form below keeps its own status line (MP-14). */}
        <div aria-live="polite" className="sr-only">{alertWindow && captureOn ? `Alert offer for ${formatRangeLabel(alertWindow.start, alertWindow.end)} added below.` : ''}</div>
        <div className="sideways:order-1">
          {alertWindow && captureOn && (
            <div className="mt-4 rounded-xl border border-line bg-surface p-4">
              <div className="text-body font-medium text-ink">{formatRangeLabel(alertWindow.start, alertWindow.end)} is taken.</div>
              <p className="mt-1 text-body-sm leading-5 text-muted">Get one e-mail if this car opens up for those dates. We check every morning.</p>
              <EmailCaptureForm key={`${alertWindow.start}-${alertWindow.end}`} source="alert" cta="Alert me" compact teamSlug={cart.operator.slug} vehicleSlug={cart.vehicle.slug} alert={{ team_slug: cart.operator.slug, vehicle_slug: cart.vehicle.slug, start: alertWindow.start, end: alertWindow.end }} className="mt-3" />
            </div>
          )}
        </div>
        {/* GOLD MOCK: the Figma frame's row of time chips in place of the native select. The values
            are the same list the select offered (each one a parseable time the backend casts); only
            the after-hours chip is shortened, with its full wording shown under the row once chosen.
            Owner decision 2026-12-02: below the laptop layout the eleven chips, which ran off the
            side of a phone and half under its bar, give way to one line that says the chosen time.
            Pressing it opens the same eleven times in the phone's own picker, so nothing has to open
            under the bar. From 1024px the chips stay, wrapped onto rows. A tablet held upright
            (`roomy:`, see tailwind.config.ts) has the room too and gets the chips, so the control
            is the same whichever way the tablet is held (owner, 2026-12-03). The one line is for
            phones, upright and sideways. */}
        <div className="mt-3 sideways:mt-2 roomy:mt-5 lg:mt-5">
          {/* One row while it fits; with large text on a narrow phone the time moves under its label
              instead of pushing the page wider than the screen. The line is 8px wider than its
              words on each side, so the ring it shows while the picker is open does not touch them. */}
          <div className="relative -mx-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg px-2 focus-within:ring-2 focus-within:ring-gold/60 roomy:mx-0 roomy:block roomy:min-h-0 roomy:px-0 lg:mx-0 lg:block lg:min-h-0 lg:px-0">
            <div id="pickup-time-label" className="text-body-sm text-faint">Pickup time</div>
            <div aria-hidden className="flex flex-wrap items-baseline gap-x-2 text-body roomy:hidden lg:hidden">
              <span className="font-medium tabular-nums text-ink">{PICKUP_TIMES.some((t) => t.value === cart.pickupTime && t.label !== t.value) ? `${cart.pickupTime}+` : cart.pickupTime}</span>
              <span className="text-body-sm text-muted underline decoration-line underline-offset-4">Change</span>
            </div>
            {/* The picker itself, laid over the whole line and not drawn. 16px, or iOS zooms the page when it opens. */}
            <select
              aria-labelledby="pickup-time-label"
              value={cart.pickupTime}
              onChange={(e) => setCart(recomputeBookingCart({ ...cart, pickupTime: e.target.value }))}
              className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-body-lg opacity-0 roomy:hidden lg:hidden"
            >
              {PICKUP_TIMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div
            role="radiogroup"
            aria-labelledby="pickup-time-label"
            className="mt-2 hidden flex-wrap gap-2 roomy:flex lg:flex"
            onKeyDown={(e) => {
              // One Tab stop; the arrows move and choose, as in any radio group.
              const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
              if (!delta) return;
              e.preventDefault();
              const at = Math.max(0, PICKUP_TIMES.findIndex((t) => t.value === cart.pickupTime));
              const to = PICKUP_TIMES[(at + delta + PICKUP_TIMES.length) % PICKUP_TIMES.length];
              setCart(recomputeBookingCart({ ...cart, pickupTime: to.value }));
              e.currentTarget.querySelector<HTMLElement>(`[data-time="${to.value}"]`)?.focus();
            }}
          >
            {PICKUP_TIMES.map((t) => {
              const on = cart.pickupTime === t.value;
              const afterHours = t.label !== t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={afterHours ? `${t.value}+. ${t.label}` : t.label}
                  tabIndex={on ? 0 : -1}
                  data-time={t.value}
                  onClick={() => setCart(recomputeBookingCart({ ...cart, pickupTime: t.value }))}
                  className={`shrink-0 rounded-xl border px-3.5 py-2.5 text-body tabular-nums outline-none transition focus-visible:ring-2 focus-visible:ring-gold/60 ${on ? 'border-ink bg-surface2 font-semibold text-ink' : 'border-line bg-surface text-faint hover:border-line2 hover:text-ink'}`}
                >
                  {afterHours ? `${t.value}+` : t.label}
                </button>
              );
            })}
          </div>
          {PICKUP_TIMES.some((t) => t.value === cart.pickupTime && t.label !== t.value) && (
            <p className="mt-2 text-body-sm text-faint">{PICKUP_TIMES.find((t) => t.value === cart.pickupTime)?.label}</p>
          )}
        </div>
      </ScreenShell>
      <Sticky>
        <PinnedRow summary={barSummary}>
          <GoldPill onClick={next} disabled={!canContinue}>Continue</GoldPill>
        </PinnedRow>
      </Sticky>
    </>
  );
}
