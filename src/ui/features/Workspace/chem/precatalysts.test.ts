// Palladium precatalysts of an aryl-amine chelate, a phosphine and a halide or a sulfonate - XPhos Pd G1 to G4 and their kin -, drawn with nothing
// given of how the palladium's donors stand: the phosphorus is across from the nitrogen and beside the aryl carbon, as their crystal structures
// have it. An arrangement the SMILES or the page gives is kept, whichever it is.
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { arylAmineChelates } from "../../../../lib/layout/arylAmine";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID, arrangementAs } from "../utils/arrangement";
import { cleanUp } from "./cleanUp";
import { drawingOf } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const LIGANDS: Record<string, string> = {
  XPhos: "CC(C)c1cc(C(C)C)cc(C(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)",
  SPhos: "COc1cccc(OC)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)",
  RuPhos: "CC(C)Oc1cccc(OC(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)",
};
const METALS: Record<string, string> = {
  G1: "[Pd]%11(Cl)c%12ccccc%12CC[NH2]->%11",
  G2: "[Pd]%11(Cl)c%12ccccc%12-c%13ccccc%13[NH2]->%11",
  G3: "[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH2]->%11",
  G4: "[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH]->%11C",
};
const smilesOf = (ligand: string, metal: string, mark = "") => `${LIGANDS[ligand]}->${METALS[metal].replace("[Pd]", `[Pd${mark}]`)}`;
const every = Object.keys(METALS).flatMap((g) => Object.keys(LIGANDS).map((l): [string, string] => [l, g]));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, style));
const cleaned = async (m: Model): Promise<Model> => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: { atoms: m.atoms, bonds: m.bonds }, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
};
const palladium = (m: Model) => m.atoms.find((a) => a.el === "Pd")!;
/** The angle at the palladium between its phosphorus and its aryl carbon, and its nitrogen, in degrees. */
const fromP = (m: Model): { C: number; N: number } => {
  const pd = palladium(m);
  const donors = m.bonds.filter((b) => b.a === pd.id || b.b === pd.id).map((b) => m.atoms.find((a) => a.id === (b.a === pd.id ? b.b : b.a))!);
  const way = (is: RegExp) => {
    const a = donors.find((d) => is.test(d.el ?? "C"))!;
    return (Math.atan2(a.y - pd.y, a.x - pd.x) * 180) / Math.PI;
  };
  const between = (is: RegExp) => Math.abs(((((way(is) - way(/^P/)) % 360) + 540) % 360) - 180);
  return { C: between(/^C$/), N: between(/^N/) };
};
const acrossFromN = (m: Model) => {
  const { C, N } = fromP(m);
  expect(N).toBeGreaterThan(149);
  expect(C).toBeLessThan(N - 25);
};
const acrossFromC = (m: Model) => {
  const { C, N } = fromP(m);
  expect(C).toBeGreaterThan(149);
  expect(N).toBeLessThan(C - 25);
};
const distances = (m: Model) => m.atoms.map((a) => Math.hypot(a.x - palladium(m).x, a.y - palladium(m).y));

describe("a precatalyst its SMILES gives no arrangement of", () => {
  it.each(every)("%s Pd %s is placed and cleaned up with the phosphorus across from the nitrogen", async (ligand, metal) => {
    const first = await placed(smilesOf(ligand, metal));
    acrossFromN(first);
    // (nobody gave it: the palladium says so, and Copy as SMILES states none)
    expect(palladium(first).unsure?.said).toEqual([ARRANGEMENT_SAID]);
    expect(smilesToCopy(first).smiles).not.toContain("@SP");
    const once = await cleaned(first);
    acrossFromN(once);
    expect(palladium(once).unsure?.said).toEqual([ARRANGEMENT_SAID]);
  }, measured(2_650));

  it("still marked so on the page, the phosphorus across from the carbon, is cleaned up with it across from the nitrogen", async () => {
    const drawn = await placed(smilesOf("SPhos", "G2", "@SP3"));
    acrossFromC(drawn);
    const unsure = { said: [ARRANGEMENT_SAID], as: arrangementAs(palladium(drawn), drawn.atoms, drawn.bonds) };
    const once = await cleaned({ ...drawn, atoms: drawn.atoms.map((a) => (a.el === "Pd" ? { ...a, unsure } : a)) });
    acrossFromN(once);
    expect(palladium(once).unsure?.said).toEqual([ARRANGEMENT_SAID]);
  });

  it("is one drawing cleaned up from each way it is written, and cleaned up again", async () => {
    const arrows = smilesOf("SPhos", "G2");
    const plain = arrows.replace("->[Pd]", "[Pd]").replace("->%11", "%11");
    const once = await cleaned(await placed(arrows));
    const stated = await cleaned(await placed(smilesOf("SPhos", "G2", "@SP2")));
    for (const m of [await cleaned(once), await cleaned(await placed(plain)), stated]) distances(m).forEach((d, i) => expect(d).toBeCloseTo(distances(once)[i], 1));
  }, measured(1_500));
});

