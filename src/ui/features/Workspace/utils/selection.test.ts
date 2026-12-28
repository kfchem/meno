import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { cyclesIn, inBox, inLasso, insidePolygon, middleOf, pathBetween, slidesIn, turned, turnedArrows, turnedOver, turnedOverArrows, turnSnapped, wordsIn } from "./selection";

const atom = (id: number, x: number, y: number) => ({ id, x, y, r: 0.9, el: "C" });

// a chain 1-2-3-4 along x, a wedge on 2-3, and apart from it an ethane 5-6
const model: Model = {
  atoms: [atom(1, 0, 0), atom(2, 1, 0), atom(3, 2, 0), atom(4, 3, 0), atom(5, 10, 0), atom(6, 11, 0)],
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 2, b: 3, order: 1, stereo: "up" },
    { id: 13, a: 3, b: 4, order: 1 },
    { id: 14, a: 5, b: 6, order: 1 },
  ],
};

describe("inBox and inLasso", () => {
  it("take the atoms inside, and only the bonds between two of them", () => {
    const box = inBox(model, { x: 0.5, y: -1 }, { x: 2.5, y: 1 });
    expect([...box.atoms]).toEqual([2, 3]);
    expect([...box.bonds]).toEqual([12]);
    // drawn from either corner
    expect([...inBox(model, { x: 2.5, y: 1 }, { x: 0.5, y: -1 }).atoms]).toEqual([2, 3]);
  });

  it("take what a lasso encloses, whatever its shape", () => {
    // a triangle round atoms 1 and 2, not 3
    const lasso = inLasso(model, [
      { x: -1, y: -1 },
      { x: 1.6, y: -1 },
      { x: -1, y: 2 },
    ]);
    expect([...lasso.atoms].sort()).toEqual([1]);
    const wide = inLasso(model, [
      { x: -1, y: -1 },
      { x: 2.5, y: -1 },
      { x: 2.5, y: 1 },
      { x: -1, y: 1 },
    ]);
    expect([...wide.atoms].sort()).toEqual([1, 2, 3]);
    expect([...wide.bonds].sort()).toEqual([11, 12]);
    expect(insidePolygon({ x: 0, y: 0 }, [{ x: 1, y: 1 }])).toBe(false);
  });
});

describe("wordsIn", () => {
  it("takes the words on the page a box or a lasso holds, those over an arrow too", () => {
    const words = [
      { id: 1, x: 1, y: 1 },
      { id: 2, x: 9, y: 9 },
      { id: 3, x: 2, y: 2, arrow: 7 },
    ];
    expect(wordsIn(words, "box", [{ x: 0, y: 0 }, { x: 5, y: 5 }])).toEqual([1, 3]);
    expect(wordsIn(words, "lasso", [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }])).toEqual([1, 2, 3]);
    expect(wordsIn(words, "box", [{ x: 20, y: 20 }, { x: 30, y: 30 }])).toEqual([]);
  });
});

describe("slidesIn", () => {
  // (a print frame 20 by 30 about the origin, and a slide 16 by 9 fifty to its right)
  const slides = [
    { id: 1, x: 0, y: 0, w: 20, h: 30, paper: { size: "a4" } },
    { id: 2, x: 50, y: 0, w: 16, h: 9 },
  ];
  const round = (x: number, w: number, h: number) => [{ x: x - w / 2, y: -h / 2 }, { x: x + w / 2, y: h / 2 }];
  const ring = (w: number, h: number) => [{ x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }];

  it("takes a print frame that lies whole in a box or a lasso, and none round its middle, or short of one edge", () => {
    expect(slidesIn(slides, "box", round(0, 22, 32))).toEqual([1]);
    expect(slidesIn(slides, "box", round(0, 4, 4))).toEqual([]);
    expect(slidesIn(slides, "box", round(0, 22, 28))).toEqual([]);
    expect(slidesIn(slides, "box", round(0, 18, 32))).toEqual([]);
    expect(slidesIn(slides, "lasso", ring(22, 32))).toEqual([1]);
    expect(slidesIn(slides, "lasso", ring(4, 4))).toEqual([]);
  });

  it("takes a slide by its middle", () => {
    expect(slidesIn(slides, "box", round(50, 2, 2))).toEqual([2]);
    expect(slidesIn(slides, "box", [{ x: 51, y: -9 }, { x: 60, y: 9 }])).toEqual([]);
  });
});

