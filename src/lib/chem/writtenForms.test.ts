/**
 * One structure written in two ways (./writtenForms), and what is made of
 * its atoms then (./atomOrder): a double bond and a charge that move along
 * one system of bonds make no other molecule, whichever group it is; a
 * ring's double bonds that stay where they are, long and short by turns, do.
 */
import { describe, expect, it } from "vitest";
import { rmsd } from "../../ui/features/Workspace/workflow/rmsd";
import { inOneOrder, orderedAs, type Placed } from "./atomOrder";
import { listed, shuffled } from "./atomOrder.fixtures";
import { standing, turned } from "./geometries.fixtures";
import { COORDINATION_BOND, type Molecule } from "./molecule";
import { AROMATIC_BOND } from "./perception/kekule";
import { writtenApart, writtenOf } from "./writtenForms";
import { MOVED, writtenAs } from "./writtenForms.fixtures";

const own = (n: number) => Array.from({ length: n }, (_, i) => i);
const places = (m: Placed, order = own(m.atoms.length)) => order.flatMap((a) => [m.atoms[a].x, m.atoms[a].y, m.atoms[a].z]);
const length = (m: Placed, a: number, b: number) => Math.hypot(m.atoms[a].x - m.atoms[b].x, m.atoms[a].y - m.atoms[b].y, m.atoms[a].z - m.atoms[b].z);

/** Written with a charge apart, and without: one here too, though not one compound to a step. */
const APART: typeof MOVED = [
  ["dinitromethanide, its charge on the carbon and on both its nitro groups", "[O-][N+](=O)[CH-][N+](=O)[O-]", "O=[N+]([O-])C=[N+]([O-])[O-]"],
  ["dimethyl sulfoxide, its S=O written S(+)-O(-)", "CS(=O)C", "C[S+]([O-])C"],
  ["pyridine N-oxide, its charge on the ring's carbon", "[O-][N+]1=CC=CC=C1", "O=[N+]1C=CC=C[CH-]1"],
  ["dimethylformamide, written with its charges", "CN(C)C=O", "C[N+](C)=C[O-]"],
];

