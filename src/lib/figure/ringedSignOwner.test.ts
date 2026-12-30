/** A charge drawn in a ring between two labels: not the one's that writes its own charge, though it stands a little nearer. */
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "./drawn";
import { readFigure } from "./read";

type P = [number, number];
const INK = "#000000ff";
const line = (a: P, b: P): FigurePath => ({ fill: null, stroke: INK, width: 0.6, d: [["M", ...a], ["L", ...b]] as PathStep[] });
const word = (text: string, x: number, base: number): FigureLetter[] => [...text].map((c, i) => ({ c, box: [x + 7 * i, base - 7.2, x + 7 * i + 6.4, base], at: [x + 7 * i, base], size: 10 }));
/** A minus in a ring of radius 2.6 about a point. */
const minus = (x: number, y: number): FigurePath[] => {
  const around = Array.from({ length: 24 }, (_, i): PathStep => [i ? "L" : "M", x + 2.6 * Math.cos((Math.PI / 12) * i), y + 2.6 * Math.sin((Math.PI / 12) * i)]);
  return [{ fill: null, stroke: INK, width: 0.4, d: [...around, ["Z"]] }, line([x - 1.5, y], [x + 1.5, y])];
};
/** Diethylamide, its N at 60, 60, and a word over it whose foot stands at `foot`. */
const amide = (over: string, foot: number): FigureDrawn => ({
  paths: [line([64.5, 62.7], [72.5, 67.2]), line([72.5, 67.2], [85, 60]), line([55.5, 62.7], [47.5, 67.2]), line([47.5, 67.2], [35, 60]), ...minus(62, 51)],
  letters: [...word("N", 56.8, 63.6), ...word(over, 56, foot)],
  pictures: [],
});
const charged = (f: FigureDrawn) => readFigure(f).atoms.flatMap((a) => (a.marked ? [`${a.label ?? "C"} ${a.marked}`] : []));

describe("a charge in a ring between two labels", () => {
  it("is the N's under a metal that writes its own 2+, the metal a little nearer", () => {
    expect(charged(amide("Zn2+", 46.8))).toEqual(["N -1"]);
  });
  it("is the nearer label's where neither writes a charge", () => {
    expect(charged(amide("Zn", 46.8))).toEqual(["Zn -1"]);
  });
  it("is the nearer's still where the other stands well off the ring", () => {
    const f = amide("Zn2+", 46.8);
    f.letters[0] = word("N", 56.8, 68)[0];
    expect(charged(f)).toEqual(["Zn2+ -1"]);
  });
});
