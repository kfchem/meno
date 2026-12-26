import { describe, expect, it } from "vitest";
import type { FigureLetter, FigurePath, Point } from "./drawn";
import { painted } from "../../testing/paintedFigure";
import { readFigure } from "./read";
import { readTracedPicture } from "./tracedRead";

// Bonds a cage's drawing cuts, or leads close by another atom's label, each drawn by hand with bonds 30 long.
const at = (x: number, y: number): Point => ({ x, y });
const off = (p: Point, deg: number, l = 30): Point => ({ x: p.x + l * Math.cos((deg * Math.PI) / 180), y: p.y - l * Math.sin((deg * Math.PI) / 180) });
const line = (...pts: Point[]): FigurePath => ({ d: pts.map((p, i) => [i ? "L" : "M", p.x, p.y] as const), fill: null, stroke: "#000000", width: 1 }) as FigurePath;
const filled = (...pts: Point[]): FigurePath => ({ d: [...pts.map((p, i) => [i ? "L" : "M", p.x, p.y] as const), ["Z"]], fill: "#000000", stroke: null, width: 0 }) as unknown as FigurePath;
const word = (text: string, middle: Point): FigureLetter[] =>
  [...text].map((c, i) => ({ c, size: 12, box: [middle.x - 4.5 + 9.2 * i, middle.y - 4.5, middle.x + 4.5 + 9.2 * i, middle.y + 4.5] })) as FigureLetter[];
const bondsOf = (read: ReturnType<typeof readFigure>) => read.bonds.map((b) => [b.a, b.b].map((i) => read.atoms[i].label ?? "C").sort().join("-") + (b.stereo ? ` ${b.stereo}` : "")).sort();
const said = (read: ReturnType<typeof readFigure>) => [...read.atoms, ...read.bonds].flatMap((a) => a.unsure ?? []);

describe("a hash drawn behind another bond", () => {
  // butan-2-ol, its OH on a hash straight down, another molecule's bond level in front of it
  const C = at(100, 100);
  const chain = line(off(C, 150), C, off(C, 30), off(off(C, 30), -30));
  const bars = (kept: (i: number) => boolean, wide = (i: number) => 0.4 + 0.35 * i) =>
    Array.from({ length: 11 }, (_, i) => i).filter(kept).map((i) => line(at(100 - wide(i), 102 + 2.3 * i), at(100 + wide(i), 102 + 2.3 * i)));
  const front = line(off(at(85, 113), -120), at(85, 113), at(115, 113), off(at(115, 113), -60));
  const drawn = (paths: FigurePath[]) => readFigure({ paths: [chain, ...paths], letters: word("OH", at(100, 131)), pictures: [] });

  it("is one hash, its lines on both sides of the bond", () => {
    for (const gap of [[4, 5], [3, 4, 5, 6, 7], [2, 3, 4, 5, 6]]) {
      const read = drawn([front, ...bars((i) => !gap.includes(i))]);
      expect(bondsOf(read), `${gap}`).toEqual(["C-C", "C-C", "C-C", "C-C", "C-C", "C-C", "C-OH down"]);
      expect(read.atoms, `${gap}`).toHaveLength(9);
      expect(said(read).join("; "), `${gap}`).toBe("");
    }
  });

  it("ends at the gap where no bond passes there, and where the lines past the gap grow narrower again", () => {
    /** How long the hash at the carbon is read. */
    const long = (paths: FigurePath[]) => {
      const read = readFigure({ paths: [chain, ...paths], letters: [], pictures: [] });
      return read.bonds.filter((b) => b.stereo).map((b) => read.atoms[b.b].y - C.y).find((y) => y > 0)!;
    };
    const kept = (i: number) => i < 3 || i > 7;
    expect(long([front, ...bars(kept)])).toBeGreaterThan(24);
    expect(long(bars(kept))).toBeLessThan(12);
    expect(long([front, ...bars(kept, (i) => (i < 3 ? 1 + 0.8 * i : 2.6 - 0.8 * (i - 8)))])).toBeLessThan(12);
  });
});

