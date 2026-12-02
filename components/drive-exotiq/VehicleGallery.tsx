'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Expand, MapPin, X } from 'lucide-react';
import { HTitle, Money } from './BookingChrome';
import { eyebrowClassName } from '@/components/browse/tokens';
import { PhotoShimmer } from '@/components/browse/photoPlaceholder';
import { FadeImage } from '@/components/browse/FadeImage';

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
export function VehicleGallery({
  vehicleName,
  shortName,
  heroImage,
  photos,
  operatorName,
  dailyRateCents,
  feesIncluded = false,
  city,
  state,
}: {
  vehicleName: string;
  shortName: string;
  heroImage: string;
  photos: string[];
  operatorName: string;
  dailyRateCents: number;
  /** Demo 2026-12-02: the rate shown includes the service fee. */
  feesIncluded?: boolean;
  city: string;
  state: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const markFailed = (url: string) => setFailed((prev) => (prev.includes(url) ? prev : [...prev, url]));
  // The hero first, then the rest, each once.
  const all = [heroImage, ...photos].filter((photo, index, list) => photo && list.indexOf(photo) === index && !failed.includes(photo));
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const count = all.length;
  const current = Math.min(index, Math.max(0, count - 1));

  // Phone strip: follow the swipe to keep the counter honest.
  const onStripScroll = () => {
    const el = strip.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (next !== current) setIndex(next);
  };
  const goTo = (next: number) => {
    const wrapped = (next + count) % count;
    setIndex(wrapped);
    strip.current?.scrollTo({ left: wrapped * strip.current.clientWidth, behavior: 'smooth' });
  };

  return (
    <>
      <div className="group/gallery relative -mx-4 mt-[-4px] aspect-[3/2] overflow-hidden bg-surface lg:mx-0 lg:mt-0 lg:aspect-[16/10] lg:rounded-3xl">
        {count === 0 ? (
          <div className="absolute inset-0 bg-gradient-to-br from-surface2 to-panel" />
        ) : (
          <div
            ref={strip}
            onScroll={onStripScroll}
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
                className="relative h-full w-full shrink-0 snap-center cursor-zoom-in"
                aria-label={`Open ${shortName} photo ${i + 1} of ${count} full screen`}
              >
                <PhotoShimmer />
                <FadeImage src={photo} alt={i === 0 ? vehicleName : `${shortName} photo ${i + 1}`} fill sizes="(min-width: 1024px) 800px, 100vw" priority={i === 0} className="object-cover object-[50%_52%]" onError={() => markFailed(photo)} />
              </button>
            ))}
          </div>
        )}
        {count > 1 && (
          <>
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-body-sm tabular-nums text-ink backdrop-blur" aria-live="polite">
              {current + 1} / {count}
            </span>
            <button type="button" onClick={() => goTo(current - 1)} aria-label="Previous photo" className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/55 text-ink opacity-0 backdrop-blur transition group-hover/gallery:opacity-100 focus-visible:opacity-100 lg:grid">
              <ChevronLeft size={20} />
            </button>
            <button type="button" onClick={() => goTo(current + 1)} aria-label="Next photo" className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/55 text-ink opacity-0 backdrop-blur transition group-hover/gallery:opacity-100 focus-visible:opacity-100 lg:grid">
              <ChevronRight size={20} />
            </button>
          </>
        )}
        {count > 0 && (
          <span aria-hidden className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-body-sm text-ink backdrop-blur lg:flex">
            <Expand size={14} /> View photos
          </span>
        )}
      </div>

      {count > 1 && (
        <div className="mt-3 hidden gap-2 overflow-x-auto [scrollbar-width:none] lg:flex" aria-label="Choose a photo">
          {all.map((photo, i) => (
            <button
              key={photo}
              type="button"
              onClick={() => goTo(i)}
              aria-pressed={i === current}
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
        <PhotoViewer photos={all} start={current} name={shortName} onClose={(at) => { setViewerOpen(false); goTo(at); }} />
      )}

      {/* Title on the page surface, after the gallery. Same rule as the storefront
          card: gold and white type only ever sit on #0D0F14 or #161922, never on a
          photo, so contrast is a property of the design rather than a property of
          whichever image a tenant uploaded. */}
      <div className="mt-4 animate-rise-in [animation-delay:120ms]">
        <div className={`${eyebrowClassName} text-faint`}>{operatorName} · <span className="text-gold">from <Money cents={dailyRateCents} />/day</span>{feesIncluded && ', fees included'}</div>
        <HTitle className="mt-2 max-lg:text-heading max-lg:leading-[1.12] lg:text-display lg:leading-[1.12]">{vehicleName}</HTitle>
        <p className="mt-2 flex items-center gap-2 text-body text-muted"><MapPin size={16} className="text-muted" />Pickup in {city}, {state}</p>
      </div>
    </>
  );
}

/** The full-screen viewer: swipe or arrows between photos, tap to zoom, Escape to close. */
function PhotoViewer({ photos, start, name, onClose }: { photos: string[]; start: number; name: string; onClose: (at: number) => void }) {
  const [at, setAt] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const count = photos.length;

  const show = useCallback((next: number, smooth = true) => {
    const wrapped = (next + count) % count;
    setZoomed(false);
    setAt(wrapped);
    track.current?.scrollTo({ left: wrapped * (track.current?.clientWidth ?? 0), behavior: smooth ? 'smooth' : 'auto' });
  }, [count]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    show(start, false);
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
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
    if (next !== at) setAt(next);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`${name} photos`} className="fixed inset-0 z-[80] flex animate-[stepIn_240ms_ease-out] flex-col bg-black motion-reduce:animate-none">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top)+12px)]">
        <span className="text-body tabular-nums text-muted" aria-live="polite">{at + 1} / {count}</span>
        <button ref={closeButton} type="button" onClick={() => onClose(at)} aria-label="Close photos" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-ink transition hover:bg-white/10">
          <X size={20} />
        </button>
      </div>
      <div ref={track} onScroll={onScroll} className={`relative flex min-h-0 flex-1 [scrollbar-width:none] ${zoomed ? 'overflow-hidden' : 'snap-x snap-mandatory overflow-x-auto'}`}>
        {photos.map((photo, i) => (
          <div key={photo} className={`relative h-full w-full shrink-0 snap-center ${zoomed && i === at ? 'overflow-auto' : 'overflow-hidden'}`}>
            <button
              type="button"
              onClick={() => i === at && setZoomed((value) => !value)}
              aria-label={zoomed && i === at ? 'Zoom out' : 'Zoom in'}
              className={`relative block ${zoomed && i === at ? 'h-[200%] w-[200%] cursor-zoom-out' : 'h-full w-full cursor-zoom-in'}`}
            >
              <Image src={photo} alt={`${name} photo ${i + 1}`} fill sizes={zoomed && i === at ? '200vw' : '100vw'} className="object-contain" />
            </button>
          </div>
        ))}
      </div>
      {count > 1 && (
        <div className="flex items-center justify-center gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
          <button type="button" onClick={() => show(at - 1)} aria-label="Previous photo" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-ink transition hover:bg-white/10">
            <ChevronLeft size={20} />
          </button>
          <span className="text-body-sm text-faint">Tap a photo to zoom</span>
          <button type="button" onClick={() => show(at + 1)} aria-label="Next photo" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-ink transition hover:bg-white/10">
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
