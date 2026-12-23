import { describe, expect, it } from "vitest";
import { arrowMeasures, arrowOutline, arrowPath, arrowPieces, cornerAt, halvesOf, pathLength, pointAlong, levelCorner, strokeOutline, type ArrowForm, type ArrowMeasures } from "./reactionArrow";
import { ACS_1996, MENO, ofBond, pt, resolveStyle } from "./style";

type P = { x: number; y: number };

/** Twice the outline's area, positive when it runs anticlockwise. */
function area2(outline: P[]): number {
  let a = 0;
  for (let i = 0; i < outline.length; i++) {
    const u = outline[i];
    const v = outline[(i + 1) % outline.length];
    a += u.x * v.y - v.x * u.y;
  }
  return a;
}

/** How far the outline reaches across, below and above, where it crosses `x`. */
function acrossAt(outline: P[], x: number): [number, number] {
  const ys: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    if ((a.x - x) * (b.x - x) > 0 || a.x === b.x) continue;
    ys.push(a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x));
  }
  return [Math.min(...ys), Math.max(...ys)];
}

/** Whether `p` is inside the outline (even-odd). */
function inside(outline: P[], p: P): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

// an arrow along +x, from (0, 0) to its point at (10, 0)
const from = { x: 0, y: 0 };
const to = { x: 10, y: 0 };
const plain: ArrowMeasures = { thickness: 0.2, headLength: 2, headWidth: 1.2, inset: 0, round: false };

describe("a reaction arrow's measures", () => {
  it("come from the style, at the drawing's bond length", () => {
    const m = arrowMeasures(ACS_1996, 1.8);
    // 0.6 pt of a 14.4 pt bond, 5 pt and 3.6 pt
    expect(m.thickness).toBeCloseTo((0.6 / 14.4) * 1.8, 9);
    expect(m.headLength).toBeCloseTo((5 / 14.4) * 1.8, 9);
    expect(m.headWidth).toBeCloseTo((3.6 / 14.4) * 1.8, 9);
    expect(m.inset).toBe(0);
    expect(m.round).toBe(false);
    expect(arrowMeasures(MENO, 1.8).round).toBe(true);
  });

  it("take the arrow's own line thickness over the bonds'", () => {
    const style = resolveStyle(ACS_1996, {
      reactionArrowThickness: pt(1.2),
      reactionArrowHeadWidth: ofBond(0.5),
      reactionArrowHeadInset: 0.3,
    });
    const m = arrowMeasures(style, 1.8);
    expect(m.thickness).toBeCloseTo((1.2 / 14.4) * 1.8, 9);
    expect(m.headWidth).toBeCloseTo(0.9, 9);
    expect(m.inset).toBe(0.3);
  });
});

