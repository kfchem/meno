import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { labelFont } from "../../../../lib/chem/labelFonts";
import { needsFallback, useLabelFontUrl, useRunFontUrls } from "../../../fonts/typefaces";
import { lettersAt, type Letters } from "../presenting/wordsBetween";
import { useDrawnLayout } from "./drawnLayoutContext";
import { atSize, TextBatch } from "./textBatch";

/** The order words on the page are drawn in, as Labels2D's texts. */
const ORDER = 30;

/**
 * Words on their way to being others (presenting/wordsBetween), `u` of the way: each of their letters where it is by then, drawn as the
 * page draws its words - by the same batch (./textBatch) -, all of them there from the first, those to come at no strength. Their
 * letters are set once, at the larger of their two sizes, and only moved, sized, coloured and faded on the way. `ready` is told once
 * all are set.
 */
export function Letters2D({ letters, u, ready }: { letters: readonly Letters[]; u: number; ready: () => void }) {
  const { opts } = useDrawnLayout();
  const family = opts.fontFamily ?? "Arial";
  const fallback = useMemo(() => needsFallback(letters.map((l) => l.text)), [letters]);
  const font = useLabelFontUrl(family, fallback);
  const families = useMemo(() => [...new Set(letters.flatMap((l) => (l.family ? [l.family] : [])))].sort(), [letters]);
  const own = useRunFontUrls(families);
  const known = font !== null && families.every((f) => own[f]);
  const invalidate = useThree((st) => st.invalidate);
  const batch = useMemo(() => (known ? new TextBatch(font, ORDER, () => invalidate()) : null), [known, font, invalidate]);
  useEffect(() => () => batch?.dispose(), [batch]);
  const ink = opts.labelColor ?? "black";
  useLayoutEffect(() => {
    if (!batch) return;
    letters.forEach((l, i) => {
      const at = lettersAt(l, u, ink);
      const size = Math.max(l.a.size, l.b.size);
      const run = { text: labelFont(l.family ?? family).shown(l.text), x: at.x, y: at.y, size: atSize(size, 1), scale: at.size / size, color: at.color, italic: l.italic, bold: l.bold, ...(l.family ? { font: own[l.family] } : {}) };
      batch.set(String(i), l, [run], at.strength);
    });
    batch.keepOnly(new Set(letters.map((_, i) => String(i))));
    invalidate();
  }, [batch, letters, u, ink, family, own, invalidate]);
  const latest = useRef(ready);
  latest.current = ready;
  useLayoutEffect(() => {
    if (!batch) return;
    let told = false;
    const check = () => {
      if (told || batch.setting()) return;
      told = true;
      latest.current();
    };
    const stop = batch.onSynced(check);
    check();
    return () => {
      told = true;
      stop();
    };
  }, [batch, letters]);
  return batch && <primitive object={batch.root} />;
}
