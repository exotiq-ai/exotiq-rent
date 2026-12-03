// MP-16 AC6-AC9: de-boxing and elevation. The box census (spec De-box budget) and the shadow
// allowlist (spec Elevation budget) are source scans; "one elevated element per surface" is a
// class-string pairing (lg:hidden bar vs hidden lg:block card), a heuristic whose backstop is
// the S03/S04/S07 screenshots at both widths (AC14).
import { describe, expect, it } from 'vitest';
import config from '../../tailwind.config';
import * as tokens from '../../components/browse/tokens';
import { compileWith } from '../design/lib/scan.mjs';
import {
  STAT_TILE,
  between,
  boxesByFile,
  goldCount,
  isBox,
  literals,
  missing,
  openTags,
  classOf,
  prepare,
  present,
  read,
  renterFiles,
  sliceFunction,
  statTileCount,
  wrapperOf,
} from './restraintScan';

const TOKENS = 'components/browse/tokens.ts';
const CSS = 'app/globals.css';
const SF = 'app/[operatorSlug]/page.tsx';
const BROWSE = 'app/browse/page.tsx';
const SHARE = 'app/share/[operatorSlug]/[vehicleSlug]/page.tsx';
const PREVIEW = 'app/preview/page.tsx';
const VERIFY = 'app/verify/page.tsx';
const CHROME = 'components/drive-exotiq/BookingChrome.tsx';
const VEP = 'components/drive-exotiq/VehicleEntryPage.tsx';
const FLOW = 'components/drive-exotiq/BookingFlow.tsx';
const CONF = 'components/drive-exotiq/ConfirmationScreen.tsx';
const IDV = 'components/drive-exotiq/IdentityVerificationCard.tsx';
const PAYCARD = 'components/drive-exotiq/PaymentCard.tsx';
const CANCEL = 'components/drive-exotiq/CancelBookingCard.tsx';
const SHARED = 'components/drive-exotiq/flow/shared.tsx';
const DATES = 'components/drive-exotiq/flow/DatesStep.tsx';
const DRIVER = 'components/drive-exotiq/flow/DriverStep.tsx';
const REVIEW = 'components/drive-exotiq/flow/ReviewStep.tsx';
// MP-26: PayStep is deleted; the two-party money card is FeeCard's TwoPartyBreakdown (unlisted: 0 boxes).
const FEE = 'components/drive-exotiq/FeeCard.tsx';
const CARD = 'components/browse/ListingCard.tsx';
const FILTERBAR = 'components/browse/FilterBar.tsx';
const LEGAL = 'components/browse/LegalPage.tsx';
const SAVEBTN = 'components/renters/SaveButton.tsx';
const SAVEDLIST = 'components/renters/SavedList.tsx';

const src = (rel: string): string => prepare(rel, read(rel));
const lits = (rel: string, needle: string): string[] => literals(src(rel)).filter((s) => s.includes(needle));
const recipes = tokens as unknown as Record<string, string>;

