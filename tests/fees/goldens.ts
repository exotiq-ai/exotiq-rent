// MP-26 golden helpers (AC5, AC8, AC19). Not a test file. The slicers take server-rendered markup
// and return byte-exact substrings (element offsets from parseHtml), and the cuts replace only the
// places this ticket changes with fixed placeholders, so a golden recorded from the base compares
// equal to the same render after the change.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type El, classes, elements, hasClass, norm, outer, parseHtml, textOf } from './fixtures';

export const REPO = fileURLToPath(new URL('../../', import.meta.url));
export const GOLDEN_DIR = fileURLToPath(new URL('./golden/', import.meta.url));
export const BASE_JSON = join(GOLDEN_DIR, 'base.json');

/** AC19's four and AC5's two; MP-17 retired the two step-strip goldens. */
export const GOLDEN_FILES = [
  'dates-step.html',
  'driver-step.html',
  'sticky-footer.html',
  'panel-header-row.html',
  'protect-switch-on.html',
  'protect-switch-off.html',
] as const;
export type GoldenFile = (typeof GOLDEN_FILES)[number];

export const sha256 = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');
export const readGolden = (name: GoldenFile): string => readFileSync(join(GOLDEN_DIR, name), 'utf8');
export const goldenExists = (name: GoldenFile) => existsSync(join(GOLDEN_DIR, name));
export const git = (...args: string[]): string => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim();

/** Replace each element's inner markup with a placeholder (ranges applied right to left). */
export function cutInner(html: string, cuts: [El | undefined, string][]): string {
  const found = cuts.map(([el, label]) => {
    if (!el) throw new Error(`cut target missing: ${label}`);
    return [el, label] as const;
  });
  let out = html;
  for (const [el, label] of [...found].sort((a, b) => b[0].innerStart - a[0].innerStart)) out = out.slice(0, el.innerStart) + label + out.slice(el.innerEnd);
  return out;
}

/**
 * A step's eyebrow: the element right before the step's h1 in its header block. StepHeader's `mb-4`
 * block until 2026-12-01; the gold look's GoldTitle (`mb-5`) since, with the same eyebrow-then-title order.
 */
export const eyebrowEl = (root: El): El | undefined => {
  const h1 = elements(root).find((e) => e.tag === 'h1');
  const siblings = h1?.parent?.children.filter((c): c is El => typeof c !== 'string') ?? [];
  const at = h1 ? siblings.indexOf(h1) : -1;
  return at > 0 ? siblings[at - 1] : undefined;
};
/**
 * The identity sentence under "ID check comes after booking": the heading's sibling `p` until
 * 2026-12-01, the gold look's detail row (the heading and the sentence are its label and value) since.
 */
export const identitySentenceEl = (root: El): El | undefined => {
  const heading = elements(root).find((e) => (e.tag === 'div' || e.tag === 'span') && norm(textOf(e)) === 'ID check comes after booking');
  const box = heading?.parent;
  const sibling = box?.children.find((c): c is El => typeof c !== 'string' && c !== heading && (c.tag === 'p' || c.tag === 'span'));
  return sibling;
};

/**
 * The Dates calendar (MP-25): the pickup and return pills, the navigation row, the weekday row and
 * the month pager; everything from the end of the step header to the end of the calendar card.
 * Until 2026-12-02 the range ended at the hint line under the card ("Tap your pickup day, then your
 * return day"); that line now shows only when it has something to explain, so the card's own end
 * (the box around the month pager) is the anchor.
 */
