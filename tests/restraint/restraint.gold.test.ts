// MP-16 AC1-AC5: gold is punctuation. Source scans over the renter tree (node env, no DOM):
// the census and its budget (AC1), neutral roles (AC2), hover and press (AC3), selected and
// status states (AC4), price and total figures (AC5). Every clause collects its findings into
// one `problems` list, so a red run names each offending site. Fixtures are built from parts
// or from `tone`, never as a literal tone hex.
import { describe, expect, it } from 'vitest';
import { cardShellClassName, datePillClassName, priceClassName, tone } from '../../components/browse/tokens';
import {
  STAT_TILE,
  around,
  between,
  classOf,
  contrast,
  goldByFile,
  goldCount,
  hoverGoldTokens,
  literals,
  missing,
  mix,
  openTags,
  prepare,
  present,
  read,
  renterFiles,
  sliceFunction,
  statTileCount,
} from './restraintScan';

const TOKENS = 'components/browse/tokens.ts';
const CSS = 'app/globals.css';
const SF = 'app/[operatorSlug]/page.tsx';
const BROWSE = 'app/browse/page.tsx';
const SHARE = 'app/share/[operatorSlug]/[vehicleSlug]/page.tsx';
const NOTFOUND = 'app/not-found.tsx';
const BNOTFOUND = 'app/booking/[bookingId]/not-found.tsx';
const CHROME = 'components/drive-exotiq/BookingChrome.tsx';
const VEP = 'components/drive-exotiq/VehicleEntryPage.tsx';
const GALLERY = 'components/drive-exotiq/VehicleGallery.tsx';
const FLOW = 'components/drive-exotiq/BookingFlow.tsx';
const CONF = 'components/drive-exotiq/ConfirmationScreen.tsx';
const ACTIONS = 'components/drive-exotiq/ConfirmationActions.tsx';
const IDV = 'components/drive-exotiq/IdentityVerificationCard.tsx';
const PAYCARD = 'components/drive-exotiq/PaymentCard.tsx';
const SHARED = 'components/drive-exotiq/flow/shared.tsx';
const DATES = 'components/drive-exotiq/flow/DatesStep.tsx';
const DRIVER = 'components/drive-exotiq/flow/DriverStep.tsx';
const REVIEW = 'components/drive-exotiq/flow/ReviewStep.tsx';
const FEE = 'components/drive-exotiq/FeeCard.tsx';
const FEEGROUPS = 'components/drive-exotiq/feeGroups.ts';
const CARD = 'components/browse/ListingCard.tsx';
const FILTERBAR = 'components/browse/FilterBar.tsx';
const FILTERFORM = 'components/browse/FilterForm.tsx';
const EMPTY = 'components/browse/EmptyState.tsx';
const SAVEBTN = 'components/renters/SaveButton.tsx';
const SAVEDLINK = 'components/renters/SavedLink.tsx';
const SAVEDLIST = 'components/renters/SavedList.tsx';
const EMAIL = 'components/renters/EmailCaptureForm.tsx';

/** Prepared source: comments out (and the CSS mirror fence skipped). */
const src = (rel: string): string => prepare(rel, read(rel));
/** Every literal in a file that contains `needle`. */
const lits = (rel: string, needle: string): string[] => literals(src(rel)).filter((s) => s.includes(needle));

/**
 * The Gold budget table (spec), set to the exact post-change counts. Ceilings: no file may
 * exceed its row; every renter file not listed must be zero. The two untouched files (D6) are
 * pinned exactly. The MP-15 tone-mirror fence is skipped (LD2).
 *
 * One row the spec's table omits: ConfirmationScreen keeps 1, the confirmation sheen element
 * itself (MOMENT). Its class name matches the spec's own pattern (the gold-sheen utility, the
 * same name the table counts twice in globals.css), and AC13(b) requires the element exactly
 * once. So the floor is the spec's 43 plus that one: total ceiling 44 (build finding, handoff).
 *
 * MP-26: PayStep is deleted and its one gold figure became the merged Review & Request step's
 * single total, which ReviewStep's row of 3 (switch ON fill, switch focus ring, total) already
 * counts. The ceiling comes down by that one: 43.
 */
