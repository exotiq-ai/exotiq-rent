import Image from 'next/image';
import Link from 'next/link';
import { SUPPORT_EMAIL } from '@/domain/booking/eligibility';

/**
 * Demo 2026-12-02 (owner: the pages people rarely see get the same finish): one footer for every
 * renter page, with the rental terms, the privacy notice and a way to reach a person. Links only;
 * it states nothing about the terms themselves.
 */
export function SiteFooter({ className = '' }: { className?: string }) {
  return (
    <footer className={`border-t border-line pb-4 pt-6 ${className}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Image src="/images/logos/drive-exotiq-lockup-transparent.png" alt="Drive Exotiq" width={110} height={22} style={{ height: 22, width: 'auto' }} className="self-start opacity-90 sm:self-auto" />
        <nav aria-label="Site" className="flex flex-wrap gap-x-6 gap-y-2 text-body-sm text-muted">
          <Link href="/terms" className="transition hover:text-ink">Rental terms</Link>
          <Link href="/privacy" className="transition hover:text-ink">Privacy</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="transition hover:text-ink">Help: {SUPPORT_EMAIL}</a>
        </nav>
      </div>
      <p className="mt-4 text-body-sm text-faint">© {new Date().getFullYear()} Drive Exotiq</p>
    </footer>
  );
}
