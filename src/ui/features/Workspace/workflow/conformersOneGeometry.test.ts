/**
 * One geometry listed in several orders is one conformer: through *As
 * conformers* and *Duplicates*, and as *Join as conformers* joins them, on
 * made-up geometries of flexible molecules, hydrogens counted
 * (docs/ATOM-MAPPING.md, *One compound, its atoms in another order*).
 */
import { describe, expect, it } from "vitest";
import { inOneOrder } from "../../../../lib/chem/atomOrder";
import { listed, shuffled } from "../../../../lib/chem/atomOrder.fixtures";
import { ARRANGEMENTS, FLEXIBLE, round, standing, turned } from "../../../../lib/chem/geometries.fixtures";
import type { Molecule } from "../../../../lib/chem/molecule";
import { AROMATIC_BOND } from "../../../../lib/chem/perception/kekule";
import { ACID_LENGTHS, ACIDS, asLong, hydrogensOn, ION_LENGTHS, LISTED, MOVED, TWO, writtenAs } from "../../../../lib/chem/writtenForms.fixtures";
import { readStructures } from "../../../../lib/io/structures";
import type { CalcInfo } from "../../../../lib/calc/output";
import type { Molecule3D } from "../store/types";
import { joined } from "../utils/asConformers";
import { calcLevel, frameXyz, setEntries, type SetEntry } from "./entries";
import { runMeno, runMenoInTurns } from "./meno";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { tableRows } from "./setTable";
import { resultsOf } from "./run";
import { atomMapSet } from "./structureSteps";

const onPage = (ms: readonly Molecule[]): Molecule3D[] => ms.map((m, i) => ({ ...(m as unknown as Molecule3D), id: i + 1, at: { x: 0, y: 0 } }));
/** Each told one stereoisomer, as the step asks before it runs. */
const told = (ms: readonly Molecule3D[]): SetEntry[] => setEntries(ms, "molecules").map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } } }));
/** The most any frame after the first lies from it, each atom on its own. */
const furthest = (m: Molecule3D | Omit<Molecule3D, "id" | "at">) => Math.max(...(m.frames ?? []).map((_, f) => rmsd(frameXyz(m, 0), frameXyz(m, f + 1))));

/** The molecules joined as conformers, which they can be. */
function joinedOf(ms: readonly Molecule3D[]) {
  const made = joined(ms);
  if ("why" in made) throw new Error(made.why);
  return made;
}

function asConformers(entries: readonly SetEntry[]) {
  const out = runMeno("as-conformers", entries, "molecules");
  if (!out.ok) throw new Error(out.said);
  return out;
}

