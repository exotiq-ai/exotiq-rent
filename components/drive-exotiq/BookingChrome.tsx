'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, X } from 'lucide-react';
import Image from 'next/image';
import { SiteBar } from '@/components/browse/SiteBar';
import { SavedLink } from '@/components/renters/SavedLink';
import { browseEnabled } from '@/domain/booking/config';
import { ctaClassName, eyebrowClassName, groundClassName, microLabelClassName, serifStyle } from '@/components/browse/tokens';
import { FLOW_STEPS } from './flow/steps';

/**
 * How the frame behaves. Below `lg` (1024px) both layouts are the 480px phone
 * frame; from `lg` up:
 *
 * - 'page':  storefront and vehicle detail, which are pages, not booking steps.
 *   Below lg a lockup-only bar links home; from lg the frame opens into a 1200px
 *   page, the site bar takes over, and the page owns its desktop grid.
 * - 'panel': booking flow and confirmation. The cage stays 480px — every step
 *   component renders unchanged — centered as a rounded panel, with an optional
 *   summary rail beside it. Only the flow passes a `step`, which renders the
 *   named progress; the confirmation passes none.
 */
export type FrameLayout = 'page' | 'panel';

/** Below 1024px a section inside the frame scrolls, not the window. Pages mark theirs with the
 * `data-scroll-root` attribute (written out at each page: a server component cannot read a
 * constant from this client module). */
const SCROLL_ROOT = '[data-scroll-root]';

// What this tab has been doing, kept outside React because it outlives every page:
// - `lastSeen`: the address (path and query) of the page now on screen;
// - `cameByHistory`: the address just changed through Back or Forward. The router restores the
//   window's scroll on such a visit but not a section's, so the frame does that itself (below);
// - `trail`: the addresses visited, newest last, so an on-screen Back can tell whether the page it
//   leads to is the one the renter just came from. Then it goes back in history and they land
//   where they were; otherwise it is an ordinary link.
let lastSeen = '';
let cameByHistory = false;
let firstFrame = true;
const trail: string[] = [];
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    // Back from a #fragment jump (the storefront's "Rental policies" link) is not a visit to another page.
    if (window.location.pathname + window.location.search !== lastSeen) cameByHistory = true;
  });
}

/**
 * The booking flow's progress (MP-17): one named item per FLOW_STEPS entry, so the count and
 * the names are the flow's own and cannot drift from the step eyebrows. Neutral by design
 * (ink and line, no gold); the items shrink and their labels truncate, so the longest label
 * fits a 320px frame. A step outside the flow marks no item current.
 */
