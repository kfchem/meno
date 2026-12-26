import { describe, expect, it } from "vitest";
import { COLORS, contrastOf } from "../../../theme/colors";
import type { Model } from "../store/types";
import { askedLit, READ_FROM } from "./askedLit";
import { SELECTION_SHADE } from "./selectionShade";

const drawn = (...colors: (string | undefined)[]): Model => ({ atoms: colors.map((color, i) => ({ id: i + 1, el: "O", x: 20 * i, y: 0, ...(color ? { color } : {}) })), bonds: [] }) as unknown as Model;

describe("what a question is about, lit in its card", () => {
  it("contrast is as WCAG 2 has it: black on white 21, the grey 767676 on white the first that is read", () => {
    expect(contrastOf("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastOf("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastOf("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    expect(contrastOf("#1e90ff", "#1e90ff")).toBe(1);
  });

  it("has the light of a selected atom, on which the drawing's letters are read, and no other atom has it", () => {
    const m = drawn(undefined, undefined);
    expect(askedLit(m, new Set([1])).atoms).toEqual([m.atoms[0], { ...m.atoms[1], highlight: SELECTION_SHADE }]);
    expect(contrastOf(COLORS.label, SELECTION_SHADE)).toBeGreaterThan(14);
    // (and the light is seen as one, on the page's white)
    expect(contrastOf(SELECTION_SHADE, COLORS.background)).toBeGreaterThan(1.25);
  });

  it("leaves letters their own colour where it is read on the light, else has them in ink: every one from 4.5 to 1", () => {
    const own = ["#d81b60", "#ffe08a", "#003366", "#ffffff"];
    const lit = askedLit(drawn(...own), new Set([0, 1, 2, 3])).atoms;
    expect(lit.map((a) => a.color)).toEqual([COLORS.label, COLORS.label, "#003366", COLORS.label]);
    expect(lit.every((a) => contrastOf(a.color!, a.highlight!) >= READ_FROM)).toBe(true);
    // (one not asked about keeps its own)
    expect(askedLit(drawn(...own), new Set()).atoms.map((a) => a.color)).toEqual(own);
  });
});