export const GOLD_BUDGET: Record<string, number> = {
  [TOKENS]: 9,
  [CSS]: 6,
  // 2026-12-02 (the next-generation look, "Request sent" + a timeline): 1 -> 14. The sheen, the
  // booking pill's gold edge and pulse dot, the demo stage switcher's selected pill (edge + wash,
  // mock only), the "Price details" disclosure label, the trip total and the receipt total, and the
  // timeline: the done line, the done disc and its halo, the current step's ring and centre, "Now".
  [CONF]: 14,
  [DATES]: 7,
  // 2026-12-02: 3 -> 2. The total is ink in the gold checkout look; the Protect switch keeps its ON
  // fill and focus ring. (The price lines' gold comes through gold.tsx's goldText.)
  [REVIEW]: 2,
  // 2026-12-01: DriverStep's two field-focus references moved into gold.tsx (goldFieldClassName); its row is 0.
  [EMAIL]: 2,
  [SHARED]: 1,
  // 2026-12-02 (pay card redesign): 1 -> 4. The total figure, the card's gold edge and gold glow, and
  // the finalizing dot.
  [PAYCARD]: 4,
  // Owner decision 2026-12-02 (design review, in chat: "Apply it everywhere"): gold marks the price, the one action and the chosen days, with no exceptions.
  // 1 -> 2: the phone bar's daily rate is gold like every other price (it was ink).
  [VEP]: 2,
  [GALLERY]: 1,
  // 2026-12-01 (owner decision: the storefront gets the booking flow's gold calendar): the dates
  // button takes the shared focus ring, and the calendar sheet carries the flow calendar's chosen
  // disc, its three wash layers and its day focus ring.
  // 2026-12-02 (Filters & sort): 2 -> 4, the Clear-dates button's focus ring and the active-filter
  // count badge on the Filters & sort button.
  // Same owner decision, same day: 4 -> 3, the count badge is ink.
  [FILTERBAR]: 3,
  'components/browse/RangeCalendar.tsx': 5,
  // 2026-12-01/02 (the gold look shared by the three booking steps): the gold text recipe and the
  // field's focus edge and ring (DriverStep's two, moved here). The gold pill takes ctaClassName.
  'components/drive-exotiq/flow/gold.tsx': 3,
  // 2026-12-02 (laptop layout): the booking rail's trip total, the same gold figure as the phone's pinned bar.
  [FLOW]: 1,
  // 2026-12-02: the verified state's check badge.
  [IDV]: 1,
};
export const GOLD_UNTOUCHED: Record<string, number> = {
  'app/share/[operatorSlug]/[vehicleSlug]/opengraph-image.tsx': 4,
  'app/preview/page.tsx': 4,
};
// 49 -> 69 (2026-12-02): the rows above that the next-generation look raised or added, each named there.
export const GOLD_TOTAL_CEILING = 69;

/** Budget findings for a census map: unlisted files, files over their row, untouched files moved, the total. */
export function goldBudgetProblems(byFile: Record<string, number>): string[] {
  const problems: string[] = [];
  for (const [file, n] of Object.entries(byFile)) {
    if (file in GOLD_UNTOUCHED) continue;
    if (!(file in GOLD_BUDGET)) problems.push(`${file}: ${n} gold reference(s), file is not in the budget (must be 0)`);
    else if (n > GOLD_BUDGET[file]) problems.push(`${file}: ${n} gold reference(s), ceiling ${GOLD_BUDGET[file]}`);
  }
  for (const [file, n] of Object.entries(GOLD_UNTOUCHED)) {
    if ((byFile[file] ?? 0) !== n) problems.push(`${file}: ${byFile[file] ?? 0} gold reference(s), must stay exactly ${n} (untouched, D6)`);
  }
  const total = Object.values(byFile).reduce((a, b) => a + b, 0);
  if (total > GOLD_TOTAL_CEILING) problems.push(`total: ${total} gold references, ceiling ${GOLD_TOTAL_CEILING}`);
  return problems;
}

/**
 * Icon list (AC2e): file, JSX tag, the class every classed occurrence must carry; INHERIT means
 * the icon names no colour of its own and takes its line's neutral text colour.
 * 2026-12-02: ConfirmationScreen's Sparkles and DatesStep's select chevron are gone with their
 * elements (the lock on ConfirmationScreen is the circle-wrapped one below). Icons that now sit in a
 * round well (storefront policies, the booking steps' detail rows, Review's notes) take the well's
 * colour: WELLS pins those. The identity card's verified check is gold by design (its GOLD_BUDGET row).
 */
