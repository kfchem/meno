import { motion } from "motion/react";
import { useLeaving } from "../../theme/leaving";
import { DROP } from "../../theme/motion";
import { useEffect, useRef } from "react";
import { askWords, type Open } from "./chem/blocks3d";
import { useInFront } from "../../layouts/inFront";
import { useHost } from "../../../lib/page/host";

/**
 * Asked before a structure is made in 3D when some of its stereo is drawn
 * without a configuration - those centres and bonds ringed on the drawing
 * meanwhile: every stereoisomer they make (only where each structure has at
 * most MOST_ISOMERS - chem/make3d `askWords`), one of them, or none for now,
 * to draw them first. A card over the canvas, not a dialog, so that what it
 * asks about stays in view.
 */
export default function Ask3D({
  open,
  onAll,
  onOne,
  onCancel,
}: {
  open: Open[];
  onAll: () => void;
  onOne: () => void;
  onCancel: () => void;
}) {
  const host = useHost();
  const allRef = useRef<HTMLButtonElement>(null);
  // (the keys given to All as it opens - to One where All is not offered, once: not again each time the canvas
  // round it is drawn, which took them from wherever they had been put)
  useEffect(() => {
    allRef.current?.focus();
  }, []);
  // (Escape cancels while its tab is in front: in another tab it is that tab's, the card waiting)
  const inFront = useInFront();
  // (as it goes it is answered: no key, no second click is its)
  const { leaving, held } = useLeaving();
  useEffect(() => {
    if (!inFront || leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onCancel();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [onCancel, inFront, leaving, host]);
  const { title, said, isomers, all } = askWords(open);
  return (
    <motion.div
      role="dialog"
      aria-labelledby="ask-3d-title"
      {...DROP}
      {...held}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[380px] max-w-[90%] rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id="ask-3d-title" className="font-semibold mb-1">
        {title}
      </h2>
      <p className="text-gh-gray mb-3">
        {said}
      </p>
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gray-100">
          Cancel
        </button>
        <button ref={all ? undefined : allRef} onClick={onOne} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gray-100">
          Make one
        </button>
        {all && (
          <button
            ref={allRef}
            onClick={onAll}
            className="rounded-md border border-accel-base bg-accel-lightbase px-3 py-1.5 hover:brightness-95"
          >
            Make all {isomers}
          </button>
        )}
      </div>
    </motion.div>
  );
}
