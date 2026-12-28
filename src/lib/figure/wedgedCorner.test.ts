import { describe, expect, it } from "vitest";
import type { FigurePath, Point } from "./drawn";
import { readFigure } from "./read";
import { structureOf, WEDGE_OPEN } from "./structure";

// A stereocentre drawn by hand, 3-methylhexane's: its CH at (100, 100), bonds 30 long. Up to its left the methyl, to its right the ethyl, and
// below, on a wedge or a hash, the propyl.
const C: Point = { x: 100, y: 100 };
const off = (p: Point, deg: number, l = 30): Point => ({ x: p.x + l * Math.cos((deg * Math.PI) / 180), y: p.y - l * Math.sin((deg * Math.PI) / 180) });
const line = (...pts: Point[]): FigurePath => ({ d: pts.map((p, i) => [i ? "L" : "M", p.x, p.y] as const), fill: null, stroke: "#000000", width: 1 }) as FigurePath;
const BELOW = -83;
/** The lines across a hash from the corner, the first `from` away from it, each wider than the one before. */
const hash = (from: number, BELOW = -83) => Array.from({ length: 9 }, (_, i) => off(C, BELOW, from + ((30 - from) * i) / 8)).map((m, i) => line(off(m, BELOW + 90, 0.4 + 0.35 * i), off(m, BELOW - 90, 0.4 + 0.35 * i)));
const wedge = (): FigurePath => {
  const [m, a, b] = [off(C, BELOW), BELOW + 90, BELOW - 90];
  const [p, q] = [off(m, a, 2.7), off(m, b, 2.7)];
  return { d: [["M", C.x, C.y], ["L", p.x, p.y], ["L", q.x, q.y], ["Z"]], fill: "#000000", stroke: null, width: 0 } as FigurePath;
};
const figure = (methyl: number, ethyl: number, third: FigurePath[]) => {
  const [e, p] = [off(C, ethyl), off(C, BELOW)];
  return readFigure({ paths: [line(off(C, methyl), C, e, off(e, ethyl - 60)), line(p, off(p, -30), off(off(p, -30), -90)), ...third], letters: [], pictures: [] });
};
const centreOf = (read: ReturnType<typeof readFigure>) => read.bonds.find((b) => b.stereo)!.a;
const saidAt = (read: ReturnType<typeof readFigure>) => structureOf(read, () => null).atoms[centreOf(read)].unsure ?? [];

describe("a stereocentre with a wedge or a hash in a figure", () => {
  it("lies where its lines meet, not where the first line of its hash is drawn", () => {
    for (const from of [1, 2.5, 4]) {
      const read = figure(150, 30, hash(from));
      const b = read.bonds.find((x) => x.stereo)!;
      expect(b.stereo, `${from}`).toBe("down");
      expect(Math.hypot(read.atoms[b.a].x - C.x, read.atoms[b.a].y - C.y), `${from}`).toBeLessThan(0.05);
    }
  });

  it("lies at the tip of its wedge where it has a hash too", () => {
    const read = figure(150, 30, [wedge(), ...hash(4, -140)]);
    expect(read.bonds.map((b) => b.stereo).filter(Boolean).sort()).toEqual(["down", "up"]);
    expect(Math.hypot(read.atoms[centreOf(read)].x - C.x, read.atoms[centreOf(read)].y - C.y)).toBeLessThan(0.05);
  });

  it("has a hash that ends in the open too near said, a bond cut off in front of another, and none drawn whole", () => {
    // (the hash's last line 0.71 of a bond from the corner, or 0.95: 2-methylpentane's methyl on it)
    const methyl = (to: number) => {
      const lines = Array.from({ length: 8 }, (_, i) => off(C, BELOW, 3 + ((30 * to - 3) * i) / 7)).map((m, i) => line(off(m, BELOW + 90, 0.4 + 0.35 * i), off(m, BELOW - 90, 0.4 + 0.35 * i)));
      const e = off(C, 30);
      const read = readFigure({ paths: [line(off(C, 150), C, e, off(e, -30), off(off(e, -30), 30)), ...lines], letters: [], pictures: [] });
      return structureOf(read, () => null).atoms[read.bonds.find((b) => b.stereo)!.b].unsure ?? [];
    };
    expect(methyl(0.71)).toEqual([expect.stringMatching("^Its bond is drawn short")]);
    expect(methyl(0.95)).toEqual([]);
  });

  it("is read where its other bonds are 12 degrees off one line, and says so where they are 6 off", () => {
    expect(saidAt(figure(178, 10, [wedge()]))).toEqual([]);
    expect(saidAt(figure(178, 4, [wedge()]))).toEqual([WEDGE_OPEN]);
    expect(saidAt(figure(178, 4, hash(2)))).toEqual([WEDGE_OPEN]);
  });
});
