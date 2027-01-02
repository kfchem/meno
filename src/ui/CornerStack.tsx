/**
 * What stands at the page's bottom right: one stack, up from the corner
 * (./pageCorner), each thing over the one below it, the same distance
 * apart. At the bottom what a workspace says is under way (`InCorner`,
 * `CornerPill`: a structure made in 3D, atoms mapped) and the PDFs being
 * analyzed (./AnalysisPills), over it the notices
 * and the network's cards (./network/NetworkToasts). Nothing else is placed
 * there: a thing with a place of its own would lie on these, or under them.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { NOTICES_WIDTH, usePageCorner } from "./pageCorner";
import { DURATION, EASE, FADE, LEAVE, RISE } from "./theme/motion";

/** The stack, its right edge `right` from the window's (./pageCorner `cornerRight`): `children` its cards; with `talk`, a talk given in the window, nothing under way is said. It goes along with a panel as that slides; where its place changes at once by more than its own width - a panel come to have no room beside it, or to have it again - it goes there over a move's time, from where it is seen. */
export function CornerStack({ right, talk = false, children }: { right: number; talk?: boolean; children?: ReactNode }) {
  const stands = usePageCorner((s) => s.stands);
  const less = useReducedMotion();
  const stack = useRef<HTMLDivElement>(null);
  const was = useRef(right);
  useLayoutEffect(() => {
    const by = right - was.current;
    was.current = right;
    const el = stack.current;
    if (less || !el?.animate || Math.abs(by) <= NOTICES_WIDTH) return;
    const seen = by + (Number.parseFloat(getComputedStyle(el).translate) || 0);
    const way = el.animate([{ translate: `${seen}px 0` }, { translate: "0 0" }], { duration: DURATION.move * 1000, easing: `cubic-bezier(${EASE.join(",")})` });
    way.id = "corner";
    for (const a of el.getAnimations()) if (a !== way && a.id === "corner") a.cancel();
  }, [right, less]);
  return (
    <div ref={stack} className="absolute bottom-3 z-[90] flex flex-col w-80 pointer-events-none" style={{ right }}>
      <div className="flex flex-col gap-2">{children}</div>
      {/* (each brings its own distance to what is over it, so that with none here the cards stand in the corner) */}
      <div ref={stands} className={talk ? "hidden" : "flex flex-col items-end"} />
    </div>
  );
}

/** What a workspace says is under way, put in the stack: `CornerPill`s, in the motion library's `AnimatePresence`. */
export function InCorner({ children }: { children: ReactNode }) {
  const under = usePageCorner((s) => s.under);
  return under && createPortal(children, under);
}

/** One of them, one line: coming and going, it makes its room and gives it up over the time it fades, so that what stands over it moves along. `said`: what it says, told again as that changes, and its width then eased. */
export function CornerPill({ said, className = "px-3 py-1.5", children }: { said: string; className?: string; children: ReactNode }) {
  return (
    <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0, transition: LEAVE }} transition={{ duration: DURATION.base, ease: EASE }}>
      <div className="pt-2">
        <motion.div {...RISE} layout layoutDependency={said} role="status" className={`pointer-events-auto relative flex items-center gap-2 whitespace-nowrap rounded-full border border-gh-line bg-white/95 shadow-sm text-xs text-gh-gray ${className}`}>
          {children}
        </motion.div>
      </div>
    </motion.div>
  );
}

/**
 * A pill's words: new ones are there from the first frame, the old faded over them out of the line, so that the pill, measured as they
 * change, eases to their width - taken one after the other, they came in once it had been measured, and it widened in one frame.
 * `of`: the phrase they are, where a number in it goes on: new numbers of one phrase take the old's place, and fade nothing.
 */
export function PillWords({ children, of = children }: { children: string; of?: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={of} {...FADE} className="block">
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

/** A pill's *Stop*, at its right end: the same for whatever is under way. */
export function PillStop({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="shrink-0 rounded-full px-2 py-0.5 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base">
      Stop
    </button>
  );
}

/** The phrase words are, whatever numbers stand in them (`PillWords` `of`). */
export const phraseOf = (words: string): string => words.replace(/[\d.,]+/g, "");