describe("a double bond and a charge written at another place of one system of bonds", () => {
  it.each([...MOVED, ...APART])("%s: one geometry, and other conformers, listed alike stay exactly as listed", (_, one, other) => {
    for (const seed of [1, 2, 3]) {
      const m = standing(one, seed);
      const like = orderedAs(m);
      expect(like(writtenAs(m, other))).toEqual({ order: own(m.atoms.length) });
      expect(like(writtenAs(turned(m, seed), other))).toEqual({ order: own(m.atoms.length) });
    }
  });

  it.each([...MOVED, ...APART])("%s: one geometry, listed in another order too: every atom on itself", (_, one, other) => {
    const m = standing(one);
    const like = orderedAs(m);
    for (let seed = 1; seed <= 6; seed++) {
      const record = listed(writtenAs(m, other), shuffled(m.atoms.length, seed));
      const found = like(record);
      if ("why" in found) throw new Error(found.why);
      expect(rmsd(places(m), places(record, found.order))).toBeLessThan(0.0005);
    }
  });

  it("a carboxylate whose charge is not written, every hydrogen listed: its two oxygens one or the other", () => {
    const [m, other] = ["CC(=O)[O-]", "CC([O-])=O"].map((s) => writtenAs(standing("CC(=O)[O-]"), s)).map((x) => ({ ...x, atoms: x.atoms.map(({ charge: _, ...a }) => a) }));
    expect(orderedAs(m)(other)).toEqual({ order: own(7) });
  });

  it.each<[string, string, number[], boolean]>([
    ["toluene", "C1=CC=CC=C1C", [0, 1, 2, 3, 4, 5], true],
    ["pyridine", "C1=CC=CC=N1", [0, 1, 2, 3, 4, 5], true],
    ["naphthalene", "C1=CC=C2C=CC=CC2=C1", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], false],
    ["cyclooctatetraene, though no ring of six", "C1=CC=CC=CC=C1", [0, 1, 2, 3, 4, 5, 6, 7], true],
    ["acetate, its two C-O bonds", "CC(=O)[O-]", [1, 2, 3], true],
  ])("%s, aromatic bonds (type 4) in one and double and single ones in the other: as listed, and in another order each atom on itself", (_, smiles, among, eitherWay) => {
    const m = standing(smiles);
    const aromatic: Molecule = { ...m, bonds: m.bonds.map((b) => (among.includes(b.a1) && among.includes(b.a2) ? { ...b, order: AROMATIC_BOND } : b)) };
    const shifted: Molecule = { ...m, bonds: m.bonds.map((b) => (among.includes(b.a1) && among.includes(b.a2) ? { ...b, order: (3 - b.order) as 1 | 2 } : b)) };
    for (const [one, other] of [[m, aromatic], [aromatic, m], [aromatic, aromatic], ...(eitherWay ? [[aromatic, shifted]] : [])] as [Molecule, Molecule][]) {
      expect(orderedAs(one)(other)).toEqual({ order: own(m.atoms.length) });
      const record = listed(other, shuffled(m.atoms.length, 3));
      const found = orderedAs(one)(record);
      if ("why" in found) throw new Error(found.why);
      expect(rmsd(places(m), places(record, found.order))).toBeLessThan(0.0005);
    }
  });

  it("a carbonyl on a metal written with a triple bond and with two double ones, a ligand's bond as a coordination bond: a metal's bonds say nothing of it", () => {
    /** An iron with a carbonyl, an ammonia's nitrogen, a chlorine and a bromine: its bonds to the first two, and the carbonyl's own, of these orders. */
    const iron = (carbonyl: number, co: number, amine: number): Molecule => ({
      atoms: ([["Fe", 0, 0, 0], ["C", 1.05, 1.05, 1.05], ["O", 1.7, 1.7, 1.7], ["N", -1.2, -1.2, 1.2], ["Cl", 1.3, -1.3, -1.3], ["Br", -1.4, 1.4, -1.4]] as const).map(([el, x, y, z]) => ({ el, x, y, z })),
      bonds: [[0, 1, carbonyl], [1, 2, co], [0, 3, amine], [0, 4, 1], [0, 5, 1]].map(([a1, a2, order]) => ({ a1, a2, order })),
    });
    const like = orderedAs(iron(1, 3, 1));
    for (const other of [iron(2, 2, 1), iron(1, 3, COORDINATION_BOND), iron(2, 2, COORDINATION_BOND)]) {
      expect(like(other)).toEqual({ order: own(6) });
      for (let seed = 1; seed <= 4; seed++) {
        const order = shuffled(6, seed);
        const found = like(listed(other, order));
        expect("order" in found && found.order.map((j) => order[j])).toEqual(own(6));
      }
    }
  });

  it("not where a hydrogen would have moved, nor a charge that nothing leads to", () => {
    const apart = (one: string, other: string) => writtenApart(writtenOf(standing(one)), writtenOf(standing(other)), own(standing(one).atoms.length)) != null;
    const bare = (smiles: string): Molecule => {
      const { atoms, bonds } = standing(smiles);
      const heavy = atoms.filter((a) => a.el !== "H");
      return { atoms: heavy, bonds: bonds.filter((b) => Math.max(b.a1, b.a2) < heavy.length) };
    };
    const [acid, other] = [bare("CC(=O)O"), bare("CC(O)=O")];
    expect(writtenApart(writtenOf(acid), writtenOf(other), own(4))).not.toBeNull();
    // (a carbanion and a carbocation, a CH2 between: each its own)
    expect(apart("[CH2-]C[CH2+]", "[CH2+]C[CH2-]")).toBe(true);
    expect(apart("CC(=O)[O-]", "CC([O-])=O")).toBe(false);
  });
});

/** A ring of `n` atoms, or rings that share bonds (`more`), its bonds by turns double and single from atom 0 on, or (`other`) from atom 1; its bonds all of a length, or by turns shorter and longer, `uneven` angstroms apart, the double ones the short ones. */
function ring(n: number, other: boolean, more: [number, number][] = [], uneven = 0): Molecule {
  const r = 1.4 / (2 * Math.sin(Math.PI / n));
  const lean = uneven / 4 / r;
  return {
    atoms: own(n).map((k) => {
      const a = (2 * Math.PI * k) / n + ((k % 2 === 0) !== other ? lean : -lean);
      return { el: "C", x: r * Math.cos(a), y: r * Math.sin(a), z: 0 };
    }),
    bonds: [...own(n).map((k) => ({ a1: k, a2: (k + 1) % n, order: (k % 2 === 0) !== other ? 2 : 1 })), ...more.map(([a1, a2]) => ({ a1, a2, order: 1 }))],
  };
}

