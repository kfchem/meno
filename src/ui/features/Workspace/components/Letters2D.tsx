import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { needsFallback, useCutUrls, useLabelFontUrl, useRunFontUrls } from "../../../fonts/typefaces";
import { lettersAt, type Letters } from "../presenting/wordsBetween";
import { useDrawnLayout } from "./drawnLayoutContext";
import { cutsIn, cutsKnown, drawnLetters } from "./letterCuts";
import { atSize, TextBatch } from "./textBatch";

/** The order words on the page are drawn in, as Labels2D's texts. */
const ORDER = 30;

/**
 * Words on their way to being others (presenting/wordsBetween), `u` of the way: each of their letters where it is by then, drawn as the
 * page draws its words - by the same batch (./textBatch), the bold and the italic from the same files -, all of them there from the first,
 * those to come at no strength. Their letters are set once, at the larger of their two sizes, and only moved, sized, coloured and faded on
 * the way. `ready` is told once all are set. `typeface`, the words' own, where it is not the labels'.
 */
export function Letters2D({ letters, u, ready, typeface, strength = 1 }: { letters: readonly Letters[]; u: number; ready: () => void; typeface?: string; /** How strong all of them are. */ strength?: number }) {
  const { opts } = useDrawnLayout();
  const family = typeface ?? opts.fontFamily ?? "Arial";
  const fallback = useMemo(() => needsFallback(letters.map((l) => l.text)), [letters]);
  const font = useLabelFontUrl(family, fallback);
  const families = useMemo(() => [...new Set(letters.flatMap((l) => (l.family ? [l.family] : [])))].sort(), [letters]);
  const own = useRunFontUrls(families);
  const items = useMemo(() => letters.map(({ text, bold, italic, family: f }) => ({ x: 0, y: 0, fontPx: 1, text, runs: [{ text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}), ...(f ? { family: f } : {}) }] })), [letters]);
  const cuts = useCutUrls(useMemo(() => cutsIn(items, family), [items, family]));
  const known = font !== null && families.every((f) => own[f]) && items.every((t) => cutsKnown(t, family, cuts));
  const invalidate = useThree((st) => st.invalidate);
  const batch = useMemo(() => (known ? new TextBatch(font, ORDER, () => invalidate()) : null), [known, font, invalidate]);
  useEffect(() => () => batch?.dispose(), [batch]);
  const ink = opts.labelColor ?? "black";
  // (what they were last set by: with the same, those that stand where they stood, as large and in their colour, only fade - nothing of them set or packed again)
  const under = useRef<unknown[]>([]);
  useLayoutEffect(() => {
    if (!batch) return;
    const set = { ...labelSetOf(opts), fontFamily: family };
    const now = [batch, letters, ink, family, own, cuts, opts];
    const same = now.every((v, k) => v === under.current[k]);
    under.current = now;
    letters.forEach((l, i) => {
      const at = lettersAt(l, u, ink);
      if (same && l.a.x === l.b.x && l.a.y === l.b.y && l.a.size === l.b.size && (l.colors[0] ?? ink) === (l.colors[1] ?? ink)) return batch.fadeKey(String(i), at.strength * strength);
      const size = Math.max(l.a.size, l.b.size);
      const runs = drawnLetters({ ...l, x: at.x, y: at.y, size: at.size, sub: false }, set, cuts, l.family && own[l.family]).map((r) => ({ ...r, y: at.y, size: atSize(size, 1), scale: at.size / size, color: at.color }));
      batch.set(String(i), l, runs, at.strength * strength);
    });
    batch.keepOnly(new Set(letters.map((_, i) => String(i))));
    invalidate();
  }, [batch, letters, u, strength, ink, family, own, cuts, opts, invalidate]);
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
