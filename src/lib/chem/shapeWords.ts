/**
 * What is written at the upper right of the page's brackets (docs/PRESENTING.md, *Brackets*) - a charge, a double dagger, typed words - as
 * it is set: in the drawing's label face, beside the bracket's upper end. A charge is as large as the drawing's labels write theirs;
 * anything else as large as the labels.
 */
import { bracketRuns, bracketWords, labelBox, labelSetOf, type LayoutOptions, type TextItem } from "./layout2d";
import { asBonds, bondLinePtOf, shapeBounds, type ShapeGeometry } from "./shapes";

/** A charge as it is typed: 2+, -, or +2, a hyphen for its minus or a minus sign. */
const CHARGE = /^(?:(\d*)([+\u2212-])|([+\u2212-])(\d+))$/;
/** The same after a double dagger, or another mark that is no letter, no digit and no sign. */
const MARKED = /^([^\p{L}\p{N}+\u2212-]+)(\S+)$/u;

/** The charge that a word at the brackets says: 2 for 2+, -1 for a minus sign or a double dagger with one after it; null where it says none. */
export function chargeSaid(word: string): number | null {
  const text = word.trim();
  const m = CHARGE.exec(MARKED.exec(text)?.[2] ?? text);
  if (!m) return null;
  const n = Number(m[1] || m[4] || 1);
  return (m[2] ?? m[3]) === "+" ? n : -n;
}

/** A shape's word, where it is written; none for any but brackets with one. */
export function shapeWord(s: ShapeGeometry & { word?: string; stroke?: string }, opts: LayoutOptions): TextItem | null {
  const text = s.word?.trim();
  if (s.kind !== "brackets" || !text) return null;
  const at = [{ x: s.x1, y: s.y1 }, { x: 1, y: 0 }] as const;
  const world: LayoutOptions = { ...opts, units: "world" };
  const small = opts.fontPx * labelSetOf(opts).subscriptSize;
  const charged = chargeSaid(text) != null;
  const mark = charged ? MARKED.exec(text) : null;
  const t = mark
    ? bracketWords(text, ...at, opts.fontPx, world, 1, [{ text: mark[1] }, { text: bracketRuns(mark[2])[0].text, sup: true }])
    : bracketWords(text, ...at, charged ? small : opts.fontPx, world, 1);
  return s.stroke && s.stroke !== "none" ? { ...t, color: s.stroke } : t;
}

/** All a shape draws, the word at brackets with it: the box it takes on the page. */
export function shapeExtent(s: ShapeGeometry & { word?: string }, opts: LayoutOptions): { x0: number; y0: number; x1: number; y1: number } {
  const b = shapeBounds(asBonds(s, bondLinePtOf(opts)), opts.pointPx ?? 0);
  const t = shapeWord(s, opts);
  if (!t) return b;
  const w = shapeWordBox(t, opts);
  return { x0: Math.min(b.x0, w.x0), y0: Math.min(b.y0, w.y0), x1: Math.max(b.x1, w.x1), y1: Math.max(b.y1, w.y1) };
}

/** The box a shape's word takes on the page. */
export function shapeWordBox(t: TextItem, opts: LayoutOptions): { x0: number; y0: number; x1: number; y1: number } {
  const b = labelBox(t, t.fontPx, labelSetOf(opts));
  return { x0: t.x - b.left, y0: t.y - b.bottom, x1: t.x + b.right, y1: t.y + b.top };
}
