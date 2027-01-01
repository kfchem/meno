import { describe, expect, it } from "vitest";
import { headSides, reactionOf, writtenAlong, type AtomsCounted } from "./arrowSides";

// Schemes by hand, each with the answer a chemist reads off it: which compounds an arrow starts from and which it gives.

const L = 1.8;
const counted: AtomsCounted = ({ atoms }) => new Map([...new Set(atoms.map((a) => a.el))].map((el) => [el, atoms.filter((a) => a.el === el).length]));

type Named = Record<string, [x: number, y: number]>;
const chargeOf = (name: string) => (name.endsWith("+") ? 1 : name.endsWith("-") ? -1 : 0);
type Laid = { x: number; y: number; angle: number; length: number; id: number; kind?: "equilibrium" | "retrosynthetic" };
/** Compounds by name, each a cyclohexanol 3.6 across about its place - an ion, where its name ends in its charge; and arrows, each from one point to another. */
function drawn(named: Named, lines: [number, number, number, number, Laid["kind"]?][], pluses: [number, number][]) {
  const names = Object.keys(named);
  const model = {
    atoms: names.flatMap((n, k) => [0, 1, 2, 3, 4, 5].map((i) => ({ id: 100 * k + i, el: i ? "C" : "O", charge: i ? 0 : chargeOf(n), x: named[n][0] + L * Math.cos((i * Math.PI) / 3), y: named[n][1] + L * Math.sin((i * Math.PI) / 3) }))),
    bonds: names.flatMap((_, k) => [0, 1, 2, 3, 4, 5].map((i) => ({ a: 100 * k + i, b: 100 * k + ((i + 1) % 6) }))),
  };
  const arrows: Laid[] = lines.map(([x0, y0, x1, y1, kind], id) => ({ id, x: (x0 + x1) / 2, y: (y0 + y1) / 2, angle: Math.atan2(y1 - y0, x1 - x0), length: Math.hypot(x1 - x0, y1 - y0), ...(kind ? { kind } : {}) }));
  return { names, model, arrows, plus: pluses.map(([x, y]) => ({ x, y })) };
}

/** What each arrow has, by name: "A B > C ? D", D left out and said. */
function page(...scheme: [Named, Parameters<typeof drawn>[1], [number, number][]?]) {
  const { names, model, arrows, plus } = drawn(scheme[0], scheme[1], scheme[2] ?? []);
  const name = (side: number[][]) => side.map((ids) => names[Math.floor(Math.min(...ids) / 100)]).sort().join(" ");
  return arrows.map((a) => {
    const { reactants, products, left } = reactionOf(model, a, plus, arrows, counted);
    const read = headSides(model, a, plus, arrows, counted);
    // (one reading: the numbers' sides are the map's, but that a salt's ions are one compound)
    expect([name(read.reactants), name(read.heads.flatMap((h) => h.products)), name(read.left)]).toEqual([name(reactants), name(products), name(left)]);
    return `${name(reactants)} > ${name(products)}${left.length ? ` ? ${name(left)}` : ""}${read.fromAbove ? " (from above)" : ""}`;
  });
}

describe("what stands at an arrow's two sides", () => {
  it("is each step's, in a row", () => {
    expect(page({ A: [0, 0], B: [14, 0], C: [28, 0] }, [[4, 0, 10, 0], [18, 0, 24, 0]])).toEqual(["A > B", "B > C"]);
  });

  it("reaches on in its own line as far as eight bonds, both ways; not to one off that line, nor past another arrow", () => {
    // (a bond 1.8 long; the compound six bonds past the point, before the tail, and nine)
    expect(page({ A: [0, 0], B: [22.6, 0], C: [36, 0] }, [[4, 0, 10, 0], [26, 0, 32, 0]])).toEqual(["A > B", "B > C"]);
    expect(page({ A: [-8.6, 0], B: [14, 0] }, [[4, 0, 10, 0]])).toEqual(["A > B"]);
    expect(page({ A: [0, 0], B: [28, 0] }, [[4, 0, 10, 0]])).toEqual(["A > "]);
    expect(page({ A: [0, 0], B: [22.6, -6] }, [[4, 0, 10, 0]])).toEqual(["A > "]);
    expect(page({ A: [0, 0], C: [22.6, 0] }, [[4, 0, 10, 0], [13, 0, 19, 0]])).toEqual(["A > ", " > C"]);
  });

  it("is both of two joined by a plus", () => {
    expect(page({ A: [0, 0], B: [7, 0], C: [21, 0] }, [[11, 0, 17, 0]], [[3.5, 0]])).toEqual(["A B > C"]);
  });

  it("is the one written before the arrow for a retrosynthetic one and an equilibrium, as drawn", () => {
    expect(page({ A: [0, 0], B: [14, 0], C: [21, 0] }, [[4, 0, 10, 0, "retrosynthetic"]], [[17.5, 0]])).toEqual(["A > B C"]);
    expect(page({ A: [0, 0], B: [14, 0] }, [[4, 0, 10, 0, "equilibrium"]])).toEqual(["A > B"]);
  });

  it("is no reagent drawn over or under the arrow", () => {
    expect(page({ A: [0, 0], over: [9, 3.5], under: [9, -3.5], B: [18, 0], C: [32, 0] }, [[4, 0, 14, 0], [22, 0, 28, 0]])).toEqual(["A > B", "B > C"]);
  });
});

