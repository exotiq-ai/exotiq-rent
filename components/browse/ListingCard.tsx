import Image from 'next/image';
import { BadgeCheck, CarFront, Images } from 'lucide-react';
import { Money } from '@/components/drive-exotiq/BookingChrome';
import type { MarketplaceListing } from '@/domain/booking/publicContracts';
import { storefrontProvenance } from '@/domain/booking/provenance';
import { displayDailyRateCents, feesIncludedInDailyRate } from '@/domain/booking/displayPrice';
import { SaveButton } from '@/components/renters/SaveButton';
import { PhotoShimmer } from './photoPlaceholder';
import { FadeImage } from './FadeImage';
import { CardLink } from './CardLink';
import { CarName } from './CarName';
import { cardShellClassName, microLabelClassName, photoClassName, photoFrameClassName, priceClassName, priceUnitClassName, serifStyle } from './tokens';

export type ListingCardContext = 'marketplace' | 'storefront';

/**
 * One listing = one car from one operator (MP-3). The ONLY vehicle card
 * (MP-12): the storefront used to carry a hand-rolled copy that drifted.
 *
 * Same rule everywhere: nothing sits on the photograph except pills that
 * carry their own backdrop. A multi-tenant grid is designed for the worst
 * photo we'll ever be sent, so the name, price and operator live on the
 * solid band where contrast is guaranteed (~7:1) on every image.
 * MP-11: the card lifts on hover, the price carries weight, and a flex
 * column pins the price row to the bottom so a row mixing one- and two-line
 * names keeps one baseline. MP-14: the heart is a sibling of the link.
 *
 * `context` decides the meta row: the marketplace names the operator and
 * city (the car's provenance across tenants); a storefront already IS the
 * operator, so it shows year and make. Both add the photo count when there
 * is more than one — a real, live fact, unlike the mockup's fake ratings.
 */
