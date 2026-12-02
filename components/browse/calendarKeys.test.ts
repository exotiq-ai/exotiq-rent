import { describe, expect, it } from 'vitest';
import { calendarKeyTarget, calendarTabStop, isCalendarKey } from './calendarKeys';

const MIN = '2026-12-02';
const MAX = '2027-05-31';

describe('calendar keyboard movement', () => {
  it('moves by day and by week with the arrows', () => {
    expect(calendarKeyTarget('ArrowRight', '2026-12-10', MIN, MAX)).toBe('2026-12-11');
    expect(calendarKeyTarget('ArrowLeft', '2026-12-10', MIN, MAX)).toBe('2026-12-09');
    expect(calendarKeyTarget('ArrowDown', '2026-12-10', MIN, MAX)).toBe('2026-12-17');
    expect(calendarKeyTarget('ArrowUp', '2026-12-10', MIN, MAX)).toBe('2026-12-03');
  });

  it('crosses a month and a year end', () => {
    expect(calendarKeyTarget('ArrowRight', '2026-12-31', MIN, MAX)).toBe('2027-01-01');
    expect(calendarKeyTarget('ArrowDown', '2026-12-28', MIN, MAX)).toBe('2027-01-04');
  });

  it('goes to the ends of the week with Home and End (Sunday first)', () => {
    // 2026-12-10 is a Thursday.
    expect(calendarKeyTarget('Home', '2026-12-10', MIN, MAX)).toBe('2026-12-06');
    expect(calendarKeyTarget('End', '2026-12-10', MIN, MAX)).toBe('2026-12-12');
  });

  it('moves by month with Page Up and Page Down, held to the month length', () => {
    expect(calendarKeyTarget('PageDown', '2026-12-10', MIN, MAX)).toBe('2027-01-10');
    expect(calendarKeyTarget('PageDown', '2027-01-31', MIN, MAX)).toBe('2027-02-28');
    expect(calendarKeyTarget('PageUp', '2027-01-10', MIN, MAX)).toBe('2026-12-10');
  });

  it('never leaves the bookable window, and says so by not moving', () => {
    expect(calendarKeyTarget('ArrowLeft', MIN, MIN, MAX)).toBeNull();
    expect(calendarKeyTarget('ArrowUp', '2026-12-05', MIN, MAX)).toBe(MIN);
    expect(calendarKeyTarget('PageUp', '2026-12-20', MIN, MAX)).toBe(MIN);
    expect(calendarKeyTarget('ArrowRight', MAX, MIN, MAX)).toBeNull();
    expect(calendarKeyTarget('PageDown', '2027-05-20', MIN, MAX)).toBe(MAX);
  });

  it('ignores every other key', () => {
    for (const key of ['Enter', ' ', 'Tab', 'a', 'Escape']) {
      expect(isCalendarKey(key)).toBe(false);
      expect(calendarKeyTarget(key, '2026-12-10', MIN, MAX)).toBeNull();
    }
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']) expect(isCalendarKey(key)).toBe(true);
  });
});

describe('the one Tab stop in a month', () => {
  const open = (iso: string) => iso >= MIN && iso <= MAX;
  const december = ['2026-12', open, '2026-12-01', '2026-12-31'] as const;

  it('prefers the keyboard place, then the pickup day, then today', () => {
    expect(calendarTabStop(['2026-12-20', '2026-12-12', MIN], ...december)).toBe('2026-12-20');
    expect(calendarTabStop(['', '2026-12-12', MIN], ...december)).toBe('2026-12-12');
    expect(calendarTabStop(['', '', MIN], ...december)).toBe(MIN);
  });

  it('skips a candidate from another month or one that cannot take focus', () => {
    expect(calendarTabStop(['2027-01-05', '2026-12-01', MIN], ...december)).toBe(MIN);
  });

  it('falls back to the first day that can take focus, and to none in a closed month', () => {
    expect(calendarTabStop(['', '', MIN], '2027-01', open, '2027-01-01', '2027-01-31')).toBe('2027-01-01');
    expect(calendarTabStop(['', '', MIN], '2027-01', (iso) => iso >= '2027-01-15' && open(iso), '2027-01-01', '2027-01-31')).toBe('2027-01-15');
    expect(calendarTabStop(['', '', MIN], '2026-11', open, '2026-11-01', '2026-11-30')).toBeNull();
  });
});
