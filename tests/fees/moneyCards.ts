// MP-26 / MP-30 money-card readers, shared by tests/fees and tests/protect. Not a test file: before
// 2026-12-02 tests/protect/protect.parity.test.tsx kept a verbatim copy of fees.surfaces' readers
// (importing a test file registers its tests); one module keeps the two from drifting.
//
// Two card layouts exist since the 2026-12-02 look (each surface states which it must wear; see
// fees.surfaces' structure test):
// - "two-party": Review & Request with Exotiq Protect on (GoldBreakdown). The operator's group and
//   Drive Exotiq's group (role="group", data-money="group-operator" / "group-exotiq"), their lines
//   (data-money-line), a subtotal row when a group has more than one line, Trip fees behind a
//   disclosure (data-money="trip-fees-detail").
// - "simple": Review with Protect off (SimpleBreakdown), the pay card, the paid receipt and the demo
//   price details. Rental (and the operator's tax on Review), any Exotiq Protect charge on its own
//   line, the Service fee (on Review with its parts behind a disclosure, data-money="service-fee-parts").
// Every surface has one data-money="card"; the total is the one data-money="total" row, except the
// demo confirmation, whose total is the trip tile (data-money="trip-total").
import { type Case, type El, byAttr, classes, elements, expected, moneyText, norm, parseHtml, parseMoney, textOf } from './fixtures';

export type Surface = 'review' | 'payment' | 'paid' | 'mock';
export type Layout = 'two-party' | 'simple';

/** Disclosure regions: their rows are parts of a line, not lines of the card. */
const REGIONS = ['trip-fees-detail', 'service-fee-parts'];
export const inRegion = (el: El): boolean => { for (let n: El | null = el.parent; n; n = n.parent) if (REGIONS.includes(n.attrs['data-money'] ?? '')) return true; return false; };
/** Row-level lines under `scope` (a group or a card); disclosure rows excluded. */
export const rowsOf = (scope: El): El[] => byAttr(scope, 'data-money-line').filter((r) => !inRegion(r));
/** Money figures in an element: the innermost `tabular-nums` elements, in order. */
const allFiguresOf = (el: El): El[] => elements(el).filter((e) => e !== el && classes(e).includes('tabular-nums') && !elements(e).some((x) => x !== e && classes(x).includes('tabular-nums')));
/** Money figures in an element outside disclosure regions. */
export const figuresOf = (el: El): El[] => allFiguresOf(el).filter((e) => !inRegion(e));
/**
 * A row's amount: its LAST figure outside disclosure regions. A label may carry its own figure (the
 * demo's "3 × $1,299"), the amount always ends the row; with one figure this is the old first-figure rule.
 */
export const amountTextOf = (row: El): string | undefined => { const f = figuresOf(row); return f.length ? textOf(f[f.length - 1]) : undefined; };
export function amountOf(row: El): number | undefined {
  const t = amountTextOf(row);
  if (t === undefined) return undefined;
  try { return parseMoney(t); } catch { return Number.NaN; }
}

export type Read = { root: El; card?: El; op?: El; ex?: El; layout?: Layout; problems: string[] };
export function readCard(html: string, label: string): Read {
  const root = parseHtml(html);
  const cards = byAttr(root, 'data-money', 'card');
  if (cards.length !== 1) return { root, problems: [`${label}: ${cards.length} money cards`] };
  const [c] = cards;
  const op = byAttr(c, 'data-money', 'group-operator')[0];
  const ex = byAttr(c, 'data-money', 'group-exotiq')[0];
  if (op || ex) return { root, card: c, op, ex, layout: 'two-party', problems: op && ex ? [] : [`${label}: group-operator ${Boolean(op)}, group-exotiq ${Boolean(ex)}`] };
  return { root, card: c, layout: 'simple', problems: rowsOf(c).length ? [] : [`${label}: a money card with no lines`] };
}

const figureIn = (el: El | undefined, within = false): number | undefined => {
  if (!el) return undefined;
  const f = within ? allFiguresOf(el) : figuresOf(el);
  try { return f.length ? parseMoney(norm(textOf(f[f.length - 1]))) : undefined; } catch { return Number.NaN; }
};
/** The surface's total: the one `data-money="total"` row, or the demo confirmation's trip tile. */
export function totalOf(root: El, s: Surface): number | undefined {
  if (s === 'mock') return tripTotalOf(root);
  const rows = byAttr(root, 'data-money', 'total');
  return rows.length === 1 ? figureIn(rows[0]) : undefined;
}
/** The confirmation page's headline "Total" (the trip tile), the figure T-7 once caught understating. */
export function tripTotalOf(root: El): number | undefined {
  const tiles = byAttr(root, 'data-money', 'trip-total');
  return tiles.length === 1 ? figureIn(tiles[0]) : undefined;
}

