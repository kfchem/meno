/**
 * What is written at the upper right of the page's brackets (docs/PRESENTING.md, *Brackets*) - a double dagger, a charge, typed words - as
 * it is set: in the drawing's label face, at its labels' size, beside the bracket's upper end. It is a word: it changes nobody's charge.
 */
import { bracketWords, labelBox, labelSetOf, type LayoutOptions, type TextItem } from "./layout2d";
import type { ShapeGeometry } from "./shapes";

/** A shape's word, where it is written; none for any but brackets with one. */
export function shapeWord(s: ShapeGeometry & { word?: string; stroke?: string }, opts: LayoutOptions): TextItem | null {
  if (s.kind !== "brackets" || !s.word) return null;
  const t = bracketWords(s.word, { x: s.x1, y: s.y1 }, { x: 1, y: 0 }, opts.fontPx, { ...opts, units: "world" }, 1);
  return s.stroke && s.stroke !== "none" ? { ...t, color: s.stroke } : t;
}

/** The box a shape's word takes on the page. */
export function shapeWordBox(t: TextItem, opts: LayoutOptions): { x0: number; y0: number; x1: number; y1: number } {
  const b = labelBox(t, t.fontPx, labelSetOf(opts));
  return { x0: t.x - b.left, y0: t.y - b.bottom, x1: t.x + b.right, y1: t.y + b.top };
}