describe("a ring's double bonds written the other way round", () => {
  const apart = (n: number, more: [number, number][] = [], uneven = 0) => writtenApart(writtenOf(ring(n, false, more, uneven)), writtenOf(ring(n, true, more, uneven)), own(n)) != null;
  it.each<[string, number, [number, number][]]>([
    ["benzene", 6, []],
    ["naphthalene", 10, [[0, 5]]],
    ["azulene", 10, [[0, 4]]],
    ["[10]annulene", 10, []],
    ["[14]annulene", 14, []],
    ["[18]annulene", 18, []],
  ])("%s, 4n + 2: one molecule, its bonds all of a length", (_, n, more) => expect(apart(n, more)).toBe(false));
  it.each<[string, number, [number, number][]]>([
    ["cyclobutadiene", 4, []],
    ["pentalene", 8, [[0, 4]]],
    ["cyclooctatetraene", 8, []],
    ["heptalene", 12, [[0, 6]]],
    ["[12]annulene", 12, []],
    ["[16]annulene", 16, []],
  ])("%s, 4n: another, though its double bonds and single ones take turns", (_, n, more) => expect(apart(n, more)).toBe(true));
  it("a large ring whose bonds are long and short by turns in both, the other way round: another; a benzene drawn so is benzene", () => {
    expect(apart(18, [], 0.13)).toBe(true);
    // (two rough geometries of one ring)
    expect(apart(18, [], 0.05)).toBe(false);
    expect(apart(6, [], 0.13)).toBe(false);
    expect(apart(10, [[0, 5]], 0.13)).toBe(false);
  });
  it("two rings of six about one of four, the double bonds of each its own: biphenylene is one whichever way each six-ring is written, and not with a double bond between them", () => {
    // (0 to 5 a ring and 6 to 11 the other, joined 0-6 and 1-7)
    const six = (from: number, by: number) => own(6).map((k) => ({ a1: from + k, a2: from + ((k + 1) % 6), order: (k + by) % 2 ? 1 : 2 }));
    const joined = (order: number) => [[0, 6], [1, 7]].map(([a1, a2]) => ({ a1, a2, order }));
    const flat = (bonds: Molecule["bonds"]): Molecule => ({ atoms: own(12).map((k) => ({ el: "C", x: k, y: k % 2, z: 0 })), bonds });
    const forms = [0, 1].flatMap((a) => [0, 1].map((b) => flat([...six(0, a), ...six(6, b), ...joined(1)])));
    for (const f of forms) for (const g of forms) expect(writtenApart(writtenOf(f), writtenOf(g), own(12))).toBeNull();
    // (both its other rings' double bonds outward: 0=6 and 1=7, each six-ring with two)
    const outward = flat([...[0, 6].flatMap((o) => [[0, 1, 1], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1]].map(([a, b, order]) => ({ a1: a + o, a2: b + o, order }))), ...joined(2)]);
    for (const f of forms) expect(writtenApart(writtenOf(f), writtenOf(outward), own(12))).not.toBeNull();
  });
});

/**
 * Cyclooctatetraene's tub, or (`flip`) its other one, `on` its atoms' other
 * neighbours in turn: its double bonds 0=1, 2=3 ... 1.34 long and the bonds
 * between 1.47 - or (`shifted`) 1=2, 3=4 ... , and its places with them.
 */
function tub(on: readonly string[], flip = false, shifted = false): Molecule {
  const s = shifted ? 1 : 0;
  const angle = (k: number) => (k * Math.PI) / 4 + ((k + s) % 2 ? -0.03 : 0.03);
  const up = (k: number) => ((k - s + 8) % 4 < 2 ? 1 : -1) * (flip ? -1 : 1);
  return {
    atoms: [...own(8).map((k) => ({ el: "C", x: 1.83 * Math.cos(angle(k)), y: 1.83 * Math.sin(angle(k)), z: 0.37 * up(k) })), ...on.map((el, k) => ({ el, x: 2.85 * Math.cos(angle(k)), y: 2.85 * Math.sin(angle(k)), z: 0.7 * up(k) }))],
    bonds: [...own(8).map((k) => ({ a1: k, a2: (k + 1) % 8, order: (k + s) % 2 ? 1 : 2 })), ...own(8).map((k) => ({ a1: k, a2: k + 8, order: 1 }))],
  };
}
const H7 = Array<string>(7).fill("H");

