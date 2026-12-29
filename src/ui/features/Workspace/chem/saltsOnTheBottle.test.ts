/**
 * Salts and precatalysts typed as they stand on a bottle, with no brackets about their ions (docs/CTFILE.md): AgBF4, Cu(MeCN)4PF6, Bu4NPF6.
 * An anion no metal binds is an ion, and what stands before it its cation; each formula, charge and neighbour is written by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";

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

/** What is bonded to the atom of `el`, a double bond bound by its middle as *. */
function round(m: Model, el: string): string {
  const at = m.atoms.find((a) => a.el === el)!.id;
  const els = new Map(m.atoms.map((a) => [a.id, a.el]));
  return m.bonds.flatMap((b) => (b.a === at ? [els.get(b.b)!] : b.b === at ? [els.get(b.a)!] : [])).sort().join(" ");
}

/** How far, in bonds, the atoms of the drawing are at most from where they were, once it is cleaned up with its groups drawn out. */
async function movedCleaned(model: Model): Promise<number> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  const was = store.getState().model.atoms;
  store.getState().setSel({ atoms: new Set(was.map((a) => a.id)), bonds: new Set(store.getState().model.bonds.map((b) => b.id)) });
  await cleanUp(store, was.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" }, { part: store.getState().sel });
  const now = store.getState().model.atoms;
  const off = [now.reduce((t, a) => t + a.x, 0) - was.reduce((t, a) => t + a.x, 0), now.reduce((t, a) => t + a.y, 0) - was.reduce((t, a) => t + a.y, 0)].map((d) => d / was.length);
  return Math.max(...now.map((a) => Math.min(...was.filter((b) => b.el === a.el).map((b) => Math.hypot(a.x - off[0] - b.x, a.y - off[1] - b.y) / L))));
}

describe("a salt or a precatalyst typed with no brackets about its ions", () => {
  // (by hand: the formula, each charge, and what is on the atom named; none of them was read before)
  it.each([
    ["AgBF4", "AgBF4", "Ag1 B-1", "Ag", ""],
    ["AgPF6", "AgF6P", "Ag1 P-1", "P", "F F F F F F"],
    ["AgSbF6", "AgF6Sb", "Ag1 Sb-1", "Sb", "F F F F F F"],
    ["Cu(BF4)2", "B2CuF8", "B-1 B-1 Cu2", "Cu", ""],
    ["Zn(BF4)2", "B2F8Zn", "B-1 B-1 Zn2", "Zn", ""],
    ["Mg(BF4)2", "B2F8Mg", "B-1 B-1 Mg2", "Mg", ""],
    ["Cu(MeCN)4PF6", "C8H12CuF6N4P", "Cu1 P-1", "Cu", "N N N N"],
    ["Rh(cod)2BF4", "C16H24BF4Rh", "B-1 Rh1", "Rh", "* * * *"],
    ["Pd(MeCN)4(BF4)2", "C8H12B2F8N4Pd", "B-1 B-1 Pd2", "Pd", "N N N N"],
    ["[Cu(MeCN)4]OTf", "C9H12CuF3N4O3S", "Cu1 O-1", "Cu", "N N N N"],
    ["[Rh(cod)2]OTf", "C17H24F3O3RhS", "O-1 Rh1", "Rh", "* * * *"],
    ["[Au(PPh3)]NTf2", "C20H15AuF6NO4PS2", "", "Au", "N P"],
    ["Bu4NPF6", "C16H36F6NP", "N1 P-1", "N", "C C C C"],
    ["Ph3CBF4", "C19H15BF4", "B-1 C1", "B", "F F F F"],
    ["NOBF4", "BF4NO", "B-1 O1", "N", "O"],
    ["NO2BF4", "BF4NO2", "B-1 N1", "N", "O O"],
    ["[PPh4]+", "C24H20P+", "P1", "P", "C C C C"],
    ["Cp2FePF6", "C10H10F6FeP", "C-1 C-1 Fe3 P-1", "Fe", "* *"],
    ["Pd(TFA)2", "C4F6O4Pd", "", "Pd", "O O"],
    ["PbCl2", "Cl2Pb", "", "Pb", "Cl Cl"],
    ["PbI2", "I2Pb", "", "Pb", "I I"],
    ["GeCl2", "Cl2Ge", "", "Ge", "Cl Cl"],
    ["Be(OH)2", "BeH2O2", "", "Be", "O O"],
    ["HONH2", "H3NO", "", "N", "O"],
    ["N2H4.H2O", "H6N2O", "", "O", ""],
    ["[Rh(cod)2]BArF24", "C48H36BF24Rh", "B-1 Rh1", "B", "C C C C"], // (24 of its anions, before)
    ["Co(BF4)2\u00b76H2O", "B2CoF8H12O6", "B-1 B-1 Co2", "Co", ""],
  ])("%s", async (text, formula, charged, el, on) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(charges(m)).toBe(charged);
    expect(round(m, el)).toBe(on);
    expect(await movedCleaned(m)).toBeLessThan(0.01);
  }, 60000);

  it("is the drawing the same salt has with its brackets written", async () => {
    for (const [bare, bracketed] of [["Cu(MeCN)4PF6", "[Cu(MeCN)4]PF6"], ["Rh(cod)2BF4", "[Rh(cod)2]BF4"], ["Pd(MeCN)4(BF4)2", "[Pd(MeCN)4](BF4)2"], ["Cp*Rh(MeCN)3(SbF6)2", "[Cp*Rh(MeCN)3](SbF6)2"], ["Bu4NPF6", "[NBu4][PF6]"]])
      expect(await typed(bare), bare).toEqual(await typed(bracketed));
  }, 60000);

  it("stays its words where the formula does not say so: a charge the metal has not, no ligand on the metal, a triflate that may be bound", () => {
    for (const text of ["MgBF4", "Ca(BF4)3", "NiBF4", "HgBF4", "AgCl2(BF4)", "Cu(MeCN)4(PF6)6", "[Rh(cod)2]BArF20", "Mg(TFA)2", "Me3CBF4", "SiCl2", "Cu(py)4(ClO4)2", "Cu(py)4(BF4)(ClO4)"]) expect(resolve(text, "molecule").readings.map((r) => r.as), text).toEqual([]);
  });

  it("a triflate with no brackets before it is bonded to the metal, as before", async () => {
    const m = await typed("Cu(MeCN)4OTf");
    expect([charges(m), round(m, "Cu")]).toEqual(["", "N N N N O"]);
  }, 30000);
});
