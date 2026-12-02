import { describe, expect, it, vi } from "vitest";
import { forgetLaidOut } from "../../../../lib/layout/engine";
import { MENO } from "../../../../lib/chem/style";
import { readSmiles } from "../../../../lib/chem/smiles";
import type { Model } from "../store/types";
import { readMarks } from "../utils/figures";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { metalPairsIn } from "./fromSmiles";

// A typed SMILES's mark at a metal (lib/chem/smiles `pairsMarked`, chem/fromSmiles `metalPairsIn`, `marksKept`) through the typed
// route itself, the plugin stood in for: what it answers is a block each test sets (found in review).

/** What the plugin answers to a SMILES: a block set by the test. */
let blockOf = "";
vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string) => (op === "from_smiles" ? { molblock: blockOf } : { read: true, elements: [] }),
  }),
}));

function spokeBlock(spokes: ([string, number] | "metal")[], metal: string, charge = 0, extra: [number, number][] = []): string {
  const f = (v: number) => v.toFixed(4).padStart(10);
  const at = spokes.findIndex((s) => s === "metal");
  const atoms = spokes.map((s) => (s === "metal" ? `${f(0)}${f(0)}${f(0)} ${metal.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0` : `${f(1.5 * Math.cos((s[1] * Math.PI) / 180))}${f(1.5 * Math.sin((s[1] * Math.PI) / 180))}${f(0)} ${s[0].padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`));
  const bonds = [...spokes.flatMap((s, k) => (s === "metal" ? [] : [`${String(at + 1).padStart(3)}${String(k + 1).padStart(3)}  1  0`])), ...extra.map(([a, b]) => `${String(a + 1).padStart(3)}${String(b + 1).padStart(3)}  1  0`)];
  return ["", "  test", "", `${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`, ...atoms, ...bonds, ...(charge ? [`M  CHG  1 ${String(at + 1).padStart(3)}${String(charge).padStart(4)}`] : []), "M  END", ""].join("\n");
}
const metalMarked = (m: Model, metal: string) => readMarks(m).atoms.get(m.atoms.find((a) => a.el === metal)!.id);

describe("a typed SMILES's mark at a metal, through structureFromSmiles itself", () => {
  it("a marked metal the finished drawing has the pairs of is given (no mark); one it has other pairs of is marked not given", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    // (trans-[CoCl2(NH3)4]+, the mark says the Cl across each other; drawn so)
    blockOf = spokeBlock([["Cl", 180], "metal", ["N", 60], ["N", 120], ["N", 240], ["N", 300], ["Cl", 0]], "Co", 1);
    const kept = await structureFromSmiles("Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", MENO);
    expect(metalMarked(kept, "Co")).toBeUndefined();
    // (the mark says the first Cl is across an N; the plugin's picture has the two Cl across each other)
    blockOf = spokeBlock([["Cl", 180], "metal", ["Cl", 0], ["N", 60], ["N", 120], ["N", 240], ["N", 300]], "Co", 1);
    const wrong = await structureFromSmiles("Cl[Co@OH1+](Cl)([NH3])([NH3])([NH3])[NH3]", MENO);
    expect(metalMarked(wrong, "Co")).toBe(ARRANGEMENT_SAID);
  });
});

describe("metalPairsIn reads the pairs only of a block that is the SMILES's own atoms and bonds", () => {
  it("a block with the same atoms and one more bond: none", () => {
    const smiles = "Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl";
    const spokes: ([string, number] | "metal")[] = [["Cl", 180], "metal", ["N", 60], ["N", 120], ["N", 240], ["N", 300], ["Cl", 0]];
    expect(metalPairsIn(smiles, spokeBlock(spokes, "Co", 1))).toHaveLength(1);
    expect(metalPairsIn(smiles, spokeBlock(spokes, "Co", 1, [[2, 3]]))).toEqual([]);
    expect(metalPairsIn(smiles, spokeBlock(spokes, "Co", 1, [[0, 6]]))).toEqual([]);
  });
});

