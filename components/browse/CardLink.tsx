'use client';

import Link from 'next/link';
import { useEffect, useState, type ComponentProps, type MouseEvent } from 'react';

/**
 * A card's link that says it heard the tap. The car page is rendered on the server, so on a slow
 * connection a second or two passes between the tap and the new page; without an answer the
 * renter taps again or leaves. The link marks itself `data-pending` (the card's shell styles it)
 * and `aria-busy` until the page changes. A plain link in every other way: opening in a new tab
 * and the keyboard behave as before, and without JavaScript it is just a link.
 */
export function CardLink({ onClick, ...props }: ComponentProps<typeof Link>) {
  const [pending, setPending] = useState(false);
  // A page restored from the browser's back-forward cache comes back exactly as it was left.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);
  return (
    <Link
      {...props}
      data-pending={pending ? '' : undefined}
      aria-busy={pending || undefined}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        setPending(true);
      }}
    />
  );
}
