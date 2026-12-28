/** An arrow, a curve and a shape on their way to being others (./drawnBetween; docs/PRESENTING.md, *One thing becoming another*): the one's own as they set out, the other's once there, and what lies between known beforehand. */
import { describe, expect, it } from "vitest";
import { arrowPieces, halvesOf, type ArrowMeasures } from "../../../../lib/chem/reactionArrow";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import { outlinesOf } from "../../../../lib/chem/shapes";
import type { Arrow } from "../store/types";
import { arrowBetween, curveBetween, oneCurve, oneForm, oneShape, shapeBetween, type ArrowDrawn, type ArrowSeen, type ShapeSeen } from "./drawnBetween";

const measures: ArrowMeasures = { thickness: 0.1, headLength: 0.6, headWidth: 0.4, inset: 0.2, round: false };
const arrow = (x: number, y: number, more: Partial<Arrow> = {}): Arrow => ({ id: 1, x, y, angle: 0, length: 4, ...more });
const seen = (a: Arrow, m = measures): ArrowSeen => ({ arrow: a, measures: m });
const near = (p: { x: number; y: number }) => ({ x: expect.closeTo(p.x, 9), y: expect.closeTo(p.y, 9) });
const pieces = (d: ArrowDrawn) => arrowPieces(d.from, d.to, d.form, d.measures, d.halves);
/** Whether a point is inside an outline. */
const inside = (o: readonly { x: number; y: number }[], x: number, y: number) => o.reduce((odd, p, i) => {
  const q = o[(i + 1) % o.length];
  return p.y > y !== q.y > y && x < p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y) ? !odd : odd;
}, false);
/** What outlines cover of the page, point by point: the same picture however it is cut into pieces. */
const inked = (outlines: readonly (readonly { x: number; y: number }[])[]) => {
  const rows: string[] = [];
  for (let y = -6.013; y < 12; y += 0.0471) {
    let row = "";
    for (let x = -4.0171; x < 14; x += 0.0473) row += outlines.some((o) => inside(o, x, y)) ? "x" : ".";
    rows.push(row);
  }
  return rows;
};
/** An arrow's outlines as the page draws it. */
const onPage = ({ arrow: a, measures: m }: ArrowSeen) => {
  const { from, to } = arrowEnds(a);
  return arrowPieces(from, to, a, m, halvesOf(a));
};