describe("a reaction arrow's outline", () => {
  it("is a line into a triangle, running anticlockwise", () => {
    const o = arrowOutline(from, to, plain);
    expect(area2(o)).toBeGreaterThan(0);
    // the line, as thick as it is
    expect(acrossAt(o, 4)).toEqual([-0.1, 0.1]);
    // the head: as wide as it is at its back, to its point
    const [lo, hi] = acrossAt(o, 8.0001);
    expect(hi).toBeCloseTo(0.6, 3);
    expect(lo).toBeCloseTo(-0.6, 3);
    expect(Math.max(...o.map((p) => p.x))).toBe(10);
    expect(Math.min(...o.map((p) => p.x))).toBe(0);
  });

  it("draws the back of the head in towards its point, by its notch", () => {
    const o = arrowOutline(from, to, { ...plain, inset: 0.5 });
    expect(area2(o)).toBeGreaterThan(0);
    // its back corners are where a triangle's are
    expect(o).toContainEqual({ x: 8, y: 0.6 });
    expect(o).toContainEqual({ x: 8, y: -0.6 });
    // the line runs into the head as far as the drawn-in back, beside it
    const join = 8 + 1 * (1 - 0.1 / 0.6);
    expect(o).toContainEqual({ x: join, y: 0.1 });
    // and just in front of its back, beside the line, there is nothing
    const behind = { x: 8.3, y: 0.3 };
    expect(inside(o, behind)).toBe(false);
    expect(inside(arrowOutline(from, to, plain), behind)).toBe(true);
  });

  it("rounds its tail in a style with round ends", () => {
    const o = arrowOutline(from, to, { ...plain, round: true });
    expect(area2(o)).toBeGreaterThan(0);
    expect(Math.min(...o.map((p) => p.x))).toBeCloseTo(-0.1, 3);
  });

  it("is all head when the arrow is shorter than its head", () => {
    const o = arrowOutline(from, { x: 1, y: 0 }, plain);
    expect(o).toHaveLength(3);
    expect(area2(o)).toBeGreaterThan(0);
    expect(o).toContainEqual({ x: 0, y: 0.6 });
    expect(o).toContainEqual({ x: 1, y: 0 });
    // with a notch, what of the line there is fills it beside the line
    const notched = arrowOutline(from, { x: 1, y: 0 }, { ...plain, inset: 0.25 });
    expect(area2(notched)).toBeGreaterThan(0);
    expect(Math.min(...notched.map((p) => p.x))).toBe(0);
    expect(inside(notched, { x: 0.1, y: 0 })).toBe(true);
    expect(inside(notched, { x: 0.1, y: 0.3 })).toBe(false);
  });

  it("keeps the head no narrower than the line", () => {
    const o = arrowOutline(from, to, { ...plain, thickness: 2, headWidth: 1 });
    const [lo, hi] = acrossAt(o, 8.0001);
    expect(hi).toBeCloseTo(1, 3);
    expect(lo).toBeCloseTo(-1, 3);
  });

  it("points the way it is drawn", () => {
    const o = arrowOutline({ x: 0, y: 0 }, { x: 0, y: -10 }, plain);
    expect(area2(o)).toBeGreaterThan(0);
    expect(Math.min(...o.map((p) => p.y))).toBeCloseTo(-10, 9);
  });

  it("is nothing for an arrow of no length", () => {
    expect(arrowOutline(from, from, plain)).toEqual([]);
  });
});

