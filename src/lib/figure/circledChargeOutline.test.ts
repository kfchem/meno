// Held beside read.test.ts and glyphs.test.ts: a charge drawn in a ring as filled outlines - the ring one filled path, its outer and its
// inner circle, the sign another filled shape in its hole - read as the charge of the atom it is by, and never as a letter O.
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep, Point } from "./drawn";
import { chargeMarks, withoutMarks } from "./charges";
import { shapesOf } from "./drawn";
import { glyphShape, type GlyphShape } from "./glyphs";
import { readFigure, sizedOutlines } from "./read";
import { readDrawnLabel, structureOf, type LabelReader } from "./structure";

const L = 14.4;
type P = [number, number];
const INK = "#000000ff";
const stroke = (a: P, b: P): FigurePath => ({ fill: null, stroke: INK, width: 0.6, d: [["M", ...a], ["L", ...b]] });
const step = (p: P, deg: number, k = 1): P => [p[0] + k * L * Math.cos((deg * Math.PI) / 180), p[1] - k * L * Math.sin((deg * Math.PI) / 180)];
const along = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
/** A bond from an atom drawn as a letter: cut short of it, a third of a bond. */
const fromLabel = (p: P, deg: number) => stroke(along(p, step(p, deg), 0.35), step(p, deg));

// A small typeface of the test's own, in ems, y down, the line at naught, its capitals 0.72 tall: an O, an H, an N and a plus.
const oval = (cx: number, cy: number, rx: number, ry: number, n = 24): [number, number][] =>
  Array.from({ length: n }, (_, k) => [cx + rx * Math.cos((2 * Math.PI * k) / n), cy + ry * Math.sin((2 * Math.PI * k) / n)]);
const cross = (cx: number, cy: number, arm: number, half: number): [number, number][] => [
  [cx - half, cy - arm], [cx + half, cy - arm], [cx + half, cy - half], [cx + arm, cy - half], [cx + arm, cy + half], [cx + half, cy + half],
  [cx + half, cy + arm], [cx - half, cy + arm], [cx - half, cy + half], [cx - arm, cy + half], [cx - arm, cy - half], [cx - half, cy - half],
];
const FACE: Record<string, { parts: [number, number][][]; advance: number }> = {
  O: { parts: [oval(0.39, -0.36, 0.36, 0.37), oval(0.39, -0.36, 0.26, 0.28).reverse()], advance: 0.78 },
  H: {
    parts: [[[0.08, -0.72], [0.18, -0.72], [0.18, -0.41], [0.54, -0.41], [0.54, -0.72], [0.64, -0.72], [0.64, 0], [0.54, 0], [0.54, -0.32], [0.18, -0.32], [0.18, 0], [0.08, 0]]],
    advance: 0.72,
  },
  N: { parts: [[[0.08, -0.72], [0.19, -0.72], [0.54, -0.16], [0.54, -0.72], [0.64, -0.72], [0.64, 0], [0.53, 0], [0.18, -0.56], [0.18, 0], [0.08, 0]]], advance: 0.72 },
  "+": { parts: [cross(0.29, -0.3, 0.25, 0.04)], advance: 0.58 },
};
const pts = (ps: [number, number][], k = 1, dx = 0, dy = 0): Point[] => ps.map(([x, y]) => ({ x: x * k + dx, y: y * k + dy }));
const KNOWN: GlyphShape[] = Object.entries(FACE).map(([c, g]) => glyphShape(c, g.parts.map((p) => pts(p)), 0.72));
const filled = (parts: [number, number][][], curved = false): FigurePath => ({
  fill: INK,
  stroke: null,
  width: 0,
  d: parts.flatMap((p) => [...p.map(([x, y], i): PathStep => [i ? (curved ? "C" : "L") : "M", x, y]), ["Z"] as PathStep]),
});

/** A word drawn as outlines from the line at (x, y), 10 points large: each letter a filled path, its holes in it. */
function outlined(text: string, x: number, y: number, size = 10): FigurePath[] {
  let left = x;
  return [...text].map((c) => {
    const g = FACE[c];
    const path = filled(g.parts.map((p) => p.map(([u, v]): [number, number] => [u * size + left, v * size + y])));
    left += g.advance * size;
    return path;
  });
}

