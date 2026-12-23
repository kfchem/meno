import { describe, expect, it } from "vitest";
import { apart, carried } from "./rigidFit";
import { entry, molecule, moved, numbers, onHelix, renumbered, ring, turn, walk, type V } from "./superpose.fixtures";
import { APART, heldNow, superposed, superposedPairs, type Superposed } from "./superpose";

const laid = (a: Superposed, b: Superposed, on?: number[]) => {
  const by = superposed(a, b, on);
  if ("none" in by) throw new Error(by.none);
  return by;
};
/** The RMSD over the pairs, worked out from the move alone. */
const over = (a: Superposed, b: Superposed, by: ReturnType<typeof laid>) => Math.sqrt(by.pairs.reduce((s, [i, j]) => s + apart(carried(by.move, a.atoms[i]), b.atoms[j]) ** 2, 0) / by.pairs.length);

/** Bromochlorofluoromethane, its bonds 1.09, 1.36, 1.76 and 1.94 A long at tetrahedral angles; `hand` -1, the other enantiomer. */
const chiral = (hand: 1 | -1) => {
  const at = (x: number, y: number, z: number, l: number): V => [(hand * x * l) / Math.sqrt(3), (y * l) / Math.sqrt(3), (z * l) / Math.sqrt(3)];
  return molecule(
    [["C", [0, 0, 0]], ["H", at(1, 1, 1, 1.09)], ["F", at(1, -1, -1, 1.36)], ["Cl", at(-1, 1, -1, 1.76)], ["Br", at(-1, -1, 1, 1.94)]],
    [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]],
  );
};