describe("a geometry listed in another order is no other conformer", () => {
  it.each([
    ...FLEXIBLE.map(([name, smiles]) => [name, () => standing(smiles)] as const),
    ...ARRANGEMENTS.map(([name, directions]) => [`carbonyls round an iron, ${name}`, () => round("Fe", directions, [["C", "O"]], 0.05)] as const),
  ])("%s, in twenty orders: every frame at an RMSD of 0.000, and one conformer left", (_, made) => {
    const m = made();
    const others = Array.from({ length: 20 }, (_, i) => listed(m, shuffled(m.atoms.length, i + 1)));
    expect(others.some((o) => inOneOrder(m, o))).toBe(false);
    const ms = onPage([m, ...others]);
    const out = asConformers(told(ms));
    expect(out.said).toBe(`1 compound \u00b7 ${ms.length} \u00b7 atoms of ${others.length} put in the first's order`);
    const { molecules } = resultsOf(out, "as-conformers");
    expect(molecules).toHaveLength(1);
    expect(molecules[0].frames).toHaveLength(others.length);
    expect(furthest(molecules[0])).toBeLessThan(0.0005);
    const once = runMeno("duplicates", out.kept, "conformers");
    if (!once.ok) throw new Error(once.said);
    expect(once.kept).toHaveLength(1);
    const join = joinedOf(ms);
    expect(join.said).toBe(`Joined as conformers: atoms of ${others.length} frames put in the first's order.`);
    expect(furthest(join.set)).toBeLessThan(0.0005);
  });

  it("done in turns that let the page go on, before each record and inside it, comes to the same", async () => {
    const m = standing("CCOCC");
    const entries = told(onPage([m, ...[1, 2, 3, 4, 5].map((seed) => listed(turned(m, seed), shuffled(m.atoms.length, seed)))]));
    const done: number[] = [];
    let pauses = 0;
    const how = { onDone: (n: number) => done.push(n), pause: async () => void pauses++, slice: 0, tell: 0, now: () => 0 };
    expect(await runMenoInTurns("as-conformers", entries, "molecules", undefined, undefined, how)).toEqual(runMeno("as-conformers", entries, "molecules"));
    expect([...new Set(done)]).toEqual([1, 2, 3, 4, 5]);
    expect(pauses).toBeGreaterThan(5);
    expect(await runMenoInTurns("as-conformers", entries, "molecules", undefined, undefined, { ...how, stopped: () => true })).toBeNull();
    // (and stopped inside one: of two records, the first turn is before the second is looked at)
    const waters = "O.O.O.O.O.O.O";
    const two = told(onPage([standing(waters), listed(standing(waters, 2), shuffled(21, 1))]));
    pauses = 0;
    expect(await runMenoInTurns("as-conformers", two, "molecules", undefined, undefined, how)).not.toBeNull();
    expect(pauses).toBeGreaterThan(20);
    pauses = 0;
    expect(await runMenoInTurns("as-conformers", two, "molecules", undefined, undefined, { ...how, stopped: () => pauses > 10 })).toBeNull();
    expect(pauses).toBe(11);
  });

  it("read from files that give no bonds, each molecule's found from its distances", () => {
    const xyz = (m: Molecule) => `${m.atoms.length}\nmade up\n${m.atoms.map((a) => [a.el, a.x.toFixed(5), a.y.toFixed(5), a.z.toFixed(5)].join(" ")).join("\n")}\n`;
    const read = (m: Molecule) => readStructures("xyz", "made-up.xyz", xyz(m)).molecules3d![0] as unknown as Molecule;
    for (const name of ["triethylamine", "2-butene", "dimethyl malonate", "glycerol", "N-methylguanidine", "three waters", "2,2'-dimethylbiphenyl"]) {
      const m = standing(FLEXIBLE.find(([n]) => n === name)![1]);
      const ms = onPage([m, ...[1, 2, 3, 4].map((seed) => listed(m, shuffled(m.atoms.length, seed)))].map(read));
      expect([name, ms[0].bonds.length]).toEqual([name, m.bonds.length]);
      const { molecules } = resultsOf(asConformers(told(ms)), "as-conformers");
      expect([name, molecules.length]).toEqual([name, 1]);
      expect(furthest(molecules[0])).toBeLessThan(0.0005);
    }
  });

  it.each(["CCOCC", "CCN(CC)CC", "COC(=O)CC(=O)OC", "O.O.O"])("%s mapped onto itself by Atom map, as molecules and as one's conformers: each atom where it was", (smiles) => {
    const m = standing(smiles);
    const others = told(onPage([1, 2, 3, 4].map((seed) => listed(m, shuffled(m.atoms.length, seed)))));
    for (const holds of ["molecules", "conformers"] as const) {
      const set = holds === "molecules" ? others : others.map((e, i) => ({ ...e, compound: 0, number: i + 1 }));
      const out = atomMapSet(set, told(onPage([m])), holds, { maps: "first", bonds: "same", reference: "one", moleculesAre: "each", referenceIs: "each" });
      if (!out.ok) throw new Error(out.said);
      expect(out.kept).toHaveLength(4);
      for (const e of out.kept) expect(rmsd(m.atoms.flatMap((a) => [a.x, a.y, a.z]), e.xyz)).toBeLessThan(0.0005);
    }
  });

  it("where equal atoms can be matched in more ways than are tried, the step says that a nearer one could be missed", () => {
    const waters = Array(12).fill("O").join(".");
    const [a, b] = [standing(waters), listed(standing(waters, 2), shuffled(36, 4))];
    expect(asConformers(told(onPage([a, b]))).said).toBe("1 compound \u00b7 2 \u00b7 atoms of 1 put in the first's order \u00b7 1 entry has too many ways to match equal atoms to try them all: a nearer one could be missed");
    expect(asConformers(told(onPage([a, listed(a, shuffled(36, 4))]))).said).toBe("1 compound \u00b7 2 \u00b7 atoms of 1 put in the first's order");
  });
});