/** A rendered amount must read exactly as the statement shows it (T-7: whole dollars clean, otherwise cents). */
function formatProblems(label: string, el: El, name: string): string[] {
  const t = amountTextOf(el);
  if (t === undefined) return [`${label}: ${name} has no amount`];
  try { return t === moneyText(parseMoney(t)) ? [] : [`${label}: ${name} renders "${t}"`]; } catch { return [`${label}: ${name} renders "${t}"`]; }
}

// ---- the two-party card (Review with Protect on) ------------------------------------------------

function twoPartyParity(label: string, r: Read, c: Case, s: Surface): string[] {
  const p: string[] = [];
  const e = expected(c);
  const subtotals: number[] = [];
  for (const [name, group, want, sub] of [['operator', r.op!, e.operator, e.operatorSubtotal], ['Drive Exotiq', r.ex!, e.exotiq, e.exotiqSubtotal]] as const) {
    const rows = rowsOf(group);
    for (const row of rows) p.push(...formatProblems(label, row, `${name} ${row.attrs['data-money-line']}`));
    const lines = rows.filter((x) => x.attrs['data-money-line'] !== 'subtotal').map((x) => ({ line: x.attrs['data-money-line'], cents: amountOf(x) }));
    const subRow = rows.find((x) => x.attrs['data-money-line'] === 'subtotal');
    // A group of one line shows no subtotal row (GoldBreakdown): the line is the group's charge.
    if (!subRow && lines.length > 1) p.push(`${label}: ${name} has ${lines.length} lines and no subtotal`);
    if (subRow && lines.length < 2) p.push(`${label}: ${name} shows a subtotal for one line`);
    const subtotal = subRow ? amountOf(subRow) : lines[0]?.cents;
    const sum = lines.reduce((a, x) => a + (x.cents ?? 0), 0);
    if (sum !== subtotal) p.push(`${label}: ${name} lines sum ${sum}, subtotal shows ${subtotal}`);
    if (subtotal !== sub) p.push(`${label}: ${name} subtotal ${subtotal}, charged ${sub}`);
    if (JSON.stringify(lines) !== JSON.stringify(want)) p.push(`${label}: ${name} lines ${JSON.stringify(lines)} expected ${JSON.stringify(want)}`);
    subtotals.push(subtotal ?? Number.NaN);
  }
  const total = totalOf(r.root, s);
  if (total !== c.grandTotalCents) p.push(`${label}: total ${total}, charged ${c.grandTotalCents}`);
  if (subtotals[0] + subtotals[1] !== total) p.push(`${label}: A ${subtotals[0]} + B ${subtotals[1]} != total ${total}`);
  return p;
}

// ---- the simple card (Review with Protect off, pay card, receipt, demo price details) ------------

/** The lines a simple card must show, in order, from the case's own constants. */
export function expectedSimple(c: Case, s: Surface): { line: string; cents: number }[] {
  const serviceFee = c.platformFeeCents + c.stateFeeCents + c.processingFeeCents;
  if (s === 'review') {
    // Review keeps the quote's operator lines (the rental, then its tax) and folds Drive Exotiq's
    // charge into one Service fee line. Protect is off here, so nothing else may sit in that charge.
    return [{ line: 'rental', cents: c.rentalCents }, ...(c.taxCents > 0 ? [{ line: 'operator-tax', cents: c.taxCents }] : []), { line: 'service-fee', cents: serviceFee }];
  }
  // The snapshot surfaces show the operator's charge as one Rental line (tax inside) and an
  // Exotiq Protect charge on its own line, never inside the service fee.
  return [{ line: 'rental', cents: c.operatorTotalCents }, ...(c.protectionTotalCents > 0 ? [{ line: 'protect', cents: c.protectionTotalCents }] : []), { line: 'service-fee', cents: serviceFee }];
}
/** The Service fee's parts as Review shows them (platform fee, state fee, card processing), from the case. */
export const expectedParts = (c: Case): { line: string; cents: number }[] => [
  { line: 'platform-fee', cents: c.platformFeeCents },
  ...(c.stateFeeCents > 0 ? [{ line: 'state-fee', cents: c.stateFeeCents }] : []),
  ...(c.processingFeeCents > 0 ? [{ line: 'processing', cents: c.processingFeeCents }] : []),
];

