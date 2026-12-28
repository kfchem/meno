/**
 * Which of a molecule's equal atoms is which (./atomOrder, ./equalAtoms), on
 * geometries made up for it: a geometry listed in another order is itself
 * again; a record listed as the first is stays so; and of all the ways its
 * atoms can be matched, counted plainly here, none lies nearer.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { rmsd } from "./rigidFit";
import { inOneOrder, orderedAs, type Placed } from "./atomOrder";
import { built, listed, shuffled } from "./atomOrder.fixtures";
import { ARRANGEMENTS, FLEXIBLE, round, standing, turned } from "./geometries.fixtures";
import type { Molecule } from "./molecule";

const own = (n: number) => Array.from({ length: n }, (_, i) => i);
/** `m`'s places, its atoms in `order`. */
const places = (m: Placed, order = own(m.atoms.length)) => order.flatMap((a) => [m.atoms[a].x, m.atoms[a].y, m.atoms[a].z]);
const near = (m: Placed) => m.atoms.map((_, i) => m.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])).sort((a, b) => a - b));

/** Which way round the first three neighbours of each atom of four stand, and of a sulfoxide's sulfur; and which side of each open chain's double bond its lowest neighbours are on: each by a sum of its own, not the module's. */
function standsSo(m: Placed): string {
  const at = (i: number) => [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z];
  const less = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
  const over = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const around = near(m);
  const hands = around.map((ns, c) => {
    if (ns.length !== 4 && !(ns.length === 3 && m.atoms[c].el === "S")) return "";
    const [u, v, w] = ns.map((n) => less(at(n), at(c)));
    return dot(u, over(v, w)) > 0 ? "+" : "-";
  });
  const sides = m.bonds.flatMap(({ a1, a2, order }) => {
    const [x, y] = [around[a1].filter((n) => n !== a2), around[a2].filter((n) => n !== a1)];
    // (not a C=N, whose N turns; one with an oxygen has one end, and no side)
    if (order !== 2 || x.length !== 2 || y.length !== 2) return [];
    const axis = less(at(a2), at(a1));
    return [dot(over(axis, less(at(x[0]), at(a1))), over(axis, less(at(y[0]), at(a2)))) > 0 ? "c" : "t"];
  });
  return hands.join("") + sides.sort().join("");
}

/** Every order of `b`'s atoms that bonds them as `a`'s are bonded, one by one, with no thought of where they stand. */
function* bondedAs(a: Molecule, b: Molecule): Generator<number[]> {
  const table = (m: Molecule) => {
    const t = m.atoms.map(() => new Map<number, number>());
    for (const { a1, a2, order } of m.bonds) {
      t[a1].set(a2, order);
      t[a2].set(a1, order);
    }
    return t;
  };
  const [mine, theirs] = [table(a), table(b)];
  const is: number[] = [];
  function* from(k: number): Generator<number[]> {
    if (k === a.atoms.length) return void (yield [...is]);
    for (const x of b.atoms.keys()) {
      if (is.includes(x) || b.atoms[x].el !== a.atoms[k].el || b.atoms[x].isotope !== a.atoms[k].isotope || theirs[x].size !== mine[k].size) continue;
      if (is.some((y, i) => theirs[x].get(y) !== mine[k].get(i))) continue;
      is.push(x);
      yield* from(k + 1);
      is.pop();
    }
  }
  yield* from(0);
}

