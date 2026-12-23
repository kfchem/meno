import { describe, expect, it } from "vitest";
import { apart, carried } from "./rigidFit";
import { otherWayRound } from "./pairing";
import { entry, molecule, moved, onHelix, ring, turn, type V } from "./superpose.fixtures";
import { APART, fittedWithin, superposed, superposedPairs, type Superposed } from "./superpose";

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

  /** A double bond along z, 1.34 A long, its ends' groups in the plane at 120 degrees: `a1` and `b1` on the side of x, `a2` and `b2` on the other. */
  const alkene = (a1: string, a2: string, b1: string, b2: string, order = 2) =>
    molecule(
      [["C", [0, 0, 0]], ["C", [0, 0, 1.34]], [a1, [1.3, 0, -0.75]], [a2, [-1.3, 0, -0.75]], [b1, [1.3, 0, 2.09]], [b2, [-1.3, 0, 2.09]]],
      [[0, 1, order], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
    );

  it("E on Z: laid, and the double bond that differs is said", () => {
    const [e, z] = [alkene("Br", "C", "C", "Cl"), alkene("Br", "C", "Cl", "C")];
    const by = laid(moved(e), z);
    expect(by.basis).toBe("same");
    expect(by.doubles).toEqual([[0, 1]]);
    expect(by.opposite).toBeUndefined();
    expect(by.rmsd).toBeGreaterThan(0.5);
    expect(laid(moved(z), z).doubles).toBeUndefined();
    // (with a hydrogen in place of a group: but-2-ene's two)
    expect(laid(moved(alkene("C", "H", "H", "C")), alkene("C", "H", "C", "H")).doubles).toEqual([[0, 1]]);
  });

  it("no double bond is said to differ where an end holds two groups alike, or the bond is single", () => {
    const [a, b] = [alkene("C", "C", "Br", "Cl"), alkene("C", "C", "Cl", "Br")];
    expect(laid(moved(a), b).doubles).toBeUndefined();
    expect(otherWayRound(a, b, [0, 1, 2, 3].map((i) => [i, i] as const).concat([[4, 5], [5, 4]] as const)).doubles).toEqual([]);
    expect(laid(moved(alkene("Br", "C", "C", "Cl", 1)), alkene("Br", "C", "Cl", "C", 1)).doubles).toBeUndefined();
  });

  it("over the atoms chosen, what differs elsewhere is said too, and the pairs besides them are given", () => {
    const by = laid(moved(alkene("Br", "C", "C", "Cl")), alkene("Br", "C", "Cl", "C"), [0, 1, 2]);
    expect(by.pairs).toEqual([[0, 0], [1, 1], [2, 2]]);
    expect(by.rest).toEqual([[3, 3], [5, 4], [4, 5]]);
    expect(by.doubles).toEqual([[0, 1]]);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("atoms in a line, or fewer than three: refused", () => {
    const line = molecule([["O", [-1.16, 0, 0]], ["C", [0, 0, 0]], ["O", [1.16, 0, 0]]], [[0, 1, 2], [1, 2, 2]]);
    expect(superposed(line, moved(line))).toEqual({ none: "in a line" });
    const m = chiral(1);
    expect(superposedPairs(m, m, [[0, 0]])).toEqual({ none: "in a line" });
    expect(superposedPairs(m, m, [[0, 0], [2, 2]])).toEqual({ none: "in a line" });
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
    // (a residue that is another in the first: by the backbone, which for two residues fixes no turn)
    expect(superposed(site(side, "HFCY"), b, [4, 5, 6, 7])).toEqual({ none: "in a line" });
  });

  it("too few left to fix a turn: every pair", () => {
    const from = [0, 10, 20, 30].map((x) => ({ x, y: x % 20, z: 0 }));
    const to = from.map((p, k) => ({ x: p.x * 3, y: -p.y * 2, z: 9 * k }));
    expect(fittedWithin(from, to).kept).toEqual([0, 1, 2, 3]);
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
  });
});