function simpleParity(label: string, r: Read, c: Case, s: Surface): string[] {
  const p: string[] = [];
  const rows = rowsOf(r.card!);
  for (const row of rows) p.push(...formatProblems(label, row, row.attrs['data-money-line']));
  const lines = rows.map((x) => ({ line: x.attrs['data-money-line'], cents: amountOf(x) }));
  const want = expectedSimple(c, s);
  if (JSON.stringify(lines) !== JSON.stringify(want)) p.push(`${label}: lines ${JSON.stringify(lines)} expected ${JSON.stringify(want)}`);
  const sum = lines.reduce((a, x) => a + (x.cents ?? 0), 0);
  const total = totalOf(r.root, s);
  if (total !== c.grandTotalCents) p.push(`${label}: total ${total}, charged ${c.grandTotalCents}`);
  if (sum !== total) p.push(`${label}: lines sum ${sum} != total ${total}`);
  // The Service fee's parts, where a surface shows them, add up to the line and match the charge.
  const fee = rows.find((x) => x.attrs['data-money-line'] === 'service-fee');
  const region = fee ? byAttr(fee, 'data-money', 'service-fee-parts')[0] : undefined;
  if (region) {
    // A part's figure is its own last figure (parts sit inside the region the line readers skip).
    const parts = byAttr(region, 'data-money-line').map((x) => ({ line: x.attrs['data-money-line'], cents: figureIn(x, true) }));
    for (const part of byAttr(region, 'data-money-line')) {
      const t = textOf(allFiguresOf(part).at(-1) ?? part);
      try { if (t !== moneyText(parseMoney(t))) p.push(`${label}: part ${part.attrs['data-money-line']} renders "${t}"`); } catch { p.push(`${label}: part ${part.attrs['data-money-line']} renders "${t}"`); }
    }
    if (JSON.stringify(parts) !== JSON.stringify(expectedParts(c))) p.push(`${label}: service-fee parts ${JSON.stringify(parts)} expected ${JSON.stringify(expectedParts(c))}`);
    const partSum = parts.reduce((a, x) => a + (x.cents ?? 0), 0);
    if (partSum !== amountOf(fee!)) p.push(`${label}: service-fee parts sum ${partSum}, the line shows ${amountOf(fee!)}`);
  } else if (s === 'review') p.push(`${label}: the Service fee shows no parts`);
  // A rate in the Rental label ("3 × $1,000") is the case's own rate and days, and is the rental.
  const rental = rows.find((x) => x.attrs['data-money-line'] === 'rental');
  const rate = rental ? /(\d+) × (\$[\d,]+(?:\.\d{2})?)/.exec(norm(textOf(rental))) : null;
  if (rate) {
    const [days, cents] = [Number(rate[1]), parseMoney(rate[2])];
    if (days !== c.days || cents !== c.dailyRateCents || days * cents !== c.rentalCents) p.push(`${label}: the rental reads ${rate[0]}, the case is ${c.days} × ${moneyText(c.dailyRateCents)} = ${moneyText(c.rentalCents)}`);
  }
  // Every other figure on the card is one of those amounts (the pay card's "Pay $X securely").
  const known = new Set([...lines.map((x) => x.cents), total, ...(rate ? [parseMoney(rate[2])] : [])]);
  for (const f of figuresOf(r.card!)) {
    let v: number;
    try { v = parseMoney(norm(textOf(f))); } catch { p.push(`${label}: a figure "${norm(textOf(f))}" that is not an amount`); continue; }
    if (!known.has(v)) p.push(`${label}: a figure ${norm(textOf(f))} that is neither a line nor the total`);
  }
  return p;
}

/**
 * AC2: every rendered amount equals the charged cents, on whichever card the surface wears. On the
 * confirmation pages the headline Total tile is checked too (T-7: it once showed the operator leg only).
 */
export function parityProblems(label: string, html: string, c: Case, s: Surface): string[] {
  const r = readCard(html, label);
  if (!r.card || r.problems.length) return r.problems;
  const p = r.layout === 'two-party' ? twoPartyParity(label, r, c, s) : simpleParity(label, r, c, s);
  if (s === 'paid' || s === 'mock') {
    const tile = tripTotalOf(r.root);
    if (tile !== c.grandTotalCents) p.push(`${label}: the trip tile's Total ${tile}, charged ${c.grandTotalCents}`);
  }
  return p;
}