describe("one geometry, listed twice in two orders", () => {
  it.each(FLEXIBLE)("%s: in twenty orders, each atom where it was, hydrogens counted, and every centre as it stood", (_, smiles) => {
    const m = standing(smiles);
    const n = m.atoms.length;
    const like = orderedAs(m);
    for (let seed = 1; seed <= 20; seed++) {
      const order = shuffled(n, seed);
      const other = listed(m, order);
      expect(inOneOrder(m, other)).toBe(false);
      const found = like(other);
      if ("why" in found) throw new Error(found.why);
      expect(found.cut).toBeUndefined();
      expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
      expect(standsSo({ atoms: found.order.map((j) => other.atoms[j]), bonds: m.bonds })).toBe(standsSo(m));
    }
  });

  it("twelve waters, whose ways to change places are too many to try: themselves again all the same", () => {
    const m = standing(Array(12).fill("O").join("."));
    for (const seed of [1, 2, 3]) {
      const other = listed(m, shuffled(36, seed));
      const found = orderedAs(m)(other);
      if ("why" in found) throw new Error(found.why);
      expect(found.cut).toBeUndefined();
      expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
    }
    // (and another arrangement of the twelve: each water a water, and said that a nearer one could be missed)
    const elsewhere = listed(standing(Array(12).fill("O").join("."), 2), shuffled(36, 4));
    const found = orderedAs(m)(elsewhere);
    if ("why" in found) throw new Error(found.why);
    expect(found.cut).toBe(true);
    const now = new Map(found.order.map((j, i) => [j, i]));
    const pairs = (bonds: Molecule["bonds"], as = (a: number) => a) => bonds.map((b) => [as(b.a1), as(b.a2)].sort((x, y) => x - y).join("-")).sort();
    expect(pairs(elsewhere.bonds, (a) => now.get(a)!)).toEqual(pairs(m.bonds));
  });

  it("another arrangement: of six waters every way is looked through, of seven not, and that is said; of three tert-butyl groups every one", { timeout: measured(260) }, () => {
    const water = (count: number, arrangement: number) => standing(Array(count).fill("O").join("."), arrangement);
    const cut = (m: Molecule, other: Molecule) => {
      const found = orderedAs(m)(listed(other, shuffled(other.atoms.length, 5)));
      if ("why" in found) throw new Error(found.why);
      return !!found.cut;
    };
    expect(cut(water(6, 1), water(6, 2))).toBe(false);
    expect(cut(water(7, 1), water(7, 2))).toBe(true);
    const amine = standing("CC(C)(C)N(C(C)(C)C)C(C)(C)C");
    expect(cut(amine, turned(amine, 1))).toBe(false);
  });
});

describe("ligands round a centre, three to nine of them", () => {
  it.each(ARRANGEMENTS)("%s: one geometry in twenty orders, each ligand where it was, regular or not; and another record of it, a little moved, never refused", { timeout: measured(1070) }, (_, directions) => {
    for (const [centre, ligands] of [["Fe", [["C", "O"]]], ["P", [["F"]]], ["Zr", [["C", "O"], ["Cl"]]]] as const)
      for (const shaken of [0, 0.05, 0.15])
        for (let seed = 1; seed <= 20; seed++) {
          const m = round(centre, directions, ligands, shaken, seed);
          const like = orderedAs(m);
          const n = m.atoms.length;
          const other = listed(m, shuffled(n, seed));
          const found = like(other);
          if ("why" in found) throw new Error(found.why);
          expect(found.cut).toBeUndefined();
          expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
          const moved = round(centre, directions, ligands, Math.max(0.05, shaken), seed + 100);
          expect(like(moved)).toEqual({ order: own(n) });
          expect(like(listed(moved, shuffled(n, seed + 7)))).toHaveProperty("order");
        }
  });

  it("three round a metal, a pyramid that turns over: listed otherwise and turned over, a conformer all the same", () => {
    const three = (up: number): Molecule => round("Fe", [0, 120, 240].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), up] as const), [["Cl"], ["Br"], ["I"]]);
    for (let seed = 1; seed <= 6; seed++) {
      const order = shuffled(4, seed);
      const found = orderedAs(three(0.6))(listed(three(-0.6), order));
      expect("order" in found && found.order.map((j) => order[j])).toEqual(own(4));
    }
  });
});

