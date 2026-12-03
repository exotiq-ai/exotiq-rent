'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, SlidersHorizontal, X } from 'lucide-react';
import type { MarketplaceFacets, MarketplaceQuery } from '@/domain/booking/publicContracts';
import { MARKETPLACE_SORTS, PRICE_BANDS, daysBetween } from '@/domain/booking/marketplaceQuery';
import { addDays, formatRangeLabel } from '@/domain/booking/dates';
import { localTodayIso } from '@/domain/booking/availability';
import { ctaOutlineClassName, datePillClassName, microLabelClassName } from './tokens';
import { RangeCalendar, type DateRange } from './RangeCalendar';

/** The control that navigated, so its successor can take focus after the keyed remount (same document, no storage). */
let pendingFocusId: string | null = null;
/** Whether the mobile filter sheet was open, surviving the keyed remount a
 * chip tap causes — otherwise the sheet slams shut after every selection. */
let pendingFiltersOpen = false;
/** The same for the rest of the makes, once a renter has asked to see them. */
let pendingMoreMakes = false;
/** Makes shown before "More makes": the fleet's biggest four, so no group in the panel asks a renter to weigh more than a handful. */
const MAKES_SHOWN = 4;

function datesHint(start: string, end: string): string {
  if (start && end) return 'Cars shown are free for these dates.';
  if (start) return 'Add a return date to filter by availability.';
  if (end) return 'Add a pickup date to filter by availability.';
  return 'Pick pickup and return days to see what is free.';
}

const SORT_LABELS: Record<MarketplaceQuery['sort'], string> = {
  featured: 'Featured',
  price_asc: 'Lowest price',
  price_desc: 'Highest price',
  newest: 'Newest',
};

/**
 * Horizontal filter bar for a single storefront (MP-8): the cyan mockup's
 * anatomy — sort pills, make chips, price-band chips — in the gold language.
 * Same contract as the browse rail: a plain GET form whose URL is the only
 * state (shareable, works with JavaScript off), navigating on every change.
 * Inputs are visually hidden and the chip is their label, so keyboard and
 * screen-reader behaviour is the native control's. Mount it with a key tied
 * to the query so uncontrolled inputs never keep stale state across
 * search-param navigations.
 */
