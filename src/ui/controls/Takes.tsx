import { useLayoutEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { usePage } from "../page";
import { FADE } from "../theme/motion";
import { placeList } from "./place";

/**
 * What a number field takes (`said`: number `rangeSaid`), in one short line
 * under it while its edge says that it refused what was typed, and gone with
 * that edge (docs/LOOK.md, Controls). Over the page, as an open list is, so
 * that nothing moves for it and no card cuts it; it takes no pointer.
 */
export default function Takes({ field, refused, said }: { field: RefObject<HTMLElement | null>; refused: boolean; said: string }) {
  // (nothing for a field that has refused nothing)
  const once = useRef(refused);
  const page = usePage();
  if (refused) once.current = true;
  if (!once.current || typeof document === "undefined") return null;
  return createPortal(<AnimatePresence>{refused && <Line key="takes" field={field} said={said} />}</AnimatePresence>, page.layer);
}

function Line({ field, said }: { field: RefObject<HTMLElement | null>; said: string }) {
  const line = useRef<HTMLDivElement>(null);
  // (kept with its field, on a card that moves with the page)
  useLayoutEffect(() => {
    let frame = 0;
    const follow = () => {
      if (field.current && line.current) {
        const at = placeList(field.current.getBoundingClientRect(), { width: line.current.offsetWidth, height: line.current.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
        line.current.style.left = `${at.left}px`;
        line.current.style.top = `${at.top}px`;
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [field]);
  return (
    <motion.div {...FADE} ref={line} role="status" className="fixed z-[1000] w-max max-w-[22rem] rounded-md border border-gh-line bg-white px-2 py-1 text-[11px] text-gh-black shadow-sm pointer-events-none">
      {said}
    </motion.div>
  );
}
