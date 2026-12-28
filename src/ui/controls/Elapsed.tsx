import { AnimatePresence, motion } from "motion/react";
import { FADE } from "../theme/motion";
import { useSeconds } from "./seconds";

/** How long something has been going, in whole seconds, once it has gone two: said beside what it is, after `before` where something is said before it. */
export function Elapsed({ since, before = "" }: { since: number; before?: string }) {
  const [s] = useSeconds([since]);
  return (
    <AnimatePresence initial={false}>
      {s >= 2 && (
        <motion.span key="elapsed" {...FADE} className="shrink-0 whitespace-nowrap tabular-nums">
          {before}
          {s} s
        </motion.span>
      )}
    </AnimatePresence>
  );
}
