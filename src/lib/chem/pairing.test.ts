import { describe, expect, it } from "vitest";
import { boundAlike } from "./pairing";
import { centred, rmsdCentred } from "./rigidFit";
import { butylated, crowded, molecule, moved, numbers, onDiamond, renumbered, ring, shuffled, threeOn, turn, type V } from "./superpose.fixtures";
import { superposed, superposedPairs, type Superposed, type Superposition } from "./superpose";

const laid = (a: Superposed, b: Superposed, on?: number[]) => {
  const by = superposed(a, b, on);
  if ("none" in by) throw new Error(by.none);
  return by;
};
const partner = (by: Superposition, of: number) => by.pairs.find(([, j]) => j === of)?.[0];

/** para-Xylene, flat, the ring CH `up` moved out of the plane, by 0.3 A. */
const xylene = (up: number, by = 0.3) => {
  const atoms = ring().map((p, k): [string, V] => ["C", k === up ? [p[0], p[1], by] : p]);
  atoms.push(["C", [2.907, 0, 0]], ["C", [-2.907, 0, 0]]);
  return molecule(atoms, [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [0, 6, 1], [3, 7, 1]]);
};

/** An isopropyl on a bent arm - O, N, then its CH - its two methyls turned to `a` and `b` degrees about the bond that holds it: the hydrogen, not drawn, at the third place. */
const isopropyl = (a: number, b: number) => {
  const at = (deg: number): V => {
    const [p] = threeOn([0, 0, 0], [0, 0, -1], deg);
    return p;
  };
  return molecule(
    [["O", [1.3, 0, -2]], ["C", [0, 0, -1.5]], ["C", [0, 0, 0]], ["C", at(a)], ["C", at(b)]],
    [[0, 1, 1], [1, 2, 1], [2, 3, 1], [2, 4, 1]],
  );
};

/** Acetate's or acetic acid's two O - each its element, place, charge and the order of its bond - on a flat carbon. */
const acid = (o1: [number, number], o2: [number, number], h = false): Superposed => {
  const s = molecule(
    [["C", [0, 0, 0]], ["C", [1.5, 0, 0]], ["O", [2.12, 1.07, 0], o1[1]], ["O", [2.12, -1.2, 0], o2[1]], ["H", [-0.4, 1, 0]]],
    [[0, 1, 1], [1, 2, o1[0]], [1, 3, o2[0]], [0, 4, 1]],
  );
  return h ? { atoms: [...s.atoms, { el: "H", x: 3.1, y: -1.2, z: 0 }], bonds: [...s.bonds, { a1: 3, a2: 5, order: 1 }] } : s;
};

/** A place in the plane z = `z`, `r` from the origin at `deg` degrees. */
const polar = (r: number, deg: number, z = 0): V => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180), z];

/** A chain of atoms bonded one to the next - an acetylacetonate's O, C, C, C, O - its bonds single and double by turns, the first `first`. */
const alternating = (n: number, first: 1 | 2, from = 0) => Array.from({ length: n - 1 }, (_, k): [number, number, number] => [from + k, from + k + 1, k % 2 ? 3 - first : first]);

/** A chelate's atoms, in a plane with the metal at the origin: the chain from one donor to the other, and what is on it - each on the chain's k-th atom. */
const LIGANDS: Record<string, { chain: [string, V][]; on: [number, V][] }> = {
  acetylacetonate: { chain: [["O", polar(2, 46)], ["C", polar(2.95, 25)], ["C", polar(3.35, 0)], ["C", polar(2.95, -25)], ["O", polar(2, -46)]], on: [[1, polar(4.35, 34)], [3, polar(4.35, -34)]] },
  acetate: { chain: [["O", polar(2.1, 31)], ["C", polar(2.5, 0)], ["O", polar(2.1, -31)]], on: [[1, polar(4, 0)]] },
  amidinate: { chain: [["N", polar(2.1, 31)], ["C", polar(2.55, 0)], ["N", polar(2.1, -31)]], on: [[1, polar(4.05, 0)], [0, polar(3.2, 55)], [2, polar(3.2, -55)]] },
  diketiminate: { chain: [["N", polar(2, 46)], ["C", polar(2.95, 25)], ["C", polar(3.35, 0)], ["C", polar(2.95, -25)], ["N", polar(2, -46)]], on: [[1, polar(4.35, 34)], [3, polar(4.35, -34)], [0, polar(2.95, 72)], [4, polar(2.95, -72)]] },
};

/** A complex of rhodium with one of `LIGANDS`, its first bond drawn of order `first`, and across from its donors `x` and `y`. */
const chelated = (ligand: string, first: 1 | 2, x = "C", y = "P"): Superposed => {
  const { chain, on } = LIGANDS[ligand];
  const last = chain.length;
  return molecule(
    [["Rh", [0, 0, 0]], ...chain, ...on.map(([, at]): [string, V] => ["C", at]), [x, polar(1.85, 135)], [y, polar(2.25, -135)]],
    [[0, 1, 1], [0, last, 1], ...alternating(last, first, 1), ...on.map(([k], i): [number, number, number] => [k + 1, last + 1 + i, 1]), [0, last + on.length + 1, 1], [0, last + on.length + 2, 1]],
  );
};
const itself = (by: Superposition) => by.pairs.every(([i, j]) => i === j);

