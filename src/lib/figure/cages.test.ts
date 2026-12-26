import { describe, expect, it } from "vitest";
import { drawnBehind } from "./cages";
import { readFigure, type ReadAtom, type ReadBond } from "./read";
import type { FigurePath, Point } from "./drawn";

// Which of two bonds that cross in a figure passes behind the other, by the gap it is drawn with: worked by hand on two lines, 30 long, that
// cross at (15, 0), a bond 30 long.
describe("a bond drawn broken where another passes in front of it", () => {
  const atoms: ReadAtom[] = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 15, y: -15 }, { x: 15, y: 15 }, { x: 45, y: 0 }];
  const read = (gaps: Point[], more: ReadBond[] = []) => ({ atoms, bond: 30, bonds: [{ a: 0, b: 1, order: 1, gaps }, { a: 2, b: 3, order: 1 }, ...more] as ReadBond[] });

  it("is behind the one that crosses it at the gap, and only there: within a quarter of a bond", () => {
    expect([...drawnBehind(read([{ x: 15, y: 0 }]))]).toEqual([[0, [1]]]);
    expect([...drawnBehind(read([{ x: 22, y: 0 }]))]).toEqual([[0, [1]]]);
    expect([...drawnBehind(read([{ x: 24, y: 0 }]))]).toEqual([]);
    expect([...drawnBehind(read([]))]).toEqual([]);
  });

  it("is never behind a bond of its own atoms", () => {
    expect([...drawnBehind(read([{ x: 29, y: 0 }], [{ a: 1, b: 4, order: 1 }]))]).toEqual([]);
    // (places where the rounding of the numbers has the two cross just before the atom they share)
    const shared = [{ x: 0, y: 0.1 }, { x: 30.1, y: 0.7 }, { x: 42, y: 1.4000000000000001 }];
    const bonds: ReadBond[] = [{ a: 0, b: 1, order: 1, gaps: [{ x: 29, y: 0.7 }] }, { a: 2, b: 1, order: 1 }];
    expect([...drawnBehind({ atoms: shared, bond: 30, bonds })]).toEqual([]);
  });

  /** The two lines drawn, the level one with a gap of `gap` round the upright one, or the upright one round the level one; two bonds more, so that a bond's length is told. */
  const figure = (levelBroken: boolean) => {
    const line = (a: Point, b: Point) => ({ d: [["M", a.x, a.y], ["L", b.x, b.y]], fill: null, stroke: "#000000", width: 1 }) as FigurePath;
    const p = (x: number, y: number) => ({ x, y });
    const level = levelBroken ? [line(p(0, 0), p(12, 0)), line(p(18, 0), p(30, 0))] : [line(p(0, 0), p(30, 0))];
    const upright = levelBroken ? [line(p(15, -15), p(15, 15))] : [line(p(15, -15), p(15, -3)), line(p(15, 3), p(15, 15))];
    return [...level, ...upright, line(p(30, 0), p(56, 15)), line(p(15, 15), p(-11, 30))];
  };
  it("keeps the middle of the gap when its pieces are read as one line", () => {
    for (const levelBroken of [true, false]) {
      const got = readFigure({ paths: figure(levelBroken), letters: [], pictures: [] });
      expect(got.bonds.length).toBe(4);
      const broken = got.bonds.filter((b) => b.gaps);
      expect(broken.map((b) => b.gaps)).toEqual([[{ x: 15, y: 0 }]]);
      const level = Math.abs(got.atoms[broken[0].a].y - got.atoms[broken[0].b].y) < 1e-6;
      expect(level).toBe(levelBroken);
    }
  });
});
