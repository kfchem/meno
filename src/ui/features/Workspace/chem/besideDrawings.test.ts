import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Turned } from "./make3d";
import type { Box } from "./blocks3d";
import { GAP, linesOf, packed, placeBeside, sideTaken, triedSides, type FromDrawing, type Tried } from "./besideDrawings";

/** A molecule in 3D as wide and as high as given, its middle at its origin. */
const item = (wide: number, high = 2): Turned => ({ turn: [0, 0, 0, 1], start: { x: 0, y: 0 }, reach: { x0: -wide / 2, x1: wide / 2, y0: -high / 2, y1: high / 2 }, flat: [], height: 1 });
const box = (x0: number, x1: number, y0: number, y1: number): Box => ({ x0, x1, y0, y1 });
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** Where a molecule placed at `at` reaches. */
const reachAt = (t: Turned, at: { x: number; y: number }): Box => box(at.x + t.reach.x0, at.x + t.reach.x1, at.y + t.reach.y0, at.y + t.reach.y1);
const PLUS = 0.8 * NOMINAL_BOND_LENGTH;
const plusAt = (x: number, y: number) => box(x - PLUS, x + PLUS, y - PLUS, y + PLUS);
const ARROW = 0.4 * NOMINAL_BOND_LENGTH;
const arrowFrom = (x0: number, x1: number, y: number) => box(x0 - ARROW, x1 + ARROW, y - ARROW, y + ARROW);
const WIDE: Box = box(-40, 80, -40, 40);
const near = (x: number) => expect.closeTo(x, 9);

describe("the gap", () => {
  it("is a bond and a half: 2.7 of the page", () => {
    expect(GAP).toBeCloseTo(2.7, 12);
  });
});

/**
 * A reaction of two and two, as drawn in a row: cyclohexanol + iodoethane -> cyclohexyl ethyl ether + HI. The drawings' boxes,
 * the "+" signs and the arrow as the page has them; each drawing's molecule in 3D about as large as the drawing.
 */
const cyclohexanol = box(0, 5.5, -2.5, 2.5);
const iodoethane = box(9.5, 13.5, -1, 1);
const ether = box(23.5, 31, -2.5, 2.5);
const hi = box(35, 37, -0.6, 0.6);
const scheme = [cyclohexanol, iodoethane, ether, hi];
const sideways = [plusAt(7.5, 0), arrowFrom(15.5, 21.5, 0), plusAt(33, 0)];
const made2and2: FromDrawing[] = [
  { drawing: cyclohexanol, items: [item(6, 5)] },
  { drawing: iodoethane, items: [item(5, 3)] },
  { drawing: ether, items: [item(8, 5)] },
  { drawing: hi, items: [item(3, 2)] },
];

