// A label set in two lines in the middle of a chain (lib/chem/layout2d), read back from the picture of the drawing: CHOH as CH with OH under it or
// over it. What the bonds meet is the C with its H, and the letters on the other line are read as they were when the H stood with them.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../chem/acs";
import { labelSetOf, layoutMolecule, placeLabel, type Atom, type LabelRows } from "../chem/layout2d";
import { layoutOptionsFor, STYLE_PRESETS } from "../chem/style";
import { readFigure } from "./read";
import type { FigureDrawn, FigureLetter, FigurePath } from "./drawn";

const o = layoutOptionsFor(STYLE_PRESETS.find((p) => p.id === "acs1996")!.style, L);
/** The picture of a zigzag of five atoms, the label `el` in its middle set as `rows` says, 14.4 points a bond, y down. */
function picture(el: string, peak: boolean, rows?: LabelRows): FigureDrawn {
  const k = 14.4 / L;
  const at = (x: number, y: number): [number, number] => [100 + x * k, 100 - y * k];
  const atoms: Atom[] = [0, 1, 2, 3, 4].map((i) => ({ id: i + 1, x: (i - 2) * L * Math.cos(Math.PI / 6), y: i % 2 ? (peak ? -L / 2 : L / 2) : 0, el: i === 2 ? el : "C", ...(i === 2 && rows ? { rows } : {}) }));
  const laid = layoutMolecule(atoms, [0, 1, 2, 3].map((i) => ({ a1: i, a2: i + 1, order: 1 })), o, 40);
  const paths: FigurePath[] = laid.lines.map((l) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", ...at(l.x1, l.y1)], ["L", ...at(l.x2, l.y2)]] }));
  const letters: FigureLetter[] = laid.texts.flatMap((t) =>
    placeLabel(t, o.fontPx, labelSetOf(o)).flatMap((r) => [...r.text].map((c, i) => {
      const [x, y] = at(r.x + i * 0.7 * r.size, r.y);
      const size = r.size * k;
      return { c, box: [x, y - 0.72 * size, x + 0.62 * size, y], at: [x, y], size };
    })));
  return { paths, letters, pictures: [] };
}
describe("a label in two lines, its H beside its atom, read back from the picture", () => {
  it.each([["CHOH", "OH"], ["CHPh", "Ph"], ["SiHMe", "Me"]])("%s: the same atoms and bonds as with the H on the other line, nothing guessed, and what stands on the other line left to be said", (el, rest) => {
    const letters = (l: string) => [...l].sort().join("");
    for (const peak of [false, true]) {
      const [now, before] = [readFigure(picture(el, peak))!, readFigure(picture(el, peak, peak ? "above" : "below"))!];
      expect(now.atoms, `${el} ${peak}`).toHaveLength(5);
      expect(now.bonds.map((b) => [b.a, b.b, b.order])).toEqual(before.bonds.map((b) => [b.a, b.b, b.order]));
      expect(letters(before.left.letters.map((l) => l.c).join(""))).toBe(letters(`H${rest}`));
      expect(letters(now.left.letters.map((l) => l.c).join("")).replace(letters(`H${rest}`), letters(rest))).toBe(letters(rest));
    }
  });
});
