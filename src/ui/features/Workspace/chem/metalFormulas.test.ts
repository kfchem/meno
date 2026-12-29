/**
 * Formulas of metals as they are typed (docs/CTFILE.md): a complex ion with its charge left out is words, its formula known; a halide behind
 * a metal of one donor is on the metal; and hydroxides, lead(II), phosphonium halides, hydroxylamine's salt and platinum's sulfoxides are
 * read. Each formula, charge and neighbour is written by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { structureFormula } from "../../../../lib/chem/ligands";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { compoundBeforeSmiles, resolve } from "./resolve";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const STYLE = STYLE_PRESETS[0].style;

async function typed(text: string): Promise<Model> {
  const [first] = resolve(text, "molecule").readings;
  if (first?.as !== "label") throw new Error(`${text}: ${first?.as ?? "nothing"}`);
  return namedArriving(first.label, STYLE);
}

/** The charges of a drawing, atom by atom: "Cu2 B-1 B-1". */
const charges = (m: Model) => m.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.charge}`] : [])).sort().join(" ");

/** What is bonded to the atom of `el`, each with its bond's order where it is no single one. */
function round(m: Model, el: string): string {
  const at = m.atoms.find((a) => a.el === el)!.id;
  const els = new Map(m.atoms.map((a) => [a.id, a.el]));
  return m.bonds.flatMap((b) => (b.a === at || b.b === at ? [`${els.get(b.a === at ? b.b : b.a)}${b.order === 1 ? "" : b.order}`] : [])).sort().join(" ");
}

/** How far, in bonds, the atoms of a drawing are at most from where they were, once it is cleaned up with its groups drawn out. */
async function movedCleaned(model: Model): Promise<number> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  const was = store.getState().model.atoms;
  store.getState().setSel({ atoms: new Set(was.map((a) => a.id)), bonds: new Set(store.getState().model.bonds.map((b) => b.id)) });
  await cleanUp(store, was.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" }, { part: store.getState().sel });
  const now = new Map(store.getState().model.atoms.map((a) => [a.id, a]));
  const off = (of: (a: { x: number; y: number }) => number) => was.reduce((t, a) => t + of(now.get(a.id)!) - of(a), 0) / was.length;
  const [dx, dy] = [off((a) => a.x), off((a) => a.y)];
  return Math.max(...was.map((a) => Math.hypot(now.get(a.id)!.x - dx - a.x, now.get(a.id)!.y - dy - a.y) / L));
}

describe("a complex ion with its charge left out", () => {
  // (each is the ion of a salt, two or more charges short of a compound: no zinc(IV), iron(IV), palladium(IV) or aluminium(VI) is meant)
  it.each([
    ["[ZnCl4]", "Cl4Zn"],
    ["ZnCl4", "Cl4Zn"],
    ["[FeCl4]", "Cl4Fe"],
    ["[PdCl4]", "Cl4Pd"],
    ["[PtCl4]", "Cl4Pt"],
    ["[MgCl4]", "Cl4Mg"],
    ["[Al(OMe)4]", "C4H12AlO4"],
    ["AlF6", "AlF6"],
    ["[AlF6]", "AlF6"],
    ["[Fe(CN)6]", "C6FeN6"],
    ["[Ag(CN)2]", "C2AgN2"],
    // (with no brackets: palladium's highest chloride has two, platinum's four, gold's three; and a cuprate(I) in its brackets)
    ["PdCl4", "Cl4Pd"],
    ["PdBr4", "Br4Pd"],
    ["Pd(CN)4", "C4N4Pd"],
    ["PtCl6", "Cl6Pt"],
    ["IrCl6", "Cl6Ir"],
    ["RhCl6", "Cl6Rh"],
    ["AuCl4", "AuCl4"],
    ["Au(CN)2", "C2AuN2"],
    ["AgCl2", "AgCl2"],
    ["MnCl4", "Cl4Mn"],
    ["[CuCl2]", "Cl2Cu"],
    ["[CuBr2]", "Br2Cu"],
    ["[Cu(CN)2]", "C2CuN2"],
    ["[CuMe2]", "C2H6Cu"],
  ])("%s is words, its formula known", async (text, formula) => {
    const s = abbreviationStructure(text)!;
    expect([s.untold, structureFormula(s)]).toEqual([true, formula]);
    const put = await typed(text);
    expect([put.atoms.map((a) => a.el), put.bonds]).toEqual([[text], []]);
  });

  // (the same with its charge, and compounds of as many halides that have none)
  it.each([
    ["[ZnCl4]2-", "Zn", "Cl Cl Cl Cl", "Zn-2"],
    ["[AlF6]3-", "Al", "F F F F F F", "Al-3"],
    ["K2[PdCl4]", "Pd", "Cl Cl Cl Cl", "K1 K1 Pd-2"],
    ["PtCl4", "Pt", "Cl Cl Cl Cl", ""],
    ["TiCl4", "Ti", "Cl Cl Cl Cl", ""],
    ["WCl6", "W", "Cl Cl Cl Cl Cl Cl", ""],
    ["PtF6", "Pt", "F F F F F F", ""],
    ["PdF4", "Pd", "F F F F", ""],
    ["IrCl4", "Ir", "Cl Cl Cl Cl", ""],
    ["AuCl3", "Au", "Cl Cl Cl", ""],
    ["CuCl2", "Cu", "Cl Cl", ""],
    ["[Cu(OAc)2]", "Cu", "O O", ""],
    ["PdCl4(NH3)2", "Pd", "Cl Cl Cl Cl N N", ""],
    ["K2PdCl4", "Pd", "Cl Cl Cl Cl", "K1 K1 Pd-2"],
    ["K[Cu(CN)2]", "Cu", "C C", "Cu-1 K1"],
    ["Na[CuCl2]", "Cu", "Cl Cl", "Cu-1 Na1"],
    ["[CuCl2]-", "Cu", "Cl Cl", "Cu-1"],
    ["KAu(CN)2", "Au", "C C", "Au-1 K1"],
    ["[PdCl2(PPh3)2]", "Pd", "Cl Cl P P", ""],
  ])("%s is drawn", async (text, el, on, charged) => {
    const m = await typed(text);
    expect([round(m, el), charges(m)]).toEqual([on, charged]);
  }, 30000);
});

describe("a halide behind a metal of one donor", () => {
  it.each([
    ["[Au(PPh3)]Cl", "C18H15AuClP", "", "Au", "Cl P"],
    ["[Au(PPh3)]Br", "C18H15AuBrP", "", "Au", "Br P"],
    ["[Au(PPh3)]BF4", "C18H15AuBF4P", "Au1 B-1", "Au", "P"],
    ["[Au(PPh3)]SbF6", "C18H15AuF6PSb", "Au1 Sb-1", "Au", "P"],
    ["[Ag(NH3)2]Cl", "AgClH6N2", "Ag1 Cl-1", "Ag", "N N"],
  ])("%s", async (text, formula, charged, el, on) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect([charges(m), round(m, el)]).toEqual([charged, on]);
  }, 30000);

  it("is the compound with the halide written first", async () => {
    expect(identityOfDrawn(await typed("[Au(PPh3)]Cl")).text).toBe(identityOfDrawn(await typed("AuCl(PPh3)")).text);
  }, 30000);
});

describe("a halide behind a flat square's metal with room for it", () => {
  // (rhodium(I) and iridium(I) take one halide, palladium(II) two, and four donors in all: each the compound with the halide written in it)
  it.each([
    ["[Rh(cod)]Cl", "RhCl(cod)", "C8H12ClRh"],
    ["[Ir(cod)]Cl", "IrCl(cod)", "C8H12ClIr"],
    ["[Rh(nbd)]Cl", "RhCl(nbd)", "C7H8ClRh"],
    ["[Rh(PPh3)3]Cl", "RhCl(PPh3)3", "C54H45ClP3Rh"],
    ["[Pd(dppe)]Cl2", "PdCl2(dppe)", "C26H24Cl2P2Pd"],
  ])("%s is %s", async (text, same, formula) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(charges(labelsDrawnOut(m))).toBe("");
    expect(identityOfDrawn(labelsDrawnOut(m)).text).toBe(identityOfDrawn(labelsDrawnOut(await typed(same))).text);
  }, 60000);

  // (whether the halides lie beside or across from a donor is not told)
  it.each([
    ["[Pt(NH3)2]Cl2", "Cl2H6N2Pt"],
    ["[Ir(CO)(PPh3)2]Cl", "C37H30ClIrOP2"],
    ["[Rh(CO)2]Cl", "C2ClO2Rh"],
  ])("%s is words, its formula known", async (text, formula) => {
    const s = abbreviationStructure(text)!;
    expect([s.untold, structureFormula(s)]).toEqual([true, formula]);
    expect((await typed(text)).atoms.map((a) => a.el)).toEqual([text]);
  });

  it.each([
    ["[Rh(cod)2]Cl", "Cl-1 Rh1"],
    ["[Pt(NH3)4]Cl2", "Cl-1 Cl-1 Pt2"],
    ["[Rh(cod)]BF4", "B-1 Rh1"],
    ["[Ru(bpy)3]Cl2", "Cl-1 Cl-1 Ru2"],
  ])("%s, its metal with no room or its anion one that stands apart, is a salt", async (text, charged) => {
    expect(charges(labelsDrawnOut(await typed(text)))).toBe(charged);
  }, 60000);
});

describe("a formula read as the compound it is", () => {
  it.each([
    ["Zn(OH)2", "H2O2Zn", "", "Zn", "O O"],
    ["Cu(OH)2", "CuH2O2", "", "Cu", "O O"],
    ["Pd(OH)2", "H2O2Pd", "", "Pd", "O O"],
    ["Fe(OH)3", "FeH3O3", "", "Fe", "O O O"],
    ["Al(OH)3", "AlH3O3", "", "Al", "O O O"],
    ["Pb(OAc)2", "C4H6O4Pb", "", "Pb", "O O"],
    ["PbO", "OPb", "", "Pb", "O2"],
    ["Pd(O2CCF3)2", "C4F6O4Pd", "", "Pd", "O O"],
    ["Ph4PBr", "C24H20BrP", "Br-1 P1", "P", "C C C C"],
    ["PPh4Cl", "C24H20ClP", "Cl-1 P1", "P", "C C C C"],
    ["[PPh4]Cl", "C24H20ClP", "Cl-1 P1", "P", "C C C C"],
    // (two sulfoxides on platinum(II), each by its sulfur, one across from a chloride)
    ["cis-PtCl2(DMSO)2", "C4H12Cl2O2PtS2", "", "Pt", "Cl Cl S S"],
  ])("%s", async (text, formula, charged, el, on) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect([charges(m), round(labelsDrawnOut(m), el)]).toEqual([charged, on]);
    expect(await movedCleaned(m)).toBeLessThan(0.01);
  }, 30000);

  it("hydroxylamine's hydrochloride is hydroxylamine beside hydrogen chloride, as an amine's is", async () => {
    for (const text of ["NH2OH.HCl", "NH2OH\u00b7HCl"]) {
      const m = labelsDrawnOut(await typed(text));
      expect([partFormula(m), charges(m), round(m, "N")], text).toEqual(["ClH4NO", "", "O"]);
    }
  });

  it("the two sulfoxides of cis-PtCl2(DMSO)2 lie side by side", async () => {
    const m = labelsDrawnOut(await typed("cis-PtCl2(DMSO)2"));
    const pt = m.atoms.find((a) => a.el === "Pt")!;
    const [p, q] = m.atoms.filter((a) => a.el === "S").map((s) => Math.atan2(s.y - pt.y, s.x - pt.x));
    expect(Math.cos(p - q)).toBeGreaterThan(-0.2);
  }, 30000);

  it("trifluoroacetate is the same by either of its formulas", async () => {
    expect(identityOfDrawn(await typed("Pd(O2CCF3)2")).text).toBe(identityOfDrawn(await typed("Pd(TFA)2")).text);
  }, 30000);

  // (which atom of the sulfoxide is on ruthenium, both ways known; and how six nitrates are on a cerium)
  it.each([
    ["RuCl2(DMSO)4", "C8H24Cl2O4RuS4", 0],
    ["[Ce(NO3)6]2-", "CeN6O18", -2],
    ["[Ag(BF4)2]-", "AgB2F8", -1],
  ])("%s is words, its formula and charge known", async (text, formula, charge) => {
    const s = abbreviationStructure(text)!;
    expect([s.untold, structureFormula(s), s.atoms.reduce((q, a) => q + (a.charge ?? 0), 0)]).toEqual([true, formula, charge]);
    expect((await typed(text)).atoms.map((a) => a.el)).toEqual([text]);
  });

  // (O=N-X, the halogen on the nitrogen; its letters in a row would be a SMILES of H2N-O-X)
  it.each([
    ["NOCl", "Cl", "ClNO"],
    ["NOBr", "Br", "BrNO"],
    ["NOF", "F", "FNO"],
  ])("%s is the nitrosyl halide alone, never H2N-O-X", async (text, x, formula) => {
    expect(resolve(text, "molecule").readings.map((r) => r.as)).toEqual(["label"]);
    const m = labelsDrawnOut(await typed(text));
    expect([partFormula(m), charges(m), round(m, "N"), round(m, x)]).toEqual([formula, "", [x, "O2"].sort().join(" "), "N"]);
    expect(resolve("nitrosyl chloride", "molecule").readings[0]).toMatchObject({ as: "label", label: "NOCl" });
    // (pasted alone it is words, as CO is, and never that SMILES)
    expect(compoundBeforeSmiles(text)).toBe(true);
    expect(resolve("ClON", "molecule").readings.map((r) => r.as)).toEqual(["smiles"]);
  });

  it("no more is read than a metal takes, and no covalent chloride as a salt", () => {
    // (nitrosyl's and trityl's chlorides are bound, brackets or none)
    for (const text of ["Zn(OH)3", "Pd(OH)3", "Pb(OAc)3", "Ph3PCl", "Me3NCl", "[NO]Cl", "[Ph3C]Cl"]) expect(resolve(text, "molecule").readings, text).toEqual([]);
    const trityl = abbreviationStructure("Ph3CCl");
    expect(trityl?.atoms.some((a) => a.charge) ?? false).toBe(false);
  });
});