describe("an arrow's kinds, heads, dashes, weight and corners", () => {
  const xs = (o: P[]) => o.map((p) => p.x);
  const ys = (o: P[]) => o.map((p) => p.y);

  it("draws a reaction arrow, straight, single and solid, as the one outline it was", () => {
    expect(arrowPieces(from, to, {}, plain)).toEqual([arrowOutline(from, to, plain)]);
  });

  it("puts a head at either end where it has two, its line between them", () => {
    const pieces = arrowPieces(from, to, { heads: 2 }, plain);
    const heads = pieces.filter((o) => o.length === 3);
    expect(heads).toHaveLength(2);
    expect(heads.map((o) => Math.min(...xs(o)))).toContain(0);
    expect(heads.map((o) => Math.max(...xs(o)))).toContain(10);
    // (the line stops inside both heads)
    const line = pieces.find((o) => o.length !== 3)!;
    expect(Math.min(...xs(line))).toBeGreaterThan(0);
    expect(Math.max(...xs(line))).toBeLessThan(10);
  });

  it("draws an equilibrium as two lines either side, each with a half head on its outer side, pointing either way", () => {
    const pieces = arrowPieces(from, to, { kind: "equilibrium" }, plain);
    const lines = pieces.filter((o) => o.length === 4);
    const halves = pieces.filter((o) => o.length === 3);
    expect(lines).toHaveLength(2);
    expect(halves).toHaveLength(2);
    // the upper (to the left of the way it points) reaches its point; the lower its tail
    const upper = halves.find((o) => Math.min(...ys(o)) > 0)!;
    const lower = halves.find((o) => Math.max(...ys(o)) < 0)!;
    expect(Math.max(...xs(upper))).toBeCloseTo(10, 9);
    expect(Math.min(...xs(lower))).toBeCloseTo(0, 9);
    // (a half head: outward of its line only)
    expect(Math.max(...ys(upper))).toBeGreaterThan(Math.max(...lines.flatMap(ys)));
    // full heads, as a choice
    expect(arrowPieces(from, to, { kind: "equilibrium", full: true }, plain).filter((o) => o.length === 3)).toHaveLength(2);
  });

  it("draws a retrosynthetic arrow as two lines and an open head spanning them", () => {
    const pieces = arrowPieces(from, to, { kind: "retrosynthetic" }, plain);
    expect(pieces).toHaveLength(3);
    const head = pieces[2];
    expect(Math.max(...xs(head))).toBeGreaterThan(9.9);
    const span = Math.max(...ys(head)) - Math.min(...ys(head));
    const lines = Math.max(...pieces.slice(0, 2).flatMap(ys)) - Math.min(...pieces.slice(0, 2).flatMap(ys));
    expect(span).toBeGreaterThan(lines);
  });

  it("crosses out a reaction that does not go at its middle", () => {
    const pieces = arrowPieces(from, to, { kind: "noReaction" }, plain);
    const cross = pieces.slice(-2);
    for (const o of cross) {
      const mx = (Math.min(...xs(o)) + Math.max(...xs(o))) / 2;
      expect(mx).toBeCloseTo(5, 6);
    }
  });

  it("breaks a dashed line into dashes, its head whole", () => {
    const pieces = arrowPieces(from, to, { dash: true }, plain);
    expect(pieces.length).toBeGreaterThan(4);
    expect(pieces.filter((o) => o.length === 3)).toHaveLength(1);
  });

  it("weighs its line: thin and thick as shares of the regular", () => {
    const wide = (o: P[]) => Math.max(...ys(o)) - Math.min(...ys(o));
    const line = (w: "thin" | "thick") => arrowPieces(from, to, { weight: w }, plain)[0];
    expect(wide(line("thick"))).toBeCloseTo(2 * plain.thickness, 6);
    expect(wide(line("thin"))).toBeCloseTo(0.6 * plain.thickness, 6);
  });

  it("turns at its corners, each a share along it and a distance across it, kept as it moves and grows", () => {
    const corners = [{ along: 0.5, across: 2 }];
    const path = arrowPath(from, to, corners);
    expect(path).toEqual([from, { x: 5, y: 2 }, to]);
    expect(cornerAt(from, to, { x: 5, y: 2 })).toEqual({ along: 0.5, across: 2 });
    // (twice as long, turned a quarter: the corner with it)
    const turned = arrowPath({ x: 0, y: 0 }, { x: 0, y: 20 }, corners);
    expect(turned[1].x).toBeCloseTo(-2, 9);
    expect(turned[1].y).toBeCloseTo(10, 9);
    expect(pathLength(path)).toBeCloseTo(2 * Math.hypot(5, 2), 9);
    // its head along its last stretch
    const pieces = arrowPieces(from, to, { corners }, plain);
    const head = pieces.find((o) => o.length === 3)!;
    expect(head).toContainEqual(to);
    expect(Math.max(...ys(head))).toBeGreaterThan(0);
  });

  it("strokes a line through points as one outline round it, mitred at its corners", () => {
    const o = strokeOutline([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }], 0.2);
    expect(o).toHaveLength(6);
    expect(Math.abs(area2(o)) / 2).toBeCloseTo(0.2 * 8, 6);
  });
});

