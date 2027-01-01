// A bar - a line far thicker than the figure's bonds - that ends by a label with no bond left for it gives way to the label's bonds, however near
// its letter it ends: the molecule is read whole, and what is said of the label stays said. Drawn by hand.
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigureLetter, FigurePath } from "./drawn";
import { readFigure } from "./read";

const ink = "#000000ff";
const line = (width: number, x0: number, y0: number, x1: number, y1: number): FigurePath => ({ fill: null, stroke: ink, width, d: [["M", x0, y0], ["L", x1, y1]] });
const letter = (c: string, x: number, y: number, size = 10): FigureLetter => ({ c, box: [x - 0.34 * size, y - 0.36 * size, x + 0.34 * size, y + 0.36 * size], at: [x - 0.34 * size, y + 0.36 * size], size });
/** An ethylamine, its NH2 at 100, 100, its bond coming from the left and ending 5 points from the N; a wedge of a bond where `wedge`. */
const amine = (wedge: boolean, bar: FigurePath): FigureDrawn => ({
  paths: [
    line(0.6, 75.1, 100, 87.5, 107.2),
    line(0.6, 75.1, 100, 62.6, 107.2),
    wedge ? { fill: ink, stroke: null, width: 0, d: [["M", 87.5, 107.2], ["L", 94.6, 101.9], ["L", 95.9, 103.8], ["Z"]] } : line(0.6, 87.5, 107.2, 95.3, 102.7),
    bar,
  ],
  letters: [letter("N", 100, 100), letter("H", 107, 100), letter("2", 112, 102, 7)],
  pictures: [],
});

describe("a bar that ends by a label", () => {
  it("gives way to the label's own bond, a line or a wedge, though it ends nearer the letter", () => {
    for (const wedge of [false, true]) {
      const r = readFigure(amine(wedge, line(3, 100, 104.3, 100, 127)));
      const n = r.atoms.findIndex((a) => a.label?.startsWith("N"));
      const to = r.bonds.flatMap((b) => (b.a === n ? [b.b] : b.b === n ? [b.a] : [])).map((i) => r.atoms[i]);
      expect([wedge, to.map((a) => [Math.round(a.x), Math.round(a.y)])]).toEqual([wedge, [[88, 107]]]);
    }
  });

  it("is a bond like any other where it is as thin as they are: the nearest is kept", () => {
    const r = readFigure(amine(false, line(0.6, 100, 104.3, 100, 127)));
    const n = r.atoms.findIndex((a) => a.label?.startsWith("N"));
    expect(r.bonds.filter((b) => b.a === n || b.b === n).map((b) => Math.round(r.atoms[b.a === n ? b.b : b.a].y))).toEqual([127]);
  });
});
