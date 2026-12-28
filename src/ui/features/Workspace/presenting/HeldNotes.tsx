/**
 * The notes of the slide shown and what the next click brings, over the slide while S is held (docs/PRESENTING.md, *With one screen*):
 * for a presenter with no screen of their own. Gone as the key is let go of, or as the window is left: it cannot be left on.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "motion/react";
import { NextSlide, Notes } from "../../../presenter/PresenterView";
import { DURATION, EASE } from "../../../theme/motion";
import { useEditor, useEditorStore } from "../store";
import { talkPresenterOf, type TalkPresenter } from "./talkPresenter";

export default function HeldNotes() {
  const store = useEditorStore();
  const on = useEditor((s) => s.presenting != null);
  const [of, setOf] = useState<TalkPresenter | null>(null);
  // (begun by the canvas's part of the talk, as it hears of it: ./Presenter)
  useEffect(() => {
    setOf(on ? talkPresenterOf(store) : null);
  }, [on, store]);
  return of ? <Held of={of} /> : null;
}

function Held({ of }: { of: TalkPresenter }) {
  const view = useSyncExternalStore(of.view.subscribe, of.view.getState);
  return (
    <AnimatePresence>
      {view.held && (
        <motion.div
          data-held-notes
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.base, ease: EASE }}
          className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[42%] gap-5 bg-gh-black p-5"
        >
          <Notes view={view} />
          <div className="w-[34%] min-h-0 [&>section]:h-full">
            <NextSlide view={view} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