describe("an arrow with branches, as it is drawn", () => {
  const from = { x: -6, y: 0 };
  const to = { x: 6, y: 0 };
  // (a branch a third of the way along, down 7 and on to under the point)
  const branches = [{ leaves: 1 / 3, corners: [{ along: 1 / 3, across: -7 }], to: { along: 1, across: -7 } }];
  const heads = (pieces: P[][]) => pieces.filter((o) => o.length === 3 || o.length === 4).filter((o) => Math.max(...o.map((q) => q.x)) > 5.9);
  const xs = (o: P[]) => o.map((q) => q.x);

  it("is the plain arrow it was, and a line and a head of the same size for the branch: the branch from the middle of the arrow's line", () => {
    const pieces = arrowPieces(from, to, { branches }, plain);
    expect(pieces[0]).toEqual(arrowOutline(from, to, plain));
    expect(pieces).toHaveLength(3);
    const [, line, head] = pieces;
    expect(inside(line, { x: -2, y: -3 })).toBe(true);
    expect(inside(line, { x: 2, y: -7 })).toBe(true);
    expect(Math.max(...line.map((q) => q.y))).toBeCloseTo(0, 9);
    expect(Math.max(...xs(head))).toBeCloseTo(6, 9);
    expect(Math.max(...xs(head)) - Math.min(...xs(head))).toBeCloseTo(plain.headLength, 9);
    expect((Math.max(...head.map((q) => q.y)) + Math.min(...head.map((q) => q.y))) / 2).toBeCloseTo(-7, 9);
  });

  it("is dashed, thick and turned with every one of its lines", () => {
    const dashed = arrowPieces(from, to, { branches, dash: true }, plain);
    // (dashes on the arrow's own line and on the branch - and one that runs up to where the branch leaves, and one on from there)
    expect(dashed.filter((o) => o.every((q) => Math.abs(q.y) < 0.5)).length).toBeGreaterThan(4);
    expect(dashed.filter((o) => o.every((q) => q.y < -6.5)).length).toBeGreaterThan(3);
    expect(dashed.some((o) => inside(o, { x: -2.05, y: 0 }))).toBe(true);
    expect(dashed.some((o) => inside(o, { x: -1.95, y: 0 }))).toBe(true);
    const wide = (w?: "thick") => {
      const o = arrowPieces(from, to, { branches, weight: w }, plain).find((q) => inside(q, { x: 2, y: -7 }))!;
      const [low, high] = acrossAt(o, 2);
      return high - low;
    };
    expect(wide("thick")).toBeGreaterThan(1.5 * wide());
    const turned = arrowPieces(from, to, { branches, corners: [{ along: 0.7, across: 0 }, { along: 0.7, across: 3 }, { along: 0.9, across: 3 }] }, plain);
    expect(turned.some((o) => inside(o, { x: 2, y: -7 }))).toBe(true);
    expect(turned.some((o) => inside(o, { x: 2.4, y: 2 }))).toBe(true);
  });

  it("has no head larger than its branch, and nothing for a branch of no length", () => {
    const short = arrowPieces(from, to, { branches: [{ leaves: 0.5, to: { along: 0.5, across: -plain.headLength / 2 } }] }, plain);
    const low = short.flat().reduce((m, q) => Math.min(m, q.y), 0);
    expect(low).toBeCloseTo(-plain.headLength / 2, 9);
    expect(Math.max(...short.slice(1).flat().map((q) => q.y))).toBeLessThanOrEqual(1e-9);
    expect(arrowPieces(from, to, { branches: [{ leaves: 0.5, to: { along: 0.5, across: 0 } }] }, plain)).toEqual([arrowOutline(from, to, plain)]);
  });

  it("is none of an equilibrium's, a retrosynthetic, a crossed-out, a dipole or a two-headed arrow", () => {
    for (const form of [{ kind: "equilibrium" }, { kind: "retrosynthetic" }, { kind: "noReaction" }, { kind: "dipole" }, { heads: 2 }] as ArrowForm[]) {
      expect(arrowPieces(from, to, { ...form, branches }, plain)).toEqual(arrowPieces(from, to, form, plain));
      expect(heads(arrowPieces(from, to, { ...form, branches }, plain)).some((o) => o.every((q) => q.y < -5))).toBe(false);
    }
  });
});