/** De-box budget (spec): per-file ceilings; files not listed must hold no box. Repo total 28. */
export const BOX_BUDGET: Record<string, number> = {
  // 2026-12-01: the storefront's two Call links left (contact after payment); the storefront date
  // picker's floating panel is the one box RangeCalendar holds. Total 28 -> 27.
  [SF]: 0,
  'components/browse/RangeCalendar.tsx': 1,
  // 2026-12-02: 4 -> 5, the phone's "Rental details" card (was the flat "Booking preview" section).
  // 2026-12-02, later (owner decision, look option B chosen from mockups): 5 -> 2. The Rental details
  // card, the Pickup box, the How it works box and the spec tiles are one ruled sheet and a plain
  // numbered list; what is left is that sheet and the laptop's booking card.
  [VEP]: 2,
  // The Review step's cards are gold.tsx's goldCard (one literal there), so Review itself holds none.
  [REVIEW]: 0,
  [SHARED]: 1,
  // 2026-12-02 (Request sent): 2 -> 5. The trip card, the closed booking's "Book again" card, the
  // receipt card and the operator card, beside ReturnNotice (the old hero card is gone).
  [CONF]: 5,
  [IDV]: 2,
  [PAYCARD]: 2,
  [DRIVER]: 1,
  // 2026-12-02: 1 -> 2, the pickup-time chips (a bordered surface chip per time) that replaced the select.
  [DATES]: 2,
  // 2026-12-01/02 (the gold look): the steps' shared card (goldCard) and the sign-up field.
  'components/drive-exotiq/flow/gold.tsx': 2,
  [FILTERBAR]: 1,
  [FLOW]: 1,
  [CANCEL]: 1,
  [BROWSE]: 3,
  [SAVEDLIST]: 2,
  [LEGAL]: 1,
  [CARD]: 1,
  [SAVEBTN]: 1,
  [PREVIEW]: 1,
  [VERIFY]: 1,
};
// 27 -> 33 (2026-12-02): the rows above that the next-generation look raised or added, plus the
// rounded-3xl cards the census now counts (isBox): BookingFlow's rail and the cancel card were
// already in budget at 1 each.
// 33 -> 30 (2026-12-02, look option B): the car page's three boxes that became one sheet.
export const BOX_TOTAL_CEILING = 30;

export function boxBudgetProblems(byFile: Record<string, number>): string[] {
  const problems: string[] = [];
  for (const [file, n] of Object.entries(byFile)) {
    const ceiling = BOX_BUDGET[file] ?? 0;
    if (n > ceiling) problems.push(`${file}: ${n} box(es), ceiling ${ceiling}`);
  }
  const total = Object.values(byFile).reduce((a, b) => a + b, 0);
  if (total > BOX_TOTAL_CEILING) problems.push(`total: ${total} boxes, ceiling ${BOX_TOTAL_CEILING}`);
  return problems;
}

/**
 * Elevation budget (spec): every resting or hover shadow string allowed in the renter tree,
 * by file. The CookieControls popover is in the frozen analytics zone, outside this scan.
 */
/** Gold glows the next-generation look added on purpose (2026-12-02); every other shadow stays neutral. */
export const GOLD_SHADOW_ALLOWLIST = [
  `${PAYCARD} shadow-[0_24px_60px_-28px_rgba(200,166,100,.35)]`, // the pay card's glow (its one gold-edged card)
];
export const SHADOW_ALLOWLIST = [
  ...GOLD_SHADOW_ALLOWLIST,
  `${TOKENS} hover:shadow-[0_18px_40px_-18px_rgba(0,0,0,.75)]`, // cardShellClassName, hover only
  `${TOKENS} after:shadow-[inset_0_0_0_1px_rgba(255,255,255,.05)]`, // photoFrameClassName inset hairline
  `${TOKENS} shadow-[0_-8px_16px_rgba(13,15,20,.85)]`, // stickyBarClassName (shortened 2026-12-02: see tests/bars/bars.recipe.test.ts)
  `${TOKENS} shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)]`, // elevatedClassName
  `${REVIEW} shadow-[0_1px_2px_rgba(0,0,0,.4)]`, // the Protect switch thumb
  `${CSS} checked:shadow-[inset_0_0_0_3px_var(--tone-field)]`, // .control-radio checked state ring
];