describe("conformers listed in one order stay as they are listed", () => {
  it.each([
    ["dibenzylamine", "C1=CC=CC=C1CNCC2=CC=CC=C2"],
    ["cyclohexane", "C1CCCCC1"],
  ])("%s, six conformers, the last five with one CH2's hydrogens the other way: each as near the first as with these two in their places, or nearer, in a set and joined", (_, smiles) => {
    const m = standing(smiles);
    const c = m.atoms.findIndex((a, i) => a.el === "C" && m.bonds.filter((b) => b.a2 === i || b.a1 === i).length === 4);
    const [h, k] = m.bonds.flatMap((b) => (b.a1 === c && m.atoms[b.a2].el === "H" ? [b.a2] : []));
    const exchange = m.atoms.map((_, i) => (i === h ? k : i === k ? h : i));
    const records = [m, ...[1, 2, 3, 4, 5].map((seed) => ({ atoms: exchange.map((a) => turned(m, seed).atoms[a]), bonds: m.bonds }))];
    const want = [m, ...[1, 2, 3, 4, 5].map((seed) => turned(m, seed))].map((x) => x.atoms.flatMap((a) => [a.x, a.y, a.z]));
    const { molecules } = resultsOf(asConformers(told(onPage(records))), "as-conformers");
    for (const set of [molecules[0], joinedOf(onPage(records)).set])
      want.forEach((w, f) => {
        const at = frameXyz(set, f);
        expect(rmsd(want[0], at)).toBeLessThan(rmsd(want[0], w) + 1e-6);
        // (its own places, every one, and every bond as long as it was)
        const sorted = (xyz: readonly number[]) => m.atoms.map((a, i) => [a.el, ...xyz.slice(3 * i, 3 * i + 3).map((v) => v.toFixed(6))].join()).sort();
        expect(sorted(at)).toEqual(sorted(w));
        for (const { a1, a2 } of m.bonds) expect(Math.hypot(...[0, 1, 2].map((d) => at[3 * a1 + d] - at[3 * a2 + d]))).toBeLessThan(1.7);
      });
    // (one geometry listed so: these two, and no other atom)
    const [, one] = resultsOf(asConformers(told(onPage([m, { atoms: exchange.map((a) => m.atoms[a]), bonds: m.bonds }]))), "as-conformers").molecules.map((x) => [frameXyz(x, 0), frameXyz(x, 1)])[0];
    expect(one).toEqual(want[0]);
  });
});

describe("atoms held in a calculation, listed in any order, are the same atoms held", () => {
  const calc = (held: number[]): CalcInfo => ({ program: "Invented", method: "M", readers: ["invented 1.0.0"], held }) as unknown as CalcInfo;

  it("two records of one calculation, the second in another order with its two held atoms named the other way about: conformers of one compound", () => {
    expect(calcLevel(calc([3, 1]))).toBe(calcLevel(calc([1, 3])));
    expect(calcLevel(calc([1, 3]))).not.toBe(calcLevel(calc([1, 2])));
    const m = standing("CCO");
    const order = [2, 8, 0, 5, 1, 7, 3, 4, 6];
    const [a, b] = told(onPage([m, listed(turned(m, 1), order)]));
    for (const held of [[4, 0], [0, 4]]) {
      // (atom 1 and atom 3 of the first, C and O, are the second's 5th and 1st)
      const out = runMeno("as-conformers", [{ ...a, energy: -1, calc: calc([1, 2]) }, { ...b, energy: -2, calc: calc(held) }], "molecules");
      expect(out).toMatchObject({ ok: true, said: "1 compound \u00b7 2 \u00b7 atoms of 1 put in the first's order" });
    }
    const other = runMeno("as-conformers", [{ ...a, energy: -1, calc: calc([1, 2]) }, { ...b, energy: -2, calc: calc([2, 0]) }], "molecules");
    expect(other.ok).toBe(false);
  });
});