describe("a record whose elements and bonds fit as it is listed, but not its bonds' orders", () => {
  /** `smiles` as a record without its hydrogens. */
  const bare = (smiles: string): Molecule => {
    const { atoms, bonds } = standing(smiles);
    // (its hydrogens are the last of its atoms)
    const heavy = atoms.filter((a) => a.el !== "H");
    return { atoms: heavy, bonds: bonds.filter((b) => Math.max(b.a1, b.a2) < heavy.length) };
  };
  /** `m`'s bonds with their orders, each atom called what `as` says. */
  const written = (m: Molecule, as = own(m.atoms.length)) => m.bonds.map(({ a1, a2, order }) => `${[as[a1], as[a2]].sort((x, y) => x - y).join("-")}:${order}`).sort();
  it.each([
    ["propene from its other end", "C=CC", [2, 1, 0]],
    ["acetic acid, its two oxygens in each other's place", "CC(=O)O", [0, 1, 3, 2]],
    ["1,3-pentadiene from its other end", "C=CC=CC", [4, 3, 2, 1, 0]],
    ["cyclopentadiene, one atom on", "C1C=CC=C1", [1, 2, 3, 4, 0]],
  ])("without hydrogens, %s: each atom where it was, and each bond of its own order", (_, smiles, order) => {
    const m = bare(smiles);
    const other = listed(m, order);
    expect(inOneOrder(m, other)).toBe(true);
    const found = orderedAs(m)(other);
    if ("why" in found) throw new Error(found.why);
    expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
    expect(written(other, own(order.length).map((j) => found.order.indexOf(j)))).toEqual(written(m));
  });

  it("cyclooctatetraene, its hydrogens counted, one atom on round the ring: its double bonds are where they are short, and each atom where it was", () => {
    // (a tub: its bonds by turns 1.34 and 1.47 long)
    const ring = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4 + (k % 2 ? -0.03 : 0.03));
    const m: Molecule = {
      atoms: [1.83, 2.85].flatMap((r, h) => ring.map((a, k) => ({ el: h ? "H" : "C", x: r * Math.cos(a), y: r * Math.sin(a), z: (h ? 0.7 : 0.37) * (k % 4 < 2 ? 1 : -1) }))),
      bonds: [...own(8).map((k) => ({ a1: k, a2: (k + 1) % 8, order: k % 2 ? 1 : 2 })), ...own(8).map((k) => ({ a1: k, a2: k + 8, order: 1 }))],
    };
    const other = listed(m, [...own(8).map((k) => (k + 1) % 8), ...own(8).map((k) => ((k + 1) % 8) + 8)]);
    expect(inOneOrder(m, other)).toBe(true);
    const found = orderedAs(m)(other);
    if ("why" in found) throw new Error(found.why);
    expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
  });

  it("benzene whose double bonds are written the other way round, its bonds all of a length: left as it is listed", () => {
    const benzene = (from: number): Molecule => ({
      atoms: [1.39, 2.48].flatMap((r, h) => own(6).map((k) => ({ el: h ? "H" : "C", x: r * Math.cos((k * Math.PI) / 3), y: r * Math.sin((k * Math.PI) / 3), z: 0 }))),
      bonds: [...own(6).map((k) => ({ a1: k, a2: (k + 1) % 6, order: (k + from) % 2 ? 1 : 2 })), ...own(6).map((k) => ({ a1: k, a2: k + 6, order: 1 }))],
    });
    expect(orderedAs(benzene(0))(benzene(1))).toEqual({ order: own(12) });
  });
});