describe("a salt drawn as its ions, more than a bond apart", () => {
  /** The compounds numbers go under, the ions of one salt joined by a dot. */
  const compounds = (...[named, lines, pluses = []]: [Named, Parameters<typeof drawn>[1], [number, number][]?]) => {
    const { names, model, arrows, plus } = drawn(named, lines, pluses);
    const name = (side: number[][]) => side.map((ids) => [...new Set(ids.map((id) => names[Math.floor(id / 100)]))].sort().join(".")).sort().join(" ");
    return arrows.map((a) => {
      const { reactants, heads, left } = headSides(model, a, plus, arrows, counted);
      return `${name(reactants)} > ${name(heads.flatMap((h) => h.products))}${left.length ? ` ? ${name(left)}` : ""}`;
    });
  };

  it("is one compound, on every side it is of", () => {
    // (3.4 between the ions, about two bonds; the salt what the first arrow gives and the second starts from)
    expect(compounds({ A: [0, 0], "B-": [14, 0], "M+": [21, 0], C: [35, 0] }, [[4, 0, 10, 0], [25, 0, 31, 0]])).toEqual(["A > B-.M+", "B-.M+ > C"]);
  });

  it("is, at the tail of an arrow turned down from a row, a plus after it", () => {
    expect(compounds({ "B-": [0, 0], "M+": [7, 0], H: [14, 0], C: [7, -16] }, [[7, -4, 7, -12]], [[10.5, 0]])).toEqual(["B-.M+ H > C"]);
  });

  it("is two where a plus stands between the ions, and an ion with none to go with it is one by itself", () => {
    const lines: [number, number, number, number][] = [[11, 0, 17, 0]];
    expect(compounds({ "B-": [0, 0], "M+": [7, 0], C: [21, 0] }, lines, [[3.5, 0]])).toEqual(["B- M+ > C"]);
    expect(compounds({ "B-": [0, 0], D: [7, 0], C: [21, 0] }, lines)).toEqual(["B- D > C"]);
  });
});

describe("a compound under a row", () => {
  const lines: [number, number, number, number][] = [[4, 0, 10, 0]];
  // (4.9 clear of the row above it, under three bonds)
  it("is no part of what is written as a sum over it, and is said", () => {
    expect(page({ A: [-7, 0], B: [0, 0], C: [14, 0], X: [-7, -8] }, lines, [[-3.5, 0]])).toEqual(["A B > C ? X"]);
    expect(page({ B: [0, 0], C: [14, 0], D: [21, 0], X: [21, -8] }, lines, [[17.5, 0]])).toEqual(["B > C D ? X"]);
  });

  it("is, where a plus joins it", () => {
    expect(page({ A: [-7, 0], B: [0, 0], C: [14, 0], X: [-7, -8] }, lines, [[-3.5, 0], [-7, -4]])).toEqual(["A B X > C"]);
  });

  it("is, where the row over it is no sum: two starting materials, one under the other", () => {
    expect(page({ B: [0, 0], C: [14, 0], X: [0, -6] }, lines)).toEqual(["B X > C"]);
    expect(page({ A: [-7, 0], B: [0, 0], C: [14, 0], D: [21, 0], X: [-7, -8] }, lines, [[17.5, 0]])).toEqual(["A B X > C D"]);
  });

  it("leaves one in the row itself, beside the sum with only space between, a part of it", () => {
    expect(page({ Z: [-14, 0], A: [-7, 0], B: [0, 0], C: [14, 0] }, lines, [[-3.5, 0]])).toEqual(["A B Z > C"]);
  });
});