describe("one constitution, however its double bonds are drawn", () => {
  it.each(Object.keys(LIGANDS))("lays a chelate - %s - on itself with its double bonds drawn from the other donor", (ligand) => {
    // (one set of places: atom for atom at nought; turned over, its two other ligands would change places, and nothing would be near)
    const by = laid(moved(chelated(ligand, 1)), chelated(ligand, 2));
    expect(by.basis).toBe("same");
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(itself(by)).toBe(true);
    expect(by.pairs).toHaveLength(chelated(ligand, 1).atoms.length);
  });

  it("and without a metal: an acetylacetonate, a tropolonate and a cyanine with one end bent aside", () => {
    // (the end bent out of the plane says which end is which; the charge is drawn on the one or on the other)
    const chain = (els: string[], charges: [number, number], first: 1 | 2): Superposed =>
      molecule(els.map((el, k): [string, V, number?] => [el, [1.25 * k, k % 2 ? 0.7 : 0, k ? 0 : 0.8], k === 0 ? charges[0] : k === els.length - 1 ? charges[1] : 0]), alternating(els.length, first));
    const tropolonate = (first: 1 | 2): Superposed => {
      const r = 1.4 / (2 * Math.sin(Math.PI / 7));
      const ringed = Array.from({ length: 7 }, (_, k): [string, V] => ["C", polar(r, 360 / 7 * (k + 0.5))]);
      return molecule(
        [["O", polar(r + 1.25, 360 / 14, 0.8), first === 1 ? -1 : 0], ...ringed, ["O", polar(r + 1.25, -360 / 14), first === 1 ? 0 : -1]],
        [...alternating(9, first), [1, 7, 1]],
      );
    };
    const pairsOf: [Superposed, Superposed][] = [
      [chain(["O", "C", "C", "C", "O"], [-1, 0], 1), chain(["O", "C", "C", "C", "O"], [0, -1], 2)],
      [tropolonate(1), tropolonate(2)],
      [chain(["N", "C", "C", "C", "C", "C", "N"], [0, 1], 1), chain(["N", "C", "C", "C", "C", "C", "N"], [1, 0], 2)],
    ];
    for (const [one, other] of pairsOf) {
      const by = laid(moved(one), other);
      expect(by.basis).toBe("same");
      expect(by.rmsd).toBeLessThan(1e-9);
      expect(itself(by)).toBe(true);
    }
  });

  it("of ways as near as each other, takes the one that lays double bonds on double bonds", () => {
    // (a flat acetylacetonate is as near turned over: its charged O goes on the charged one)
    const flat = (first: 1 | 2): Superposed => {
      const { chain, on } = LIGANDS.acetylacetonate;
      return molecule([...chain.map(([el, p], k): [string, V, number?] => [el, p, k === (first === 1 ? 0 : 4) ? -1 : 0]), ...on.map(([, p]): [string, V] => ["C", p])], [...alternating(5, first), [1, 5, 1], [3, 6, 1]]);
    };
    expect(partner(laid(flat(1), flat(2)), 4)).toBe(0);
    expect(partner(laid(flat(1), flat(1)), 4)).toBe(4);
    expect(laid(flat(1), flat(2)).rmsd).toBeLessThan(1e-9);
  });

  it("is told by hydrogens: an amide and its imidic acid, benzene and cyclohexane without theirs", () => {
    // (formamide's H-N-C(=O)-H and H-O-C(=N)-H: one hydrogen of the N's on the O)
    const places: V[] = [[0, 0, 0], [1.2, 0.2, 0], [-0.7, 1.1, 0], [-0.5, -1, 0], [-1.7, 1.1, 0], [-0.3, 2, 0], [1.6, 1, 0]];
    const formamide = molecule([0, 1, 2, 3, 4, 5].map((k) => [["C", "O", "N", "H", "H", "H"][k], places[k]]), [[0, 1, 2], [0, 2, 1], [0, 3, 1], [2, 4, 1], [2, 5, 1]]);
    const imidic = molecule([0, 1, 2, 3, 4, 6].map((k, i) => [["C", "O", "N", "H", "H", "H"][i], places[k]]), [[0, 1, 1], [0, 2, 2], [0, 3, 1], [2, 4, 1], [1, 5, 1]]);
    expect(boundAlike(formamide, formamide)?.basis).toBe("same");
    expect(boundAlike(formamide, imidic)?.basis).not.toBe("same");
    const sixRing = (orders: number[]) => molecule(ring().map((p) => ["C", p]), orders.map((o, k): [number, number, number] => [k, (k + 1) % 6, o]));
    expect(superposed(sixRing([1, 2, 1, 2, 1, 2]), sixRing([1, 1, 1, 1, 1, 1]))).toEqual({ none: "too few in common" });
    expect(laid(sixRing([1, 2, 1, 2, 1, 2]), sixRing([2, 1, 2, 1, 2, 1])).basis).toBe("same");
  });

  it("is told by the charge of the whole, and without hydrogens by how many double bonds there are", () => {
    const iron = (charge: number) => molecule([["Fe", [0, 0, 0], charge], ["Cl", [2.2, 0, 0]], ["Cl", [0, 2.2, 0]], ["N", [0, 0, 2.1]], ["H", [0.9, 0, 2.4]], ["H", [-0.5, 0.8, 2.4]], ["H", [-0.5, -0.8, 2.4]]], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [3, 4, 1], [3, 5, 1], [3, 6, 1]]);
    expect(laid(iron(0), iron(0)).basis).toBe("same");
    expect(laid(iron(1), iron(0)).basis).toBe("shared");
    // (an azo compound and a hydrazine, no hydrogen in either file: the N's cannot say theirs)
    const nitrogens = (order: number) => molecule([["C", [0, 0, 0]], ["N", [1.2, 0.7, 0]], ["N", [2.4, 0, 0]], ["C", [3.6, 0.7, 0]]], [[0, 1, 1], [1, 2, order], [2, 3, 1]]);
    expect(boundAlike(nitrogens(2), nitrogens(2))?.basis).toBe("same");
    expect(boundAlike(nitrogens(2), nitrogens(1))?.basis).not.toBe("same");
  });

  it("hydrogens that one file does not have do not count: an acid, an amine beside it, a phosphonic acid, on the same without theirs", () => {
    const bare = (s: Superposed): Superposed => {
      const kept = s.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
      return { atoms: kept.map((i) => s.atoms[i]), bonds: s.bonds.flatMap((b) => (kept.includes(b.a1) && kept.includes(b.a2) ? [{ ...b, a1: kept.indexOf(b.a1), a2: kept.indexOf(b.a2) }] : [])) };
    };
    const acetic = acid([2, 0], [1, 0], true);
    const glycine = { atoms: [...acetic.atoms, { el: "N", x: -0.6, y: -0.8, z: 1.1 }, { el: "H", x: -0.2, y: -1.7, z: 1.1 }, { el: "H", x: -1.6, y: -0.9, z: 1 }], bonds: [...acetic.bonds, { a1: 0, a2: 6, order: 1 }, { a1: 6, a2: 7, order: 1 }, { a1: 6, a2: 8, order: 1 }] };
    const phosphonic = molecule(
      [["P", [0, 0, 0]], ["O", [0, 0, 1.48]], ["O", [1.5, 0, -0.5]], ["O", [-0.7, 1.3, -0.5]], ["C", [-0.8, -1.4, -0.6]], ["H", [2.1, 0.7, -0.2]], ["H", [-1.6, 1.3, -0.2]]],
      [[0, 1, 2], [0, 2, 1], [0, 3, 1], [0, 4, 1], [2, 5, 1], [3, 6, 1]],
    );
    // (the methyl's own three, which one file gives one of: the carbons' are asked, as their valence leaves them)
    const unsaid = (s: Superposed): Superposed => ({ ...bare(s), bonds: bare(s).bonds.map((b) => ({ ...b, order: 1 })), bondOrders: "unknown" });
    for (const whole of [acetic, glycine, phosphonic])
      for (const [one, two] of [[whole, bare(whole)], [bare(whole), whole], [whole, unsaid(whole)], [unsaid(whole), whole]]) {
        const by = laid(moved(one), two);
        expect([by.basis, by.pairs.length, by.rmsd < 1e-9]).toEqual(["same", bare(whole).atoms.length, true]);
      }
  });

  it("two tautomers have one skeleton, all of it paired, and are not said to be the same: 2-pyridone and 2-hydroxypyridine", () => {
    // (the ring's N first and its C2 second; the hydrogen on the N in the one, on the O in the other)
    const out = (k: number, r: number) => polar(r, 60 * k);
    const pyridine = (keto: boolean, h = true, charge = 0): Superposed =>
      molecule(
        [["N", polar(1.39, 0)], ...[1, 2, 3, 4, 5].map((k): [string, V] => ["C", polar(1.39, 60 * k)]), ["O", out(1, 2.65), charge], ...[2, 3, 4, 5].map((k): [string, V] => ["H", out(k, 2.47)]), ...(h ? [["H", keto ? polar(2.4, 0) : polar(3.1, 45)] as [string, V]] : [])],
        [[0, 1, keto ? 1 : 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [1, 6, keto ? 2 : 1], ...[2, 3, 4, 5].map((k): [number, number, number] => [k, k + 5, 1]), ...(h ? [[keto ? 0 : 6, 11, 1] as [number, number, number]] : [])],
      );
    for (const keto of [true, false]) {
      const by = laid(moved(pyridine(keto)), pyridine(!keto));
      expect([by.basis, by.pairs.length, itself(by), by.rmsd < 1e-9]).toEqual(["skeleton", 7, true, true]);
      expect(laid(pyridine(keto), pyridine(keto)).basis).toBe("same");
    }
    // (an azo compound and its hydrazine: two hydrogens more, no tautomer)
    const nitrogens = (order: number) => molecule([["C", [0, 0, 0]], ["N", [1.2, 0.7, 0]], ["N", [2.4, 0, 0]], ["C", [3.6, 0.7, 0]], ["H", [-0.9, 0.6, 0]]], [[0, 1, 1], [1, 2, order], [2, 3, 1], [0, 4, 1]]);
    expect(boundAlike(nitrogens(2), nitrogens(1))?.basis).not.toBe("skeleton");
    // (its anion has a hydrogen less: another compound too)
    const anion = superposed(pyridine(true), pyridine(false, false, -1));
    expect("basis" in anion && anion.basis).not.toBe("skeleton");
  });

  it("without hydrogens, an acid's two O go either way round", () => {
    // (one of the O bent aside, the double bond drawn at the one or the other)
    const carboxyl = (first: 1 | 2) => molecule([["C", [0, 0, 0]], ["C", [1.5, 0, 0]], ["O", [2.12, 1.07, 0.5]], ["O", [2.12, -1.2, 0]]], [[0, 1, 1], [1, 2, first], [1, 3, 3 - first]]);
    const by = laid(moved(carboxyl(1)), carboxyl(2));
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(itself(by)).toBe(true);
  });

  it("knows an oxide of S, P or Se drawn S=O as the one drawn S(+)-O(-), whole and in a part", () => {
    const oxide = (el: string, apart: boolean, more: [string, V][] = []): Superposed =>
      molecule(
        [[el, [0, 0, 0.4], apart ? 1 : 0], ["O", [0, 1.48, 0], apart ? -1 : 0], ["C", [1.4, -0.7, -0.2]], ["C", [-1.4, -0.7, -0.2]], ...(el === "P" ? [["C", [0, 0, 2.2]] as [string, V]] : []), ...more],
        [[0, 1, apart ? 1 : 2], [0, 2, 1], [0, 3, 1], ...(el === "P" ? [[0, 4, 1] as [number, number, number]] : []), ...more.map((_, k): [number, number, number] => [3, (el === "P" ? 5 : 4) + k, 1])],
      );
    for (const el of ["S", "P", "Se"]) {
      const whole = laid(moved(oxide(el, false)), oxide(el, true));
      expect([whole.basis, whole.pairs.length, whole.rmsd < 1e-9]).toEqual(["same", el === "P" ? 5 : 4, true]);
      const part = laid(moved(oxide(el, false)), oxide(el, true, [["C", [-2.6, 0.2, 0]]]));
      expect([part.basis, part.pairs.length, part.rmsd < 1e-9]).toEqual(["shared", el === "P" ? 5 : 4, true]);
    }
  });
});