describe("conformers listed in one order", () => {
  it.each(FLEXIBLE)("%s: turned about every bond, never renumbered", (_, smiles) => {
    const m = standing(smiles);
    const like = orderedAs(m);
    for (let seed = 1; seed <= 6; seed++) expect(like(turned(m, seed))).toEqual({ order: own(m.atoms.length) });
  });

  /** `m` with the two hydrogens of its atom `c` in each other's place in the list. */
  const exchanged = (m: Molecule, c: number): { molecule: Molecule; order: number[] } => {
    const [h, k] = near(m)[c].filter((x) => m.atoms[x].el === "H");
    const order = own(m.atoms.length).map((a) => (a === h ? k : a === k ? h : a));
    return { molecule: { atoms: order.map((a) => m.atoms[a]), bonds: m.bonds }, order };
  };

  it.each([
    ["dibenzylamine", "C1=CC=CC=C1CNCC2=CC=CC=C2"],
    ["cyclohexane", "C1CCCCC1"],
    ["butane", "CCCC"],
    ["triethylamine", "CCN(CC)CC"],
  ])("%s, one CH2's two hydrogens listed the other way: in one geometry these two change places, and no other atom; in another conformer every CH2 stands as in the first, as near it as that and nearer", (_, smiles) => {
    const m = standing(smiles);
    const like = orderedAs(m);
    const middles = near(m).flatMap((ns, c) => (m.atoms[c].el === "C" && ns.length === 4 && ns.filter((x) => m.atoms[x].el === "H").length === 2 ? [c] : []));
    expect(middles.length).toBeGreaterThan(1);
    for (const [i, c] of middles.entries()) {
      const { molecule, order } = exchanged(m, c);
      expect(like(molecule)).toEqual({ order });
      const { molecule: other } = exchanged(turned(m, i + 1), c);
      const found = like(other);
      if ("why" in found) throw new Error(found.why);
      expect(found.cut).toBeUndefined();
      expect(standsSo({ atoms: found.order.map((j) => other.atoms[j]), bonds: m.bonds })).toBe(standsSo(m));
      expect(rmsd(places(m), places(other, found.order))).toBeLessThan(rmsd(places(m), places(other, order)) + 1e-6);
    }
  });

  it("the side of a C=N whose N turns, and the hand of an ammonium N, move no atom: N-methylguanidine, and an amine's salt", () => {
    const guanidine = (side: number) => built([["C"], ["N", 0, 2], ["N", 0, 1, 1, 120], ["N", 0, 1, 1, 120, 2, 180], ["C", 1, 1, 0, 118, 2, side], ...[2, 3].flatMap((n) => [0, 180].map((t): [string, number, number, number, number, number, number] => ["H", n, 1, 0, 120, 1, t])), ...[60, 180, 300].map((t): [string, number, number, number, number, number, number] => ["H", 4, 1, 1, 109.5, 0, t])]);
    expect(orderedAs(guanidine(0))(guanidine(180))).toEqual({ order: own(12) });
    const salt = (hand: number): Placed => {
      const m = built([["N"], ["C", 0], ["C", 0, 1, 1, 109.5], ["C", 0, 1, 1, 109.5, 2, 120 * hand], ["H", 0, 1, 1, 109.5, 2, -120 * hand], ["F", 1, 1, 0, 109.5, 2, 180], ["Cl", 1, 1, 0, 109.5, 2, 60], ["Br", 1, 1, 0, 109.5, 2, -60], ...[2, 3].flatMap((c) => [60, 180, 300].map((t): [string, number, number, number, number, number, number] => ["H", c, 1, 0, 109.5, 1, t]))]);
      return { ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, charge: 1 })) };
    };
    expect(orderedAs(salt(1))(salt(-1))).toEqual({ order: own(14) });
  });
});

describe("of all the ways to match a molecule's atoms, none is nearer", () => {
  it.each([
    ["ethanol", "CCO"],
    ["isobutane", "CC(C)C"],
    ["dimethyl sulfoxide", "CS(=O)C"],
    ["2-butene", "CC=CC"],
    ["2-methyl-1-butene", "CCC(C)=C"],
    ["N,N-dimethylformamide", "CN(C)C=O"],
    ["diethyl ether", "CCOCC"],
    ["dimethyl malonate", "COC(=O)CC(=O)OC"],
    ["cyclohexane", "C1CCCCC1"],
    ["three waters", "O.O.O"],
    ["five waters", "O.O.O.O.O"],
    ["methanol and two waters", "CO.O.O"],
  ])("%s, three conformers, or arrangements, each listed in another order", (_, smiles) => {
    const m = standing(smiles);
    const like = orderedAs(m);
    const stands = standsSo(m);
    for (const seed of [1, 2, 3]) {
      const c = smiles.includes(".") ? standing(smiles, seed + 1) : turned(m, seed);
      const order = shuffled(m.atoms.length, seed + 30);
      const other = listed(c, order);
      const found = like(other);
      if ("why" in found) throw new Error(found.why);
      expect(found.cut).toBeUndefined();
      let least = Infinity;
      for (const way of bondedAs(m, c)) {
        const off = rmsd(places(m), places(c, way));
        if (off < least && standsSo({ atoms: way.map((a) => c.atoms[a]), bonds: m.bonds }) === stands) least = off;
      }
      expect(rmsd(places(m), places(other, found.order))).toBeCloseTo(least, 4);
    }
  });
});

it("triethylamine and three waters in another arrangement: as near as the nearest of the 7776 right ways among all 497664, each tried once", () => {
  const m = standing("CCN(CC)CC.O.O.O");
  const [other, order] = [turned(m, 1), shuffled(31, 1)];
  const found = orderedAs(m)(listed(other, order));
  if ("why" in found) throw new Error(found.why);
  expect(found.cut).toBeUndefined();
  expect(rmsd(places(m), places(other, found.order.map((j) => order[j])))).toBeCloseTo(0.9011, 3);
});

