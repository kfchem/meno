import { describe, expect, it } from "vitest";
import { strokeTriangles } from "../../../../lib/chem/shapes";
import { lineLight } from "./lineLight";

type Pt = { x: number; y: number };
const W = 0.3;
/** How many of the light's triangles `p` lies in. */
function lit(p: Pt, { positions: at, indices }: ReturnType<typeof lineLight>): number {
  let n = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map((k) => ({ x: at[2 * k], y: at[2 * k + 1] }));
    const side = (u: Pt, v: Pt) => (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x);
    const s = [side(a, b), side(b, c), side(c, a)];
    if (s.every((x) => x > 0) || s.every((x) => x < 0)) n++;
  }
  return n;
}

describe("the light along a line", () => {
  it("ends in half circles, whichever way the line goes, lit once where they begin", () => {
    for (let deg = 0; deg < 360; deg += 35) {
      const on = (r: number, a: number, p: Pt): Pt => ({ x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) });
      const way = (deg * Math.PI) / 180;
      const [a, b] = [{ x: 1, y: 2 }, on(3, way, { x: 1, y: 2 })];
      const light = lineLight([a, b], false, W);
      for (const [end, out] of [[a, way + Math.PI], [b, way]] as const)
        for (const turn of [-1.4, -0.7, 0.01, 0.7, 1.4]) {
          expect(lit(on((W / 2) * 0.98, out + turn, end), light)).toBe(1);
          expect(lit(on((W / 2) * 1.02, out + turn, end), light)).toBe(0);
        }
      expect(lit(on(1.5, way + 0.01, a), light)).toBe(1);
    }
  });

  it("keeps the line's own corners: a square one square, as the line is drawn", () => {
    // (a bracket: its two corners, and its two ends)
    const line = [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 3 }, { x: 1, y: 3 }];
    const light = lineLight(line, false, W);
    const own = strokeTriangles(line, false, W);
    expect(light.positions.slice(0, own.positions.length)).toEqual(own.positions);
    expect(light.indices.slice(0, own.indices.length)).toEqual(own.indices);
    // (to the very corner of it, a little off where its two sides' triangles meet)
    for (const y of [-0.97 * (W / 2), 3 + 0.97 * (W / 2)]) expect(lit({ x: -0.95 * (W / 2), y }, light)).toBe(1);
    expect(lit({ x: 1 + 0.9 * (W / 2), y: 0.9 * (W / 2) }, light)).toBe(0);
  });

  it("is the line's alone where it is closed, and has no end: a box, an ellipse", () => {
    const box = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 2 }];
    expect(lineLight(box, true, W)).toEqual(strokeTriangles(box, true, W));
  });
});
