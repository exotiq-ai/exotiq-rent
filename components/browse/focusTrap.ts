'use client';

import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The controls Tab can reach inside `root`, in order: rendered, enabled, not taken out of the order. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && !el.closest('[inert]') && el.getClientRects().length > 0);
}

/**
 * Keeps keyboard focus inside a modal surface while it is open. A dialog that covers the page
 * must not let Tab walk into the controls it hides: Tab from the last control goes to the first,
 * Shift+Tab from the first goes to the last, and a Tab that starts outside comes in.
 */
export function useFocusTrap(ref: RefObject<HTMLElement>, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const root = ref.current;
      if (!root) return;
      const stops = tabStops(root);
      if (stops.length === 0) {
        event.preventDefault();
        return;
      }
      const first = stops[0];
      const last = stops[stops.length - 1];
      const current = document.activeElement;
      const inside = current instanceof Node && root.contains(current);
      if (event.shiftKey ? !inside || current === first : !inside || current === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [ref, on]);
}
