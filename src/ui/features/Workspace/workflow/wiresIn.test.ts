import { describe, expect, it } from "vitest";
import { wiresIn } from "./parts";

// A workflow's wire taken by a box or a lasso: both its ends taken - the step it goes into, and the set it comes out of or the step
// that made that set (docs/WORKFLOWS.md, *Wires*).

const flow = {
  sets: [
    { id: 1, x0: 0, y0: 0, x1: 1, y1: 1 },
    { id: 2, x0: 0, y0: 0, x1: 1, y1: 1, made: { step: 10, exit: "out" } },
  ],
  steps: [
    { id: 10, kind: "conformers", x: 0, y: 0 },
    { id: 11, kind: "conformers", x: 0, y: 0 },
  ],
  wires: [
    { id: 100, from: { set: 1 }, to: { step: 10 } },
    { id: 101, from: { set: 2 }, to: { step: 11 } },
  ],
} as unknown as Parameters<typeof wiresIn>[0];

describe("the wires a box takes", () => {
  it("are those both of whose ends it takes", () => {
    expect(wiresIn(flow, { sets: [1], steps: [10] })).toEqual([100]);
    // (a step's result set is its step's: the step taken takes the wire out of it)
    expect(wiresIn(flow, { sets: [], steps: [10, 11] })).toEqual([101]);
    expect(wiresIn(flow, { sets: [1, 2], steps: [10, 11] })).toEqual([100, 101]);
  });

  it("are none where only one end is taken", () => {
    expect(wiresIn(flow, { sets: [1], steps: [11] })).toEqual([]);
    expect(wiresIn(flow, { sets: [2], steps: [] })).toEqual([]);
    expect(wiresIn(flow, { sets: [], steps: [10] })).toEqual([]);
  });
});