describe("an equilibrium's lines of two lengths", () => {
  // (along x from 0 to 10: the line to the point above, the line back below)
  const span = (o: P[]) => [Math.min(...o.map((p) => p.x)), Math.max(...o.map((p) => p.x))].map((x) => Math.round(x * 1e6) / 1e6);
  const meanY = (o: P[]) => o.reduce((s, p) => s + p.y, 0) / o.length;
  const above = (pieces: P[][]) => pieces.filter((o) => meanY(o) > 0);
  const below = (pieces: P[][]) => pieces.filter((o) => meanY(o) < 0);
  const across = (pieces: P[][]) => span(pieces.flat());

  it("draws the shorter three fifths of the longer, about its middle, either way round", () => {
    const even = arrowPieces(from, to, { kind: "equilibrium" }, plain);
    expect([across(above(even)), across(below(even))]).toEqual([[0, 10], [0, 10]]);
    const forward = arrowPieces(from, to, { kind: "equilibrium", longer: "forward" }, plain);
    expect([across(above(forward)), across(below(forward))]).toEqual([[0, 10], [2, 8]]);
    const backward = arrowPieces(from, to, { kind: "equilibrium", longer: "backward" }, plain);
    expect([across(above(backward)), across(below(backward))]).toEqual([[2, 8], [0, 10]]);
  });

  it("leaves the longer exactly as an even equilibrium's, and the shorter's head as large and as far from it", () => {
    for (const full of [undefined, true] as const) {
      const even = arrowPieces(from, to, { kind: "equilibrium", full }, plain);
      const forward = arrowPieces(from, to, { kind: "equilibrium", full, longer: "forward" }, plain);
      expect(above(forward)).toEqual(above(even));
      // (its head, back to the tail - the last drawn: the same outline, 2 along)
      expect(forward[forward.length - 1]).toEqual(even[even.length - 1].map((p) => ({ x: expect.closeTo(p.x + 2, 9), y: expect.closeTo(p.y, 9) })));
    }
  });

  it("points either way still: forward at the arrow's point, back toward its tail", () => {
    for (const longer of ["forward", "backward"] as const) {
      const pieces = arrowPieces(from, to, { kind: "equilibrium", longer }, plain);
      // (a half head is a triangle of its tip and two behind it)
      const [up] = above(pieces).filter((o) => o.length === 3);
      const [down] = below(pieces).filter((o) => o.length === 3);
      expect(up[0].x).toBeGreaterThan(up[1].x);
      expect(down[0].x).toBeLessThan(down[1].x);
    }
  });

  it("keeps the shorter about the middle of a line that turns, dashed or heavy", () => {
    // (up 4 and down again over x = 5: the line back - its line the second drawn, its head the last - from end to end and three fifths of it)
    const corners = [{ along: 0.5, across: 4 }];
    const back = (longer?: "forward") => {
      const pieces = arrowPieces(from, to, { kind: "equilibrium", corners, longer }, plain);
      // (its far end's two corners, the line's middle between them)
      const [, , p, q] = pieces[1];
      return { tip: pieces[pieces.length - 1][0].x, far: (p.x + q.x) / 2, turns: Math.max(...pieces[1].map((p) => p.y)) };
    };
    const [even, short] = [back(), back("forward")];
    // (its stretches are straight and alike either side of the corner, so that it is three fifths as far from the corner each way)
    expect(5 - short.tip).toBeCloseTo(0.6 * (5 - even.tip), 9);
    expect(short.far - 5).toBeCloseTo(0.6 * (even.far - 5), 9);
    expect(short.turns).toBeCloseTo(even.turns, 9);
    const thick = arrowPieces(from, to, { kind: "equilibrium", longer: "backward", weight: "thick" }, plain);
    expect([across(above(thick)), across(below(thick))]).toEqual([[2, 8], [0, 10]]);
    // (the longer's last dash ends where its dashes come to)
    const dashed = arrowPieces(from, to, { kind: "equilibrium", longer: "backward", dash: true }, plain);
    expect([across(above(dashed)), across(below(dashed))[0]]).toEqual([[2, 8], 0]);
    expect(dashed.length).toBeGreaterThan(8);
  });

  it("keeps the heads alike, none longer than the shorter line, on a short arrow", () => {
    const pieces = arrowPieces(from, { x: 2, y: 0 }, { kind: "equilibrium", longer: "forward" }, plain);
    const long = pieces.filter((o) => o.length === 3).map((o) => span(o));
    expect(long).toEqual([[0.8, 2], [0.4, 1.6]]);
  });

  it("are an equilibrium's alone: any other arrow is drawn the same with one said", () => {
    for (const kind of [undefined, "retrosynthetic", "noReaction", "dipole"] as const) expect(arrowPieces(from, to, { kind, longer: "forward" }, plain)).toEqual(arrowPieces(from, to, { kind }, plain));
  });

  it("go over from one to the other through the lengths between", () => {
    expect(halvesOf({})).toEqual([1, 1]);
    expect(halvesOf({ longer: "forward" })).toEqual([1, 0.6]);
    expect(halvesOf({ longer: "backward" })).toEqual([0.6, 1]);
    const half = arrowPieces(from, to, { kind: "equilibrium", longer: "forward" }, plain, [1, 0.8]);
    expect([across(above(half)), across(below(half))]).toEqual([[0, 10], [1, 9]]);
  });
});

