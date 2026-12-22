/**
 * The names still being looked up once the Quick Add they were sent from
 * has closed (docs/EDITOR-2D.md, *Quick Add*): each in a pill of its own at
 * the page's bottom right, as a structure being made in 3D is said - what is
 * looked up, of whom, how long - with Stop, which lets it go. Gone as it is
 * answered: what it brings, or did not, says itself.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { DURATION, EASE_SLIDE, RISE } from "../../../theme/motion";
import { listSaid } from "../chem/nameLookup";
import type { LookUpUnderWay } from "../quickAddSmiles";
import { Elapsed } from "./Elapsed";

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
  void under.done.then(() => {
    clearTimeout(timer);
    set((all) => (all.includes(under) ? all.filter((u) => u !== under) : all));
  });
}

/** What a look-up going on says: "Looking up “aspirin” at PubChem…". */
export const goingOnSaid = (under: Pick<LookUpUnderWay, "name" | "services">): { before: string; name: string; after: string } => ({ before: "Looking up “", name: under.name, after: `” at ${listSaid(under.services)}…` });

/** The pills, over those at the page's bottom right that say what else is under way (`right`, `bottom`: where they stand, in pixels from the page's edges - eased up and down as those come and go). */
export function LookUpsGoingOn({ goingOn, right, bottom }: { goingOn: readonly LookUpUnderWay[]; right: number; bottom: number }) {
  return (
    <motion.div initial={false} animate={{ bottom }} transition={{ duration: DURATION.move, ease: EASE_SLIDE }} className="absolute z-50 flex flex-col items-end gap-2 pointer-events-none" style={{ right }}>
      <AnimatePresence>
        {goingOn.map((u) => {
          const said = goingOnSaid(u);
          return (
            <motion.div key={u.since} {...RISE} layout role="status" className="pointer-events-auto flex max-w-[24rem] items-center gap-2 rounded-full border border-gh-line bg-white/95 shadow-sm pl-3 pr-1.5 py-1 text-xs text-gh-gray">
              {/* (a long name shortened, the words about it whole) */}
              <span className="flex min-w-0 whitespace-pre">
                <span>{said.before}</span>
                <span className="truncate">{said.name}</span>
                <span>{said.after}</span>
              </span>
              <Elapsed since={u.since} />
              <button onClick={u.stop} className="shrink-0 rounded-full px-2 py-0.5 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base">
                Stop
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </motion.div>
  );
}