export function ListingCard({
  listing,
  priority = false,
  dates,
  context = 'marketplace',
  sizes = '(min-width: 1280px) 400px, (min-width: 640px) 50vw, 100vw',
  index,
}: {
  listing: MarketplaceListing;
  priority?: boolean;
  dates?: { start: string; end: string };
  context?: ListingCardContext;
  /** next/image sizes for the grid this card sits in. */
  sizes?: string;
  /** Demo 2026-12-02: the card's place in its grid; the first eight rise in one after another. */
  index?: number;
}) {
  const { team, vehicle, verified, photoCount } = listing;
  // A renter who filtered by dates carries them to the car and into booking.
  const href = dates ? `/${team.slug}/${vehicle.slug}?start=${dates.start}&end=${dates.end}` : `/${team.slug}/${vehicle.slug}`;
  // Storefront: only what the headline does not already say (see storefrontProvenance).
  const provenance = context === 'storefront' ? storefrontProvenance(vehicle.name, vehicle.year, vehicle.make) : null;
  // Demo 2026-12-02: wider photos on a storefront from 640px, so two rows of cars fit a laptop screen.
  // Owner decision later the same day (design review): the same 16:10 on phones, one shape at every
  // size and a shorter list. Written as two variants, not as a plain class: a plain `aspect-[16/10]`
  // is emitted before the frame's own `aspect-[4/3]` in the stylesheet and would lose to it.
  // Sideways (`sideways:`) the photo is 16:9, a tenth lower, so the name and the price under it are
  // on the first screen of a phone whose browser bar is showing. Stacked on the width variants for
  // the same reason as above: on its own it would lose to them.
  const aspect = context === 'storefront' ? ' max-sm:aspect-[16/10] sm:aspect-[16/10] max-sm:sideways:aspect-[16/9] sm:sideways:aspect-[16/9]' : '';
  const facts = [vehicle.specs?.power, vehicle.specs?.zeroToSixty ? `0–60 in ${vehicle.specs.zeroToSixty}` : null].filter(Boolean).join(' · ');
  return (
    <div
      className={`group h-full ${cardShellClassName}${index !== undefined ? ' animate-rise-in' : ''}`}
      style={index !== undefined ? { animationDelay: `${Math.min(index, 7) * 70}ms` } : undefined}
    >
      <CardLink href={href} className="flex h-full flex-col focus-visible:outline-none data-[pending]:opacity-80">
        <div className={`${photoFrameClassName}${aspect}`}>
          {vehicle.heroImage ? (
            <>
              <PhotoShimmer />
              <FadeImage src={vehicle.heroImage} alt={vehicle.name} fill priority={priority} sizes={sizes} className={photoClassName} />
            </>
          ) : (
            <ListingPhotoPlaceholder />
          )}
          {/* Demo 2026-12-02: no minimum-days tag on the photo (owner: most operators do not set one).
              A minimum that exists is stated on the car page and enforced at the dates step. */}
          {verified && (
            <div className={`absolute right-3 top-3 flex items-center gap-1.5 rounded-full border border-verified/35 bg-panel/70 px-2.5 py-1 ${microLabelClassName} text-verified backdrop-blur`}>
              <BadgeCheck size={11} strokeWidth={2.25} aria-hidden /> Verified
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col border-t border-line px-4 pb-4 pt-3.5">
          {/* Name gets the full width and up to two lines — at three columns a
              price beside it truncated "2024 McLaren 750S Spider" to "750…". */}
          <h3 className="line-clamp-2 text-title-sm leading-[1.25] text-ink" style={serifStyle}>
            <CarName name={vehicle.name} make={vehicle.make} />
          </h3>
          {/* One line of the car's own facts, when it has any (owner decision 2026-12-02, look option
              A). The public reads carry none yet, so on a live storefront this line is absent and the
              row below still gives the year. */}
          {facts && <p className="mt-1 truncate text-body-sm tabular-nums text-muted">{facts}</p>}
          <div className="mt-auto flex items-baseline justify-between gap-4 pt-2">
            <div className="flex min-w-0 items-center gap-1.5 truncate text-body-sm text-muted">
              {provenance !== null ? (
                provenance !== '' ? <span className="truncate">{provenance}</span> : feesIncludedInDailyRate() && <span className="truncate text-faint">Fees included</span>
              ) : (
                <span className="truncate">{team.name} <span className="text-faint">· {team.city}, {team.state}</span></span>
              )}
              {/* Three across on a sideways screen the card is about 250px: the count gives way so the words before it are not cut. */}
              {photoCount > 1 && (
                <span className="flex shrink-0 items-center gap-1 text-faint md:sideways:hidden">
                  <Images size={14} strokeWidth={1.75} aria-hidden />
                  <span className="tabular-nums">{photoCount}</span>
                  <span className="sr-only">photos</span>
                </span>
              )}
            </div>
            <div className={priceClassName}>
              <Money cents={displayDailyRateCents(vehicle.dailyRateCents, team)} />
              <span className={priceUnitClassName}>/day</span>
            </div>
          </div>
        </div>
      </CardLink>
      {/* The heart sits over the photo's corner but outside the link: an
          overlay the exact height of the 4:3 frame, clicks pass through
          everywhere except the button (MP-14). Hidden when capture is off. */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 aspect-[4/3]${aspect}`}>
        <SaveButton car={{ team_slug: team.slug, vehicle_slug: vehicle.slug, name: vehicle.name, href: `/${team.slug}/${vehicle.slug}`, priceCents: vehicle.dailyRateCents, team_name: team.name }} className="pointer-events-auto absolute bottom-3 right-3" />
      </div>
    </div>
  );
}

/** A tenant with no public hero: says so, quietly, instead of an empty gradient (MP-12). */
export function ListingPhotoPlaceholder() {
  return (
    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-surface2 to-panel">
      <CarFront size={28} strokeWidth={1.5} className="text-line" aria-hidden />
      <span className={`absolute bottom-3 ${microLabelClassName} text-faint`}>No photos yet</span>
    </div>
  );
}

/** The same shell while a grid streams in — for any future loading state (MP-12). */
export function ListingCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface" aria-hidden>
      <div className="aspect-[4/3] animate-pulse bg-surface2 motion-reduce:animate-none" />
      <div className="space-y-3 border-t border-line px-4 pb-4 pt-3.5">
        <div className="h-4 w-3/4 animate-pulse rounded bg-surface2 motion-reduce:animate-none" />
        <div className="flex justify-between">
          <div className="h-3 w-1/2 animate-pulse rounded bg-surface2 motion-reduce:animate-none" />
          <div className="h-4 w-16 animate-pulse rounded bg-surface2 motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}
