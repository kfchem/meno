/**
 * The names still being looked up once the Quick Add they were sent from
 * has closed (docs/EDITOR-2D.md, *Quick Add*): each in a pill of its own at
 * the page's bottom right, as a structure being made in 3D is said - what is
 * looked up, of whom, how long - with Stop, which lets it go. Gone as it is
 * answered: what it brings, or did not, says itself.
 */
import { AnimatePresence, motion } from "motion/react";
import { DURATION, EASE_SLIDE, RISE } from "../../../theme/motion";
import type { LookUpUnderWay } from "../quickAddSmiles";
import { goingOnSaid } from "../lookUpUnderWay";
import { Elapsed } from "./Elapsed";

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
