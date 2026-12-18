import { describe, expect, it } from "vitest";
import { forgetLaidOut, layout2D, type Layout2D } from "../engine";
import type { LayoutInput } from "../perceive";
import { fromSmiles } from "./fromSmiles";
import {
  drawingDifferences,
  drawingRecord,
  drawingsCrossed,
  listTimes,
  median,
  medianAbsoluteDeviation,
  percentile90,
  placedRecord,
  saidDifference,
  timesOf,
  type DrawingRecord,
} from "./measure";

// (a made-up drawing of three atoms: a centre with a wedge to one, an H drawn on it, one atom in perspective)
const input: LayoutInput = {
  atoms: [
    { el: "C", hs: 1 },
    { el: "O", hs: 1 },
    { el: "N", hs: 2 },
  ],
  bonds: [
    { a: 0, b: 1, order: 1 },
    { a: 0, b: 2, order: 1 },
  ],
};
const drawing = (change: (d: Layout2D) => void = () => {}): DrawingRecord => {
  const d: Layout2D = {
    x: [0.5, 1.5, -0.25],
    y: [0, 0.5, 0.75],
    depth: [null, 0.25, null],
    solid: [false, false, false],
    bold: [],
    toward: [],
    dashed: [],
    wedges: [{ from: 0, to: 1, stereo: "up" }],
    hydrogens: [{ on: 0, at: { x: 0.5, y: -1 } }],
  };
  change(d);
  return drawingRecord(input, d);
};
const one = (r: DrawingRecord) => ({ molecules: { Made: r } });

describe("two checkouts' drawings, compared", () => {
  it("finds a drawing the same as itself", () => {
    expect(drawingDifferences(one(drawing()), one(drawing()))).toEqual([]);
  });

  it("names a molecule one atom of which moved by 2e-6 of a bond, with the move", () => {
    const moved = drawing((d) => (d.x[1] += 2e-6));
    const [d, ...rest] = drawingDifferences(one(drawing()), one(moved));
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ list: "molecules", name: "Made", changed: [] });
    expect(d.move).toBeCloseTo(2e-6, 9);
    expect(saidDifference(d)).toBe("Made (molecules): largest move 0.000002");
  });

  it("takes a move of 4e-7 of a bond for none: each number is kept to 1e-6", () => {
    expect(drawingDifferences(one(drawing()), one(drawing((d) => (d.x[1] += 4e-7))))).toEqual([]);
  });

  it("names a wedge turned to a hash, a depth gone and an H added, each", () => {
    const changed = (change: (d: Layout2D) => void) => drawingDifferences(one(drawing()), one(drawing(change)))[0];
    expect(changed((d) => (d.wedges[0].stereo = "down"))).toEqual({ list: "molecules", name: "Made", move: 0, changed: ["wedge"] });
    expect(changed((d) => (d.depth[1] = null))).toEqual({ list: "molecules", name: "Made", move: 0, changed: ["depth"] });
    expect(changed((d) => d.hydrogens.push({ on: 2, at: { x: -1, y: 1 } }))).toEqual({ list: "molecules", name: "Made", move: 0, changed: ["H"] });
  });

  it("writes each label's reading and each bond run through a label, and names a change in either, with where", () => {
    const own = drawing();
    expect(own).toMatchObject({ reads: [], crossed: [] });
    const read = drawing((d) => (d.reads = [undefined, "left", undefined]));
    expect(read).toMatchObject({ reads: ["1:left"] });
    expect(drawingDifferences(one(own), one(read))[0]).toEqual({ list: "molecules", name: "Made", move: 0, changed: ["reads"] });
    const through = { ...(own as Extract<DrawingRecord, { atoms: unknown }>), crossed: ["2/0-1"] };
    const [d] = drawingDifferences(one(through), one(own));
    expect(d).toEqual({ list: "molecules", name: "Made", move: 0, changed: ["crossed"], crossed: { here: ["2/0-1"], there: [] } });
    expect(saidDifference(d)).toBe("Made (molecules): crossed changed; bonds through a label 2/0-1 here, none there");
    expect(drawingsCrossed({ molecules: { Made: through, Other: own } })).toEqual([{ list: "molecules", name: "Made", crossed: ["2/0-1"] }]);
    // (a file written before they were kept has neither: nothing is said of them)
    const { reads: _r, crossed: _c, ...older } = through;
    expect(drawingDifferences(one(older), one(read))).toEqual([]);
  });

  it("says which molecule is drawn on one side only", () => {
    const own = { molecules: { Made: drawing(), Other: drawing() } };
    const other = { molecules: { Made: drawing() }, heldout: { Kept: drawing() } };
    const found = drawingDifferences(own, other);
    expect(found).toEqual([
      { list: "molecules", name: "Other", onlyIn: "this", changed: [] },
      { list: "heldout", name: "Kept", onlyIn: "other", changed: [] },
    ]);
    expect(found.map(saidDifference)).toEqual(["Other (molecules): drawn in this file only", "Kept (heldout): drawn in the other file only"]);
  });

  it("tells a drawing from what the engine threw, and the same error from itself", () => {
    expect(drawingDifferences(one({ error: "no" }), one({ error: "no" }))).toEqual([]);
    expect(drawingDifferences(one({ error: "no" }), one(drawing()))[0].changed).toEqual(["error"]);
  });

  it("writes a complex's wedge from its narrow end, its depth and solid atoms as placed", () => {
    const r = placedRecord({
      atoms: [
        { el: "Fe", x: 0, y: 0 },
        { el: "C", x: 1.0000004, y: -0.5, z: 0.3, stereoCentre: true },
      ],
      bonds: [{ a1: 0, a2: 1, stereo: "down", narrow: 1 }],
    });
    expect(r).toEqual({
      atoms: [
        { el: "Fe", x: 0, y: 0, depth: null, solid: false },
        { el: "C", x: 1, y: -0.5, depth: 0.3, solid: true },
      ],
      hydrogens: [],
      wedges: [{ from: 1, to: 0, stereo: "down" }],
    });
  });
});