describe("molecules laid on each other", () => {
  it("one enantiomer on the other: refused, as mirror images; on itself, 0", () => {
    expect(superposed(moved(chiral(1)), chiral(-1))).toEqual({ none: "mirror images" });
    const by = laid(moved(chiral(1)), chiral(1));
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(by.opposite).toBeUndefined();
  });

  it("two mirror-image conformers of one compound: laid as near as they go, and said to be mirror images", () => {
    // (butane's carbons, gauche one way and the other)
    const butane = (deg: number) => molecule([["C", [1.44, 0, -0.51]], ["C", [0, 0, 0]], ["C", [0, 0, 1.53]], ["C", turn(deg, [0, 0, 1])([1.44, 0, 2.04])]], [[0, 1, 1], [1, 2, 1], [2, 3, 1]]);
    const by = laid(butane(60), butane(-60));
    expect(by.mirror).toBe(true);
    expect(by.rmsd).toBeGreaterThan(0.1);
    expect(by.opposite).toBeUndefined();
    expect(laid(butane(60), moved(butane(60))).mirror).toBeUndefined();
  });

  it("diastereomers: laid, and the centre that is the other way round is said", () => {
    // (2-bromo-3-chlorobutane's heavy atoms, C-3's groups one way round and the other)
    const two = (hand: 1 | -1) =>
      molecule(
        [["C", [0, 0, 0]], ["C", [0, 0, 1.53]], ["Br", [1.83, 0, -0.65]], ["C", [-0.72, 1.25, -0.51]], ["Cl", [1.66, 0, 2.12]], ["C", [-0.72, hand * 1.25, 2.04]]],
        [[0, 1, 1], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      );
    const by = laid(two(1), two(-1));
    expect(by.basis).toBe("same");
    expect(by.opposite).toEqual([1]);
  });

  it("a coordinate that is no number: refused for that", () => {
    const bad = (s: Superposed, x: number): Superposed => ({ ...s, atoms: s.atoms.map((a, k) => (k === 1 ? { ...a, x } : a)) });
    const other = molecule([["C", [0, 0, 0]], ["N", [1.5, 0, 0]], ["C", [2, 1.4, 0]]], [[0, 1, 1], [1, 2, 1]]);
    for (const x of [NaN, Infinity])
      for (const stays of [chiral(1), other]) {
        expect(superposed(bad(chiral(1), x), stays)).toEqual({ none: "no place" });
        expect(superposed(stays, bad(chiral(1), x))).toEqual({ none: "no place" });
        expect(superposedPairs(bad(chiral(1), x), chiral(1), [[0, 0], [1, 1], [2, 2]])).toEqual({ none: "no place" });
      }
  });

  it("too few in common, too few chosen, chosen and not in the other: each refused for what it is", () => {
    const bent = (last: string) => molecule([["C", [0, 0, 0]], ["C", [1.5, 0, 0]], ["C", [2, 1.4, 0]], [last, [3.4, 1.5, 0.5]], ["F", [3.9, 2.7, 0.9]]], [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1]]);
    const water = molecule([["O", [0, 0, 0]], ["H", [0.96, 0, 0]], ["H", [-0.24, 0.93, 0]]], [[0, 1, 1], [0, 2, 1]]);
    expect(superposed(water, bent("N"))).toEqual({ none: "too few in common" });
    expect(superposed(bent("N"), bent("N"), [0, 1])).toEqual({ none: "too few chosen" });
    expect(superposed(bent("N"), bent("O"), [2, 3, 4])).toEqual({ none: "not in the other" });
    expect(laid(bent("N"), bent("O"), [0, 1, 2]).pairs).toHaveLength(3);
  });

  it("goes by the hydrogens too where the other atoms are too few to fix a turn, or in a line, and the two are one constitution", () => {
    // (a methyl at the origin, its three hydrogens about the x axis, what it carries along it)
    const methyl = (rest: [string, V][], bonds: [number, number, number][], charge?: number): Superposed => {
      const h = [0, 120, 240].map((t): [string, V] => ["H", [-0.36, 1.03 * Math.cos((t * Math.PI) / 180), 1.03 * Math.sin((t * Math.PI) / 180)]]);
      const m = molecule([["C", [0, 0, 0]], ...h, ...rest], [[0, 1, 1], [0, 2, 1], [0, 3, 1], ...bonds]);
      return charge ? { ...m, atoms: m.atoms.map((x) => (x.el === "O" ? { ...x, charge } : x)) } : m;
    };
    // (chloromethane and a hydroxide behind it, as an XYZ file has them, without charges, and with; acetonitrile; methanol)
    const attacked = (far: number, charge?: number) => methyl([["Cl", [1.8, 0, 0]], ["O", [-far, 0, 0]], ["H", [-far - 0.4, 0.9, 0]]], [[0, 4, 1], [5, 6, 1]], charge);
    for (const m of [attacked(2.6), attacked(2.6, -1), methyl([["C", [1.46, 0, 0]], ["N", [2.62, 0, 0]]], [[0, 4, 1], [4, 5, 3]]), methyl([["O", [1.42, 0, 0]], ["H", [1.74, 0.9, 0]]], [[0, 4, 1], [4, 5, 1]])]) {
      const by = laid(moved(m), m);
      expect(by).toMatchObject({ basis: "same", rmsd: expect.closeTo(0, 6) });
      expect(by.pairs).toHaveLength(m.atoms.length);
    }
    expect(laid(moved(attacked(2.6)), attacked(3)).rmsd).toBeGreaterThan(0.05);
    const water = molecule([["O", [0, 0, 0]], ["H", [0.96, 0, 0]], ["H", [-0.24, 0.93, 0]]], [[0, 1, 1], [0, 2, 1]]);
    expect(laid(moved(water), water).pairs).toHaveLength(3);
    // (where the others fix the turn, they alone)
    expect(laid(moved(chiral(1)), chiral(1)).pairs.every(([i]) => chiral(1).atoms[i].el !== "H")).toBe(true);
    // (hydrogen cyanide: in a line with its hydrogen; methanol on methanethiol: two compounds, and one atom in common)
    const cyanide = molecule([["H", [-1.07, 0, 0]], ["C", [0, 0, 0]], ["N", [1.16, 0, 0]]], [[0, 1, 1], [1, 2, 3]]);
    expect(superposed(cyanide, moved(cyanide))).toEqual({ none: "too few in common" });
    expect(superposed(methyl([["O", [1.42, 0, 0]], ["H", [1.74, 0.9, 0]]], [[0, 4, 1], [4, 5, 1]]), methyl([["S", [1.82, 0, 0]], ["H", [2, 1.33, 0]]], [[0, 4, 1], [4, 5, 1]]))).toEqual({ none: "too few in common" });
  });

  it("a piece too large to be looked through: said, and not that there is too little in common", () => {
    const zigzag = (n: number, last: string) => molecule(Array.from({ length: n }, (_, k): [string, V] => [k === n - 1 ? last : "C", [1.25 * k, k % 2 ? 0.8 : 0, 0]]), Array.from({ length: n - 1 }, (_, k): [number, number, number] => [k, k + 1, 1]));
    expect(superposed(zigzag(5, "N"), zigzag(380, "O"))).toMatchObject({ basis: "shared" });
    expect(superposed(zigzag(5, "N"), zigzag(420, "O"))).toEqual({ none: "not all compared" });
    expect(superposed(zigzag(420, "N"), zigzag(5, "O"))).toEqual({ none: "not all compared" });
  });

  it("water about a molecule takes no part, but where it is all there is or all that is chosen", () => {
    // (phenol, and three waters that stand elsewhere in the other; atoms 7 to 15, each an O and its two hydrogens)
    const wet = (at: V[]) =>
      molecule(
        [...ring().map((p): [string, V] => ["C", p]), ["O", [2.77, 0, 0]], ...at.flatMap(([x, y, z]): [string, V][] => [["O", [x, y, z]], ["H", [x + 0.96, y, z]], ["H", [x - 0.24, y + 0.93, z]]])],
        [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [0, 6, 1], ...at.flatMap((_, k): [number, number, number][] => [[7 + 3 * k, 8 + 3 * k, 1], [7 + 3 * k, 9 + 3 * k, 1]])],
      );
    const [a, b] = [wet([[8, 0, 0], [0, 9, 0], [0, 0, 7]]), wet([[-8, 0, 1], [3, 9, 0], [5, 0, 7]])];
    const heavy = [0, 1, 2, 3, 4, 5, 6];
    for (const [one, two] of [[a, b], [a, wet([])], [wet([]), b]]) {
      const by = laid(moved(one), two);
      expect(by.basis).toBe("same");
      expect(by.pairs.map(([, j]) => j)).toEqual(heavy);
      expect(by.rmsd).toBeLessThan(1e-9);
    }
    // (chosen with the molecule: the molecule; by itself: water on water, as near as it goes)
    const every = b.atoms.map((_, i) => i);
    expect(laid(moved(a), b, every).pairs.map(([, j]) => j)).toEqual(heavy);
    expect(laid(moved(a), b, [...every].reverse()).pairs.map(([, j]) => j)).toEqual(heavy);
    expect(superposed(a, b, [0, 1, 7, 10, 13])).toEqual({ none: "too few chosen" });
    const alone = laid(moved(a), b, every.slice(7));
    expect(alone.pairs).toHaveLength(9);
    expect(alone.rmsd).toBeGreaterThan(1);
    const [one, two] = [a, b].map((s) => ({ atoms: s.atoms.slice(7), bonds: s.bonds.slice(7).map((x) => ({ ...x, a1: x.a1 - 7, a2: x.a2 - 7 })) }));
    expect(laid(moved(one), two).pairs).toHaveLength(3);
    // (a hydroxide, or an O on a metal, is no water)
    const zinc = molecule([["Zn", [0, 0, 0]], ["O", [1.9, 0, 0]], ["O", [0, 1.9, 0]], ["O", [0, 0, 1.9], -1], ["O", [9, 9, 9], -2]], [[0, 1, 1], [0, 2, 1], [0, 3, 1]]);
    expect(laid(moved(zinc), zinc).pairs).toHaveLength(5);
  });

  it("two hundred waters about a molecule: its own atoms, every way of pairing them tried", () => {
    const box = (seed: number) => {
      let x = seed;
      const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
      const at = Array.from({ length: 200 }, (): V => [30 * r() + 6, 30 * r(), 30 * r()]);
      return molecule([...ring().map((p): [string, V] => ["C", p]), ["O", [2.77, 0, 0]], ...at.map((p): [string, V] => ["O", p])], [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [0, 6, 1]]);
    };
    const b = box(7);
    for (const on of [undefined, b.atoms.map((_, i) => i)]) {
      const by = laid(moved(box(3)), b, on);
      expect(by.pairs).toHaveLength(7);
      expect(by.searched).toBe(true);
    }
  });

  it("atoms in a line, or fewer than three: refused", () => {
    const line = molecule([["O", [-1.16, 0, 0]], ["C", [0, 0, 0]], ["O", [1.16, 0, 0]]], [[0, 1, 2], [1, 2, 2]]);
    expect(superposed(line, moved(line))).toEqual({ none: "in a line" });
    const m = chiral(1);
    expect(superposedPairs(m, m, [[0, 0]])).toEqual({ none: "too few chosen" });
    expect(superposedPairs(m, m, [[0, 0], [2, 2]])).toEqual({ none: "too few chosen" });
  });

  it("by the chemist's own pairs, whatever they are", () => {
    const m = molecule(ring().map((p) => ["C", p]), []);
    const by = superposedPairs(moved(m), m, [[0, 1], [1, 2], [2, 3]]);
    expect(by).toMatchObject({ basis: "picked", pairs: [[0, 1], [1, 2], [2, 3]] });
    expect("none" in by ? 1 : by.rmsd).toBeLessThan(1e-9);
  });

  it("over the atoms chosen alone, the rest carried along", () => {
    // (a bent chain whose last atom has moved: over all it is off, over the first three it is not)
    const chain = (last: V) => molecule([["O", [0, 0, 0]], ["C", [1.4, 0, 0]], ["C", [2, 1.4, 0]], ["N", last]], [[0, 1, 1], [1, 2, 1], [2, 3, 1]]);
    const [a, b] = [moved(chain([3.4, 1.4, 0])), chain([1.4, 2.5, 0.6])];
    expect(laid(a, b).rmsd).toBeGreaterThan(0.1);
    const by = laid(a, b, [0, 1, 2]);
    expect(by.pairs).toEqual([[0, 0], [1, 1], [2, 2]]);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("over the atoms chosen, what differs elsewhere is said too, and the pairs besides them are given", () => {
    // (a double bond with four unlike groups, those of the one end exchanged: its other end and one group of it chosen)
    const alkene = (...groups: string[]) =>
      molecule(
        [["C", [0, 0, 0]], ["C", [0, 0, 1.34]], ...groups.map((el, k): [string, V] => [el, [k % 2 ? -1.3 : 1.3, 0, k < 2 ? -0.75 : 2.09]])],
        [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      );
    const [a, b] = [moved(alkene("Br", "C", "C", "Cl")), alkene("Br", "C", "Cl", "C")];
    const by = laid(a, b, [0, 1, 2]);
    expect(by.pairs).toEqual([[0, 0], [1, 1], [2, 2]]);
    expect(by.rest).toEqual([[3, 3], [5, 4], [4, 5]]);
    expect(by.doubles).toEqual([[0, 1]]);
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(laid(a, b).rest).toEqual([]);
    // (asked again of the pairs, as the two are now: the same, either way round; and nothing, once the one has been turned about)
    const every = [...by.pairs, ...by.rest];
    const nothing = { opposite: [], doubles: [], axes: [], metals: [], metalsUntold: [], handsUntold: [] };
    expect(heldNow(a, b, every)).toEqual({ ...nothing, doubles: [[0, 1]] });
    expect(heldNow(b, a, every.map(([i, j]) => [j, i]))).toEqual({ ...nothing, doubles: [[0, 1]] });
    const turned = { ...b, atoms: b.atoms.map((v, k) => (k > 3 ? { ...v, x: -v.x } : v)) };
    expect(heldNow(a, turned, every)).toEqual(nothing);
  });

  it("a centre asked again of its pairs: as the two are now, a hydrogen paired or not", () => {
    const nothing = { opposite: [], doubles: [], axes: [], metals: [], metalsUntold: [], handsUntold: [] };
    const every = [0, 1, 2, 3, 4].map((i): [number, number] => [i, i]);
    expect(heldNow(chiral(1), chiral(-1), every)).toEqual({ ...nothing, opposite: [0] });
    expect(heldNow(chiral(1), chiral(-1), every.filter(([i]) => i !== 1))).toEqual({ ...nothing, opposite: [0] });
    expect(heldNow(moved(chiral(1)), chiral(1), every)).toEqual(nothing);
    // (by the atoms of the one that stays, whichever it is)
    const listed = renumbered(chiral(-1), [4, 3, 2, 1, 0]);
    expect(heldNow(chiral(1), listed, every.map(([i]) => [i, 4 - i])).opposite).toEqual([4]);
    expect(heldNow(listed, chiral(1), every.map(([i]) => [4 - i, i])).opposite).toEqual([0]);
  });

  it("gives the move whose RMSD it says, and changes neither structure", () => {
    const [a, b] = [moved(chiral(1)), chiral(1)];
    const kept = structuredClone([a, b]);
    const by = laid(a, b);
    expect(over(a, b, by)).toBeCloseTo(by.rmsd, 12);
    expect(Math.hypot(...by.move.q)).toBeCloseTo(1, 12);
    expect([a, b]).toEqual(kept);
  });
});

describe("chains laid on each other", () => {
  // Forty made-up residues; and an ideal helix, or two of them end to end, the second hinged about the join.
  const letters = "MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPWGDNC";
  const helix = (n: number, from = 0) => Array.from({ length: n }, (_, k) => onHelix(from + k));
  const hinged = (deg: number) => {
    const at = onHelix(25);
    return helix(40).map((p, k): V => (k <= 25 ? p : (turn(deg, [1, 0, 0])(p.map((v, i) => v - at[i]) as V).map((v, i) => v + at[i]) as V)));
  };

  it("one residue gone: eight pairs, and what the helix says is left", () => {
    // (the second goes on without the missing residue's place, so its last five are one step of the helix behind their partners)
    const [a, b] = [entry([["A", "ACDEFGHIK", helix(9)]]), entry([["A", "ACDFGHIK", helix(8)]])];
    const by = laid(a, b);
    expect(by.chains).toMatchObject({ kind: "protein", ids: ["A", "A"], aligned: 8, identical: 8 });
    expect(by.chains!.all.n).toBe(8);
    // (laid as listed, the last five are a residue's step of the helix off, 3.83 A, and the first three not at all; a best fit leaves less)
    const step = Math.hypot(1.5, 2 * 2.3 * Math.sin((50 * Math.PI) / 180));
    expect(by.chains!.all.rmsd).toBeLessThan(step * Math.sqrt(5 / 8));
    // (that best, found apart from any eigenvector by a plain search over turns)
    expect(by.chains!.all.rmsd).toBeCloseTo(1.926218, 6);
  });

  it("a chain on its own copy, moved: every pair, 0", () => {
    const s = entry([["A", letters, helix(40)]]);
    const by = laid(moved(s), s);
    expect(by.pairs).toHaveLength(40);
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(by.chains!.all.rmsd).toBeLessThan(1e-9);
  });

  it("a hinge: the larger part laid on its like, the rest left out and both numbers said", () => {
    const [a, b] = [entry([["A", letters, hinged(0)]]), entry([["A", letters, hinged(50)]])];
    const by = laid(moved(a), b);
    expect(by.chains!.all.n).toBe(40);
    expect(by.chains!.all.rmsd).toBeGreaterThan(APART);
    expect(by.pairs.length).toBeGreaterThanOrEqual(26);
    expect(by.pairs.length).toBeLessThan(32);
    expect(by.rmsd).toBeLessThan(0.6);
    expect(over(moved(a), b, by)).toBeCloseTo(by.rmsd, 9);
    // (what is kept is within the bound under the fit made of it, what is left out is not)
    const kept = new Set(by.pairs.map(([i]) => i));
    expect(by.rest).toEqual(moved(a).atoms.flatMap((_, i) => (kept.has(i) ? [] : [[i, i]])));
    moved(a).atoms.forEach((p, i) => expect(apart(carried(by.move, p), b.atoms[i]) <= APART).toBe(kept.has(i)));
  });

  it("over the residues chosen, none left out", () => {
    const [a, b] = [entry([["A", letters, hinged(0)]]), entry([["A", letters, hinged(50)]])];
    const by = laid(a, b, [30, 31, 32, 33, 34, 35]);
    expect(by.pairs.map(([, j]) => j)).toEqual([30, 31, 32, 33, 34, 35]);
    expect(by.chains!.over).toBe("backbone");
    expect(by.rmsd).toBeLessThan(1e-9);
    // (chosen on both sides of the hinge: far off, and still every one)
    const both = laid(a, b, [2, 5, 8, 11, 14, 17, 20, 23, 30, 31]);
    expect(both.pairs).toHaveLength(10);
    expect(both.pairs.some(([i, j]) => apart(carried(both.move, a.atoms[i]), b.atoms[j]) > APART)).toBe(true);
  });

  it("over side chains' atoms, where they are what is chosen and the residues are alike: each by its name", () => {
    // (each residue an alpha carbon and two atoms of its side chain; the first entry's lists them the other way round, and its backbone lies elsewhere)
    const site = (order: [string, V][][], letters: string) => {
      const s = entry([["A", letters, helix(4)]]);
      const bp = s.biopolymer!;
      const atoms = [...s.atoms];
      order.forEach((side, r) => side.forEach(([name, [x, y, z]]) => {
        atoms.push({ el: "C", x, y, z });
        bp.names.push(name);
        bp.residueOf.push(r);
      }));
      return { ...s, atoms };
    };
    const side: [string, V][][] = [[["CB", [5, 0, 0]], ["CG", [6, 1, 0]]], [["CB", [0, 5, 2]], ["CG", [0, 6, 3]]]];
    const a = moved(site(side.map((x) => x.slice().reverse()), "HWCY"), (p) => (Math.hypot(p[0], p[1]) > 4 ? p : [p[0], p[1], 1.3 * p[2]]));
    const b = site(side, "HWCY");
    const by = laid(a, b, [4, 5, 6, 7]);
    expect(by.pairs).toEqual([[5, 4], [4, 5], [7, 6], [6, 7]]);
    expect(by.chains!.over).toBe("chosen");
    expect(by.rmsd).toBeLessThan(1e-9);
    // (a residue that is another in the first: by the backbone, and two residues are too few for that)
    expect(superposed(site(side, "HFCY"), b, [4, 5, 6, 7])).toEqual({ none: "too few chosen" });
  });

  it("no three pairs that come near at once: none is left out, and that is said", () => {
    // (four residues, two and two, with what lies between them missing: 20 A apart in the one, 60 in the other)
    const chain = (gap: number) => entry([["A", "WCHM", [[0, 0, 0], [3.8, 0, 0], [3.8, gap, 0], [3.8, gap, 3.8]]]]);
    const by = laid(chain(20), chain(60));
    expect(by.pairs).toHaveLength(4);
    expect(by.chains!.far).toBe(0);
    expect(by.rmsd).toBe(by.chains!.all.rmsd);
  });

  it("two shapes that have no more in common than any two have by chance: over every pair, and how few come near is said", () => {
    const [a, b] = [walk(60, numbers(3)), walk(60, numbers(4))].map((places) => entry([["A", letters + letters.slice(0, 20), places]]));
    const by = laid(a, b);
    expect(by.pairs).toHaveLength(60);
    expect(by.rmsd).toBe(by.chains!.all.rmsd);
    expect(by.chains!.far).toBeGreaterThanOrEqual(4);
    expect(by.chains!.far).toBeLessThanOrEqual(10);
  });

  it("a loose tail that stands elsewhere: the part that keeps its shape, all of it, and no pair of the tail that is far", () => {
    // (forty residues of a helix, and thirty in a straight line that goes another way in each)
    const tailed = (way: V) => entry([["A", letters + letters.slice(0, 30), [...helix(40), ...Array.from({ length: 30 }, (_, k): V => way.map((v, i) => onHelix(39)[i] + 3.6 * (k + 1) * v) as V)]]]);
    const [a, b] = [tailed([1, 0, 0]), tailed([-0.6, 0, -0.8])];
    const by = laid(moved(a), b);
    expect(by.chains!.all).toMatchObject({ n: 70 });
    expect(by.chains!.all.rmsd).toBeGreaterThan(10);
    expect(by.pairs.slice(0, 40)).toEqual(Array.from({ length: 40 }, (_, k) => [k, k]));
    expect(by.pairs.length).toBeLessThan(43);
    expect(by.rmsd).toBeLessThan(0.3);
    expect(by.chains!.far).toBeUndefined();
  });

  it("two parts as large, one turned right round on the other: one of them laid on its like", () => {
    const at = onHelix(20);
    const bent = (deg: number) => entry([["A", letters, helix(40).map((p, k): V => (k <= 20 ? p : (turn(deg, [1, 0, 0])(p.map((v, i) => v - at[i]) as V).map((v, i) => v + at[i]) as V)))]]);
    for (const deg of [40, 60, 90, 150]) {
      const by = laid(moved(bent(0)), bent(deg));
      expect(by.pairs.length).toBeGreaterThanOrEqual(20);
      expect(by.rmsd).toBeLessThan(0.7);
    }
  });

  it("chains alike: the one of the same name; where none has it, the one that lies nearest", () => {
    // (two chains of one sequence, the second's helix stretched a little)
    const pair = (ids: [string, string], swapped = false) => {
      const shapes = [helix(40), helix(40).map(([x, y, z]): V => [x, y, 1.03 * z + 60])];
      return entry(ids.map((id, k): [string, string, V[]] => [id, letters, shapes[swapped ? 1 - k : k]]));
    };
    const ids = (a: Superposed, b: Superposed, on?: number[]) => laid(a, b, on).chains!.ids;
    const chainB = Array.from({ length: 40 }, (_, k) => 40 + k);
    expect(ids(pair(["A", "B"]), pair(["A", "B"]), chainB)).toEqual(["B", "B"]);
    // (by name, though the other lies nearer)
    expect(ids(pair(["A", "B"], true), pair(["A", "B"]), chainB)).toEqual(["B", "B"]);
    expect(ids(pair(["X", "Y"]), pair(["A", "B"]), chainB)).toEqual(["Y", "B"]);
    expect(ids(pair(["X", "Y"], true), pair(["A", "B"]), chainB)).toEqual(["X", "B"]);
  });

  it("several chains chosen: each on its own partner, and all of them count", () => {
    // (a dimer: the second chain beside the first, and stretched a little, so that the two can be told apart)
    const dimer = (ids: [string, string], swapped = false) => {
      const shapes = [helix(40), helix(40).map(([x, y, z]): V => [x + 15, y, 1.03 * z])];
      return entry(ids.map((id, k): [string, string, V[]] => [id, letters, shapes[swapped ? 1 - k : k]]));
    };
    const all = Array.from({ length: 80 }, (_, k) => k);
    const same = laid(moved(dimer(["A", "B"])), dimer(["A", "B"]), all);
    expect(same.chains).toMatchObject({ ids: ["A, B", "A, B"], aligned: 80, identical: 80, all: { n: 80 } });
    expect(same.pairs).toHaveLength(80);
    expect(same.rmsd).toBeLessThan(1e-9);
    const crossed = laid(moved(dimer(["X", "Y"], true)), dimer(["A", "B"]), all);
    expect(crossed.chains!.ids).toEqual(["Y, X", "A, B"]);
    expect(crossed.rmsd).toBeLessThan(1e-9);
    // (on one chain alone, one of the two has a partner: it is taken once)
    const alone = laid(moved(entry([["X", letters, helix(40)]])), dimer(["A", "B"]), all);
    expect(alone.pairs).toHaveLength(40);
    expect(alone.chains!.ids).toEqual(["X", "A"]);
  });

  it("three chains alike, listed in another order: each on the one that stands where it does", () => {
    const at: V[] = [[0, 0, 0], [15, 0, 0], [0, 32, 0]];
    const trimer = (order: number[], ids: string[]) => entry(order.map((k, i): [string, string, V[]] => [ids[i], letters, helix(40).map((p) => p.map((v, x) => v + at[k][x]) as V)]));
    const all = Array.from({ length: 120 }, (_, k) => k);
    for (const [order, ids] of [[[0, 1, 2], "X, Y, Z"], [[2, 1, 0], "Z, Y, X"], [[1, 2, 0], "Z, X, Y"], [[0, 2, 1], "X, Z, Y"]] as const) {
      const by = laid(moved(trimer([...order], ["X", "Y", "Z"])), trimer([0, 1, 2], ["A", "B", "C"]), all);
      expect(by.chains!.ids).toEqual([ids, "A, B, C"]);
      expect(by.rmsd).toBeLessThan(1e-9);
    }
  });

  it("sequences too unlike: refused", () => {
    const other = "GSDWWPNHHCYTTGGNPDWEHCCMYPQTRNDWGHATTPPN";
    expect(superposed(entry([["A", letters, helix(40)]]), entry([["A", other, helix(40)]]))).toEqual({ none: "sequences unlike" });
  });

  it("an entry's ligand by its own atoms, where they are what is chosen - or what the other structure is", () => {
    const ligand = molecule([...ring().map((p): [string, V] => ["C", [p[0] + 20, p[1], p[2]]]), ["O", [22.77, 0, 0]]], [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [0, 6, 1]]);
    const s = entry([["A", letters, helix(40)]], [["IPH", ligand]]);
    const by = laid(moved(s), s, [40, 41, 42, 43, 44, 45, 46]);
    expect(by.basis).toBe("same");
    expect(by.pairs).toHaveLength(7);
    expect(by.rmsd).toBeLessThan(1e-9);
    const alone = laid(moved(ligand), s);
    expect(alone.pairs.map(([, j]) => j).sort((x, y) => x - y)).toEqual([40, 41, 42, 43, 44, 45, 46]);
    // (with a residue: neither what a ligand goes by nor what a chain does)
    expect(superposed(moved(s), s, [40, 41, 42, 20])).toEqual({ none: "ligand and residues" });
  });

  it("residues chosen that the other chain does not have: refused for that", () => {
    const [a, b] = [entry([["A", letters.slice(0, 20) + letters.slice(30), helix(40).filter((_, k) => k < 20 || k >= 30)]]), entry([["A", letters, helix(40)]])];
    expect(superposed(a, b, [22, 23, 24, 25])).toEqual({ none: "not in the other" });
    expect(superposed(a, b, [16, 17])).toEqual({ none: "too few chosen" });
    // (of those chosen, the three it has)
    expect(laid(a, b, [17, 18, 19, 20, 21]).pairs).toEqual([[17, 17], [18, 18], [19, 19]]);
  });

  it("a peptide on the same from a file that says nothing of chains, by its bonds; and one too short for its backbone", () => {
    // (each residue N, CA, C and O, an alanine's with its CB, the next N on the C: made-up places, no two atoms in one)
    const peptide = (word: string): Superposed => {
      const s = entry([["A", word, helix(word.length)]]);
      const bp = s.biopolymer!;
      const atoms = [...s.atoms];
      const bonds: { a1: number; a2: number; order: number }[] = [];
      let before = -1;
      [...word].forEach((letter, r) => {
        const { x, y, z } = s.atoms[r];
        const add = (name: string, on: number, dx: number, dy: number, dz: number) => {
          atoms.push({ el: name[0], x: x + dx, y: y + dy, z: z + dz });
          bp.names.push(name);
          bp.residueOf.push(r);
          bonds.push({ a1: on, a2: atoms.length - 1, order: 1 });
          return atoms.length - 1;
        };
        const n = add("N", r, -1.2, 0.3, -0.7);
        if (before >= 0) bonds.push({ a1: before, a2: n, order: 1 });
        const c = add("C", r, 0.4, 1.1, 0.9);
        add("O", c, 1.1, 1.3, 1.2);
        if (letter === "A") add("CB", r, 0.9, -1, 0.2);
        before = c;
      });
      return { ...s, atoms, bonds, bondOrders: "unknown" };
    };
    const [known, unsaid] = [peptide("GAGGAG"), { ...peptide("GAGGAG"), biopolymer: undefined }];
    for (const [one, two] of [[known, unsaid], [unsaid, known]]) {
      const by = laid(moved(one), two);
      expect([by.basis, by.pairs.length, by.rmsd < 1e-9]).toEqual(["same", 26, true]);
    }
    const two = laid(moved(peptide("GA")), peptide("GA"));
    expect([two.basis, two.pairs.length, two.rmsd < 1e-9]).toEqual(["same", 9, true]);
    // (an alanine of the other hand - its CB on one side of N, CA and C, or on the other -: named, and named again of the pairs, among all that is bonded)
    const handed = (s: Superposed, hand: 1 | -1): Superposed => {
      const [ca, cb] = [s.atoms[1], known.biopolymer!.names.indexOf("CB")];
      const at = { el: "C", x: ca.x + hand * 0.8, y: ca.y + hand * 0.62, z: ca.z - hand * 1.11 };
      return { ...s, atoms: s.atoms.map((a, k) => (k === cb ? at : a)) };
    };
    for (const [one, other] of [[known, unsaid], [unsaid, known]]) {
      const [a, b] = [handed(one, 1), handed(other, -1)];
      const by = laid(a, b);
      expect([by.basis, by.opposite]).toEqual(["same", [1]]);
      expect(heldNow(a, b, by.pairs).opposite).toEqual([1]);
    }
    // (what a small molecule has in common with a stretch of a chain is not what it is laid on)
    const small = molecule([["N", [0, 0, 0]], ["C", [1.4, 0, 0]], ["C", [2, 1.4, 0]], ["O", [3.2, 1.6, 0]], ["Cl", [1, 2.8, 0]]], [[0, 1, 1], [1, 2, 1], [2, 3, 2], [2, 4, 1]]);
    expect(superposed(small, known)).toEqual({ none: "too few in common" });
  });
});
