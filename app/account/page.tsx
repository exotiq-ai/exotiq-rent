import type { Metadata } from 'next';
import { PhoneViewport } from '@/components/drive-exotiq/BookingChrome';
import { driveFontClassName } from '@/components/drive-exotiq/fonts';
import { AccountScreen } from '@/components/account/AccountScreen';
import { SiteFooter } from '@/components/browse/SiteFooter';
import { defaultTeamSlug } from '@/domain/booking/config';

export const metadata: Metadata = { title: 'Your account | Drive Exotiq', robots: { index: false, follow: false } };

export default function AccountRoute() {
  const home = `/${defaultTeamSlug()}`;
  return (
    <div className={driveFontClassName}>
      <PhoneViewport className="font-[var(--font-drive-inter)]" closeHref={home} layout="page">
        <section className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 [scrollbar-width:none] lg:overflow-visible lg:px-8 lg:pb-20 lg:pt-8">
          <div className="mx-auto flex min-h-full w-full max-w-[1120px] flex-col">
            <div className="flex-1"><AccountScreen home={home} /></div>
            <SiteFooter className="mt-16" />
          </div>
        </section>
      </PhoneViewport>
    </div>
  );
}
