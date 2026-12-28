import { describe, expect, it } from "vitest";
import type { FigureLetter, FigurePath } from "./drawn";
import { readScheme } from "./scheme";

// Alanine, its lines 0.6 wide and its bonds 14.4 long, and a zigzag of lines 3 wide that ends at its N: the point of the corner its N-C and C-C
// bonds make lies by the zigzag's end as a head's does.
const line = (width: number, ...pts: [number, number][]): FigurePath => ({ d: pts.map(([x, y], i) => [i ? "L" : "M", x, y] as const), fill: null, stroke: "#000000", width }) as FigurePath;
const letter = (c: string, x: number, y: number, wide: number, size = 10) => ({ c, box: [x, y - 0.72 * size, x + wide, y], at: [x, y], size, dir: 0 }) as unknown as FigureLetter;
const wedge = { d: [["M", 116.1, 127.8], ["L", 104.9, 119], ["L", 102.9, 122.4], ["Z"]], fill: "#000000", stroke: null, width: 0 } as unknown as FigurePath;
const ALANINE = [line(0.6, [116.1, 137.5], [116.1, 127.8], [128.6, 120.6], [137, 125.4]), line(0.6, [127.3, 121.3], [127.3, 111.8]), line(0.6, [129.9, 121.3], [129.9, 111.8]), wedge];
const LABELS = [letter("N", 113, 146, 6), letter("H", 120, 146, 6), letter("2", 127, 148, 3, 7), letter("O", 126, 110, 6), letter("O", 138, 132, 7), letter("H", 145, 132, 6)];
const read = (...more: FigurePath[]) => readScheme({ paths: [...ALANINE, ...more], letters: LABELS, pictures: [] }, () => true, []);

describe("a thick line that ends by an atom of a structure", () => {
  it("takes none of the atom's bonds for the strokes of its head", () => {
    const { arrows, figure } = read(line(3, [116.1, 142.2], [112.1, 119.5], [90.5, 111.6], [86.5, 88.9], [64.8, 81]));
    expect(arrows).toEqual([]);
    expect(figure.atoms.map((a) => a.label).filter(Boolean).sort()).toEqual(["NH2", "O", "OH"]);
  });

  it("is an arrow where the head's strokes are its own: as thick, or under three times thinner", () => {
    for (const [shaft, head] of [[0.6, 0.6], [1.8, 1], [1.5, 0.6]]) {
      const { arrows, figure } = read(line(shaft, [170, 128], [230, 128]), line(head, [225, 125], [230, 128], [225, 131]));
      expect(arrows.length, `${shaft} ${head}`).toBe(1);
      expect(figure.atoms.length, `${shaft} ${head}`).toBe(6);
    }
  });
});
