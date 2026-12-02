// MP-26 AC2-AC6, AC9, AC13, AC14, AC16: the money card on the four money surfaces.
// Surfaces: Review & Request (ReviewStep), the payment link (PaymentCard), the paid receipt
// (ConfirmationScreen with live.paidAt) and the mock charges block (ConfirmationScreen without
// live). Each is rendered with react-dom/server from the source shape it really holds (the quote,
// the PaymentCard props, `live`, the mock cart), and every check is a named function that also
// runs on planted markup, so a red run names the surface and the fixture.
//
// 2026-12-02 (the next-generation look): the two-party card (the operator's group, then Drive
// Exotiq's) stays on Review while Exotiq Protect is on (this suite's flag). With Protect off, and on
// the pay card, the receipt and the demo price details, the charges read Rental, any Exotiq Protect
// charge on its own line, Service fee and Total. tests/fees/moneyCards.ts reads both; the parity
// proof runs over the same fixtures and grid sample on every surface as before.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Fragment, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const svc = vi.hoisted(() => ({ confirmation: null as unknown, cart: null as unknown }));
vi.mock('@/components/analytics/PostHogInit', () => ({
  useCookieConsent: () => ({ ready: false, visibility: 'hidden', choice: { analytics: false, marketing: false }, gpc: false, choose() {}, activeDetails: null, setActiveDetails() {} }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {} }),
  usePathname: () => '/',
  notFound: () => { throw new Error('notFound'); },
}));
// The confirmation reads its booking through the service; the mock "Charges" block builds its own
// cart (always Protect ON), so the OFF fixture overrides createBookingCart (locate sharpening 5).
vi.mock('@/domain/booking/service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/domain/booking/service')>();
  return {
    ...actual,
    getBookingConfirmation: async () => svc.confirmation,
    createBookingCart: (o: Parameters<typeof actual.createBookingCart>[0]) => (svc.cart as ReturnType<typeof actual.createBookingCart> | null) ?? actual.createBookingCart(o),
  };
});

import { BookingChrome } from '@/components/drive-exotiq/BookingChrome';
import { ConfirmationScreen } from '@/components/drive-exotiq/ConfirmationScreen';
import { PaymentCard } from '@/components/drive-exotiq/PaymentCard';
import { ReviewStep } from '@/components/drive-exotiq/flow/ReviewStep';
import { CONSENT_TEXT } from '@/domain/renters/consentText';
import { stripComments } from '../design/lib/scan.mjs';
import { goldCount, isBox, literals, prepare } from '../restraint/restraintScan';
import {
  ACCESS_TOKEN,
  BOOKING_REF,
  type Case,
  type El,
  NOW_ISO,
  OLD_STRINGS,
  OPERATOR,
  OPERATOR_HEADER,
  OPERATOR_NAME,
  VEHICLE,
  assertCanary,
  byAttr,
  byId,
  classes,
  confirmationOf,
  contains,
  elements,
  fixture,
  fixtures,
  foldInputOf,
  grid,
  liveOf,
  makeCase,
  mockCase,
  moneyText,
  norm,
  orderOf,
  outer,
  parseHtml,
  parseMoney,
  paymentPropsOf,
  quoteOf,
  reviewCartOf,
  sample64,
  textOf,
} from './fixtures';
import { REPO, readGolden, switchBlock, switchBlockEl } from './goldens';
import { type Layout, type Surface, amountOf, amountTextOf, expectedSimple, parityProblems, readCard, rowsOf, totalOf } from './moneyCards';
import { FIXTURE_STATES } from '../../scripts/fee-matrix.mjs';

export { parityProblems };

const EVIDENCE = process.env.MP26_EVIDENCE_DIR ?? '';
const CSS = process.env.MP26_CSS ?? '';
const BASE = process.env.MP26_BASE_REF ?? '';
const noop = () => {};
const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8');
const FEECARD = 'components/drive-exotiq/FeeCard.tsx';
const FEEGROUPS = 'components/drive-exotiq/feeGroups.ts';
const REVIEW = 'components/drive-exotiq/flow/ReviewStep.tsx';
const PAYCARD = 'components/drive-exotiq/PaymentCard.tsx';
const CHARGELINES = 'components/drive-exotiq/ChargeLines.tsx';
const CONF = 'components/drive-exotiq/ConfirmationScreen.tsx';
// ReviewStep's props change in this ticket: a loose type keeps the base and the change compiling.
const Review = ReviewStep as unknown as ComponentType<Record<string, unknown>>;

type Card = typeof import('@/components/drive-exotiq/FeeCard');
type Fold = typeof import('@/components/drive-exotiq/feeGroups');
async function card(): Promise<Card | null> { try { return await import('@/components/drive-exotiq/FeeCard'); } catch { return null; } }
async function fold(): Promise<Fold | null> { try { return await import('@/components/drive-exotiq/feeGroups'); } catch { return null; } }

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW_ISO));
  vi.stubEnv('NEXT_PUBLIC_EXOTIQ_RENT_DATA_MODE', 'mock');
  vi.stubEnv('NEXT_PUBLIC_PROTECT_ENABLED', 'true');
});
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_RENTER_CAPTURE', 'on');
  svc.confirmation = null;
  svc.cart = null;
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// ---- the four surfaces ----------------------------------------------------------------------------

const SURFACES: Surface[] = ['review', 'payment', 'paid', 'mock'];
const NAME: Record<Surface, string> = { review: 'Review & Request', payment: 'payment link', paid: 'paid receipt', mock: 'mock charges' };

/** The mock block can show only what its cart holds (tax 0, no state fee, no processing). */
const mockShape = (c: Case): Case => makeCase({ id: `${c.id}~mock`, days: c.days, dailyRateCents: c.dailyRateCents, taxPct: 0, stateDaily: 0, processingFeeCents: 0, protect: c.protect });
/** The cases a surface is checked on: the eight fixtures (the mock surface has its own two). */
const casesFor = (s: Surface): Case[] => (s === 'mock' ? [mockCase(true), mockCase(false)] : fixtures());

async function render(s: Surface, c: Case, extra: Record<string, unknown> = {}): Promise<string> {
  if (s === 'review') return renderToStaticMarkup(<Review cart={reviewCartOf(c)} goTo={noop} onRequest={noop} quote={quoteOf(c)} onProtectionChange={noop} onMarketingConsentChange={noop} {...extra} />);
  if (s === 'payment') return renderToStaticMarkup(<PaymentCard {...paymentPropsOf(c)} {...extra} />);
  if (s === 'paid') {
    svc.confirmation = confirmationOf(c, 'paid');
    svc.cart = null;
    return renderToStaticMarkup(await ConfirmationScreen({ bookingRef: BOOKING_REF, accessToken: ACCESS_TOKEN }));
  }
  svc.confirmation = { bookingRef: 'BK-01001', team: OPERATOR, vehicle: VEHICLE };
  // MOCK-P1 is the page's own default cart (premium); everything else overrides it.
  svc.cart = c.id === 'MOCK-P1' ? null : reviewCartOf(c);
  return renderToStaticMarkup(await ConfirmationScreen({ bookingRef: 'BK-01001' }));
}
/** Review with Exotiq Protect off, as production runs it (the simple card); the suite's flag comes back after. */
async function renderOff(c: Case, extra: Record<string, unknown> = {}): Promise<string> {
  vi.stubEnv('NEXT_PUBLIC_PROTECT_ENABLED', undefined);
  try {
    return await render('review', c, extra);
  } finally {
    vi.stubEnv('NEXT_PUBLIC_PROTECT_ENABLED', 'true');
  }
}
/**
 * With Protect off a cart is always declined: these are the cases Review can show then. The grid
 * sample takes every 34th case from index 0, which lands on Protect-on cases only (Protect is the
 * grid's innermost choice); its declined twins (every 34th from index 1) stand in for it here.
 */
const declinedCases = (): Case[] => [...fixtures().filter((c) => !c.protect), ...grid().filter((_, i) => i % 34 === 1)];

// ---- reading the card: tests/fees/moneyCards.ts (shared with tests/protect) -------------------------

// ---- statements ----------------------------------------------------------------------------------

/** The card-statement sentence each surface shows. EXOTIQ RENT is the statement name: leave it as it is. */
export function statementOf(s: Surface, c: Pick<Case, 'protectionTotalCents'>, protectOn = true): string {
  const andProtection = c.protectionTotalCents > 0 ? ' and protection' : '';
  if (s === 'review') return protectOn ? `Two charges: ${OPERATOR_NAME}, and EXOTIQ RENT for Trip fees and protection.` : `Your card shows two charges: ${OPERATOR_NAME} for the rental and EXOTIQ RENT for the service fee.`;
  if (s === 'payment') return `Your card shows two charges: ${OPERATOR_NAME} for the rental and EXOTIQ RENT for the service fee${andProtection}.`;
  if (s === 'paid') return `On your statement: ${OPERATOR_NAME} for the rental and EXOTIQ RENT for the service fee${andProtection}.`;
  return `Your card shows two charges once you pay: ${OPERATOR_NAME} for the rental and EXOTIQ RENT for the service fee${andProtection}.`;
}
const paragraphs = (root: El) => elements(root).filter((e) => e.tag === 'p').map((e) => norm(textOf(e)));

// ---- AC3: structure ------------------------------------------------------------------------------

/** Which card a surface wears (2026-12-02): the two charges side by side only on Review while Protect is on. */
export const layoutFor = (s: Surface, protectOn = true): Layout => (s === 'review' && protectOn ? 'two-party' : 'simple');
/** A group's accessible name: its aria-label, or the text of the element its aria-labelledby names. */
const groupName = (root: El, g: El): string | undefined => g.attrs['aria-label'] ?? (g.attrs['aria-labelledby'] ? norm(textOf(byId(root, g.attrs['aria-labelledby']) ?? g)) : undefined);
/** Drive Exotiq's visible group header; its statement name (EXOTIQ RENT) is said in the statement sentence under the card. */
const EXOTIQ_VISIBLE = 'Drive Exotiq · charged separately';