const INHERIT = '(inherit)';
const ICONS: [string, string, string][] = [
  // 2026-12-02 (owner decision, look options A and B): the car page's ruled sheet and the gallery's
  // title have no icons, so the car page's spec, calendar, pin and shield rows and the gallery's pin
  // row left this list with their elements.
  [ACTIONS, 'CalendarPlus', 'text-muted'],
  [FILTERBAR, 'CalendarDays', 'text-muted'],
  [FILTERBAR, 'SlidersHorizontal', 'text-muted'],
  [FILTERFORM, 'CalendarDays', 'text-muted'],
  [FILTERFORM, 'ChevronDown', 'text-muted'],
  [BROWSE, 'SlidersHorizontal', 'text-muted'],
  [REVIEW, 'LockKeyhole', INHERIT],
  [IDV, 'ShieldCheck', 'text-muted'],
  [SHARED, 'CheckCircle2', 'text-verified'],
];
/** Round icon wells (2026-12-02): file, the well's opening classes, the neutral colour its icon takes. */
const WELLS: [string, string, string][] = [
  [SF, 'grid h-10 w-10 shrink-0 place-items-center rounded-full', 'text-muted'],
  ['components/drive-exotiq/flow/gold.tsx', 'grid h-11 w-11 shrink-0 place-items-center rounded-full', 'text-ink'],
  [REVIEW, 'grid h-10 w-10 shrink-0 place-items-center rounded-full', 'text-ink'],
];
/** Circle wrappers (`grid h-14 w-14 …`) whose icon has no class of its own. */
const CIRCLE_FILES = [CONF, EMPTY, SAVEDLIST, NOTFOUND, BNOTFOUND, SF];

/** Findings for one icon: any classed occurrence with gold or without the expected class; none classed at all. */
export function iconProblems(label: string, text: string, tag: string, expected: string): string[] {
  const classed = openTags(text, tag).map(classOf).filter(Boolean);
  if (classed.length === 0) return [`${label} <${tag}>: no classed occurrence`];
  return classed.flatMap((c) => [
    ...(goldCount(c) ? [`${label} <${tag}>: gold in "${c}"`] : []),
    ...(expected === INHERIT
      ? (/(^|\s)text-(?!body|label|micro|title|heading|display)[a-z]/.test(c) ? [`${label} <${tag}>: "${c}" names its own colour`] : [])
      : c.includes(expected) ? [] : [`${label} <${tag}>: "${c}" lacks ${expected}`]),
  ]);
}

const MONEY_BASE = `export function Money({ cents, large = false }: { cents: number; large?: boolean }) {
  // Statement parity (T-7): an amount that will be charged as $1,730.66 must
  // render as $1,730.66 — rounding here meant "Total due" never matched the
  // renter's card statement. Whole dollars keep the clean display.
  const digits = cents % 100 === 0 ? 0 : 2;
  const value = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);
  return <span className={large ? 'text-heading font-medium tabular-nums' : 'tabular-nums'}>{value}</span>;
}`;