describe("an arrow on its way", () => {
  it("covers what each arrow does at either end - whatever its bends, its weight and its form", () => {
    const pairs: [Arrow, Arrow][] = [
      [arrow(0, 0), arrow(9, 3, { angle: 1.2, length: 7, weight: "thick" })],
      [arrow(0, 0, { corners: [{ along: 0.5, across: 1 }] }), arrow(5, 5, { corners: [{ along: 0.2, across: -1 }, { along: 0.8, across: -1 }] })],
      [arrow(0, 0, { kind: "equilibrium", longer: "forward" }), arrow(5, 5, { kind: "equilibrium", longer: "backward", weight: "thin" })],
      [arrow(0, 0, { dash: true }), arrow(5, 5, { heads: 2 })],
      // (of two heads each; and of two and of one)
      [arrow(0, 0, { branches: [{ leaves: 0.4, to: { along: 1, across: -2 } }] }), arrow(5, 5, { branches: [{ leaves: 0.6, to: { along: 0.9, across: 2 } }] })],
      [arrow(0, 0, { branches: [{ leaves: 0.4, corners: [{ along: 0.4, across: -2 }], to: { along: 1, across: -2 } }] }), arrow(5, 5)],
    ];
    for (const [a, b] of pairs) {
      const [p, q] = [seen(a), seen(b, { ...measures, headLength: 0.9, inset: 0 })];
      const [first, last] = [inked(onPage(p)), inked(onPage(q))];
      expect(first.join("")).toContain("xxx");
      expect(inked(pieces(arrowBetween(p, q, 0, 0)))).toEqual(first);
      expect(inked(pieces(arrowBetween(p, q, 1, 1)))).toEqual(last);
      // (and neither of them half way)
      expect(inked(pieces(arrowBetween(p, q, 0.5, 0)))).not.toEqual(first);
    }
  });

  it("half way there lies half way, turned half as far the shorter way, half as long again, and as heavy as between the two", () => {
    const d = arrowBetween(seen(arrow(0, 0, { angle: (170 * Math.PI) / 180 })), seen(arrow(10, 2, { angle: (-170 * Math.PI) / 180, length: 8, weight: "thick" })), 0.5, 0);
    // (from 170 to -170 degrees by 180, not by 0: its tail to the right, 6 long)
    expect([d.from, d.to]).toEqual([near({ x: 8, y: 1 }), near({ x: 2, y: 1 })]);
    // (a thick line is twice as wide, its head half as large again)
    expect(d.measures.thickness).toBeCloseTo(0.15, 9);
    expect(d.measures.headLength).toBeCloseTo(0.75, 9);
  });

  it("bends from where the other's line would: a straight one's corners lie on it, a bent one's go to the other's places", () => {
    const bent = arrow(0, 0, { corners: [{ along: 0.5, across: 2 }] });
    expect(arrowBetween(seen(arrow(0, 0)), seen(bent), 1e-9, 0).form.corners).toEqual([{ along: expect.closeTo(0.5, 9), across: expect.closeTo(0, 6) }]);
    // (at the ends, only those each has)
    expect([0, 1].map((u) => arrowBetween(seen(arrow(0, 0)), seen(bent), u, 0).form.corners)).toEqual([undefined, [{ along: 0.5, across: 2 }]]);
    expect(arrowBetween(seen(arrow(0, 0)), seen(bent), 0.25, 0).form.corners).toEqual([{ along: expect.closeTo(0.5, 9), across: expect.closeTo(0.5, 9) }]);
  });

  it("keeps every head: a branch goes from where the one's leaves, turns and points to where the other's does; of another number of heads, or corners, each keeps its own", () => {
    const bent = (leaves: number, across: number) => ({ branches: [{ leaves, corners: [{ along: leaves, across }], to: { along: 1, across } }] });
    const [a, b] = [arrow(0, 0, bent(0.25, -2)), arrow(4, 0, bent(0.75, 4))];
    expect(oneForm(a, b)).toBe(true);
    for (const side of [0, 1] as const) expect(arrowBetween(seen(a), seen(b), 0.5, side).form.branches).toEqual([{ leaves: 0.5, corners: [{ along: 0.5, across: 1 }], to: { along: 1, across: 1 } }]);
    expect([0, 1].map((u) => arrowBetween(seen(a), seen(b), u, 0).form.branches)).toEqual([a.branches, b.branches]);
    const straight = arrow(4, 0, { branches: [{ leaves: 0.5, to: { along: 1, across: 2 } }] });
    expect([oneForm(a, straight), oneForm(a, arrow(4, 0)), oneForm(a, { ...b, branches: [...b.branches!, ...b.branches!] })]).toEqual([false, false, false]);
    expect([0, 1].map((side) => arrowBetween(seen(a), seen(straight), 0.5, side as 0 | 1).form.branches)).toEqual([a.branches, straight.branches]);
    expect(arrowBetween(seen(a), seen(arrow(4, 0)), 0.5, 1).form.branches).toBeUndefined();
  });

  it("is of one form or of two", () => {
    expect([oneForm({}, { weight: "thick", corners: [{ along: 0.5, across: 1 }] }), oneForm({ heads: undefined }, {}), oneForm({}, { dash: true }), oneForm({}, { heads: 2 }), oneForm({ kind: "equilibrium" }, { kind: "equilibrium", longer: "forward" }), oneForm({ kind: "equilibrium" }, {})]).toEqual([true, true, false, false, true, false]);
    // (of two, each keeps its own on the way)
    const two = [seen(arrow(0, 0, { dash: true })), seen(arrow(4, 0, { heads: 2 }))] as const;
    expect([arrowBetween(...two, 0.5, 0).form, arrowBetween(...two, 0.5, 1).form]).toEqual([{ dash: true }, { heads: 2 }]);
  });
});

