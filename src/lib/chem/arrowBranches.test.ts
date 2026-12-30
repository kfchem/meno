import { describe, expect, it } from "vitest";
import {
  arrowLines,
  arrowReach,
  headAdded,
  headBetween,
  headBy,
  headGrown,
  headLines,
  drawnOutFor,
  headRemoved,
  headRoom,
  headsOf,
  headTaken,
  laid,
  leaveTaken,
  lineTaken,
  matched,
  reactionsOf,
  straightened,
  tailTaken,
  wordsHead,
  type EndTaken,
  type LaidArrow,
} from "./arrowBranches";
import { headSides as sidesRead, type AtomsCounted } from "./arrowSides";

type P = { x: number; y: number };
const L = 1.8;
/** An arrow's sides, it alone on the page. */
const counted: AtomsCounted = ({ atoms }) => new Map([...new Set(atoms.map((a) => a.el))].map((el) => [el, atoms.filter((a) => a.el === el).length]));
const headSides = (model: Parameters<typeof sidesRead>[0], a: LaidArrow, pluses: readonly { x: number; y: number }[] = []) => sidesRead(model, { ...a, id: 1 }, pluses, [{ ...a, id: 1 }], counted);
/** An arrow pointing right from (-6, 0) to (6, 0). */
const PLAIN: LaidArrow = { x: 0, y: 0, angle: 0, length: 12 };
/** The same with a second head, four bonds below its own. */
const FORKED = laid(PLAIN, headAdded(PLAIN, -4 * L));
const HOW: EndTaken = { near: 0.5, shortest: 1 };
const FREE: EndTaken = { ...HOW, free: true };

const same = (points: readonly P[], to: readonly [number, number][]) => {
  expect(points.map((p) => [Math.round(p.x * 1e6) / 1e6 + 0, Math.round(p.y * 1e6) / 1e6 + 0])).toEqual(to.map(([x, y]) => [x, y]));
};
const linesAre = (a: LaidArrow, line: [number, number][], ...branches: [number, number][][]) => {
  const now = arrowLines(a);
  same(now.line, line);
  expect(now.branches.length).toBe(branches.length);
  branches.forEach((b, i) => same(now.branches[i], b));
};

