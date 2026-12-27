import { useEffect, useState, type RefObject } from "react";
import { DURATION, EASE } from "../theme/motion";

/** How long a field that refused what was typed is marked, the value it went back to fading in. */
export const REFUSED_MS = 1600;

/** What a field went back to, coming in. */
export const fadeBack = (field: HTMLElement | null): void => void field?.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: DURATION.base * 1000, easing: `cubic-bezier(${EASE.join(",")})` });

/**
 * A field of its own - no `NumberField` - that goes back from what it does not take (docs/LOOK.md, Controls): whether it is marked for it
 * now, what it takes said under it as long (./Takes), and what marks it, or lets go of the mark as it is typed in again.
 */
export function useRefused(field: RefObject<HTMLElement | null>): [refused: boolean, refuse: (on: boolean) => void] {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!at) return;
    const t = window.setTimeout(() => setAt(0), REFUSED_MS);
    return () => window.clearTimeout(t);
  }, [at]);
  return [
    at > 0,
    (on) => {
      setAt((n) => (on ? n + 1 : 0));
      if (on) fadeBack(field.current);
    },
  ];
}
