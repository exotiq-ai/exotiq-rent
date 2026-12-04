'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { addDays, addMonths, compareMonthKeys, daysInMonth, firstWeekdayOfMonth, formatRangeLabel, formatShortDate, isoDate, monthKeyFromIso, monthLabel, type MonthKey } from '@/domain/booking/dates';
import { ctaClassName, elevatedClassName, microLabelClassName } from './tokens';
import { calendarKeyTarget, calendarTabStop, isCalendarKey } from './calendarKeys';
import { useFocusTrap } from './focusTrap';

export type DateRange = { start: string; end: string };

/** Full date for a day cell's accessible name: the bare digit tells a screen reader nothing. */
function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * The storefront's date picker: the booking flow's gold calendar in a sheet (phone) or a popover
 * (desktop), in place of the browser's own date boxes. On a short, wide screen (`sideways:` in
 * tailwind.config.ts) the sheet is two columns, the head and the action on the left and the whole
 * month on the right, so no week is cut off and nothing scrolls inside it (2026-12-03; it showed
 * three and a half weeks there, the rest behind a scroll). Two taps, pickup day then return day; a
 * tap on or before the pickup day starts over. Nothing applies until "Show cars", which hands the
 * range back; the caller puts it in the URL under the same `start` and `end` names as before.
 *
 * It knows nothing about availability: the storefront checks the whole fleet once the range is
 * applied, as it always has. Past days are disabled; the window is today to `maxDays` ahead.
 *
 * Keyboard: the sheet is modal, so Tab stays inside it; the popover is not, so it closes when
 * focus or a click leaves it. Either way the day grid is one Tab stop: arrows move by day and
 * week, Home and End to the ends of the week, Page Up and Page Down by month.
 */
