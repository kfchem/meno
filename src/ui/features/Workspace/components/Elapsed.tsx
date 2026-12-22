import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FADE } from "../../../theme/motion";

/** How long something has been going, in whole seconds, once it has gone two: said beside what it is. */
export function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const s = Math.floor((now - since) / 1000);
  return (
    <AnimatePresence initial={false}>
      {s >= 2 && (
        <motion.span key="elapsed" {...FADE} className="shrink-0 whitespace-nowrap tabular-nums">
          {s} s
        </motion.span>
      )}
    </AnimatePresence>
  );
}
