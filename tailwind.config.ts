import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
// The palette is defined once, in components/browse/tokens.ts (MP-15). Relative
// path on purpose: Tailwind loads this file with its own TS loader, not webpack,
// so the `@/` alias does not resolve here.
import { tone } from "./components/browse/tokens";

const config: Config = {
  // MP-11 review: every hover: utility compiles under @media (hover: hover), so a
  // tap on a phone never triggers the card lift, the photo zoom or chip hover
  // and leaves it stuck until the next touch.
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // bg-ground, text-muted, border-line2, ring-gold/60 ... (keys as in `tone`).
      colors: {
        ...tone,
        /* LEGACY:begin referenced only by app/globals.css @apply (body background and
           text, site-wide scrollbar track and thumb); retire with the marketplace
           mockup (T-2) */
        "deep-black": "#000000",
        "jet-grey": "#1B1B1B",
        "pure-white": "#FFFFFF",
        graphite: "#3A3A3A",
        /* LEGACY:end */
      },
      // One type scale, paired line-heights (MP-15), listed small to large. This order
      // does NOT decide which step wins when two meet on one element: Tailwind 3.4.19
      // emits one plugin's utilities sorted by class name, so the alphabetically later
      // step wins (title beats heading and display). To pair two steps on one element
      // (a component's own step plus a caller's), give the caller's under a breakpoint
      // variant, e.g. max-lg: and lg:, which are emitted after base utilities.
      fontSize: {
        // Legibility pass (2026-11): written in rem (1rem = 16px at the default) so a reader's own
        // text-size setting works; the two smallest steps are both 11px, in medium weight, because
        // thin light strokes on near-black look weaker than their contrast number. Nothing is
        // smaller than 11px (tests/design/legibility.test.ts).
        micro: ["0.6875rem", { lineHeight: "1.4", fontWeight: "500" }],
        label: ["0.6875rem", { lineHeight: "1.45", fontWeight: "500" }],
        "body-sm": ["0.8125rem", { lineHeight: "1.5" }],
        body: ["0.9375rem", { lineHeight: "1.5" }],
        "body-lg": ["1rem", { lineHeight: "1.5" }],
        "title-sm": ["1.125rem", { lineHeight: "1.4" }],
        title: ["1.375rem", { lineHeight: "1.35" }],
        heading: ["1.75rem", { lineHeight: "1.3" }],
        display: ["2.25rem", { lineHeight: "1.2" }],
        "display-lg": ["3rem", { lineHeight: "1.1" }],
        "display-xl": ["3.5rem", { lineHeight: "1.05" }],
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        /* LEGACY:begin font-mont x23 in components/marketplace/* (the marketplace-mode
           deploy loads Montserrat through the gated <link> in app/layout.tsx); retire
           with the mockup (T-2) */
        mont: ['"Montserrat"', 'sans-serif'],
        /* LEGACY:end */
      },
      // The content-photo loading shimmer (MP-18, components/browse/photoPlaceholder.tsx): a soft
      // band sweeping under the photo. Bounded: 7 runs of 1.6s (11.2s) and then still, so a photo
      // that never arrives does not shimmer forever. No fill mode: it ends on the neutral frame.
      keyframes: {
        photoShimmer: {
          "0%": { backgroundPosition: "100% 0" },
          "100%": { backgroundPosition: "0% 0" },
        },
      },
      animation: {
        "photo-shimmer": "photoShimmer 1.6s ease-in-out 7",
      },
    },
  },
  plugins: [
    // `sideways:` is a screen that is wide, short, and below the laptop layout: a phone held on its
    // side, and a small tablet or a folding phone held that way. Owner decision 2026-12-02 (he held
    // his own phone sideways and the pages stayed a narrow column in the middle of the screen):
    // these sizes get a layout of their own, in two columns.
    // The lower width bound matters: on an upright phone the on-screen keyboard can leave a window
    // that is wider than it is tall, and that must not count. The height bound is 45em (720px at
    // the usual text size), 2026-12-03: it was 31.25em, and a window 500 to 720px tall and under
    // 1024px wide got neither this layout nor room for the upright one (a car page there was a
    // photo and a bar). From 45em up the upright tablet column takes over (`roomy` in PhoneViewport
    // names the same number). A named variant, not a raw screen: a raw screen would switch off
    // `max-lg:` and the other max- variants the pages rely on.
    plugin(({ addVariant }) => addVariant("sideways", "@media (min-width: 568px) and (max-width: 1023.98px) and (max-height: 45em)")),
    // `roomy:` is the other side of that height: a screen at least 568px wide and taller than 45em.
    // That is a tablet held upright (the 720px column) and everything larger. It is for the few
    // places where a phone gets a compact control only because it is short of room and a tablet
    // is not: the pickup times on the Dates step are one line over the phone's own picker on a
    // phone, and the row of times everywhere `roomy:` or `lg:` holds (owner, 2026-12-03, with an
    // iPad in each hand: the control changed when he turned the tablet).
    plugin(({ addVariant }) => addVariant("roomy", "@media (min-width: 568px) and (min-height: 45.01em)")),
  ],
};
export default config;
