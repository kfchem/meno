import { describe, expect, it } from "vitest";
import { atomLobes } from "../../../../lib/chem/orbitals";
import { flattenedCurve, outlinesOf, type ShapeGeometry } from "../../../../lib/chem/shapes";
import { lineLight } from "./lineLight";

type Pt = { x: number; y: number };
const H = 0.17; // (a light's half width on the page, near enough: 4 page px and half a line)

/** How far `p` is from the line. */
function off(p: Pt, line: readonly Pt[], closed: boolean): number {
  let d = Infinity;
  for (let i = 0; i < line.length - (closed ? 0 : 1); i++) {
    const [a, b] = [line[i], line[(i + 1) % line.length]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return d;
}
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
/** Of points all over the box round the line: how many within the light are not lit, lit twice, and lit outside it. */
function wrong(line: readonly Pt[], closed: boolean, h = H): { dark: number; twice: number; out: number; within: number } {
  const light = lineLight(line, closed, 2 * h);
  const [xs, ys] = [line.map((p) => p.x), line.map((p) => p.y)];
  const [x0, y0, x1, y1] = [Math.min(...xs) - 2 * h, Math.min(...ys) - 2 * h, Math.max(...xs) + 2 * h, Math.max(...ys) + 2 * h];
  const got = { dark: 0, twice: 0, out: 0, within: 0 };
  const N = 90;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      // (off a grid's own lines, which run along the triangles' edges)
      const p = { x: x0 + ((x1 - x0) * (i + 0.5137)) / N, y: y0 + ((y1 - y0) * (j + 0.4871)) / N };
      const d = off(p, line, closed);
      const n = lit(p, light);
      if (n > 1) got.twice++;
      if (d < h * 0.99) got.within++;
      if (d < h * 0.99 && !n) got.dark++;
      if (d > h * 1.01 && n) got.out++;
    }
  return got;
}
const even = (line: readonly Pt[], closed: boolean, h = H) => {
  const got = wrong(line, closed, h);
  expect(got.within).toBeGreaterThan(50);
  expect(got).toEqual({ dark: 0, twice: 0, out: 0, within: got.within });
};
const shape = (s: Partial<ShapeGeometry> & { kind: ShapeGeometry["kind"] }): ShapeGeometry => ({ x0: 0, y0: 0, x1: 3, y1: 2, ...s }) as ShapeGeometry;
const PX = 1.8 / 48;

describe("the light along a line", () => {
  it("ends in a half circle either end: its area is the band's and a disc's", () => {
    const { positions: at, indices } = lineLight([{ x: 0, y: 0 }, { x: 4, y: 0 }], false, 2 * H);
    const xs = at.filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBeCloseTo(-H, 9);
    expect(Math.max(...xs)).toBeCloseTo(4 + H, 9);
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map((k) => [at[2 * k], at[2 * k + 1]]);
      area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    }
    expect(area).toBeGreaterThan(8 * H + 0.99 * Math.PI * H * H);
    expect(area).toBeLessThan(8 * H + Math.PI * H * H);
  });

  it("is half its width off the line on every side, lit once everywhere: straight, turned either way, by sharp and by wide corners", () => {
    even([{ x: 0, y: 0 }, { x: 4, y: 1 }], false);
    even([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }], false);
    even([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: -2 }, { x: 6, y: -2 }], false);
    even([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 0.5, y: 1.2 }], false);
    even([{ x: 0, y: 0 }, { x: 1, y: 0.01 }, { x: 2, y: 0 }, { x: 3, y: 0.3 }], false);
  });

  it("is the same round a curve tighter than itself, whose inner edge is one corner", () => {
    const hook = Array.from({ length: 13 }, (_, k) => ({ x: 2 + 0.06 * Math.sin((k * Math.PI) / 24), y: 0.06 - 0.06 * Math.cos((k * Math.PI) / 24) }));
    even([{ x: 0, y: 0 }, ...hook, { x: 2.06, y: 2 }], false);
  });

  it("is so along every kind of shape and a unit's brackets, large and small", () => {
    for (const s of [shape({ kind: "rect" }), shape({ kind: "rect", x1: 0.5, y1: 0.4 }), shape({ kind: "rect", radius: 9 }), shape({ kind: "rect", x1: 1, y1: 0.6, radius: 2 }), shape({ kind: "ellipse" }), shape({ kind: "ellipse", x1: 6, y1: 0.6 }), shape({ kind: "line" }), shape({ kind: "brackets" }), shape({ kind: "brackets", round: true })])
      for (const o of outlinesOf(s, PX)) even(o.points, o.closed);
  });

  it("is so round an orbital's lobe, its point at the atom round", () => {
    for (const l of atomLobes("p", { at: { x: 0, y: 0 }, way: 30, bond: 1.8, size: 1 })) even(flattenedCurve(l.curve, 8).slice(0, -1), true, 0.144);
  });

  it("is a whole area where a closed line leaves nothing open inside it, and a disc about one point", () => {
    even(outlinesOf(shape({ kind: "rect", x1: 0.3, y1: 0.2 }), PX)[0].points, true);
    even(outlinesOf(shape({ kind: "ellipse", x1: 3, y1: 0.2 }), PX)[0].points, true);
    even(outlinesOf(shape({ kind: "ellipse", x1: 0.2, y1: 0.2 }), PX)[0].points, true);
    even([{ x: 1, y: 1 }, { x: 1, y: 1 }], false);
    expect(lineLight([], false, 1).indices).toEqual([]);
  });

  it("lights all of a line that runs back on itself, or turns nearer its end than the light is wide", () => {
    for (const line of [[{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 1, y: 0 }], [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 0.1 }], [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 0.2 }, { x: 0, y: 0.2 }]]) {
      const got = wrong(line, false);
      expect([got.dark, got.out]).toEqual([0, 0]);
    }
  });
});
