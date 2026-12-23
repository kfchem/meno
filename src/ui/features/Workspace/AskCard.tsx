import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useInFront } from "../../layouts/inFront";

/** An answer's button: highlighted, or not - eased from one to the other. */
const answer = (picked: boolean) => `rounded-md border px-3 py-1.5 transition duration-150 ease-meno ${picked ? "border-accel-base bg-accel-lightbase hover:brightness-95" : "border-gh-line bg-white hover:bg-gh-base"}`;

/**
 * What a key does to a question (`typing`: in a field of the page's): Tab goes to the other answer, the highlight with it;
 * Enter gives the highlighted one; Escape lets the question go. None for any other.
 */
export function askPress(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "isComposing">, picked: "plain" | "main", typing: boolean): "plain" | "main" | "enter" | "letGo" | null {
  if (e.key === "Tab" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) return picked === "main" ? "plain" : "main";
  if (e.key === "Enter" && !typing && !e.isComposing) return "enter";
  return e.key === "Escape" ? "letGo" : null;
}

/**
 * A question Meno asks of its own over the canvas, with two answers: a
 * card, not a dialog, so that what it asks about stays in view - Settings'
 * new style (SettingsStyleAsk), several files that can be one molecule's
 * frames (hooks/useStructureEvents). The highlighted answer is the one
 * Enter gives - wherever the keys are but in a field being typed in: `main`
 * as it opens, which has the keys; Tab goes between the two, the highlight
 * with the keys. Escape, or a press elsewhere, lets the question go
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
  const plainRef = useRef<HTMLButtonElement>(null);
  const inFront = useInFront();
  // (the answer highlighted: the one that has the keys, and that Enter gives)
  const [picked, setPicked] = useState<"plain" | "main">("main");
  const onPicked = picked === "main" ? main.on : plain.on;
  // (Enter on the main answer, as it opens)
  useEffect(() => mainRef.current?.focus(), []);
  // (Enter gives the highlighted answer - wherever the keys are but in a field being typed in; Escape, or a press elsewhere, lets it go - while its tab is in front)
  useEffect(() => {
    if (!inFront) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) && !box.current?.contains(t);
      const does = askPress(e, picked, typing);
      if (!does) return;
      e.preventDefault();
      e.stopPropagation();
      if (does === "enter") onPicked();
      else if (does === "letGo") onLetGo();
      else (does === "plain" ? plainRef : mainRef).current?.focus();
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
  }, [onLetGo, onPicked, picked, inFront]);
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
        <button ref={plainRef} onClick={plain.on} onFocus={() => setPicked("plain")} className={answer(picked === "plain")}>
          {plain.label}
        </button>
        <button ref={mainRef} onClick={main.on} onFocus={() => setPicked("main")} className={answer(picked === "main")}>
          {main.label}
        </button>
      </div>
    </motion.div>
  );
}
