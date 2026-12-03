import { motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { useInFront } from "../../layouts/inFront";

/**
 * A question Meno asks of its own over the canvas, with two answers: a
 * card, not a dialog, so that what it asks about stays in view - Settings'
 * new style (SettingsStyleAsk), several files that can be one molecule's
 * frames (hooks/useStructureEvents). `main` is the answer Enter gives -
 * wherever the keys are but in a field being typed in - and has the keys
 * as it opens; Escape, or a press elsewhere, lets the question go
 * (`onLetGo`), while its tab is in front. At the top of the canvas, or
 * where it is asked about (`at`, the card's left and top in the canvas's
 * pixels, its middle there: utils/askedAt).
 */
export default function AskCard({
  id,
  title,
  children,
  plain,
  main,
  onLetGo,
  at,
}: {
  id: string;
  title: string;
  children: ReactNode;
  plain: { label: string; on: () => void };
  main: { label: string; on: () => void };
  onLetGo: () => void;
  at?: { left: number; top: number };
}) {
  const box = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  const inFront = useInFront();
  const onMain = main.on;
  // (Enter on the main answer, as it opens)
  useEffect(() => mainRef.current?.focus(), []);
  // (Enter gives the main answer - wherever the keys are but in a field being typed in; Escape, or a press elsewhere, lets it go - while its tab is in front)
  useEffect(() => {
    if (!inFront) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) && !box.current?.contains(t);
      if (e.key === "Enter" && !typing && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        onMain();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onLetGo();
      }
    };
    const onPress = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) onLetGo();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, [onLetGo, onMain, inFront]);
  return (
    <motion.div
      ref={box}
      role="dialog"
      aria-labelledby={id}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
      className={`absolute ${at ? "" : "top-3 left-1/2 "}-translate-x-1/2 z-50 w-[420px] max-w-[90%] rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black`}
      style={at}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id={id} className="font-semibold mb-1">
        {title}
      </h2>
      {children}
      <div className="flex justify-end gap-2 mt-2">
        <button onClick={plain.on} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gh-base">
          {plain.label}
        </button>
        <button ref={mainRef} onClick={main.on} className="rounded-md border border-accel-base bg-accel-lightbase px-3 py-1.5 hover:brightness-95">
          {main.label}
        </button>
      </div>
    </motion.div>
  );
}