export function FilterBar({ facets, query, action, idPrefix = 'sf', resultCount, live }: { facets: MarketplaceFacets; query: MarketplaceQuery; action: string; idPrefix?: string; /** What each chip would give with the other groups as they are now, keyed by the chip's value in lower case. `facets` still decides which chips exist and their order. */ live?: { makes: Record<string, number>; types: Record<string, number>; bands: Record<string, number> }; /** How many cars the page shows for this query: names the button that closes the panel. */ resultCount?: number }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  // MP-12: a chip flipped and then nothing happened for the RPC round-trip.
  // The push runs in a transition so the form knows it is pending: an ink
  // hairline at the top and dimmed controls until the new grid commits.
  const [isPending, startTransition] = useTransition();
  // The form remounts (keyed on the query) when a change commits, which drops
  // keyboard focus to <body>. Remember the control that navigated and put
  // focus back on its successor (MP-12).
  useEffect(() => {
    const id = pendingFocusId;
    if (!id) return;
    pendingFocusId = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    document.getElementById(id)?.focus({ preventScroll: true });
  }, []);

  const currentBand = PRICE_BANDS.find(
    (b) => b.minCents === (query.minDailyRateCents ?? 0) && b.maxCents === query.maxDailyRateCents,
  )?.value ?? '';
  const hasWindow = Boolean(query.start && query.end);
  // chipActive counts what lives behind the mobile pill (dates stay outside it).
  const chipActive = query.makes.length + query.types.length + (currentBand ? 1 : 0);
  const active = chipActive + (hasWindow ? 1 : 0);
  const [moreOpen, setMoreOpen] = useState(() => pendingFiltersOpen);
  const [moreMakes, setMoreMakes] = useState(() => pendingMoreMakes);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const today = localTodayIso();
  const [hint, setHint] = useState(() => datesHint(query.start ?? '', query.end ?? ''));

  // Keep the drop-off picker honest as the pickup moves, and never submit an
  // inverted pair: pushing pickup past drop-off carries the rental length
  // forward instead of wiping the renter's dates.
  const reconcileDates = (): { start: string; end: string } => {
    const f = form.current!;
    const startEl = f.elements.namedItem('start') as HTMLInputElement;
    const endEl = f.elements.namedItem('end') as HTMLInputElement;
    const start = startEl.value;
    let end = endEl.value;
    endEl.min = start ? addDays(start, 1) : addDays(today, 1);
    if (start && end && end <= start) {
      const prevDays = query.start && query.end ? Math.max(1, daysBetween(query.start, query.end)) : 1;
      end = addDays(start, prevDays);
      endEl.value = end;
    }
    setHint(datesHint(start, end));
    return { start, end };
  };
  // Price bands are contiguous and inclusive, so their counts sum to the fleet.
  const fleetSize = facets.priceBands.reduce((n, b) => n + b.count, 0);
  // A lone type chip only earns its place when it can narrow the result —
  // i.e. some cars are still unclassified. One type across the whole fleet
  // would toggle between N of N and N of N.
  const typesNarrow = facets.types.length > 1 || (facets.types.length === 1 && facets.types[0].count < fleetSize);

  const navigate = () => {
    if (!form.current) return;
    // Dates apply as a pair: with only one picked, wait for the other (the
    // hint says so) instead of navigating to a URL the parser would drop.
    const { start, end } = reconcileDates();
    if ((start === '') !== (end === '')) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.id && form.current.contains(active)) pendingFocusId = active.id;
    const data = new FormData(form.current);
    const params = new URLSearchParams();
    data.forEach((value, key) => {
      if (typeof value !== 'string' || value === '') return;
      if (key === 'sort' && value === 'featured') return;
      params.append(key, value);
    });
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${action}?${qs}` : action));
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const { start, end } = reconcileDates();
    if ((start === '') !== (end === '')) {
      const missing = form.current!.elements.namedItem(start ? 'end' : 'start') as HTMLInputElement;
      missing.setCustomValidity(start ? 'Add a drop-off date' : 'Add a pickup date');
      missing.reportValidity();
      missing.focus();
      missing.setCustomValidity('');
      return;
    }
    navigate();
  };

  // The gold calendar (owner decision, 2026-12-01; was ticket MP-13) writes the two hidden
  // `start`/`end` inputs and navigates, so the URL stays the only state and the names stay
  // the ones vehicle links, the booking flow and analytics already read. The hidden inputs
  // carry their names only once the page is interactive: without JavaScript the <noscript>
  // date boxes are the form's only `start` and `end`.
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const datesButton = useRef<HTMLButtonElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);
  const applyDates = (range: DateRange | null) => {
    setCalendarOpen(false);
    if (startInput.current) startInput.current.value = range?.start ?? '';
    if (endInput.current) endInput.current.value = range?.end ?? '';
    pendingFocusId = `${idPrefix}-dates-button`;
    // When the dates did not change no navigation follows to hand the focus back, and it would
    // fall to the page with the sheet gone. So it goes to the dates button now, either way.
    datesButton.current?.focus({ preventScroll: true });
    navigate();
  };
  const closeCalendar = (restoreFocus = true) => {
    setCalendarOpen(false);
    if (restoreFocus) datesButton.current?.focus();
  };

  const row = 'flex flex-wrap items-center gap-2';
  const label = `mr-1 ${microLabelClassName} text-faint`;
  const chip = 'relative cursor-pointer group-data-[pending]:opacity-75 group-data-[pending]:cursor-progress transition-opacity';
  const face =
    'inline-flex select-none items-center gap-1.5 rounded-full border border-line2 bg-field px-3 py-1.5 text-body-sm text-muted transition active:scale-[0.97] active:bg-surface2 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:px-3.5 ' +
    'peer-checked:border-ink peer-checked:bg-surface2 peer-checked:font-semibold peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-gold/60 hover:border-faint hover:text-ink ' +
    'peer-disabled:cursor-not-allowed peer-disabled:opacity-40 peer-disabled:hover:border-line2 peer-disabled:hover:text-muted';
  // Each count says what that chip would give with the other groups as they are now (see `live`),
  // so the numbers stay true once a filter is on, and a chip that would empty the list is
  // switched off instead of leading to "Show 0 cars". A chosen chip can always be un-chosen.
  // With dates on, the list also drops cars that are busy, which no count here knows: then the
  // counts are hidden, as before.
  const count = `text-micro tabular-nums text-faint${hasWindow ? ' hidden' : ''}`;
  // A make or type with no car under the other filters has no row in `live` at all: that is a
  // count of 0, not a reason to fall back to the fleet's number.
  const liveCount = (group: 'makes' | 'types' | 'bands', value: string, fallback: number) => (live ? live[group][value.toLowerCase()] ?? 0 : fallback);

  return (
    <form ref={form} method="get" action={action} onSubmit={onSubmit} onChange={navigate} className="group relative space-y-2.5" aria-busy={isPending} data-pending={isPending ? '' : undefined} aria-label="Filter the fleet">
      {/* Always mounted, opacity-toggled, so the rail never jumps. */}
      <span aria-hidden className={`pointer-events-none absolute -top-2 left-0 h-px w-full bg-ink transition-opacity motion-reduce:animate-none ${isPending ? 'animate-pulse opacity-100' : 'opacity-0'}`} />
      <p role="status" className="sr-only">{isPending ? 'Updating results…' : ''}</p>
      {/* Demo 2026-12-02 (cars first): dates and Filters & sort share one compact row above the
          cars on every screen size; the chips open under it on demand, desktop included. */}
      <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1" role="group" aria-label="Dates">
        <span className="relative">
          <button
            ref={datesButton}
            id={`${idPrefix}-dates-button`}
            type="button"
            onClick={() => setCalendarOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={calendarOpen}
            aria-describedby={`${idPrefix}-dates-hint`}
            className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-body font-medium transition hover:border-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 active:scale-[0.97] motion-reduce:active:scale-100 ${hasWindow ? 'border-ink bg-surface2 text-ink' : 'border-line2 bg-field text-muted'}`}
          >
            <CalendarDays size={16} className={hasWindow ? 'text-ink' : 'text-muted'} aria-hidden />
            {hasWindow ? formatRangeLabel(query.start!, query.end!) : 'Add dates'}
          </button>
          <RangeCalendar open={calendarOpen} initial={hasWindow ? { start: query.start!, end: query.end! } : null} today={today} onApply={applyDates} onClose={closeCalendar} />
        </span>
        {hasWindow && interactive && (
          <button type="button" onClick={() => applyDates(null)} aria-label="Clear dates" className="grid h-11 w-11 place-items-center rounded-full text-muted transition hover:bg-surface2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60">
            <X size={18} aria-hidden />
          </button>
        )}
        <input ref={startInput} type="hidden" name={interactive ? 'start' : undefined} defaultValue={query.start ?? ''} />
        <input ref={endInput} type="hidden" name={interactive ? 'end' : undefined} defaultValue={query.end ?? ''} />
        <noscript>
          {/* Without JavaScript the calendar cannot open: the browser's own date boxes still filter. */}
          <span className="flex flex-nowrap items-center gap-2">
            <label className="sr-only" htmlFor={`${idPrefix}-start`}>Pickup date</label>
            <input id={`${idPrefix}-start`} type="date" name="start" min={today} max={addDays(today, 180)} defaultValue={query.start ?? ''} className={`${datePillClassName} min-w-[8.5rem]`} />
            <span className="text-label text-faint">to</span>
            <label className="sr-only" htmlFor={`${idPrefix}-end`}>Drop-off date</label>
            <input id={`${idPrefix}-end`} type="date" name="end" min={addDays(today, 1)} max={addDays(today, 181)} defaultValue={query.end ?? ''} className={`${datePillClassName} min-w-[8.5rem]`} />
          </span>
        </noscript>
        <p id={`${idPrefix}-dates-hint`} className="sr-only" aria-live="polite">{hint}</p>
      </div>
      {/* On a phone, everything but the dates lives behind one pill — the chip
          stack was eating the storefront above the fold. Not a <details>: a
          closed one removes its content from rendering entirely, so no class
          could keep the rows visible on desktop. A button + hidden/lg:block
          panel keeps desktop untouched, and the open state survives the keyed
          remount via pendingFiltersOpen. Without JavaScript the pill is inert
          and phones see dates only — the chips are an enhancement there. */}
      <button
        ref={filtersButton}
        type="button"
        onClick={() => {
          pendingFiltersOpen = !moreOpen;
          setMoreOpen(!moreOpen);
          // The panel opens in the page, under this row at the top of the list (the row stops
          // following the scroll while it is open), so the list goes back to its top with it.
          if (!moreOpen) form.current?.closest<HTMLElement>('[data-scroll-root]')?.scrollTo({ top: 0 });
        }}
        aria-expanded={moreOpen}
        aria-controls={`${idPrefix}-more-filters`}
        className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-body font-medium transition hover:border-faint active:scale-[0.97] motion-reduce:active:scale-100 ${chipActive > 0 || moreOpen ? 'border-ink bg-surface2 text-ink' : 'border-line2 bg-field text-muted'}`}
      >
        <SlidersHorizontal size={16} className={chipActive > 0 ? 'text-ink' : 'text-muted'} aria-hidden />
        Filters &amp; sort
        {chipActive > 0 && <><span aria-hidden className="rounded-full bg-ink px-1.5 py-0.5 text-micro font-semibold tabular-nums text-ground">{chipActive}</span><span className="sr-only">, {chipActive} {chipActive === 1 ? 'filter' : 'filters'} on</span></>}
      </button>
      </div>
      <div id={`${idPrefix}-more-filters`} data-filters-open={moreOpen ? '' : undefined} className={`space-y-2.5 rounded-2xl border border-line bg-panel p-3.5 ${moreOpen ? 'block' : 'hidden'}`}>
      <div className={row} role="group" aria-labelledby={`${idPrefix}-sort-label`}>
        <span id={`${idPrefix}-sort-label`} className={label}>Sort</span>
        {MARKETPLACE_SORTS.map((s) => (
          <label key={s} className={chip}>
            <input type="radio" name="sort" value={s} defaultChecked={query.sort === s} className="peer sr-only" id={`${idPrefix}-sort-${s}`} />
            <span className={face}>{SORT_LABELS[s]}</span>
          </label>
        ))}
      </div>

      {typesNarrow && (
        <div className={row} role="group" aria-labelledby={`${idPrefix}-type-label`}>
          <span id={`${idPrefix}-type-label`} className={label}>Type</span>
          {facets.types.map((t) => (
            <label key={t.value} className={chip}>
              <input id={`${idPrefix}-type-${t.value}`} type="checkbox" name="type" value={t.value} defaultChecked={query.types.includes(t.value)} disabled={!query.types.includes(t.value) && liveCount('types', t.value, t.count) === 0} className="peer sr-only" />
              <span className={face}>{t.label}<span className={count}> {liveCount('types', t.value, t.count)}</span></span>
            </label>
          ))}
        </div>
      )}

      {facets.makes.length > 1 && (
        <div className={row} role="group" aria-labelledby={`${idPrefix}-make-label`}>
          <span id={`${idPrefix}-make-label`} className={label}>Make</span>
          {facets.makes.map((m, index) => {
            const checked = query.makes.some((x) => x.toLowerCase() === m.value.toLowerCase());
            // The biggest makes first; the rest wait behind one button. A chosen make always shows.
            const tucked = index >= MAKES_SHOWN && !moreMakes && !checked;
            return (
              <label key={m.value} className={`${chip}${tucked ? ' hidden' : ''}`}>
                <input id={`${idPrefix}-make-${m.value.replace(/\s+/g, '-')}`} type="checkbox" name="make" value={m.value} defaultChecked={checked} disabled={!checked && liveCount('makes', m.value, m.count) === 0} className="peer sr-only" />
                <span className={face}>{m.label}<span className={count}> {liveCount('makes', m.value, m.count)}</span></span>
              </label>
            );
          })}
          {facets.makes.length > MAKES_SHOWN && (
            <button
              type="button"
              id={`${idPrefix}-more-makes`}
              onClick={() => { pendingMoreMakes = !moreMakes; setMoreMakes(!moreMakes); }}
              aria-expanded={moreMakes}
              className="rounded-full px-2 py-1.5 text-body-sm font-medium text-ink underline decoration-faint underline-offset-4 transition hover:decoration-ink [@media(pointer:coarse)]:min-h-11"
            >
              {moreMakes ? 'Fewer makes' : `More makes (${facets.makes.length - MAKES_SHOWN})`}
            </button>
          )}
        </div>
      )}

      <div className={row} role="group" aria-labelledby={`${idPrefix}-band-label`}>
        <span id={`${idPrefix}-band-label`} className={label}>Daily rate</span>
        <label className={chip}>
          <input id={`${idPrefix}-band-any`} type="radio" name="band" value="" defaultChecked={currentBand === ''} className="peer sr-only" />
          <span className={face}>Any</span>
        </label>
        {facets.priceBands.filter((b) => b.count > 0).map((b) => (
          <label key={b.value} className={chip}>
            <input id={`${idPrefix}-band-${b.value}`} type="radio" name="band" value={b.value} defaultChecked={currentBand === b.value} disabled={currentBand !== b.value && liveCount('bands', b.value, b.count) === 0} className="peer sr-only" />
            <span className={face}>{b.label}<span className={count}> {liveCount('bands', b.value, b.count)}</span></span>
          </label>
        ))}
        {active > 0 && (
          <Link href={action} className="ml-1 text-body-sm text-faint underline decoration-line underline-offset-4 transition hover:text-ink [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center">
            {hasWindow && active === 1 ? 'Clear dates' : `Clear ${active === 1 ? 'filter' : 'filters'}`}
          </Link>
        )}
        <noscript>
          <button type="submit" className={`rounded-full px-3 py-1.5 text-body-sm font-semibold ${ctaOutlineClassName}`}>Apply</button>
        </noscript>
      </div>
      {resultCount !== undefined && (
        <button
          type="button"
          onClick={() => { pendingFiltersOpen = false; setMoreOpen(false); filtersButton.current?.focus(); }}
          className={`w-full rounded-full px-4 py-2.5 text-body font-medium lg:hidden ${ctaOutlineClassName}`}
        >
          {resultCount === 1 ? 'Show 1 car' : `Show ${resultCount} cars`}
        </button>
      )}
      </div>
    </form>
  );
}
