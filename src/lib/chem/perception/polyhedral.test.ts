import { describe, expect, it } from "vitest";
import { acrossIn, arrangementsIn, leastTurned, mirrored, rotationsOf, type Polyhedral, type Shape } from "./polyhedral";

// The shapes themselves, checked against places in space: each shape's corners as directions (the first two up and down, the others
// round, anticlockwise seen from above; a pyramid's apex up).

const round = (n: number) => Array.from({ length: n }, (_, k) => [Math.cos((2 * Math.PI * k) / n), Math.sin((2 * Math.PI * k) / n), 0]);
const PLACES: Record<Shape, number[][]> = {
  "OC-6": [[0, 0, 1], [0, 0, -1], ...round(4)],
  "TBPY-5": [[0, 0, 1], [0, 0, -1], ...round(3)],
  "SPY-5": [[0, 0, 1], ...round(4).map(([x, y]) => [x, y, -0.2])],
};
const SHAPES = Object.keys(PLACES) as Shape[];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const triple = (a: number[], b: number[], c: number[]) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
/** Whether taking each corner to `order`'s keeps every angle, and every turn (`turn` 1) or turns every one round (-1). */
const moves = (shape: Shape, order: readonly number[], turn: 1 | -1) => {
  const at = PLACES[shape];
  const near = (x: number, y: number) => Math.abs(x - y) < 1e-9;
  return at.every((a, i) => at.every((b, j) => near(dot(a, b), dot(at[order[i]], at[order[j]])) && at.every((c, k) => near(turn * triple(a, b, c), triple(at[order[i]], at[order[j]], at[order[k]])))));
};
const p = (shape: Shape): Polyhedral => ({ metal: 9, shape, sites: PLACES[shape].map((_, i) => i) });

describe("the shapes of five and six donors", () => {
  it("each rotation turns the shape onto itself in space, and there are as many as the shape has", () => {
    expect(SHAPES.map((s) => rotationsOf(s).length)).toEqual([24, 6, 4]);
    for (const s of SHAPES) for (const turn of rotationsOf(s)) expect(moves(s, turn, 1), `${s} ${turn}`).toBe(true);
  });

  it("its mirror image is a reflection, and no rotation", () => {
    for (const s of SHAPES) {
      expect(moves(s, mirrored(p(s)).sites, -1), s).toBe(true);
      expect(leastTurned(s, mirrored(p(s)).sites), s).not.toEqual(leastTurned(s, p(s).sites));
    }
  });

  it("donors all different stand in 30, 20 and 30 ways: as many as the specification has octahedral and trigonal-bipyramidal marks", () => {
    expect(SHAPES.map((s) => arrangementsIn(p(s)).length)).toEqual([30, 20, 30]);
    for (const s of SHAPES) expect(new Set(arrangementsIn(p(s)).map((x) => leastTurned(s, x.sites).join())).size).toBe(arrangementsIn(p(s)).length);
  });

  it("the least of the orders is one, whichever way the shape is turned", () => {
    for (const s of SHAPES)
      for (const x of arrangementsIn(p(s))) expect(new Set(rotationsOf(s).map((t) => leastTurned(s, t.map((i) => x.sites[i])).join())).size).toBe(1);
  });

  it("the donors across are those at the widest angle", () => {
    for (const s of SHAPES) {
      const at = PLACES[s];
      const wide = at.flatMap((a, i) => at.flatMap((b, j) => (j > i && dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)) < -0.8 ? [[i, j]] : [])));
      expect(acrossIn(p(s)).sort(), s).toEqual(wide.sort());
    }
  });
});