/** A circle as a typesetter draws one: four quarter arcs, each a cubic curve; the other way round for a hole. */
function circle([cx, cy]: P, r: number, back = false): PathStep[] {
  const k = 0.5523 * r;
  const q: [P, P, P][] = [
    [[cx + r, cy + k], [cx + k, cy + r], [cx, cy + r]],
    [[cx - k, cy + r], [cx - r, cy + k], [cx - r, cy]],
    [[cx - r, cy - k], [cx - k, cy - r], [cx, cy - r]],
    [[cx + k, cy - r], [cx + r, cy - k], [cx + r, cy]],
  ];
  const steps: PathStep[] = [["M", cx + r, cy]];
  if (!back) for (const arc of q) for (const p of arc) steps.push(["C", ...p]);
  else {
    // (the same arcs run the other way: each ends where the one before it began)
    const ends: P[] = [[cx + r, cy], ...q.map((a) => a[2])];
    for (let i = 3; i >= 0; i--) for (const p of [q[i][1], q[i][0], ends[i]]) steps.push(["C", ...p]);
  }
  return [...steps, ["Z"]];
}
/** A ring drawn as ONE filled outline: its outer circle and its inner, the hole. */
const ring = (at: P, r: number, inner = 0.8 * r): FigurePath => ({ fill: INK, stroke: null, width: 0, d: [...circle(at, r), ...circle(at, inner, true)] });
/** A plus drawn as one filled cross, and a minus as one filled bar, set in a ring's hole of radius `r`. */
const plus = ([cx, cy]: P, r: number): FigurePath => filled([cross(cx, cy, 0.62 * r, 0.1 * r)]);
const minus = ([cx, cy]: P, r: number): FigurePath => filled([[[cx - 0.62 * r, cy - 0.1 * r], [cx + 0.62 * r, cy - 0.1 * r], [cx + 0.62 * r, cy + 0.1 * r], [cx - 0.62 * r, cy + 0.1 * r]]]);
/** A circled charge at `at`: its ring 0.16 of a bond across its middle, the sign in its hole. */
const R = 0.16 * L;
const circled = (at: P, sign: 1 | -1): FigurePath[] => [ring(at, R), (sign > 0 ? plus : minus)(at, 0.8 * R)];

const word = (text: string, [x, y]: P): FigureLetter[] => {
  let left = x - 3.4;
  return [...text].map((c) => {
    const l: FigureLetter = { c, box: [left, y - 3.6, left + 6.8, y + 3.6], at: [left, y + 3.6], size: 10 };
    left += 6.8;
    return l;
  });
};
const figure = (paths: FigurePath[], letters: FigureLetter[] = []): FigureDrawn => ({ paths, letters, pictures: [] });
const reads: LabelReader = (label) => {
  const m = /^([A-Z][a-z]?)(H\d*)?([+-]?)$/.exec(label);
  return m && ["C", "H", "N", "O"].includes(m[1]) ? { el: m[1], charge: m[3] === "+" ? 1 : m[3] === "-" ? -1 : 0 } : null;
};
const readOf = (f: FigureDrawn) => readFigure(f, (l) => readDrawnLabel(l, reads).read, KNOWN);
const read = (f: FigureDrawn) => structureOf(readOf(f), reads);
const summary = (f: FigureDrawn) => {
  const s = read(f);
  return { atoms: s.atoms.map((a) => `${a.el}${a.charge ? (a.charge > 0 ? "+" : "-") : ""}`).sort(), left: readOf(f).left.letters.map((l) => l.c).sort() };
};

const c: P = [60, 60];
// (a carbon of three bonds, the gap between two of them - at 30 degrees - where the mark is set, 0.42 of a bond off)
const three = [90, 210, 330].map((d) => stroke(c, step(c, d)));
const beside = step(c, 30, 0.42);