describe("an arrow given another head", () => {
  it("has a branch from a third of the way along its line, square out, and level on as far as its point: the arrow itself where it was", () => {
    linesAre(FORKED, [[-6, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
    expect(FORKED).toMatchObject({ x: 0, y: 0, angle: 0, length: 12 });
    expect(headsOf(PLAIN)).toBe(1);
    expect(headsOf(FORKED)).toBe(2);
  });

  it("has a third leave where the second does", () => {
    const three = laid(FORKED, headAdded(FORKED, 4 * L));
    linesAre(three, [[-6, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]], [[-2, 0], [-2, 7.2], [6, 7.2]]);
  });

  it("goes under the arrow where there is room, over it where a structure is in the way, and further out where one is on both sides", () => {
    expect(headRoom(PLAIN, [], [], L)).toBeCloseTo(-4 * L);
    expect(headRoom(PLAIN, [{ x: 2, y: -7 }], [], L)).toBeCloseTo(4 * L);
    expect(headRoom(PLAIN, [{ x: 2, y: -7.2 }, { x: 2, y: 7.2 }], [], L)).toBeCloseTo(-5 * L);
    // (the third, clear of the second)
    expect(headRoom(FORKED, [], [], L)).toBeCloseTo(4 * L);
  });

  it("may point at a structure drawn there already, but not at one of another reaction", () => {
    const there = [{ x: 8.4, y: -7.2 }];
    expect(headRoom(PLAIN, there, [], L)).toBeCloseTo(-4 * L);
    expect(headRoom(PLAIN, there, there, L)).toBeCloseTo(4 * L);
  });

  it("does it on an arrow pointing any way, and at the corner's side where the line turns", () => {
    const up: LaidArrow = { ...PLAIN, angle: Math.PI / 2 };
    linesAre(laid(up, headAdded(up, -7.2)), [[0, -6], [0, 6]], [[0, -2], [7.2, -2], [7.2, 6]]);
  });
});

describe("a head taken away", () => {
  it("takes its branch alone; the last one leaves the arrow as it was before it had one", () => {
    const three = laid(FORKED, headAdded(FORKED, 4 * L));
    linesAre(laid(three, headRemoved(three, 1)), [[-6, 0], [6, 0]], [[-2, 0], [-2, 7.2], [6, 7.2]]);
    linesAre(laid(three, headRemoved(three, 2)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
    expect(laid(FORKED, headRemoved(FORKED, 1))).toEqual(PLAIN);
  });

  it("taken at the arrow's own point, the line goes on along the branch, that head where it was", () => {
    const left = laid(FORKED, headRemoved(FORKED, 0));
    linesAre(left, [[-6, 0], [-2, 0], [-2, -7.2], [6, -7.2]]);
    expect(left.branches).toBeUndefined();
  });

  it("taken at the arrow's own point, the line goes on along the branch that leaves it last: every other branch leaves the line that is left", () => {
    const three = laid(FORKED, headAdded(FORKED, 4 * L));
    const apart = laid(three, leaveTaken(three, 2, { x: 2, y: 0 }, HOW));
    linesAre(apart, [[-6, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]], [[2, 0], [2, 7.2], [6, 7.2]]);
    linesAre(laid(apart, headRemoved(apart, 0)), [[-6, 0], [2, 0], [2, 7.2], [6, 7.2]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
  });
});

describe("an arrow with several heads drawn out for its words", () => {
  const words = (y: number) => [{ x: -4, y, halfW: 3, halfH: 0.5 }];
  it("has its branch leave past words by the shaft on the branch's side, and is no longer past words on its other side than they need", () => {
    linesAre(drawnOutFor(FORKED, words(-1), () => 0.5, () => true), [[-7.5, 0], [7.5, 0]], [[-0.5, 0], [-0.5, -7.2], [7.5, -7.2]]);
    linesAre(drawnOutFor(FORKED, words(1), () => 0.5, () => true), [[-7.5, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
    expect(drawnOutFor(FORKED, [], () => 0.5, () => true)).toBe(FORKED);
  });
});

describe("a head dragged by its end", () => {
  it("takes its own two stretches, still square and level, the other head and the tail staying", () => {
    linesAre(laid(FORKED, headTaken(FORKED, 1, { x: 9, y: -5 }, HOW)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -5], [9, -5]]);
  });

  it("is as far on as the other head where it is near that, and freely where a pause let go of the snap", () => {
    linesAre(laid(FORKED, headTaken(FORKED, 1, { x: 6.4, y: -5 }, HOW)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -5], [6, -5]]);
    linesAre(laid(FORKED, headTaken(FORKED, 1, { x: 6.4, y: -5 }, FREE)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -5], [6.4, -5]]);
  });

  it("is as far out as another to the other side where near that", () => {
    const three = laid(FORKED, headAdded(FORKED, 4 * L));
    linesAre(laid(three, headTaken(three, 2, { x: 9, y: 7 }, HOW)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]], [[-2, 0], [-2, 7.2], [9, 7.2]]);
  });

  it("the arrow's own, taken off its line turns there, and put back is on it again", () => {
    const off = laid(FORKED, headTaken(FORKED, 0, { x: 6, y: 5 }, HOW));
    linesAre(off, [[-6, 0], [-2, 0], [-2, 5], [6, 5]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
    linesAre(laid(off, headTaken(off, 0, { x: 6, y: 0.3 }, HOW)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
    // (along its line it is only longer)
    linesAre(laid(FORKED, headTaken(FORKED, 0, { x: 9, y: 0.2 }, HOW)), [[-6, 0], [9, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
  });

  it("of a branch that runs straight, turns about where that leaves in steps of 15 degrees, as an arrow's end does", () => {
    const y = straightened(FORKED);
    const a = laid(FORKED, y);
    linesAre(a, [[-6, 0], [6, 0]], [[-2, 0], [6, -7.2]]);
    const at = arrowLines(laid(a, headTaken(a, 1, { x: 6, y: -7.9 }, HOW))).branches[0][1];
    expect((Math.atan2(at.y, at.x + 2) * 180) / Math.PI).toBeCloseTo(-45, 6);
  });

  it("is never drawn in to nothing", () => {
    // (put on the place it leaves: the shortest stretch square out, to the side it was on)
    linesAre(laid(FORKED, headTaken(FORKED, 1, { x: -2, y: 0 }, HOW)), [[-6, 0], [6, 0]], [[-2, 0], [-2, -1]]);
  });
});

describe("the rest of a branched arrow dragged", () => {
  it("its tail, every head staying", () => {
    linesAre(laid(FORKED, tailTaken(FORKED, { x: -9, y: 0 }, HOW)), [[-9, 0], [6, 0]], [[-2, 0], [-2, -7.2], [6, -7.2]]);
  });

  it("where a branch leaves it, slid along the line, its head staying and its first stretch still square", () => {
    linesAre(laid(FORKED, leaveTaken(FORKED, 1, { x: 1, y: 2 }, HOW)), [[-6, 0], [6, 0]], [[1, 0], [1, -7.2], [6, -7.2]]);
    // (never past the line's ends)
    linesAre(laid(FORKED, leaveTaken(FORKED, 1, { x: 40, y: 2 }, HOW)), [[-6, 0], [6, 0]], [[5, 0], [5, -7.2], [6, -7.2]]);
  });

  it("a corner of a branch, or of the line, every head staying", () => {
    linesAre(laid(FORKED, lineTaken(FORKED, 1, [{ x: -2, y: 0 }, { x: 0, y: -7.2 }, { x: 6, y: -7.2 }])), [[-6, 0], [6, 0]], [[-2, 0], [0, -7.2], [6, -7.2]]);
    const bent = arrowLines(laid(FORKED, lineTaken(FORKED, 0, [{ x: -6, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 }, { x: 6, y: 3 }])));
    same(bent.line, [[-6, 0], [2, 0], [2, 3], [6, 3]]);
    same(bent.branches[0], [[-2, 0], [-2, -7.2], [6, -7.2]]);
  });

  it("reaches to every head", () => {
    same(arrowReach(FORKED), [[-6, 0], [6, 0], [-2, -7.2], [6, -7.2]]);
  });
});

describe("which head a place is by", () => {
  it("is the one whose own line it is on, and none on the line they share", () => {
    expect(headBy(FORKED, { x: 3, y: 0.1 })).toBe(0);
    expect(headBy(FORKED, { x: 3, y: -7 })).toBe(1);
    expect(headBy(FORKED, { x: -2, y: -4 })).toBe(1);
    expect(headBy(FORKED, { x: -5, y: 0.1 })).toBeNull();
    expect(headBy(PLAIN, { x: 3, y: 0.1 })).toBeNull();
  });

  it("has words over each head's last stretch, and over the shaft", () => {
    const lines = headLines(FORKED).map(({ head, line }) => [head, line.x, line.y, line.length].map((v) => (v == null ? v : Math.round(v * 1e6) / 1e6)));
    expect(lines).toEqual([
      [null, -4, 0, 4],
      [0, 2, 0, 8],
      [1, 2, -7.2, 8],
    ]);
    expect(wordsHead(FORKED, { x: 2, y: 1 })).toBe(0);
    expect(wordsHead(FORKED, { x: 2, y: -6 })).toBe(1);
    expect(wordsHead(FORKED, { x: -5, y: 1 })).toBeNull();
    expect(wordsHead(PLAIN, { x: 2, y: 1 })).toBeNull();
  });
});

/** A six-membered ring about (x, y) with `subs` on the atom at its top: elements a bond up from it, or to its left. */
function ring(id: number, x: number, y: number, subs: { el: string; order: 1 | 2; left?: boolean }[]) {
  const atoms: { id: number; el: string; x: number; y: number }[] = [];
  const bonds: { a: number; b: number; order: 1 | 2 }[] = [];
  for (let i = 0; i < 6; i++) {
    atoms.push({ id: id + i, el: "C", x: x + L * Math.cos(Math.PI / 2 + (i * Math.PI) / 3), y: y + L * Math.sin(Math.PI / 2 + (i * Math.PI) / 3) });
    bonds.push({ a: id + i, b: id + ((i + 1) % 6), order: 1 });
  }
  subs.forEach((s, i) => {
    const way = subs.length === 1 ? Math.PI / 2 : s.left ? (3 * Math.PI) / 4 : Math.PI / 4;
    atoms.push({ id: id + 6 + i, el: s.el, x: x + L * Math.cos(way), y: y + L + L * Math.sin(way) });
    bonds.push({ a: id, b: id + 6 + i, order: s.order });
  });
  return { atoms, bonds };
}
const drawn = (...parts: ReturnType<typeof ring>[]) => ({ atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) });

// cyclohexanone (1-7) reduced to cyclohexanol (11-17), or with a methyl Grignard reagent to 1-methylcyclohexanol (21-28)
const KETONE = ring(1, -10, 0, [{ el: "O", order: 2 }]);
const CYCLOHEXANOL = ring(11, 10, 0, [{ el: "O", order: 1 }]);
const TERTIARY = ring(21, 10, -7.2, [{ el: "O", order: 1 }, { el: "C", order: 1, left: true }]);
const idsOf = (sides: number[][]) => sides.map((ids) => Math.min(...ids));

describe("what a branched arrow says: a reaction to each head", () => {
  const scheme = drawn(KETONE, CYCLOHEXANOL, TERTIARY);

  it("is the one starting structure to each head's own product", () => {
    const each = reactionsOf(scheme, FORKED).map((r) => {
      const { reactants, heads } = headSides(r.model, r.arrow, r.pluses);
      const { products } = heads[0];
      return { head: r.head, reactants: idsOf(reactants), products: idsOf(products) };
    });
    expect(each).toEqual([
      { head: 0, reactants: [1], products: [11] },
      { head: 1, reactants: [1], products: [21] },
    ]);
  });

  it("is itself, in the same drawing, with one head", () => {
    const [only, ...more] = reactionsOf(scheme, PLAIN, [{ x: 0, y: 1 }]);
    expect(more).toEqual([]);
    expect(only.model).toBe(scheme);
    expect(only.arrow).toBe(PLAIN);
  });

  it("holds however a branch turns: down to a product below, back to one on the left", () => {
    // (the second head straight down from the fork, its product under it)
    const down = { ...FORKED, ...headTaken(FORKED, 1, { x: -2, y: -7.2 }, HOW) };
    const below = drawn(KETONE, CYCLOHEXANOL, ring(21, -2, -7.2 - 5.4, [{ el: "O", order: 1 }]));
    expect(headSides(below, down, [])).toMatchObject({ heads: [{ head: 0, products: [expect.arrayContaining([11])] }, { head: 1, products: [expect.arrayContaining([21])] }] });
    const back = { ...FORKED, ...headTaken(FORKED, 1, { x: -7, y: -9 }, HOW) };
    const left = drawn(KETONE, CYCLOHEXANOL, ring(21, -12, -9, [{ el: "O", order: 1 }]));
    const { reactants, heads } = headSides(left, back, []);
    expect(idsOf(reactants)).toEqual([1]);
    expect(heads.map((h) => [h.head, idsOf(h.products)])).toEqual([[0, [11]], [1, [21]]]);
  });

  it("has the products of one reaction at one head, by the '+' between them", () => {
    const water = { atoms: [{ id: 31, el: "O", x: 17, y: 0 }], bonds: [] };
    const both = { atoms: [...scheme.atoms, ...water.atoms], bonds: scheme.bonds };
    const { heads } = headSides(both, FORKED, [{ x: 14.4, y: 0 }]);
    expect(heads.map((h) => [h.head, idsOf(h.products)])).toEqual([[0, [11, 31]], [1, [21]]]);
  });

  it("has the heads in reading order: the higher first, whichever is the arrow's own", () => {
    const up = laid(PLAIN, headAdded(PLAIN, 7.2));
    const above = drawn(KETONE, CYCLOHEXANOL, ring(21, 10, 7.2, [{ el: "O", order: 1 }]));
    expect(headSides(above, up, []).heads.map((h) => [h.head, idsOf(h.products)])).toEqual([[1, [21]], [0, [11]]]);
  });

  it("carries no atom map to a head: a map is of an arrow with one", () => {
    const mapped = { ...FORKED, atomMap: { pairs: [] } } as LaidArrow;
    for (const { arrow } of reactionsOf(scheme, mapped)) expect("atomMap" in arrow).toBe(false);
  });
});

describe("a head coming or going, as it is drawn", () => {
  it("is known by what is between the two arrows: which head, and that nothing else changed", () => {
    expect(headBetween(PLAIN, FORKED)).toEqual({ head: 1, more: true });
    expect(headBetween(FORKED, PLAIN)).toEqual({ head: 1, more: false });
    expect(headBetween(FORKED, laid(FORKED, headRemoved(FORKED, 0)))).toEqual({ head: 0, more: false });
    expect(headBetween(FORKED, { ...PLAIN, length: 9 })).toBeNull();
    expect(headBetween(FORKED, FORKED)).toBeNull();
  });

  it("goes from the branch drawn in to where it leaves, to the whole of it, the rest of the arrow still", () => {
    const { without, whole } = headGrown(FORKED, 1);
    const [a, b] = [arrowLines(laid(FORKED, without)), arrowLines(laid(FORKED, whole))];
    same(a.line, [[-6, 0], [6, 0]]);
    same(a.branches[0], [[-2, 0], [-2, 0], [-2, 0]]);
    same(b.branches[0], [[-2, 0], [-2, -7.2], [6, -7.2]]);
    // (the arrow's own head: it is that which is drawn in)
    const own = headGrown(FORKED, 0);
    const c = arrowLines(laid(FORKED, own.without));
    same(c.line, [[-6, 0], [-2, 0], [-2, -7.2], [6, -7.2]]);
    same(c.branches[0], [[-2, 0], [-2, 0]]);
  });

  it("is matched point by point where the arrows have as many heads, and not where they have not", () => {
    expect(matched(arrowLines(PLAIN), arrowLines(FORKED))).toBeNull();
    const moved = laid(FORKED, headTaken(FORKED, 0, { x: 6, y: 5 }, HOW));
    const [was, to] = matched(arrowLines(FORKED), arrowLines(moved))!;
    expect(was.line.length).toBe(to.line.length);
    expect(was.branches.map((b) => b.length)).toEqual(to.branches.map((b) => b.length));
  });
});
