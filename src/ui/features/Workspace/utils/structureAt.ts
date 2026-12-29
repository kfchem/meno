/** Which of the structures read on a page (./pageStructures) the pointer is over. */
import type { Box } from "../../../../lib/figure/drawn";
import type { PageMarks, PageStructure } from "./pageStructures";

type Point = { x: number; y: number };

/** How much further than its reach a press takes a structure: within half a bond of its bonds, atoms and labels, before words beside it - a scheme's conditions, a line of text - are pressed. */
export const PRESS_WIDENED = 1.5;

export const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
/** How far a point lies from a segment. */
export function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** How far a point lies from a box: naught inside it. */
export function toBox(p: Point, [x0, y0, x1, y1]: Box): number {
  return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1));
}

/**
 * The structure on a page the pointer is over, at `x`, `y` in the page's
 * points: the nearest whose bonds, atoms or labels lie within its reach -
 * so a point between two is the nearer's, never both - and none where an
 * arrow or a "+" of `marks` lies nearer still, or, pointed at, on its
 * words. `widened` takes its
 * reach further: a press takes a structure within half a bond of it, before
 * any words about it (`PRESS_WIDENED`).
 */
export function structureAt(structures: readonly PageStructure[], x: number, y: number, marks?: PageMarks, widened = 1): PageStructure | null {
  const p = { x, y };
  let best: PageStructure | null = null;
  let near = Infinity;
  for (const s of structures) {
    const reach = s.reach * widened;
    if (toBox(p, s.box) > reach) continue;
    const d = Math.min(...s.bonds.map(([a, b]) => toSegment(p, a, b)), ...s.labels.map((b) => toBox(p, b)), ...s.atoms.map((a) => dist(p, a)));
    if (d <= reach && d < near) [best, near] = [s, d];
  }
  // (nearer an arrow or a "+" than to it: on those, not on the structure - and on words, pointed at, the words'; a press within
  // its widened reach takes the structure before any words: a scheme's conditions set close by never take it from under it)
  if (best && marks) {
    const other = Math.min(Infinity, ...marks.segments.map(([a, b]) => toSegment(p, a, b)), ...marks.points.map((q) => dist(p, q)));
    if (other < near) return null;
    if (widened === 1 && marks.boxes.some((b) => toBox(p, b) === 0)) return null;
  }
  return best;
}
