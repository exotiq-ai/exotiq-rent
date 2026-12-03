import type { MarketplaceListing } from '@/domain/booking/publicContracts';
import { ListingCard, type ListingCardContext } from './ListingCard';

/**
 * The grid spine from the mockup (MP-12). Marketplace: 1 → 2 → 3 columns at
 * a 24px gutter. Storefront: the phone frame's 16px rhythm and single column
 * below lg (unchanged from before), two columns at 24px from lg.
 */
export function ListingGrid({ listings, dates, variant = 'marketplace', wide = false }: { listings: MarketplaceListing[]; dates?: { start: string; end: string }; variant?: ListingCardContext; wide?: boolean }) {
  const storefront = variant === 'storefront';
  // Demo 2026-12-02 (cars first): the storefront grid uses the full page width now the side column
  // is gone. One car per row on a phone, two from 640px, three on wide screens once the fleet has
  // six or more cars (four cars in three columns would leave one alone on its row). A phone held
  // sideways has the whole width (see `sideways:` in tailwind.config.ts): two across, and three for
  // such a fleet once the screen is 768px wide (narrower, a third column leaves each card under
  // 210px). The three-across rule is written `md:sideways:` on purpose: Tailwind emits the width
  // variants (`sm:`, `md:`) after a plugin's own, so a plain `sideways:grid-cols-3` lost to
  // `sm:grid-cols-2` on every phone 640px or wider and only won on the narrowest ones.
  return (
    <div className={storefront ? `grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6 sideways:grid-cols-2 ${wide ? 'md:sideways:grid-cols-3 xl:grid-cols-3' : ''}` : 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3'}>
      {listings.map((listing, index) => (
        <ListingCard
          key={`${listing.team.slug}/${listing.vehicle.slug}`}
          listing={listing}
          // The first cards are the page's largest paint now the storefront has no hero.
          priority={storefront ? index < 2 : index < 3}
          dates={dates}
          context={variant}
          // What the card really measures: three columns of about 360px from 1280px on a fleet of
          // six or more (two of about 550px otherwise), two across the page at 1024px, two in the
          // 720px column from 640px, one per row below. An overstated size downloads a larger photo.
          sizes={storefront ? (wide ? '(min-width: 1280px) 360px, (min-width: 1024px) 50vw, (min-width: 640px) 340px, 100vw' : '(min-width: 1280px) 560px, (min-width: 1024px) 50vw, (min-width: 640px) 340px, 100vw') : undefined}
          index={storefront ? index : undefined}
        />
      ))}
    </div>
  );
}