describe("a dipole arrow", () => {
  const r = 0.6; // (its bar reaches as far to either side as its head, 1.2 wide, does)
  const spans = (o: P[]) => ({ x: [Math.min(...o.map((p) => p.x)), Math.max(...o.map((p) => p.x))], y: [Math.min(...o.map((p) => p.y)), Math.max(...o.map((p) => p.y))] });
  const barOf = (pieces: P[][]) => pieces.map(spans).find((s) => s.x[1] - s.x[0] < 0.21 && s.y[1] - s.y[0] > 1)!;

  it("is a line with one head at its point, its tail crossed by a bar as wide as the head", () => {
    const pieces = arrowPieces(from, to, { kind: "dipole" }, plain);
    expect(pieces).toHaveLength(3);
    const bar = barOf(pieces);
    // (a plus sign at the tail: as much of the line behind the bar as the bar reaches to either side)
    expect(bar.x).toEqual([expect.closeTo(r - 0.1, 9), expect.closeTo(r + 0.1, 9)]);
    expect(bar.y).toEqual([expect.closeTo(-r, 9), expect.closeTo(r, 9)]);
    expect(Math.min(...pieces.flat().map((p) => p.x))).toBe(0);
    // (one head, at the point: the arrow's widest at its other end is the bar)
    expect(pieces.filter((o) => o.some((p) => p.x === 10))).toHaveLength(1);
    expect(pieces.filter((o) => o.length === 3)).toHaveLength(1);
  });

  it("points the way it is drawn, its bar at the other end", () => {
    const bar = barOf(arrowPieces(to, from, { kind: "dipole" }, plain));
    expect(bar.x).toEqual([expect.closeTo(10 - r - 0.1, 9), expect.closeTo(10 - r + 0.1, 9)]);
  });

  it("has one head whatever heads are said of it", () => {
    for (const heads of [0, 2] as const) expect(arrowPieces(from, to, { kind: "dipole", heads }, plain)).toEqual(arrowPieces(from, to, { kind: "dipole" }, plain));
  });

  it("keeps its plus whole where its line is dashed", () => {
    const pieces = arrowPieces(from, to, { kind: "dipole", dash: true }, plain);
    // (the first stretch, through the bar and as far again; then a gap; then dashes)
    expect(spans(pieces[0]).x).toEqual([expect.closeTo(0, 9), expect.closeTo(2 * r, 9)]);
    expect(spans(pieces[1]).x[0]).toBeCloseTo(2 * r + 3 * 0.2, 9);
    expect(pieces.length).toBeGreaterThan(5);
    expect(barOf(pieces)).toBeDefined();
  });

  it("turns at its corners, its bar across the first stretch", () => {
    // (up from the tail, then level: the bar lies level)
    const bar = arrowPieces(from, to, { kind: "dipole", corners: [{ along: 0, across: 4 }] }, plain).map(spans).find((s) => s.y[1] - s.y[0] < 0.21 && s.x[1] - s.x[0] > 1)!;
    expect(bar.x).toEqual([expect.closeTo(-r, 9), expect.closeTo(r, 9)]);
    expect(bar.y).toEqual([expect.closeTo(r - 0.1, 9), expect.closeTo(r + 0.1, 9)]);
  });

  it("holds its bar behind its head on a short arrow", () => {
    // (2.6 long, its head 2: the bar halfway along what is left)
    const bar = barOf(arrowPieces(from, { x: 2.6, y: 0 }, { kind: "dipole" }, plain));
    expect((bar.x[0] + bar.x[1]) / 2).toBeCloseTo(0.3, 9);
  });

  it("rounds its bar's ends and its tail in a style with round ends", () => {
    const pieces = arrowPieces(from, to, { kind: "dipole" }, { ...plain, round: true });
    const all = pieces.flat();
    expect(Math.min(...all.map((p) => p.x))).toBeCloseTo(-0.1, 9);
    expect(Math.max(...all.map((p) => p.y))).toBeCloseTo(r + 0.1, 9);
  });
});

