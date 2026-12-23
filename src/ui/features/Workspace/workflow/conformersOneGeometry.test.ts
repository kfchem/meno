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
import { readStructures } from "../../../../lib/io/structures";
import type { CalcInfo } from "../../../../lib/calc/output";
import type { Molecule3D } from "../store/types";
import { joined } from "../utils/asConformers";
import { calcLevel, frameXyz, setEntries, type SetEntry } from "./entries";
import { runMeno, runMenoInTurns } from "./meno";
import { rmsd } from "./rmsd";
import { resultsOf } from "./run";
import { atomMapSet } from "./structureSteps";

const onPage = (ms: readonly Molecule[]): Molecule3D[] => ms.map((m, i) => ({ ...(m as unknown as Molecule3D), id: i + 1, at: { x: 0, y: 0 } }));
/** Each told one stereoisomer, as the step asks before it runs. */
const told = (ms: readonly Molecule3D[]): SetEntry[] => setEntries(ms, "molecules").map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } } }));
/** The most any frame after the first lies from it, each atom on its own. */
const furthest = (m: Molecule3D | Omit<Molecule3D, "id" | "at">) => Math.max(...(m.frames ?? []).map((_, f) => rmsd(frameXyz(m, 0), frameXyz(m, f + 1))));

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
    expect(furthest(joined(ms))).toBeLessThan(0.0005);
  });

  it("done in turns that let the page go on, as many as there are records, comes to the same", async () => {
    const m = standing("CCOCC");
    const entries = told(onPage([m, ...[1, 2, 3, 4, 5].map((seed) => listed(turned(m, seed), shuffled(m.atoms.length, seed)))]));
    const done: number[] = [];
    let pauses = 0;
    const how = { onDone: (n: number) => done.push(n), pause: async () => void pauses++, slice: 0, tell: 0, now: () => 0 };
    expect(await runMenoInTurns("as-conformers", entries, "molecules", undefined, undefined, how)).toEqual(runMeno("as-conformers", entries, "molecules"));
    expect([pauses, done]).toEqual([5, [1, 2, 3, 4, 5]]);
    expect(await runMenoInTurns("as-conformers", entries, "molecules", undefined, undefined, { ...how, stopped: () => true })).toBeNull();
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
  ])("%s, six conformers, the last five with one CH2's hydrogens the other way: these two alone, in a set and joined", (_, smiles) => {
    const m = standing(smiles);
    const c = m.atoms.findIndex((a, i) => a.el === "C" && m.bonds.filter((b) => b.a2 === i || b.a1 === i).length === 4);
    const [h, k] = m.bonds.flatMap((b) => (b.a1 === c && m.atoms[b.a2].el === "H" ? [b.a2] : []));
    const exchange = m.atoms.map((_, i) => (i === h ? k : i === k ? h : i));
    const records = [m, ...[1, 2, 3, 4, 5].map((seed) => ({ atoms: exchange.map((a) => turned(m, seed).atoms[a]), bonds: m.bonds }))];
    const want = [m, ...[1, 2, 3, 4, 5].map((seed) => turned(m, seed))].map((x) => x.atoms.flatMap((a) => [a.x, a.y, a.z]));
    const { molecules } = resultsOf(asConformers(told(onPage(records))), "as-conformers");
    for (const set of [molecules[0], joined(onPage(records))]) expect(want.map((_, f) => frameXyz(set, f))).toEqual(want);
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
