'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { addDays, addMonths, compareMonthKeys, daysInMonth, firstWeekdayOfMonth, formatRangeLabel, formatShortDate, isoDate, monthKeyFromIso, monthLabel, type MonthKey } from '@/domain/booking/dates';
import { ctaClassName, elevatedClassName, microLabelClassName } from './tokens';

export type DateRange = { start: string; end: string };

/** Full date for a day cell's accessible name: the bare digit tells a screen reader nothing. */
function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * The storefront's date picker: the booking flow's gold calendar in a sheet (phone) or a popover
 * (desktop), in place of the browser's own date boxes. Two taps, pickup day then return day; a
 * tap on or before the pickup day starts over. Nothing applies until "Show cars", which hands the
 * range back; the caller puts it in the URL under the same `start` and `end` names as before.
 *
 * It knows nothing about availability: the storefront checks the whole fleet once the range is
 * applied, as it always has. Past days are disabled; the window is today to `maxDays` ahead.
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
  onClose: () => void;
}) {
  const titleId = useId();
  const [start, setStart] = useState(initial?.start ?? '');
  const [end, setEnd] = useState(initial?.end ?? '');
  const minMonth = monthKeyFromIso(today);
  const lastDay = addDays(today, maxDays);
  const maxMonth = monthKeyFromIso(lastDay);
  const [month, setMonth] = useState<MonthKey>(() => monthKeyFromIso(initial?.start || today));
  const panel = useRef<HTMLDivElement>(null);

  // Each opening starts from what the page has applied, not from an abandoned selection.
  useEffect(() => {
    if (!open) return;
    setStart(initial?.start ?? '');
    setEnd(initial?.end ?? '');
    setMonth(monthKeyFromIso(initial?.start || today));
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const select = (iso: string) => {
    if (!start || end || iso <= start) {
      setStart(iso);
      setEnd('');
      return;
    }
    setEnd(iso);
  };

  const status = !start ? 'Tap your pickup day' : !end ? `Pickup ${formatShortDate(start)} · now tap your return day` : formatRangeLabel(start, end);
  const canPrev = compareMonthKeys(month, minMonth) > 0;
  const canNext = compareMonthKeys(month, maxMonth) < 0;
  const total = daysInMonth(month);
  const blanks = firstWeekdayOfMonth(month);

  return (
    <>
      {/* Phone: a dimmed page behind a bottom sheet. Desktop: no scrim, the panel drops below the pill. */}
      <button type="button" aria-label="Close dates" tabIndex={-1} onClick={onClose} className="fixed inset-0 z-40 cursor-default bg-ground/70 lg:hidden" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] rounded-t-2xl border border-line bg-panel px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3 ${elevatedClassName} lg:absolute lg:inset-x-auto lg:bottom-auto lg:left-0 lg:top-full lg:mt-2 lg:w-[22rem] lg:rounded-2xl lg:pb-4`}
      >
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink"><X size={18} /></button>
          <h2 id={titleId} className="text-body font-semibold text-ink">Select dates</h2>
          <button type="button" onClick={() => { setStart(''); setEnd(''); }} disabled={!start} className="h-10 rounded-lg px-2 text-body-sm font-semibold text-ink underline decoration-faint underline-offset-4 transition disabled:text-faint disabled:no-underline disabled:opacity-60">Reset</button>
        </div>
        <div className="mt-2 flex items-center justify-between px-1">
          <button type="button" onClick={() => setMonth(addMonths(month, -1))} disabled={!canPrev} aria-label="Previous month" className="grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink disabled:opacity-30"><ChevronLeft size={16} /></button>
          <span className="text-body font-medium text-ink" aria-live="polite">{monthLabel(month)}</span>
          <button type="button" onClick={() => setMonth(addMonths(month, 1))} disabled={!canNext} aria-label="Next month" className="grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink disabled:opacity-30"><ChevronRight size={16} /></button>
        </div>
        <div className={`mt-2 grid grid-cols-7 text-center ${microLabelClassName} text-faint`}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, index) => <span key={`${d}-${index}`} className="py-1.5">{d}</span>)}
        </div>
        <div className="grid grid-cols-7 text-center text-body">
          {Array.from({ length: blanks }).map((_, index) => <span key={`blank-${index}`} className="h-11" />)}
          {Array.from({ length: total }, (_, i) => i + 1).map((day) => {
            const iso = isoDate(month.year, month.month, day);
            const disabled = iso < today || iso > lastDay;
            const isStart = iso === start;
            const isEnd = iso === end;
            const inRange = Boolean(start && end) && iso > start && iso < end;
            return (
              <button
                key={day}
                type="button"
                onClick={() => select(iso)}
                disabled={disabled}
                aria-pressed={isStart || isEnd || inRange}
                aria-label={longDate(iso)}
                aria-current={iso === today ? 'date' : undefined}
                data-autofocus={(start ? isStart : iso === today) ? '' : undefined}
                className="relative h-11 text-muted outline-none transition-colors enabled:hover:text-ink focus-visible:before:absolute focus-visible:before:left-1/2 focus-visible:before:top-1/2 focus-visible:before:h-[34px] focus-visible:before:w-[34px] focus-visible:before:-translate-x-1/2 focus-visible:before:-translate-y-1/2 focus-visible:before:rounded-full focus-visible:before:ring-2 focus-visible:before:ring-gold/60 disabled:cursor-not-allowed disabled:text-dim"
              >
                {inRange && <span className="absolute inset-y-[5px] left-0 right-0 bg-gold/10" />}
                {isStart && end && <span className="absolute inset-y-[5px] left-1/2 right-0 bg-gold/10" />}
                {isEnd && <span className="absolute inset-y-[5px] left-0 right-1/2 bg-gold/10" />}
                {iso === today && !isStart && !isEnd && <span className="absolute left-1/2 top-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-line2" aria-hidden />}
                {(isStart || isEnd) && <span className="absolute left-1/2 top-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold" />}
                <span className={`absolute inset-0 grid place-items-center tabular-nums${isStart || isEnd ? ' font-semibold text-goldInk' : inRange ? ' text-ink' : ''}`}>{day}</span>
              </button>
            );
          })}
          {Array.from({ length: 42 - blanks - total }).map((_, index) => <span key={`tail-${index}`} className="h-11" />)}
        </div>
        <p className="mt-2 text-center text-label text-faint" aria-live="polite">{status}</p>
        <button
          type="button"
          onClick={() => onApply(start && end ? { start, end } : null)}
          disabled={Boolean(start) && !end}
          className={`mt-3 w-full rounded-xl px-5 py-3.5 text-body font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${ctaClassName}`}
        >
          {start && end ? 'Show available cars' : start ? 'Choose a return day' : initial ? 'Clear dates' : 'Show all cars'}
        </button>
      </div>
    </>
  );
}
