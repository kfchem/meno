import { motion } from "motion/react";
import { DROP } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useInFront } from "../../layouts/inFront";
import { heardAt } from "../../page";
import { askPress } from "./askPress";
import { useHost } from "../../../lib/page/host";
import { typesInto } from "../../../lib/page/typesInto";

/** An answer's button: highlighted, or not - eased from one to the other. */
const answer = (picked: boolean) => `rounded-md border px-3 py-1.5 transition duration-150 ease-meno ${picked ? "border-accel-base bg-accel-lightbase hover:brightness-95" : "border-gh-line bg-white hover:bg-gh-base"}`;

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
  const host = useHost();
  // (going, it is answered no more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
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
    if (!inFront || leaving) return;
    const onKey = (e: KeyboardEvent) => {
      const at = heardAt(e);
      const typing = typesInto(at) && !box.current?.contains(at as Node);
      const does = askPress(e, picked, typing);
      if (!does) return;
      e.preventDefault();
      e.stopPropagation();
      if (does === "enter") onPicked();
      else if (does === "letGo") onLetGo();
      else (does === "plain" ? plainRef : mainRef).current?.focus();
    };
    const onPress = (e: PointerEvent) => {
      if (!box.current?.contains(heardAt(e) as Node)) onLetGo();
    };
    host.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    return () => {
      host.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, [onLetGo, onPicked, picked, inFront, leaving, host]);
  return (
    <motion.div
      ref={box}
      role="dialog"
      aria-labelledby={id}
      {...DROP}
      {...held}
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
