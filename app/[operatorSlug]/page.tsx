import { TrackView } from '@/components/analytics/TrackView';
import { CookieControls } from '@/components/analytics/CookieControls';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarX2, CarFront, FileCheck2, Fuel, Gauge, Truck, type LucideIcon } from 'lucide-react';
import { driveFontClassName } from '@/components/drive-exotiq/fonts';
import { HTitle, PhoneViewport } from '@/components/drive-exotiq/BookingChrome';
import { FilterBar } from '@/components/browse/FilterBar';
import { EmptyState } from '@/components/browse/EmptyState';
import { ListingGrid } from '@/components/browse/ListingGrid';
import { storefrontSidewaysFrameClassName } from '@/components/browse/storefrontFrame';
import { serifStyle } from '@/components/browse/tokens';
import { browseEnabled, getSiteMode } from '@/domain/booking/config';
import { formatRangeLabel, formatShortDate } from '@/domain/booking/dates';
import { applyMarketplaceQuery, computeFacets, excludeBusy, filterListings } from '@/domain/booking/marketplaceCore';
import { parseMarketplaceQuery, toMarketplaceSearchParams, type SearchParamsLike } from '@/domain/booking/marketplaceQuery';
import { getFleetBusy, getPublicTeamStorefront } from '@/domain/booking/service';
import { storefrontOpenGraph } from '@/domain/booking/seo';
import type { MarketplaceListing, PublicTeamStorefront } from '@/domain/booking/publicContracts';
import { SiteFooter } from '@/components/browse/SiteFooter';

type Props = { params: { operatorSlug: string }; searchParams?: SearchParamsLike };
type Team = PublicTeamStorefront['team'];
type PolicyRow = { icon: LucideIcon; label: string; value: string };

