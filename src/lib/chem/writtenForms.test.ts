/**
 * One structure written in two ways (./writtenForms), and what is made of
 * its atoms then (./atomOrder): a double bond and a charge that move along
 * one system of bonds make no other molecule, whichever group it is; a
 * ring's double bonds that stay where they are, long and short by turns, do.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { rmsd } from "./rigidFit";
import { inOneOrder, orderedAs, type Placed } from "./atomOrder";
import { listed, shuffled } from "./atomOrder.fixtures";
import { standing, turned } from "./geometries.fixtures";
import { COORDINATION_BOND, type Molecule } from "./molecule";
import { AROMATIC_BOND } from "./perception/kekule";
import { overBonded } from "./perception/overBonded";
import { writtenApart, writtenOf } from "./writtenForms";
import { ACIDS, ACID_LENGTHS, ION_LENGTHS, LISTED, MOVED, N_H, TWO, allAsLong, asLong, hydrogensOn, writtenAs } from "./writtenForms.fixtures";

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
  it.each([...MOVED, ...APART])("%s: one geometry, and other conformers, listed alike stay exactly as listed", { timeout: measured(280) }, (_, one, other) => {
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

/** `m`, no charge written. */
const bare = (m: Molecule): Molecule => ({ ...m, atoms: m.atoms.map(({ charge: _, ...a }) => a) });
/** The bonds of `m` that are of another order in `other`, its atoms in `order`. */
const otherwise = (m: Molecule, other: Molecule, order: readonly number[]) => {
  const orders = new Map(other.bonds.map((b) => [[b.a1, b.a2].sort((x, y) => x - y).join(), b.order]));
  return m.bonds.filter((b) => orders.get([order[b.a1], order[b.a2]].sort((x, y) => x - y).join()) !== b.order);
};
const orderIn = (m: Molecule, other: Molecule) => {
  const found = orderedAs(m)(other);
  if ("why" in found) throw new Error(found.why);
  expect(found.cut).toBeUndefined();
  return found.order;
};

