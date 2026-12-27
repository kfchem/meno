/**
 * What stands at the page's bottom right: one stack, up from the corner
 * (./pageCorner), each thing over the one below it, the same distance
 * apart. At the bottom what a workspace says is under way (`InCorner`,
 * `CornerPill`: a structure made in 3D, atoms mapped), over it the notices
 * and the network's cards (./network/NetworkToasts). Nothing else is placed
 * there: a thing with a place of its own would lie on these, or under them.
 */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { usePageCorner } from "./pageCorner";
import { DURATION, EASE, LEAVE, RISE } from "./theme/motion";

/** The stack, its right edge `right` from the window's (./pageCorner `cornerRight`): `children` its cards; with `talk`, a talk given in the window, nothing under way is said. */
export function CornerStack({ right, talk = false, children }: { right: number; talk?: boolean; children?: ReactNode }) {
  const stands = usePageCorner((s) => s.stands);
  return (
    <div className="absolute bottom-3 z-[90] flex flex-col w-80 pointer-events-none" style={{ right }}>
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