/** Every arbitrary shadow utility and every inline boxShadow in the prepared renter tree, as "file token". */
export function shadowSites(): string[] {
  const out: string[] = [];
  for (const rel of renterFiles()) {
    const text = src(rel);
    for (const t of text.split(/[\s'"`{};]+/)) if (t.includes('shadow-[')) out.push(`${rel} ${t}`);
    for (const _ of Array.from(text.matchAll(/\bboxShadow\b/g))) out.push(`${rel} boxShadow`);
  }
  return out;
}

describe('MP-16 de-box and elevation (AC6-AC9)', () => {
  it('storefront sections are hairlines not boxes', () => {
    const problems: string[] = [];
    const page = src(SF);
    // 2026-12-02 (cars first): the About and Why columns and their phone/desktop render sites are
    // gone; the rental policies are one section after the cars. It keeps the de-box rule: a hairline
    // above, no box, no tile, no gold, an ink heading and muted icon wells.
    for (const name of ['AboutCard', 'PolicyCard', 'WhyCard']) if (new RegExp(`function ${name}\\b`).test(page)) problems.push(`${name} is back: re-pin it as a hairline section`);
    const body = sliceFunction(page, 'PolicySection');
    const boxes = literals(body).filter(isBox);
    if (boxes.length) problems.push(`PolicySection: box literal(s) ${boxes.map((b) => `"${b}"`).join(', ')}`);
    problems.push(...present('PolicySection', body, 'bg-surface2'), ...missing('PolicySection', body, 'border-t border-line', 'text-title-sm text-ink'));
    if (goldCount(body)) problems.push('PolicySection: gold');
    const wells = literals(body).filter((s) => s.includes('rounded-full'));
    if (wells.length !== 1 || !wells[0].includes('text-muted')) problems.push('PolicySection: the icon well is not text-muted');
    if (openTags(page, 'PolicySection').length !== 1) problems.push('<PolicySection>: one render site expected');
    // No Call link on the storefront (the sidebar one and the empty-fleet one left on 2026-12-01: operator
    // contact is shared after payment, owner decision).
    if (/\btel:/.test(src(SF))) problems.push(`${SF}: links a phone number`);
    const n = boxesByFile()[SF] ?? 0;
    if (n > BOX_BUDGET[SF]) problems.push(`${SF}: ${n} boxes, ceiling ${BOX_BUDGET[SF]}`);
    expect(problems).toEqual([]);
  });

  it('vehicle page booking preview tiles are flattened', () => {
    const problems: string[] = [];
    const tiles = statTileCount();
    if (tiles !== 0) problems.push(`${tiles} stat tile(s) (${STAT_TILE}) left in the renter tree`);
    const page = src(VEP);
    const n = boxesByFile()[VEP] ?? 0;
    if (n > BOX_BUDGET[VEP]) problems.push(`${VEP}: ${n} boxes, ceiling ${BOX_BUDGET[VEP]}`);

    // The car's facts. History: flat "Booking preview" tiles, then a "Rental details" card beside a
    // Pickup box, a How it works box and four spec tiles (decision D10 kept those boxed).
    // 2026-12-02 (owner decision, look option B chosen from mockups, which replaces D10 for this
    // page): one ruled sheet holds the rental facts, the car's figures and the pickup line, and the
    // four steps are a plain numbered list under it. No sentence changed. What the rule still
    // holds: one box, no tiles, no stat figures, no gold, no icons, labels faint and values ink.
    const sheetTag = openTags(page, 'section').find((t) => t.includes('aria-label="Rental details"'));
    if (!sheetTag || !isBox(classOf(sheetTag))) problems.push('the Rental details sheet is not the one bordered box');
    const sheet = between(page, 'aria-label="Rental details"', '</section>');
    const sheetBoxes = literals(sheet).filter(isBox);
    if (sheetBoxes.length !== 1) problems.push(`Rental details sheet: ${sheetBoxes.length} box literals, expected the sheet alone (its rows are ruled, not boxed)`);
    problems.push(...present('Rental details sheet', sheet, 'bg-surface2', 'divide-x', 'p-[14px]', 'rounded-lg', '.icon'));
    const figures = literals(sheet).filter((s) => s.includes('font-medium leading-none'));
    if (figures.length !== 0) problems.push(`Rental details sheet: ${figures.length} stat figures are back`);
    if (goldCount(sheet)) problems.push('Rental details sheet carries gold');
    const labels = sheet.match(/<dt className="[^"]*"/g) ?? [];
    const values = sheet.match(/<dd className="[^"]*"/g) ?? [];
    if (labels.length !== 1 || !labels[0].includes('text-faint')) problems.push(`Rental details sheet: the cell label is not one faint <dt> (${labels.length})`);
    if (values.length !== 1 || !values[0].includes('text-ink')) problems.push(`Rental details sheet: the cell value is not one ink <dd> (${values.length})`);
    if (!sheet.includes('>Pickup</h2>')) problems.push('Pickup is no longer a row of the sheet');

    // How it works: an unboxed numbered list. The numbers are the list's own, faint.
    if (isBox(wrapperOf(page, '>How it works</h2>'))) problems.push('How it works is boxed again');
    const steps = between(page, '>How it works</h2>', '</ol>');
    problems.push(...missing('How it works', steps, '<ol className="', 'list-decimal', 'marker:text-faint'));
    if (literals(steps).some(isBox)) problems.push('How it works holds a box');
    if (/0\{index \+ 1\}/.test(page)) problems.push('How it works: hand-set numerals are back beside the numbered list');
    if (lits(VEP, 'p-[14px]').length) problems.push('the spec tiles are back');

    // The laptop's booking card keeps its box.
    if (!lits(VEP, 'rounded-2xl border border-line bg-surface p-6').some(isBox)) problems.push('the desktop aside card lost its box');
    expect(problems).toEqual([]);
  });

  it('review pay and confirmation panels are flattened within the box budget', () => {
    const problems = boxBudgetProblems(boxesByFile());

    // Each flattened body separates its sections with a hairline.
    const hair = (label: string, text: string) => (/border-[ty] border-line|divide-line/.test(text) ? [] : [`${label}: no hairline`]);
    const shared = src(SHARED);
    for (const [name, body] of [['TwoPartyBreakdown', sliceFunction(src(FEE), 'TwoPartyBreakdown')]] as const) {
      problems.push(...hair(name, body));
      if (literals(body).some(isBox)) problems.push(`${name}: still boxed`);
    }
    // PinnedRow: flat, and since 2026-12-02 without a rule of its own. Its hairline only separated it
    // from the cookie row above it; that row is at the foot of the page now (owner decision), so the
    // bar's own top border is the one line (tests/restraint/restraint.sticky.test.tsx counts it).
    const pinned = sliceFunction(shared, 'PinnedRow');
    if (literals(pinned).some(isBox)) problems.push('PinnedRow: still boxed');
    if (/border-[ty]\b/.test(pinned)) problems.push('PinnedRow: a rule of its own is back');
    for (const rel of [REVIEW, FEE]) problems.push(...hair(rel, src(rel)));
    // Summary grids take a top rule only: the hairline section that follows supplies the one
    // below (a border-y there drew a double rule 16px apart, seen in the S06 and S08 captures).
    // 2026-12-02: Review's summary grid became a list of detail rows (no grid left to rule), and the
    // confirmation's detail grid is the trip card's Pickup / Return pair.
    const review = src(REVIEW);
    if (literals(review).some((x) => x.includes('grid grid-cols-3'))) problems.push('ReviewStep: a summary grid is back: re-pin its rule');
    const grids: [string, string[]][] = [
      ['ConfirmationScreen detail grid', literals(src(CONF)).filter((x) => x.startsWith('grid grid-cols-2'))],
    ];
    for (const [label, found] of grids) {
      if (found.length !== 1) problems.push(`${label}: ${found.length} literal(s)`);
      for (const s of found) problems.push(...missing(label, s, 'border-t border-line'), ...present(label, s, 'border-y', 'border-b'));
    }
    // The verification row: not boxed, and no separate "Verification" micro-label (Attempt 2, review
    // N6). Retired 2026-12-01: its hairline. In the gold look it is a detail row (a round icon well
    // and two lines) spaced from the age row, not ruled from it.
    const driver = src(DRIVER);
    const idAt = driver.indexOf('icon={IdCard}');
    const verification = idAt < 0 ? '' : driver.slice(driver.lastIndexOf('<DetailRow', idAt), driver.indexOf('/>', idAt));
    if (!verification) problems.push('DriverStep verification row: not found');
    problems.push(...present('DriverStep', driver, '>Verification<'));
    if (literals(verification).some(isBox)) problems.push('DriverStep verification row: still boxed');

    // No tinted icon tile is left in Driver or Confirmation. (Confirmation's one gold wash is the
    // mock-only demo stage switcher's selected pill, not an icon tile.)
    for (const rel of [DRIVER, CONF]) {
      for (const s of literals(src(rel))) {
        if (/(^|\s)h-10 w-10(\s|$)/.test(s) && /rounded-lg/.test(s)) problems.push(`${rel}: icon tile "${s}"`);
        if (/\bbg-gold\/10\b/.test(s) && /(^|\s)(h|w)-\d|place-items-center/.test(s)) problems.push(`${rel}: tinted icon tile "${s}"`);
      }
    }
    if (literals(src(CONF)).filter((s) => /\bbg-gold\/10\b/.test(s)).some((s) => !s.includes("demoInfo.state === state") && !s.startsWith("'border-gold/60 bg-gold/10"))) problems.push(`${CONF}: a gold wash outside the demo stage switcher`);

    // Confirmation's boxes (2026-12-02): the trip card, the closed booking's "Book again" card, the
    // receipt, the operator card and ReturnNotice; nothing else.
    const conf = src(CONF);
    const confBoxes = literals(conf).filter(isBox);
    const notice = literals(sliceFunction(conf, 'ReturnNotice')).filter(isBox);
    if (confBoxes.length !== BOX_BUDGET[CONF] || notice.length !== 1) problems.push(`ConfirmationScreen boxes: ${confBoxes.map((s) => `"${s}"`).join(', ')}`);
    for (const label of ['Price details', 'Operator rental total']) {
      const at = conf.indexOf(label);
      if (at < 0) problems.push(`ConfirmationScreen: ${label} not found`);
      else problems.push(...hair(`ConfirmationScreen ${label}`, conf.slice(Math.max(0, conf.lastIndexOf('<div', conf.lastIndexOf('<div', at) - 1)), at)));
    }

    // Planted: an extra panel is caught by the same census rule and budget.
    expect(isBox('mt-4 rounded-xl border border-line bg-surface p-4')).toBe(true);
    expect(isBox('mt-4 border-t border-line pt-4')).toBe(false);
    expect(boxBudgetProblems({ [REVIEW]: 1 })).toEqual([`${REVIEW}: 1 box(es), ceiling 0`]);

    expect(problems).toEqual([]);
  });

  it('one elevated element per surface and no gold shadow', async () => {
    const problems: string[] = [];
    const sites = shadowSites();
    for (const site of sites) {
      if (!SHADOW_ALLOWLIST.includes(site)) problems.push(`shadow not in the Elevation budget: ${site}`);
      if (goldCount(site) && !GOLD_SHADOW_ALLOWLIST.includes(site)) problems.push(`gold in a shadow: ${site}`);
    }
    for (const allowed of SHADOW_ALLOWLIST) if (!sites.includes(allowed)) problems.push(`allowlisted shadow missing: ${allowed}`);

    // The two shared recipes.
    if (recipes.elevatedClassName !== 'shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)]') problems.push(`elevatedClassName: ${recipes.elevatedClassName}`);
    problems.push(...missing('stickyBarClassName', recipes.stickyBarClassName ?? '', 'relative z-10 shrink-0 border-t border-line bg-panel px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3', 'shadow-[0_-8px_16px_rgba(13,15,20,.85)]'));
    for (const rel of renterFiles()) if (rel !== TOKENS && src(rel).includes('0_-8px_16px_rgba(13,15,20')) problems.push(`${rel}: a private copy of the sticky-bar shadow`);

    // The flow frame: no shadow, a hairline where it stops filling the viewport.
    const frame = lits(CHROME, 'relative mx-auto flex h-dvh');
    if (frame.length !== 1) problems.push(`BookingChrome frame literal count ${frame.length}`);
    for (const s of frame) problems.push(...present('BookingChrome frame', s, 'shadow-['), ...missing('BookingChrome frame', s, 'min-[481px]:border-x', 'min-[481px]:border-line'));
    const pageLayout = lits(CHROME, 'lg:h-auto lg:max-w-[1200px]');
    if (pageLayout.length !== 1 || !pageLayout[0].includes('lg:border-0')) problems.push("BookingChrome 'page' layout must cancel the hairline at lg");

    // The vehicle page Book links carry no shadow.
    const book = openTags(src(VEP), 'Link').filter((t) => t.includes('bookHref'));
    if (book.length !== 2) problems.push(`VEP Book links: ${book.length}`);
    for (const t of book) if (classOf(t).includes('shadow-')) problems.push(`VEP Book link shadow: ${classOf(t)}`);

    // The sticky bars share the recipe. Since 2026-12-02 (owner decision) none of them holds the
    // cookie row: it sits at the foot of the page.
    const sticky = sliceFunction(src(SHARED), 'Sticky');
    problems.push(...missing('Sticky', sticky, 'data-chrome="pinned-bar" className={stickyBarClassName}'));
    if (sticky.includes('<CookieControls')) problems.push('Sticky: the cookie row is back in the bar');
    // The storefront has no sticky bar since 2026-12-01 (its only content was the operator's Call button).
    if (src(SF).includes('${stickyBarClassName}')) problems.push(`${SF}: a sticky bar is back`);
    for (const rel of [VEP]) {
      const bar = lits(rel, '${stickyBarClassName}');
      if (bar.length !== 1) problems.push(`${rel}: sticky bar literal count ${bar.length}`);
      for (const s of bar) problems.push(...missing(`${rel} sticky bar`, s, 'lg:hidden'));
      if (bar.length && between(src(rel), '${stickyBarClassName}', '</div>').includes('<CookieControls')) problems.push(`${rel}: the cookie row is back in the bar`);
    }

    // One elevated element per surface: VEP bar below lg, aside card from lg; storefront flat on desktop.
    const aside = lits(VEP, 'hidden lg:block');
    if (aside.length !== 1) problems.push('VEP aside is not hidden below lg');
    for (const [rel, needle] of [[VEP, 'rounded-2xl border border-line bg-surface p-6'], [BROWSE, 'absolute right-0 z-30'], [SHARE, 'relative mt-6 overflow-hidden rounded-2xl']] as const) {
      const el = lits(rel, needle);
      if (el.length !== 1 || !el[0].includes('${elevatedClassName}')) problems.push(`${rel}: the elevated element does not use elevatedClassName`);
    }
    for (const rel of [SF, FLOW, CONF]) if (src(rel).includes('${elevatedClassName}')) problems.push(`${rel}: an elevated card beside the surface's sticky bar or on a flat surface`);

    // Compiled with the real config: the 'page' frame cancels the hairline after it is drawn.
    const { css } = await compileWith(config, ['min-[481px]:border-x', 'min-[481px]:border-line', 'lg:border-0']);
    const drawn = css.indexOf('min-\\[481px\\]\\:border-x');
    const cancelled = css.indexOf('lg\\:border-0');
    if (drawn < 0 || cancelled < 0 || cancelled < drawn) problems.push(`compiled order: border-x at ${drawn}, lg:border-0 at ${cancelled}`);

    // Planted: a gold glow is caught twice (not allowlisted, gold).
    const planted = `x.tsx shadow-[0_0_24px_rgba(${[200, 166, 100].join(',')},.1)]`;
    expect(SHADOW_ALLOWLIST.includes(planted)).toBe(false);
    expect(GOLD_SHADOW_ALLOWLIST.includes(planted)).toBe(false);
    expect(GOLD_SHADOW_ALLOWLIST).toHaveLength(1);
    expect(goldCount(planted)).toBe(1);

    expect(problems).toEqual([]);
  });
});