describe('MP-16 gold is punctuation (AC1-AC5)', () => {
  it('gold references stay within the per-file budget', () => {
    // The scanner is alive: it reads the tree, finds known references, and counts a planted one.
    expect(renterFiles().length).toBeGreaterThanOrEqual(50);
    const byFile = goldByFile();
    expect(byFile[TOKENS] ?? 0).toBeGreaterThanOrEqual(1);
    expect(byFile[DATES] ?? 0).toBeGreaterThanOrEqual(1);
    expect(goldCount('text-gold')).toBe(1);
    expect(goldCount('hover:border-gold/45')).toBe(1);
    expect(goldCount(`shadow-[0_0_0_1px_var(--tone-gold),0_0_24px_rgba(${[200, 166, 100].join(',')},.10)]`)).toBe(2);
    expect(goldCount(`border:1px solid ${tone.gold}`)).toBe(1);
    // (The spec's pattern would also count the gold-ink CSS var by its hyphen; no renter file uses it outside the fenced mirror.)
    expect(goldCount('text-goldInk bg-goldWash tone.goldInk')).toBe(0);
    expect(goldCount(prepare('x.tsx', 'a /* text-gold */ b {/* bg-gold */} c'))).toBe(0);
    expect(goldCount(prepare('x.css', `/* tone-mirror:begin */ --tone-gold: ${tone.gold}; /* tone-mirror:end */`))).toBe(0);
    // Planted budget violations are named with their counts.
    expect(goldBudgetProblems({ ...GOLD_BUDGET, ...GOLD_UNTOUCHED })).toEqual([]);
    const planted = goldBudgetProblems({ ...GOLD_BUDGET, ...GOLD_UNTOUCHED, 'components/x/Planted.tsx': 2, [TOKENS]: 10 });
    expect(planted).toContain('components/x/Planted.tsx: 2 gold reference(s), file is not in the budget (must be 0)');
    expect(planted).toContain(`${TOKENS}: 10 gold reference(s), ceiling 9`);
    expect(planted).toContain(`total: ${GOLD_TOTAL_CEILING + 3} gold references, ceiling ${GOLD_TOTAL_CEILING}`);
    // Retired 2026-12-02: "the sheen is the only gold on ConfirmationScreen". The Request sent page's
    // timeline and totals are gold by design (its budget row names each); the sheen element itself
    // is still required exactly once (restraint.preserve AC13b).

    expect(goldBudgetProblems(byFile)).toEqual([]);
  });

  it('chips eyebrows stat figures progress and icons carry no gold', () => {
    const problems: string[] = [];

    // (a) no class string that interpolates the eyebrow or micro-label recipe also carries gold.
    for (const rel of renterFiles()) {
      for (const s of literals(src(rel))) {
        if ((s.includes('${eyebrowClassName}') || s.includes('${microLabelClassName}')) && goldCount(s)) problems.push(`(a) ${rel}: "${s}"`);
      }
    }

    // (b) Verified is the only coloured chip on a card. (Retired 2026-12-02: the min-rental chip's
    // pin. The chip left the photo; a minimum is stated on the car page and enforced at the dates step.)
    if (lits(CARD, 'absolute left-3 top-3').length !== 0) problems.push('(b) a chip is back in the photo\'s top-left corner: re-pin it ink on line2');
    const verified = lits(CARD, 'border-verified/35');
    if (verified.length !== 1 || !verified[0].includes('text-verified')) problems.push('(b) the Verified chip lost text-verified');

    // (c) stat figures are ink, never tiles: the vehicle page's phone facts ("Booking preview",
    // renamed "Rental details" on 2026-12-02). The storefront About card and its figures are gone
    // with the cars-first storefront (no About or Why column), so they have no pin left.
    if (/function AboutCard\b/.test(src(SF))) problems.push('(c) the storefront About card is back: re-pin its figures ink');
    // 2026-12-02, later (look option B): the facts are one ruled sheet; same rule, new anchors.
    const preview = between(src(VEP), 'aria-label="Rental details"', '</section>');
    const previewFigures = literals(preview).filter((s) => s.includes('font-medium leading-none'));
    // 2026-12-02 (owner decision: the daily rate once per screen): the Per-day figure left this card, and
    // what remains (minimum stay, drivers) is two plain rows, so there are no stat figures here at all.
    if (previewFigures.length !== 0) problems.push(`(c) Rental details: ${previewFigures.length} figure literals, expected 0`);
    if (goldCount(preview)) problems.push('(c) Rental details carries gold');
    for (const s of previewFigures) if (!s.includes('text-ink') || goldCount(s)) problems.push(`(c) Rental details figure: "${s}"`);
    problems.push(...present('(c) Rental details', preview, 'bg-surface2'));
    // ...and no stat tile is left anywhere in the renter tree.
    const tiles = statTileCount();
    if (tiles !== 0) problems.push(`(c) ${tiles} stat tile(s) left (${STAT_TILE})`);

    // (d) FlowProgress (MP-17): the flow's named three-step progress is neutral: ink and line, never gold.
    const progress = sliceFunction(src(CHROME), 'FlowProgress');
    if (goldCount(progress)) problems.push('(d) FlowProgress carries gold');
    problems.push(...missing('(d) FlowProgress', progress, 'bg-ink', 'bg-line'));

    // (e) icons in the Icon list, and the circle wrappers of icons with no class of their own.
    for (const [rel, tag, expected] of ICONS) problems.push(...iconProblems(`(e) ${rel}`, src(rel), tag, expected));
    for (const [rel, needle, colour] of WELLS) {
      const wells = lits(rel, needle);
      if (wells.length === 0) problems.push(`(e) ${rel}: no icon well "${needle}"`);
      for (const s of wells) problems.push(...missing(`(e) ${rel} icon well`, s, colour), ...(goldCount(s) ? [`(e) ${rel} icon well: gold`] : []));
    }
    if (lits(IDV, 'shrink-0 text-gold').length !== 1) problems.push('(e) the identity card\'s verified check is not the one budgeted gold icon');
    for (const rel of CIRCLE_FILES) {
      const circles = lits(rel, 'h-14 w-14');
      if (circles.length === 0) problems.push(`(e) ${rel}: no circle wrapper found`);
      for (const s of circles) if (goldCount(s) || !s.includes('text-muted')) problems.push(`(e) ${rel} circle: "${s}"`);
    }
    for (const s of lits(CONF, 'h-10 w-10 items-center justify-center rounded-full')) problems.push(...missing('(e) operator avatar', s, 'bg-surface2', 'text-ink'), ...(goldCount(s) ? ['(e) operator avatar: gold'] : []));
    const contact = lits(CONF, 'rounded-full border').filter((s) => /(^|\s)p-2(\s|$)/.test(s));
    if (contact.length !== 2) problems.push(`(e) operator contact buttons: ${contact.length}, expected 2`);
    for (const s of contact) problems.push(...missing('(e) contact button', s, 'border-line2', 'text-muted', 'hover:text-ink'), ...(goldCount(s) ? ['(e) contact button: gold'] : []));

    // Planted: a gold icon and a stat tile are caught by the same functions.
    expect(iconProblems('planted', '<Heart className="text-gold" />', 'Heart', 'text-muted')).toHaveLength(2);
    expect(iconProblems('planted', '<Lock className="mt-0.5 text-gold" />', 'Lock', INHERIT)).toHaveLength(2);
    expect(iconProblems('planted', '<Lock className="mt-0.5 shrink-0" />', 'Lock', INHERIT)).toEqual([]);
    expect(literals('<div className="rounded-lg bg-surface2 p-3">x</div>').filter((s) => s.includes(STAT_TILE))).toHaveLength(1);

    expect(problems).toEqual([]);
  });

  it('hover and press states name no gold and keep the lift', () => {
    const problems: string[] = [];
    for (const rel of renterFiles()) for (const t of hoverGoldTokens(src(rel))) problems.push(`${rel}: ${t}`);

    // The card keeps its lift, its keyboard ring and one neutral hover shadow.
    problems.push(...missing('cardShellClassName', cardShellClassName, 'hover:border-line2', 'hover:-translate-y-1', 'motion-reduce:hover:translate-y-0', 'has-[a:focus-visible]:ring-gold/70'));
    const shadows = cardShellClassName.split(/\s+/).filter((t) => t.includes('shadow-['));
    if (shadows.length !== 1 || shadows[0] !== 'hover:shadow-[0_18px_40px_-18px_rgba(0,0,0,.75)]') problems.push(`cardShellClassName shadow: ${shadows.join(' ')}`);
    problems.push(...missing('datePillClassName', datePillClassName, 'hover:border-faint'));

    // Per site: the neutral hover borders and the ink hover text.
    for (const s of lits(SAVEBTN, 'inline-flex items-center justify-center gap-2 rounded-xl border')) problems.push(...missing('SaveButton pill', s, 'hover:border-line2'));
    const iconBtn = lits(SAVEBTN, 'grid h-9 w-9 place-items-center rounded-full');
    if (iconBtn.length !== 1) problems.push(`SaveButton icon literal count ${iconBtn.length}`);
    // Attempt 2 (review N2): the spec's hover:text-ink on these two was a no-op (their text is already
    // ink), so it is gone; the border carries the icon button's hover.
    for (const s of iconBtn) problems.push(...missing('SaveButton icon', s, 'border-line2', 'hover:border-faint'), ...present('SaveButton icon', s, 'hover:text-ink'));
    for (const s of lits(SAVEDLINK, 'inline-flex items-center gap-1.5 rounded-full')) problems.push(...missing('SavedLink', s, 'hover:border-line2', 'hover:text-ink'));
    for (const s of lits(SAVEDLIST, 'grid h-9 w-9 shrink-0 place-items-center rounded-full')) problems.push(...missing('SavedList remove', s, 'hover:border-faint', 'hover:text-ink'));
    for (const s of lits(SAVEDLIST, 'block truncate text-title-sm')) problems.push(...missing('SavedList name', s, 'text-ink'), ...present('SavedList name', s, 'hover:text-ink'));
    const pager = lits(BROWSE, 'rounded-lg border border-line px-4 py-2 text-ink');
    if (pager.length !== 2) problems.push(`/browse pager literal count ${pager.length}`);
    for (const s of pager) problems.push(...missing('/browse pager', s, 'hover:border-line2'));
    const face = between(src(FILTERBAR), 'const face =', ';');
    problems.push(...missing('FilterBar face', face, 'active:bg-surface2', 'hover:border-faint', 'hover:text-ink', 'active:scale-[0.97]'));
    for (const s of lits(FILTERBAR, 'flex w-fit cursor-pointer items-center gap-2 rounded-full')) problems.push(...missing('FilterBar Filters & sort pill', s, 'hover:border-faint'));

    // Planted: a gold hover is caught; a gold focus ring is not a hover.
    expect(hoverGoldTokens('hover:border-gold/45 focus-visible:ring-gold/60 active:bg-gold/15 hover:brightness-110')).toEqual(['hover:border-gold/45', 'active:bg-gold/15']);

    expect(problems).toEqual([]);
  });

  it('selected and status states are ink except calendar and protect', () => {
    const problems: string[] = [];

    // Filter chips: ink selection on surface2, focus ring unchanged; pending hairlines ink.
    const face = between(src(FILTERBAR), 'const face =', ';');
    problems.push(...missing('FilterBar face', face, 'peer-checked:border-ink', 'peer-checked:bg-surface2', 'peer-checked:font-semibold', 'peer-focus-visible:ring-gold/60'));
    problems.push(...face.split(/\s+/).filter((t) => t.startsWith('peer-checked:') && goldCount(t)).map((t) => `FilterBar face: ${t}`));
    for (const rel of [FILTERBAR, FILTERFORM]) {
      const pending = lits(rel, 'pointer-events-none absolute -top-2 left-0 h-px w-full');
      if (pending.length !== 1) problems.push(`${rel} pending hairline literal count ${pending.length}`);
      for (const s of pending) problems.push(...missing(`${rel} pending hairline`, s, 'bg-ink', 'motion-reduce:animate-none'), ...(goldCount(s) ? [`${rel} pending hairline: gold`] : []));
    }
    // 2026-12-02: the active-filter count sits on the Filters & sort button as a badge; the button
    // itself selects in ink. The badge was gold for a few hours the same day. Owner decision 2026-12-02 (design review, in chat: "Apply it everywhere"): gold marks the price, the one action and the chosen days, with no exceptions.
    // A count of filters is none of those, so the badge is ink with ground figures.
    const badges = lits(FILTERBAR, 'px-1.5 py-0.5');
    if (badges.length !== 1) problems.push(`FilterBar active-count badge literal count ${badges.length}`);
    for (const s of badges) problems.push(...missing('FilterBar active-count badge', s, 'bg-ink', 'text-ground'), ...(goldCount(s) ? ['FilterBar active-count badge: gold'] : []));
    for (const s of lits(FILTERBAR, 'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border')) problems.push(...missing('FilterBar Filters & sort button', s, "'border-ink bg-surface2 text-ink'"), ...(goldCount(s) ? ['FilterBar Filters & sort button: gold'] : []));

    // Gallery thumbnail: an ink edge, no glow. (2026-12-02: the desktop thumbnail strip marks the
    // shown photo with an ink border class instead of an inline 1.5px ink outline.)
    const thumbs = lits(GALLERY, 'relative h-20 w-32 shrink-0 overflow-hidden rounded-xl border');
    if (thumbs.length !== 1) problems.push(`VehicleGallery thumbnail literal count ${thumbs.length}`);
    for (const thumb of thumbs) {
      problems.push(...missing('VehicleGallery thumbnail', thumb, "'border-ink'"), ...present('VehicleGallery thumbnail', thumb, 'shadow'));
      if (goldCount(thumb)) problems.push('VehicleGallery thumbnail: gold');
    }

    // Hearts: saved is an ink fill, unsaved muted.
    const heart = between(src(SAVEBTN), 'const heart =', '\n');
    problems.push(...missing('SaveButton heart', heart, "'fill-ink text-ink'", "'text-muted'"));
    const linkHeart = openTags(src(SAVEDLINK), 'Heart').map(classOf).join(' ');
    problems.push(...missing('SavedLink heart', linkHeart, "'fill-ink text-ink'", "'text-muted'"));
    if (goldCount(heart) || goldCount(linkHeart)) problems.push('hearts: gold');

    // Checkbox/radio: faint hover, ink checked; the goldInk tick unchanged.
    const css = src(CSS);
    const control = between(css, '.control-radio {', '}');
    problems.push(...missing('.control-check/.control-radio', control, 'hover:border-faint', 'checked:border-ink', 'checked:bg-ink'));
    if (goldCount(control)) problems.push('.control-check/.control-radio: gold');
    problems.push(...missing('.control-check:checked tick', between(css, '.control-check:checked {', '}'), `%23${tone.goldInk.slice(1)}`));

    // Status dots are faint. (The storefront's dot left with its hero, 2026-12-02.)
    if (lits(SF, 'h-1.5 w-1.5 shrink-0 rounded-full').length !== 0) problems.push(`${SF}: a status dot is back: re-pin it faint`);
    for (const [rel, needle] of [[BROWSE, 'h-1.5 w-1.5 shrink-0 rounded-full'], [EMAIL, 'h-1.5 w-1.5 shrink-0 rounded-full'], [DATES, 'h-1.5 w-1.5 -translate-x-1/2']] as const) {
      const dots = lits(rel, needle);
      if (dots.length !== 1) problems.push(`${rel} status dot literal count ${dots.length}`);
      for (const s of dots) problems.push(...missing(`${rel} status dot`, s, 'bg-faint'), ...(goldCount(s) ? [`${rel} status dot: gold`] : []));
    }

    // The booking pill over the car photo and its pulse dot; the share chip dot. 2026-12-02: a live
    // booking's pill has a gold edge and a gold pulse (the Request sent look, CONF budget row); a
    // closed booking's stays neutral. The timeline's current-step centre pulses gold too.
    const reserved = lits(CONF, 'animate-reserve-pop');
    if (reserved.length !== 1) problems.push(`Booking pill literal count ${reserved.length}`);
    for (const s of reserved) problems.push(...missing('Booking pill', s, "'border-line2 bg-panel/80 text-muted'", "'border-gold/40 bg-panel/75 text-ink'", 'backdrop-blur'));
    for (const s of lits(CONF, 'animate-pulse rounded-full')) problems.push(...missing(`${CONF} pulse dot`, s, 'bg-gold'));
    for (const s of lits(SHARE, 'animate-pulse rounded-full')) problems.push(...missing(`${SHARE} pulse dot`, s, 'bg-ink'));

    // ReturnNotice: neutral good tone, warn tone unchanged.
    const notice = sliceFunction(src(CONF), 'ReturnNotice');
    problems.push(...missing('ReturnNotice', notice, 'border-line bg-surface', "'text-ink'", 'border-warn/45 bg-warn/10', "'text-warn'"));
    if (goldCount(notice)) problems.push('ReturnNotice: gold');

    // Action cards: neutral, no tiles, no glow; the countdown pill neutral, urgent warn.
    // 2026-12-02: the pay card is the one action card with a gold edge and glow, and its finalizing
    // dot pulses gold (PAYCARD budget row); the identity card stays neutral, and neither gets a tile.
    problems.push(...present(IDV, src(IDV), 'border-gold', 'bg-goldWash', 'bg-gold/10', 'shadow-['));
    problems.push(...present(PAYCARD, src(PAYCARD), 'bg-goldWash', 'bg-gold/10'));
    const pill = lits(PAYCARD, 'flex shrink-0 items-center gap-1.5 rounded-full');
    if (pill.length !== 1) problems.push(`PaymentCard pill literal count ${pill.length}`);
    for (const s of pill) problems.push(...missing('PaymentCard pill', s, "'bg-warn/15 text-warn'", "'bg-surface2 text-ink'"));
    for (const s of lits(PAYCARD, 'animate-pulse rounded-full')) problems.push(...missing('PaymentCard finalizing dot', s, 'bg-gold'));

    // The two selected states the contract keeps gold.
    const dates = src(DATES);
    // 2026-12-02: the gold look's range wash is 15% (was 10%).
    if ((dates.match(/\bbg-gold\/15\b/g) ?? []).length !== 3) problems.push('DatesStep: the range tint must stay gold (3)');
    if ((dates.match(/\bbg-gold(?![A-Za-z0-9/-])/g) ?? []).length !== 1) problems.push('DatesStep: the selected disc must stay gold (1)');
    if (!/protectionOn \? 'bg-gold' : 'bg-line'/.test(src(REVIEW))) problems.push('ReviewStep: the Protect switch ON must stay gold');

    // Planted: a gold selected chip is caught by the same filter.
    expect('peer-checked:border-gold/70 peer-checked:bg-gold/10'.split(/\s+/).filter((t) => t.startsWith('peer-checked:') && goldCount(t))).toHaveLength(2);

    expect(problems).toEqual([]);
  });

  // Attempt 2, driver-ruled a11y floor (review S1): over a bright photo the icon button's 70% panel
  // backing composites to about #56575B, where a muted heart is 2.79:1, under WCAG 1.4.11's 3:1.
  it('the unsaved heart over a photo keeps 3:1 on the chip backing', () => {
    const problems: string[] = [];
    const heart = between(src(SAVEBTN), 'const heart =', '\n');
    // Over photos (the icon variant) the unsaved heart takes the photo chips' ink; the labelled pill on a solid surface stays muted.
    if (!/saved \? 'fill-ink text-ink' : variant === 'pill' \? 'text-muted' : 'text-ink'/.test(heart)) problems.push(`SaveButton heart: ${heart.trim()}`);
    if (goldCount(heart)) problems.push('SaveButton heart: gold');
    // Its backing is the photo chips' translucent pill (the min-rental chip that shared it left the
    // photo on 2026-12-02; the backing is pinned on the button itself).
    const pill = lits(SAVEBTN, 'grid h-9 w-9 place-items-center rounded-full');
    problems.push(...missing('icon button', pill[0] ?? '', 'border-line2', 'bg-panel/70', 'text-ink', 'backdrop-blur'));
    // Worst case: the 70% panel over pure white (a sky, white paint).
    const backdrop = mix(tone.panel, '#ffffff', 0.7);
    const ink = contrast(tone.ink, backdrop);
    if (ink < 3) problems.push(`ink heart on the backing over white: ${ink.toFixed(2)}`);
    // Planted: a dim heart is caught on the same backdrop (muted was the planted colour until the legibility pass made it bright).
    expect(contrast(tone.dim, backdrop)).toBeLessThan(3);
    expect(problems).toEqual([]);
  });

  it('price and total figures are gold on neutral frames', () => {
    const problems: string[] = [];
    if (priceClassName !== 'shrink-0 text-title-sm font-semibold leading-none tabular-nums text-gold') problems.push(`priceClassName changed: ${priceClassName}`);

    // Vehicle page: aside rate gold; the hero eyebrow faint with only the price span gold.
    const rate = lits(VEP, 'mt-3 flex items-baseline gap-2');
    if (rate.length !== 1 || !rate[0].includes('text-gold')) problems.push('VEP aside rate is not text-gold');
    for (const s of lits(GALLERY, '${eyebrowClassName}')) {
      if (!s.includes('text-faint') || goldCount(s)) problems.push(`VehicleGallery eyebrow: "${s}"`);
    }
    // 2026-12-02 (owner decision: the daily rate once per screen): the title block carries no price. The
    // rate is the aside's on a laptop (above) and the pinned bar's on a phone.
    if (goldCount(src(GALLERY))) problems.push('VehicleGallery: gold is back in the title block or the photo controls');
    if (/dailyRateCents|<Money\b/.test(src(GALLERY))) problems.push('VehicleGallery: a price is back in the title block');

    // The headline totals: gold figure, neutral frame (MP-26: Review & Request carries the flow's one total).
    // 2026-12-02: Review's total row is ink in the gold checkout look (its price lines carry the gold
    // with Protect on, nothing with it off), so only its neutral frame is pinned there; the pay
    // card's total is the card's gold figure.
    const frames: [string, string, RegExp][] = [
      // The pinned bar's total (BarSummary, 2026-12-01): 22px so it fits beside the button on a 320px phone.
      ['BarSummary', sliceFunction(src(SHARED), 'BarSummary'), /<span className="text-title font-semibold text-gold"><Money cents=\{amountCents\} \/><\/span>/],
      ['PaymentCard Total due', around(src(PAYCARD), 'Total due', 200), /className="text-title font-semibold tabular-nums text-gold"><Money cents=\{totalCents\} \/>/],
    ];
    for (const [label, text, figure] of frames) {
      if (!figure.test(text)) problems.push(`${label}: the figure is not text-gold`);
      problems.push(...present(label, text, 'border-gold', 'bg-goldWash', 'tone.goldWash', 'shadow-['));
    }
    const reviewTotal = around(src(REVIEW), 'data-money="total"', 300);
    if (!/<Money cents=\{m\.grandTotalCents\} \/>/.test(reviewTotal)) problems.push('ReviewStep total: the figure is not m.grandTotalCents');
    problems.push(...present('ReviewStep total', reviewTotal, 'border-gold', 'bg-goldWash', 'tone.goldWash', 'shadow-['));
    problems.push(...present('BarSummary', sliceFunction(src(SHARED), 'BarSummary'), 'accent'));

    // Line items, subtotals, receipts, the rail rate and the D5 stat figures stay ink.
    for (const rel of [FEE, FEEGROUPS]) if (goldCount(src(rel))) problems.push(`${rel} (the two-party money card) carries gold`);
    // ConfirmationScreen (2026-12-02): gold beyond the sheen is budgeted (timeline, pill), but of its
    // figures only the two totals (the trip's and the receipt's) are gold; every line stays ink.
    const confFigures = literals(src(CONF)).filter((s) => /(^|\s)tabular-nums(\s|$)/.test(s));
    const goldFigures = confFigures.filter((s) => goldCount(s));
    if (goldFigures.length !== 2) problems.push(`ConfirmationScreen: ${goldFigures.length} gold figure literal(s), expected the 2 totals`);
    for (const s of goldFigures) if (!s.includes('text-title font-semibold')) problems.push(`ConfirmationScreen gold figure is not a total: "${s}"`);
    const rail = between(src(FLOW), 'Daily rate', '</div>');
    if (goldCount(rail) || !rail.includes('text-ink')) problems.push('BookingFlow rail Daily rate is not ink');
    if (goldCount(between(src(VEP), 'aria-label="Rental details"', '</section>'))) problems.push('Rental details (Per day) carries gold');

    // Money's formatting is untouched (statement parity).
    if (sliceFunction(read(CHROME), 'Money').trimEnd() !== MONEY_BASE) problems.push('Money changed');

    expect(problems).toEqual([]);
  });
});