it("three ligands on a metal, which stands on their other side in the second record: kept as they stand, and the step and Join say what they can", () => {
  const complex = (up: number): Molecule => ({
    atoms: ([["Fe", 0, 0, up], ["Br", 0, 2.3, 0], ["O", 1.6, -0.9, 0], ["O", -1.6, -0.9, 0], ["F", 2.3, -1.3, 1.2], ["F", -2.3, -1.3, 1.2]] as const).map(([el, x, y, z]) => ({ el, x, y, z })),
    bonds: [[0, 1], [0, 2], [0, 3], [2, 4], [3, 5]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
  });
  expect(asConformers(told(onPage([complex(0.6), listed(complex(-0.6), shuffled(6, 1))]))).said).toBe(
    "1 compound \u00b7 2 \u00b7 atoms of 1 put in the first's order \u00b7 1 entry would lie nearer its compound's first with a metal's ligands the other way round: kept as it stands",
  );
  expect(joinedOf(onPage([complex(0.6), complex(-0.6)])).said).toBeNull();
});

describe("a ring whose double bonds stay where they are", () => {
  /** 1,2-Dichlorocyclooctatetraene, a tub: its chlorines across a double bond, 1.34 long, or (`across`) across a single one, 1.47. */
  const tub = (across: boolean): Molecule => {
    const s = across ? 1 : 0;
    const eight = Array.from({ length: 8 }, (_, k) => ({ k, a: (k * Math.PI) / 4 + ((k + s) % 2 ? -0.03 : 0.03), up: (k - s + 8) % 4 < 2 ? 1 : -1 }));
    return {
      atoms: [
        ...eight.map(({ a, up }) => ({ el: "C", x: 1.83 * Math.cos(a), y: 1.83 * Math.sin(a), z: 0.37 * up })),
        ...eight.map(({ k, a, up }) => ({ el: k < 2 ? "Cl" : "H", x: 2.85 * Math.cos(a), y: 2.85 * Math.sin(a), z: 0.7 * up })),
      ],
      bonds: [...eight.map(({ k }) => ({ a1: k, a2: (k + 1) % 8, order: (k + s) % 2 ? 1 : 2 })), ...eight.map(({ k }) => ({ a1: k, a2: k + 8, order: 1 }))],
    };
  };

  it("two that differ by them are two structures: no set, listed alike or not", () => {
    const [a, b] = [tub(false), tub(true)];
    for (const other of [b, listed(b, shuffled(16, 3))]) expect(runMeno("as-conformers", told(onPage([a, other])), "molecules")).toEqual({
      ok: false,
      said: "Compound a: which atom of entry 2 is which of entry 1 is not certain: no way to match its atoms with the first's keeps every centre and double bond as the first has them",
    });
    expect(asConformers(told(onPage([a, listed(a, shuffled(16, 3))]))).said).toBe("1 compound \u00b7 2 \u00b7 atoms of 1 put in the first's order");
  });
});

describe("a double bond and a charge written at another place, the atoms listed alike", () => {
  /** `m` with every atom moved a little, by up to 0.005 each way: another run's geometry of it. */
  const nudged = (m: Molecule): Molecule => ({ ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.005 * Math.sin(7 * i + 1), y: a.y + 0.005 * Math.sin(11 * i + 2), z: a.z + 0.005 * Math.sin(13 * i + 3) })) });

  it.each(MOVED)("%s, one conformer twice: each frame as it is listed by As conformers and by Join, nothing said, and one conformer", (_, one, other) => {
    const m = standing(one);
    const again = writtenAs(nudged(m), other);
    const ms = onPage([m, again]);
    const own = again.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const out = asConformers(told(ms));
    expect(out.said).toBe("1 compound \u00b7 2");
    const join = joinedOf(ms);
    expect(join.said).toBeNull();
    for (const set of [resultsOf(out, "as-conformers").molecules[0], join.set]) expect(frameXyz(set, 1)).toEqual(own);
    const once = runMeno("duplicates", out.kept, "conformers");
    expect(once.ok && once.kept.length).toBe(1);
  });
});