describe("one constitution's atoms paired", () => {
  it("finds a molecule on its own copy, turned, shifted and listed in another order", () => {
    const m = butylated([0, 2], (k) => 20 * k);
    const order = shuffled(m.atoms.length);
    const by = laid(moved(renumbered(m, order)), m);
    expect(by.basis).toBe("same");
    expect(by.searched).toBe(true);
    expect(by.pairs).toHaveLength(14);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("turns a ring over where that lies nearer: para-xylene with one CH above the plane, on the same with its like across below", () => {
    // (a half turn about the methyls' line takes the one to the other; atom for atom they do not lie on each other)
    const [a, b] = [xylene(1), xylene(5, -0.3)];
    const asListed = superposedPairs(a, b, a.atoms.map((_, i) => [i, i]));
    expect("none" in asListed ? 0 : asListed.rmsd).toBeGreaterThan(0.1);
    const by = laid(a, b);
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(partner(by, 5)).toBe(1);
  });

  it("turns a tert-butyl's methyls round, and a phenyl over", () => {
    const by = laid(butylated([0, 2], (k) => (k ? 120 : 240)), butylated([0, 2], () => 0));
    expect(by.rmsd).toBeLessThan(1e-9);
    // (the first's methyls, turned by 240 degrees: the second stands where the first stood)
    expect([7, 8, 9].map((k) => partner(by, k))).toEqual([8, 9, 7]);
  });

  it("takes a carboxylate's two O either way round, whichever its file draws double", () => {
    const by = laid(acid([2, 0], [1, -1]), acid([1, -1], [2, 0]));
    expect(by.basis).toBe("same");
    expect(by.pairs).toHaveLength(4);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("takes a carboxylate as flat however steep a pyramid its file makes of it", () => {
    // (its two O up out of the plane of the rest, on either side of it: each O's partner is the one it lies on, not the one the pyramid would ask for)
    const steep = (up: number, orders: boolean): Superposed => ({
      ...molecule([["C", [0, 0, 0]], ["C", [1.5, 0, 0]], ["O", [2, 1, up], -1], ["O", [2, -1, up]], ["N", [-0.6, 1.3, 0]]], [[0, 1, 1], [1, 2, 1], [1, 3, orders ? 2 : 1], [0, 4, 1]]),
      ...(orders ? {} : { bondOrders: "unknown" }),
    });
    for (const orders of [true, false]) {
      const by = laid(steep(0.7, orders), steep(-0.7, orders));
      expect([partner(by, 2), partner(by, 3)]).toEqual([2, 3]);
      expect(by.opposite).toBeUndefined();
    }
  });

  it("keeps an acid's C=O and OH apart where the hydrogen says which is which", () => {
    const flip = turn(180, [1, 0, 0]);
    const m = acid([2, 0], [1, 0], true);
    const by = laid(moved(m, flip), m);
    expect(partner(by, 2)).toBe(2);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("does not exchange an isopropyl's methyls to come nearer: they go round their carbon one way", () => {
    const by = laid(isopropyl(0, 240), isopropyl(0, 120));
    expect(by.basis).toBe("same");
    expect(by.opposite).toBeUndefined();
    // (the first's methyls run 240, 0 (360) where the second's run 0, 120)
    expect([partner(by, 3), partner(by, 4)]).toEqual([4, 3]);
    expect(by.rmsd).toBeGreaterThan(0.2);
  });

  it("compares a structure without bond orders by elements and bonds alone", () => {
    const m = xylene(1);
    const bare = { ...m, bonds: m.bonds.map((b) => ({ ...b, order: 1 })), bondOrders: "unknown" };
    const by = laid(moved(bare), m);
    expect(by.basis).toBe("same");
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("tells bond orders apart where both files have them", () => {
    const three = (order: number) => molecule([["C", [0, 0, 0]], ["C", [1.4, 0, 0]], ["C", [2.1, 1.2, 0]], ["O", [3.5, 1.2, 0]]], [[0, 1, order], [1, 2, 1], [2, 3, 1]]);
    expect(boundAlike(three(1), three(1))?.basis).toBe("same");
    expect(boundAlike(three(1), three(2))?.pairs.length).toBe(3);
  });

  it("past the ways it tries, says so, and still finds a copy", () => {
    const m = butylated([0, 1, 2, 3, 4, 5], (k) => 17 * k);
    const by = laid(moved(renumbered(m, shuffled(m.atoms.length))), m);
    expect(by.searched).toBe(false);
    expect(by.pairs).toHaveLength(30);
    expect(by.rmsd).toBeLessThan(1e-6);
  });

  it("past the ways it tries, still comes here as near as any way there is", () => {
    // Hexakis(trimethylsilyl)disilane, every group turned its own way: all its 2 x 3^2 x 3^6 ways gone through here.
    const [a, b] = [crowded([90, 165, 10, 30, 45, 200, 345, 190]), crowded([285, 150, 250, 60, 325, 215, 15, 320])];
    const flat = (s: Superposed, order: number[]) => order.flatMap((i) => [s.atoms[i].x, s.atoms[i].y, s.atoms[i].z]);
    const mine = centred(flat(a, a.atoms.map((_, i) => i)));
    let least = Infinity;
    for (let way = 0; way < 2 * 9 * 729; way++) {
      const partner = a.atoms.map(() => 0);
      let rest = Math.floor(way / 18);
      for (const c of [0, 1]) {
        const on = way % 2 ? 1 - c : c;
        partner[c] = on;
        for (let m = 0; m < 3; m++, rest = Math.floor(rest / 3)) {
          const arm = (m + Math.floor(way / (c ? 6 : 2))) % 3;
          partner[2 + 12 * c + m] = 2 + 12 * on + arm;
          for (let q = 0; q < 3; q++) partner[5 + 12 * c + 3 * m + q] = 5 + 12 * on + 3 * arm + ((q + rest) % 3);
        }
      }
      least = Math.min(least, rmsdCentred(mine, centred(flat(b, partner))));
    }
    const by = laid(moved(renumbered(a, shuffled(26))), b);
    expect(by.searched).toBe(false);
    expect(by.rmsd).toBeCloseTo(least, 6);
  });

  it("takes hydrogens where one is chosen, or where nothing else fixes the turn: ethane staggered on eclipsed", () => {
    // (H 1.09 A from C at tetrahedral angles; C-C 1.53 A)
    const ethane = (twist: number) =>
      molecule(
        [["C", [0, 0, 0]], ["C", [0, 0, 1.53]], ...threeOn([0, 0, 0], [0, 0, 1], 0, 1.09).map((p): [string, V] => ["H", p]), ...threeOn([0, 0, 1.53], [0, 0, -1], twist, 1.09).map((p): [string, V] => ["H", p])],
        [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [1, 5, 1], [1, 6, 1], [1, 7, 1]],
      );
    const [staggered, eclipsed] = [ethane(180), ethane(0)];
    // (by hand: 60 degrees between them, 30 taken up at each end, so each H is 2 r sin 15 off, r = 1.09 sin 70.53 its distance from the axis)
    const r = 1.09 * (Math.sqrt(8) / 3);
    for (const on of [undefined, [0, 1, 2, 3, 4, 5, 6, 7]]) {
      const by = laid(staggered, eclipsed, on);
      expect(by.pairs).toHaveLength(8);
      expect(by.rmsd).toBeCloseTo(Math.sqrt((6 * (2 * r * Math.sin(Math.PI / 12)) ** 2) / 8), 6);
    }
    expect(superposed(staggered, eclipsed, [0, 1])).toEqual({ none: "too few chosen" });
  });
});

describe("the part two molecules share", () => {
  const toluene = molecule([...ring().map((p): [string, V] => ["C", p]), ["C", [2.907, 0, 0]]], [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [0, 6, 1]]);
  const ethylbenzene = molecule(
    [...ring().map((p): [string, V] => ["C", p]), ["C", [2.907, 0, 0]], ["C", [3.42, 0, 1.44]]],
    [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 2], [4, 5, 1], [5, 0, 2], [0, 6, 1], [6, 7, 1]],
  );

  it("toluene on ethylbenzene: the ring and its first carbon, however each ring is drawn", () => {
    const by = laid(moved(toluene), ethylbenzene);
    expect(by.basis).toBe("shared");
    expect(by.searched).toBe(true);
    expect(by.pairs.map(([, j]) => j).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("of the ways the part lies about as well, takes the one that brings the rest nearest", () => {
    // meta-Fluorotoluene on meta-chlorotoluene: the halogens on one side, not across - listed on the ring's third atom or its fifth, and
    // though a CH a little out of the plane makes the way across the nearer one for the ring.
    const halo = (el: string, on: 2 | 4, off: number, by: number): Superposed => {
      const [x, y] = ring()[on];
      return {
        atoms: [...toluene.atoms.map((a, i) => (i === off ? { ...a, z: by } : a)), { el, x: (x * 2.8) / 1.397, y: (y * 2.8) / 1.397, z: 0 }],
        bonds: [...toluene.bonds, { a1: on, a2: 7, order: 1 }],
      };
    };
    const plain = laid(moved(halo("F", 4, 0, 0)), halo("Cl", 2, 0, 0));
    expect([partner(plain, 2), partner(plain, 4)]).toEqual([4, 2]);
    const bent = laid(halo("F", 2, 1, 0.05), halo("Cl", 2, 5, -0.05));
    expect(bent.pairs).toHaveLength(7);
    expect([partner(bent, 1), partner(bent, 2)]).toEqual([1, 2]);
    expect(bent.rmsd).toBeGreaterThan(0.01);
  });

  it("an isopropyl on a tert-butyl: the two methyls that lie on its own, whichever they are", () => {
    const whole = butylated([0], () => 0);
    for (const gone of [7, 8, 9]) {
      // (the tert-butyl without one methyl)
      const less = { atoms: whole.atoms.filter((_, i) => i !== gone), bonds: whole.bonds.filter((b) => b.a2 !== gone).map((b) => ({ ...b, a2: b.a2 > gone ? b.a2 - 1 : b.a2 })) };
      for (const [a, b] of [[less, whole], [whole, less]]) {
        const by = laid(moved(a), b);
        expect(by.pairs).toHaveLength(9);
        expect(by.rmsd).toBeLessThan(1e-9);
        expect(by.searched).toBe(true);
      }
    }
  });

  it.each(Object.keys(LIGANDS))("a chelate - %s - lies on itself in another complex, wherever its double bonds are drawn", (ligand) => {
    const [one, other] = [chelated(ligand, 1), chelated(ligand, 2, "C", "Cl")];
    const by = laid(moved(one), other);
    expect(by.basis).toBe("shared");
    expect(by.pairs).toHaveLength(one.atoms.length - 1);
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(itself(by)).toBe(true);
  });

  it("a carboxylate's two bonds are a single and a double one as well: acetate on methyl acetate", () => {
    const acetate = acid([2, 0], [1, -1]);
    const ester = { atoms: [...acid([2, 0], [1, 0]).atoms, { el: "C", x: 3.5, y: -1.3, z: 0 }], bonds: [...acid([2, 0], [1, 0]).bonds, { a1: 3, a2: 5, order: 1 }] };
    for (const [a, b] of [[acetate, ester], [ester, acetate]]) {
      const by = laid(moved(a), b);
      expect(by.pairs).toHaveLength(4);
      expect(by.rmsd).toBeLessThan(1e-9);
    }
  });

  it("a carbon with one group in the part and three outside it: toluene on tert-butylbenzene", () => {
    const by = laid(moved(toluene), butylated([0], () => 0));
    expect(by.pairs.map(([, j]) => j).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(by.opposite).toBeUndefined();
  });

  it("finds a crowded part whole: four tert-butyls round a ring in five", () => {
    const by = laid(butylated([0, 1, 2, 3], () => 0), butylated([4, 5, 0, 1, 2], () => 0));
    expect(by.pairs).toHaveLength(22);
    expect(by.rmsd).toBeLessThan(1e-9);
    expect(by.searched).toBe(true);
  });

  it("of an entry's several copies of a molecule, takes the one that lies nearest", () => {
    // (toluene bent in two ways, both in one structure beside a water; the one asked for is like the second)
    const bent = (z: number) => ({ ...toluene, atoms: toluene.atoms.map((a, i) => (i === 6 ? { ...a, z } : a)) });
    const [one, two] = [bent(0.9), moved(bent(0), (p) => [p[0] + 12, p[1], p[2]])];
    const both: Superposed = { atoms: [...one.atoms, ...two.atoms, { el: "O", x: 30, y: 0, z: 0 }], bonds: [...one.bonds, ...two.bonds.map((b) => ({ ...b, a1: b.a1 + 7, a2: b.a2 + 7 }))] };
    const by = laid(toluene, both);
    expect(by.pairs.map(([, j]) => j).sort((x, y) => x - y)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(by.rmsd).toBeLessThan(1e-9);
  });

  it("an alkyne's atoms in a line: found, and refused for the line", () => {
    const alkyne = (n: number) => molecule(Array.from({ length: n }, (_, k): [string, V] => ["C", [1.4 * k, 0, 0]]), Array.from({ length: n - 1 }, (_, k): [number, number, number] => [k, k + 1, k === 1 ? 3 : 1]));
    expect(superposed(alkyne(3), alkyne(4))).toEqual({ none: "in a line" });
  });

  it("keeps a ring's atoms to a ring's: hexane on cyclohexane shares nothing", () => {
    const chain = molecule(ring().map((p) => ["C", p]), [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1]]);
    const cyclo = molecule(ring().map((p) => ["C", p]), [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 0, 1]]);
    expect(superposed(chain, cyclo)).toEqual({ none: "too few in common" });
  });

  it("methane on water: nothing", () => {
    expect(superposed(molecule([["C", [0, 0, 0]]], []), molecule([["O", [0, 0, 0]]], []))).toEqual({ none: "too few in common" });
  });
});

describe("the part two molecules share, whichever of them moves", () => {
  /** A carbon with a carbamoyl group along z, and round the axis at 0, 120 and 240 degrees what is given: nothing, or atoms one on the other. */
  const amide = (...groups: string[][]): Superposed => {
    const atoms: [string, V][] = [["C", [0, 0, 0]], ["C", [0, 0, 1.51]], ["O", [1.05, 0, 2.15]], ["N", [-1.15, 0, 2.2]]];
    const bonds: [number, number, number][] = [[0, 1, 1], [1, 2, 2], [1, 3, 1]];
    const at = threeOn([0, 0, 0], [0, 0, 1], 0);
    groups.forEach((els, k) => els.forEach((el, n) => bonds.push([n ? atoms.length - 1 : 0, atoms.push([el, at[k].map((v) => v * (n + 1) + (n ? 0.3 * n : 0)) as V]) - 1, 1])));
    return molecule(atoms, bonds);
  };

  it("lays a methyl on the CH2 beside another methyl, where that is nearer: lactamide and 2-hydroxy-2-methylbutanamide", () => {
    const [lactamide, longer] = [amide(["O"], ["C"], []), amide(["O"], ["C", "C"], ["C"])];
    for (const [a, b] of [[lactamide, longer], [longer, lactamide]]) {
      const by = laid(moved(a), b);
      expect(by.pairs).toEqual([0, 1, 2, 3, 4, 5].map((i) => [i, i]));
      expect(by.rmsd).toBeLessThan(1e-9);
      expect(by.opposite).toBeUndefined();
      expect(by.searched).toBe(true);
    }
  });

  it("of parts as large, takes one that is not in a line", () => {
    const chain = (places: V[]) => molecule(places.map((p) => ["C", p]), places.slice(1).map((_, k): [number, number, number] => [k, k + 1, 1]));
    const [three, five] = [chain([[0, 0, 0], [1.5, 0, 0], [2, 1.4, 0]]), chain([[-3, 0, 0], [-1.5, 0, 0], [0, 0, 0], [1.5, 0, 0], [2, 1.4, 0]])];
    for (const [a, b, bent] of [[three, five, 1], [five, three, 0]] as const) {
      const by = laid(a, b);
      expect(by.rmsd).toBeLessThan(1e-9);
      expect(by.pairs.map((x) => x[bent]).sort()).toEqual([2, 3, 4]);
    }
  });

  /** Every way the largest connected parts in common of two compounds on a diamond's lattice go onto each other, gone through here one after another: an element on its like, a ring's atom on a ring's, bonds on bonds and none on none. */
  const everyWay = (a: Superposed, b: Superposed): [number, number][][] => {
    const near = (s: Superposed) => {
      const out = s.atoms.map(() => new Set<number>());
      for (const { a1, a2 } of s.bonds) {
        out[a1].add(a2);
        out[a2].add(a1);
      }
      return out;
    };
    // (in a ring: a bond whose ends are still joined without it)
    const rings = (s: Superposed) => {
      const inRing = s.atoms.map(() => false);
      const bonds = new Set<string>();
      for (const cut of s.bonds) {
        const g = near({ ...s, bonds: s.bonds.filter((x) => x !== cut) });
        const seen = new Set([cut.a1]);
        for (const x of seen) for (const y of g[x]) seen.add(y);
        if (seen.has(cut.a2)) [inRing[cut.a1], inRing[cut.a2]] = [!!bonds.add(`${cut.a1} ${cut.a2}`), !!bonds.add(`${cut.a2} ${cut.a1}`)];
      }
      return { inRing, bonds };
    };
    const [na, nb, ra, rb] = [near(a), near(b), rings(a), rings(b)];
    const could = a.atoms.flatMap((x, i) => b.atoms.flatMap((y, j): [number, number][] => (x.el === y.el && ra.inRing[i] === rb.inRing[j] ? [[i, j]] : [])));
    const bound = ([i, j]: [number, number], [k, l]: [number, number]) => (na[i].has(k) && nb[j].has(l) && ra.bonds.has(`${i} ${k}`) === rb.bonds.has(`${j} ${l}`) ? 2 : na[i].has(k) || nb[j].has(l) || i === k || j === l ? 0 : 1);
    let level = new Map(could.map((v) => [v.join(), [v]]));
    for (;;) {
      const next = new Map<string, [number, number][]>();
      for (const set of level.values())
        for (const v of could) {
          const how = set.map((u) => bound(u, v));
          if (how.includes(0) || !how.includes(2)) continue;
          const grown = [...set, v].sort((x, y) => x[0] - y[0]);
          next.set(grown.join(" "), grown);
        }
      if (!next.size) return [...level.values()];
      level = next;
    }
  };

  /** The carbons of `b` whose groups in a pairing go the other way round in `a`: the sign of the volume three of them span, the angles all tetrahedral. */
  const turned = (a: Superposed, b: Superposed, pairs: [number, number][]) => {
    const near = (s: Superposed, k: number) => s.bonds.flatMap(({ a1, a2 }) => (a1 === k ? [a2] : a2 === k ? [a1] : []));
    const way = (s: Superposed, c: number, [p, q, r]: number[]) => {
      const v = [p, q, r].map((k) => [s.atoms[k].x - s.atoms[c].x, s.atoms[k].y - s.atoms[c].y, s.atoms[k].z - s.atoms[c].z]);
      return Math.sign(v[0][0] * (v[1][1] * v[2][2] - v[1][2] * v[2][1]) - v[0][1] * (v[1][0] * v[2][2] - v[1][2] * v[2][0]) + v[0][2] * (v[1][0] * v[2][1] - v[1][1] * v[2][0]));
    };
    const to = new Map(pairs);
    return pairs.flatMap(([i, j]) => {
      const three = near(a, i).filter((k) => to.has(k)).slice(0, 3);
      return a.atoms[i].el === "C" && three.length === 3 && way(a, i, three) !== way(b, j, three.map((k) => to.get(k)!)) ? [j] : [];
    });
  };

  it("is the same and lies the same way, and is the best there is: random pairs, each looked through here in every way", () => {
    const less = (s: Superposed): Superposed => ({ atoms: s.atoms.slice(0, -1), bonds: s.bonds.filter((x) => Math.max(x.a1, x.a2) < s.atoms.length - 1) });
    let shared = 0;
    let named = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const next = numbers(seed);
      const a = onDiamond(next, 4 + (seed % 4));
      // (another; or, one time in four, its own mirror image less an atom)
      const b = seed % 4 === 3 ? less(moved(a, ([x, y, z]) => [-x, y, z])) : onDiamond(next, 4 + ((seed >> 2) % 5));
      const [one, other] = [superposed(moved(a), b), superposed(b, moved(a))];
      if ("none" in one || "none" in other) {
        expect(one).toEqual(other);
        continue;
      }
      expect(other.pairs.map(([j, i]) => [i, j]).sort((x, y) => x[1] - y[1])).toEqual(one.pairs);
      expect(other.rmsd).toBeCloseTo(one.rmsd, 9);
      const to = new Map(other.pairs);
      expect((one.opposite ?? []).map((j) => to.get(j)).sort()).toEqual([...(other.opposite ?? [])].sort());
      expect(one.searched && other.searched).toBe(true);
      const ways = everyWay(a, b).map((pairs) => ({ pairs, turned: turned(a, b, pairs) }));
      expect(one.pairs).toHaveLength(ways[0].pairs.length);
      const fewest = Math.min(...ways.map((w) => w.turned.length));
      expect(one.opposite ?? []).toHaveLength(fewest);
      expect(turned(a, b, one.pairs).sort()).toEqual([...(one.opposite ?? [])].sort());
      const least = Math.min(...ways.filter((w) => w.turned.length === fewest).map((w) => (superposedPairs(a, b, w.pairs) as Superposition).rmsd));
      // (within 0.1 of the least, what is outside the part says which)
      expect(one.rmsd).toBeLessThan(least + 0.1 + 1e-9);
      if (one.basis === "same") expect(one.rmsd).toBeCloseTo(least, 6);
      shared++;
      named += fewest;
    }
    expect(shared).toBeGreaterThan(150);
    expect(named).toBeGreaterThan(5);
  }, 30_000);
});
