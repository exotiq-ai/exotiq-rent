'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CarFront } from 'lucide-react';
import { HTitle } from '@/components/drive-exotiq/BookingChrome';
import { PageFrame } from '@/components/browse/PageFrame';
import { ctaClassName } from '@/components/browse/tokens';
import { homeLink } from '@/domain/booking/config';

/**
 * A car link that no longer resolves: the car is in for service, hidden, or gone, and links to it
 * were already emailed and shared. The root 404 sent these renters to the default storefront,
 * which for another operator's renter is a different business. This one points back to the
 * fleet the link came from. A not-found boundary receives no params, so the operator comes from
 * the address; if that operator is gone too, its own 404 takes over from there.
 */
export default function VehicleNotFound() {
  const pathname = usePathname() ?? '';
  const operatorSlug = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\//.exec(pathname)?.[1];
  const home = homeLink();
  return (
    <PageFrame homeHref={operatorSlug ? `/${operatorSlug}` : home.href}>
      <section className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="grid h-14 w-14 place-items-center rounded-full border border-line bg-surface text-muted"><CarFront size={24} /></div>
        <HTitle className="mt-5 text-title">This car isn&apos;t available right now.</HTitle>
        <p className="mt-3 text-body leading-6 text-muted">It may be booked out, in for service, or no longer listed. The rest of the fleet is a tap away.</p>
        {/* One way forward, to the fleet the link came from: a second button to the default
            storefront would hand this operator's renter to a different business. */}
        <Link href={operatorSlug ? `/${operatorSlug}` : home.href} className={`mt-6 rounded-full px-7 py-3.5 text-body font-semibold ${ctaClassName}`}>{operatorSlug ? 'See the rest of the fleet' : home.label}</Link>
      </section>
    </PageFrame>
  );
}