describe("the hydrogen of an acid's O-H not listed", () => {
  /** How many of a set's frames after the first have a bond of `m`'s on one longer or shorter by more than 0.04. */
  const onAnother = (m: Molecule, xyz: readonly number[]) => m.bonds.some(({ a1, a2 }) => Math.abs(Math.hypot(...[0, 1, 2].map((d) => xyz[3 * a1 + d] - xyz[3 * a2 + d])) - Math.hypot(m.atoms[a1].x - m.atoms[a2].x, m.atoms[a1].y - m.atoms[a2].y, m.atoms[a1].z - m.atoms[a2].z)) > 0.04);
  const eight = [1, 2, 3, 4, 5, 6, 7, 8];

  describe.each(Object.entries(ACID_LENGTHS))("its lengths as %s", (_, lengths) => {
    it.each(ACIDS)("%s, eight conformers in other orders: no C=O on a C-OH in any frame, by As conformers, by Join, by Atom map", (_, smiles) => {
      for (const [mode, on] of LISTED) {
        const m = asLong(hydrogensOn(standing(smiles, 3), on), lengths);
        const others = eight.map((seed) => listed(turned(m, seed), shuffled(m.atoms.length, seed)));
        const { molecules } = resultsOf(asConformers(told(onPage([m, ...others]))), "as-conformers");
        expect(molecules).toHaveLength(1);
        const join = joinedOf(onPage([m, ...others])).set;
        for (const set of [molecules[0], join]) expect([mode, eight.filter((f) => onAnother(m, frameXyz(set, f)))]).toEqual([mode, []]);
        // (Atom map asks for hydrogens)
        if (!m.atoms.some((a) => a.el === "H")) continue;
        const set = told(onPage([m, ...others])).map((e, i) => ({ ...e, compound: 0, number: i + 1 }));
        const out = atomMapSet(set, told(onPage([m])), "conformers", { maps: "first", bonds: "change", reference: "one", moleculesAre: "each", referenceIs: "each" });
        if (!out.ok) throw new Error(out.said);
        expect([mode, out.kept.length, out.kept.filter((e) => e.compound !== 0 || onAnother(m, e.xyz)).length]).toEqual([mode, 9, 0]);
      }
    });
  });

  it("3-chloropropanoic acid, listed alike but for the two hydrogens of one CH2: these change places, and its oxygens never", () => {
    const m = asLong(hydrogensOn(standing("OC(=O)CCCl", 3), (el) => el === "C"), ACID_LENGTHS.computed);
    const [h, k] = m.bonds.flatMap((b) => (b.a1 === 3 && m.atoms[b.a2].el === "H" ? [b.a2] : []));
    const exchange = m.atoms.map((_, i) => (i === h ? k : i === k ? h : i));
    const others = eight.map((seed) => ({ atoms: exchange.map((a) => turned(m, seed).atoms[a]), bonds: m.bonds }));
    const { set, said } = joinedOf(onPage([m, ...others]));
    expect(said).toBe("Joined as conformers: atoms of 8 frames put in the first's order.");
    expect(eight.filter((f) => onAnother(m, frameXyz(set, f)))).toEqual([]);
  });

  it.each(TWO)("%s, whichever hydrogens are listed: never one compound's conformers, nor joined", (_, one, other) => {
    for (const [, on] of LISTED) {
      const ms = onPage([one, other].map((s) => asLong(hydrogensOn(standing(s), on), ACID_LENGTHS.computed)));
      const out = runMeno("as-conformers", told(ms), "molecules");
      expect(!out.ok || resultsOf(out, "as-conformers").molecules.length === 2).toBe(true);
      expect(joined(ms)).toHaveProperty("why");
    }
  });

  it.each(LISTED)("an ion whose charge is not written, %s: its two ends as listed, nothing said - but an amidinium's with no N-H listed", (_, on) => {
    for (const [one, other] of [["CC(Cl)C(=O)[O-]", "CC(Cl)C([O-])=O"], ["CC[N+](=O)[O-]", "CC[N+]([O-])=O"], ["CCS(=O)(=O)[O-]", "CCS([O-])(=O)=O"], ["COP(=O)([O-])OC", "COP([O-])(=O)OC"], ["CC(N)=[NH2+]", "CC(=[NH2+])N"], ["NC(N)=[NH2+]", "NC(=[NH2+])N"]]) {
      const m = asLong(standing(one), ION_LENGTHS);
      const [a, b] = [m, writtenAs(m, other)].map((x) => hydrogensOn({ ...x, atoms: x.atoms.map(({ charge: _, ...y }) => y) }, on));
      // (with no hydrogen on an N either, an amidinium may be an amidine: one compound still, its bonds as they are written)
      if (/^[CN]C\(N\)/.test(one) && !on("N")) {
        expect(joinedOf(onPage([a, b])).said).toBe("Joined as conformers: atoms of 1 frame put in the first's order.");
        expect(resultsOf(asConformers(told(onPage([a, b]))), "as-conformers").molecules).toHaveLength(1);
        continue;
      }
      expect(joinedOf(onPage([a, b])).said).toBeNull();
      const out = asConformers(told(onPage([a, b])));
      expect(out.said).toBe("1 compound \u00b7 2");
      expect(furthest(resultsOf(out, "as-conformers").molecules[0])).toBeLessThan(0.0005);
    }
  });
});