describe("a reaction scheme made in 3D at once: each molecule beside its own drawing, in the drawings' order", () => {
  it("2 + 2 in a row: each under its own drawing, its middle under the drawing's, their tops on one line a gap under the lowest drawing", () => {
    const placed = placeBeside(made2and2, WIDE, { taken: [...scheme, ...sideways] });
    expect(placed.inView).toBe(true);
    // (the line: under the lowest drawing's foot, -2.5, by the gap: -5.2; each one's top on it - its middle half its height lower)
    expect(placed.at.map((ps) => ps.map((p) => p.x))).toEqual([[near(2.75)], [near(11.5)], [near(27.25)], [near(36)]]);
    const ys = placed.at.map((ps) => ps[0].y);
    [-7.7, -6.7, -7.7, -6.2].forEach((y, i) => expect(ys[i]).toBeCloseTo(y, 12));
    // (left to right as the drawings are: cyclohexanol's first, HI's last - never past the arrow or a "+")
    const xs = placed.at.map((ps) => ps[0].x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    placed.at.forEach((ps, i) => {
      const r = reachAt(made2and2[i].items[0], ps[0]);
      for (const b of [...scheme, ...sideways]) expect(overlaps(r, b)).toBe(false);
      // (under its own drawing: its middle within the drawing's width)
      expect(ps[0].x).toBeGreaterThanOrEqual(scheme[i].x0);
      expect(ps[0].x).toBeLessThanOrEqual(scheme[i].x1);
    });
    // (the box that holds them: from cyclohexanol's left, -0.25, to HI's right, 37.5; from the ether's foot, -10.2, to the line, -5.2)
    expect(placed.box.x0).toBeCloseTo(-0.25, 12);
    expect(placed.box.x1).toBeCloseTo(37.5, 12);
    expect(placed.box.y0).toBeCloseTo(-10.2, 12);
    expect(placed.box.y1).toBeCloseTo(-5.2, 12);
  });

  it("the same scheme with the room under it out of view: over it, each over its own drawing, in the same order", () => {
    const placed = placeBeside(made2and2, box(-10, 50, -6, 20), { taken: [...scheme, ...sideways] });
    expect(placed.inView).toBe(true);
    expect(placed.at.map((ps) => ps[0].x)).toEqual([2.75, 11.5, 27.25, 36].map(near));
    // (their feet on one line a gap over the highest drawing's top, 2.5: 5.2)
    [7.7, 6.7, 7.7, 6.2].forEach((y, i) => expect(placed.at[i][0].y).toBeCloseTo(y, 12));
  });

  it("two drawings with no arrow, side by side: each under its own, left under left", () => {
    const left = box(0, 4.5, -0.5, 1.6);
    const right = box(8, 12.5, -0.5, 1.6);
    const placed = placeBeside([{ drawing: left, items: [item(5, 3)] }, { drawing: right, items: [item(5, 3)] }], WIDE, { taken: [left, right] });
    expect(placed.at).toEqual([[{ x: near(2.25), y: near(-4.7) }], [{ x: near(10.25), y: near(-4.7) }]]);
  });

  it("two drawings closer than their molecules are wide: moved apart about where they are wanted, a gap between, in their order", () => {
    // (wanted from -0.75 and from 4.75, each 6 wide: the second must start 6 + 2.7 = 8.7 after the first. Moved apart together
    //  about their middle: the first from -2.35, the second from 6.35 - their middles 0.65 and 9.35, about the drawings' 5)
    const left = box(0, 4.5, -0.5, 1.6);
    const right = box(5.5, 10, -0.5, 1.6);
    const placed = placeBeside([{ drawing: left, items: [item(6)] }, { drawing: right, items: [item(6)] }], WIDE, { taken: [left, right] });
    expect(placed.at[0][0].x).toBeCloseTo(0.65, 12);
    expect(placed.at[1][0].x).toBeCloseTo(9.35, 12);
    expect(placed.at[1][0].x - placed.at[0][0].x).toBeCloseTo(6 + GAP, 12);
  });

  it("a scheme of three steps, four drawings and three arrows: four molecules under them, in the drawings' order", () => {
    const drawings = [0, 8, 16, 24].map((x) => box(x, x + 4, -1, 1));
    const arrows = [5, 13, 21].map((x) => arrowFrom(x, x + 2, 0));
    const made = drawings.map((d) => ({ drawing: d, items: [item(4)] }));
    const placed = placeBeside(made, WIDE, { taken: [...drawings, ...arrows] });
    expect(placed.at.map((ps) => ps[0])).toEqual([2, 10, 18, 26].map((x) => ({ x: near(x), y: near(-1 - GAP - 1) })));
  });

  it("a vertical scheme, three drawings one over another: each to the right of its own, level with it, top to bottom", () => {
    const drawings = [box(0, 4, 10, 12), box(0, 4, 4, 6), box(0, 4, -2, 0)];
    const arrows = [box(1.3, 2.7, 6.5, 9.5), box(1.3, 2.7, 0.5, 3.5)];
    // (given bottom first: placed by where they stand, not the order given)
    const made = [2, 1, 0].map((i) => ({ drawing: drawings[i], items: [item(4)] }));
    const placed = placeBeside(made, WIDE, { taken: [...drawings, ...arrows] });
    // (the column's right edge, 4, and the gap: from 6.7 - its middle 2 further on, 8.7 - each at its drawing's middle height)
    expect(placed.at.map((ps) => ps[0].x)).toEqual([8.7, 8.7, 8.7].map(near));
    expect(placed.at.map((ps) => ps[0].y)).toEqual([-1, 5, 11].map(near));
  });

  it("a vertical scheme with its reagents written right of an arrow, in the way: to the left, each level with its drawing", () => {
    const drawings = [box(0, 4, 10, 12), box(0, 4, 4, 6)];
    const words = box(3, 9, 6.2, 9.8);
    const made = drawings.map((d) => ({ drawing: d, items: [item(4, 3)] }));
    const placed = placeBeside(made, WIDE, { taken: [...drawings, words] });
    // (to the right, the molecules - 3 high about 11 and about 5 - reach 9.5 to 12.5 and 3.5 to 6.5: the words, 6.2 to 9.8, in the way of both)
    expect(placed.at.map((ps) => ps[0])).toEqual([
      { x: near(-4.7), y: near(11) },
      { x: near(-4.7), y: near(5) },
    ]);
  });

  it("a drawing whose place below is taken: the whole row goes over the drawings - each over its own - where that is free", () => {
    const left = box(0, 4.5, -0.5, 1.6);
    const right = box(8, 12.5, -0.5, 1.6);
    const words = box(0, 4, -6, -3.5);
    const placed = placeBeside([{ drawing: left, items: [item(5, 3)] }, { drawing: right, items: [item(5, 3)] }], WIDE, { taken: [left, right, words] });
    expect(placed.at).toEqual([[{ x: near(2.25), y: near(1.6 + GAP + 1.5) }], [{ x: near(10.25), y: near(1.6 + GAP + 1.5) }]]);
  });

  it("a drawing whose place below is taken, and over them too: the row goes on down past what is under it, the least way out, still one line", () => {
    const left = box(0, 4.5, -0.5, 1.6);
    const right = box(8, 12.5, -0.5, 1.6);
    const under = box(0, 4, -6, -3.5);
    const over = box(0, 12.5, 2, 12);
    const placed = placeBeside([{ drawing: left, items: [item(5, 3)] }, { drawing: right, items: [item(5, 3)] }], WIDE, { taken: [left, right, under, over] });
    // (below, past the words to -6 - GAP: tops at -8.7, middles 1.5 lower; above, past 12 + GAP: farther out)
    expect(placed.at).toEqual([[{ x: near(2.25), y: near(-10.2) }], [{ x: near(10.25), y: near(-10.2) }]]);
  });

  it("several stereoisomers of one drawing in a scheme: side by side under it, the next drawing's moved on so as not to overlap", () => {
    const a = box(0, 4, -1, 1);
    const b = box(8, 12, -1, 1);
    const placed = placeBeside([{ drawing: a, items: [item(4), item(4)] }, { drawing: b, items: [item(4)] }], WIDE, { taken: [a, b] });
    // (a's two: 4 + 2.7 + 4 = 10.7 wide, wanted from -3.35; b's from 8. b must start 10.7 + 2.7 = 13.4 after a's: together, about their
    //  wanted starts less that, (-3.35 + 8 - 13.4) / 2 = -4.375: a's from -4.375, b's from 9.025)
    expect(placed.at[0].map((p) => p.x)).toEqual([near(-2.375), near(4.325)]);
    expect(placed.at[1][0].x).toBeCloseTo(11.025, 12);
  });
});

describe("a drawing alone", () => {
  it("rests to its right where nothing is there, as ever", () => {
    const placed = placeBeside([{ drawing: box(0, 4, 0, 2), items: [item(2)] }], WIDE);
    expect(placed.at[0][0]).toEqual({ x: near(4 + GAP + 1), y: near(1) });
  });

  it("in a scheme, never crosses an arrow or a \"+\": cyclohexanol to its left, iodoethane and the ether below, HI to its right", () => {
    const taken = [...scheme, ...sideways];
    const alone = (i: number) => placeBeside([made2and2[i]], WIDE, { taken }).at[0][0];
    // (cyclohexanol: a "+" to its right, nothing to its left - its right edge a gap from the drawing's left, 0, its middle 3 further)
    expect(alone(0)).toEqual({ x: near(-GAP - 3), y: near(0) });
    // (iodoethane: a "+" to its left, the arrow to its right - below it, its top a gap under it)
    expect(alone(1)).toEqual({ x: near(11.5), y: near(-1 - GAP - 1.5) });
    expect(alone(2)).toEqual({ x: near(27.25), y: near(-2.5 - GAP - 2.5) });
    expect(alone(3)).toEqual({ x: near(37 + GAP + 1.5), y: near(0) });
  });

  it("goes on out past what is in its way only where every side is taken: on the side it goes out least on", () => {
    const d = box(0, 4, 0, 2);
    const ring = [box(4.5, 10, -1, 3), box(-5, -0.5, -1, 3), box(-1, 5, -9, -1), box(-1, 5, 3, 7)];
    const placed = placeBeside([{ drawing: d, items: [item(2)] }], WIDE, { taken: ring });
    // (each side's row starts a gap, 2.7, from the drawing. Right: from 6.7, past 10 by the gap, 6 out; left: from -2.7, past -5,
    //  5 out; below: from -2.7, past -9, 9 out; above: from 4.7, past 7, 5 out - to the left, first of the least)
    const tried = triedSides({ across: true, drawings: [0] }, [{ drawing: d, items: [item(2)] }], WIDE, ring);
    expect(tried.map((t) => t.out)).toEqual([6, 5, 9, 5].map(near));
    expect(placed.at[0][0]).toEqual({ x: near(-5 - GAP - 1), y: near(1) });
  });
});

describe("the lines drawings stand in", () => {
  it("a row: left to right, whatever order they are given in", () => {
    expect(linesOf([iodoethane, hi, cyclohexanol, ether])).toEqual([{ across: true, drawings: [2, 0, 3, 1] }]);
  });

  it("a column: top to bottom", () => {
    expect(linesOf([box(0, 4, -2, 0), box(0, 4, 10, 12), box(0, 4, 4, 6)])).toEqual([{ across: false, drawings: [1, 2, 0] }]);
  });

  it("a scheme in two rows: each a row, the upper first", () => {
    const upper = [box(0, 4, 10, 12), box(8, 12, 10, 12), box(16, 20, 10, 12)];
    const lower = [box(0, 4, 0, 2), box(8, 12, 0, 2)];
    expect(linesOf([...lower, ...upper])).toEqual([
      { across: true, drawings: [2, 3, 4] },
      { across: true, drawings: [0, 1] },
    ]);
  });

  it("a scheme in two rows: the upper row's molecules over it, where under it the lower row stands; the lower's under it", () => {
    const upper = [box(0, 4, 6, 8), box(8, 12, 6, 8)];
    const lower = [box(0, 4, 0, 2), box(8, 12, 0, 2)];
    const all = [...upper, ...lower];
    const placed = placeBeside(all.map((d) => ({ drawing: d, items: [item(4)] })), WIDE, { taken: all });
    expect(placed.at.map((ps) => ps[0].y)).toEqual([8 + GAP + 1, 8 + GAP + 1, -GAP - 1, -GAP - 1].map(near));
  });
});

describe("lines placed one after another", () => {
  it("a row placed after another keeps clear of the molecules placed for the one before: under its words, not over into them", () => {
    // (the upper row's molecules go under it, from 9 - 2.7 = 6.3 down to 4.3. The lower row's: under it the words, to -6, so 6 out,
    //  its tops at -8.7; over it the upper row's molecules, then the upper drawings - 9 out: under, past the words)
    const upper = [box(0, 4, 9, 11), box(8, 12, 9, 11)];
    const lower = [box(0, 4, 0, 2), box(8, 12, 0, 2)];
    const words = box(-1, 13, -6, -1);
    const all = [...upper, ...lower];
    const placed = placeBeside(all.map((d) => ({ drawing: d, items: [item(4)] })), WIDE, { taken: [...all, words] });
    expect(placed.at.map((ps) => ps[0].y)).toEqual([6.3 - 1, 6.3 - 1, -8.7 - 1, -8.7 - 1].map(near));
    const reached = placed.at.map((ps) => reachAt(item(4), ps[0]));
    for (let i = 0; i < reached.length; i++) for (let j = i + 1; j < reached.length; j++) expect(overlaps(reached[i], reached[j])).toBe(false);
  });
});

describe("packed", () => {
  it("leaves each where it is wanted where none overlap", () => {
    expect(packed([0, 10, 20], [4, 4, 4], 2)).toEqual([0, 10, 20]);
  });

  it("moves those that would overlap apart together, about where they are wanted, keeping their order", () => {
    // (wanted at 0 and 1, each 4 long, 2 apart: the second must be 6 after the first - together about 0.5: -2.5 and 3.5)
    expect(packed([0, 1], [4, 4], 2)).toEqual([-2.5, 3.5]);
    // (a third, wanted at 20, stays)
    expect(packed([0, 1, 20], [4, 4, 4], 2)).toEqual([-2.5, 3.5, 20]);
  });
});

describe("which side is taken", () => {
  const t = (out: number, inView: boolean, side: Tried["side"] = "below"): Tried => ({ side, out, inView, at: [], boxes: [], box: box(0, 0, 0, 0) });

  it("free and seen whole first; then free; then seen whole, gone out least; then gone out least", () => {
    expect(sideTaken([t(3, true, "right"), t(0, true, "left")]).side).toBe("left");
    expect(sideTaken([t(3, true, "right"), t(0, false, "left")]).side).toBe("left");
    expect(sideTaken([t(5, false, "right"), t(9, true, "left")]).side).toBe("left");
    expect(sideTaken([t(5, false, "right"), t(2, false, "left")]).side).toBe("left");
    expect(sideTaken([t(0, true, "right"), t(0, true, "left")]).side).toBe("right");
  });

  it("where the view cannot move (a conversation's frame): seen whole first", () => {
    expect(sideTaken([t(0, false, "right"), t(3, true, "left")], true).side).toBe("left");
    expect(sideTaken([t(3, true, "right"), t(0, true, "left")], true).side).toBe("left");
  });

  it("each side tried gone on out past what is in its way, and said free or not", () => {
    const d = box(0, 4, 0, 2);
    const tried = triedSides({ across: true, drawings: [0] }, [{ drawing: d, items: [item(2)] }], WIDE, [box(4.5, 8, -1, 3)]);
    expect(tried.map((x) => x.side)).toEqual(["right", "left", "below", "above"]);
    // (right: from 4 + 2.7 = 6.7, past 8 by the gap: 4 out; the others free)
    expect(tried.map((x) => x.out)).toEqual([near(4), 0, 0, 0]);
    expect(tried.map((x) => x.out > 0)).toEqual([true, false, false, false]);
  });
});
