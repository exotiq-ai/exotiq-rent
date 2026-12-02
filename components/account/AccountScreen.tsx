'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, LogOut, UserRound } from 'lucide-react';
import { CodeSignIn } from './CodeSignIn';
import { signOut, useAccount } from './useAccount';
import { FadeImage } from '@/components/browse/FadeImage';
import { ctaClassName, serifStyle } from '@/components/browse/tokens';
import { formatWeekdayDate } from '@/domain/booking/dates';

/** A booking the demo remembers in this browser (BookingFlow writes it on a demo request). */
export type DemoBookingRecord = { ref: string; href: string; name: string; operator: string; photo?: string; start: string; end: string; pickupTime: string; totalLabel: string; at: number };
export const DEMO_BOOKINGS_KEY = 'dx-demo-bookings';

/**
 * The renter's account (2026-12-02): sign in with an e-mailed code, then the address and the
 * bookings. In the demo the bookings are the requests made in this browser; with live data the
 * list needs the Command Center's renter-bookings function (handoff note), so until then the page
 * says where to find a booking instead of showing an empty promise.
 */
export function AccountScreen({ home }: { home: string }) {
  const account = useAccount();
  const [bookings, setBookings] = useState<DemoBookingRecord[]>([]);
  useEffect(() => {
    if (!account.demo) return;
    try {
      setBookings((JSON.parse(localStorage.getItem(DEMO_BOOKINGS_KEY) ?? '[]') as DemoBookingRecord[]).sort((a, b) => b.at - a.at));
    } catch {
      setBookings([]);
    }
  }, [account.demo, account.email]);

  if (!account.loaded) {
    return <div className="mx-auto mt-10 h-48 w-full max-w-md animate-shimmer rounded-3xl" aria-label="Loading your account" />;
  }

  if (!account.enabled) {
    return (
      <div className="mx-auto w-full max-w-md animate-rise-in pt-6">
        <h1 className="text-heading text-ink" style={serifStyle}>Accounts are coming soon</h1>
        <p className="mt-3 text-body-lg leading-7 text-muted">For now, your booking link is in your confirmation e-mail.</p>
        <Link href={home} className={`mt-6 inline-flex rounded-full px-7 py-3.5 text-body-lg font-semibold ${ctaClassName}`}>Browse cars</Link>
      </div>
    );
  }

  if (!account.email) {
    return (
      <div className="mx-auto w-full max-w-md animate-rise-in pt-6">
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full border border-line bg-surface text-ink"><UserRound size={22} strokeWidth={1.7} /></span>
        <h1 className="mt-4 text-heading text-ink" style={serifStyle}>Sign in</h1>
        <div className="mt-2">
          <CodeSignIn intro="See your bookings and book faster next time." onVerified={(email) => account.setEmail(email)} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl animate-rise-in pt-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-heading text-ink" style={serifStyle}>Your account</h1>
          <p className="mt-1 break-all text-body-lg text-muted">{account.email}</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            account.setEmail(null);
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line2 px-4 text-body text-muted transition hover:border-faint hover:text-ink"
        >
          <LogOut size={16} aria-hidden /> Sign out
        </button>
      </div>

      <h2 className="mt-10 text-title-sm text-ink" style={serifStyle}>Your bookings</h2>
      {account.demo ? (
        bookings.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {bookings.map((booking, index) => (
              <li key={`${booking.ref}-${booking.at}`} className="animate-rise-in" style={{ animationDelay: `${index * 70}ms` }}>
                <Link href={booking.href} className="flex items-stretch gap-4 overflow-hidden rounded-3xl border border-line bg-surface transition hover:border-line2">
                  <div className="relative w-32 shrink-0 bg-surface2 sm:w-44">{booking.photo && <FadeImage src={booking.photo} alt="" fill sizes="176px" className="object-cover" />}</div>
                  <div className="min-w-0 flex-1 py-4 pr-4">
                    <div className="flex items-center gap-2 text-body-sm text-gold"><span aria-hidden className="h-2 w-2 rounded-full bg-gold" />Request sent</div>
                    <div className="mt-1 text-body-lg leading-6 text-ink">{booking.name}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-body-sm text-muted"><CalendarDays size={14} aria-hidden />{formatWeekdayDate(booking.start)} to {formatWeekdayDate(booking.end)}</div>
                    <div className="mt-1 text-body-sm text-faint">{booking.operator} · {booking.totalLabel}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-3xl border border-line bg-surface p-6">
            <p className="text-body-lg text-ink">No bookings yet</p>
            <p className="mt-1 text-body leading-6 text-muted">Requests you send while signed in show up here.</p>
            <Link href={home} className={`mt-5 inline-flex rounded-full px-7 py-3.5 text-body-lg font-semibold ${ctaClassName}`}>Browse cars</Link>
          </div>
        )
      ) : (
        <div className="mt-4 rounded-3xl border border-line bg-surface p-6">
          <p className="text-body leading-6 text-muted">Bookings will appear here soon. Until then, open a booking from the link in its confirmation e-mail.</p>
        </div>
      )}
    </div>
  );
}