describe("two compounds in one row, a plus between them", () => {
  it("are both the arrow's where it stands midway, and the one left out is said where it does not", () => {
    const scene = (plus: number) => page({ A: [-6, 0], B: [10, 0], C: [24, 0] }, [[14, 0, 20, 0]], [[plus, 0]]);
    expect([2, 1].map(scene)).toEqual([["A B > C"], ["A B > C"]]);
    expect(scene(-1)).toEqual(["B > C ? A"]);
  });
});

describe("two compounds, one above the other, a plus between them and an arrow on from it", () => {
  // A gives B and C by two aslant arrows; B + C give D
  const scene = (gap: number, tail: number, plus = 0) =>
    page({ A: [0, 0], B: [16, gap], C: [16, -gap], D: [36, 0] }, [[3, 1.5, 12, gap - 1], [3, -1.5, 12, 1 - gap], [tail, 0, 31, 0]], [[16, plus]]);

  it.each([4, 6, 8, 10])("are both the third arrow's, %s from its line", (gap) => {
    expect(scene(gap, 20)).toEqual(["A > B", "A > C", "B C > D"]);
  });

  it.each([14.5, 15.5, 16.5])("are, where its tail lies between them (at %s)", (tail) => {
    expect(scene(6, tail)).toEqual(["A > B", "A > C", "B C > D"]);
  });

  it("are no reagents of it as well, though alongside its line where its tail lies between them", () => {
    const { names, model, arrows, plus } = drawn({ B: [0, 6], C: [0, -6], over: [9, 4], far: [9, -13], D: [20, 0] }, [[-0.5, 0, 15, 0]], [[0, 0]]);
    const { reactants, products } = reactionOf(model, arrows[0], plus, arrows, counted);
    const along = (onASide: number[]) => writtenAlong(model, arrows[0], plus, new Set(onASide)).map(({ ids }) => names[Math.floor(ids[0] / 100)]);
    expect(along([...reactants, ...products].flat())).toEqual(["over"]);
    expect(along([]).sort()).toEqual(["B", "C", "over"]);
  });

  it("are, two products drawn round the point they are given at", () => {
    expect(page({ A: [0, 0], B: [18, 6], C: [18, -6] }, [[4, 0, 18.5, 0]], [[18, 0]])).toEqual(["A > B C"]);
  });

  it("are its reagents still with no plus at the tail", () => {
    expect(page({ A: [0, 0], B: [16, 4], C: [16, -4], D: [36, 0] }, [[4, 0, 31, 0]], [[-6, 0]])).toEqual(["A > D"]);
  });

  it.each([1, -1, 1.5])("are, the plus a little off the middle (by %s)", (plus) => {
    expect(scene(8, 20, plus)).toEqual(["A > B", "A > C", "B C > D"]);
  });

  it("are said, the one it does not take, where the plus is well off the middle", () => {
    expect(scene(8, 20, 3.5)[2]).toBe("B > D ? C");
    expect(scene(8, 20, -3.5)[2]).toBe("B > D ? C");
    expect(scene(12, 20, 3.5)[2]).toBe(" > D ? B C");
    expect(scene(6, 15.5, 3.5)[2]).toBe(" > D ? B C");
  });

  it("are said once each by an arrow drawn between them, either end of it by the plus", () => {
    expect(page({ B: [15, 0], C: [25, 0] }, [[20, -5, 20, 3]], [[18, 0]])).toEqual([" >  ? B C"]);
  });
});

