import { addDays, addMonths, daysInMonth, isoDate, monthKeyFromIso } from '@/domain/booking/dates';

/** Weekday of an ISO day: 0 = Sunday … 6 = Saturday. */
function weekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/** The same day number in the month `delta` months away, held to that month's length. */
function shiftMonth(iso: string, delta: number): string {
  const target = addMonths(monthKeyFromIso(iso), delta);
  return isoDate(target.year, target.month, Math.min(Number(iso.slice(8, 10)), daysInMonth(target)));
}

const CALENDAR_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];

/** Whether a key belongs to the grid: such a key never scrolls the page, even when it cannot move. */
export const isCalendarKey = (key: string): boolean => CALENDAR_KEYS.includes(key);

/**
 * Where a key moves the keyboard's place in a calendar grid, the way date grids work everywhere:
 * arrows by day and week, Home and End to the ends of the week, Page Up and Page Down by month.
 * Returns the day to move to, held inside [min, max], or null when the key is not a calendar key
 * or would not move. Selecting stays the button's own click (Enter or Space).
 */
export function calendarKeyTarget(key: string, fromIso: string, minIso: string, maxIso: string): string | null {
  let target: string;
  switch (key) {
    case 'ArrowLeft': target = addDays(fromIso, -1); break;
    case 'ArrowRight': target = addDays(fromIso, 1); break;
    case 'ArrowUp': target = addDays(fromIso, -7); break;
    case 'ArrowDown': target = addDays(fromIso, 7); break;
    case 'Home': target = addDays(fromIso, -weekday(fromIso)); break;
    case 'End': target = addDays(fromIso, 6 - weekday(fromIso)); break;
    case 'PageUp': target = shiftMonth(fromIso, -1); break;
    case 'PageDown': target = shiftMonth(fromIso, 1); break;
    default: return null;
  }
  if (target < minIso) target = minIso;
  if (target > maxIso) target = maxIso;
  return target === fromIso ? null : target;
}

/**
 * The one day Tab lands on in a month: the keyboard's last place when it is in this month, else
 * the chosen pickup day, else today, else the first day that can take focus.
 */
export function calendarTabStop(candidates: string[], monthPrefix: string, focusable: (iso: string) => boolean, firstOfMonth: string, lastOfMonth: string): string | null {
  for (const iso of candidates) if (iso && iso.startsWith(monthPrefix) && focusable(iso)) return iso;
  for (let iso = firstOfMonth; iso <= lastOfMonth; iso = addDays(iso, 1)) if (focusable(iso)) return iso;
  return null;
}
