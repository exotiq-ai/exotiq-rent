'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { containerClassName, glassBarClassName } from './tokens';

/**
 * The one site bar (MP-12): sticky, blurred, the Drive Exotiq lockup on the
 * left, whatever the page needs on the right. Rendered by the browse chrome
 * and by the booking frame's desktop layout, so the header exists once.
 * The lockup's alt names the link unless the page passes a truer label.
 *
 * The bar condenses from 64px to 48px once the window scrolls, giving the
 * fleet back a row of viewport without losing the header. Height-only, no
 * content swap, so nothing reflows inside it; the sticky asides use top-24,
 * which clears the bar in both states. Client component solely for the
 * scroll listener — the right-hand children arrive server-rendered.
 */
export function SiteBar({ homeHref, homeLabel, className = '', children }: { homeHref: string; homeLabel?: string; className?: string; children?: ReactNode }) {
  const [condensed, setCondensed] = useState(false);
  useEffect(() => {
    const onScroll = () => setCondensed(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header className={`sticky top-0 z-40 border-b ${glassBarClassName} ${className}`}>
      <div className={`${containerClassName} flex items-center justify-between gap-6 transition-[height] duration-300 motion-reduce:transition-none ${condensed ? 'h-12' : 'h-16'}`}>
        <Link href={homeHref} className="flex items-center [@media(pointer:coarse)]:min-h-11" aria-label={homeLabel}>
          {/* Demo 2026-12-02: the lockup at 26px (was 20) so the brand reads on a laptop screen. */}
          <Image src="/images/logos/drive-exotiq-lockup-transparent.png" alt="Drive Exotiq" width={130} height={26} style={{ height: 26, width: 'auto' }} className="opacity-95" />
        </Link>
        {children}
      </div>
    </header>
  );
}
