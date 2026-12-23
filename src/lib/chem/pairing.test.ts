import { describe, expect, it } from "vitest";
import { boundAlike } from "./pairing";
import { centred, rmsdCentred } from "./rigidFit";
import { butylated, crowded, molecule, moved, renumbered, ring, shuffled, threeOn, turn, type V } from "./superpose.fixtures";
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
      ...(orders ? {} : { ordersUnknown: true }),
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
    const bare = { ...m, bonds: m.bonds.map((b) => ({ ...b, order: 1 })), ordersUnknown: true };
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

  it("takes hydrogens only where one is chosen: ethane staggered on eclipsed", () => {
    // (H 1.09 A from C at tetrahedral angles; C-C 1.53 A)
    const ethane = (twist: number) =>
      molecule(
        [["C", [0, 0, 0]], ["C", [0, 0, 1.53]], ...threeOn([0, 0, 0], [0, 0, 1], 0, 1.09).map((p): [string, V] => ["H", p]), ...threeOn([0, 0, 1.53], [0, 0, -1], twist, 1.09).map((p): [string, V] => ["H", p])],
        [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [1, 5, 1], [1, 6, 1], [1, 7, 1]],
      );
    const [staggered, eclipsed] = [ethane(180), ethane(0)];
    expect(superposed(staggered, eclipsed)).toEqual({ none: "in a line" });
    // (by hand: 60 degrees between them, 30 taken up at each end, so each H is 2 r sin 15 off, r = 1.09 sin 70.53 its distance from the axis)
    const r = 1.09 * (Math.sqrt(8) / 3);
    const by = laid(staggered, eclipsed, [0, 1, 2, 3, 4, 5, 6, 7]);
    expect(by.pairs).toHaveLength(8);
    expect(by.rmsd).toBeCloseTo(Math.sqrt((6 * (2 * r * Math.sin(Math.PI / 12)) ** 2) / 8), 6);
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
    expect(superposed(chain, cyclo)).toEqual({ none: "nothing in common" });
  });

  it("methane on water: nothing", () => {
    expect(superposed(molecule([["C", [0, 0, 0]]], []), molecule([["O", [0, 0, 0]]], []))).toEqual({ none: "nothing in common" });
  });
});