describe("a bond's short piece by a corner", () => {
  it("is no hash with the pieces that round the corner off", () => {
    // (a ring's bond cut short where another passes in front of it, close to its atom, by the corner of that other)
    const [P, Q, O] = [at(100, 100), at(78, 120), at(110, 112)];
    const R = at(88.6, 107);
    const sliver = (x: number, y: number) => filled(at(x, y), at(x + 0.5, y), at(x + 0.5, y + 0.4), at(x, y + 0.4));
    const read = readFigure({
      paths: [line(off(P, 30), P, Q, off(Q, 210)), line(R, off(R, 150)), line(R, off(R, 90)), line(at(105, 110.8), at(93.4, 108.2)), sliver(99.8, 100.3), sliver(100.1, 99.8)],
      letters: word("O", O),
      pictures: [],
    });
    expect(read.bonds.some((b) => b.stereo)).toBe(false);
  });
});

describe("a bond led through one label's corner to the next label", () => {
  it("goes to the label it points at, where the first has a bond of its own", () => {
    // (the O of an ether below an OH, the ether's bond passing the corner of the OH's letters)
    const [A, B, Z] = [at(100, 100), at(82, 96), at(60, 128)];
    const OH = at(86.5, 121.5);
    const O = at(79, 132);
    const read = readFigure({
      paths: [line(off(A, 30), A, at(83.4, 124.8)), line(off(B, 150), B, at(85.2, 113.5)), line(off(Z, 210), Z, at(73, 130.6))],
      letters: [...word("OH", OH), ...word("O", O)],
      pictures: [],
    });
    expect(bondsOf(read)).toEqual(["C-C", "C-C", "C-C", "C-O", "C-O", "C-OH"]);
    expect(read.atoms).toHaveLength(8);
  });
});

describe("a hash to an H that ends where another bond ends", () => {
  it("goes to the H, the other bond to the label it points at", () => {
    // (a ring's bond to its O passes in front of the hash's last lines: the two end side by side, the O to the right, the H below)
    const P = at(100, 100);
    const bars = [5, 9, 13].map((d, i) => line(off(off(P, -60, d), 30, 0.8 + 0.6 * i), off(off(P, -60, d), 210, 0.8 + 0.6 * i)));
    const read = readFigure({
      paths: [line(off(P, 150), P, off(P, 30)), line(off(at(80, 111.4), 150), at(80, 111.4), at(108.6, 111.4)), ...bars],
      letters: [...word("O", at(116.5, 111.4)), ...word("H", at(111.5, 121))],
      pictures: [],
    });
    expect(bondsOf(read)).toEqual(["C-C", "C-C", "C-C", "C-H down", "C-O"]);
  });
});

describe("a corner whose bonds are cut round bonds in front of them", () => {
  it("is a corner in a picture too, not a letter", () => {
    // (three bonds from one atom, two of them cut by a bond in front some way out: what is left at the atom is as small as a letter)
    const P = at(100, 100);
    const cut = (deg: number) => [line(P, off(P, deg, 10)), line(off(P, deg, 18), off(P, deg), off(off(P, deg), deg + 60), off(off(off(P, deg), deg + 60), deg)), line(off(off(P, deg, 14), deg + 90, 15), off(off(P, deg, 14), deg - 90, 15))];
    const { pixels, at: placed } = painted({ paths: [...cut(90), ...cut(210), line(P, off(P, -30, 20))], letters: [], pictures: [] });
    const read = readTracedPicture(pixels, placed, [], () => true, word("O", off(P, -30, 27)));
    if ("none" in read) throw new Error(read.none);
    const corner = read.atoms.findIndex((a) => !a.label && Math.hypot(a.x - P.x, a.y - P.y) < 1);
    expect(corner).toBeGreaterThanOrEqual(0);
    expect(read.bonds.filter((b) => b.a === corner || b.b === corner)).toHaveLength(3);
  });
});