describe("what a chemist would check besides", () => {
  /** A biaryl, both its rings flat, their planes `angle` apart: a chlorine and a methyl's carbon, or a fluorine, at the ortho places. */
  const biaryl = (angle: number): Molecule => {
    const [turn, tilt] = [(angle * Math.PI) / 180, Math.sqrt(3) / 2];
    const ring = (sign: 1 | -1, by: number, ortho: [string, string]): [string, number, number, number][] => {
      const at = (el: string, along: number, across: number): [string, number, number, number] => [el, sign * along, across * Math.cos(by), across * Math.sin(by)];
      const t = 1.4 * tilt;
      return [at("C", 0.75, 0), at("C", 1.45, t), at("C", 2.85, t), at("C", 3.55, 0), at("C", 2.85, -t), at("C", 1.45, -t), at(ortho[0], 0.6, 2.7), at(ortho[1], 0.6, -2.7), at("H", 3.4, 2.15), at("H", 4.65, 0), at("H", 3.4, -2.15)];
    };
    const atoms = [...ring(1, 0, ["Cl", "F"]), ...ring(-1, turn, ["Cl", "F"])].map(([el, x, y, z]) => ({ el, x, y, z }));
    const bonds = [0, 11].flatMap((o) => [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [1, 6, 1], [5, 7, 1], [2, 8, 1], [3, 9, 1], [4, 10, 1]].map(([a, b, order]) => ({ a1: a + o, a2: b + o, order })));
    return { atoms, bonds: [...bonds, { a1: 0, a2: 11, order: 1 }] };
  };

  it("an atropisomer: its own atoms in any order, whichever end is listed first; its mirror image refused where its axis is named", () => {
    const m = biaryl(80);
    const like = orderedAs(m, { axes: [[0, 11]] });
    for (let seed = 1; seed <= 8; seed++) {
      const other = listed(biaryl(100), shuffled(22, seed));
      const found = like(other);
      if ("why" in found) throw new Error(found.why);
      // (each chlorine with its own ring, its fluorine across that ring, and the axis turned the same way: from either end it is)
      const order = found.order.map((j) => shuffled(22, seed)[j]);
      expect([own(22), own(22).map((i) => (i + 11) % 22)]).toContainEqual(order);
      expect(like(listed(biaryl(-80), shuffled(22, seed)))).toEqual({ why: "no way to match its atoms with the first's keeps every centre and double bond as the first has them" });
    }
    // (listed as the first is, whatever its hand: left as it came - which stereoisomer it is, identity has told already)
    expect(like(biaryl(100))).toEqual({ order: own(22) });
  });

  it("an axis known to be stereogenic, its rings all but in one plane: 12 degrees apart it has a hand still, 3 degrees apart none", () => {
    const like = orderedAs(biaryl(12), { axes: [[0, 11]] });
    for (let seed = 1; seed <= 6; seed++) {
      const taken = (angle: number) => "order" in like(listed(biaryl(angle), shuffled(22, seed)));
      expect([12, 20, 3, -3, -12, -20].map(taken)).toEqual([true, true, true, true, false, false]);
    }
  });

  it("a meso compound: listed otherwise, itself again; and never matched as if its two centres were of one hand", () => {
    const ends = (hand: number) => built([["C"], ["C", 0], ["O", 0, 1, 1, 109.5], ["O", 1, 1, 0, 109.5, 2, 180], ["C", 0, 1, 1, 109.5, 2, 120], ["C", 1, 1, 0, 109.5, 3, 120 * hand], ["H", 0, 1, 1, 109.5, 2, -120], ["H", 1, 1, 0, 109.5, 3, -120 * hand], ["F", 4, 1, 0, 109.5, 1, 170], ["F", 5, 1, 1, 109.5, 0, 170]]);
    // (seen from each other's end, turned the same way they are of one hand, the other way of two)
    const [meso, chiral] = [ends(-1), ends(1)];
    for (let seed = 1; seed <= 8; seed++) {
      const other = listed(meso, shuffled(10, seed));
      const found = orderedAs(meso)(other);
      if ("why" in found) throw new Error(found.why);
      expect(rmsd(places(meso), places(other, found.order))).toBeLessThan(0.0005);
      expect(standsSo({ atoms: found.order.map((j) => other.atoms[j]), bonds: meso.bonds })).toBe(standsSo(meso));
      expect(orderedAs(meso)(listed(chiral, shuffled(10, seed)))).toHaveProperty("why");
      expect(orderedAs(chiral)(listed(meso, shuffled(10, seed)))).toHaveProperty("why");
    }
  });

  /** Four ligands round a copper, 2.1 A from it, each `twist` degrees out of the plane, by turns up and down. */
  const copper = (ligands: readonly string[], twist: number): Molecule => {
    const t = (twist * Math.PI) / 180;
    return {
      atoms: [{ el: "Cu", x: 0, y: 0, z: 0 }, ...ligands.map((el, i) => ({ el, x: 2.1 * Math.cos(t) * Math.cos((i * Math.PI) / 2), y: 2.1 * Math.cos(t) * Math.sin((i * Math.PI) / 2), z: (i % 2 ? -2.1 : 2.1) * Math.sin(t) }))],
      bonds: ligands.map((_, i) => ({ a1: 0, a2: i + 1, order: 1 })),
    };
  };

  it("an alkene side-on to an iron, turned about the iron by a quarter and by a half: one complex, its two carbons on their ring of three, not two ligands", () => {
    /** An iron with a chlorine, a bromine, a fluorine and an iodine, and CH2=CF2 side-on, `turn` degrees about the line to its middle. */
    const complex = (turn: number): Molecule => {
      const [y, z] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
      const ends = [["H", 1], ["F", -1]] as const;
      const atoms: [string, number, number, number][] = [["Fe", 0, 0, 0], ["C", 2, 0.7 * y, 0.7 * z], ["C", 2, -0.7 * y, -0.7 * z], ["Cl", 0, 0, 2.2], ["Br", 0, 0, -2.3], ["F", -0.95, 1.65, 0], ["I", -1.3, -2.25, 0], ...ends.flatMap(([el, s]) => [0.9, -0.9].map((t): [string, number, number, number] => [el, 2.3, s * 1.24 * y - t * z, s * 1.24 * z + t * y]))];
      return { atoms: atoms.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: [[0, 1], [0, 2], [1, 2, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 7], [1, 8], [2, 9], [2, 10]].map(([a1, a2, order = 1]) => ({ a1, a2, order })) };
    };
    const like = orderedAs(complex(45));
    for (const turn of [45, 135, 225]) {
      expect(like(complex(turn))).toEqual({ order: own(11) });
      for (let seed = 1; seed <= 6; seed++) {
        const order = shuffled(11, seed);
        const found = like(listed(complex(turn), order));
        if ("why" in found) throw new Error(found.why);
        expect(found.unlike).toBeUndefined();
        // (its two hydrogens, and its two fluorines, are alike)
        expect(found.order.map((j) => order[j]).slice(0, 7)).toEqual(own(7));
      }
    }
  });

  it("four different ligands round a copper, flat in one record and twisted in the other: each ligand itself, by its bonds", () => {
    const [flat, twisted] = [0, 30].map((t) => copper(["Cl", "Br", "F", "I"], t));
    for (let seed = 1; seed <= 6; seed++)
      for (const [a, b] of [[flat, twisted], [twisted, flat], [flat, flat], [twisted, copper(["Cl", "Br", "F", "I"], -30)]]) {
        const order = shuffled(5, seed);
        const found = orderedAs(a)(listed(b, order));
        expect("order" in found && found.order.map((j) => order[j])).toEqual(own(5));
      }
    // (two and two, flat: cis is not trans, and never matched as it)
    const [cis, trans] = [copper(["Cl", "Cl", "F", "F"], 0), copper(["Cl", "F", "Cl", "F"], 0)];
    for (let seed = 1; seed <= 6; seed++) {
      expect(orderedAs(cis)(listed(trans, shuffled(5, seed)))).toHaveProperty("why");
      expect(orderedAs(cis)(listed(cis, shuffled(5, seed)))).toHaveProperty("order");
    }
  });
});
