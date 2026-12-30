import { useLayoutEffect, useRef, useState } from "react";
import type { TextItem } from "../../../../lib/chem/layout2d";
import type { DrawnLayout, LettersWaiting } from "./drawnLayoutContext";
import { anySet, askLetters } from "./setLetters";

/** The longest a drawing is kept for letters still being set: they take a frame or two; past it, it is drawn and they come as they are. */
export const LETTERS_MOST_MS = 100;

/** What a label's letters are, but for where they stand and how large. */
const lettersOf = (t: TextItem) => `${t.family ?? ""}|${t.runs?.map((r) => `${r.text}${r.bold ? "b" : ""}${r.italic ? "i" : ""}${r.family ?? ""}`).join("|") ?? t.text}`;

const sameAtoms = (a: DrawnLayout, b: DrawnLayout) => a.atoms.length === b.atoms.length && a.atoms.every((x, i) => x.id === b.atoms[i].id);

/**
 * The drawing to be drawn now, given the drawing as it stands: that one -
 * but where a label of it has become one of letters never set before, the
 * one drawn until now, the whole of it, for the frame or two in which they
 * are set. The bonds are cut back as the new letters are drawn, not before
 * them, and none runs through letters still there. The document has changed
 * all the while: only the picture waits, and never while anything is led by
 * the pointer (`atOnce`), nor where an atom came or went.
 */
export function useLettersFirst(value: DrawnLayout, letters: LettersWaiting, atOnce: boolean): DrawnLayout {
  const [, again] = useState(0);
  const shown = useRef(value);
  const since = useRef<number | null>(null);
  // (the labels found to be at hand, by their letters: not gone through again at each frame of a move)
  const atHand = useRef(new Set<string>());
  const wanted = (() => {
    if (value === shown.current || atOnce || !anySet() || !letters.ahead) return [];
    if (since.current != null && performance.now() - since.current >= LETTERS_MOST_MS) return [];
    const others = value.layout.texts.filter((t) => !atHand.current.has(lettersOf(t)));
    if (!others.length || !sameAtoms(value, shown.current)) return [];
    const missing = letters.ahead(others);
    if (!missing.length) for (const t of others) atHand.current.add(lettersOf(t));
    return missing;
  })();
  const waits = wanted.length > 0;
  if (waits) since.current ??= performance.now();
  else {
    since.current = null;
    shown.current = value;
  }
  useLayoutEffect(() => {
    if (!waits) return;
    let on = true;
    const next = () => void (on && again((n) => n + 1));
    askLetters(wanted, next);
    const late = window.setTimeout(() => {
      since.current = -Infinity;
      next();
    }, LETTERS_MOST_MS);
    return () => {
      on = false;
      window.clearTimeout(late);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wanted: found anew at each render, asked for once for each drawing
  }, [waits, value]);
  return shown.current;
}
