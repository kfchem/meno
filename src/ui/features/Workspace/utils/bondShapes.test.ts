import { describe, expect, it } from "vitest";
import type { Vec2 } from "../../../../lib/chem/layout2d";
import { cellsOf, lineOf, pieceOf, shapeWay, sideBySide, strandsOf, type Figure, type Piece } from "./bondShapes";

const H = 0.05;
const area = (points: readonly Vec2[]) => Math.abs(points.reduce((n, p, i) => n + p.x * points[(i + 1) % points.length].y - points[(i + 1) % points.length].x * p.y, 0)) / 2;
const areaOf = (p: Piece) => area([...p.near, ...p.far]);
const figure = (...pieces: Piece[]): Figure => ({ strands: strandsOf(pieces, H), heads: [] });
const line = lineOf({ x: 0, y: 0 }, { x: 2, y: 0 }, H, [false, false]);

describe("a piece of ink cut into cells", () => {
  it("is the whole of it, the cells together: a wedge whose broad end is cut askew past the last cuts too", () => {
    // (a corner of its broad end at 1.5, between the cuts at 1.4 and 1.7)
    const wedge = pieceOf([{ x: 0, y: -H }, { x: 0, y: H }, { x: 1.5, y: 0.2 }, { x: 2, y: -0.2 }]);
    for (const at of [[1], [0.4, 0.8, 1.2], [1.4, 1.7], [1.6], [1.4, 1.5, 1.6]]) {
      const cells = cellsOf(wedge, at);
      expect(cells).toHaveLength(at.length + 1);
      expect(cells.reduce((n, c) => n + areaOf(c), 0), at.join()).toBeCloseTo(areaOf(wedge), 9);
      cells.forEach((c, k) => {
        const xs = [...c.near, ...c.far].map((q) => q.x);
        expect(Math.min(...xs)).toBeCloseTo(k ? at[k - 1] : 0, 9);
        expect(Math.max(...xs)).toBeCloseTo(at[k] ?? 2, 9);
      });
    }
  });
});

describe("the way of a bond from one shape to another", () => {
  it("opens each gap from its middle, to either side alike", () => {
    const strokes = [0.3, 0.9, 1.9].map((x) => lineOf({ x, y: -0.2 }, { x, y: 0.2 }, H, [false, false]));
    const way = shapeWay(figure(line), figure(...strokes), [0, 2], H);
    expect(way.map((m) => m.kind)).toEqual(["polys", "polys", "polys"]);
    const ends = way.map((m) => [Math.min(...m.from.map((q) => q.x)), Math.max(...m.from.map((q) => q.x))]);
    [[0, 0.6], [0.6, 1.4], [1.4, 2]].forEach(([a, b], i) => {
      expect(ends[i][0]).toBeCloseTo(a, 9);
      expect(ends[i][1]).toBeCloseTo(b, 9);
    });
  });

  it("raises a wave straight off the line, each point of it where it is along the bond", () => {
    const wave = Array.from({ length: 41 }, (_, i) => ({ x: i / 20, y: 0.2 * Math.sin((i * Math.PI) / 5) ** 3 }));
    for (const [a, b] of [[figure(line), { strands: [{ wave }], heads: [] }], [{ strands: [{ wave }], heads: [] }, figure(line)]] as [Figure, Figure][]) {
      const way = shapeWay(a, b, [0, 2], H);
      expect(new Set(way.map((m) => m.kind))).toEqual(new Set(["lines", "fills"]));
      for (const m of way) m.from.forEach((p, i) => expect(p.x).toBeCloseTo(m.to[i].x, 9));
    }
  });

  it("is there at every moment where it goes by the line: the one half of it ends as the other begins", () => {
    const wedge = pieceOf([{ x: 0, y: -H }, { x: 0, y: H }, { x: 2, y: 0.2 }, { x: 2, y: -0.2 }]);
    const back = pieceOf([{ x: 0, y: -0.2 }, { x: 0, y: 0.2 }, { x: 2, y: H }, { x: 2, y: -H }]);
    const [first, then] = shapeWay(figure(wedge), figure(back), [0, 2], H);
    expect([first.when, then.when]).toEqual([[0, 0.5], [0.5, 1]]);
    expect(area(first.to)).toBeCloseTo(4 * H, 9);
    expect(area(then.from)).toBeCloseTo(4 * H, 9);
    expect(shapeWay(figure(wedge), figure(line), [0, 2], H).map((m) => m.when)).toEqual([[0, 1]]);
  });
});

describe("lines beside one another", () => {
  it("as many as there were go in their order; one more comes from the nearest, one less closes onto it", () => {
    expect(sideBySide([0, 0.3], [-0.3, 0])).toEqual([[0, 0], [1, 1]]);
    expect(sideBySide([0.3, 0], [0, -0.3])).toEqual([[1, 1], [0, 0]]);
    expect(sideBySide([0], [0, 0.3])).toEqual([[0, 0], [0, 1]]);
    expect(sideBySide([-0.3, 0, 0.3], [0, 0.3])).toEqual([[1, 0], [2, 1], [0, 0]]);
  });
});