export async function generateMetadata({ params, searchParams }: Props) {
  // Marketplace-mode deploys (exotiq.rent) do not route the booking flow.
  if (getSiteMode() === 'marketplace') notFound();
  const teamSlug = params.operatorSlug;
  const storefront = await getPublicTeamStorefront(teamSlug);
  // notFound() here (before streaming starts) keeps the HTTP status 404;
  // thrown only from the page body it would stream a 200 shell first.
  if (!storefront) notFound();
  // Filtered views (MP-8) are permutations of one page: canonical to the bare
  // storefront and out of the index, follow on, so facets cannot multiply it.
  const filtered = toMarketplaceSearchParams(parseMarketplaceQuery(searchParams ?? {})).toString() !== '';
  return {
    title: `${storefront.team.name} | Drive Exotiq`,
    description: `Book exotic rentals from ${storefront.team.name} in ${storefront.team.city}, ${storefront.team.state}.`,
    alternates: { canonical: `/${storefront.team.slug}` },
    // A texted storefront link unfurls as this operator with the first car the page shows, never
    // the root layout's title (a page-level openGraph replaces the root block: MP-18).
    openGraph: storefrontOpenGraph(storefront.team, storefront.vehicles[0]?.heroImage),
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

/** The operator's rental rules, after the cars (the Terms promise renters can read the cancellation
 * schedule on the storefront). One column on a phone, a row of tiles on wide screens. */
function PolicySection({ rows }: { rows: PolicyRow[] }) {
  return (
    <section id="rental-policies" aria-labelledby="rental-policies-heading" className="mt-10 scroll-mt-24 border-t border-line pt-6">
      <h2 id="rental-policies-heading" className="text-title-sm text-ink" style={serifStyle}>Rental policies</h2>
      <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start gap-3">
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted"><row.icon size={18} strokeWidth={1.7} /></span>
            <div className="min-w-0">
              <div className="text-body-sm text-faint">{row.label}</div>
              <div className="mt-0.5 text-body leading-6 text-ink">{row.value}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function TeamStorefrontRoute({ params, searchParams }: Props) {
  const teamSlug = params.operatorSlug;
  const storefront = await getPublicTeamStorefront(teamSlug);
  if (!storefront) notFound();
  const { team, vehicles } = storefront;
  // The operator's phone is not shown on public pages: contact details are shared once a
  // booking is paid (owner decision, 2026-12-01), so renters book through the site rather
  // than around it. The number still reaches the renter on the paid booking page. With no
  // Call bar pinned on phones, the cookie row sits at the end of the content.
  // Desktop site bar: the only cross-tenant link, and only where /browse exists.
  const desktopNav = browseEnabled() ? <Link href="/browse" className="transition hover:text-ink">Browse the fleet</Link> : undefined;

  if (vehicles.length === 0) {
    return (
      <div className={driveFontClassName}>
        <TrackView event="storefront_view" properties={{ team: team.slug }} />
        <PhoneViewport className="font-[family-name:var(--font-drive-inter),system-ui,-apple-system,sans-serif]" closeHref={`/${team.slug}`} layout="page" desktopNav={desktopNav}>
          <section className="flex flex-1 flex-col items-center justify-center px-6 text-center lg:py-32">
            <div className="grid h-14 w-14 place-items-center rounded-full border border-line bg-surface text-muted"><CarFront size={24} /></div>
            <HTitle className="mt-5 text-title">{team.name}</HTitle>
            <p className="mt-3 text-body leading-6 text-muted">No vehicles are listed right now. The fleet is being refreshed — check back soon.</p>
          </section>
        </PhoneViewport>
      </div>
    );
  }

  // Storefront filters (MP-8): the same query language and core as /browse,
  // over this tenant's fleet only. Facets come from the whole fleet so a chip
  // always names something that exists here; paging is off — a storefront
  // shows every matching car. City is a cross-tenant facet, meaningless on
  // one storefront, so it is ignored rather than allowed to empty the grid.
  // 'featured' keeps the fleet RPC's own order (price desc, its tie order):
  // the default view must look exactly as it did before filters existed.
  // photoCount lights up on a live storefront once the team-fleet RPC carries
  // photo_count (Lovable handoff 2026-09-05); until then it is the hero alone.
  const listings: MarketplaceListing[] = vehicles.map((vehicle) => ({ team, vehicle, photoCount: Math.max(1, vehicle.photoCount ?? vehicle.photos.length) }));
  const query = { ...parseMarketplaceQuery(searchParams ?? {}), city: undefined, state: undefined };
  const facets = computeFacets(listings);
  // What each chip would give with the other groups as they are: makes counted under the chosen
  // type and rate, rates under the chosen makes and type, and so on. The chips and their order
  // still come from the whole fleet (`facets`).
  const tally = (rows: { value: string; count: number }[]) => Object.fromEntries(rows.map((row) => [row.value.toLowerCase(), row.count]));
  const live = {
    makes: tally(computeFacets(filterListings(listings, { ...query, makes: [] })).makes),
    types: tally(computeFacets(filterListings(listings, { ...query, types: [] })).types),
    bands: tally(computeFacets(filterListings(listings, { ...query, minDailyRateCents: undefined, maxDailyRateCents: undefined })).priceBands),
  };
  // Availability (MP-10): one uncached busy read for this storefront; on
  // failure show every car and say so rather than pretend they are all free.
  const dateWindow = query.start && query.end ? { start: query.start, end: query.end } : undefined;
  const availability = dateWindow ? { ...dateWindow, ...(await getFleetBusy(dateWindow, team.slug)) } : undefined;
  const matched =
    query.sort === 'featured'
      ? filterListings(listings, query)
      : applyMarketplaceQuery(listings, { ...query, limit: Number.MAX_SAFE_INTEGER, offset: 0 }).listings;
  const shown = availability ? excludeBusy(matched, availability.busy) : matched;
  // The dates-aware zero state only when the dates are the reason — with a
  // make or price chip set too, the plain "loosen a filter" copy is truer.
  const emptyByDates = Boolean(availability?.checked) && query.makes.length === 0 && query.types.length === 0 && query.minDailyRateCents === undefined && query.maxDailyRateCents === undefined;
  const filterKey = toMarketplaceSearchParams(query).toString();
  const policies = team.policies;
  const policyRows: PolicyRow[] = policies
    ? [
        { icon: FileCheck2, label: 'Minimum driver age', value: `${policies.minimumDriverAge}+ with valid license & insurance` },
        { icon: CalendarX2, label: 'Cancellation', value: `Free up to ${policies.freeCancellationHours}h before pickup` },
        { icon: Gauge, label: 'Mileage', value: policies.milesIncludedPerDay === 'unlimited' ? 'Unlimited miles included' : `${policies.milesIncludedPerDay} miles/day included` },
        { icon: Fuel, label: 'Fuel', value: policies.fuelPolicy },
        ...(policies.deliveryAvailable ? [{ icon: Truck, label: 'Delivery', value: policies.deliveryNote ?? 'Delivery available on request' }] : []),
      ]
    : [];

  // How many cars the row above the grid reports, and what for.
  const countLabel = shown.length === vehicles.length ? `${vehicles.length} cars` : `${shown.length} of ${vehicles.length} cars`;

  return (
    <div className={driveFontClassName}>
      <TrackView event="storefront_view" properties={{ team: team.slug }} />
      <PhoneViewport className="font-[family-name:var(--font-drive-inter),system-ui,-apple-system,sans-serif]" closeHref={`/${team.slug}`} layout="page" desktopNav={desktopNav} roomy frameClassName={storefrontSidewaysFrameClassName}>
        {/* Demo 2026-12-02 (cars first, the marketplace layout): no hero photo, operator story or
            fleet figures above the cars. The operator is one quiet line; at marketplace launch that
            line becomes the city. The cars follow the dates and filters row immediately, one per
            row on a phone and a two- or three-column grid on wide screens. */}
        <section data-scroll-root className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-3 [scrollbar-width:none] overscroll-y-contain lg:overflow-visible lg:px-8 lg:pb-20 lg:pt-8">
          {/* Held sideways the screen is short and wide: the lockup, the operator's name, the car count
              and the two pills share one row (the pills take a row of their own again while the
              filter panel is open), so the cars start right under it. Every other block keeps a
              full row. In the row's order the count comes before the pills; in the markup it stays
              after them. The jump link to the rental policies is not drawn in that row (the
              policies themselves are where they always are, after the cars). The pills keep their own width (`basis-auto`): where the row is too short
              they move to the next row together instead of stacking beside the name. The row does
              not stay at the top while the page scrolls (there the screen cannot spare it): it is
              `relative`, not sticky, and keeps its layer (20), so the date picker it opens is drawn
              over the lockup (layer 10, see storefrontFrame.ts). The operator's line is as tall as
              the lockup's bar, so when the pills do take a row of their own (a narrow phone, dates
              chosen, or the filter panel open) that row starts below the lockup instead of under
              it. Each block is placed from the top of the row so that its middle is the lockup's
              (30px down): the line by its padding, the count by its padding, and the pills by a
              2px lift, because the form they sit in already starts them 10px down. The operator's line asks for
              22rem and takes what the row has left, up to its own width: on a small phone the
              city goes under the name and the pills stay in the row, where a line that insisted
              on its full width sent the pills to a second row and the cars' names off the first
              screen (Safari, iPhone 16e, 2026-12-03). */}
          <div className="mx-auto w-full max-w-[1136px] sideways:flex sideways:flex-wrap sideways:items-start sideways:gap-x-4 sideways:[&>*]:order-2 sideways:[&>*]:basis-full sideways:[&>h1]:order-none sideways:[&>h1]:max-w-max sideways:[&>h1]:grow-[999] sideways:[&>h1]:basis-[22rem] sideways:[&>h1]:pl-[8.5rem] sideways:[&>h1]:min-h-[3.25rem] sideways:[&>h1]:content-center sideways:[&>h1]:pt-2 sideways:[&>[data-count-row]]:order-none sideways:[&>[data-count-row]]:mt-0 sideways:[&>[data-count-row]]:pt-[1.125rem] sideways:[&>[data-count-row]]:basis-auto sideways:[&>[data-count-row]>a]:hidden sideways:[&>div:nth-child(2)]:relative sideways:[&>div:nth-child(2)]:order-1 sideways:[&>div:nth-child(2)]:mx-0 sideways:[&>div:nth-child(2)]:-mt-0.5 sideways:[&>div:nth-child(2)]:min-w-0 sideways:[&>div:nth-child(2)]:flex-1 sideways:[&>div:nth-child(2)]:basis-auto sideways:[&>div:nth-child(2)]:px-0 sideways:[&>div:nth-child(2)]:pb-0 sideways:[&>div:nth-child(2)]:pt-0 sideways:[&>div:nth-child(2)]:after:hidden sideways:[&>div:nth-child(2):has([data-filters-open])]:basis-full">
            <h1 className="flex animate-rise-in flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-6">
              <span className="text-body-lg text-ink lg:text-title-sm" style={serifStyle}>{team.name}</span>
              <span className="text-body text-muted">{team.city}, {team.state}</span>
            </h1>

            {/* On a phone the list is some twenty screens long, so the dates and filters stay at the
                top of it as the renter scrolls (not in a window too short to spare the row). It rests
                against the bar: the negative offset takes up the scroller's own top padding. While
                the filter panel is open the row is back in the page, at the top of the list, so the
                panel is never a box scrolling inside the scroll. From 1024px the page scrolls under
                the site bar and the row stays where it is. */}
            <div className="relative z-20 mt-3 animate-rise-in [animation-delay:60ms] lg:mt-4 max-lg:-mx-4 max-lg:mt-1 max-lg:bg-panel max-lg:px-4 max-lg:py-2 max-lg:after:pointer-events-none max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:top-full max-lg:after:h-3 max-lg:after:bg-gradient-to-b max-lg:after:from-panel max-lg:after:to-transparent max-lg:[@media(min-height:31.3em)]:sticky max-lg:[@media(min-height:31.3em)]:-top-3 max-lg:[@media(min-height:31.3em)]:has-[[data-filters-open]]:static">
              <FilterBar key={filterKey} facets={facets} live={live} query={query} action={`/${team.slug}`} resultCount={shown.length} />
            </div>

            {availability && !availability.checked && (
              <p className="mt-3 rounded-xl border border-warn/45 bg-warn/10 px-3.5 py-2.5 text-body text-ink">
                We couldn&apos;t check availability for {formatRangeLabel(availability.start, availability.end)} just now, so every car is shown. We&apos;ll confirm your exact dates when you book.
              </p>
            )}
            <div data-count-row className="mt-3 flex items-baseline justify-between gap-3 px-0.5 max-lg:mt-1">
              <h2 className="text-body text-muted" aria-live="polite">
                {availability?.checked ? (
                  <>
                    {countLabel} free <span className="text-ink"><span aria-hidden>{formatRangeLabel(availability.start, availability.end)}</span><span className="sr-only">{`${formatShortDate(availability.start)} to ${formatShortDate(availability.end)}`}</span></span>
                  </>
                ) : (
                  countLabel
                )}
              </h2>
              {policyRows.length > 0 && (
                <a href="#rental-policies" className="shrink-0 text-body-sm text-faint underline decoration-line underline-offset-4 transition hover:text-ink [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center">Rental policies</a>
              )}
            </div>

            {shown.length === 0 ? (
              <div className="mt-3">
                <EmptyState totalInCatalog={vehicles.length} clearHref={`/${team.slug}`} ownerName={team.name} alertTeamSlug={team.slug} headingLevel="h3" dates={emptyByDates && availability ? { start: availability.start, end: availability.end } : undefined} />
              </div>
            ) : (
              <div className="mt-3">
                <ListingGrid variant="storefront" listings={shown} dates={dateWindow} wide={vehicles.length >= 6} />
              </div>
            )}
            {availability?.checked && shown.length > 0 && (
              <p className="mt-3 px-0.5 text-body-sm text-faint">Free on these dates now. Your dates are confirmed when the rental company approves your request.</p>
            )}

            {policyRows.length > 0 && <PolicySection rows={policyRows} />}
            <CookieControls viewport="all" className="mt-8 max-w-sm border-t border-line" />
            <SiteFooter className="mt-8" />
          </div>
        </section>
      </PhoneViewport>
    </div>
  );
}
