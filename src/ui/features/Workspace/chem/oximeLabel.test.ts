import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { drawnWritten } from "./drawnSmiles";

const H = 1.5588342947317302;
/** Acetaldehyde O-methyl oxime with its N-O under one label, as the page keeps it: `up`, the O's carbon above the C=N's line (E) or below it (Z); `cis`, the kept side of the two carbons across the label. */
const oxime = (up: boolean, cis: boolean): Model => {
  const s = up ? 1 : -1;
  return {
    atoms: [
      { id: 1, x: -2 * H, y: 0.45, r: 0.9, el: "C" },
      { id: 2, x: -H, y: -0.45, r: 0.9, el: "C" },
      { id: 3, x: H, y: -0.45, r: 0.9, el: "NO", abbrev: { atoms: [{ el: "N", x: -H, y: 0.9 }, { el: "O", x: 0, y: 0 }], bonds: [{ a1: 0, a2: 1, order: 1, stereo: "none" }], attach: [0, 1], toward: { x: -2 * H, y: 0 } } },
      { id: 4, x: 2 * H, y: s * 0.45 - (up ? 0 : 0.9), r: 0.9, el: "C" },
    ],
    bonds: [
      { id: 5, a: 1, b: 2, order: 1, stereo: "none" },
      { id: 6, a: 2, b: 3, order: 2, stereo: "none", config: { set: { refs: [1, 4], cis } } },
      { id: 7, a: 3, b: 4, order: 1, stereo: "none" },
    ],
  } as Model;
};

describe("a double bond told by an atom beyond a label", () => {
  it("is written as it is drawn: E, nothing left out", () => {
    const w = drawnWritten(oxime(true, true));
    expect(w.smiles).toBe("C/C=N/OC");
    expect(w.left).toBe(false);
  });
  it("kept the other way than its places show, it is written as it is kept: Z", () => {
    expect(drawnWritten(oxime(true, false)).smiles).toBe("C/C=N\\OC");
  });
  it("written from its other end too", () => {
    const m = oxime(true, true);
    const turned = { ...m, bonds: m.bonds.map((b) => (b.id === 6 ? { ...b, a: 3, b: 2, config: { set: { refs: [4, 1] as [number, number], cis: true } } } : b)) } as Model;
    expect(drawnWritten(turned).smiles).toBe("C/C=N/OC");
  });
});
