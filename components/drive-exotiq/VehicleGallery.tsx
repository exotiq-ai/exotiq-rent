'use client';

import { useState } from 'react';
import Image from 'next/image';
import { MapPin } from 'lucide-react';
import { HTitle, Money } from './BookingChrome';
import { eyebrowClassName, tone } from '@/components/browse/tokens';
import { PhotoShimmer } from '@/components/browse/photoPlaceholder';
import { FadeImage } from '@/components/browse/FadeImage';

/**
 * Vehicle hero + tappable gallery. Tapping a thumbnail promotes it into the
 * hero slot; the active thumbnail is ringed in ink (gold is kept for price).
 *
 * Auction-catalogue order: image → thumbnails → title block. Nothing sits on the
 * photo.
 *
 * The title used to be overlaid on the hero, which forced a trade this page
 * cannot afford: the scrim needed to make gold and white type legible also
 * darkened the bottom of the car, and on a black vehicle the wheels and lower
 * body disappeared into it. Legible text or a visible car, not both. Moving the
 * type onto the page surface removes the trade — and matches the storefront
 * card, the confirmation screen and the share card, all of which keep text off
 * tenant photos. Text never touches a photo we did not art-direct.
 *
 * The title sits BELOW the thumbnails, not between them and the hero: the strip
 * has to stay adjacent to the image it controls or it stops reading as that
 * image's gallery.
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
  const [activePhoto, setActivePhoto] = useState(heroImage);
  // Photo URLs come from tenant data and can die under us (expired signed
  // tokens, deleted storage objects). A broken frame is worse than no photo:
  // drop failed URLs and degrade to the same dark-surface placeholder the
  // confirmation screen uses.
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const markFailed = (url: string) => setFailedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]));
  const gallery = photos.filter((photo) => photo && !failedPhotos.includes(photo));
  const hero = activePhoto && !failedPhotos.includes(activePhoto) ? activePhoto : gallery[0];

  return (
    <>
      {/* No scrim. Nothing sits over the photo any more, so the car keeps its full
          frame — including the lower body and wheels the old gradient ate. */}
      <div className="relative -mx-4 mt-[-4px] aspect-[3/2] overflow-hidden bg-surface lg:mx-0 lg:mt-0 lg:aspect-[16/10] lg:rounded-2xl">
        {hero
          ? <><PhotoShimmer /><FadeImage key={hero} src={hero} alt={vehicleName} fill sizes="(min-width: 1024px) 800px, 480px" priority className="object-cover object-[50%_52%]" onError={() => markFailed(hero)} /></>
          : <div className="absolute inset-0 bg-gradient-to-br from-surface2 to-panel" />}
      </div>

      {gallery.length > 1 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0" aria-label="Vehicle gallery">
          {gallery.map((photo, index) => {
            const active = photo === hero;
            return (
              <button
                key={photo}
                type="button"
                onClick={() => setActivePhoto(photo)}
                aria-pressed={active}
                aria-label={`Show ${shortName} photo ${index + 1}`}
                className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg transition lg:h-24 lg:w-40"
                style={{
                  border: active ? `1.5px solid ${tone.ink}` : `1px solid ${tone.line}`,
                }}
              >
                <PhotoShimmer />
                <Image src={photo} alt={`${shortName} photo ${index + 1}`} fill sizes="(min-width: 1024px) 160px, 128px" className="object-cover" onError={() => markFailed(photo)} />
              </button>
            );
          })}
        </div>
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
