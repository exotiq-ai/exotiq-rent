// The car page's ruled sheet (owner decision 2026-12-02, look option B chosen from mockups): one
// bordered sheet in place of the three boxes and the spec tiles, and the four steps as a plain
// numbered list. What is held here: which facts each layout shows, that a live car (no figures)
// gets no invented or empty cell, that the sheet carries no price, and that the page as rendered
// still says the same sentences.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/analytics/PostHogInit', () => ({
  useCookieConsent: () => ({ ready: false, visibility: 'hidden', choice: { analytics: false, marketing: false }, gpc: false, choose() {}, activeDetails: null, setActiveDetails() {} }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {} }),
  usePathname: () => '/',
  notFound: () => { throw new Error('notFound'); },
}));

import { NOW_ISO, OPERATOR, VEHICLE, type El, elements, hasClass, norm, parseHtml, textOf } from '../../tests/fees/fixtures';
import { VehicleEntryPage } from './VehicleEntryPage';
import { vehicleSheetCells } from './vehicleSheet';

const SPECS = { zeroToSixty: '2.9s', power: '819 hp', engine: 'V6 hybrid twin-turbo', transmission: '8-speed F1 DCT' };
const labels = (cells: { label: string }[]) => cells.map((cell) => cell.label);

describe('vehicleSheetCells', () => {
  it('a car with figures: year, rental facts and figures on a phone, the four figures alone on a laptop', () => {
    const sheet = vehicleSheetCells({ year: 2023, minRentalDays: 1, specs: SPECS }, 25);
    expect(labels(sheet.phone)).toEqual(['Year', 'Drivers', '0–60 mph', 'Power', 'Engine', 'Transmission']);
    expect(labels(sheet.laptop)).toEqual(['0–60 mph', 'Power', 'Engine', 'Transmission']);
    expect(sheet.phone.find((cell) => cell.label === 'Drivers')?.value).toBe('25+, ID verified before pickup');
    expect(sheet.phone[0]).toEqual({ label: 'Year', value: '2023' });
  });

  it('a live car has no figures: the phone keeps the year and the rental facts, the laptop has no cells', () => {
    const sheet = vehicleSheetCells({ year: 2022, minRentalDays: 1, specs: undefined }, 21);
    expect(sheet.phone).toEqual([
      { label: 'Year', value: '2022' },
      { label: 'Drivers', value: '21+, ID verified before pickup' },
    ]);
    expect(sheet.laptop).toEqual([]);
  });

  it('states a minimum rental only when it is longer than a day', () => {
    expect(labels(vehicleSheetCells({ year: 2024, minRentalDays: 2, specs: undefined }, 25).phone)).toEqual(['Year', 'Minimum rental', 'Drivers']);
    expect(vehicleSheetCells({ year: 2024, minRentalDays: 3, specs: undefined }, 25).phone[1]).toEqual({ label: 'Minimum rental', value: '3 days' });
    expect(labels(vehicleSheetCells({ year: 2024, minRentalDays: 1, specs: undefined }, 25).phone)).not.toContain('Minimum rental');
  });

  it('leaves out a cell that has nothing to say', () => {
    const sheet = vehicleSheetCells({ year: 0, minRentalDays: 1, specs: { ...SPECS, engine: '', power: '  ' } }, 25);
    expect(labels(sheet.phone)).toEqual(['Drivers', '0–60 mph', 'Transmission']);
    expect(labels(sheet.laptop)).toEqual(['0–60 mph', 'Transmission']);
  });

  it('never puts a price in the sheet', () => {
    const sheet = vehicleSheetCells({ year: 2023, minRentalDays: 2, specs: SPECS }, 25);
    for (const cell of [...sheet.phone, ...sheet.laptop]) expect(`${cell.label} ${cell.value}`).not.toMatch(/\$|per day|\/day/i);
  });
});

describe('the car page as rendered (demo data)', () => {
  let root: El;
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_ISO));
    vi.stubEnv('NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE', 'mock');
    root = parseHtml(renderToStaticMarkup(await VehicleEntryPage({ operatorSlug: OPERATOR.slug, vehicleSlug: VEHICLE.slug })));
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const sheetOf = () => elements(root).filter((e) => e.tag === 'section' && e.attrs['aria-label'] === 'Rental details');
  const listLabels = (list: El | undefined) => (list ? elements(list).filter((e) => e.tag === 'dt').map((e) => norm(textOf(e))) : []);

  it('has one sheet with a phone list and a laptop list, each label paired with a value', () => {
    expect(sheetOf()).toHaveLength(1);
    const lists = elements(sheetOf()[0]).filter((e) => e.tag === 'dl');
    expect(lists).toHaveLength(2);
    const phone = lists.find((list) => hasClass(list, 'flex', 'lg:hidden'));
    const laptop = lists.find((list) => hasClass(list, 'hidden', 'lg:flex'));
    const want = vehicleSheetCells(VEHICLE, 25);
    expect(listLabels(phone)).toEqual(labels(want.phone));
    expect(listLabels(laptop)).toEqual(labels(want.laptop));
    expect(listLabels(laptop)).not.toContain('Year');
    for (const list of lists) {
      const terms = elements(list).filter((e) => e.tag === 'dt');
      const values = elements(list).filter((e) => e.tag === 'dd');
      expect(values).toHaveLength(terms.length);
      for (const value of values) expect(norm(textOf(value))).not.toBe('');
    }
  });

  it('keeps the pickup line inside the sheet and says no price in it', () => {
    const sheet = sheetOf()[0];
    const text = norm(textOf(sheet));
    expect(elements(sheet).some((e) => e.tag === 'h2' && norm(textOf(e)) === 'Pickup')).toBe(true);
    expect(text).toContain(`${OPERATOR.name} confirms the exact address before pickup.`);
    expect(text).toContain('Your dates are confirmed when the rental company approves your request.');
    expect(text).not.toMatch(/\$\s?\d/);
  });

  it('lists the four steps as a numbered list, in the same four sentences', () => {
    const heading = elements(root).find((e) => e.tag === 'h2' && norm(textOf(e)) === 'How it works');
    const list = heading?.parent?.children.find((c): c is El => typeof c !== 'string' && c.tag === 'ol');
    expect(list).toBeDefined();
    expect(elements(list!).filter((e) => e.tag === 'li').map((e) => norm(textOf(e)))).toEqual([
      'Pick your dates and pickup time.',
      `${OPERATOR.name} reviews your request.`,
      'Verify your ID (about 2 minutes).',
      'Pay from the secure link we email once approved.',
    ]);
  });

  it('shows the car name once as the page heading, whole', () => {
    const headings = elements(root).filter((e) => e.tag === 'h1');
    expect(headings).toHaveLength(1);
    expect(norm(textOf(headings[0]))).toBe(VEHICLE.name);
  });
});