describe("the largest chelate ring a mark cannot put across (seven atoms with the metal)", () => {
  it("a ring of seven is refused, of eight read", () => {
    expect(() => readSmiles("[Co@OH1+]123456.[NH2]1CCCC[NH2]6.Cl2.Cl3.[NH3]4.[NH3]5", { metalMarks: true })).toThrow(/two ends of one chelate across/);
    expect(readSmiles("[Co@OH1+]123456.[NH2]1CCCCC[NH2]6.Cl2.Cl3.[NH3]4.[NH3]5", { metalMarks: true }).arrangements).toHaveLength(1);
  });
});

describe("a chelated metal the mark gives the pairs of, through structureFromSmiles itself", () => {
  it("cis-[Co(en)2Cl2]+ in the plugin's earlier picture (the N an X, the Cl side by side) is given, not marked", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    const f = (v: number) => v.toFixed(4).padStart(10);
    const at = (deg: number, r = 1.5) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
    const places = [[0, 0], at(75), at(105), at(45), at(25, 2.6), at(335, 2.6), at(315), at(135), at(155, 2.6), at(205, 2.6), at(225)];
    const els = ["Co", "Cl", "Cl", "N", "C", "C", "N", "N", "C", "C", "N"];
    const bonds = [[0, 1], [0, 2], [0, 3], [3, 4], [4, 5], [5, 6], [0, 6], [0, 7], [7, 8], [8, 9], [9, 10], [0, 10]];
    blockOf = ["", "  test", "", `${String(els.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
      ...els.map((el, k) => `${f(places[k][0])}${f(places[k][1])}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
      ...bonds.map(([a, b]) => `${String(a + 1).padStart(3)}${String(b + 1).padStart(3)}  1  0`), "M  CHG  1   1   1", "M  END", ""].join("\n");
    const kept = await structureFromSmiles("[Co@OH1+]123456.Cl1.Cl2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6", MENO);
    expect(metalMarked(kept, "Co")).toBeUndefined();
  });
});

/** A MOL block of `els` at `places` (in the SMILES's order), joined by `bonds` (0-based, single); `charges` by atom (0-based). */
function placedBlock(els: string[], places: number[][], bonds: [number, number][], charges: [number, number][] = []): string {
  const f = (v: number) => v.toFixed(4).padStart(10);
  return ["", "  test", "", `${String(els.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
    ...els.map((el, k) => `${f(places[k][0])}${f(places[k][1])}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map(([a, b]) => `${String(a + 1).padStart(3)}${String(b + 1).padStart(3)}  1  0`),
    ...charges.map(([at, c]) => `M  CHG  1 ${String(at + 1).padStart(3)}${String(c).padStart(4)}`), "M  END", ""].join("\n");
}