describe("the statistics of the times", () => {
  it("takes the middle value of five", () => {
    // 9, 1, 7, 3, 5 in order: 1 3 5 7 9; the third is 5
    expect(median([9, 1, 7, 3, 5])).toBe(5);
    // of four, the mean of the two in the middle: 1 3 | 5 7 -> (3 + 5) / 2 = 4
    expect(median([7, 1, 5, 3])).toBe(4);
  });

  it("takes the 90th percentile at rank ceil(0.9 n)", () => {
    // ten values 1..10: ceil(0.9 * 10) = 9, the ninth is 9
    expect(percentile90([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])).toBe(9);
    // twelve values 1..12: ceil(0.9 * 12) = ceil(10.8) = 11, the eleventh is 11
    expect(percentile90([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe(11);
    // one value: rank ceil(0.9) = 1
    expect(percentile90([4])).toBe(4);
  });

  it("takes the median absolute deviation as the median of the distances from the median", () => {
    // 1 2 3 4 100: median 3; distances 2 1 0 1 97 -> in order 0 1 1 2 97, median 1
    expect(medianAbsoluteDeviation([1, 2, 3, 4, 100])).toBe(1);
    // 10 12 14 20: median (12 + 14) / 2 = 13; distances 3 1 1 7 -> 1 1 3 7, median (1 + 3) / 2 = 2
    expect(medianAbsoluteDeviation([10, 12, 14, 20])).toBe(2);
  });

  it("sums a list up: its median, 90th percentile and sum", () => {
    // 2 4 6 8 10: median 6; ceil(4.5) = 5th is 10; sum 30
    expect(listTimes([10, 2, 8, 4, 6])).toEqual({ n: 5, median: 6, p90: 10, sum: 30 });
  });

  it("calls once untimed, then five times timed, forgetting before each", () => {
    const seen: string[] = [];
    let now = 0;
    const times = timesOf(
      () => {
        seen.push("call");
        now += 3;
      },
      () => seen.push("forget"),
      () => now,
    );
    expect(times).toEqual([3, 3, 3, 3, 3]);
    expect(seen).toEqual(Array.from({ length: 6 }, () => ["forget", "call"]).flat());
  });
});

describe("a cold call is cold", () => {
  it("lays a molecule out afresh with what the engine keeps forgotten, ten times as long as a call that finds it kept", () => {
    // (cholesterol: a steroid with eight stereocentres)
    const g = fromSmiles("C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C");
    const cold = timesOf(() => layout2D(g), forgetLaidOut);
    const warm = timesOf(() => layout2D(g), null);
    for (const t of cold) expect(t).toBeGreaterThanOrEqual(10 * median(warm));
  });
});