describe("a ring whose double bonds stay where they are", () => {
  /** The first's double bonds between carbons, as long as they are in `other`'s places. */
  const doubles = (m: Molecule, other: Placed, order: readonly number[]) => m.bonds.filter((b) => b.order === 2).map((b) => length(other, order[b.a1], order[b.a2]));

  it("chlorocyclooctatetraene, one tub and the other, in any order: each double bond on a short one", () => {
    const m = tub(["Cl", ...H7]);
    expect(length(m, 0, 1)).toBeLessThan(1.4);
    expect(length(m, 1, 2)).toBeGreaterThan(1.45);
    for (const flip of [false, true])
      for (let seed = 1; seed <= 12; seed++) {
        const other = listed(tub(["Cl", ...H7], flip), shuffled(16, seed));
        const found = orderedAs(m)(other);
        if ("why" in found) throw new Error(found.why);
        expect(Math.max(...doubles(m, other, found.order))).toBeLessThan(1.4);
      }
    expect(orderedAs(m)(tub(["Cl", ...H7], true))).toEqual({ order: own(16) });
  });

  it("listed alike, its double bonds one bond on: from the other way round, each on a double bond", () => {
    const m = tub(["Cl", ...H7]);
    const other = tub(["Cl", ...H7], false, true);
    const found = orderedAs(m)(other);
    if ("why" in found) throw new Error(found.why);
    expect(found.unlike).toBeUndefined();
    expect(found.order.slice(0, 9)).toEqual([0, 7, 6, 5, 4, 3, 2, 1, 8]);
    expect(Math.max(...doubles(m, other, found.order))).toBeLessThan(1.4);
  });

  it("1,2-dichlorocyclooctatetraene, its chlorines across a double bond and across a single one: refused, listed alike or not", () => {
    const [m, other] = [false, true].map((shifted) => tub(["Cl", "Cl", ...H7.slice(1)], false, shifted));
    expect(orderedAs(m)(other)).toHaveProperty("why");
    for (let seed = 1; seed <= 6; seed++) expect(orderedAs(m)(listed(other, shuffled(16, seed)))).toHaveProperty("why");
  });

  it("fulvene, whose double bonds have one way to stand: itself again from any order", () => {
    const m = standing("C=C1C=CC=C1");
    for (let seed = 1; seed <= 6; seed++) {
      const other = listed(m, shuffled(12, seed));
      const found = orderedAs(m)(other);
      if ("why" in found) throw new Error(found.why);
      expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
    }
  });
});

describe("equal arms listed in each other's place", () => {
  it.each([
    ["CH3", "C"],
    ["CCl3", "C(Cl)(Cl)Cl"],
    ["CF3", "C(F)(F)F"],
    ["C(CH3)3", "C(C)(C)C"],
    ["Si(CH3)3", "[Si](C)(C)C"],
  ])("two of three %s of a fluoromethane, one geometry twice: every atom on itself, each arm's ends too", (_, arm) => {
    const m = standing(`F${"C("}${arm})(${arm})${arm}`);
    // (the atoms of the first two arms, each arm's in the order the other's are: its heavy atoms, and their hydrogens)
    const side = (from: number) => {
      const out = [from];
      for (const x of out) for (const b of m.bonds) for (const [p, q] of [[b.a1, b.a2], [b.a2, b.a1]]) if (p === x && q !== 1 && !out.includes(q)) out.push(q);
      return out;
    };
    const [one, two] = m.bonds.filter((b) => b.a1 === 1 && m.atoms[b.a2].el !== "F").map((b) => side(b.a2));
    expect(one.length).toBe(two.length);
    const order = own(m.atoms.length);
    one.forEach((a, i) => ([order[a], order[two[i]]] = [two[i], a]));
    const other: Molecule = { atoms: order.map((a) => m.atoms[a]), bonds: m.bonds };
    expect(inOneOrder(m, other)).toBe(true);
    const found = orderedAs(m)(other);
    if ("why" in found) throw new Error(found.why);
    expect(found.cut).toBeUndefined();
    expect(rmsd(places(m), places(other, found.order))).toBeLessThan(0.0005);
  });

  it("a record listed right stays so, though a methyl's hydrogens would lie nearer in each other's place", () => {
    const m = standing("CO");
    const [h, k, l] = m.bonds.filter((b) => b.a1 === 0 && m.atoms[b.a2].el === "H").map((b) => b.a2);
    const order = own(6).map((a) => (a === h ? k : a === k ? l : a === l ? h : a));
    expect(orderedAs(m)({ atoms: order.map((a) => m.atoms[a]), bonds: m.bonds })).toEqual({ order: own(6) });
  });
});
