import { describe, expect, it } from "vitest";
import { markKey, markLines, marksIn, marksMoved, markOfKey, markSnapped, type MarkShown } from "./markPlaces";

// A charge, an R or S, an E or Z: selected by its key, taken by a box by its middle, moved with the selection, and snapped as it is
// dragged by itself (docs/EDITOR-2D.md, *Selecting*, *Charges, R and S put by hand*).

const shown = (of: MarkShown["of"], at: { x: number; y: number }, from: { x: number; y: number }, em = 0.5): MarkShown => ({ of, at, halfW: 0.1, halfH: 0.1, from, em, own: () => null });

describe("a mark's key", () => {
  it("says what the mark is of, and is read back to it", () => {
    expect(markKey({ atom: 3, kind: "charge" })).toBe("charge:3");
    expect(markKey({ atom: 3, kind: "stereo" })).toBe("stereo:3");
    expect(markKey({ bond: 7 })).toBe("bond:7");
    for (const of of [{ atom: 3, kind: "charge" as const }, { atom: 4, kind: "stereo" as const }, { bond: 7 }]) expect(markOfKey(markKey(of))).toEqual(of);
    expect(markOfKey("charge:x")).toBeNull();
    expect(markOfKey("ring:2")).toBeNull();
  });
});

describe("a box or a lasso", () => {
  it("takes a mark by its middle", () => {
    const marks = [shown({ atom: 1, kind: "charge" }, { x: 1, y: 1 }, { x: 0, y: 0 }), shown({ atom: 2, kind: "charge" }, { x: 3, y: 3 }, { x: 0, y: 0 })];
    expect(marksIn(marks, "box", [{ x: 0, y: 0 }, { x: 2, y: 2 }])).toEqual(["charge:1"]);
    expect(marksIn(marks, "lasso", [{ x: 2.5, y: 2.5 }, { x: 4, y: 2.5 }, { x: 4, y: 4 }, { x: 2.5, y: 4 }])).toEqual(["charge:2"]);
  });
});

describe("a mark moved with the selection", () => {
  const model = { atoms: [{ id: 1, chargeAt: { x: 1, y: 0 }, stereoAt: { x: -1, y: 0 } }, { id: 2 }], bonds: [{ id: 5, a: 1, b: 2 }] };
  const marks = new Map([
    ["charge:1", shown({ atom: 1, kind: "charge" }, { x: 2, y: 0 }, { x: 0, y: 0 })],
    ["bond:5", shown({ bond: 5 }, { x: 1, y: 1 }, { x: 0.75, y: 0 })],
  ]);
  const both = new Set(["charge:1", "bond:5"]);

  it("its atoms not moving: put where it was shown, moved by as much, in ems from what it is of - the atom's other mark kept", () => {
    const at = marksMoved(both, marks, new Set(), model)!(1, 0.5);
    expect(at.atoms).toEqual([{ id: 1, chargeAt: { x: 6, y: 1 }, stereoAt: { x: -1, y: 0 } }]);
    expect(at.bonds).toEqual([{ id: 5, stereoAt: { x: 2.5, y: 3 } }]);
  });

  it("one of a bond's atoms moving: the bond's middle moves by half as much, and the E or Z keeps the rest", () => {
    const at = marksMoved(both, marks, new Set([1]), model)!(1, 0.5);
    // (the charge's atom moves: the charge with it, as it is)
    expect(at.atoms).toEqual([]);
    expect(at.bonds).toEqual([{ id: 5, stereoAt: { x: 1.5, y: 2.5 } }]);
  });

  it("all its atoms moving, or not shown: nothing of its own", () => {
    expect(marksMoved(both, marks, new Set([1, 2]), model)).toBeNull();
    expect(marksMoved(new Set(["charge:9"]), marks, new Set(), model)).toBeNull();
  });
});

describe("a mark dragged by itself", () => {
  const snaps = { own: { x: 1, y: 1 }, lines: [{ x: 0, y: 0 }, { x: 3, y: 2 }] };

  it("snaps back onto the drawing's own place for it, with no guide", () => {
    expect(markSnapped({ x: 1.05, y: 1.02 }, snaps, 0.1)).toEqual({ at: { x: 1, y: 1 }, own: true, guides: [], x: false, y: false });
  });

  it("goes plumb or level with its atom or a neighbour's mark, the guide drawn from it", () => {
    expect(markSnapped({ x: 0.05, y: 5 }, snaps, 0.1)).toEqual({ at: { x: 0, y: 5 }, own: false, guides: [{ x1: 0, y1: 0, x2: 0, y2: 5 }], x: true, y: false });
    expect(markSnapped({ x: 2, y: 1.95 }, snaps, 0.1)).toEqual({ at: { x: 2, y: 2 }, own: false, guides: [{ x1: 3, y1: 2, x2: 2, y2: 2 }], x: false, y: true });
    // (both ways at once: the corner where the two lines cross)
    expect(markSnapped({ x: 0.04, y: 2.03 }, snaps, 0.1).at).toEqual({ x: 0, y: 2 });
  });

  it("beyond the reach, stays where the pointer takes it - held on a way, to the longer reach", () => {
    expect(markSnapped({ x: 0.15, y: 5 }, snaps, 0.1)).toEqual({ at: { x: 0.15, y: 5 }, own: false, guides: [], x: false, y: false });
    expect(markSnapped({ x: 0.15, y: 5 }, snaps, 0.1, 0.2, { x: true }).at).toEqual({ x: 0, y: 5 });
    expect(markSnapped({ x: 1.15, y: 1.08 }, snaps, 0.1).own).toBe(false);
  });

  it("lines up with its atom and the marks of its atom and its neighbours, not those farther", () => {
    const bonds = [{ id: 5, a: 1, b: 2 }, { id: 6, a: 3, b: 4 }];
    const others = [
      shown({ atom: 1, kind: "charge" }, { x: 9, y: 9 }, { x: 0, y: 0 }),
      shown({ atom: 1, kind: "stereo" }, { x: 0, y: 1 }, { x: 0, y: 0 }),
      shown({ atom: 2, kind: "charge" }, { x: 5, y: 5 }, { x: 1, y: 0 }),
      shown({ atom: 3, kind: "charge" }, { x: 7, y: 7 }, { x: 2, y: 0 }),
    ];
    expect(markLines({ atom: 1, kind: "charge" }, { x: 0, y: 0 }, others, bonds)).toEqual([{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 5, y: 5 }]);
  });
});