describe("where a reaction arrow's line meets its head", () => {
  // Meno's arrow, a bond 1.8 long (19.2 px at 100%): its line 1 to 4 px wide at 50% to 400%, the back of its head
  // drawn in from not at all to as deep as it goes
  const B = 1.8;
  const meno = arrowMeasures(MENO, B);
  const measures: ArrowMeasures[] = [];
  for (const inset of [0, meno.inset, 0.5, 0.9])
    for (const zoom of [0.5, 1, 2, 4]) for (const px of [1, 2, 3, 4]) measures.push({ ...meno, inset, thickness: px / ((19.2 / B) * zoom) });
  const tail = { x: 0, y: 0 };
  const point = { x: 3 * B, y: 0 };
  const L = point.x;
  const unit = (a: P, b: P) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  /** Its line's half thickness, and its heads' length, half width and how deep their backs are drawn in, as the arrow's form has them. */
  const sizes = (form: ArrowForm, m: ArrowMeasures, total: number) => {
    const share = form.weight === "thick" ? 2 : form.weight === "thin" ? 0.6 : 1;
    const grow = share > 1 ? (1 + share) / 2 : 1;
    const t = (m.thickness * share) / 2;
    const h = Math.min(m.headLength * grow, total / (form.heads === 2 && !form.kind ? 2 : 1));
    return { t, h, w: Math.max((m.headWidth * grow) / 2, t), d: Math.min(m.inset, 0.9) * h };
  };
  type Sizes = ReturnType<typeof sizes>;
  /** A head: its point, the way it points, whether it is a half head - on its left, as an equilibrium's are. */
  type Head = { tip: P; u: P; half: boolean };
  /** The heads of an arrow along `path`, as its form puts them. */
  const headsOf = (form: ArrowForm, path: P[], s: Sizes): Head[] => {
    const n = path.length;
    if (form.kind === "equilibrium") {
      // (two lines a little apart, each its head at its own end: the upper's at the point, the lower's back at the tail)
      const g = Math.max(1.3 * s.w, 5 * s.t);
      const way = unit(path[0], path[1]);
      const left = { x: -way.y, y: way.x };
      return [
        { tip: { x: path[n - 1].x + (left.x * g) / 2, y: path[n - 1].y + (left.y * g) / 2 }, u: way, half: !form.full },
        { tip: { x: path[0].x - (left.x * g) / 2, y: path[0].y - (left.y * g) / 2 }, u: { x: -way.x, y: -way.y }, half: !form.full },
      ];
    }
    const heads = [{ tip: path[n - 1], u: unit(path[n - 2], path[n - 1]), half: false }];
    if (form.heads === 2) heads.push({ tip: path[0], u: unit(path[1], path[0]), half: false });
    return heads;
  };
  const near = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-9;
  const inked = (pieces: P[][], p: P) => pieces.some((o) => inside(o, p));

  /**
   * Of the line's width behind a head, from twice the head's length back
   * up to the head's sides - or on a half head's other side up to where
   * the line ends, halfway along the head - the points not inked: the
   * seam between line and head, where there is one.
   */
  const bare = (pieces: P[][], head: Head, s: Sizes): P[] => {
    const n = { x: -head.u.y, y: head.u.x };
    const missed: P[] = [];
    for (let i = -10; i <= 10; i++) {
      const c = ((0.98 * i) / 10) * s.t;
      const under = !head.half || c > 0;
      const stop = (under ? (s.h * Math.abs(c)) / s.w : s.h - Math.max(s.h / 2, s.d)) + 1e-6 * s.h;
      for (let k = 0; k <= 400; k++) {
        const back = stop + ((2 * s.h - stop) * k) / 400;
        const p = { x: head.tip.x - head.u.x * back + n.x * c, y: head.tip.y - head.u.y * back + n.y * c };
        if (!inked(pieces, p)) missed.push(p);
      }
    }
    return missed;
  };

  /** The corners of the line running into a head that lie beside the head, outside it: where the line's end would show. */
  const showing = (pieces: P[][], head: Head, s: Sizes): P[] => {
    const n = { x: -head.u.y, y: head.u.x };
    const lines = pieces.filter((o) => !o.some((p) => near(p, head.tip)));
    return lines.flatMap((o) =>
      o.filter((p) => {
        const back = (head.tip.x - p.x) * head.u.x + (head.tip.y - p.y) * head.u.y;
        const c = (p.x - head.tip.x) * n.x + (p.y - head.tip.y) * n.y;
        // (this line's own, along the head's span, on a side the head covers)
        if (Math.abs(c) > s.t + 1e-9 || back >= s.h - 1e-9 || (head.half && c <= 0)) return false;
        return Math.abs(c) > (s.w * back) / s.h + 1e-9;
      }),
    );
  };

  const forms: [string, ArrowForm][] = [
    ["one head, thick", { weight: "thick" }],
    ["one head, thin", { weight: "thin" }],
    ["a head at either end", { heads: 2 }],
    ["a reaction that does not go", { kind: "noReaction" }],
    ["an equilibrium's half heads", { kind: "equilibrium" }],
    ["an equilibrium's whole heads", { kind: "equilibrium", full: true }],
    ["a cornered arrow's last stretch", { corners: [{ along: 0.5, across: B }] }],
    ["a cornered arrow with a head at either end", { heads: 2, corners: [{ along: 0.5, across: B }] }],
  ];

  it.each(forms)("runs on into its head with nothing showing between them, at every width and zoom: %s", (_name, form) => {
    for (const m of measures) {
      const path = arrowPath(tail, point, form.corners);
      const s = sizes(form, m, pathLength(path));
      const pieces = arrowPieces(tail, point, form, m);
      for (const head of headsOf(form, path, s)) {
        expect(bare(pieces, head, s)).toEqual([]);
        expect(showing(pieces, head, s)).toEqual([]);
      }
    }
  });

  it("ends its line on the middle of the head's back, square across the head's axis", () => {
    // (Meno's own: its line 1 px wide at 100%)
    for (const form of [{ heads: 2 }, { kind: "equilibrium", full: true }, { corners: [{ along: 0.5, across: B }] }] as ArrowForm[]) {
      const path = arrowPath(tail, point, form.corners);
      const s = sizes(form, meno, pathLength(path));
      const pieces = arrowPieces(tail, point, form, meno);
      for (const head of headsOf(form, path, s)) {
        const notch = { x: head.tip.x - head.u.x * (s.h - s.d), y: head.tip.y - head.u.y * (s.h - s.d) };
        const n = { x: -head.u.y, y: head.u.x };
        // (the line's two corners there, either side of the notch, a half thickness off)
        const ends = pieces.filter((o) => !o.some((p) => near(p, head.tip))).flatMap((o) => o).filter((p) => Math.abs((p.x - notch.x) * head.u.x + (p.y - notch.y) * head.u.y) < 1e-9);
        expect(ends.map((p) => (p.x - notch.x) * n.x + (p.y - notch.y) * n.y).sort((a, b) => a - b)).toEqual([expect.closeTo(-s.t, 9), expect.closeTo(s.t, 9)]);
      }
    }
  });

  it("keeps its line on to its last corner where its head reaches back past it", () => {
    // (a corner just over the point: the last stretch straight down, shorter than the head, the line coming in level)
    const s0 = sizes({}, meno, L);
    const form: ArrowForm = { corners: [{ along: 1, across: 0.15 * s0.h }] };
    const path = arrowPath(tail, point, form.corners);
    const pieces = arrowPieces(tail, point, form, meno);
    const total = pathLength(path);
    const missed = Array.from({ length: 2001 }, (_, i) => pointAlong(path, 1e-6 + ((total - 2e-6) * i) / 2000).at).filter((p) => !inked(pieces, p));
    expect(missed).toEqual([]);
  });
});

