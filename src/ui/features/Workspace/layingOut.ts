/**
 * What is being laid out for the chemist, said on the page while it takes longer than a moment (docs/EDITOR-2D.md, *Laid out while you
 * draw*): a paste, a compound found by its name, a Clean-up, *Draw flat*. Most are laid out in far under a second and nothing is said; a
 * protein's chain or a dozen large structures take minutes, and an empty page would not tell that anything is to come.
 */
import { useCallback, useEffect, useRef, useState } from "react";

/** How long something is laid out before it is said, in ms: what is done sooner flashes nothing. (What is on the page drawn afresh, longer: chem/useCleanUpUnderWay.) */
export const LAYING_SAID_AFTER_MS = 250;

/** One thing being laid out: a structure to come onto the page (`arriving`), or what is on it drawn afresh. */
export type Laying = {
  what: "arriving" | "clean-up" | "flat";
  /** Since when, in ms. */
  since: number;
  /** How to let go of it. */
  stop: () => void;
  /** Whether it is said elsewhere now: under Quick Add's field, or by its look-up's own card. */
  elsewhere?: () => boolean;
  /** How many structures it is, where more than one: a list's. */
  count?: number;
};

/** One line of what is being laid out, its kind's things together: its words, since when the first of them, and how to let go of them all. */
export type LayingLine = { what: Laying["what"]; said: string; since: number; stop: () => void };

/** What is said of the things being laid out, a line a kind. */
export function layingLines(all: readonly Laying[]): LayingLine[] {
  const here = all.filter((l) => !l.elsewhere?.());
  return (["arriving", "clean-up", "flat"] as const).flatMap((what) => {
    const mine = here.filter((l) => l.what === what);
    if (!mine.length) return [];
    const n = mine.reduce((sum, l) => sum + (l.count ?? 1), 0);
    const said = what === "clean-up" ? "Cleaning up…" : what === "flat" ? "Drawing flat…" : n === 1 ? "Laying out the structure…" : `Laying out ${n} structures…`;
    return [{ what, said, since: Math.min(...mine.map((l) => l.since)), stop: () => mine.forEach((l) => l.stop()) }];
  });
}

/** `on` once it has been so for a moment (`LAYING_SAID_AFTER_MS`): since when, or null. */
export function useSinceAMoment(on: boolean): number | null {
  const [since, setSince] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const began = Date.now();
    const timer = setTimeout(() => setSince(began), LAYING_SAID_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSince(null);
    };
  }, [on]);
  return since;
}

/**
 * What a page is laying out: `begun` says that something is - said once it has taken `after` ms - and gives what says that it no longer is;
 * `shown`, those being laid out for longer than that. *Stop* ends its line itself, not waiting for the work to say so: no line is left that
 * cannot be taken off. The page closed, every one is let go of.
 */
export function useLayingOut(): { shown: readonly Laying[]; begun: (one: Omit<Laying, "since">, after?: number) => () => void } {
  const all = useRef<Laying[]>([]);
  const [shown, setShown] = useState<readonly Laying[]>([]);
  const begun = useCallback((one: Omit<Laying, "since">, after = LAYING_SAID_AFTER_MS) => {
    const ended = () => {
      clearTimeout(timer);
      all.current = all.current.filter((l) => l !== mine);
      setShown((s) => (s.includes(mine) ? s.filter((l) => l !== mine) : s));
    };
    const stop = () => {
      ended();
      one.stop();
    };
    const mine: Laying = { ...one, stop, since: Date.now() };
    all.current.push(mine);
    const timer = setTimeout(() => setShown((s) => [...s, mine]), after);
    return ended;
  }, []);
  useEffect(() => () => all.current.splice(0).forEach((l) => l.stop()), []);
  return { shown, begun };
}