export function structureProblems(label: string, html: string, c: Case, s: Surface, protectOn = true, operatorName = OPERATOR_NAME): string[] {
  const r = readCard(html, label);
  if (!r.card) return r.problems;
  const p: string[] = [...r.problems];
  const want = layoutFor(s, protectOn);
  if (r.layout !== want) return [...p, `${label}: a ${r.layout} card, expected ${want}`];
  if (want === 'two-party' && r.op && r.ex) {
    const groups = elements(r.card).filter((e) => e.attrs.role === 'group');
    if (groups.length !== 2 || groups[0] !== r.op || groups[1] !== r.ex) p.push(`${label}: groups ${groups.map((g) => g.attrs['data-money'] ?? '?').join(',')}`);
    for (const [g, visible, accessible] of [[r.op, OPERATOR_HEADER(operatorName), `${operatorName}, charged by the operator`], [r.ex, EXOTIQ_VISIBLE, 'Drive Exotiq, charged separately']] as const) {
      const name = groupName(r.root, g);
      if (!name) p.push(`${label}: ${g.attrs['data-money']} has no label`);
      else if (name !== accessible) p.push(`${label}: ${g.attrs['data-money']} is named "${name}"`);
      const head = g.children.find((x): x is El => typeof x !== 'string');
      if (!head || norm(textOf(head)) !== visible) p.push(`${label}: ${g.attrs['data-money']} header "${head ? norm(textOf(head)) : ''}"`);
    }
    const opLines = ['rental', ...(c.taxCents > 0 ? ['operator-tax'] : [])];
    const exLines = [...(c.protectionTotalCents > 0 ? ['protect'] : []), 'trip-fees', ...(c.processingFeeCents > 0 ? ['processing'] : [])];
    // A subtotal closes a group of more than one line; a group of one line is its own subtotal.
    const wantOp = [...opLines, ...(opLines.length > 1 ? ['subtotal'] : [])];
    const wantEx = [...exLines, ...(exLines.length > 1 ? ['subtotal'] : [])];
    const opKeys = rowsOf(r.op).map((x) => x.attrs['data-money-line']);
    const exKeys = rowsOf(r.ex).map((x) => x.attrs['data-money-line']);
    if (JSON.stringify(opKeys) !== JSON.stringify(wantOp)) p.push(`${label}: operator rows ${opKeys.join(',')}`);
    if (JSON.stringify(exKeys) !== JSON.stringify(wantEx)) p.push(`${label}: Drive Exotiq rows ${exKeys.join(',')}`);
    const opAmounts = rowsOf(r.op).map(amountOf);
    for (const v of rowsOf(r.ex).map(amountOf)) if (opAmounts.includes(v)) p.push(`${label}: Drive Exotiq amount ${v} inside the operator group`);
    if (norm(textOf(r.op)).includes('Exotiq Protect')) p.push(`${label}: Exotiq Protect inside the operator group`);
  } else if (want === 'simple') {
    const keys = rowsOf(r.card).map((x) => x.attrs['data-money-line']);
    const wantKeys = expectedSimple(c, s).map((x) => x.line);
    if (JSON.stringify(keys) !== JSON.stringify(wantKeys)) p.push(`${label}: rows ${keys.join(',')}, expected ${wantKeys.join(',')}`);
  }
  // The statement sentence names both charges, Drive Exotiq's by its statement name.
  const statement = statementOf(s, c, protectOn);
  if (!paragraphs(r.root).includes(statement)) p.push(`${label}: no statement sentence "${statement}"`);
  // "Exotiq total" was a row LABEL (PayStep's subtotal row, the mock block's): matched as an element's whole text.
  const text = norm(textOf(r.root));
  for (const old of OLD_STRINGS) {
    if (old === 'Exotiq total') {
      if (elements(r.root).some((e) => norm(textOf(e)) === old)) p.push(`${label}: old label "${old}"`);
    } else if (text.includes(old) || html.includes(old)) p.push(`${label}: old string "${old}"`);
  }
  return p;
}

// ---- AC4: the disclosure -------------------------------------------------------------------------

/**
 * A fee that folds parts shows them behind a real button: Trip fees on the two-party card, the
 * Service fee on Review's one-list card (2026-12-02). The pay card, the receipt and the demo price
 * details show the Service fee as one line, the Terms' "separate line item", with no disclosure.
 */