describe("an arrow on the atoms on its way", () => {
  const curve = (x: number, dots: number) => ({ start: { x, y: 0 }, c1: { x, y: 1 }, c2: { x: x + 1, y: 1 }, end: { x: x + 1, y: 0 }, dots: Array.from({ length: dots }, (_, i) => ({ c: { x: x - 0.1 * i, y: -0.2 }, r: 0.05 })) });
  it("goes end for end and bend for bend, its dots with it", () => {
    const d = curveBetween(curve(0, 2), { ...curve(4, 2), c1: { x: 4, y: 3 } }, 0.5, 0);
    expect([d.start, d.c1, d.end, d.dots[1].c]).toEqual([near({ x: 2, y: 0 }), near({ x: 2, y: 2 }), near({ x: 3, y: 0 }), near({ x: 1.9, y: -0.2 })]);
  });
  it("turned the other way round, turns on its way as long and as bent as it is, its dots at its tail", () => {
    // (the same curve, from right to left and under the line)
    const back = { start: { x: 5, y: 0 }, c1: { x: 5, y: -1 }, c2: { x: 4, y: -1 }, end: { x: 4, y: 0 }, dots: [{ c: { x: 5, y: 0.2 }, r: 0.05 }] };
    const d = curveBetween(curve(0, 1), back, 0.5, 0);
    const off = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
    expect([off(d.start, d.end), off(d.start, d.c1), off(d.c1, d.c2), off(d.c2, d.end), off(d.dots[0].c, d.start)]).toEqual([1, 1, 1, 1, 0.2].map((x) => expect.closeTo(x, 9)));
    // (a quarter round, about the middle of the way)
    expect([(d.start.x + d.end.x) / 2, d.start.x - d.end.x]).toEqual([expect.closeTo(2.5, 9), expect.closeTo(0, 9)]);
    for (const [u, of] of [[0, curve(0, 1)], [1, back]] as const) expect(curveBetween(curve(0, 1), back, u, u)).toEqual(of);
  });
  it("with dots only one of them has, each keeps its own by its tail", () => {
    expect(curveBetween(curve(0, 2), curve(4, 0), 0.5, 0).dots.map((x) => x.c)).toEqual([near({ x: 2, y: -0.2 }), near({ x: 1.9, y: -0.2 })]);
    expect(curveBetween(curve(0, 2), curve(4, 0), 0.5, 1).dots).toEqual([]);
  });
  it("is drawn as one where the two are of one kind, with the same heads", () => {
    const [ends, r] = [[{ atom: 1 }, { atom: 2 }], { id: 1, kind: "link" as const }];
    expect(oneCurve({ ...r, ends }, { ...r, ends, shape: { heads: [true, true], side: 1 }, color: "#ff0000" })).toBe(true);
    expect(oneCurve({ ...r, ends }, { ...r, ends, shape: { heads: [false, true] } })).toBe(false);
    expect(oneCurve({ ...r, ends }, { ...r, ends, kind: "electrons" })).toBe(false);
    expect(oneCurve({ ...r, ends, kind: "electrons" }, { ...r, ends, kind: "electrons", shape: { half: true } })).toBe(false);
  });
});