describe("a hydrogen that is not listed, or a charge that is not written", () => {
  describe.each(LISTED)("%s", (_, on) => {
    it.each(ACIDS)("%s, twelve conformers in other orders: each C=O, P=O and S=O on its own kind, also where both kinds are as long", (_, smiles) => {
      const m = hydrogensOn(standing(smiles, 3), on);
      for (const lengths of [ACID_LENGTHS.computed, ACID_LENGTHS.crystal, {}])
        for (let seed = 1; seed <= 12; seed++) {
          const one = asLong(m, lengths);
          const other = listed(turned(one, seed), shuffled(m.atoms.length, seed));
          expect(otherwise(one, other, orderIn(one, other))).toEqual([]);
        }
    });

    it.each(N_H)("%s, twelve conformers in other orders: its N-H's N never on its =N, whatever the lengths", (_, smiles) => {
      const m = hydrogensOn(standing(smiles, 3), on);
      const LENGTHS: Record<string, number>[] = [{ CN2: 1.32, CN1: 1.345, NN2: 1.32, NN1: 1.345, CC2: 1.36, CC1: 1.4 }, { CN2: 1.33, CN1: 1.34, NN2: 1.33, NN1: 1.34, CC2: 1.38, CC1: 1.39 }, {}];
      for (const lengths of LENGTHS) {
        const one = allAsLong(m, lengths);
        for (let seed = 1; seed <= 12; seed++) {
          const other = listed(turned(one, seed), shuffled(m.atoms.length, seed));
          expect(otherwise(one, other, orderIn(one, other))).toEqual([]);
        }
      }
    });

    it.each(TWO)("%s: two structures, listed alike or not, whatever their lengths", (_, one, other) => {
      for (const lengths of [ACID_LENGTHS.computed, ACID_LENGTHS.crystal, {}]) {
        const [a, b] = [one, other].map((s) => asLong(hydrogensOn(standing(s), on), lengths));
        for (const [f, o] of [[a, b], [b, a]]) {
          expect(orderedAs(f)(o)).toHaveProperty("why");
          for (let seed = 1; seed <= 4; seed++) expect(orderedAs(f)(listed(o, shuffled(o.atoms.length, seed)))).toHaveProperty("why");
        }
      }
    });

    // (those whose double bond goes from one end to another, whose lengths `asLong` sets)
    it.each(MOVED.filter(([name]) => !/cyan|acetylaceton|allyl|dienide|tropolon|squar|formamidin/.test(name)))("%s, its double bond at another end: one ion, its charge written or not", (name, one, other) => {
      const m = asLong(standing(one, 5), ION_LENGTHS);
      // (neither its charge written nor the H's on its N: they may be an amidine's, and the bonds stay as they are written)
      const amidine = /amidinium|guanidinium/.test(name) && !on("N");
      for (const as of [(x: Molecule) => x, bare]) {
        const [f, o] = [m, writtenAs(m, other)].map((x) => as(hydrogensOn(x, on)));
        expect(otherwise(f, o, own(f.atoms.length)).length).toBeGreaterThan(0);
        if (as === bare && amidine) {
          expect(otherwise(f, o, orderIn(f, o))).toEqual([]);
          continue;
        }
        expect(orderedAs(f)(o)).toEqual({ order: own(f.atoms.length) });
        for (let seed = 1; seed <= 6; seed++) {
          const record = listed(o, shuffled(f.atoms.length, seed));
          expect(rmsd(places(f), places(record, orderIn(f, record)))).toBeLessThan(0.0005);
        }
      }
    });
  });

  it("acetate, no charge written, every hydrogen listed, is acetic acid without its O-H hydrogen: the lengths say which, and where they cannot the bonds stay as they are written", () => {
    const at = (double: number, single: number) => asLong(standing("CC(=O)[O-]"), { CO2: double, CO1: single });
    const exchanged = [0, 1, 3, 2];
    const heavy = (m: Molecule) => orderIn(bare(m), bare(writtenAs(m, "CC([O-])=O"))).slice(0, 4);
    expect(heavy(at(1.25, 1.26))).toEqual([0, 1, 2, 3]);
    expect(heavy(at(1.22, 1.28))).toEqual([0, 1, 2, 3]);
    // (both as long as a single bond: a rough geometry)
    expect(heavy(at(1.42, 1.42))).toEqual(exchanged);
    expect(heavy(at(1.36, 1.36))).toEqual(exchanged);
    // (one record's lengths rough, and the other's not)
    for (const [one, other] of [[1.25, 1.42], [1.34, 1.36], [1.36, 1.34]]) expect(orderIn(bare(at(one, one)), bare(writtenAs(at(other, other), "CC([O-])=O"))).slice(0, 4)).toEqual(exchanged);
  });

  it.each([
    ["acetamidinium, a bond too many at its N", "CC(N)=[NH2+]", "CC(=[NH2+])N"],
    ["guanidinium", "NC(N)=[NH2+]", "NC(=[NH2+])N"],
    ["a cyanine of three carbons", "CN(C)C=CC=[N+](C)C", "C[N+](C)=CC=CN(C)C"],
    ["1,3-dimethylallyl anion, a bond too few at a carbon among carbons with their hydrogens", "CC=C[CH-]C", "C[CH-]C=CC"],
    ["1,3-dimethylallyl cation", "CC=C[CH+]C", "C[CH+]C=CC"],
    ["methoxymethyl cation, a bond fewer at its carbon and at its O", "CO[CH2+]", "C[O+]=C"],
  ])("%s: an ion whatever its lengths, its charge not written, every hydrogen listed", (_, one, other) => {
    const m = standing(one);
    expect(orderedAs(bare(m))(bare(writtenAs(m, other)))).toEqual({ order: own(m.atoms.length) });
  });

  describe("a bond too many, as the core's rule has it (./perception/overBonded)", () => {
    const over = (m: Molecule) => [...overBonded(m.atoms, m.bonds.map((b) => (b.order === COORDINATION_BOND ? { a: b.a1, b: b.a2, order: 1, coordination: true } : { a: b.a1, b: b.a2, order: b.order }))).keys()].map((i) => m.atoms[i].el);
    const past = (m: Molecule) => writtenOf(m).past.flatMap((p, i) => (p ? [m.atoms[i].el] : []));

    it("the same atoms, of ions and acids whose charge is written or not", { timeout: measured(670) }, () => {
      for (const smiles of [...MOVED.flatMap(([, one, other]) => [one, other]), ...ACIDS.map(([, x]) => x), "C[O+](C)C", "CN=[N+]=[N-]", "F[B-](F)(F)F", "F[P-](F)(F)(F)(F)F", "CC(C)=[Br+]", "C[I+]C"])
        for (const m of [standing(smiles), bare(standing(smiles))]) expect([smiles, past(m)]).toEqual([smiles, over(m)]);
      expect(past(bare(standing("CC(N)=[NH2+]")))).toEqual(["N"]);
    });

    it("but for an N and a B that share the N's pair: none too many there, and N(+)-B(-) here, a plain line or a coordination bond", () => {
      const m = bare(standing("C[N+](C)(C)[BH3-]"));
      const lent = { ...m, bonds: m.bonds.map((b) => (m.atoms[b.a2].el === "B" ? { ...b, order: COORDINATION_BOND } : b)) };
      expect(lent.bonds.filter((b) => b.order === COORDINATION_BOND)).toHaveLength(1);
      for (const x of [m, lent]) expect([over(x), past(x)]).toEqual([[], ["N", "B"]]);
    });

    it("hydrogens a file states are among them, by a count or by a valence set, and no pair lent is", () => {
      const m = hydrogensOn(standing("CC(N)=[NH2+]"), () => false);
      expect(past(bare(m))).toEqual([]);
      const stated = (by: (order: number) => object): Molecule => ({ ...m, atoms: bare(m).atoms.map((a, i) => (a.el === "N" ? { ...a, ...by(m.bonds.find((b) => b.a2 === i)!.order) } : a)) });
      expect(writtenOf(stated(() => ({ hCount: 2 }))).past).toEqual([false, false, false, true]);
      expect(writtenOf(stated((order) => ({ valence: order + 2 }))).past).toEqual([false, false, false, true]);
      // (dimethylamine on a borane by a coordination bond, a valence of three set on its N: its two carbons and an H, and the pair)
      const amine = hydrogensOn(bare(standing("C[NH+](C)[BH3-]")), () => false);
      const set = { atoms: amine.atoms.map((a) => (a.el === "N" ? { ...a, valence: 3 } : a)), bonds: amine.bonds.map((b) => (amine.atoms[b.a2].el === "B" ? { ...b, order: COORDINATION_BOND } : b)) };
      expect([past({ ...set, atoms: amine.atoms }), past(set)]).toEqual([[], ["N"]]);
    });

    const unpairedN = (m: Molecule): Molecule => ({ ...m, atoms: m.atoms.map((a) => (a.el === "N" ? { ...a, radical: "doublet" as const } : a)) });
    it.each([
      ["an amidine with a borane on one N, the charge at that N or at the other", "C[N+]([BH3-])=CN(C)C", "CN([BH3-])C=[N+](C)C"],
      ["an aminoborane, its N-B written single or double", "CN(C)B(C)C", "C[N+](C)=[B-](C)C"],
      ["a carbon cation with a Br on it, or its C=Br", "C[C+](C)Br", "CC(C)=[Br+]"],
      ["a radical cation, its unpaired electron at its N and its charge there or at the carbon", "CC(C)=[N+]C", "C[C+](C)[N]C"],
    ])("%s: one, no charge written, whatever its lengths", (name, one, other) => {
      const m = standing(one);
      const [f, o] = [m, writtenAs(m, other)].map((x) => bare(name.includes("radical") ? unpairedN(x) : x));
      expect(otherwise(f, o, own(m.atoms.length)).length).toBeGreaterThan(0);
      for (const [x, y] of [[f, o], [o, f]]) expect(orderedAs(x)(y)).toEqual({ order: own(m.atoms.length) });
    });

    /** `m` with an unpaired electron on its `n`-th N, or `el`, its charge there written or not. */
    const cationAt = (m: Molecule, n: number, written = false, el = "N"): Molecule => {
      const at = m.atoms.flatMap((a, i) => (a.el === el ? [i] : []))[n];
      return { ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, radical: "doublet" as const, ...(written ? { charge: 1 } : {}) } : a)) };
    };

    it.each([
      ["N,N,N',N'-tetramethyl-p-phenylenediamine", "CN(C)C1=CC=C(C=C1)N(C)C"],
      ["N,N-dimethyl-p-phenylenediamine, its two N's unlike", "CN(C)C1=CC=C(C=C1)N"],
      ["N,N,N',N'-tetramethylbenzidine", "CN(C)C1=CC=C(C=C1)C1=CC=C(C=C1)N(C)C"],
    ])("the radical cation of %s, its electron at one N or at the other: one, its charge written in both, in one or in neither", (_, smiles) => {
      const m = standing(smiles);
      for (const [p, q] of [[true, true], [true, false], [false, false]])
        for (const [x, y] of [[cationAt(m, 0, p), cationAt(m, 1, q)], [cationAt(m, 1, p), cationAt(m, 0, q)]]) expect(orderedAs(x)(y), `${p} ${q}`).toEqual({ order: own(m.atoms.length) });
    });

    it("two all the same where no system of bonds leads from the one N to the other, where only the electron or a second one is another, and of a neutral radical", () => {
      const across = standing("CN(C)C1CCC(CC1)N");
      expect(orderedAs(cationAt(across, 0))(cationAt(across, 1))).toHaveProperty("why");
      const m = standing("CN(C)C1=CC=C(C=C1)N");
      // (the molecule itself, not ionised; both N's ionised)
      expect(orderedAs(m)(cationAt(m, 0))).toHaveProperty("why");
      expect(orderedAs(cationAt(m, 0))(cationAt(cationAt(m, 0), 1))).toHaveProperty("why");
      // (an aminyl of two bonds and no charge, and its electron at the N of three bonds, which has one)
      const aminyl = hydrogensOn(standing("CN(C)C1=CC=C(C=C1)[NH]"), (el) => el === "C");
      const bared = { ...aminyl, atoms: aminyl.atoms.map(({ radical: _r, ...a }) => a) };
      expect(orderedAs(cationAt(bared, 1))(cationAt(bared, 0))).toHaveProperty("why");
      // (methylhydroquinone less the H of its one O-H or of the other, neither listed: an H moved, not a charge)
      const quinol = hydrogensOn(standing("CC1=CC(O)=CC=C1O"), (el) => el === "C");
      expect(orderedAs(cationAt(quinol, 0, false, "O"))(cationAt(quinol, 1, false, "O"))).toHaveProperty("why");
    });

    it("acetamidinium, its hydrogens not listed but stated, no charge written, in a rough geometry: an ion for sure", () => {
      const m = hydrogensOn(standing("CC(N)=[NH2+]"), () => false);
      const [f, o] = [m, writtenAs(m, "[C]C(=[N+])[N]")].map((x) => bare(x));
      const stated = (x: Molecule): Molecule => ({ ...x, atoms: x.atoms.map((a) => (a.el === "N" ? { ...a, hCount: 2 } : a)) });
      expect(orderedAs(stated(f))(stated(o))).toEqual({ order: [0, 1, 2, 3] });
      expect(orderedAs(f)(o)).toEqual({ order: [0, 1, 3, 2] });
    });
  });

  it("as much charge in both, written or not: a diamine and its diiminium, two electrons apart, are two", () => {
    const m = asLong(standing("NC1=CC=C(N)C=C1"), ION_LENGTHS);
    const oxidised = writtenAs(m, "[NH2+]=C1C=CC(=[NH2+])C=C1");
    expect(orderedAs(m)(oxidised)).toHaveProperty("why");
    expect(orderedAs(m)(bare(oxidised))).toHaveProperty("why");
    expect(orderedAs(bare(oxidised))(m)).toHaveProperty("why");
    // (and butadiene, and it with two electrons more)
    const diene = standing("C=CC=C");
    expect(orderedAs(diene)(bare(writtenAs(diene, "[CH2-]C=C[CH2-]")))).toHaveProperty("why");
  });

  it("a double bond moved with a hydrogen that is not listed, listed alike: from the other end", () => {
    // (2-pentene, its methyls' hydrogens alone listed: that carbons have theirs is not to be said of the others)
    const pentene = (smiles: string) => {
      const m = standing(smiles);
      const ends = m.bonds.flatMap((b) => (b.a1 % 4 === 0 && b.a1 < 5 && m.atoms[b.a2].el === "H" ? [b.a2] : []));
      const kept = [0, 1, 2, 3, 4, ...ends];
      return { atoms: kept.map((i) => m.atoms[i]), bonds: m.bonds.flatMap((b) => (kept.includes(b.a1) && kept.includes(b.a2) ? [{ ...b, a1: kept.indexOf(b.a1), a2: kept.indexOf(b.a2) }] : [])) };
    };
    const [m, other] = ["CC=CCC", "CCC=CC"].map(pentene);
    expect(m.atoms).toHaveLength(11);
    expect(orderIn(m, other).slice(0, 5)).toEqual([4, 3, 2, 1, 0]);
    // (a propene whose one hydrogen is not listed, at the same places)
    const [one, moved] = ["FC(Cl)=C(F)C(F)Cl", "FC(Cl)C(F)=C(F)Cl"].map((s) => hydrogensOn(standing(s), () => false));
    const found = orderedAs(one)({ ...one, bonds: moved.bonds });
    expect("why" in found || !otherwise(one, moved, found.order).length).toBe(true);
  });

  it("dimethyl sulfoxide, its S-O written single, no charge written: one with S=O, as long", () => {
    const m = asLong(standing("CS(=O)C"), { OS2: 1.5 });
    expect(orderedAs(m)(bare(writtenAs(m, "C[S+]([O-])C")))).toEqual({ order: own(m.atoms.length) });
  });

  it.each(LISTED)("a quinone and a hydroquinone dianion with a CH2 between, %s: no charge goes over it, and each stays on its own", (_, on) => {
    const m = hydrogensOn(standing("O=C1C=C(CC2=CC([O-])=CC=C2[O-])C(=O)C=C1", 2), on);
    for (let seed = 1; seed <= 10; seed++) {
      const other = listed(turned(m, seed), shuffled(m.atoms.length, seed));
      expect(orderIn(m, other).map((x) => other.atoms[x].charge)).toEqual(m.atoms.map((a) => a.charge));
    }
  });

  it("an ion whose two C-O are 0.045 apart, and 0.08 in the other record: each on its own there, and nothing said of ways not tried", () => {
    const m = bare(standing("CCC(=O)[O-]", 2));
    const f = asLong(m, { CO2: 1.235, CO1: 1.28 });
    for (let seed = 1; seed <= 12; seed++) {
      const o = listed(asLong(turned(m, seed), { CO2: 1.22, CO1: 1.3 }), shuffled(m.atoms.length, seed));
      expect(otherwise(f, o, orderIn(f, o))).toEqual([]);
    }
  });

  it("the same of two halves of many ways each, an amidine's of two crowded groups, its hydrogens not listed", () => {
    const arm = "[C]C([C])([C])C(C([C])([C])[C])(C([C])([C])[C])";
    const m = standing(`${arm}N=[C][N]C(C([C])([C])[C])(C([C])([C])[C])C([C])([C])[C]`, 2);
    const [n, c] = [13, 14];
    /** Its C=N and its C-N so long, each with its half. */
    const at = (x: Molecule, double: number, single: number): Molecule => {
      const by = ([[n, double], [c + 1, single]] as const).map(([end, long]) => {
        const v = (["x", "y", "z"] as const).map((k) => x.atoms[end][k] - x.atoms[c][k]);
        return v.map((d) => d * (long / Math.hypot(...v) - 1));
      });
      return { ...x, atoms: x.atoms.map((a, i) => (i === c ? a : { ...a, x: a.x + by[i > c ? 1 : 0][0], y: a.y + by[i > c ? 1 : 0][1], z: a.z + by[i > c ? 1 : 0][2] })) };
    };
    expect([m.atoms.length, m.atoms[n].el, m.atoms[c + 1].el]).toEqual([29, "N", "N"]);
    const f = at(m, 1.3, 1.345);
    for (let seed = 1; seed <= 4; seed++) {
      const o = listed(at(turned(m, seed), 1.285, 1.36), shuffled(29, seed));
      expect(otherwise(f, o, orderIn(f, o))).toEqual([]);
    }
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