export function RangeCalendar({
  open,
  initial,
  today,
  maxDays = 180,
  onApply,
  onClose,
}: {
  open: boolean;
  initial: DateRange | null;
  today: string;
  maxDays?: number;
  onApply: (range: DateRange | null) => void;
  /** `restoreFocus` false: the renter moved on by themselves (a click or Tab outside the popover). */
  onClose: (restoreFocus?: boolean) => void;
}) {
  const titleId = useId();
  const [start, setStart] = useState(initial?.start ?? '');
  const [end, setEnd] = useState(initial?.end ?? '');
  const minMonth = monthKeyFromIso(today);
  const lastDay = addDays(today, maxDays);
  const maxMonth = monthKeyFromIso(lastDay);
  const [month, setMonth] = useState<MonthKey>(() => monthKeyFromIso(initial?.start || today));
  const panel = useRef<HTMLDivElement>(null);
  // The sheet (below 1024px) covers the page; the popover (from 1024px) sits beside it.
  const [sheet, setSheet] = useState(() => typeof window === 'undefined' || !window.matchMedia('(min-width: 1024px)').matches);
  // The keyboard's place in the grid, and whether the next render should move focus to it.
  const [cursor, setCursor] = useState('');
  const focusCursor = useRef(false);
  useFocusTrap(panel, open && sheet);

  // Each opening starts from what the page has applied, not from an abandoned selection.
  useEffect(() => {
    if (!open) return;
    setStart(initial?.start ?? '');
    setEnd(initial?.end ?? '');
    setMonth(monthKeyFromIso(initial?.start || today));
    setCursor('');
    const isSheet = !window.matchMedia('(min-width: 1024px)').matches;
    setSheet(isSheet);
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    if (isSheet) return () => document.removeEventListener('keydown', onKey);
    const left = (target: EventTarget | null) => target instanceof Node && !panel.current?.parentElement?.contains(target);
    const onPointerDown = (event: PointerEvent) => {
      if (left(event.target)) onClose(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (left(event.target)) onClose(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!focusCursor.current) return;
    focusCursor.current = false;
    panel.current?.querySelector<HTMLElement>(`[data-iso="${cursor}"]`)?.focus();
  }, [cursor, month]);

  if (!open) return null;

  const select = (iso: string) => {
    setCursor(iso);
    if (!start || end || iso <= start) {
      setStart(iso);
      setEnd('');
      return;
    }
    setEnd(iso);
  };

  // Owner decision 2026-12-02: "choose", which reads right under a finger and under a mouse (it was "tap").
  const status = !start ? 'Choose your pickup day' : !end ? `Pickup ${formatShortDate(start)} · now choose your return day` : formatRangeLabel(start, end);
  const canPrev = compareMonthKeys(month, minMonth) > 0;
  const canNext = compareMonthKeys(month, maxMonth) < 0;
  const total = daysInMonth(month);
  const blanks = firstWeekdayOfMonth(month);
  const selectable = (iso: string) => iso >= today && iso <= lastDay;
  const tabStop = calendarTabStop([cursor, start, today], isoDate(month.year, month.month, 1).slice(0, 7), selectable, isoDate(month.year, month.month, 1), isoDate(month.year, month.month, total));

  const onGridKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const from = event.target instanceof HTMLElement ? event.target.getAttribute('data-iso') : null;
    if (!from || !isCalendarKey(event.key)) return;
    event.preventDefault();
    const target = calendarKeyTarget(event.key, from, today, lastDay);
    if (!target) return;
    focusCursor.current = true;
    setCursor(target);
    const targetMonth = monthKeyFromIso(target);
    if (compareMonthKeys(targetMonth, month) !== 0) setMonth(targetMonth);
  };

  const iconButton = 'grid h-11 w-11 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink';
  /** A week row: 44px, and 40px in a short window: there six of them fit a sideways phone, and on a
   *  short upright one the rows do not end exactly at the sheet's fold. */
  const row = 'h-11 [@media(max-height:31.25em)]:h-10';

  return (
    <>
      {/* Phone: a dimmed page behind a bottom sheet. Desktop: no scrim, the panel drops below the pill. */}
      <button type="button" aria-label="Close dates" tabIndex={-1} onClick={() => onClose()} className="fixed inset-0 z-40 cursor-default bg-ground/70 lg:hidden" />
      <div
        ref={panel}
        role="dialog"
        aria-modal={sheet ? true : undefined}
        aria-labelledby={titleId}
        // A sheet never taller than the screen: on a phone held sideways the head and the action
        // stay put and the days scroll between them.
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[calc(100dvh-env(safe-area-inset-top)-8px)] w-full max-w-[480px] flex-col rounded-t-2xl border border-line bg-panel px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-2 sideways:grid sideways:max-w-[44rem] sideways:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sideways:grid-rows-[auto_1fr] sideways:gap-x-5 sideways:pb-[max(0.75rem,env(safe-area-inset-bottom))] sideways:pl-[max(1rem,env(safe-area-inset-left))] sideways:pr-[max(1rem,env(safe-area-inset-right))] ${elevatedClassName} lg:absolute lg:inset-x-auto lg:bottom-auto lg:left-0 lg:top-full lg:mt-2 lg:max-h-none lg:w-[22rem] lg:rounded-2xl lg:pb-4`}
      >
        <div className="shrink-0">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => onClose()} aria-label="Close" className={`-ml-1.5 ${iconButton}`}><X size={18} /></button>
            <h2 id={titleId} className="text-body font-semibold text-ink">Select dates</h2>
            <button type="button" onClick={() => { setStart(''); setEnd(''); }} disabled={!start} className="-mr-1.5 h-11 rounded-lg px-2 text-body-sm font-semibold text-ink underline decoration-faint underline-offset-4 transition disabled:text-faint disabled:no-underline disabled:opacity-60">Reset</button>
          </div>
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setMonth(addMonths(month, -1))} disabled={!canPrev} aria-label="Previous month" className={`${iconButton} disabled:opacity-30`}><ChevronLeft size={16} /></button>
            <span className="text-body font-medium text-ink" aria-live="polite">{monthLabel(month)}</span>
            <button type="button" onClick={() => setMonth(addMonths(month, 1))} disabled={!canNext} aria-label="Next month" className={`${iconButton} disabled:opacity-30`}><ChevronRight size={16} /></button>
          </div>
        </div>
        {/* The weekday letters and the days: the sheet's middle, and its right-hand column sideways. */}
        <div className="flex min-h-0 flex-col sideways:col-start-2 sideways:row-span-2 sideways:row-start-1">
        <div aria-hidden className={`grid shrink-0 grid-cols-7 text-center ${microLabelClassName} text-faint`}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, index) => <span key={`${d}-${index}`} className="py-1.5">{d}</span>)}
        </div>
        {/* In a short and narrow window (an upright phone with little height left) the days scroll
            between the head and the action. There the rows are 40px and the grid shows three and a
            half of them, so half a week is always cut by the fold and fades out at it: a phone draws
            no scrollbar at rest, so the cut and the fade are what say the month goes on. The room
            under the last row lets it scroll clear of the fade. */}
        <div className="scroll-quiet grid min-h-0 grid-cols-7 overflow-y-auto overscroll-contain text-center text-body max-[567px]:[@media(max-height:31.25em)]:max-h-[8.75rem] max-[567px]:[@media(max-height:31.25em)]:pb-6 max-[567px]:[@media(max-height:31.25em)]:[mask-image:linear-gradient(to_bottom,#000_calc(100%-1.75rem),transparent)]" onKeyDown={onGridKey}>
          {Array.from({ length: blanks }).map((_, index) => <span key={`blank-${index}`} className={row} />)}
          {Array.from({ length: total }, (_, i) => i + 1).map((day) => {
            const iso = isoDate(month.year, month.month, day);
            const disabled = !selectable(iso);
            const isStart = iso === start;
            const isEnd = iso === end;
            const inRange = Boolean(start && end) && iso > start && iso < end;
            return (
              <button
                key={day}
                type="button"
                onClick={() => select(iso)}
                disabled={disabled}
                tabIndex={iso === tabStop ? 0 : -1}
                data-iso={iso}
                aria-pressed={isStart || isEnd || inRange}
                aria-label={`${longDate(iso)}${isStart ? ', pickup day' : isEnd ? ', return day' : ''}`}
                aria-current={iso === today ? 'date' : undefined}
                data-autofocus={iso === tabStop ? '' : undefined}
                className={`relative ${row} text-muted outline-none transition-colors enabled:hover:text-ink focus-visible:before:absolute focus-visible:before:left-1/2 focus-visible:before:top-1/2 focus-visible:before:h-[34px] focus-visible:before:w-[34px] focus-visible:before:-translate-x-1/2 focus-visible:before:-translate-y-1/2 focus-visible:before:rounded-full focus-visible:before:ring-2 focus-visible:before:ring-gold/60 disabled:cursor-not-allowed disabled:text-dim`}
              >
                {inRange && <span className="absolute inset-y-[5px] left-0 right-0 bg-gold/15" />}
                {isStart && end && <span className="absolute inset-y-[5px] left-1/2 right-0 bg-gold/15" />}
                {isEnd && <span className="absolute inset-y-[5px] left-0 right-1/2 bg-gold/15" />}
                {iso === today && !isStart && !isEnd && <span className="absolute left-1/2 top-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dim2" aria-hidden />}
                {(isStart || isEnd) && <span className="absolute left-1/2 top-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold" />}
                {/* Capped at 22px, as on the Dates step: the columns cannot grow with the reader's text size. */}
                <span className={`absolute inset-0 grid place-items-center tabular-nums [font-size:min(1em,22px)]${isStart || isEnd ? ' font-semibold text-goldInk' : inRange ? ' text-ink' : ''}`}>{day}</span>
              </button>
            );
          })}
          {/* Six week rows always: the sheet grows from the bottom, so a month that needed fewer would move the month arrows under the thumb. */}
          {Array.from({ length: 42 - blanks - total }).map((_, index) => <span key={`tail-${index}`} className={row} />)}
        </div>
        </div>
        <div className="shrink-0 sideways:self-end">
          <p className="mt-2 text-center text-body-sm text-faint" aria-live="polite">{status}</p>
          <button
            type="button"
            onClick={() => onApply(start && end ? { start, end } : null)}
            disabled={Boolean(start) && !end}
            className={`mt-3 w-full rounded-full px-5 py-3.5 text-body font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${ctaClassName}`}
          >
            {start && end ? 'Show available cars' : start ? 'Choose a return day' : initial ? 'Clear dates' : 'Show all cars'}
          </button>
        </div>
      </div>
    </>
  );
}
