'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { CarFront, ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import { HTitle } from './BookingChrome';
import { CarName } from '@/components/browse/CarName';
import { PhotoShimmer } from '@/components/browse/photoPlaceholder';
import { FadeImage } from '@/components/browse/FadeImage';
import { useFocusTrap } from '@/components/browse/focusTrap';

/**
 * The car's photos (demo 2026-12-02, owner: a gallery that swipes, opens full screen and zooms;
 * operators will supply at least five detail photos plus one rendered photo through the Command
 * Center, and those land here).
 *
 * Phone: the photos side by side under native scroll-snap, so a swipe is the browser's own,
 * with a "1 / 5" counter. Laptop: the main photo with arrows and a thumbnail strip under it.
 * Either way a tap opens the viewer: full screen, swipe or arrow keys between photos, a tap or
 * click on a photo to zoom to twice its size (pan by scrolling), Escape to close.
 *
 * Nothing sits on the photograph except controls that carry their own backdrop. The title stays
 * on the page surface below, as before. A photo that fails to load drops out of the set.
 */
/** The reader asked for less motion: a script's own smooth scroll has to ask, the stylesheet cannot reach it. */
const calm = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function VehicleGallery({
  vehicleName,
  shortName,
  heroImage,
  photos,
  make,
}: {
  vehicleName: string;
  shortName: string;
  heroImage: string;
  photos: string[];
  /** The car's make, for the two-tone title (see CarName). */
  make?: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const markFailed = (url: string) => setFailed((prev) => (prev.includes(url) ? prev : [...prev, url]));
  // The hero first, then the rest, each once.
  const all = [heroImage, ...photos].filter((photo, index, list) => photo && list.indexOf(photo) === index && !failed.includes(photo));
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const count = all.length;
  const current = Math.min(index, Math.max(0, count - 1));

  // Phone strip: follow the swipe to keep the counter honest.
  // Where an arrow, a thumbnail or a key is sending the strip. While it is on its way the scroll
  // position is somewhere in between, and reading the photo number back from it lost every quick
  // second press. Until the strip arrives (or nothing has moved it for a moment) the number is
  // the target's; after that a swipe sets it again.
  const heading = useRef<number | null>(null);
  const headingTimer = useRef<number | undefined>(undefined);
  const onStripScroll = () => {
    const el = strip.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (heading.current !== null) {
      window.clearTimeout(headingTimer.current);
      if (next === heading.current && Math.abs(el.scrollLeft - next * el.clientWidth) < 2) heading.current = null;
      else headingTimer.current = window.setTimeout(() => { heading.current = null; }, 250);
      return;
    }
    if (next !== current) setIndex(next);
  };
  useEffect(() => {
    const row = thumbs.current;
    const thumb = row?.children[current] as HTMLElement | undefined;
    if (!row || !thumb || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: thumb.offsetLeft - (row.clientWidth - thumb.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
  }, [current]);
  const goTo = (next: number) => {
    const wrapped = (next + count) % count;
    heading.current = wrapped;
    window.clearTimeout(headingTimer.current);
    headingTimer.current = window.setTimeout(() => { heading.current = null; }, 900);
    setIndex(wrapped);
    strip.current?.scrollTo({ left: wrapped * strip.current.clientWidth, behavior: calm() ? 'auto' : 'smooth' });
  };

  return (
    <>
      {/* In a short and narrow window (an upright phone with little height left) the photo is a fixed
          share of the height, not 3:2 of the width: the car's name fits between it and the pinned
          bar. A height, not a max-height: with a ratio set, a max-height would narrow the box
          instead. Held sideways (`sideways:`) the photo is the page's left column and stays put
          while the right column scrolls: see VehicleEntryPage. */}
      <div className="group/gallery relative -mx-4 mt-[-4px] aspect-[3/2] overflow-hidden bg-surface max-[567px]:[@media(max-height:31.25em)]:aspect-auto max-[567px]:[@media(max-height:31.25em)]:h-[42dvh] sideways:sticky sideways:top-2 sideways:col-start-1 sideways:row-start-2 sideways:row-end-[span_40] sideways:mx-0 sideways:mt-0 sideways:aspect-[16/10] sideways:rounded-2xl lg:mx-0 lg:mt-0 lg:aspect-[16/10] lg:rounded-3xl">
        {count === 0 ? (
          // The card's own "no photos" tile (ListingPhotoPlaceholder), so a car without a photo looks
          // the same on the list and on its page. Written out here: the card's module is server-only.
          <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-surface2 to-panel">
            <CarFront size={28} strokeWidth={1.5} className="text-line" aria-hidden />
            <span className="absolute bottom-3 text-body-sm text-faint">No photos yet</span>
          </div>
        ) : (
          <div
            ref={strip}
            onScroll={onStripScroll}
            onKeyDown={(e) => {
              if (count < 2 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
              e.preventDefault();
              const to = (current + (e.key === 'ArrowRight' ? 1 : -1) + count) % count;
              goTo(to);
              (e.currentTarget.children[to] as HTMLElement | undefined)?.focus({ preventScroll: true });
            }}
            className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] lg:overflow-hidden"
            aria-label={`${shortName} photos`}
            role="group"
          >
            {all.map((photo, i) => (
              <button
                key={photo}
                type="button"
                onClick={() => {
                  setIndex(i);
                  setViewerOpen(true);
                }}
                tabIndex={i === current ? 0 : -1}
                className="relative h-full w-full shrink-0 snap-center cursor-zoom-in"
                aria-label={count > 1 ? `Open ${shortName} photo ${i + 1} of ${count} full screen` : `Open ${shortName} photo full screen`}
              >
                <PhotoShimmer />
                {/* Only the photo on screen and its neighbours are fetched; the rest wait as the shimmer until a swipe or an arrow brings them near. */}
                {Math.abs(i - current) <= 1 && <FadeImage src={photo} alt={i === 0 ? vehicleName : `${shortName} photo ${i + 1}`} fill sizes="(min-width: 1024px) 800px, 100vw" priority={i === 0} className="object-cover object-[50%_52%]" onError={() => markFailed(photo)} />}
              </button>
            ))}
          </div>
        )}
        {count > 1 && (
          <>
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-body-sm tabular-nums text-ink backdrop-blur" aria-live="polite">
              {current + 1} / {count}
            </span>
            <button type="button" onClick={() => goTo(current - 1)} aria-label="Previous photo" className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/55 text-ink opacity-0 backdrop-blur transition group-hover/gallery:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 sm:[@media(pointer:fine)]:grid lg:grid">
              <ChevronLeft size={20} />
            </button>
            <button type="button" onClick={() => goTo(current + 1)} aria-label="Next photo" className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/55 text-ink opacity-0 backdrop-blur transition group-hover/gallery:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 sm:[@media(pointer:fine)]:grid lg:grid">
              <ChevronRight size={20} />
            </button>
          </>
        )}
        {count > 1 && (
          <span aria-hidden className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-body-sm text-ink backdrop-blur lg:flex">
            <Expand size={14} /> View photos
          </span>
        )}
      </div>

      {count > 1 && (
        <div
          ref={thumbs}
          // One row that scrolls sideways: wrapped onto two or three rows, a full gallery pushed the
          // car's name off a laptop's first screen.
          className="scroll-quiet mt-3 hidden gap-2 overflow-x-auto pb-1.5 lg:flex"
          role="group"
          aria-label="Choose a photo"
          onKeyDown={(e) => {
            const to = e.key === 'ArrowRight' ? (current + 1) % count : e.key === 'ArrowLeft' ? (current - 1 + count) % count : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : -1;
            if (to < 0) return;
            e.preventDefault();
            goTo(to);
            (e.currentTarget.children[to] as HTMLElement | undefined)?.focus({ preventScroll: true });
          }}
        >
          {all.map((photo, i) => (
            <button
              key={photo}
              type="button"
              onClick={() => goTo(i)}
              aria-pressed={i === current}
              tabIndex={i === current ? 0 : -1}
              aria-label={`Show ${shortName} photo ${i + 1}`}
              className={`relative h-20 w-32 shrink-0 overflow-hidden rounded-xl border transition ${i === current ? 'border-ink' : 'border-line opacity-70 hover:opacity-100'}`}
            >
              <PhotoShimmer />
              <Image src={photo} alt="" fill sizes="128px" className="object-cover" onError={() => markFailed(photo)} />
            </button>
          ))}
        </div>
      )}

      {viewerOpen && count > 0 && (
        <PhotoViewer
          photos={all}
          start={current}
          name={shortName}
          onClose={(at) => {
            // The page shows the photo the viewer was closed on, at once and without a slide, and
            // focus returns to that photo without the strip scrolling back to the one that opened it.
            setViewerOpen(false);
            setIndex(at);
            const el = strip.current;
            if (!el) return;
            el.scrollTo({ left: at * el.clientWidth, behavior: 'auto' });
            window.requestAnimationFrame(() => {
              el.scrollTo({ left: at * el.clientWidth, behavior: 'auto' });
              (el.children[at] as HTMLElement | undefined)?.focus({ preventScroll: true });
            });
          }}
        />
      )}

      {/* Title on the page surface, after the gallery. Same rule as the storefront
          card: gold and white type only ever sit on #0D0F14 or #161922, never on a
          photo, so contrast is a property of the design rather than a property of
          whichever image a tenant uploaded. */}
      <div className="mt-4 animate-rise-in [animation-delay:120ms] sideways:order-1 sideways:col-start-2 sideways:mt-0">
        {/* Owner decision 2026-12-02: the daily rate shows once per screen (the bar on a phone, the
            booking card on a laptop), so it is not above the title. The same day, look option B:
            the operator, the town and the year are in the sheet right under this title (see
            VehicleEntryPage), so the two lines that said them here are gone and each is said once. */}
        <HTitle className="max-lg:text-heading max-lg:leading-[1.12] lg:text-display lg:leading-[1.12]"><CarName name={vehicleName} make={make} /></HTitle>
      </div>
    </>
  );
}

/** The full-screen viewer: swipe or arrows between photos, tap to zoom, Escape to close.
 *  On a short, wide screen (`sideways:`) the photo has the whole screen and the controls sit over
 *  its corners, each on its own backdrop: with a row above and a row below, the photo there was
 *  barely larger than on the page it was opened from. */
function PhotoViewer({ photos, start, name, onClose }: { photos: string[]; start: number; name: string; onClose: (at: number) => void }) {
  const [at, setAt] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const count = photos.length;
  // The viewer covers the page, so Tab stays inside it.
  useFocusTrap(dialog, true);
  // Where the renter tapped, as a share of the photo's box: the zoom opens on that spot.
  const zoomAt = useRef({ x: 0.5, y: 0.5 });
  useEffect(() => {
    if (!zoomed) return;
    const slide = track.current?.children[at] as HTMLElement | undefined;
    if (!slide) return;
    slide.scrollLeft = zoomAt.current.x * slide.scrollWidth - slide.clientWidth / 2;
    slide.scrollTop = zoomAt.current.y * slide.scrollHeight - slide.clientHeight / 2;
  }, [zoomed, at]);

  // As on the page's strip: while a press is sending the track somewhere, the photo number is the
  // target's, not what the scroll position reads back half way.
  const heading = useRef<number | null>(null);
  const headingTimer = useRef<number | undefined>(undefined);
  const show = useCallback((next: number, smooth = true) => {
    const wrapped = (next + count) % count;
    heading.current = wrapped;
    window.clearTimeout(headingTimer.current);
    headingTimer.current = window.setTimeout(() => { heading.current = null; }, 900);
    setZoomed(false);
    setAt(wrapped);
    track.current?.scrollTo({ left: wrapped * (track.current?.clientWidth ?? 0), behavior: smooth && !calm() ? 'smooth' : 'auto' });
  }, [count]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    show(start, false);
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the viewer opens
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(at);
      else if (event.key === 'ArrowRight') show(at + 1);
      else if (event.key === 'ArrowLeft') show(at - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, onClose, show]);

  const onScroll = () => {
    const el = track.current;
    if (!el || zoomed || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (heading.current !== null) {
      window.clearTimeout(headingTimer.current);
      if (next === heading.current && Math.abs(el.scrollLeft - next * el.clientWidth) < 2) heading.current = null;
      else headingTimer.current = window.setTimeout(() => { heading.current = null; }, 250);
      return;
    }
    if (next !== at) setAt(next);
  };

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={`${name} photos`} className="fixed inset-0 z-[80] flex animate-[stepIn_240ms_ease-out] flex-col bg-black pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] motion-reduce:animate-none">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top)+12px)] sideways:pointer-events-none sideways:absolute sideways:inset-x-0 sideways:top-0 sideways:z-10 sideways:pl-[max(1rem,env(safe-area-inset-left))] sideways:pr-[max(1rem,env(safe-area-inset-right))] sideways:pt-2">
        <span className="text-body tabular-nums text-muted empty:hidden sideways:rounded-full sideways:border sideways:border-white/15 sideways:bg-black/60 sideways:px-3 sideways:py-1 sideways:text-body-sm sideways:text-ink" aria-live="polite">{count > 1 ? `${at + 1} / ${count}` : ''}</span>
        <button ref={closeButton} type="button" onClick={() => onClose(at)} aria-label="Close photos" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-ink transition hover:bg-white/10 sideways:pointer-events-auto sideways:ml-auto sideways:bg-black/60">
          <X size={20} />
        </button>
      </div>
      <div ref={track} onScroll={onScroll} className={`relative flex min-h-0 flex-1 [scrollbar-width:none] ${zoomed ? 'overflow-hidden' : 'snap-x snap-mandatory overflow-x-auto'}`}>
        {photos.map((photo, i) => (
          <div key={photo} className={`relative h-full w-full shrink-0 snap-center ${zoomed && i === at ? 'overflow-auto' : 'overflow-hidden'}`}>
            <button
              type="button"
              // Only the photo on screen is a Tab stop; the others wait off to the side.
              tabIndex={i === at ? 0 : -1}
              onClick={(event) => {
                if (i !== at) return;
                const box = event.currentTarget.getBoundingClientRect();
                // A keyboard press has no position: open on the middle.
                zoomAt.current = event.detail === 0 || box.width === 0 ? { x: 0.5, y: 0.5 } : { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
                setZoomed((value) => !value);
              }}
              aria-label={zoomed && i === at ? 'Zoom out' : count > 1 ? `Zoom in on photo ${i + 1} of ${count}` : 'Zoom in'}
              className={`relative block ${zoomed && i === at ? 'h-[200%] w-[200%] cursor-zoom-out' : 'h-full w-full cursor-zoom-in'}`}
            >
              {Math.abs(i - at) <= 1 && <Image src={photo} alt={`${name} photo ${i + 1}`} fill sizes={zoomed && i === at ? '200vw' : '100vw'} className="object-contain" />}
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3 sideways:pointer-events-none sideways:absolute sideways:inset-x-0 sideways:bottom-0 sideways:z-10 sideways:justify-between sideways:pb-[max(0.5rem,env(safe-area-inset-bottom))] sideways:pl-[max(1rem,env(safe-area-inset-left))] sideways:pr-[max(1rem,env(safe-area-inset-right))]">
        {count > 1 && (
          <button type="button" onClick={() => show(at - 1)} aria-label="Previous photo" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-ink transition hover:bg-white/10 sideways:pointer-events-auto sideways:bg-black/60">
            <ChevronLeft size={20} />
          </button>
        )}
        <span className="text-body-sm text-faint sideways:rounded-full sideways:bg-black/60 sideways:px-3 sideways:py-1 sideways:text-muted" aria-live="polite">{zoomed ? 'Select the photo to zoom out' : 'Select the photo to zoom'}</span>
        {count > 1 && (
          <button type="button" onClick={() => show(at + 1)} aria-label="Next photo" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-ink transition hover:bg-white/10 sideways:pointer-events-auto sideways:bg-black/60">
            <ChevronRight size={20} />
          </button>
        )}
      </div>
    </div>
  );
}