describe("a metal's mark in a typed SMILES is read by Meno's one SMILES reader alone", () => {
  // (OpenSMILES: a square-planar mark's four neighbours, in the order written - the atom before, ring closures as their digits come,
  //  then the branches and the atom after - trace the square: @SP1 a U (a-b-c-d round it, so a across c and b across d), @SP2 a 4
  //  (a across b), @SP3 a Z (a across d))

  it("a trans-spanning chelate of eight ring atoms: its mark read, the drawing with the mark's pairs given, one with others marked", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    // (Cl[Pt@SP1-2]1(Cl)OCCCCCO1, a Pt(II) with two chlorides and pentane-1,5-diolate: Cl0 Pt1 Cl2 O3 C4-C8 O9. Pt's neighbours as
    //  written: Cl0 (before), O9 (ring closure 1), Cl2 (branch), O3 (after). @SP1, a U: Cl0 across Cl2, O9 across O3 - trans, the diolate
    //  spanning the Pt by its ring of eight (Pt, two O, five C), more than the seven a chelate across cannot pass)
    const smiles = "Cl[Pt@SP1-2]1(Cl)OCCCCCO1";
    const els = ["Cl", "Pt", "Cl", "O", "C", "C", "C", "C", "C", "O"];
    const bonds: [number, number][] = [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 1]];
    expect(metalPairsIn(smiles, placedBlock(els, els.map(() => [0, 0]), bonds))).toEqual([{ metal: 1, pairs: [[0, 2], [9, 3]] }]);
    // (drawn trans: the Cl left and right, the O up and down, the chain round the right)
    const arc = [[1.6, 2.4], [3.2, 1.8], [3.8, 0], [3.2, -1.8], [1.6, -2.4]];
    blockOf = placedBlock(els, [[-1.5, 0], [0, 0], [1.5, 0], [0, 1.5], ...arc, [0, -1.5]], bonds, [[1, -2]]);
    expect(metalMarked(await structureFromSmiles(smiles, MENO), "Pt")).toBeUndefined();
    // (drawn cis: the second Cl up, the first O right - across the first Cl - so the pairs are Cl0-O3 and Cl2-O9, not the mark's)
    const low = [[2.6, -0.4], [3.2, -1.8], [2.4, -3.1], [1.0, -3.4], [-0.2, -2.8]];
    blockOf = placedBlock(els, [[-1.5, 0], [0, 0], [0, 1.5], [1.5, 0], ...low, [0, -1.5]], bonds, [[1, -2]]);
    expect(metalMarked(await structureFromSmiles(smiles, MENO), "Pt")).toBe(ARRANGEMENT_SAID);
  });

  it("a SMILES the reader refuses gives no metal of it: the other metal's mark it cannot read leaves the first not given, marked", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    // (Cl[Pt@SP1-2](Cl)(Br)Br: the Pt's neighbours Cl0, Cl2, Br3, Br4; @SP1, a U: Cl0 across Br3, Cl2 across Br4 - cis-[PtCl2Br2]2-.
    //  Beside it [Pd@-2] on four neighbours, a tetrahedral mark at a square-planar metal, which states no pairs: the reader refuses the text)
    const smiles = "Cl[Pt@SP1-2](Cl)(Br)Br.Cl[Pd@-2](Cl)(Br)Br";
    const els = ["Cl", "Pt", "Cl", "Br", "Br", "Cl", "Pd", "Cl", "Br", "Br"];
    const bonds: [number, number][] = [[0, 1], [1, 2], [1, 3], [1, 4], [5, 6], [6, 7], [6, 8], [6, 9]];
    expect(() => readSmiles(smiles, { metalMarks: true })).toThrow(/a bare @ at a metal of 4 neighbours/);
    // (the plugin's picture draws the Pt trans - Cl across Cl - an isomer the text did not write: never drawn as given)
    const at = (x: number, y: number) => [x, y];
    blockOf = placedBlock(els, [at(-1.5, 0), at(0, 0), at(1.5, 0), at(0, 1.5), at(0, -1.5), at(4.5, 0), at(6, 0), at(7.5, 0), at(6, 1.5), at(6, -1.5)], bonds, [[1, -2], [6, -2]]);
    expect(metalMarked(await structureFromSmiles(smiles, MENO), "Pt")).toBe(ARRANGEMENT_SAID);
  });

  it("reads a two-digit ring closure and an atom class at the metal as any other", () => {
    const any = (n: number) => placedBlock(Array(n).fill("C"), Array.from({ length: n }, () => [0, 0]), []);
    const block = (els: string[], bonds: [number, number][]) => placedBlock(els, els.map(() => [0, 0]), bonds);
    void any;
    // (Cl[Pt@SP1]%10(Cl)N.N%10: Cl0 Pt1 Cl2 N3 N4; the Pt's neighbours Cl0, N4 (ring closure %10), Cl2, N3. @SP1, a U: Cl0 across
    //  Cl2, N4 across N3 - trans)
    expect(metalPairsIn("Cl[Pt@SP1]%10(Cl)N.N%10", block(["Cl", "Pt", "Cl", "N", "N"], [[0, 1], [1, 2], [1, 3], [1, 4]]))).toEqual([{ metal: 1, pairs: [[0, 2], [4, 3]] }]);
    // (Cl[Pt@SP1:1](Cl)(N)N: the class says which donor it is, nothing of where; Cl0 across N3, Cl2 across N4 - cis)
    expect(metalPairsIn("Cl[Pt@SP1:1](Cl)(N)N", block(["Cl", "Pt", "Cl", "N", "N"], [[0, 1], [1, 2], [1, 3], [1, 4]]))).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
  });
});
