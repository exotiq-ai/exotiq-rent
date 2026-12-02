import Image from 'next/image';
import Link from 'next/link';
import { SUPPORT_EMAIL } from '@/domain/booking/eligibility';

/**
 * Demo 2026-12-02 (owner: the pages people rarely see get the same finish): one footer for every
 * renter page, with the rental terms, the privacy notice and a way to reach a person. Links only;
 * it states nothing about the terms themselves.
 */
export function SiteFooter({ className = '' }: { className?: string }) {
  // A full-height tap target under a finger; the line keeps its own height under a mouse.
  const link = 'transition hover:text-ink [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center';
  return (
    <footer className={`border-t border-line pb-4 pt-6 ${className}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Image src="/images/logos/drive-exotiq-lockup-transparent.png" alt="Drive Exotiq" width={110} height={22} style={{ height: 22, width: 'auto' }} className="self-start opacity-90 sm:self-auto" />
        <nav aria-label="Site" className="flex flex-wrap gap-x-6 gap-y-2 text-body-sm text-muted [@media(pointer:coarse)]:gap-y-0">
          <Link href="/terms" className={link}>Rental terms</Link>
          <Link href="/privacy" className={link}>Privacy</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={link}>Help: {SUPPORT_EMAIL}</a>
        </nav>
      </div>
      <p className="mt-4 text-body-sm text-faint">© {new Date().getFullYear()} Drive Exotiq</p>
    </footer>
  );
}