type Disclosure = { open: boolean; percent: boolean; stateFee: number; stateLabel?: string; kind?: 'trip-fees' | 'service-fee'; processing?: number };
/** A display utility on a region would beat `hidden`. */
const DISPLAY = /^(?:[a-z0-9[\]-]+:)*(?:block|flex|grid|inline|inline-block|inline-flex|inline-grid|table|contents|flow-root|list-item)$/;
export function disclosureProblems(label: string, html: string, o: Disclosure): string[] {
  const kind = o.kind ?? 'trip-fees';
  const [toggleKey, regionKey, lineKey, name] = kind === 'trip-fees' ? ['trip-fees-toggle', 'trip-fees-detail', 'trip-fees', 'Trip fees'] : ['service-fee-toggle', 'service-fee-parts', 'service-fee', 'Service fee'];
  const root = parseHtml(html);
  const p: string[] = [];
  const ids = elements(root).map((e) => e.attrs.id).filter(Boolean);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) p.push(`${label}: duplicate ids ${dupes.join(',')}`);
  const cards = byAttr(root, 'data-money', 'card');
  if (!cards.length) p.push(`${label}: no money card`);
  for (const cardEl of cards) {
    if (elements(cardEl).some((e) => 'title' in e.attrs)) p.push(`${label}: a title attribute in the card`);
    const toggles = byAttr(cardEl, 'data-money', toggleKey);
    if (toggles.length !== 1) { p.push(`${label}: ${toggles.length} ${lineKey} toggles`); continue; }
    const [t] = toggles;
    if (t.tag !== 'button' || t.attrs.type !== 'button') p.push(`${label}: the toggle is <${t.tag} type=${t.attrs.type}>`);
    if (norm(textOf(t)) !== name) p.push(`${label}: toggle text "${norm(textOf(t))}"`);
    const icon = elements(t).find((e) => e.tag === 'svg');
    if (!icon || icon.attrs['aria-hidden'] !== 'true') p.push(`${label}: the toggle has no aria-hidden icon`);
    if (t.attrs['aria-expanded'] !== String(o.open)) p.push(`${label}: aria-expanded ${t.attrs['aria-expanded']}, expected ${o.open}`);
    const target = t.attrs['aria-controls'];
    const region = target ? byId(root, target) : undefined;
    if (!target) { p.push(`${label}: the toggle has no aria-controls`); continue; }
    if (!region) { p.push(`${label}: aria-controls "${target}" points at no element`); continue; }
    if (region.attrs['data-money'] !== regionKey || !contains(cardEl, region)) p.push(`${label}: aria-controls points outside this card's detail`);
    if (('hidden' in region.attrs) === o.open) p.push(`${label}: region ${o.open ? 'hidden while open' : 'visible while collapsed'}`);
    // Trip fees' region carries no class at all (MP-26); the parts region's own classes hold no display utility.
    if (kind === 'trip-fees' && region.attrs.class) p.push(`${label}: the region carries classes "${region.attrs.class}" (a display utility beats hidden)`);
    if (kind === 'service-fee') for (const k of classes(region)) if (DISPLAY.test(k)) p.push(`${label}: the region carries the display utility "${k}" (it beats hidden)`);
    const rows = byAttr(region, 'data-money-line');
    const keys = rows.map((x) => x.attrs['data-money-line']);
    const want = ['platform-fee', ...(o.stateFee > 0 ? ['state-fee'] : []), ...(kind === 'service-fee' && (o.processing ?? 0) > 0 ? ['processing'] : [])];
    if (JSON.stringify(keys) !== JSON.stringify(want)) p.push(`${label}: detail rows ${keys.join(',')}`);
    const platform = rows.find((x) => x.attrs['data-money-line'] === 'platform-fee');
    if (platform && !norm(textOf(platform)).startsWith('Platform fee')) p.push(`${label}: platform row "${norm(textOf(platform))}"`);
    if (platform && norm(textOf(platform)).includes('10% of the rental') !== o.percent) p.push(`${label}: platform percent ${o.percent ? 'missing' : 'guessed'}`);
    if (!o.percent && norm(textOf(region)).includes('%')) p.push(`${label}: a percent in the live detail`);
    const state = rows.find((x) => x.attrs['data-money-line'] === 'state-fee');
    if (state && !norm(textOf(state)).startsWith(o.stateLabel ?? 'State rental fee')) p.push(`${label}: state row "${norm(textOf(state))}"`);
    const detailSum = rows.reduce((a, x) => a + (parseMoney(textOf(elements(x).find((e) => classes(e).includes('tabular-nums')) ?? x)) || 0), 0);
    const lineRow = byAttr(cardEl, 'data-money-line', lineKey)[0];
    if (!lineRow || amountOf(lineRow) !== detailSum) p.push(`${label}: detail sums ${detailSum}, ${name} ${lineRow ? amountOf(lineRow) : '?'}`);
  }
  return p;
}
/** A card that shows its fee as one line has no disclosure at all (nothing half-hidden on a receipt). */
const noDisclosureProblems = (label: string, html: string): string[] => {
  const root = parseHtml(html);
  const p: string[] = [];
  for (const key of ['trip-fees-toggle', 'trip-fees-detail', 'service-fee-toggle', 'service-fee-parts']) if (byAttr(root, 'data-money', key).length) p.push(`${label}: a ${key}`);
  for (const cardEl of byAttr(root, 'data-money', 'card')) if (elements(cardEl).some((e) => 'title' in e.attrs)) p.push(`${label}: a title attribute in the card`);
  return p;
};
/** Hover-only reveals in a source file (AC4: nothing reveals on hover). */
export const hoverReveals = (text: string) => text.split(/[\s'"`{}]+/).filter((t) => /(^|:)(group-|peer-)?hover:(block|flex|grid|inline|visible|opacity-100|h-auto|max-h-|not-sr-only)/.test(t));

// ---- AC5: Protect --------------------------------------------------------------------------------

export function protectProblems(label: string, html: string, c: Case, golden?: string): string[] {
  const r = readCard(html, label);
  if (!r.card || r.problems.length) return r.problems;
  const p: string[] = [];
  if (r.layout === 'two-party' && r.op && r.ex) {
    const protect = rowsOf(r.ex).filter((x) => x.attrs['data-money-line'] === 'protect');
    const trip = rowsOf(r.ex).find((x) => x.attrs['data-money-line'] === 'trip-fees');
    if (trip && amountOf(trip) !== c.platformFeeCents + c.stateFeeCents) p.push(`${label}: Trip fees ${amountOf(trip)} != platform + state ${c.platformFeeCents + c.stateFeeCents}`);
    if (c.protect) {
      if (protect.length !== 1 || amountOf(protect[0]) !== c.protectionTotalCents) p.push(`${label}: Protect row ${protect.length ? amountOf(protect[0]) : 'missing'}`);
    } else {
      if (protect.length) p.push(`${label}: a Protect row under a declined cart`);
      if (norm(textOf(r.ex)).includes('Exotiq Protect')) p.push(`${label}: "Exotiq Protect" inside the Drive Exotiq group`);
      if (/\$0(?:\.00)?(?![\d.,])/.test(norm(textOf(r.ex)))) p.push(`${label}: a $0 figure in the Drive Exotiq group`);
    }
    if (golden !== undefined) {
      const sw = switchBlockEl(r.root);
      if (!sw) p.push(`${label}: no Protect switch`);
      else {
        if (outer(html, sw) !== golden) p.push(`${label}: the switch differs from the base golden`);
        if (!(orderOf(r.root, r.op) < orderOf(r.root, sw) && orderOf(r.root, sw) < orderOf(r.root, r.ex)) || contains(r.op, sw) || contains(r.ex, sw)) p.push(`${label}: the switch is not between the two groups`);
        if (!contains(r.card, sw)) p.push(`${label}: the switch is outside the card`);
      }
    }
    return p;
  }
  // One list: Exotiq Protect is an optional product, never inside the Service fee (Terms 8.1). A
  // booking that carries a Protect charge shows it on its own line; a declined one shows no trace.
  const rows = rowsOf(r.card);
  const protect = rows.filter((x) => x.attrs['data-money-line'] === 'protect');
  const fee = rows.find((x) => x.attrs['data-money-line'] === 'service-fee');
  const serviceFee = c.platformFeeCents + c.stateFeeCents + c.processingFeeCents;
  if (!fee || amountOf(fee) !== serviceFee) p.push(`${label}: Service fee ${fee ? amountOf(fee) : 'missing'} != platform + state + processing ${serviceFee}`);
  if (c.protectionTotalCents > 0) {
    const name = protect[0]?.children.find((x): x is El => typeof x !== 'string');
    if (protect.length !== 1 || amountOf(protect[0]) !== c.protectionTotalCents) p.push(`${label}: Protect row ${protect.length ? amountOf(protect[0]) : 'missing'}`);
    else if (!name || norm(textOf(name)) !== 'Exotiq Protect') p.push(`${label}: the Protect row reads "${name ? norm(textOf(name)) : ''}"`);
  } else {
    if (protect.length) p.push(`${label}: a Protect row under a declined booking`);
    if (norm(textOf(r.card)).includes('Exotiq Protect')) p.push(`${label}: "Exotiq Protect" on a declined card`);
    if (/\$0(?:\.00)?(?![\d.,])/.test(norm(textOf(r.card)))) p.push(`${label}: a $0 figure on the card`);
  }
  if (switchBlockEl(r.root)) p.push(`${label}: a Protect switch on a one-list card`);
  return p;
}

// ---- AC6: hierarchy and restraint ---------------------------------------------------------------

/**
 * Two-party card: each group opens on its header, the headers carry no gold, the groups are set
 * apart by spacing and neither is a box. Retired 2026-12-02: "the name is font-semibold text-ink, the
 * descriptor muted, the Drive Exotiq group set off by a hairline", the TwoPartyBreakdown header; the
 * gold look's GoldBreakdown heads each group with one muted label line. One-list card: the lines
 * carry no gold and no box (the total is the card's one gold figure, MP-16).
 */
export function hierarchyProblems(label: string, html: string): string[] {
  const r = readCard(html, label);
  if (!r.card || r.problems.length) return r.problems;
  const p: string[] = [];
  if (r.layout === 'two-party' && r.op && r.ex) {
    for (const g of [r.op, r.ex]) {
      const head = g.children.find((x): x is El => typeof x !== 'string');
      if (!head || 'data-money-line' in head.attrs) p.push(`${label}: ${g.attrs['data-money']} does not open on a header`);
      else if (goldCount(outer(html, head))) p.push(`${label}: gold in a header`);
      if (isBox(g.attrs.class ?? '')) p.push(`${label}: ${g.attrs['data-money']} is a box`);
    }
    const parent = r.op.parent;
    if (!parent || parent !== r.ex.parent || !classes(parent).some((k) => /^space-y-(?:[4-9]|1\d)$/.test(k))) p.push(`${label}: the two groups are not set apart by spacing ("${parent?.attrs.class}")`);
    return p;
  }
  for (const row of rowsOf(r.card)) {
    if (goldCount(outer(html, row))) p.push(`${label}: gold on the ${row.attrs['data-money-line']} line`);
    if (isBox(row.attrs.class ?? '')) p.push(`${label}: the ${row.attrs['data-money-line']} line is a box`);
  }
  return p;
}
const NAMED_STEPS = new Set(['micro', 'label', 'body-sm', 'body', 'body-lg', 'title-sm', 'title', 'heading', 'display', 'display-lg', 'display-xl']);
export function sourceRestraintProblems(rel: string, text: string): string[] {
  const p: string[] = [];
  const prepared = prepare(rel, text);
  if (goldCount(prepared)) p.push(`${rel}: ${goldCount(prepared)} gold reference(s)`);
  const boxes = literals(prepared).filter(isBox);
  if (boxes.length) p.push(`${rel}: box ${boxes.map((b) => `"${b}"`).join(', ')}`);
  if (/#[0-9a-fA-F]{3,8}\b/.test(prepared)) p.push(`${rel}: a hex colour`);
  if (prepared.includes('rgba(')) p.push(`${rel}: an rgba() colour`);
  if (prepared.includes('shadow-[')) p.push(`${rel}: a shadow`);
  for (const t of prepared.split(/[\s'"`{}]+/)) {
    const m = /(?:^|:)text-(xs|sm|base|lg|xl|[2-9]xl|\[[^\]]+\])$/.exec(t);
    if (m) p.push(`${rel}: off-scale size ${t}`);
    const step = /(?:^|:)text-(micro|label|body-sm|body-lg|body|title-sm|title|heading|display-xl|display-lg|display)$/.exec(t);
    if (step && !NAMED_STEPS.has(step[1])) p.push(`${rel}: size ${t}`);
  }
  for (const t of hoverReveals(prepared)) p.push(`${rel}: hover reveal ${t}`);
  return p;
}

// ---- AC9: the merged step ------------------------------------------------------------------------

// Amended AC9: the deposit tail no longer implies a payment today, and the statement descriptor is EXOTIQ RENT (no dot).
const REMOVED = ['Proceed to payment', 'Total due today', 'Reserve your dates.', 'Review your details before payment.', 'Free cancellation up to 72 hours before pickup.', 'Separate from the total you pay Exotiq today.', 'EXOTIQ.RENT'];
const stickyOf = (root: El) => byAttr(root, 'data-chrome', 'pinned-bar')[0];
const findText = (root: El, tag: string, text: string) => elements(root).find((e) => e.tag === tag && norm(textOf(e)) === text);
const STATEMENT = `Two charges: ${OPERATOR_NAME}, and EXOTIQ RENT for Trip fees and protection.`;
/**
 * The notes under the card (2026-12-02, owner: "too many words"): a heading and one line each, the
 * full wording one tap away. Nothing is removed: nothing is charged before the emailed link, the
 * deposit is not part of the total, and the cancellation schedule the Terms promise is shown.
 */
const NOTES: [string, string][] = [
  ['Nothing is charged yet', 'You pay from a secure link once your request is approved.'],
  ['Deposit at pickup', 'Not part of this total. The rental company sets the amount.'],
  ['Cancellation & coverage', 'Free until 72 hours before pickup.'],
];
const DEPOSIT_DETAIL = `${OPERATOR_NAME} collects a refundable damage deposit at pickup. The amount and accepted payment methods vary by rental company.`;
const CANCEL_DETAIL = 'Free cancellation until 72 hours before your scheduled pickup, with everything refunded in full. Within 72 hours of pickup, the booking total is non-refundable.';
/** A step's eyebrow: the element right before its h1 (StepHeader and the gold header alike). */
const eyebrowOf = (root: El): El | undefined => {
  const h1 = elements(root).find((e) => e.tag === 'h1');
  const sibs = h1?.parent?.children.filter((x): x is El => typeof x !== 'string') ?? [];
  const at = h1 ? sibs.indexOf(h1) : -1;
  return at > 0 ? sibs[at - 1] : undefined;
};

export function mergedOrderProblems(html: string): string[] {
  // One tree for every anchor: element positions are only comparable within one parse.
  const r = readCard(html, 'merged');
  const root = r.root;
  const p: string[] = [];
  const sticky = stickyOf(root);
  const buttons = sticky ? elements(sticky).filter((e) => e.tag === 'button') : [];
  const eyebrow = eyebrowOf(root);
  const h1 = elements(root).find((e) => e.tag === 'h1');
  const note = (title: string) => elements(root).find((e) => e.tag === 'div' && norm(textOf(e)) === title && e.children.every((c) => typeof c === 'string'));
  const anchors: [string, El | undefined][] = [
    ['eyebrow "Step 3 of 3"', eyebrow && norm(textOf(eyebrow)) === 'Step 3 of 3' ? eyebrow : undefined],
    ['h1 "Review your request"', h1 && norm(textOf(h1)) === 'Review your request' ? h1 : undefined],
    // What is being requested (2026-12-01): the car, the trip and where the confirmation goes.
    ['the car', elements(root).find((e) => e.tag === 'div' && norm(textOf(e)) === VEHICLE.name && e.children.every((c) => typeof c === 'string'))],
    ['trip dates', elements(root).find((e) => e.tag === 'div' && norm(textOf(e)) === 'Trip dates')],
    ['confirmation email', byAttr(root, 'data-review', 'email')[0]],
    ['money card', r.card],
    ['price details toggle', byAttr(root, 'data-money', 'details-toggle')[0]],
    ['group-operator', r.op],
    ['Protect switch', switchBlockEl(root)],
    ['group-exotiq', r.ex],
    ['statement line', findText(root, 'p', STATEMENT)],
    ['total "Total"', byAttr(root, 'data-money', 'total').find((e) => norm(textOf(e)).startsWith('Total'))],
    ...NOTES.flatMap(([title, line]): [string, El | undefined][] => [[`note "${title}"`, note(title)], [`note line "${line}"`, findText(root, 'p', line)]]),
    ['terms checkbox', elements(root).find((e) => e.tag === 'label' && norm(textOf(e)) === 'I agree to the Rental Terms & Conditions.')],
    ['MP-14 opt-in', elements(root).find((e) => e.tag === 'label' && norm(textOf(e)) === CONSENT_TEXT.booking.text)],
    ['request error banner', sticky ? elements(sticky).find((e) => classes(e).includes('border-danger/45') && classes(e).includes('bg-danger/10')) : undefined],
    ['"Request this booking"', buttons.find((b) => norm(textOf(b)) === 'Request this booking')],
  ];
  let last = -1;
  for (const [name, el] of anchors) {
    if (!el) { p.push(`missing: ${name}`); continue; }
    const at = orderOf(root, el);
    if (at <= last) p.push(`out of order: ${name}`);
    last = Math.max(last, at);
  }
  // The full wording stays one tap away.
  if (!findText(root, 'p', DEPOSIT_DETAIL)) p.push('missing: the deposit details');
  if (!elements(root).some((e) => e.tag === 'p' && norm(textOf(e)).startsWith(CANCEL_DETAIL))) p.push('missing: the cancellation schedule');
  // Retired 2026-12-02: "the step's one gold figure is the total". In the gold look the price card's
  // line amounts are gold and the total is ink (with Protect off nothing on the card is gold).
  for (const s of REMOVED) if (norm(textOf(root)).includes(s)) p.push(`removed string on the step: ${s}`);
  return p;
}

// ---- AC21: the merged step frozen while the request is in flight ----------------------------------

const switchEl = (root: El) => elements(root).find((e) => e.tag === 'button' && e.attrs.role === 'switch' && e.attrs['aria-label'] === 'Exotiq Protect');
const labelInput = (root: El, text: string) => {
  const label = elements(root).find((e) => e.tag === 'label' && norm(textOf(e)) === text);
  return { label, input: label ? elements(label).find((e) => e.tag === 'input') : undefined };
};
const screenShellOf = (root: El) => elements(root).find((e) => ['min-h-0', 'flex-1', 'overflow-y-auto'].every((k) => classes(e).includes(k)));

/** AC21 markup: the idle step is the shipped step; the in-flight step has its payload controls frozen. */
export function frozenStepProblems(idleHtml: string, flightHtml: string): string[] {
  const p: string[] = [];
  const idle = parseHtml(idleHtml);
  const flight = parseHtml(flightHtml);
  const golden = readGolden('protect-switch-on.html');
  // 1. The switch: disabled in flight with the shipped bytes otherwise; the golden outright when idle.
  const fSwitch = switchEl(flight);
  if (!fSwitch || !('disabled' in fSwitch.attrs)) p.push('flight: the Protect switch is not disabled');
  const fBlock = switchBlockEl(flight);
  if (!fBlock || outer(flightHtml, fBlock).replace(' disabled=""', '') !== golden) p.push('flight: the switch block differs from the base golden beyond disabled');
  const iSwitch = switchEl(idle);
  if (!iSwitch || 'disabled' in iSwitch.attrs) p.push('idle: the Protect switch is disabled');
  const iBlock = switchBlockEl(idle);
  if (!iBlock || outer(idleHtml, iBlock) !== golden) p.push('idle: the switch block differs from the base golden');
  // 2. The MP-14 opt-in: disabled in flight only.
  const fOpt = labelInput(flight, CONSENT_TEXT.booking.text).input;
  const iOpt = labelInput(idle, CONSENT_TEXT.booking.text).input;
  if (!fOpt || !('disabled' in fOpt.attrs)) p.push('flight: the opt-in is not disabled');
  if (!iOpt || 'disabled' in iOpt.attrs) p.push('idle: the opt-in is disabled or missing');
  // 3. The Rental row: no enabled button in flight; the enabled button when idle.
  const fRental = byAttr(flight, 'data-money-line', 'rental')[0];
  if (!fRental || fRental.tag === 'button' || elements(fRental).some((e) => e.tag === 'button' && !('disabled' in e.attrs))) p.push('flight: the rental row is an enabled button');
  const iRental = byAttr(idle, 'data-money-line', 'rental')[0];
  if (!iRental || iRental.tag !== 'button' || 'disabled' in iRental.attrs) p.push('idle: the rental row is not the enabled button');
  // 4. One aria-busy wrapper inside ScreenShell around the payload, not around the sticky footer.
  const busy = elements(flight).filter((e) => e.attrs['aria-busy'] === 'true');
  const shell = screenShellOf(flight);
  const sticky = stickyOf(flight);
  if (busy.length !== 1) p.push(`flight: ${busy.length} aria-busy="true" elements`);
  else {
    const [w] = busy;
    const card = byAttr(flight, 'data-money', 'card')[0];
    const terms = labelInput(flight, 'I agree to the Rental Terms & Conditions.').label;
    const opt = labelInput(flight, CONSENT_TEXT.booking.text).label;
    if (!shell || !contains(shell, w) || shell === w) p.push('flight: the aria-busy wrapper is not inside ScreenShell');
    for (const [name, el] of [['card', card], ['switch', fBlock], ['opt-in', opt], ['terms', terms]] as const) if (!el || !contains(w, el)) p.push(`flight: the aria-busy wrapper does not contain the ${name}`);
    if (sticky && contains(w, sticky)) p.push('flight: the aria-busy wrapper contains the sticky footer');
  }
  if (elements(idle).some((e) => e.attrs['aria-busy'] === 'true')) p.push('idle: aria-busy="true" present');
  // 5. Not payload controls: terms and the Trip-fees disclosure stay operable; the button says so.
  const fTerms = labelInput(flight, 'I agree to the Rental Terms & Conditions.').input;
  if (!fTerms || 'disabled' in fTerms.attrs) p.push('flight: the terms checkbox is disabled');
  const fTrip = byAttr(flight, 'data-money', 'trip-fees-toggle')[0];
  if (!fTrip || 'disabled' in fTrip.attrs) p.push('flight: the Trip-fees toggle is disabled');
  const fButtons = sticky ? elements(sticky).filter((e) => e.tag === 'button') : [];
  const cta = fButtons[fButtons.length - 1];
  if (!cta || norm(textOf(cta)) !== 'Sending request…' || !('disabled' in cta.attrs)) p.push('flight: the request button is not an inert "Sending request…"');
  return p;
}

/** Remove every `whileIdle(requesting, …)` call (balanced parentheses) from a source text. */
function withoutWhileIdle(text: string): string {
  let out = text;
  for (let at = out.indexOf('whileIdle(requesting,'); at >= 0; at = out.indexOf('whileIdle(requesting,')) {
    let depth = 0;
    let i = at + 'whileIdle'.length;
    for (; i < out.length; i++) {
      if (out[i] === '(') depth++;
      else if (out[i] === ')' && --depth === 0) break;
    }
    out = out.slice(0, at) + out.slice(i + 1);
  }
  return out;
}
/** AC21 handlers: ReviewStep wires its three payload handlers only through whileIdle; Back is frozen in BookingFlow (driver ruling). */
export function handlerGuardProblems(reviewSrc: string, flowSrc: string): string[] {
  const p: string[] = [];
  const start = reviewSrc.indexOf('export function ReviewStep(');
  const end = reviewSrc.indexOf('function ProtectSwitch(');
  if (start < 0 || end < 0) return ['ReviewStep or ProtectSwitch not found'];
  const fn = reviewSrc.slice(start, end);
  const bodyAt = fn.indexOf('}) {');
  const body = fn.slice(bodyAt < 0 ? 0 : bodyAt + 4);
  for (const call of ['whileIdle(requesting, onProtectionChange)', 'whileIdle(requesting, onMarketingConsentChange)', 'whileIdle(requesting, () => goTo(1))']) if (!body.includes(call)) p.push(`ReviewStep: missing ${call}`);
  const rest = withoutWhileIdle(body);
  // Allowed bare: the existence guard (`x && …`) and a JSX attribute name (`onProtectionChange={…}`); any value use is flagged.
  for (const m of Array.from(rest.matchAll(/\b(onProtectionChange|onMarketingConsentChange)\b(?!\s*(?:&&|=))/g))) p.push(`ReviewStep: ${m[1]} used outside whileIdle`);
  if (/\bgoTo\b/.test(rest)) p.push('ReviewStep: goTo used outside whileIdle');
  if (!/onRentalClick=\{requesting \? undefined : /.test(body)) p.push('ReviewStep: onRentalClick is not "requesting ? undefined : …"');
  if (!reviewSrc.slice(end).includes("onProtectionChange(protectionOn ? 'decline' : 'premium')")) p.push('ProtectSwitch: lost onProtectionChange(protectionOn ? \'decline\' : \'premium\') (AC5 pin)');
  if (!flowSrc.includes('const back = step > 1 && !reserving ? () => setStep((value) => value - 1) : undefined;')) p.push('BookingFlow: the chrome Back is not frozen while reserving');
  return p;
}

// ---- the tests -----------------------------------------------------------------------------------

describe('MP-26 money card on every surface', () => {
  it('rendered amounts equal the charged cents on every surface', async () => {
    const problems: string[] = [];
    const evidence: { surface: string; case: string; rendered: Record<string, string>; source: Record<string, number> }[] = [];
    let count = 0;
    for (const s of SURFACES) {
      for (const c of casesFor(s)) {
        const html = await render(s, c);
        problems.push(...parityProblems(`${NAME[s]} ${c.id}`, html, c, s));
        count++;
      }
      for (const g of sample64()) {
        const c = s === 'mock' ? mockShape(g) : g;
        const html = await render(s, c);
        problems.push(...parityProblems(`${NAME[s]} ${c.id}`, html, c, s));
        count++;
        if (evidence.length < 8 && s === 'review') {
          const r = readCard(html, '');
          const rows = [...(r.op ? rowsOf(r.op) : []), ...(r.ex ? rowsOf(r.ex) : [])];
          evidence.push({ surface: NAME[s], case: c.id, rendered: Object.fromEntries(rows.map((x, i) => [`${i < (r.op ? rowsOf(r.op).length : 0) ? 'A' : 'B'}:${x.attrs['data-money-line']}`, amountTextOf(x) ?? ''])), source: { operatorTotalCents: c.operatorTotalCents, operatorTaxCents: c.taxCents, platformFeeCents: c.platformFeeCents, protectionTotalCents: c.protectionTotalCents, stateFeeCents: c.stateFeeCents, processingFeeCents: c.processingFeeCents, exotiqTotalCents: c.exotiqTotalCents, grandTotalCents: c.grandTotalCents } });
        }
      }
    }
    // Review as production runs it (Protect off, 2026-12-02 one-list card): every declined fixture
    // and every declined case of the grid sample, the only carts Review can hold with Protect off.
    for (const c of declinedCases()) {
      problems.push(...parityProblems(`${NAME.review} (Protect off) ${c.id}`, await renderOff(c), c, 'review'));
      count++;
    }

    // Planted: each unhappy shape is caught and named, on both cards.
    const fx = fixture('FX-T1S1P1');
    const review = await render('review', fx);
    if (!problems.some((x) => x.startsWith(NAME.review))) {
      expect(parityProblems('review FX-T1S1P1', review, fx, 'review')).toEqual([]);
      expect(parityProblems('review FX-T1S1P1', review.replace('$1,223.37', '$1,223.38'), fx, 'review').join()).toContain('review FX-T1S1P1: Drive Exotiq');
      expect(parityProblems('review FX-T1S1P1', review.replace('$1,223.37', '$1,182'), fx, 'review').join()).toContain('subtotal');
      expect(parityProblems('review FX-T1S1P1', review.replace('$4,448.37', '$4,448'), fx, 'review').join()).toContain('total 444800');
    }
    const good = await render('payment', fx);
    if (!problems.some((x) => x.startsWith('payment link'))) {
      expect(parityProblems('payment link FX-T1S1P1', good, fx, 'payment')).toEqual([]);
      // The service fee a cent off; the Protect line folded into the service fee; the total short.
      expect(parityProblems('payment link FX-T1S1P1', good.replace('$356.37', '$356.38'), fx, 'payment').join()).toContain('payment link FX-T1S1P1: lines');
      const row = byAttr(parseHtml(good), 'data-money-line', 'protect')[0];
      expect(parityProblems('payment link FX-T1S1P1', good.slice(0, row.start) + good.slice(row.end).replace('$356.37', '$1,223.37'), fx, 'payment').join()).toContain('lines');
      expect(parityProblems('payment link FX-T1S1P1', good.replace('$4,448.37', '$4,448'), fx, 'payment').join()).toContain('total 444800');
      // A figure on the card that is neither a line nor the total (the pay button's amount).
      expect(parityProblems('payment link FX-T1S1P1', good.replace('Pay <span class="tabular-nums">$4,448.37</span> securely', 'Pay <span class="tabular-nums">$4,449</span> securely'), fx, 'payment').join()).toContain('neither a line nor the total');
    }
    const off = fixture('FX-T1S1P0');
    const offHtml = await renderOff(off);
    if (!problems.some((x) => x.includes('(Protect off)'))) {
      expect(parityProblems('off', offHtml, off, 'review')).toEqual([]);
      // A service-fee part a cent off is named.
      expect(parityProblems('off', offHtml.replace('<span class="tabular-nums">$300</span>', '<span class="tabular-nums">$300.01</span>'), off, 'review').join()).toContain('service-fee parts');
    }
    expect(() => assertCanary({ ...fx, exotiqTotalCents: fx.exotiqTotalCents - fx.processingFeeCents })).toThrow(/canary exotiq/);
    expect(() => assertCanary({ ...fx, grandTotalCents: fx.grandTotalCents + 1 })).toThrow(/canary grand/);
    expect(moneyText(122337)).toBe('$1,223.37');
    expect(moneyText(300000)).toBe('$3,000');

    if (EVIDENCE) {
      mkdirSync(EVIDENCE, { recursive: true });
      writeFileSync(join(EVIDENCE, 'AC2-parity-grid.json'), JSON.stringify({ test: 'tests/fees/fees.surfaces.test.tsx "rendered amounts equal the charged cents on every surface"', count, surfaces: SURFACES.map((s) => NAME[s]), fixtures: SURFACES.map((s) => ({ surface: NAME[s], cases: casesFor(s).map((c) => c.id) })), gridSample: { size: sample64().length, rule: 'every 34th case of the 2,160-case grid from index 0', perSurface: true, mockNote: 'the mock block shows its own cart (tax 0, no state fee, no processing): the sample keeps each case\'s days, rate and Protect' }, reviewProtectOff: declinedCases().map((c) => c.id), mismatches: problems.length, firstCases: evidence }, null, 1));
    }
    expect(problems).toEqual([]);
  });

  it('every surface renders its money card: two charges on Review with Protect on, one list elsewhere', async () => {
    const problems: string[] = [];
    for (const s of SURFACES) for (const c of casesFor(s)) problems.push(...structureProblems(`${NAME[s]} ${c.id}`, await render(s, c), c, s));
    for (const id of ['FX-T0S0P0', 'FX-T1S1P0'] as const) problems.push(...structureProblems(`${NAME.review} (Protect off) ${id}`, await renderOff(fixture(id)), fixture(id), 'review', false));

    // The pre-approval "Operator rental total" block shows one leg and no card (O1 not taken).
    svc.confirmation = { ...confirmationOf(fixture('FX-T1S1P1'), 'paid'), live: { ...liveOf(fixture('FX-T1S1P1'), 'paid'), status: 'requested', paidAt: undefined } };
    const pre = renderToStaticMarkup(await ConfirmationScreen({ bookingRef: BOOKING_REF, accessToken: ACCESS_TOKEN }));
    if (!pre.includes('Operator rental total')) problems.push('pre-approval: the Operator rental total block is gone');
    if (pre.includes('data-money="card"')) problems.push('pre-approval: renders a money card');

    // Planted, two-party: swapped groups, a third group, an unlabelled group, a tax row at tax 0, old names.
    const fx = fixture('FX-T0S1P1');
    const review = await render('review', fx);
    if (!problems.some((x) => x.startsWith(NAME.review))) {
      expect(structureProblems('p', review, fx, 'review')).toEqual([]);
      const swapped = review.replace('data-money="group-operator"', 'data-money="tmp"').replace('data-money="group-exotiq"', 'data-money="group-operator"').replace('data-money="tmp"', 'data-money="group-exotiq"');
      expect(structureProblems('p', swapped, fx, 'review').length).toBeGreaterThan(0);
      expect(structureProblems('p', review.replace('data-money="group-exotiq"', 'data-money="group-exotiq"><div role="group"></div'), fx, 'review').join()).toContain('groups');
      expect(structureProblems('p', review.replace(/(data-money="group-operator"[^>]*?) aria-label="[^"]*"/, '$1').replace(/aria-label="([^"]*)"( data-money="group-operator")/, '$2'), fx, 'review').join()).toContain('no label');
      expect(structureProblems('p', review.replace('data-money-line="rental"', 'data-money-line="operator-tax"'), fx, 'review').join()).toContain('operator rows');
      expect(structureProblems('p', review.replace('Drive Exotiq', 'Exotiq.Rent'), fx, 'review').join()).toContain('Exotiq.Rent');
      expect(structureProblems('p', review.replace('<span>Subtotal</span>', '<span>Exotiq total</span>'), fx, 'review').join()).toContain('old label "Exotiq total"');
    }
    // Planted, one list: a group sneaking in, a missing Protect line, the statement without EXOTIQ RENT.
    const pay = await render('payment', fixture('FX-T1S1P1'));
    if (!problems.some((x) => x.startsWith('payment link'))) {
      expect(structureProblems('p', pay, fixture('FX-T1S1P1'), 'payment')).toEqual([]);
      expect(structureProblems('p', pay.replace('data-money-line="rental"', 'role="group" data-money="group-operator" data-money-line="rental"'), fixture('FX-T1S1P1'), 'payment').join()).toContain('a two-party card');
      expect(structureProblems('p', pay.replace('data-money-line="protect"', 'data-x="y"'), fixture('FX-T1S1P1'), 'payment').join()).toContain('rows rental,service-fee');
      expect(structureProblems('p', pay.replace('and EXOTIQ RENT for', 'and Drive Exotiq for'), fixture('FX-T1S1P1'), 'payment').join()).toContain('no statement sentence');
    }
    expect(problems).toEqual([]);
  });

  it('a fee that folds parts shows them behind a button disclosure with per-component amounts', async () => {
    const problems: string[] = [];
    for (const s of SURFACES) {
      for (const c of casesFor(s)) {
        const html = await render(s, c);
        // Review: Trip fees on the two-party card. The pay card, the receipt and the demo price
        // details show the Service fee as one line (2026-12-02): no disclosure, nothing half-hidden.
        if (s === 'review') problems.push(...disclosureProblems(`${NAME[s]} ${c.id}`, html, { open: false, percent: true, stateFee: c.stateFeeCents, stateLabel: c.stateFeeLabel }));
        else problems.push(...noDisclosureProblems(`${NAME[s]} ${c.id}`, html));
      }
    }
    // Review with Protect off: the Service fee's parts.
    for (const c of fixtures().filter((x) => !x.protect)) problems.push(...disclosureProblems(`${NAME.review} (Protect off) ${c.id}`, await renderOff(c), { kind: 'service-fee', open: false, percent: true, stateFee: c.stateFeeCents, stateLabel: c.stateFeeLabel, processing: c.processingFeeCents }));
    for (const t of hoverReveals(prepare(REVIEW, read(REVIEW)))) problems.push(`${REVIEW}: hover reveal ${t}`);
    const k = await card();
    const f = await fold();
    if (!k || !f) problems.push('FeeCard.tsx / feeGroups.ts missing');
    else {
      const { TwoPartyBreakdown } = k;
      for (const c of fixtures()) {
        for (const known of [true, false]) {
          const groups = f.foldFees(foldInputOf(c, known));
          problems.push(...disclosureProblems(`open ${c.id} ${known ? 'quote' : 'live'}`, renderToStaticMarkup(<TwoPartyBreakdown groups={groups} defaultOpen />), { open: true, percent: known, stateFee: c.stateFeeCents, stateLabel: known ? c.stateFeeLabel : undefined }));
        }
      }
      // Two cards on one page get distinct ids.
      const both = f.foldFees(foldInputOf(fixture('FX-T1S1P1')));
      const two = renderToStaticMarkup(<Fragment><TwoPartyBreakdown groups={both} /><TwoPartyBreakdown groups={both} /></Fragment>);
      problems.push(...disclosureProblems('two cards', two, { open: false, percent: true, stateFee: fixture('FX-T1S1P1').stateFeeCents, stateLabel: fixture('FX-T1S1P1').stateFeeLabel }));
      if (byAttr(parseHtml(two), 'data-money', 'card').length !== 2) problems.push('two cards: not two cards');
      for (const t of hoverReveals(prepare(FEECARD, read(FEECARD)))) problems.push(`${FEECARD}: hover reveal ${t}`);

      // Planted: each broken disclosure is caught.
      const fx = fixture('FX-T1S1P1');
      const good = renderToStaticMarkup(<TwoPartyBreakdown groups={f.foldFees(foldInputOf(fx))} />);
      const o = { open: false, percent: true, stateFee: fx.stateFeeCents, stateLabel: fx.stateFeeLabel };
      expect(disclosureProblems('p', good, o)).toEqual([]);
      expect(disclosureProblems('p', good.replace('aria-hidden="true"', 'title="Trip fees info"'), o).join()).toContain('title');
      expect(disclosureProblems('p', good.replace(/ aria-controls="[^"]*"/, ''), o).join()).toContain('no aria-controls');
      expect(disclosureProblems('p', good.replace(/aria-controls="([^"]*)"/, 'aria-controls="$1-x"'), o).join()).toContain('points at no element');
      expect(disclosureProblems('p', good.replace(' hidden=""', ''), o).join()).toContain('visible while collapsed');
      expect(disclosureProblems('p', `${good}${good}`, o).join()).toContain('duplicate ids');
      expect(disclosureProblems('p', good, { ...o, stateFee: 0 }).join()).toContain('detail rows');
      expect(hoverReveals('group-hover:block hover:text-ink')).toEqual(['group-hover:block']);
    }
    // Planted, the Service fee: a display utility on its region, a missing part, a disclosure on a receipt.
    const off = fixture('FX-T1S1P0');
    const offHtml = await renderOff(off);
    const oo = { kind: 'service-fee' as const, open: false, percent: true, stateFee: off.stateFeeCents, stateLabel: off.stateFeeLabel, processing: off.processingFeeCents };
    if (!problems.some((x) => x.includes('(Protect off)'))) {
      expect(disclosureProblems('p', offHtml, oo)).toEqual([]);
      expect(disclosureProblems('p', offHtml.replace('data-money="service-fee-parts" hidden="" class="', 'data-money="service-fee-parts" hidden="" class="flex '), oo).join()).toContain('display utility "flex"');
      expect(disclosureProblems('p', offHtml, { ...oo, processing: 0 }).join()).toContain('detail rows');
    }
    expect(noDisclosureProblems('p', offHtml).join()).toContain('service-fee-toggle');
    expect(problems).toEqual([]);
  });

  it('Protect is its own line when charged, absent when declined, and the switch is unchanged', async () => {
    const problems: string[] = [];
    for (const s of SURFACES) {
      for (const c of casesFor(s)) {
        const golden = s === 'review' ? readGolden(c.protect ? 'protect-switch-on.html' : 'protect-switch-off.html') : undefined;
        problems.push(...protectProblems(`${NAME[s]} ${c.id}`, await render(s, c), c, golden));
      }
    }
    if (!stripComments(read(REVIEW)).includes("onClick={() => onProtectionChange(protectionOn ? 'decline' : 'premium')}")) problems.push('ReviewStep: the switch no longer flips with onProtectionChange(protectionOn ? \'decline\' : \'premium\')');

    // Planted: Protect folded into Trip fees, a $0 Protect row, a changed switch class, the switch after the group.
    const on = fixture('FX-T1S1P1');
    const off = fixture('FX-T1S1P0');
    const goodOn = await render('review', on);
    const goodOff = await render('review', off);
    if (!problems.some((x) => x.startsWith('Review'))) {
      expect(protectProblems('p', goodOn, on, readGolden('protect-switch-on.html'))).toEqual([]);
      expect(protectProblems('p', goodOn.replace('$315', '$1,182'), on).join()).toContain('Trip fees');
      const offEx = goodOff.replace('data-money="group-exotiq"', 'data-money="group-exotiq"><div data-money-line="protect">Exotiq Protect <span class="tabular-nums">$0</span></div><div x=""');
      expect(protectProblems('p', offEx, off).join()).toContain('declined');
      expect(protectProblems('p', goodOn.replace('focus-visible:ring-offset-panel bg-gold', 'focus-visible:ring-offset-panel bg-gold/90'), on, readGolden('protect-switch-on.html')).join()).toContain('differs');
      const sw = switchBlock(goodOn);
      const moved = goodOn.replace(sw, '').replace('data-money="total"', `data-money="total">${sw}<div x=""`);
      expect(protectProblems('p', moved, on, readGolden('protect-switch-on.html')).join()).toContain('between');
    }
    // Planted, one list: the Protect line folded into the Service fee, and a Protect line on a declined booking.
    const pay = await render('payment', on);
    if (!problems.some((x) => x.startsWith('payment link'))) {
      const row = byAttr(parseHtml(pay), 'data-money-line', 'protect')[0];
      expect(protectProblems('p', pay.slice(0, row.start) + pay.slice(row.end).replace('$356.37', '$1,223.37'), on).join()).toContain('Service fee');
      const payOff = await render('payment', off);
      expect(protectProblems('p', payOff.replace('data-money-line="service-fee"', 'data-money-line="protect"><span>Exotiq Protect</span><span class="tabular-nums">$0</span></div><div data-money-line="service-fee"'), off).join()).toContain('declined');
    }
    expect(problems).toEqual([]);
  });

  it('group headers and lines carry no gold and no box', async () => {
    const problems: string[] = [];
    for (const s of SURFACES) problems.push(...hierarchyProblems(`${NAME[s]}`, await render(s, casesFor(s)[casesFor(s).length - 1])));
    problems.push(...hierarchyProblems(`${NAME.review} (Protect off)`, await renderOff(fixture('FX-T1S1P0'))));
    for (const rel of [FEECARD, FEEGROUPS, CHARGELINES]) {
      if (!existsSync(join(REPO, rel))) { problems.push(`${rel} missing`); continue; }
      problems.push(...sourceRestraintProblems(rel, read(rel)));
    }
    // Planted: gold, a box, a hex and an off-scale size are each caught.
    expect(sourceRestraintProblems('x.tsx', 'const a = "text-gold";')).toHaveLength(1);
    expect(sourceRestraintProblems('x.tsx', 'const a = "rounded-xl border border-line bg-surface p-4";')).toHaveLength(1);
    expect(sourceRestraintProblems('x.tsx', "const a = 'text-sm'; const b = '#C8A664';").length).toBeGreaterThanOrEqual(2);
    expect(hierarchyProblems('p', '<div data-money="card"><div class="space-y-5"><div role="group" data-money="group-operator" aria-label="a"><div class="text-gold">X</div></div><div role="group" data-money="group-exotiq" aria-label="b"><div data-money-line="trip-fees">D</div></div></div></div>').length).toBeGreaterThanOrEqual(2);
    expect(hierarchyProblems('p', '<div data-money="card"><div data-money-line="rental" class="text-gold"><span class="tabular-nums">$1</span></div></div>').join()).toContain('gold on the rental line');
    expect(problems).toEqual([]);
  });

  it('the merged step carries the request, the card, the total, the notes, terms and the request button in order', async () => {
    const problems: string[] = [];
    const fx = fixture('FX-T1S1P1');
    const html = await render('review', fx, { requestError: 'That car was just booked for those dates.' });
    problems.push(...mergedOrderProblems(html));
    const plain = parseHtml(await render('review', fx));
    if (byAttr(plain, 'class').some((e) => classes(e).includes('border-danger/45') && contains(stickyOf(plain) ?? plain, e))) problems.push('the request error banner renders with no requestError');
    // The blocked branch keeps its shape with the merged sub-line, and shows no total.
    const blocked = parseHtml(renderToStaticMarkup(<Review cart={reviewCartOf(fx)} goTo={noop} onRequest={noop} quote={null} blocked quotePending />));
    if (!findText(blocked, 'p', 'Nothing is charged yet.')) problems.push('blocked branch: sub is not "Nothing is charged yet."');
    if (byAttr(blocked, 'data-money', 'total').length || byAttr(blocked, 'data-money', 'card').length) problems.push('blocked branch: shows a total');
    // None of the removed strings anywhere under components/drive-exotiq/ (comments included).
    const { readdirSync } = await import('node:fs');
    const walk = (dir: string): string[] => readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
    for (const rel of walk('components/drive-exotiq')) for (const s of REMOVED) if (read(rel).includes(s)) problems.push(`${rel}: still says "${s}"`);
    // The total is the server quote's grand total whenever there is a quote (the client engine is mock mode's fallback).
    const review = stripComments(read(REVIEW));
    if (!review.includes('const m = quote ?? cart.totals;')) problems.push('ReviewStep: the money no longer comes from the quote first');
    if (!/data-money="total"[\s\S]{0,400}<Money cents=\{m\.grandTotalCents\} \/>/.test(review)) problems.push('ReviewStep: the total row does not render <Money cents={m.grandTotalCents} />');
    if (!review.includes('<LockKeyhole size={14} aria-hidden className="mt-0.5 shrink-0" />')) problems.push('ReviewStep: the statement block lost its lock icon');
    if (/-warn(?![A-Za-z0-9])/.test(review)) problems.push('ReviewStep: a warn utility');

    if (EVIDENCE) {
      mkdirSync(EVIDENCE, { recursive: true });
      writeFileSync(join(EVIDENCE, 'AC9-merged-step-markup.html'), `<!-- MP-26 AC9: react-dom/server markup of ReviewStep (Review & Request) with FX-T1S1P1 and a requestError, from tests/fees/fees.surfaces.test.tsx -->\n${html}\n`);
    }
    // Planted: the old title, the dotted descriptor, the old deposit tail, the switch gone.
    if (!problems.length) {
      expect(mergedOrderProblems(html.replace('>Review your request<', '>Review &amp; pay<')).join()).toContain('h1');
      const dotted = mergedOrderProblems(html.replace('and <span class="text-ink">EXOTIQ RENT</span>', 'and <span class="text-ink">EXOTIQ.RENT</span>')).join();
      expect(dotted).toContain('statement line');
      expect(dotted).toContain('EXOTIQ.RENT');
      const oldDeposit = mergedOrderProblems(html.replace('Not part of this total. The rental company sets the amount.', 'Separate from the total you pay Exotiq today.')).join();
      expect(oldDeposit).toContain('note line "Not part of this total.');
      expect(oldDeposit).toContain('Separate from the total you pay Exotiq today.');
      expect(mergedOrderProblems(html.replace(switchBlock(html), '')).join()).toContain('missing: Protect switch');
    }
    expect(problems).toEqual([]);
  });

  it('the total row keeps a gap so its label never touches the figure', async () => {
    // Review B1 (320px: "Total once approved" touched "$4,448.37"); driver ruling: the paid receipt's
    // "Total paid" row gets the same gap. 2026-12-02: gap-3 or wider (the pay card and receipt use gap-4).
    const problems: string[] = [];
    const fx = fixture('FX-T1S1P1');
    const rowOf = (html: string) => byAttr(parseHtml(html), 'data-money', 'total')[0];
    const gapped = (row: El | undefined) => Boolean(row && classes(row).some((k) => /^gap-(?:[3-9]|1\d)$/.test(k)));
    for (const [s, html] of [['review', await render('review', fx)], ['payment', await render('payment', fx)], ['paid', await render('paid', fx)], ['review (Protect off)', await renderOff(fixture('FX-T1S1P0'))]] as const) {
      const row = rowOf(html);
      if (!gapped(row)) problems.push(`${s}: the total row "${row?.attrs.class}" has no gap of 3 or more`);
    }
    // Planted: the Review row without its gap is named.
    const review = await render('review', fx);
    const row = rowOf(review);
    if (row && gapped(row)) {
      const head = outer(review, row).slice(0, row.innerStart - row.start);
      const planted = review.replace(head, head.replace(/ gap-\d+/, ''));
      expect(gapped(rowOf(planted))).toBe(false);
    }
    expect(problems).toEqual([]);
  });

  it('the merged step freezes its controls while the request is in flight', async () => {
    const problems: string[] = [];
    const fx = fixture('FX-T1S1P1');
    const idle = await render('review', fx);
    const flight = await render('review', fx, { requesting: true });
    problems.push(...frozenStepProblems(idle, flight));
    // The handler helper: acts when idle, never while requesting.
    let whileIdle: ((requesting: boolean, handler: (...args: number[]) => void) => (...args: number[]) => void) | undefined;
    try { whileIdle = ((await import('@/components/drive-exotiq/flow/steps')) as unknown as { whileIdle?: typeof whileIdle }).whileIdle; } catch { whileIdle = undefined; }
    if (!whileIdle) problems.push('steps.ts: no whileIdle');
    else {
      const calls: number[] = [];
      whileIdle(false, (n) => calls.push(n))(1);
      whileIdle(true, (n) => calls.push(n))(2);
      if (JSON.stringify(calls) !== '[1]') problems.push(`whileIdle called ${JSON.stringify(calls)}, expected [1]`);
    }
    const reviewSrc = stripComments(read(REVIEW));
    const flowSrc = stripComments(read('components/drive-exotiq/BookingFlow.tsx'));
    problems.push(...handlerGuardProblems(reviewSrc, flowSrc));
    if (EVIDENCE) {
      mkdirSync(EVIDENCE, { recursive: true });
      writeFileSync(join(EVIDENCE, 'AC21-inflight-markup.html'), `<!-- MP-26 AC21: react-dom/server markup of ReviewStep (Review & Request) with FX-T1S1P1 and requesting=true, from tests/fees/fees.surfaces.test.tsx -->\n${flight}\n`);
    }
    // Planted, always on: an idle step passed off as in flight, a changed switch class, a missing aria-busy, a raw handler.
    const same = frozenStepProblems(idle, idle).join();
    for (const k of ['Protect switch is not disabled', 'opt-in is not disabled', 'rental row is an enabled button', 'aria-busy']) expect(same).toContain(k);
    expect(frozenStepProblems(idle, flight.replace('focus-visible:ring-offset-panel bg-gold', 'focus-visible:ring-offset-panel bg-gold/90')).join()).toContain('differs');
    expect(frozenStepProblems(idle, flight.replace(' aria-busy="true"', '')).join()).toContain('aria-busy');
    const synthetic = "export function ReviewStep({ goTo, onProtectionChange, onMarketingConsentChange, requesting }) {\n  const onProtect = onProtectionChange && whileIdle(requesting, onProtectionChange);\n  const onConsent = onMarketingConsentChange && whileIdle(requesting, onMarketingConsentChange);\n  const toDates = whileIdle(requesting, () => goTo(1));\n  return <TwoPartyBreakdown onRentalClick={requesting ? undefined : toDates} />;\n}\nfunction ProtectSwitch({ onProtectionChange, protectionOn }) { return onProtectionChange(protectionOn ? 'decline' : 'premium'); }";
    const backGuard = 'const back = step > 1 && !reserving ? () => setStep((value) => value - 1) : undefined;';
    expect(handlerGuardProblems(synthetic, backGuard)).toEqual([]);
    expect(handlerGuardProblems(synthetic.replace('whileIdle(requesting, onProtectionChange)', 'onProtectionChange'), backGuard).join()).toContain('onProtectionChange');
    expect(handlerGuardProblems(synthetic, 'const back = step > 1 ? () => setStep((value) => value - 1) : undefined;').join()).toContain('Back');
    expect(handlerGuardProblems(synthetic.replace('onRentalClick={requesting ? undefined : toDates} />', 'onRentalClick={requesting ? undefined : toDates} between={<ProtectSwitch onProtectionChange={onProtectionChange} />} />'), backGuard).join()).toContain('onProtectionChange used outside whileIdle');
    expect(problems).toEqual([]);
  });

  it('the payment link shows its charges and keeps its states', async () => {
    const problems: string[] = [];
    const pc = stripComments(read(PAYCARD));
    // Props: MP-26's eleven, plus the demo's paid-stage link (2026-12-02, mock mode only, below).
    const params = /export function PaymentCard\(\{([\s\S]*?)\}: \{/.exec(pc)?.[1].split(',').map((x) => x.trim()).filter(Boolean);
    if (JSON.stringify(params) !== JSON.stringify(['bookingRef', 'accessToken', 'dueAtIso', 'rentalCents', 'platformFeeCents', 'protectionTotalCents', 'stateFeeCents = 0', 'processingFeeCents = 0', 'operatorTaxCents = 0', 'operatorTaxLabel', 'operatorName', 'demoPaidHref'])) problems.push(`PaymentCard props ${JSON.stringify(params)}`);
    // The demo link never reaches a live booking: only a mock confirmation carries `demo`, and the
    // pay button goes to Stripe whenever the link is absent.
    if (!pc.includes('if (demoPaidHref) {\n      router.push(demoPaidHref);\n      return;\n    }\n    try {\n      const { url } = await postRenterCheckout(bookingRef, accessToken);')) problems.push('PaymentCard: the demo link is not a mock-only detour before the Stripe checkout');
    const conf = stripComments(read(CONF));
    if (!conf.includes('demoPaidHref={demoHref(\'paid\')}') || !/const demoHref = \(state: string\) =>\s*demoInfo \?/.test(conf) || !conf.includes('const demoInfo = confirmation.demo;')) problems.push('ConfirmationScreen: the demo link is not gated on the mock confirmation\'s demo info');
    if (!pc.includes('const exotiqCents = platformFeeCents + protectionTotalCents + stateFeeCents + processingFeeCents;')) problems.push('PaymentCard: exotiqCents is no longer the four-component sum');
    if (!pc.includes('const totalCents = rentalCents + exotiqCents;')) problems.push('PaymentCard: totalCents is no longer rentalCents + exotiqCents');
    if (!/data-money="total"[\s\S]{0,400}<Money cents=\{totalCents\} \/>/.test(pc)) problems.push('PaymentCard: the Total due row does not render totalCents');
    if (!pc.includes('<>Pay <Money cents={totalCents} /> securely</>')) problems.push('PaymentCard: the pay button does not name totalCents');
    if (!pc.includes('serviceFeeCents={platformFeeCents + stateFeeCents + processingFeeCents}')) problems.push('PaymentCard: the Service fee is not platform + state + processing');
    for (const c of fixtures()) {
      const root = parseHtml(await render('payment', c));
      const total = byAttr(root, 'data-money', 'total')[0];
      const all = c.operatorTotalCents + c.platformFeeCents + c.protectionTotalCents + c.stateFeeCents + c.processingFeeCents;
      if (!total || !norm(textOf(total)).startsWith('Total due')) problems.push(`${c.id}: no "Total due" row`);
      const gold = total ? elements(total).find((e) => classes(e).includes('text-gold')) : undefined;
      if (!gold || parseMoney(norm(textOf(gold))) !== all) problems.push(`${c.id}: Total due is not rentalCents + the four components in gold`);
      if (!paragraphs(root).includes(statementOf('payment', c))) problems.push(`${c.id}: statement ${JSON.stringify(paragraphs(root).filter((t) => t.includes('EXOTIQ RENT')))}`);
      if (!elements(root).some((e) => e.tag === 'button' && norm(textOf(e)) === `Pay ${moneyText(all)} securely`)) problems.push(`${c.id}: no "Pay ${moneyText(all)} securely" button`);
    }
    if (!/<button\s+type="button"\s+onClick=\{pay\}/.test(pc)) problems.push('PaymentCard: the pay button lost onClick={pay}');
    // The expired window renders no card.
    const expired = renderToStaticMarkup(<PaymentCard {...paymentPropsOf(fixture('FX-T1S1P1'))} dueAtIso="2026-10-30T00:00:00.000Z" />);
    if (!expired.includes('The payment window has closed') || expired.includes('data-money')) problems.push('expired: still renders the card');
    // The finalizing, expired and notice states keep their shape (2026-12-02 wording). Retired: the
    // byte comparison of those blocks with MP26_BASE_REF; the look redesigned all three on purpose.
    for (const pin of ['Payment received. Confirming your booking.', 'The payment window has closed', "notice.kind === 'danger' ? 'border-danger/45 bg-danger/10' : 'border-warn/45 bg-warn/10'", "windowState === 'urgent' ? 'bg-warn/15 text-warn' : 'bg-surface2 text-ink'"]) if (!pc.includes(pin)) problems.push(`PaymentCard: missing ${pin}`);
    // Planted: a disclosure on the pay card, an old name, a total short.
    const fx = fixture('FX-T1S1P1');
    const good = await render('payment', fx);
    if (!problems.length) {
      expect(noDisclosureProblems('p', good.replace('data-money-line="service-fee"', 'data-money="trip-fees-toggle" data-money-line="service-fee"')).join()).toContain('trip-fees-toggle');
      expect(structureProblems('p', good.replace('Service fee', 'Protection &amp; fees'), fx, 'payment').join()).toContain('Protection');
      expect(parityProblems('p', good.replace('$4,448.37', '$4,407'), fx, 'payment').join()).toContain('total');
    }
    expect(problems).toEqual([]);
  });

  it('the paid receipt and the mock charges list the charges with their statement sentence', async () => {
    const problems: string[] = [];
    for (const c of fixtures()) {
      const html = await render('paid', c);
      const r = readCard(html, `paid ${c.id}`);
      problems.push(...r.problems);
      if (!r.card) continue;
      // The operator's charge is one statement entry: the Rental line says what it includes.
      const rental = rowsOf(r.card).find((x) => x.attrs['data-money-line'] === 'rental');
      const rentalLabel = rental ? norm(textOf(rental.children.find((x): x is El => typeof x !== 'string') ?? rental)) : '';
      const includes = /incl\. (.+)$/.exec(rentalLabel)?.[1];
      if (!rentalLabel.startsWith('Rental') || includes !== (c.taxCents > 0 ? c.taxLabel : undefined)) problems.push(`paid ${c.id}: the rental line reads "${rentalLabel}"`);
      if (!paragraphs(r.root).includes(statementOf('paid', c))) problems.push(`paid ${c.id}: no statement sentence "${statementOf('paid', c)}"`);
      const total = byAttr(r.root, 'data-money', 'total')[0];
      if (!total || !norm(textOf(total)).startsWith('Total paid') || totalOf(r.root, 'paid') !== c.operatorTotalCents + c.platformFeeCents + c.protectionTotalCents + c.stateFeeCents + c.processingFeeCents) problems.push(`paid ${c.id}: Total paid is not live.totalCents + the four components`);
      // Retired 2026-12-02: "Total paid is not gold". In the new look the receipt's total is its one gold figure.
      if (!elements(r.card).some((e) => e.tag === 'div' && norm(textOf(e)) === 'Receipt')) problems.push(`paid ${c.id}: lost its heading`);
    }
    for (const protect of [true, false]) {
      const c = mockCase(protect);
      const html = await render('mock', c);
      const r = readCard(html, `mock ${c.id}`);
      problems.push(...r.problems);
      // The demo price details: the rental as days × the car's rate (the platform percent left with the two-party card).
      const rental = r.card ? rowsOf(r.card).find((x) => x.attrs['data-money-line'] === 'rental') : undefined;
      if (!rental || !norm(textOf(rental)).startsWith(`Rental ${c.days} × ${moneyText(c.dailyRateCents)}`)) problems.push(`mock ${c.id}: the rental line lost its days × rate`);
      if (!elements(r.root).some((e) => e.tag === 'summary' && norm(textOf(e)) === 'Price details')) problems.push(`mock ${c.id}: lost its Price details summary`);
      if (!paragraphs(r.root).includes(statementOf('mock', c))) problems.push(`mock ${c.id}: no statement sentence "${statementOf('mock', c)}"`);
    }
    const conf = read(CONF);
    if (conf.includes('Trip Fees')) problems.push('ConfirmationScreen.tsx still says "Trip Fees"');
    // Retired 2026-12-02: "ConfirmationScreen carries gold beyond the sheen". The Request sent page's
    // timeline, booking pill and totals are gold on purpose; tests/restraint/restraint.gold.test.ts budgets them.
    if (!stripComments(conf).includes('(live.platformFeeCents ?? 0) + (live.protectionTotalCents ?? 0) + (live.stateFeeCents ?? 0) + (live.processingFeeCents ?? 0)')) problems.push('ConfirmationScreen: exotiqLegCents is no longer the one four-component sum');
    if (!stripComments(conf).includes('serviceFeeCents={exotiqLegCents - (live.protectionTotalCents ?? 0)}')) problems.push('ConfirmationScreen: the receipt\'s Service fee is not the Exotiq leg without Protect');
    // Planted: a receipt without its statement sentence, a two-component "Total paid", the mock rate gone.
    const fx = fixture('FX-T1S1P1');
    const good = await render('paid', fx);
    if (!problems.length) {
      expect(paragraphs(parseHtml(good.replace('On your statement:', 'On your card:')))).not.toContain(statementOf('paid', fx));
      expect(parityProblems('p', good.replace(/(<div class="text-title font-semibold tabular-nums text-gold"><span class="tabular-nums">)\$4,448\.37/, `$1${moneyText(fx.operatorTotalCents + fx.platformFeeCents + fx.protectionTotalCents)}`), fx, 'paid').join()).toContain('total');
      const mock = await render('mock', mockCase(true));
      expect(norm(textOf(parseHtml(mock.replace(/ × <span class="tabular-nums">[^<]*<\/span>/, ''))))).not.toContain(' × ');
    }
    expect(problems).toEqual([]);
  });

  it.skipIf(!EVIDENCE || !CSS)('writes the fixture pages for the screenshot matrix (MP26_EVIDENCE_DIR, MP26_CSS)', async () => {
    // Each page is the real component output inside the real panel frame, with the production
    // build's compiled CSS inlined. scripts/fee-matrix.mjs serves it from the build's own origin
    // (so /_next assets, fonts and images resolve) and swaps data-mp26-font for the build's
    // next/font class. Only the frame's height is released, so one screenshot covers the step.
    const css = readFileSync(CSS, 'utf8');
    const dir = join(EVIDENCE, 'fixtures');
    mkdirSync(dir, { recursive: true });
    const page = (title: string, markup: string) => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>MP-26 ${title}</title>\n<style>${css}</style>\n<style>/* MP-26 fixture page only: the h-dvh frame grows to its content */ div[class~="h-dvh"]{height:auto!important;min-height:100vh}</style>\n</head><body class="font-sans"><div data-mp26-font="">${markup}</div></body></html>\n`;
    const written: string[] = [];
    for (const state of FIXTURE_STATES as { id: string; surface: 'review' | 'payment' | 'paid'; fixture: string; open?: boolean }[]) {
      const c = fixture(state.fixture as Parameters<typeof fixture>[0]);
      let markup: string;
      if (state.surface === 'review') {
        markup = renderToStaticMarkup(<BookingChrome step={3} closeHref={`/${OPERATOR.slug}`}><Review cart={reviewCartOf(c)} goTo={noop} onRequest={noop} quote={quoteOf(c)} onProtectionChange={noop} onMarketingConsentChange={noop} /></BookingChrome>);
        if (state.open) {
          // The detail open, as defaultOpen renders it: aria-expanded true and the region not hidden.
          const root = parseHtml(markup);
          const toggle = byAttr(root, 'data-money', 'trip-fees-toggle')[0];
          const region = byAttr(root, 'data-money', 'trip-fees-detail')[0];
          const openRegion = markup.slice(region.start, region.innerStart).replace(' hidden=""', '');
          const openToggle = markup.slice(toggle.start, toggle.innerStart).replace('aria-expanded="false"', 'aria-expanded="true"');
          markup = markup.slice(0, toggle.start) + openToggle + markup.slice(toggle.innerStart, region.start) + openRegion + markup.slice(region.innerStart);
          expect(disclosureProblems('open page', markup, { open: true, percent: true, stateFee: c.stateFeeCents, stateLabel: c.stateFeeLabel })).toEqual([]);
        }
      } else {
        svc.confirmation = confirmationOf(c, state.surface);
        svc.cart = null;
        markup = renderToStaticMarkup(await ConfirmationScreen({ bookingRef: BOOKING_REF, accessToken: ACCESS_TOKEN }));
      }
      expect(byAttr(parseHtml(markup), 'data-money', 'card')).toHaveLength(1);
      writeFileSync(join(dir, `${state.id}.html`), page(state.id, markup));
      written.push(state.id);
    }
    expect(written).toHaveLength(FIXTURE_STATES.length);
  });

  it('the MP-14 opt-in keeps its wording and unchecked default on the merged step', async () => {
    const problems: string[] = [];
    const fx = fixture('FX-T1S1P1');
    const optIn = (root: El) => elements(root).find((e) => e.tag === 'label' && norm(textOf(e)) === CONSENT_TEXT.booking.text);
    const check = (html: string, label: string) => {
      const root = parseHtml(html);
      const el = optIn(root);
      if (!el) return [`${label}: no opt-in`];
      const p: string[] = [];
      const box = elements(el).find((e) => e.tag === 'input');
      if (!box || box.attrs.type !== 'checkbox' || 'checked' in box.attrs) p.push(`${label}: the opt-in is not an unchecked checkbox`);
      const terms = elements(root).find((e) => e.tag === 'label' && norm(textOf(e)) === 'I agree to the Rental Terms & Conditions.');
      if (!terms || orderOf(root, el) < orderOf(root, terms)) p.push(`${label}: the opt-in does not follow the terms`);
      const sticky = stickyOf(root);
      if (sticky && contains(sticky, el)) p.push(`${label}: the opt-in sits inside Sticky`);
      const span = elements(el).find((e) => e.tag === 'span');
      if (!span || textOf(span) !== CONSENT_TEXT.booking.text) p.push(`${label}: wording changed`);
      return p;
    };
    problems.push(...check(await render('review', fx), 'capture on'));
    vi.stubEnv('NEXT_PUBLIC_RENTER_CAPTURE', 'off');
    if (optIn(parseHtml(await render('review', fx)))) problems.push('capture off: the opt-in renders');
    vi.stubEnv('NEXT_PUBLIC_RENTER_CAPTURE', 'on');
    if (optIn(parseHtml(await render('review', fx, { onMarketingConsentChange: undefined })))) problems.push('no handler: the opt-in renders');
    // The words a person agreed to, byte-identical to the base.
    const pinned = {
      form: { version: 'form-2026-09-04', text: 'Also send me first looks at new cars and early access from Drive Exotiq. Unsubscribe any time.' },
      footer: { version: 'footer-2026-09-04', text: 'Keep me posted: occasional e-mail from Drive Exotiq about new cars and early access. Unsubscribe any time.' },
      booking: { version: 'review-2026-09-04', text: 'Keep me posted on new cars and early access from Drive Exotiq. Occasional e-mail, unsubscribe any time.' },
      confirm: { version: 'confirm-2026-09-04', text: 'first looks at new cars and early access (occasional e-mail, unsubscribe any time)', button: 'Confirm and send me first looks' },
    };
    if (JSON.stringify(CONSENT_TEXT) !== JSON.stringify(pinned)) problems.push('CONSENT_TEXT changed');
    // Planted: checked by default, moved into Sticky, one character changed.
    const good = await render('review', fx);
    if (!problems.length) {
      expect(check(good, 'p')).toEqual([]);
      const optHtml = outer(good, optIn(parseHtml(good))!);
      expect(check(good.replace(optHtml, optHtml.replace('type="checkbox"', 'type="checkbox" checked=""')), 'p').join()).toContain('unchecked');
      expect(check(good.replace(optHtml, '').replace('<div class="space-y-3">', `<div class="space-y-3">${optHtml}`), 'p').join()).toContain('Sticky');
      expect(check(good.replace('Occasional e-mail', 'Occasional email'), 'p').join()).toContain('no opt-in');
    }
    expect(problems).toEqual([]);
  });
});