describe("aromatic bonds (type 4) in one record, double and single ones in the other", () => {
  it.each([
    ["toluene", "C1=CC=CC=C1C", 6],
    ["pyridine", "C1=CC=CC=N1", 6],
    ["4-chloronitrobenzene", "C1=CC(Cl)=CC=C1[N+](=O)[O-]", 7],
    ["naphthalene", "C1=CC=C2C=CC=CC2=C1", 10],
  ])("%s, one conformer twice, either listed first: as listed, nothing said, by As conformers and by Join; in another order each atom on itself", (_, smiles, ring) => {
    const m = standing(smiles);
    const n = m.atoms.length;
    const inRing = (a: number) => a < ring && m.atoms[a].el !== "Cl";
    const aromatic = { ...m, bonds: m.bonds.map((b) => (inRing(b.a1) && inRing(b.a2) ? { ...b, order: AROMATIC_BOND } : b)) };
    expect(aromatic.bonds.filter((b) => b.order === AROMATIC_BOND)).toHaveLength(ring === 10 ? 11 : 6);
    const own = m.atoms.flatMap((a) => [a.x, a.y, a.z]);
    for (const [first, second] of [[m, aromatic], [aromatic, m]]) {
      const out = asConformers(told(onPage([first, second])));
      expect(out.said).toBe("1 compound \u00b7 2");
      const join = joinedOf(onPage([first, second]));
      expect(join.said).toBeNull();
      for (const set of [resultsOf(out, "as-conformers").molecules[0], join.set]) expect(frameXyz(set, 1)).toEqual(own);
      const otherwise = onPage([first, listed(second, shuffled(n, 3))]);
      expect(furthest(resultsOf(asConformers(told(otherwise)), "as-conformers").molecules[0])).toBeLessThan(0.0005);
      expect(furthest(joinedOf(otherwise).set)).toBeLessThan(0.0005);
    }
  });
});