describe("a precatalyst whose arrangement is given", () => {
  it.each([["SPhos", "G1"], ["SPhos", "G2"], ["SPhos", "G3"], ["SPhos", "G4"]])("%s Pd %s with the phosphorus across from the carbon keeps it", async (ligand, metal) => {
    const first = await placed(smilesOf(ligand, metal, "@SP3"));
    acrossFromC(first);
    // (on the page the drawing alone says it)
    const once = await cleaned(first);
    acrossFromC(once);
    expect(palladium(once).unsure).toBeUndefined();
    expect(smilesToCopy(once).smiles).toContain("@SP");
  }, measured(1_450));

  it.each([["XPhos", "G1"], ["XPhos", "G2"], ["XPhos", "G3"], ["RuPhos", "G3"]])("%s Pd %s with the phosphorus across from the nitrogen is drawn so and says so", async (ligand, metal) => {
    const first = await placed(smilesOf(ligand, metal, "@SP2"));
    for (const m of [first, await cleaned(first)]) {
      acrossFromN(m);
      expect(palladium(m).unsure).toBeUndefined();
      expect(smilesToCopy(m).smiles).toContain("@SP");
    }
  });
});

describe("arylAmineChelates", () => {
  const donorsAcross = async (smiles: string) => {
    const { atoms, bonds } = drawingOf(await placed(smiles));
    const read = atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, charge: a.charge }));
    return arylAmineChelates({ atoms: read, bonds }).map(({ pairs }) => pairs.map((p) => p.map((a) => read[a].el).join("-")).join(" "));
  };
  const G2 = "c1ccccc1P(c1ccccc1)(c1ccccc1)->[Pd]%11(Cl)c%12ccccc%12-c%13ccccc%13[NH2]->%11";

  it("finds the chelates of an aryl and an amine with a phosphine and a halide or a sulfonate", async () => {
    expect(await donorsAcross(G2)).toEqual(["P-N C-Cl"]);
    expect(await donorsAcross(G2.replace("(Cl)", "(I)"))).toEqual(["P-N C-I"]);
    expect(await donorsAcross(G2.replace("(Cl)", "(OS(=O)(=O)C(F)(F)F)"))).toEqual(["P-N C-O"]);
    expect(await donorsAcross(G2.replace("[NH2]->%11", "N->%11(C)C"))).toEqual(["P-N C-Cl"]);
  }, measured(3_750));

  it.each([
    ["an acetate", G2.replace("(Cl)", "(OC(C)=O)")],
    ["a methoxide", G2.replace("(Cl)", "(OC)")],
    ["a methyl", G2.replace("(Cl)", "(C)")],
    ["platinum", G2.replace("[Pd]", "[Pt]")],
    ["a phosphite", G2.replace("c1ccccc1P(c1ccccc1)(c1ccccc1)", "COP(OC)(OC)")],
    ["an imine", "c1ccccc1P(c1ccccc1)(c1ccccc1)->[Pd]%11(Cl)c%12ccccc%12C=N->%11C"],
    ["a pyridine", "c1ccccc1P(c1ccccc1)(c1ccccc1)->[Pd]%11(Cl)c%12ccccc%12-c%13ccccn%13->%11"],
    ["an alkyl carbon", "c1ccccc1P(c1ccccc1)(c1ccccc1)->[Pd]%11(Cl)CCC[NH2]->%11"],
    ["an aryl and an amine of two ligands", "c1ccccc1P(c1ccccc1)(c1ccccc1)->[Pd](Cl)(c1ccccc1)<-NC"],
    ["an amido", G2.replace("[NH2]->%11", "[NH]%11")],
    ["the amine between the aryl and the phosphorus of one ligand", "Cl[Pd]%11%12c%13ccccc%13C[NH]->%11CCP->%12(C)C"],
    ["the phosphorus in the aryl's chelate", "Cl[Pd]%11(<-NC)c%12ccccc%12CCP->%11(C)C"],
  ])("finds none with %s", async (_, smiles) => {
    expect(await donorsAcross(smiles)).toEqual([]);
  });
});