describe("a charge drawn in a ring as filled outlines", () => {
  it("gives a circled plus by a carbon of three bonds to the carbon: no O of it, nothing left over", () => {
    expect(summary(figure([...three, ...circled(beside, 1)]))).toEqual({ atoms: ["C", "C", "C", "C+"], left: [] });
  });

  it("gives a circled plus by an N of four bonds to the N", () => {
    const four = [45, 135, 225, 315].map((d) => fromLabel(c, d));
    const s = summary(figure([...four, ...circled(step(c, 0, 0.6), 1)], word("N", c)));
    expect(s).toEqual({ atoms: ["C", "C", "C", "C", "N+"], left: [] });
  });

  it("gives a circled plus set by the H of an NH to the N", () => {
    const two = [150, 210].map((d) => fromLabel(c, d));
    const s = summary(figure([...two, ...circled([c[0] + 6.8 + 0.42 * L, c[1] - 2], 1)], word("NH", c)));
    expect(s.atoms).toContain("N+");
    expect(s.left).toEqual([]);
  });

  it("gives a circled minus by an O of one bond to the O", () => {
    const s = summary(figure([fromLabel(c, 180), ...circled(step(c, 30, 0.6), -1)], word("O", c)));
    expect(s).toEqual({ atoms: ["C", "O-"], left: [] });
  });

  it("takes the ring and its sign as one mark, the sign's place and size held", () => {
    const shapes = sizedOutlines(shapesOf(figure([...three, ...circled(beside, 1)])));
    const marks = chargeMarks(shapes, L);
    expect(marks.map((m) => m.charge)).toEqual([1]);
    expect(Math.hypot(marks[0].at.x - beside[0], marks[0].at.y - beside[1])).toBeLessThan(0.05 * R);
  });

  it("reads a label O drawn in outline at a bond's end, a + set apart beside it, as it reads it without rings", () => {
    const f = figure([...three, fromLabel([c[0] + 30, c[1]], 180), ...outlined("O", c[0] + 26.1, c[1] + 3.6), ...outlined("+", c[0] + 34, c[1] - 1)]);
    expect(chargeMarks(sizedOutlines(shapesOf(f)), L)).toEqual([]);
    expect(summary(f)).toEqual(OXONIUM_AS_READ);
  });

  it("reads an OH drawn in outline as it does, and a ring with nothing in its hole as the letter it is", () => {
    const oh = figure([...three, fromLabel([c[0] + 30, c[1]], 180), ...outlined("OH", c[0] + 26.1, c[1] + 3.6)]);
    expect(chargeMarks(sizedOutlines(shapesOf(oh)), L)).toEqual([]);
    expect(summary(oh)).toEqual({ atoms: ["C", "C", "C", "C", "C", "O"], left: [] });
    const empty = figure([...three, ring(beside, R)]);
    expect(chargeMarks(sizedOutlines(shapesOf(empty)), L)).toEqual([]);
    expect(summary(empty)).toEqual(EMPTY_RING_AS_READ);
  });

  it("taken out, leaves what else is known of the figure: how many charts' lines were left out of it", () => {
    const shapes = { ...sizedOutlines(shapesOf(figure([...three, ring(beside, R), plus(beside, 0.8 * R)]))), charts: 2 };
    const marks = chargeMarks(shapes, L);
    expect(marks).toHaveLength(1);
    expect(withoutMarks(shapes, marks).charts).toBe(2);
  });

  it("takes no sign outside the hole: a plus by the ring, over its edge or beside it, makes no mark", () => {
    const over = figure([...three, ring(beside, R), plus([beside[0] + 0.9 * R, beside[1]], 0.8 * R)]);
    const by = figure([...three, ring(beside, R), plus([beside[0] + 1.6 * R, beside[1]], 0.8 * R)]);
    expect(chargeMarks(sizedOutlines(shapesOf(over)), L)).toEqual([]);
    expect(chargeMarks(sizedOutlines(shapesOf(by)), L)).toEqual([]);
  });

  it("takes no oval ring for a charge's, a zero's shape with a bar in it", () => {
    const zero: FigurePath = filled([oval(beside[0], beside[1], 0.65 * R, R, 32), oval(beside[0], beside[1], 0.45 * R, 0.8 * R, 32).reverse()], true);
    expect(chargeMarks(sizedOutlines(shapesOf(figure([...three, zero, minus(beside, 0.45 * R)]))), L)).toEqual([]);
  });

  it("gives a circled plus more than a bond from every atom to none, as a ring of pieces is: no O of it either", () => {
    const s = summary(figure([...three, ...circled(step(c, 30, 2), 1)]));
    expect(s).toEqual({ atoms: ["C", "C", "C", "C"], left: [] });
  });

  it("reads a ring of many small pieces with a plus of two strokes as before", () => {
    // (each piece a short dash filled, along the circle)
    const pieces = Array.from({ length: 24 }, (_, k) => {
      const a = (2 * Math.PI * k) / 24;
      const [u, v] = [-Math.sin(a), Math.cos(a)];
      const [x, y] = [beside[0] + R * Math.cos(a), beside[1] + R * Math.sin(a)];
      const [h, w] = [0.15, 0.04];
      return filled([[[x - h * u - w * v, y - h * v + w * u], [x + h * u - w * v, y + h * v + w * u], [x + h * u + w * v, y + h * v - w * u], [x - h * u + w * v, y - h * v - w * u]]]);
    });
    const signs = [stroke([beside[0] - 0.6 * R, beside[1]], [beside[0] + 0.6 * R, beside[1]]), stroke([beside[0], beside[1] - 0.6 * R], [beside[0], beside[1] + 0.6 * R])];
    expect(summary(figure([...three, ...pieces, ...signs]))).toEqual({ atoms: ["C", "C", "C", "C+"], left: [] });
  });
});

// (what the reader gives these today, held as it is)
const OXONIUM_AS_READ = { atoms: ["C", "C", "C", "C", "C", "O+"], left: [] };
const EMPTY_RING_AS_READ = { atoms: ["C", "C", "C", "C"], left: ["O"] };