export function calendarRange(root: El): { start: number; end: number } | undefined {
  const header = eyebrowEl(root)?.parent;
  const card = elements(root).find((e) => e.attrs['data-calendar'] === 'viewport')?.parent;
  return header && card && header.end <= card.start ? { start: header.end, end: card.end } : undefined;
}
/** DatesStep with its eyebrow cut and its calendar cut to one placeholder (MP-25: tests/polish pins the pager). */
export function cutDates(html: string): string {
  const root = parseHtml(html);
  const calendar = calendarRange(root);
  const eyebrow = eyebrowEl(root);
  if (!calendar) throw new Error('cut target missing: «calendar»');
  if (!eyebrow) throw new Error('cut target missing: «eyebrow»');
  // The calendar sits after the eyebrow, so cutting it first leaves the eyebrow's offsets valid.
  return cutInner(`${html.slice(0, calendar.start)}«calendar»${html.slice(calendar.end)}`, [[eyebrow, '«eyebrow»']]);
}
/**
 * Replace each element WHOLE (opening tag through closing tag, or the single tag of a void element)
 * with a placeholder, ranges applied right to left. cutInner cannot do this for an <input/>: a void
 * element has innerStart == innerEnd == end, so the label would land after the element, not in place of it.
 */
export function cutOuter(html: string, cuts: [El | undefined, string][]): string {
  const found = cuts.map(([el, label]) => {
    if (!el) throw new Error(`cut target missing: ${label}`);
    return [el, label] as const;
  });
  let out = html;
  for (const [el, label] of [...found].sort((a, b) => b[0].start - a[0].start)) out = out.slice(0, el.start) + label + out.slice(el.end);
  return out;
}

/** DriverStep's Date of birth and Phone inputs, found by what they are (autocomplete, type), not by their hints or classes. */
export const dobInputEl = (root: El): El | undefined => elements(root).find((e) => e.tag === 'input' && e.attrs.autoComplete === 'bday');
export const phoneInputEl = (root: El): El | undefined => elements(root).find((e) => e.tag === 'input' && e.attrs.type === 'tel');

/**
 * DriverStep with its eyebrow and identity sentence cut (inner) and its Date of birth and Phone inputs
 * cut whole (MP-24: their hints, classes and attributes are tests/clips/clips.hints.test.tsx's to pin,
 * so a hint change no longer turns this golden red). The whole-element cuts run first and the markup is
 * re-parsed, because the inner cuts' offsets are only valid for the markup they were read from.
 */
export function cutDriver(html: string): string {
  const root = parseHtml(html);
  const cutInputs = cutOuter(html, [[dobInputEl(root), '«dob-input»'], [phoneInputEl(root), '«phone-input»']]);
  const again = parseHtml(cutInputs);
  return cutInner(cutInputs, [[eyebrowEl(again), '«eyebrow»'], [identitySentenceEl(again), '«identity-sentence»']]);
}

/** The flow's progress (MP-17): it sits where the step strip sat, right after the header row. */
export const progressEl = (root: El): El | undefined => elements(root).find((e) => e.tag === 'nav' && e.attrs['data-chrome'] === 'progress');

/** The panel frame's header row through the progress, the progress replaced by a placeholder. */
export function panelHeaderRow(html: string): string {
  const root = parseHtml(html);
  // 44px columns since 2026-12-02 (full-size Back and Close); 40px before.
  const row = elements(root).find((e) => e.tag === 'div' && hasClass(e, 'grid', 'flex-shrink-0', 'grid-cols-[2.75rem_minmax(0,1fr)_2.75rem]'));
  const progress = progressEl(root);
  if (!row || !progress) throw new Error('panel header row or progress element not found');
  return `${html.slice(row.start, progress.start)}«step-strip»`;
}

/** The Protect switch block: the hairline section that holds the role="switch" button, title, subtitle and all. */
export function switchBlockEl(root: El): El | undefined {
  const button = elements(root).find((e) => e.tag === 'button' && e.attrs.role === 'switch' && e.attrs['aria-label'] === 'Exotiq Protect');
  for (let n = button?.parent ?? null; n; n = n.parent) if (n.tag === 'div' && classes(n).join(' ') === 'mt-4 border-t border-line pt-4') return n;
  return undefined;
}
export function switchBlock(html: string): string {
  const el = switchBlockEl(parseHtml(html));
  if (!el) throw new Error('Protect switch block not found');
  return outer(html, el);
}
