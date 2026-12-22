/**
 * The names still being looked up once the Quick Add they were sent from
 * has closed, kept for the page to say (./components/LookUpsGoingOn).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { listSaid } from "./chem/nameLookup";
import type { LookUpUnderWay } from "./quickAddSmiles";

/** How long after Quick Add closed a look-up still going is said on the page, in ms: one answered sooner shows nothing. */
export const GOES_ON_MS = 250;

/** The look-ups that go on past their Quick Add, those said on the page; and what hears of one as its Quick Add closes. */
export function useLookUpsGoingOn(): { goingOn: readonly LookUpUnderWay[]; goesOn: (under: LookUpUnderWay) => void } {
  const [goingOn, setGoingOn] = useState<readonly LookUpUnderWay[]>([]);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const goesOn = useCallback((under: LookUpUnderWay) => {
    goesOnSaid(under, (change) => here.current && setGoingOn(change));
  }, []);
  return { goingOn, goesOn };
}

/** A look-up put among those said on the page once `GOES_ON_MS` have gone by with it still going, and taken out as it ends. */
export function goesOnSaid(under: LookUpUnderWay, set: (change: (all: readonly LookUpUnderWay[]) => readonly LookUpUnderWay[]) => void): void {
  const timer = setTimeout(() => set((all) => [...all, under]), GOES_ON_MS);
  const ended = () => {
    clearTimeout(timer);
    set((all) => (all.includes(under) ? all.filter((u) => u !== under) : all));
  };
  void under.done.then(ended, ended);
}

/** What a look-up going on says: "Looking up “aspirin” at PubChem…". */
export const goingOnSaid = (under: Pick<LookUpUnderWay, "name" | "services">): { before: string; name: string; after: string } => ({ before: "Looking up “", name: under.name, after: `” at ${listSaid(under.services)}…` });
