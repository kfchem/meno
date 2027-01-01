import { describe, expect, it, vi } from "vitest";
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
    expect(pieces).toHaveLength(4);
    // (each line, then each head)
    const [lines, halves] = [pieces.slice(0, 2), pieces.slice(2)];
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

  it("ends a dashed line in a dash at each whole head, never in a gap, whatever its length, its gaps alike", () => {
    const t = plain.thickness / 2;
    const forms: ArrowForm[] = [{}, { heads: 2 }, { kind: "noReaction" }, { kind: "equilibrium", full: true }];
    for (const form of forms)
      for (let long = 6; long < 12; long += 0.13) {
        const end = { x: long, y: 0 };
        const all = arrowPieces(from, end, { ...form, dash: true }, plain);
        // (the dashes of the line, or of the upper of two: flat boxes as high as the line is wide)
        const flat = all.filter((o) => Math.max(...ys(o)) - Math.min(...ys(o)) < 2 * t + 1e-9);
        const top = Math.max(...flat.flatMap(ys));
        const line = flat.filter((o) => Math.abs(Math.max(...ys(o)) - top) < 1e-9).sort((p, q) => Math.min(...xs(p)) - Math.min(...xs(q)));
        const said = JSON.stringify({ form, long });
        expect(line.length, said).toBeGreaterThan(1);
        const gaps = line.slice(1).map((o, i) => [Math.max(...xs(line[i])), Math.min(...xs(o))]);
        // (behind the head at its end a good part of a dash is seen, and behind the one at its start, where it has one)
        expect(long - plain.headLength - gaps[gaps.length - 1][1], said).toBeGreaterThan(3 * 2 * t);
        expect(gaps[0][0] - (form.heads === 2 ? plain.headLength : 0), said).toBeGreaterThan(3 * 2 * t);
        for (const [a, b] of gaps) expect(b - a, said).toBeCloseTo(gaps[0][1] - gaps[0][0], 9);
      }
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
    expect(head).toContainEqual({ x: expect.closeTo(to.x, 12), y: expect.closeTo(to.y, 12) });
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
      // (a half head is its point and three behind it)
      const [up, down] = pieces.slice(-2);
      expect(meanY(up)).toBeGreaterThan(0);
      expect(meanY(down)).toBeLessThan(0);
      for (const p of up.slice(1)) expect(up[0].x).toBeGreaterThan(p.x);
      for (const p of down.slice(1)) expect(down[0].x).toBeLessThan(p.x);
    }
  });

  it("keeps the shorter about the middle of a line that turns, dashed or heavy", () => {
    // (up 4 and down again over x = 5: the line back - its line the second drawn, its head the last - from end to end and three fifths of it)
    const corners = [{ along: 0.5, across: 4 }];
    const back = (longer?: "forward") => {
      const pieces = arrowPieces(from, to, { kind: "equilibrium", corners, longer }, plain);
      // (its far end's two corners, the line's middle between them; its point half a line's width off its end's middle, on the
      //  line's upper edge, up and to the left of the way back)
      const [, , p, q] = pieces[1];
      const u = { x: 5 / Math.hypot(5, 4), y: 4 / Math.hypot(5, 4) };
      return { tip: pieces[pieces.length - 1][0].x + (plain.thickness / 2) * u.y, far: (p.x + q.x) / 2, turns: Math.max(...pieces[1].map((p) => p.y)) };
    };
    const [even, short] = [back(), back("forward")];
    // (its stretches are straight and alike either side of the corner, so that it is three fifths as far from the corner each way)
    expect(5 - short.tip).toBeCloseTo(0.6 * (5 - even.tip), 9);
    expect(short.far - 5).toBeCloseTo(0.6 * (even.far - 5), 9);
    expect(short.turns).toBeCloseTo(even.turns, 9);
    const thick = arrowPieces(from, to, { kind: "equilibrium", longer: "backward", weight: "thick" }, plain);
    expect([across(above(thick)), across(below(thick))]).toEqual([[2, 8], [0, 10]]);
    // (dashed, a dash at either end of each)
    const dashed = arrowPieces(from, to, { kind: "equilibrium", longer: "backward", dash: true }, plain);
    expect([across(above(dashed)), across(below(dashed))]).toEqual([[2, 8], [0, 10]]);
    expect(dashed.length).toBeGreaterThan(8);
  });

  it("keeps the heads alike, none longer than the shorter line, on a short arrow", () => {
    const pieces = arrowPieces(from, { x: 2, y: 0 }, { kind: "equilibrium", longer: "forward" }, plain);
    expect(pieces.slice(-2).map((o) => span(o))).toEqual([[0.8, 2], [0.4, 1.6]]);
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
  /**
   * A head: the middle of the line's end it is at, the way it points,
   * whether it is a half head - on its left, as an equilibrium's are, its
   * point then on the line's right edge.
   */
  type Head = { tip: P; u: P; half: boolean };
  const pointOf = (head: Head, s: Sizes): P => (head.half ? { x: head.tip.x + head.u.y * s.t, y: head.tip.y - head.u.x * s.t } : head.tip);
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

  /** How far back from a head's point its edge is, `c` to the left of the line's middle: a half head's from the line's right edge out to its barb. */
  const edgeAt = (head: Head, s: Sizes, c: number) => (head.half ? (s.h * (c + s.t)) / (s.w + s.t) : (s.h * Math.abs(c)) / s.w);

  /**
   * Of the line's width behind a head, from twice the head's length back
   * up to the head's sides, the points not inked: the seam between line
   * and head, where there is one.
   */
  const bare = (pieces: P[][], head: Head, s: Sizes): P[] => {
    const n = { x: -head.u.y, y: head.u.x };
    const missed: P[] = [];
    for (let i = -10; i <= 10; i++) {
      const c = ((0.98 * i) / 10) * s.t;
      const stop = edgeAt(head, s, c) + 1e-6 * s.h;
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
    const lines = pieces.filter((o) => !o.some((p) => near(p, pointOf(head, s))));
    expect(lines).toHaveLength(pieces.length - 1);
    return lines.flatMap((o) =>
      o.filter((p) => {
        const back = (head.tip.x - p.x) * head.u.x + (head.tip.y - p.y) * head.u.y;
        const c = (p.x - head.tip.x) * n.x + (p.y - head.tip.y) * n.y;
        // (this line's own, along the head's span)
        if (Math.abs(c) > s.t + 1e-9 || back >= s.h - 1e-9) return false;
        return back < edgeAt(head, s, c) - 1e-9;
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

  // Half heads: the inner edge of the line - away from the barb - runs on to the point as one straight edge.
  // (lines from thin to nearly as wide as the head; long arrows and one shorter than its heads; every length of the two)
  const halfForms: ArrowForm[] = (["thin", undefined, "thick"] as const).flatMap((weight) => ([undefined, "forward", "backward"] as const).map((longer) => ({ kind: "equilibrium" as const, weight, longer })));
  const wide: ArrowMeasures[] = [0.5, 0.8, 0.99].flatMap((share) => [0, meno.inset, 0.9].map((inset) => ({ ...meno, inset, thickness: share * meno.headWidth })));
  /** The two halves of an equilibrium level from (0, 0) to (`long`, 0): each its line's pieces and its head, as seen from its point - how far back along it, and how far to the barb's side of its line's middle. */
  const halvesSeen = (form: ArrowForm, m: ArrowMeasures, long: number) => {
    const s = sizes(form, m, long);
    const g = Math.max(1.3 * s.w, 5 * s.t);
    const pieces = arrowPieces(tail, { x: long, y: 0 }, form, m);
    const lines = pieces.slice(0, -2);
    const seen = (up: boolean, share: number) => (o: P[]): P[] => o.map((p) => ({ x: up ? (long * (1 + share)) / 2 - p.x : p.x - (long * (1 - share)) / 2, y: (up ? 1 : -1) * p.y - g / 2 }));
    const [above, below] = halvesOf(form);
    return [true, false].map((up) => {
      const see = seen(up, up ? above : below);
      const own = lines.filter((o) => (up ? 1 : -1) * o.reduce((sum, p) => sum + p.y, 0) > 0);
      const head = see(pieces[pieces.length - (up ? 2 : 1)]);
      return { s: { ...s, h: Math.max(...head.map((p) => p.x)) }, line: own.map(see), head, long: long * (up ? above : below) };
    });
  };
  /** How much of the straight edge `y` = -`t` from the point back to `long` no piece has as an edge of its own, and the widest hole in it. */
  const holes = (pieces: P[][], t: number, long: number) => {
    const on = pieces
      .flatMap((o) => o.map((p, i) => [p, o[(i + 1) % o.length]]))
      .filter(([p, q]) => Math.abs(p.y + t) < 1e-9 && Math.abs(q.y + t) < 1e-9)
      .map(([p, q]) => [Math.min(p.x, q.x), Math.max(p.x, q.x)])
      .sort((a, b) => a[0] - b[0]);
    const out: [number, number][] = [];
    let to = 0;
    for (const [a, b] of on) {
      if (a > to + 1e-9) out.push([to, a]);
      to = Math.max(to, b);
    }
    return to < long - 1e-9 ? [...out, [to, long] as [number, number]] : out;
  };

  it("runs a half-headed line's inner edge on to the point as one straight edge, with no corner on that side", () => {
    let tried = 0;
    for (const form of halfForms)
      for (const m of [...measures, ...wide])
        for (const long of [L, 1.2 * m.headLength, 0.5 * m.headLength])
          for (const { s, line, head, long: own } of halvesSeen(form, m, long)) {
            tried++;
            // (the point on the edge, at the arrow's end)
            expect(Math.hypot(head[0].x, head[0].y + s.t)).toBeLessThan(1e-9);
            // (nothing of line or head further in than the edge, and no corner of either anywhere between it and the line's middle)
            for (const p of [...line, head].flat()) if (p.y < 0) expect(Math.abs(p.y + s.t)).toBeLessThan(1e-9);
            // (and the edge whole, from the point to the line's other end)
            expect(holes([...line, head], s.t, own)).toEqual([]);
          }
    expect(tried).toBe(9 * (64 + 9) * 3 * 2);
  });

  it("has a half head's barb on the outer side only, as long and as far out as a whole head's", () => {
    for (const { s, head } of halvesSeen({ kind: "equilibrium" }, meno, L)) {
      expect(head[0].y).toBeCloseTo(-s.t, 9);
      const barb = head.find((p) => Math.abs(p.y - s.w) < 1e-9)!;
      expect(barb.x).toBeCloseTo(meno.headLength, 9);
      expect(s.w).toBeCloseTo(meno.headWidth / 2, 9);
    }
  });

  it("dashes a half-headed line from its head to its other end: a dash at either, none ending beside the head, its gaps alike", () => {
    for (const form of halfForms.map((f) => ({ ...f, dash: true as const })))
      for (const m of measures)
        for (const { s, line, head, long } of halvesSeen(form, m, L)) {
          const gaps = holes([...line, head], s.t, long);
          // (a line too short for two dashes is whole)
          if (line.length === 1) {
            expect(gaps).toEqual([]);
            continue;
          }
          expect(gaps).toHaveLength(line.length - 1);
          // (the first a good way behind the head)
          expect(gaps[0][0]).toBeGreaterThan(s.h + 3 * s.t);
          expect(gaps[gaps.length - 1][1]).toBeLessThan(long - 3 * s.t);
          for (const [a, b] of gaps) expect(b - a).toBeCloseTo(gaps[0][1] - gaps[0][0], 9);
        }
  });

  it("keeps a half-headed line on to its point where a corner of it lies within the head", () => {
    // (each line's last stretch from a tenth to all of its head's length, turned either way)
    let tried = 0;
    for (const [weight, inset] of [["thin", 0.2], [undefined, 0], [undefined, 0.2], [undefined, 0.5], ["thick", 0.2]] as const)
      for (let share = 0.1; share < 1.3; share += 0.05)
        for (const side of [1, -1]) {
          // (in a style of square ends, whose corner is a sharp one)
          const m = { ...meno, inset, round: false };
          const s = sizes({ weight }, m, L);
          const form: ArrowForm = { kind: "equilibrium", weight, corners: [{ along: 1, across: side * share * s.h }] };
          const path = arrowPath(tail, point, form.corners);
          const pieces = arrowPieces(tail, point, form, m);
          const [upper] = pieces.slice(-2);
          const u = unit(path[1], path[2]);
          // (the point: off its line's middle by half the line, to the right of the way it goes)
          const g = Math.max(1.3 * s.w, 5 * s.t);
          const end = { x: point.x - (u.y * g) / 2, y: point.y + (u.x * g) / 2 };
          // (the last stretch longer by half the gap between the lines on the turn's outer side, shorter on its inner)
          const turn = Math.tan((Math.PI / 2 + Math.atan2(share * s.h, L)) / 2);
          const leg = share * s.h + side * (g / 2) * turn;
          const head: Head = { tip: end, u, half: true };
          // (none left of it, or it lies in the sharp of the head, narrower than the line: a turn no line fits)
          if (leg - side * s.t * turn < edgeAt(head, s, s.t)) continue;
          tried++;
          expect(near(upper[0], { x: end.x + u.y * s.t, y: end.y - u.x * s.t })).toBe(true);
          // (all of the line's width from the head's edge back to the corner, and a head's length on before it, ink)
          const corner = { x: end.x - u.x * leg, y: end.y - u.y * leg };
          const into = unit(path[0], path[1]);
          for (let k = -9; k <= 9; k += 3) {
            const c = (k / 10) * s.t;
            const from = edgeAt(head, s, c) + 1e-6;
            for (let i = 0; i <= 100; i++) {
              const back = from + ((leg + s.h - from) * i) / 100;
              // (on the turn's outer side as far as its sharp corner, on its inner side as far as its inner one)
              const own = leg + side * c * turn;
              const [at, v] = back <= own ? [end, u] : [corner, into];
              const d = back <= own ? back : back - own - side * c * turn;
              const p = { x: at.x - v.x * d - v.y * c, y: at.y - v.y * d + v.x * c };
              expect(inked(pieces, p), JSON.stringify({ weight, inset, share, side, c: k / 10, back: back / s.h })).toBe(true);
            }
          }
        }
    expect(tried).toBeGreaterThan(150);
  });
});

describe("an arrow's line where it turns", () => {
  const measures = { ...arrowMeasures(MENO, 1.8), inset: 0.2 };
  const t = measures.thickness / 2;
  const ARM = 9;
  const inked = (pieces: P[][], p: P) => pieces.some((o) => inside(o, p));
  const way = (deg: number) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
  /** Along x, then turned back on itself but for `angle` degrees between its arms, to the left or the right; and with two corners, on along x again. */
  const bent = (angle: number, side: 1 | -1, two: boolean): P[] => {
    const u = way(side * (180 - angle));
    const corner = { x: ARM, y: 0 };
    const second = { x: corner.x + u.x * ARM, y: corner.y + u.y * ARM };
    return [{ x: 0, y: 0 }, corner, second, ...(two ? [{ x: second.x + ARM, y: second.y }] : [])];
  };
  const drawn = (path: P[], form: ArrowForm, m: ArrowMeasures) =>
    arrowPieces(path[0], path[path.length - 1], { ...form, corners: path.slice(1, -1).map((c) => cornerAt(path[0], path[path.length - 1], c)) }, m);
  const ANGLES = [10, 25, 45, 90, 135];
  const SHAPES = ANGLES.flatMap((angle) => ([1, -1] as const).flatMap((side) => [false, true].map((two) => ({ angle, side, two }))));
  /** How far `p` is from the line through `path`, and how far from its nearest corner. */
  const off = (path: P[], p: P) => {
    const d = path.slice(1).map((b, i) => {
      const a = path[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const s = Math.min(l, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l));
      return Math.hypot(p.x - a.x - ((b.x - a.x) * s) / l, p.y - a.y - ((b.y - a.y) * s) / l);
    });
    return { line: Math.min(...d), corner: Math.min(...path.slice(1, -1).map((c) => Math.hypot(p.x - c.x, p.y - c.y))) };
  };
  /** Points beside each stretch of `path`, `cs` off its middle, from its start to its end but for `clear` of the arrow's own ends. */
  const beside = (path: P[], cs: number[], clear: number) =>
    path.slice(1).flatMap((b, i) => {
      const a = path[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
      const [from, to] = [i ? 0 : clear, i < path.length - 2 ? l : l - clear];
      return Array.from({ length: 60 }, (_, k) => from + ((to - from) * (k + 0.5)) / 60).flatMap((s) => cs.map((c) => ({ x: a.x + u.x * s - u.y * c, y: a.y + u.y * s + u.x * c })));
    });
  const ACROSS = [-3, -1.5, -1.05, -0.95, -0.5, 0, 0.5, 0.95, 1.05, 1.5, 3];

  it.each(SHAPES)("is one width all the way at $angle degrees (side $side, two corners: $two), its corners round or sharp as its style's lines meet", ({ angle, side, two }) => {
    const path = bent(angle, side, two);
    for (const round of [true, false])
      for (const form of [{}, { heads: 2 }, { heads: 0 }, { kind: "noReaction" }, { kind: "dipole" }] as ArrowForm[]) {
        const pieces = drawn(path, form, { ...measures, round });
        for (const p of beside(path, ACROSS.map((c) => c * t), 1.4)) {
          const d = off(path, p);
          // (a sharp corner's point is ink further out, and the cross of an arrow crossed out its own)
          if (d.line > t && (form.kind === "noReaction" || (!round && d.corner < 4 * t))) continue;
          expect(inked(pieces, p), JSON.stringify({ round, form, p })).toBe(d.line < t);
        }
      }
  });

  it.each(SHAPES)("is round about each corner where the page's lines meet round, at $angle degrees (side $side, two corners: $two), a dash that turns there too", ({ angle, side, two }) => {
    const path = bent(angle, side, two);
    const about = (c: P, r: number) => Array.from({ length: 72 }, (_, k) => ({ x: c.x + r * way(k * 5).x, y: c.y + r * way(k * 5).y }));
    let turned = 0;
    for (const start of [null, 0, 0.03, 0.06, 0.1, 0.14, 0.2]) {
      const at = [{ x: -(start ?? 0), y: 0 }, ...path.slice(1)];
      // (its dashes counted from its start: an arrow with a head has them set from the head)
      const pieces = drawn(at, start === null ? {} : { dash: true, heads: 0 }, measures);
      for (const [k, c] of at.slice(1, -1).entries()) {
        // (a dash turns there: four and a half times the line's width long, three from the next)
        const u = way(side * (180 - angle));
        const [into, out] = k ? [u, way(0)] : [way(0), u];
        const along = (((start ?? 0) + (k + 1) * ARM) / (2 * t)) % 7.5;
        if (start !== null && (along < 0.1 || along > 4.4)) continue;
        turned++;
        for (const p of about(c, 1.05 * t)) if (off(at, p).line > 1.02 * t) expect(inked(pieces, p)).toBe(false);
        // (all round it, but for what lies off the end of a dash that ends there)
        const past = (p: P, v: P, sign: number) => ((p.x - c.x) * v.x + (p.y - c.y) * v.y) * sign > 0;
        for (const p of about(c, 0.95 * t)) if (past(p, into, 1) && past(p, out, -1)) expect(inked(pieces, p), JSON.stringify({ start, c, p })).toBe(true);
      }
    }
    expect(turned).toBeGreaterThan(two ? 3 : 1);
  });

  it.each(SHAPES)("is as wide in each of its dashes at $angle degrees (side $side, two corners: $two)", ({ angle, side, two }) => {
    const path = bent(angle, side, two);
    for (const start of [0, 0.03, 0.06, 0.1, 0.14, 0.2]) {
      // (the first stretch a little longer each time, so that a dash turns at the corner at another place of it)
      const at = [{ x: -start, y: 0 }, ...path.slice(1)];
      const pieces = drawn(at, { dash: true }, measures);
      for (const p of beside(at, ACROSS.filter((c) => Math.abs(c) > 1).map((c) => c * t), 1.4)) if (off(at, p).line > t) expect(inked(pieces, p)).toBe(false);
      // (a place is in a dash of its own stretch where the line is ink near its outer edge, which the other arm does not reach but at the corner)
      const outer = (i: number) => (two && i >= 90 ? side : -side);
      const edges = beside(at, [-0.95 * t, 0.95 * t], 1.4);
      let dashes = 0;
      for (const [i, c] of beside(at, [0], 1.4).entries()) {
        const arm = i < 60 || i >= 120 ? way(0) : way(side * (180 - angle));
        const half = 0.9 * t * outer(i);
        const at = (s: number) => inked(pieces, { x: c.x + arm.x * s - arm.y * half, y: c.y + arm.y * s + arm.x * half });
        if (off(path, c).corner < 1.5 * t || !at(-0.02) || !at(0.02)) continue;
        dashes++;
        expect([inked(pieces, edges[2 * i]), inked(pieces, edges[2 * i + 1])], JSON.stringify({ start, c })).toEqual([true, true]);
      }
      expect(dashes).toBeGreaterThan(20);
    }
  });

  it.each(SHAPES)("runs its two lines as far apart all the way at $angle degrees (side $side, two corners: $two)", ({ angle, side, two }) => {
    const path = bent(angle, side, two);
    const w = measures.headWidth / 2;
    const apart = { equilibrium: Math.max(1.3 * w, 5 * t) / 2, retrosynthetic: Math.max(1.8 * w, 5 * t) / 2 };
    for (const kind of ["equilibrium", "retrosynthetic"] as const) {
      const g = apart[kind];
      const pieces = drawn(path, { kind }, measures);
      const cs = [g, -g].flatMap((c) => [-1.5, -0.9, 0, 0.9, 1.5].map((k) => c + k * t));
      for (const p of beside(path, cs, 1.6)) {
        const d = off(path, p);
        // (beside its own stretch, not by the corner, where the lines go round it, nor where the other arm's lines are)
        if (d.corner < 1.2 * (g + 2 * t) * (1 + 1 / Math.tan((angle * Math.PI) / 360))) continue;
        expect(inked(pieces, p), JSON.stringify({ kind, p })).toBe(Math.abs(d.line - g) < t);
      }
    }
  });

  it("goes round a sharp corner no nearer than along its arms, and cuts a sharp line's corner off where a bond's is", () => {
    const g = Math.max(1.3 * (measures.headWidth / 2), 5 * t) / 2;
    const path = bent(10, 1, false);
    const pieces = drawn(path, { kind: "equilibrium" }, measures);
    // (from the corner straight out: nothing before the outer line, as far off as beside the arms, and nothing much beyond it)
    const out = way(-5);
    const ink = Array.from({ length: 400 }, (_, i) => i * 0.01 * g).filter((s) => inked(pieces, { x: ARM + out.x * s, y: out.y * s }));
    expect(ink.length).toBeGreaterThan(5);
    expect(Math.min(...ink)).toBeGreaterThan(g - 1.1 * t);
    expect(Math.max(...ink)).toBeLessThan(g + 1.1 * t);
    // (square ends: a point four half widths off at 29 degrees, none at 28)
    const reach = (angle: number) => Math.max(...drawn(bent(angle, 1, false), { heads: 0 }, { ...measures, round: false }).flat().map((p) => Math.hypot(p.x - ARM, p.y) * Number(p.x > ARM))) / t;
    expect(reach(29)).toBeCloseTo(1 / Math.sin((14.5 * Math.PI) / 180), 6);
    expect(reach(28)).toBeCloseTo(1, 6);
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

describe("an arrow's outline in every engine", () => {
  it("has the same digits where an engine's sine, cosine, angle or length ends in another last digit", () => {
    const m = arrowMeasures(MENO, 1.8);
    const drawn = () => JSON.stringify([
      arrowOutline({ x: 0, y: 0 }, { x: 5.4, y: 0.7 }, m),
      strokeOutline([{ x: 0, y: 0 }, { x: 3, y: 0.4 }, { x: 4, y: 3 }], 0.2, true),
      arrowPieces({ x: 0, y: 0 }, { x: 5.4, y: 0.7 }, { heads: 1, corners: [{ along: 0.5, off: 0.4 }] } as unknown as ArrowForm, m),
    ]);
    const here = drawn();
    const spies = (["sin", "cos", "atan2", "hypot"] as const).map((f) => {
      const own = Math[f] as (...x: number[]) => number;
      return vi.spyOn(Math, f as "sin").mockImplementation(((...x: number[]) => own(...x) * (1 + 2 * Number.EPSILON)) as never);
    });
    try {
      expect(drawn()).toBe(here);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  });
});
