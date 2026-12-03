'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ctaClassName, microLabelClassName } from '@/components/browse/tokens';

/*
 * GOLD MOCK (2026-12-01): the pieces the three booking steps share when they wear the look of the
 * Figma renter app (file "Drive Exotiq - Renter App", frames Checkout 423:16996, Select dates
 * 352:8887, Create account 548:24308). Tokens come from the file's own variables: metallic gold
 * #B48F4A, card grey #141414 on a hairline, grey/800 #1F1F1F for wells and strips, 24px card radius,
 * Dfaalt SemiBold for display type. A look only: no step's words, figures or behaviour change.
 */
/* Demo 2026-12-02: one gold across the site. The Figma file's #B48F4A is darker than the site's
   gold and reads weaker as text on near-black, so the flow uses the site gold (tone.gold) through
   its Tailwind token; nothing here restates it as a literal. */
export const goldText = 'text-gold';
export const goldCard = 'rounded-3xl border border-line bg-surface';
/* Demo 2026-12-02: headings in Inter semibold, the same face as the rest of the page (Dfaalt stays in the logo only). */
export const goldDisplay = { fontFamily: "var(--font-drive-inter), system-ui, -apple-system, sans-serif", fontWeight: 600, letterSpacing: '-0.015em' } as const;
/** The Figma sign-up field: no box around the form, a 52px field on card grey, gold edge on focus. */
export const goldFieldClassName =
  'mt-1.5 w-full rounded-2xl border border-white/[.08] bg-surface px-4 py-3.5 text-body-lg text-ink outline-none transition placeholder:text-faint/[.85] hover:border-white/20 focus:border-gold focus-visible:ring-2 focus-visible:ring-gold/40 aria-[invalid=true]:border-danger/70 [color-scheme:dark]';

/**
 * A step's title, with an optional line under it. The step count ("Step 1 of 3") is still in the
 * markup right before the title, for a screen reader arriving at the heading; it is not drawn,
 * because the named progress bar directly above already shows it.
 */
export function GoldTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: ReactNode }) {
  return (
    <div className="mb-5 sideways:mb-3">
      <div className="sr-only">{eyebrow}</div>
      {/* One line on a 320px phone too: the smaller step below 360px keeps the calendar on the first screen. */}
      <h1 className="text-heading leading-tight text-ink max-[359px]:text-title sideways:text-title" style={goldDisplay}>{title}</h1>
      {sub && <p className="mt-1.5 text-body text-muted">{sub}</p>}
    </div>
  );
}

/** The Figma frame's detail row: a round icon well, a small label, the value under it. */
export function DetailRow({ icon: Icon, label, value, action, top = false }: { icon: LucideIcon; label: ReactNode; value?: ReactNode; action?: ReactNode; top?: boolean }) {
  return (
    <div className={`flex gap-3 ${top ? 'items-start' : 'items-center'}`}>
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-surface2 text-ink">
        <Icon size={20} strokeWidth={1.6} />
      </span>
      <div className={`min-w-0 flex-1 ${top ? 'pt-0.5' : ''}`}>
        {typeof label === 'string' ? <div className="text-body-sm text-faint">{label}</div> : label}
        {typeof value === 'string' ? <div className="mt-0.5 text-body text-ink">{value}</div> : value}
      </div>
      {action}
    </div>
  );
}

/** PrimaryButton's behaviour (inert vs soft-disabled) in the Figma frame's pill shape. Dark text on
 *  the gold, not the frame's white: white on this gold is about 3:1, dark is about 6:1. The fill,
 *  hover and press are the shared CTA recipe (MP-16), so a disabled or soft-disabled pill does not
 *  react to the pointer and the press stays still under reduced motion. */
export function GoldPill({ children, onClick, disabled = false, softDisabled = false }: { children: ReactNode; onClick?: () => void; disabled?: boolean; softDisabled?: boolean }) {
  const soft = softDisabled && !disabled;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-disabled={soft ? true : undefined}
      className={`w-full rounded-full px-5 py-4 text-body-lg font-semibold ${ctaClassName} disabled:cursor-not-allowed disabled:opacity-45 ${soft ? 'cursor-not-allowed opacity-45' : ''}`}
      style={goldDisplay}
    >
      {children}
    </button>
  );
}
