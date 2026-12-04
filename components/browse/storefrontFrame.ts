// The storefront on a short, wide screen (`sideways:` in tailwind.config.ts). Classes for the frame.
// The screen is too short to give the lockup a bar of its own and the car count a row of its own:
// they join the operator's line, so the first screen is one row and then the cars, names and prices
// included. The frame takes its page's height and the window scrolls, so that row scrolls away with
// the page (the bar used to stay, a seventh of the screen). The lockup's bar shrinks to the lockup,
// at the left end; the page is pulled up by the bar's height so its first row sits beside the
// lockup, and that row's heading is indented by the lockup's width to clear it.
// The lockup is lifted above that row (the row's padding would take its taps), but only as far as
// layer 10: the dates and filters row is layer 20 (the page says so), and the date picker opens
// from inside it. At layer 30 the lockup was drawn over the open picker and took the taps meant
// for its Close button on a small phone (seen in Safari on an iPhone 16e, 2026-12-03).
export const storefrontSidewaysFrameClassName = [
  'sideways:h-auto sideways:min-h-dvh sideways:overflow-visible',
  'sideways:[&>[data-chrome=mobile-bar]]:z-10 sideways:[&>[data-chrome=mobile-bar]]:-ml-2 sideways:[&>[data-chrome=mobile-bar]]:w-fit sideways:[&>[data-chrome=mobile-bar]]:self-start sideways:[&>[data-chrome=mobile-bar]]:px-0 sideways:[&>[data-chrome=mobile-bar]]:pb-0 sideways:[&>[data-chrome=mobile-bar]]:pt-2',
  'sideways:[&>div:last-child]:-mt-[3.25rem]',
  'sideways:[&_[data-scroll-root]]:overflow-visible sideways:[&_[data-scroll-root]]:px-0 sideways:[&_[data-scroll-root]]:pt-0',
].join(' ');