describe("what Join as conformers says of it", () => {
  const set = (...ms: Molecule[]) => onPage(ms);

  it("nothing where every atom is at its own as listed; how many frames had atoms exchanged", () => {
    const m = standing("CCCC");
    const [h, k] = m.bonds.flatMap((b) => (b.a1 === 1 && m.atoms[b.a2].el === "H" ? [b.a2] : []));
    const other = { ...m, atoms: m.atoms.map((_, i) => m.atoms[i === h ? k : i === k ? h : i]) };
    expect(joinedOf(set(m, turned(m, 1), m)).said).toBeNull();
    expect(joinedOf(set(m, other)).said).toBe("Joined as conformers: atoms of 1 frame put in the first's order.");
    expect(joinedOf(set(m, other, m, other)).said).toBe("Joined as conformers: atoms of 2 frames put in the first's order.");
    expect(furthest(joinedOf(set(m, other, m, other)).set)).toBeLessThan(0.0005);
  });

  it("a frame that no order has as the first is: left as listed, and said", () => {
    const m = standing("CC(F)(Cl)Br");
    const mirror = { ...m, atoms: m.atoms.map((a) => ({ ...a, z: -a.z })) };
    const join = joinedOf(set(m, mirror));
    expect(join.said).toBe("Joined as conformers: 1 frame has a centre or double bond the other way round than its compound's first: atoms left as listed.");
    expect(frameXyz(join.set, 1)).toEqual(mirror.atoms.flatMap((a) => [a.x, a.y, a.z]));
  });

  it("which atom is which not certain in one frame: no set, and why", () => {
    const m = standing("CC(F)(Cl)Br");
    const mirror = listed({ ...m, atoms: m.atoms.map((a) => ({ ...a, z: -a.z })) }, shuffled(8, 3));
    expect(joined(set(m, mirror))).toEqual({
      why: "Not joined as conformers: which atom of one selected molecule is which of another is not certain: no way to match its atoms with the first's keeps every centre and double bond as the first has them.",
    });
  });
});

describe("the frames of one XYZ file taken as conformers", () => {
  // (a made-up H-O-O-H turned about its O-O by three angles, each frame with a comment of its own)
  const frame = (comment: string, deg: number) => {
    const t = (deg * Math.PI) / 180;
    const at = (x: number, y: number, z: number) => [x, y, z].map((v) => v.toFixed(5)).join(" ");
    return `4\n${comment}\nO ${at(0, 0, 0)}\nO ${at(1.45, 0, 0)}\nH ${at(-0.2, 0.94, 0)}\nH ${at(1.65, 0.94 * Math.cos(t), 0.94 * Math.sin(t))}\n`;
  };
  const read = (comments: readonly string[]) => {
    const text = comments.map((c, i) => frame(c, 60 + 50 * i)).join("");
    return onPage(readStructures("xyz", "three.xyz", text).molecules3d as unknown as Molecule[]);
  };
  const asSet = (ms: readonly Molecule3D[]) => resultsOf(asConformers(setEntries(ms, "molecules").map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } } }))), "as-conformers").molecules;

  it("each kept one's row has its own comment, not the first's - and so on through a further step", () => {
    const comments = ["made up, E = -155.046", "made up, E = -155.041", "made up, E = -155.039"];
    const molecules = asSet(read(comments));
    expect(molecules).toHaveLength(1);
    const names = (ms: readonly Omit<Molecule3D, "id" | "at">[]) => tableRows(onPage(ms as unknown as Molecule[]), "conformers").map((r) => r.name);
    expect(names(molecules)).toEqual(comments);
    // (their energies are no part of it: not in Meno's own form, they are words)
    expect(molecules[0].energies).toBeUndefined();
    const again = runMeno("duplicates", setEntries(onPage(molecules as unknown as Molecule[]), "conformers"), "conformers");
    if (!again.ok) throw new Error(again.said);
    expect(names(resultsOf(again, "duplicates").molecules)).toEqual(comments);
  });

  it("a frame with no comment is named by its file, as it was, never by the first's comment; all alike, no name is any one frame's", () => {
    const some = asSet(read(["first", "", "third"]));
    expect(some[0].frameNames).toEqual(["first", "three.xyz", "third"]);
    // (one with no name at all beside named ones: none, and the set takes no name that would say one for it)
    const [one, two, three] = setEntries(read(["first", "second", "third"]), "molecules").map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } } }));
    const without = resultsOf(asConformers([one, { ...two, name: undefined }, three]), "as-conformers").molecules[0];
    expect([without.frameNames, without.name]).toEqual([["first", "", "third"], undefined]);
    const none = asSet(read(["", "", ""]));
    expect(none[0]).not.toHaveProperty("frameNames");
    expect(none[0].name).toBe("three.xyz");
  });
});