describe("an arrow that starts a row, nothing at its tail", () => {
  /** Three rows of two steps, `drop` apart; the lower ones begin with an arrow. */
  const rows = (drop: number, more: Named = {}, pluses: [number, number][] = []) =>
    page(
      { A: [0, 0], B: [14, 0], C: [28, 0], D: [14, -drop], E: [28, -drop], F: [14, -2 * drop], G: [28, -2 * drop], ...more },
      [[4, 0, 10, 0], [18, 0, 24, 0], [4, -drop, 10, -drop], [18, -drop, 24, -drop], [4, -2 * drop, 10, -2 * drop], [18, -2 * drop, 24, -2 * drop]],
      pluses,
    );

  it("goes on from the last compound of the row above", () => {
    expect(rows(12)).toEqual(["A > B", "B > C", "C > D (from above)", "D > E", "E > F (from above)", "F > G"]);
  });

  it("has what stands at its own tail, where something does", () => {
    expect(rows(12, { X: [0, -12] })[2]).toBe("X > D");
  });

  it("has nothing where the row above ends in two compounds, or in one that another arrow takes", () => {
    expect(rows(12, { Y: [35, 0] }, [[31.5, 0]])[2]).toBe(" > D");
    const lines: [number, number, number, number][] = [[4, 0, 10, 0], [14, 4, 14, 10], [0, -11, 6, -11]];
    expect(page({ A: [0, 0], B: [14, 0], C: [14, 14], D: [10, -11] }, lines)[2]).toBe(" > D");
  });

  it("has nothing where the row above stands farther off than it is long", () => {
    expect(rows(40)[2]).toBe(" > D");
  });

  it("has nothing where an arrow stands before it in its row, or where it starts under the end of the row above", () => {
    expect(page({ A: [0, 0], B: [14, 0], C: [28, 0], D: [28, -12] }, [[4, 0, 10, 0], [18, 0, 24, 0], [-4, -12, 2, -12], [18, -12, 24, -12]])[3]).toBe(" > D");
    expect(page({ A: [0, 0], B: [14, 0], C: [28, 0], D: [48, -12] }, [[4, 0, 10, 0], [18, 0, 24, 0], [28, -12, 44, -12]])[2]).toBe(" > D");
  });

  it("has nothing where it is not level, or gives nothing", () => {
    expect(page({ A: [0, 0], B: [14, 0], C: [28, 0], D: [14, -20] }, [[4, 0, 10, 0], [18, 0, 24, 0], [4, -14, 10, -19]])[2]).toBe(" > D");
    expect(page({ A: [0, 0], B: [14, 0], C: [28, 0] }, [[4, 0, 10, 0], [18, 0, 24, 0], [4, -12, 10, -12]])[2]).toBe(" > ");
  });

  it("has nothing where a compound stands before it in its row, too far to be its own", () => {
    expect(rows(12, { X: [-14, -12] })[2]).toBe(" > D");
  });
});

describe("a scheme beside a catalytic cycle", () => {
  // (a circle of 8 about (30, 0): its compounds at the left, the top, the right and the bottom)
  const cycle = { x: 30, y: 0, r: 8 };
  const round: Named = { P: [22, 0], Q: [30, 8], R: [38, 0], S: [30, -8] };
  const read = (named: Named, lines: Parameters<typeof drawn>[1], pluses: [number, number][] = [], cycles = [cycle]) => {
    const { names, model, arrows, plus } = drawn({ ...round, ...named }, lines, pluses);
    const name = (side: number[][]) => side.map((ids) => names[Math.floor(Math.min(...ids) / 100)]).sort().join(" ");
    return arrows.map((a) => {
      const { reactants, products, left, either } = reactionOf(model, a, plus, arrows, counted, cycles);
      const numbered = headSides(model, a, plus, arrows, counted, cycles);
      expect([name(numbered.reactants), name(numbered.heads.flatMap((h) => h.products))]).toEqual([name(reactants), name(products)]);
      const over = writtenAlong(model, a, plus, new Set([...reactants, ...products].flat()), cycles).map((r) => r.ids);
      return `${name(reactants)} > ${name(products)}${over.length ? ` over ${name(over)}` : ""}${left.length + either.length ? ` ? ${name([...left, ...either])}` : ""}`;
    });
  };

  it("has none of the cycle's compounds, however near its product they stand", () => {
    // (B 3.4 clear of P, under two bonds)
    const lines: [number, number, number, number][] = [[5, 0, 11, 0]];
    expect(read({ A: [1, 0], B: [15, 0] }, lines)).toEqual(["A > B"]);
    expect(read({ A: [1, 0], B: [15, 0] }, lines, [], [])).toEqual(["A > B P Q R S"]);
    // (nor joined by a plus, nor said)
    expect(read({ A: [1, 0], B: [15, 0] }, lines, [[18.5, 0]])).toEqual(["A > B"]);
  });

  it("has none of them for a reagent, under a row or beside it", () => {
    expect(read({ A: [20, 13], B: [40, 13] }, [[24, 13, 36, 13]])).toEqual(["A > B"]);
    expect(read({ A: [20, 13], B: [40, 13] }, [[24, 13, 36, 13]], [], [])).toEqual(["A > B over Q"]);
  });

  it("gives the one it leads to, or starts from the one it comes out of, and nothing else from round the cycle", () => {
    expect(read({ A: [6, 0], X: [22, 5] }, [[10, 0, 18, 0]])).toEqual(["A > P"]);
    expect(read({ B: [54, 0] }, [[42, 0, 50, 0]])).toEqual(["R > B"]);
    // (P nearest the point, but off the arrow's line)
    expect(read({ A: [6, -6] }, [[10, -6, 18, -6]])).toEqual(["A > "]);
  });
});