describe("cyclesIn", () => {
  // (a cycle of radius 4 about the origin, and one of radius 2 twenty to its right)
  const cycles = [
    { id: 1, x: 0, y: 0, r: 4 },
    { id: 2, x: 20, y: 0, r: 2 },
  ];

  it("takes a cycle whose whole circle a box holds, its edge touching the box's too - and none the box cuts, nor one round its middle alone", () => {
    expect(cyclesIn(cycles, "box", [{ x: -4, y: -4 }, { x: 4, y: 4 }])).toEqual([1]);
    // (drawn from either corner)
    expect(cyclesIn(cycles, "box", [{ x: 4, y: 4 }, { x: -4, y: -4 }])).toEqual([1]);
    expect(cyclesIn(cycles, "box", [{ x: -5, y: -5 }, { x: 25, y: 5 }])).toEqual([1, 2]);
    // (a tenth of a unit short on the left: the circle stands out of it)
    expect(cyclesIn(cycles, "box", [{ x: -3.9, y: -5 }, { x: 5, y: 5 }])).toEqual([]);
    // (round its middle alone)
    expect(cyclesIn(cycles, "box", [{ x: -1, y: -1 }, { x: 1, y: 1 }])).toEqual([]);
    expect(cyclesIn(cycles, "box", [{ x: -5, y: -5 }])).toEqual([]);
  });

  it("takes a cycle whose whole circle a lasso holds, by how near its stretches come to the middle - not by four points of the circle", () => {
    const square = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
    ];
    expect(cyclesIn(cycles, "lasso", square)).toEqual([1]);
    // (a diamond |x| + |y| = 5 holds the circle's left, right, top and bottom - each at 4 - but its sides pass 5 / sqrt 2 = 3.54
    //  from the middle: across the line)
    const diamond = (h: number) => [
      { x: h, y: 0 },
      { x: 0, y: h },
      { x: -h, y: 0 },
      { x: 0, y: -h },
    ];
    expect(cyclesIn(cycles, "lasso", diamond(5))).toEqual([]);
    // (one whose sides pass 4.002 from it: 5.66 / sqrt 2)
    expect(cyclesIn(cycles, "lasso", diamond(5.66))).toEqual([1]);
    // (round its middle alone; and a lasso about it that leaves its middle out - a C open to the right)
    expect(cyclesIn(cycles, "lasso", diamond(1))).toEqual([]);
    const c = [
      { x: -6, y: -6 },
      { x: 6, y: -6 },
      { x: 6, y: -5 },
      { x: -5, y: -5 },
      { x: -5, y: 5 },
      { x: 6, y: 5 },
      { x: 6, y: 6 },
      { x: -6, y: 6 },
    ];
    expect(cyclesIn(cycles, "lasso", c)).toEqual([]);
    expect(cyclesIn(cycles, "lasso", square.slice(0, 2))).toEqual([]);
  });
});

describe("pathBetween", () => {
  it("takes the atoms and bonds along the bonds from one atom to another", () => {
    const path = pathBetween(model, 1, 4)!;
    expect([...path.atoms].sort()).toEqual([1, 2, 3, 4]);
    expect([...path.bonds].sort()).toEqual([11, 12, 13]);
  });

  it("finds none between atoms no bonds join", () => {
    expect(pathBetween(model, 1, 5)).toBeNull();
  });
});

describe("turned and turnedOver", () => {
  it("turns the selection about its middle", () => {
    const mid = middleOf(model, new Set([1, 2, 3]))!;
    expect(mid).toEqual({ x: 1, y: 0 });
    const t = turned(model.atoms.slice(0, 3), mid, Math.PI / 2);
    expect(t[0].x).toBeCloseTo(1);
    expect(t[0].y).toBeCloseTo(-1);
  });

  it("turns it over: mirrored, its wedges made hashes, so the molecule stays the one it was", () => {
    const over = turnedOver(model, new Set([1, 2, 3, 4]), "vertical");
    expect(over.atoms.map((a) => a.x)).toEqual([3, 2, 1, 0]);
    expect(over.bonds).toEqual([{ id: 12, stereo: "down" }]);
    // a bond reaching out of the selection keeps its wedge
    expect(turnedOver(model, new Set([2]), "horizontal").bonds).toEqual([]);
  });

  it("carries arrows round, each pointing as far round, and turns them over, each pointing the mirrored way, its corners on its other side", () => {
    const [a] = turnedArrows([{ id: 1, x: 3, y: 0, angle: 0 }], { x: 1, y: 0 }, Math.PI / 2);
    expect(a.x).toBeCloseTo(1);
    expect(a.y).toBeCloseTo(2);
    expect(a.angle).toBeCloseTo(Math.PI / 2);
    const arrow = { id: 1, x: 3, y: 1, angle: 0.3, corners: [{ along: 0.5, across: 2 }] };
    const [lr] = turnedOverArrows([arrow], { x: 1, y: 0 }, "vertical");
    expect(lr).toMatchObject({ x: -1, y: 1, corners: [{ along: 0.5, across: -2 }] });
    expect(lr.angle).toBeCloseTo(Math.PI - 0.3);
    const [ud] = turnedOverArrows([arrow], { x: 1, y: 0 }, "horizontal");
    expect(ud).toMatchObject({ x: 3, y: -1, angle: -0.3, corners: [{ along: 0.5, across: -2 }] });
    // (one with no corners has none after)
    expect(turnedOverArrows([{ id: 2, x: 0, y: 0, angle: 0 }], { x: 1, y: 0 }, "vertical")[0]).not.toHaveProperty("corners");
  });

  it("snaps a drawing's turn to steps of 15 degrees until it is let go of them", () => {
    const deg = (d: number) => (d * Math.PI) / 180;
    expect(turnSnapped(deg(7), false)).toBeCloseTo(0);
    expect(turnSnapped(deg(8), false)).toBeCloseTo(deg(15));
    expect(turnSnapped(deg(-38), false)).toBeCloseTo(deg(-45));
    expect(turnSnapped(deg(8), true)).toBe(deg(8));
  });
});
