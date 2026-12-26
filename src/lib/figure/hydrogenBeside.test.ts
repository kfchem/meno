import { describe, expect, it } from "vitest";
import type { FigureLetter, FigurePath } from "./drawn";
import { readFigure } from "./read";

// Two carbons over a row of letters set close, one bond down to its O or N, a hash to the H at its end: a label and an H beside it, each with a
// bond of its own, though the letters stand as one word.
const line = (...pts: [number, number][]): FigurePath => ({ d: pts.map(([x, y], i) => [i ? "L" : "M", x, y] as const), fill: null, stroke: "#000000", width: 1 }) as FigurePath;
const labels = (text: string, element: number, h: number | null, plain?: number) => {
  const letters = [...text].map((c, i) => ({ c, size: 12, box: [100 + 9 * i, 100, 108.6 + 9 * i, 108.6] })) as FigureLetter[];
  const middle = (i: number) => 104.3 + 9 * i;
  const side = h != null && h < element ? 1 : -1;
  const [p, q] = [middle(element) + 15 * side, middle(h ?? element) - 15 * side];
  /** The bond from a carbon over the row down to a letter, cut short of it. */
  const down = (x: number, i: number, far = 0.72) => line([x, 78], [x + far * (middle(i) - x), 78 + 26 * far]);
  /** A hash from there instead: a stereocentre's H. */
  const hash = (x: number, i: number) => {
    const [dx, dy] = [(middle(i) - x) / 30, 26 / 30];
    return [0.15, 0.27, 0.39, 0.51, 0.63].map((f, k) => {
      const [mx, my, w] = [x + (middle(i) - x) * f, 78 + 26 * f, 0.5 + 0.4 * k];
      return line([mx - dy * w, my + dx * w], [mx + dy * w, my - dx * w]);
    });
  };
  const read = readFigure({
    paths: [line([p + 26 * side, 93], [p, 78], [p, 48], [q, 48], [q, 78], [q - 26 * side, 93]), down(p, element), ...(h == null ? [] : plain ? [down(q, h, plain)] : hash(q, h))],
    letters,
    pictures: [],
  });
  return read.atoms.flatMap((a) => (a.label ? [a.label] : [])).sort();
};

describe("an H set close by a label in a figure", () => {
  it("is an H of its own where a hash comes to it and a bond to the label", () => {
    expect(labels("OHH", 0, 2)).toEqual(["H", "OH"]);
    expect(labels("HOH", 1, 2)).toEqual(["H", "HO"]);
    expect(labels("HOH", 1, 0)).toEqual(["H", "OH"]);
    expect(labels("NHH", 0, 2)).toEqual(["H", "NH"]);
  });

  it("is part of the label where a plain bond ends by it or on it, or none does", () => {
    expect(labels("OHH", 0, 2, 0.72)).toEqual(["OHH"]);
    expect(labels("OHH", 0, 2, 1)).toEqual(["OHH"]);
    expect(labels("OHH", 0, null)).toHaveLength(1);
    expect(labels("HOH", 1, null)).toHaveLength(1);
  });
});