function FlowProgress({ step }: { step: number }) {
  const valid = Number.isInteger(step) && step >= 1 && step <= FLOW_STEPS.length;
  return (
    <nav data-chrome="progress" aria-label="Booking progress" className="px-4 pb-2 pt-1">
      <ol className="flex items-center gap-2">
        {FLOW_STEPS.map((s, index) => {
          const n = index + 1;
          const state = !valid || n > step ? 'upcoming' : n === step ? 'current' : 'done';
          return (
            <li key={s.key} data-state={state} aria-current={state === 'current' ? 'step' : undefined} className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span aria-hidden="true" className={`h-[3px] w-full rounded-full ${state === 'upcoming' ? 'bg-line' : 'bg-ink'}`} />
              <span className={`truncate ${microLabelClassName} ${state === 'current' ? 'text-ink' : state === 'done' ? 'text-muted' : 'text-faint'}`}>{s.label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PhoneViewport({
  step,
  children,
  onBack,
  className = '',
  closeHref = '/',
  layout,
  rail,
  desktopNav,
  backHref,
  backLabel = 'Back',
  flow = false,
  roomy = false,
  frameClassName = '',
}: {
  /** 'panel' only: the flow step the progress marks current. Without it no progress renders. */
  step?: number;
  children: ReactNode;
  onBack?: () => void;
  className?: string;
  /** Where the X lands. `/` 307s to the DEFAULT tenant's storefront, which for
   * a third-party operator's renter is a different business — callers with an
   * operator in scope must pass that operator's storefront instead (T-8). */
  closeHref?: string;
  layout: FrameLayout;
  /** 'panel' only: summary column shown beside the panel from `lg` up. */
  rail?: ReactNode;
  /** 'page' only: right-hand links in the desktop site bar. */
  desktopNav?: ReactNode;
  /** Where Back leads when there is no step behind this one: the first booking step goes back to
   * the car, and a car page's phone bar goes back to the cars (owner decision 2026-12-02; the
   * storefront's own bar stays the lockup alone). */
  backHref?: string;
  backLabel?: string;
  /** 'panel' only, the booking flow: in a short window (a phone held sideways) the frame takes
   * its step's height and the page scrolls, so the header, progress and action bar no longer
   * hold most of the screen. The bar stays where it always is, the last thing in the column.
   * The same layout applies when large text leaves the step too little room: the step's shell
   * measures that and marks this frame `data-cramped` (flow/shared.tsx, ScreenShell). */
  flow?: boolean;
  /** The pages (storefront, car page, confirmation); the booking steps always have it. From 568px
   * wide, below the laptop layout and taller than the sideways layout reaches (an upright tablet),
   * the phone column opens from 480px to 720px, so two columns of cars, the car's photo and the
   * booking steps use the screen instead of leaving a third of it empty. The rule names its upper
   * bound: an arbitrary media variant is emitted after the `lg:` rules and would otherwise also
   * win on every laptop (tests/chrome/chrome.widths.test.tsx reads the cascade). Its lower height
   * bound is where `sideways:` ends (45em, tailwind.config.ts): the two never both apply. */
  roomy?: boolean;
  /** Extra classes for the frame itself (the column that holds the header, the page and the
   * action bar). The car page and the booking steps use it for their sideways layouts. */
  frameClassName?: string;
}) {
  const page = layout === 'page';
  const panel = layout === 'panel';
  // 'page' condenses its phone bar once the renter scrolls: the bar's padding
  // tightens, handing a few pixels back to the fleet. The window never scrolls
  // below lg — an inner section does — so the frame listens in the CAPTURE
  // phase (scroll does not bubble) like CookieControls. The bar sits outside
  // the scroll container, so tightening it never moves scrollTop and the
  // threshold cannot oscillate.
  const frameRef = useRef<HTMLDivElement>(null);
  const [condensed, setCondensed] = useState(false);
  useEffect(() => {
    if (!page) return;
    const frame = frameRef.current;
    if (!frame) return;
    const onScroll = (event: Event) => {
      if (!(event.target instanceof HTMLElement)) return;
      // Where the page marks its scroller, only that one condenses the bar: a panel that scrolls
      // inside the page (the open filters) or a photo strip swiped sideways must not move it.
      if (frame.querySelector(SCROLL_ROOT) && !event.target.matches(SCROLL_ROOT)) return;
      setCondensed(event.target.scrollTop > 40);
    };
    frame.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => frame.removeEventListener('scroll', onScroll, { capture: true });
  }, [page]);
  // A renter who opens a car from far down the list and comes back must land where they were, and
  // one who changes the sort or a filter must see the new list from its top. The window does both
  // by itself from 1024px; below that a section inside the frame scrolls, so the frame does it:
  // each address keeps its place for the browser session, put back only on a Back or Forward
  // visit, and any other new address starts at the top. Runs after every render and returns at
  // once unless the address changed (a filter changes the query without remounting this frame).
  useEffect(() => {
    const here = window.location.pathname + window.location.search;
    if (here === lastSeen) return;
    const byHistory = cameByHistory || (firstFrame && (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward');
    cameByHistory = false;
    firstFrame = false;
    const at = trail.lastIndexOf(here);
    if (byHistory && at >= 0) trail.length = at + 1;
    else trail.push(here);
    if (trail.length > 50) trail.splice(0, trail.length - 50);
    lastSeen = here;
    if (!page) return;
    const root = frameRef.current?.querySelector<HTMLElement>(SCROLL_ROOT);
    if (!root) return;
    let saved = 0;
    try { if (byHistory) saved = Number(window.sessionStorage.getItem(`de:scroll:${here}`)) || 0; } catch { /* storage unavailable: the page starts at the top */ }
    root.scrollTop = saved;
  });
  const pathname = usePathname();
  useEffect(() => {
    if (!page) return;
    const root = frameRef.current?.querySelector<HTMLElement>(SCROLL_ROOT);
    if (!root) return;
    let frameId = 0;
    const remember = () => {
      window.cancelAnimationFrame(frameId);
      // `lastSeen` is the page on screen, also in the moment a tapped link has already changed the address.
      frameId = window.requestAnimationFrame(() => {
        try { window.sessionStorage.setItem(`de:scroll:${lastSeen}`, String(Math.round(root.scrollTop))); } catch { /* same */ }
      });
    };
    root.addEventListener('scroll', remember, { passive: true });
    return () => {
      window.cancelAnimationFrame(frameId);
      root.removeEventListener('scroll', remember);
    };
  }, [page, pathname]);
  // An on-screen Back to the page the renter just came from goes back in history, so they return to
  // it as they left it (their place in the list, their filters) and the browser's own Back is not
  // left pointing at the page they just left. A page's Back matches on the path alone (the list may
  // carry filters); a step's Back must lead to exactly the address it names, which may carry dates
  // chosen since. Anything else (a direct visit, a modified click) is the plain link.
  const goBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!backHref || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const previous = trail[trail.length - 2];
    if (!previous) return;
    const target = new URL(backHref, window.location.origin);
    const from = new URL(previous, window.location.origin);
    if (from.pathname !== target.pathname || (!page && from.search !== target.search)) return;
    event.preventDefault();
    window.history.back();
  };
  // The frame carries no shadow (MP-16: the sticky bar or aside card is each
  // surface's one elevated element). From 481px, where the 480px cage stops
  // filling the viewport, a side hairline frames it; 'page' cancels it from lg,
  // where the frame opens into the transparent 1200px page.
  // A phone held sideways (`sideways:`, see tailwind.config.ts): a page's frame takes the whole
  // width and its side hairlines go. What the page does with the width is the page's own business
  // (`frameClassName`): the car page lays itself out in two columns on this frame's grid.
  // Sideways, a phone's notch and its home indicator sit at the two ends of the screen. A frame
  // that lays itself out there (`frameClassName`) has dropped its page's own side padding, so the
  // frame holds the gutters: 16px, or the inset where that is more. A frame that only widens keeps
  // its page's padding and adds the inset alone. Such a frame scrolls with the window and pins
  // nothing, so it also keeps the foot of the page clear of the home indicator.
  const sidewaysGutters = 'sideways:pb-[env(safe-area-inset-bottom)] sideways:pl-[max(1rem,env(safe-area-inset-left))] sideways:pr-[max(1rem,env(safe-area-inset-right))]';
  const sidewaysPage = `sideways:max-w-none sideways:border-x-0${frameClassName ? '' : ' sideways:pl-[env(safe-area-inset-left)] sideways:pr-[env(safe-area-inset-right)]'}`;
  const roomyColumn = 'min-[568px]:max-lg:[@media(min-height:45.01em)]:max-w-[720px]';
  // The booking steps from 1024px (a laptop, and a tablet held sideways): the panel is as tall as
  // its step and the page scrolls, with the action bar staying at the foot of the window (the
  // last lines of this comment). It was a panel of fixed height with the step scrolling inside it:
  // on an ordinary laptop and on every tablet held sideways that cut the calendar's last weeks and
  // hid the pickup times under the bar, with a thin scrollbar as the only sign. The panel keeps
  // its old height as a floor, so a short step still fills it and the bar still sits at its foot.
  // The bar's own recipe does not change (tests/bars pin it): the frame, here, makes it stay at the
  // foot of the window while the page scrolls under it, and gives it the panel's lower corners,
  // which the panel no longer clips.
  const flowBarFromLaptop = 'lg:[&_[data-chrome=pinned-bar]]:sticky lg:[&_[data-chrome=pinned-bar]]:bottom-0 lg:[&_[data-chrome=pinned-bar]]:rounded-b-3xl';
  const frameDesktop = page
    ? `${roomy ? roomyColumn : ''} ${sidewaysPage} lg:h-auto lg:max-w-[1200px] lg:overflow-visible lg:border-0 lg:bg-transparent`
    : panel
      ? flow
        ? `group/frame ${roomyColumn} data-[cramped]:h-auto data-[cramped]:min-h-dvh data-[cramped]:overflow-visible [@media(max-height:31.25em)]:h-auto [@media(max-height:31.25em)]:min-h-dvh [@media(max-height:31.25em)]:overflow-visible lg:mx-0 lg:h-auto lg:min-h-[min(880px,calc(100dvh-8.5rem))] lg:max-w-[540px] lg:overflow-visible lg:rounded-3xl lg:border lg:border-line ${flowBarFromLaptop}`
        : 'lg:mx-0 lg:h-[min(880px,calc(100dvh-8.5rem))] lg:max-w-[540px] lg:rounded-3xl lg:border lg:border-line'
      : '';
  const iconControl = 'grid h-11 w-11 place-items-center rounded-lg text-muted transition hover:bg-surface hover:text-ink';

  // MP-11: the ground + vignette as two utilities (see groundClassName) — the
  // old single background value compiled to an invalid background-color that
  // browsers dropped, so this main was transparent and the desktop storefront
  // sat on the body's #000.
  return (
    <main className={`min-h-screen ${groundClassName} text-ink ${className}`}>
      {/* Demo 2026-12-02: the booking steps get the site bar on a laptop as well, so the brand sits
          at the top of the page and the panel's own header keeps only Back and Close there. */}
      {panel && <SiteBar homeHref={closeHref} className="hidden lg:block" />}
      {page && (
        <SiteBar homeHref={closeHref} className="hidden lg:block">
          <div className="flex items-center gap-6">
            {desktopNav && <nav className={`flex items-center gap-7 ${eyebrowClassName} text-muted`}>{desktopNav}</nav>}
            {browseEnabled() && <SavedLink />}
          </div>
        </SiteBar>
      )}
      <div className={panel ? 'lg:mx-auto lg:flex lg:w-full lg:max-w-[1040px] lg:items-start lg:justify-center lg:gap-12 lg:px-8 lg:py-8' : ''}>
        {panel && rail && <aside className="hidden animate-rise-in lg:sticky lg:top-24 lg:block lg:w-[380px] lg:shrink-0 xl:w-[420px]">{rail}</aside>}
        {/* A definite viewport height lets flex-1 children
            scroll internally — with min-h alone the frame grows to content and
            the "sticky" footer lands below the fold. Compact cookie controls
            are inside that footer, not above the frame. */}
        <div ref={frameRef} data-flow-frame={flow ? '' : undefined} className={`relative mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-panel min-[481px]:border-x min-[481px]:border-line ${frameDesktop}${frameClassName ? ` ${frameClassName} ${sidewaysGutters}` : ''}`}>
          {page
            ? (
              // Below lg the storefront and vehicle detail are pages, not booking
              // steps: the lockup, linking home. No Close, no steps. A page that says
              // where Back leads (the car page: back to the cars) shows a Back arrow
              // on the left; the lockup stays centred either way.
              // No `priority`: the bar is lg:hidden, and a preload for a 17KB logo
              // competes with the hero's LCP preload on every load.
              <div data-chrome="mobile-bar" className={`${backHref ? 'relative ' : ''}flex flex-shrink-0 items-center justify-center px-4 transition-[padding] duration-300 motion-reduce:transition-none ${condensed ? 'pb-0.5 pt-[calc(env(safe-area-inset-top)+4px)]' : 'pb-1 pt-[calc(env(safe-area-inset-top)+10px)]'} lg:hidden`}>
                {backHref && <Link href={backHref} onClick={goBack} aria-label={backLabel} className={`absolute bottom-0 left-3 ${condensed ? 'mb-0.5' : 'mb-1'} ${iconControl}`}><ArrowLeft size={20} /></Link>}
                <Link href={closeHref} className="flex h-11 items-center px-2">
                  <Image src="/images/logos/drive-exotiq-lockup-transparent.png" alt="Drive Exotiq" width={110} height={22} style={{ height: 22, width: 'auto' }} className="opacity-95" />
                </Link>
              </div>
            )
            : (
              <div className={`grid flex-shrink-0 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center px-3 transition-[padding] duration-300 motion-reduce:transition-none ${page && condensed ? 'pb-0.5 pt-[calc(env(safe-area-inset-top)+4px)]' : 'pb-1 pt-[calc(env(safe-area-inset-top)+10px)]'} ${page ? 'lg:hidden' : ''}`}>
                {/* A step with nothing behind it in the flow goes back to where the renter came from, when the caller says where that is. */}
                {!onBack && backHref ? (
                  <Link href={backHref} onClick={goBack} aria-label={backLabel} className={iconControl}><ArrowLeft size={20} /></Link>
                ) : (
                  <button type="button" onClick={onBack} disabled={!onBack} className={`${iconControl} disabled:opacity-30`} aria-label="Back">
                    <ArrowLeft size={20} />
                  </button>
                )}
                <div className={`flex items-center justify-center ${panel ? 'lg:invisible' : ''}`}>
                  {/* The Drive Exotiq lockup at 22px sits at the same optical size the
                      old 26px mark did inside the 40px header row (MP-12). */}
                  {/* No `priority`: a preload for a 17KB logo competes with the
                      hero's LCP preload on every load. */}
                  <Image src="/images/logos/drive-exotiq-lockup-transparent.png" alt="Drive Exotiq" width={110} height={22} style={{ height: 22, width: 'auto' }} className="opacity-95" />
                </div>
                <Link href={closeHref} className={iconControl} aria-label="Close booking flow">
                  <X size={20} />
                </Link>
              </div>
            )}
          {panel && step !== undefined && <FlowProgress step={step} />}
          <div className={`flex min-h-0 flex-1 flex-col${flow ? ' group-data-[cramped]/frame:flex-none [@media(max-height:31.25em)]:flex-none lg:flex-auto' : ''}`}>{children}</div>
        </div>
      </div>
    </main>
  );
}

export function BookingChrome({ step, children, onBack, closeHref, rail, backHref, backLabel, frameClassName }: { step: number; children: ReactNode; onBack?: () => void; closeHref?: string; rail?: ReactNode; backHref?: string; backLabel?: string; frameClassName?: string }) {
  return <PhoneViewport step={step} onBack={onBack} closeHref={closeHref} layout="panel" rail={rail} backHref={backHref} backLabel={backLabel} flow frameClassName={frameClassName} className="font-[family-name:var(--font-drive-inter),system-ui,-apple-system,sans-serif]">{children}</PhoneViewport>;
}

/**
 * Page title on the booking surfaces: its own step is title, and a caller that
 * wants another size must pass it under a breakpoint variant. Two size steps
 * on one element do not resolve by className order or by scale: Tailwind emits
 * them sorted by name, so the alphabetically later step wins (MP-15). Variant
 * steps are emitted after base ones and always win.
 */
export function HTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h1
      className={`text-title leading-[1.12] text-ink ${className}`}
      style={serifStyle}
    >
      {children}
    </h1>
  );
}

/**
 * `disabled` is inert: for states the renter cannot fix (pending quote, request in flight).
 * `softDisabled` (MP-18) looks the same but stays focusable and keeps its onClick, marked
 * aria-disabled: the handler explains what is missing instead of doing nothing. A real disable
 * wins over a soft one. Without softDisabled the button renders exactly as before.
 */
export function PrimaryButton({ children, onClick, disabled = false, softDisabled = false }: { children: ReactNode; onClick?: () => void; disabled?: boolean; softDisabled?: boolean }) {
  const soft = softDisabled && !disabled;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-disabled={soft ? true : undefined}
      className={`w-full rounded-xl px-5 py-4 text-body font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${ctaClassName}${soft ? ' cursor-not-allowed opacity-45' : ''}`}
    >
      {children}
    </button>
  );
}

export function Money({ cents, large = false }: { cents: number; large?: boolean }) {
  // Statement parity (T-7): an amount that will be charged as $1,730.66 must
  // render as $1,730.66 — rounding here meant "Total due" never matched the
  // renter's card statement. Whole dollars keep the clean display.
  const digits = cents % 100 === 0 ? 0 : 2;
  const value = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);
  return <span className={large ? 'text-heading font-medium tabular-nums' : 'tabular-nums'}>{value}</span>;
}
