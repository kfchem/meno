/**
 * A dot or a small circle drawn on a ring fusion, an old way to show its H toward the viewer or away (IUPAC 2006 recommendations for
 * stereochemical configuration, ST-1.11, which advise against it). Meno does not read what it states: it must not take it for an atom, a
 * letter or another configuration, and must say of the fusion's carbons that no configuration was read.
 */
import { describe, expect, it } from "vitest";
import type { FigurePath, PathStep } from "./drawn";
import { readFigure } from "./read";
import { NOT_DRAWN, readDrawnLabel, structureOf, type LabelReader } from "./structure";

// (a figure as a drawing program draws one, in points from the page's top left, y down: bonds 14.4 long, lines 0.6 thick)
const L = 14.4;
type P = [number, number];
const line = (...pts: P[]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]) });
/** A round mark of radius `r`, its outline four curves: filled, a dot; or stroked, a circle. */
const round = ([x, y]: P, r: number, filled: boolean): FigurePath => {
  const k = 0.5523 * r;
  return {
    ...(filled ? { fill: "#000000ff", stroke: null, width: 0 } : { fill: null, stroke: "#000000ff", width: 0.4 }),
    d: [
      ["M", x + r, y],
      ["C", x + r, y + k], ["C", x + k, y + r], ["C", x, y + r],
      ["C", x - k, y + r], ["C", x - r, y + k], ["C", x - r, y],
      ["C", x - r, y - k], ["C", x - k, y - r], ["C", x, y - r],
      ["C", x + k, y - r], ["C", x + r, y - k], ["C", x + r, y],
      ["Z"],
    ],
  };
};
const reads: LabelReader = (label) => (["H", "N", "O", "OH", "C"].includes(label) ? { el: label.replace(/^OH$/, "O"), charge: 0 } : null);
// (decalin, its two rings side by side: the fusion's carbons at `up` and `low`)
const w = L * Math.sin(Math.PI / 3);
const [up, low]: P[] = [[100, 100 - L / 2], [100, 100 + L / 2]];
const half = (s: 1 | -1) => line(up, [100 + s * w, 100 - L], [100 + 2 * s * w, 100 - L / 2], [100 + 2 * s * w, 100 + L / 2], [100 + s * w, 100 + L], low);
const read = (...marks: FigurePath[]) => {
  const raw = readFigure({ paths: [line(up, low), half(1), half(-1), ...marks], letters: [], pictures: [] }, (l) => readDrawnLabel(l, reads).read);
  return structureOf(raw, reads);
};

describe("a dot on a ring fusion", () => {
  // (dots 0.8 to 5 points across, on bonds of 14.4)
  it.each([0.4, 0.8, 1.2, 1.8, 2.5])("of radius %s is no atom, no letter and no wedge, and both carbons say that no configuration was read", (r) => {
    for (const marks of [[round(up, r, true)], [round(up, r, true), round(low, r, true)], [round(up, r, true), round(low, r, false)], [round(low, r, false)]]) {
      const s = read(...marks);
      expect(s.atoms.map((a) => a.el)).toEqual(Array.from({ length: 10 }, () => "C"));
      expect(s.bonds).toHaveLength(11);
      expect(s.bonds.filter((b) => b.stereo)).toEqual([]);
      const said = s.atoms.filter((a) => a.unsure?.includes(NOT_DRAWN));
      expect(said).toHaveLength(2);
    }
  });
});