describe("a shape on its way", () => {
  const box = (x0: number, y0: number, x1: number, y1: number, more: Partial<ShapeSeen> = {}): ShapeSeen => ({ kind: "rect", x0, y0, x1, y1, width: 1, ...more });
  const PT = 0.1;

  it("is each of the two at either end, a circle as round as it is", () => {
    const [a, b] = [box(0, 0, 4, 2, { radius: 3, fill: "#ff0000" }), box(10, 0, 14, 8, { width: 2, stroke: "#0000ff" })];
    expect(shapeBetween(a, b, 0, PT, "#000000").outline).toEqual(outlinesOf(a, PT)[0].points.map(near));
    expect(shapeBetween(a, b, 1, PT, "#000000").outline).toEqual(outlinesOf(b, PT)[0].points.map(near));
    // (a rectangle to a circle: each point of the way on the edge it sets out from, and on the one it comes to)
    const c = box(10, 0, 14, 4, { kind: "ellipse" });
    for (const p of shapeBetween(box(0, 0, 4, 2), c, 0, PT, "#000000").outline) expect(Math.min(Math.abs(p.x), Math.abs(p.x - 4), Math.abs(p.y), Math.abs(p.y - 2))).toBeLessThan(1e-9);
    // (the circle's edge as it is drawn, in many short sides: within a five hundredth of its size)
    for (const p of shapeBetween(box(0, 0, 4, 2), c, 1, PT, "#000000").outline) expect(Math.abs(Math.hypot(p.x - 12, p.y - 2) - 2)).toBeLessThan(0.004);
  });

  it("goes side for side, its corners as round as between the two, its line as wide", () => {
    const d = shapeBetween(box(0, 0, 4, 2), box(10, 0, 18, 6, { width: 3 }), 0.5, PT, "#000000");
    expect(d.outline).toEqual([near({ x: 5, y: 0 }), near({ x: 11, y: 0 }), near({ x: 11, y: 4 }), near({ x: 5, y: 4 })]);
    expect([d.width, d.closed]).toEqual([expect.closeTo(0.2, 9), true]);
    const l = shapeBetween(box(0, 0, 4, 2, { kind: "line" }), box(10, 0, 18, 6, { kind: "line" }), 0.5, PT, "#000000");
    expect([l.outline, l.closed]).toEqual([[near({ x: 5, y: 0 }), near({ x: 11, y: 4 })], false]);
  });

  it("takes a line's either end for its first: one drawn from the other end does not turn round", () => {
    const l = shapeBetween(box(0, 0, 4, 2, { kind: "line" }), box(18, 6, 10, 0, { kind: "line" }), 0.5, PT, "#000000");
    expect(l.outline).toEqual([near({ x: 5, y: 0 }), near({ x: 11, y: 4 })]);
  });

  it("half way from a square to a circle is as far out as between the two: at a corner, between 1.414 and 1", () => {
    const d = shapeBetween(box(-1, -1, 1, 1), box(-1, -1, 1, 1, { kind: "ellipse" }), 0.5, PT, "#000000");
    const corner = d.outline.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y)), 0);
    expect(corner).toBeCloseTo((Math.SQRT2 + 1) / 2, 2);
  });

  it("goes over from colour to colour, and a line or a fill only one of them has comes in its own", () => {
    const [a, b] = [box(0, 0, 1, 1, { fill: "#ff0000", stroke: "none" }), box(0, 0, 1, 1, { fill: "#0000ff" })];
    expect(shapeBetween(a, b, 0.5, PT, "#101010")).toMatchObject({ fill: "#800080", filled: 1, stroke: "#101010", stroked: 0.5 });
    expect(shapeBetween(b, box(0, 0, 1, 1), 0.25, PT, "#101010")).toMatchObject({ fill: "#0000ff", filled: 0.75, stroked: 1 });
    expect(shapeBetween(box(0, 0, 1, 1), box(0, 0, 1, 1), 0.5, PT, "#101010")).toMatchObject({ filled: 0 });
  });

  it("is drawn as one where both are boxes or both lines, dashed or neither", () => {
    expect([oneShape(box(0, 0, 1, 1), box(0, 0, 1, 1, { kind: "ellipse" })), oneShape(box(0, 0, 1, 1), box(0, 0, 1, 1, { kind: "line" })), oneShape(box(0, 0, 1, 1), box(0, 0, 1, 1, { dash: true }))]).toEqual([true, false, false]);
  });
});
