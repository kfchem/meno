import { strokeTriangles } from "../../../../lib/chem/shapes";
import { PIECES } from "./roundLight";

type Pt = { x: number; y: number };

/**
 * The light along a line - an arrow's, a shape's, a repeat unit's
 * brackets' - as triangles: as the line is drawn, only wider, its corners
 * the line's own (lib/chem/shapes `strokeTriangles`), and its two ends half
 * circles. Along a closed line, which has no ends, it is the line's alone.
 */
export function lineLight(points: readonly Pt[], closed: boolean, width: number): { positions: number[]; indices: number[] } {
  const t = strokeTriangles(points, closed, width);
  const n = points.length;
  if (closed || n < 2) return t;
  for (const [i, from] of [[0, 1], [n - 1, n - 2]]) {
    const p = points[i];
    // (out from the line: a quarter turn on from one side of its end, round to the other)
    const a = Math.atan2(p.y - points[from].y, p.x - points[from].x) - Math.PI / 2;
    const base = t.positions.length / 2;
    t.positions.push(p.x, p.y);
    for (let k = 0; k <= 2 * PIECES; k++) {
      const on = a + (k * Math.PI) / (2 * PIECES);
      t.positions.push(p.x + (width / 2) * Math.cos(on), p.y + (width / 2) * Math.sin(on));
      if (k) t.indices.push(base, base + k, base + k + 1);
    }
  }
  return t;
}