describe("a corner dragged level or plumb", () => {
  // (a stretch lies on the page's horizontal or vertical, whatever way the arrow itself lies)
  const near = 0.5;
  it("makes the L whose stretches are one level and one plumb between ends lying on a slant", () => {
    const p = { x: 0, y: 0 };
    const q = { x: 4, y: 3 };
    // (near the corner under the head: x as the head's, y as the tail's)
    expect(levelCorner(p, q, { x: 3.8, y: 0.3 }, near)).toEqual({ x: 4, y: 0 });
    // (near the corner over the tail: x as the tail's, y as the head's)
    expect(levelCorner(p, q, { x: -0.2, y: 3.4 }, near)).toEqual({ x: 0, y: 3 });
  });
  it("snaps each coordinate alone: one stretch level, the other free", () => {
    const p = { x: 0, y: 0 };
    const q = { x: 4, y: 3 };
    expect(levelCorner(p, q, { x: 2, y: 0.2 }, near)).toEqual({ x: 2, y: 0 });
    expect(levelCorner(p, q, { x: 0.3, y: 1.5 }, near)).toEqual({ x: 0, y: 1.5 });
  });
  it("leaves a pointer that is not near level or plumb with a neighbour where it is", () => {
    const p = { x: 0, y: 0 };
    const q = { x: 4, y: 3 };
    expect(levelCorner(p, q, { x: 2, y: 1.5 }, near)).toEqual({ x: 2, y: 1.5 });
  });
  it("takes the nearer of the two when both are within reach", () => {
    expect(levelCorner({ x: 0, y: 0 }, { x: 0.6, y: 3 }, { x: 0.4, y: 1 }, near)).toEqual({ x: 0.6, y: 1 });
  });
  it("lets a stretch be plumb from the tail of an arrow that lies level", () => {
    expect(levelCorner({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0.2, y: 3 }, near)).toEqual({ x: 0, y: 3 });
  });
});
