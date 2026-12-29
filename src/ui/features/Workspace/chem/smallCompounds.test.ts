// The small compounds chemists type by formula or name - CO2, SO2, N2 -, typed and pasted alone: each drawn as the compound it is, or words;
// and their labels on an atom, where some of them are a group (docs/EDITOR-2D.md, *Quick Add*; docs/CTFILE.md, *A label on its bonds*).
import { describe, expect, it, vi } from "vitest";
import { standardWeight } from "../../../../lib/chem/isotopes";
import { implicitHydrogens } from "../../../../lib/chem/perception/hydrogens";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { writeClipboard } from "../../../../lib/clipboard";
import { createWorkspaceDocument } from "../document";
import { enterDoes, fieldReadings, fieldRows } from "../quickAddSmiles";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "./namedArriving";
import { smilesToCopy } from "./drawnSmiles";
import { structureOnClipboard } from "./fromClipboard";
import { keptAsWords } from "./keptAsWords";
import "../../../../testing/cleaningThere";

// (no plugin at hand: they are Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", async (original) => ({
  ...(await original<typeof import("../../../../lib/roles/worker")>()),
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(DEFAULT_STYLE_CHOICE);
type Atoms = readonly { id: number; el: string; hs?: number; charge?: number; radical?: string }[];

/** Each atom of a drawing: its element, its H, its charge and a dot for an electron unpaired, then its bonds' orders by the element at the other end. */
const drawnAs = ({ atoms, bonds }: { atoms: Atoms; bonds: readonly { a: number; b: number; order: number }[] }) =>
  atoms
    .map((a) => {
      const own = bonds.filter((b) => b.a === a.id || b.b === a.id);
      const hs = a.hs ?? Math.max(0, implicitHydrogens(a.el, own.reduce((n, b) => n + b.order, 0), a.charge ?? 0) - (a.radical === "doublet" ? 1 : 0));
      const charge = a.charge ? `${Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}${a.charge > 0 ? "+" : "-"}` : "";
      return [`${a.el}${hs ? `H${hs > 1 ? hs : ""}` : ""}${charge}${a.radical ? "." : ""}`, ...own.map((b) => `${atoms.find((x) => x.id === (b.a === a.id ? b.b : b.a))!.el}${b.order}`).sort()].join(" ");
    })
    .sort();
const massOf = (formula: string) => [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((sum, [, el, n]) => sum + standardWeight(el)! * Number(n || 1), 0);

/** The rows Quick Add's field offers of `text` at a point of the page, and which one is the compound the dictionary has. */
function typed(text: string) {
  const { readings, group } = fieldReadings(text, true, { on: "point", draw: () => {} });
  const rows = fieldRows(readings, false, group);
  const at = readings.findIndex((r) => r.as === "label");
  const r = readings[at];
  return { first: readings.map((x) => x.as), does: at < 0 ? null : enterDoes(rows, at, false, group), label: r?.as === "label" ? r.label : null, formula: r?.as === "label" ? r.formula : null };
}
async function pasted(text: string): Promise<Model | null> {
  await writeClipboard([{ flavor: "text", text }]);
  return (await structureOnClipboard(style)) as Model | null;
}

/** Formula, its atoms by hand, its molar mass in g/mol, its names. */
const TABLE: [string, string[], number, ...string[]][] = [
  ["CO2", ["C O2 O2", "O C2", "O C2"], 44.01, "carbon dioxide"],
  ["SO2", ["O S2", "O S2", "S O2 O2"], 64.06, "sulfur dioxide", "sulphur dioxide"],
  ["SO3", ["O S2", "O S2", "O S2", "S O2 O2 O2"], 80.06, "sulfur trioxide", "sulphur trioxide"],
  // (three bonds, a - on the C and a + on the O: each eight electrons)
  ["CO", ["C- O3", "O+ C3"], 28.01, "carbon monoxide"],
  ["N2", ["N N3", "N N3"], 28.01, "nitrogen", "dinitrogen"],
  ["O2", ["O O2", "O O2"], 32.0, "oxygen", "dioxygen"],
  ["H2", ["H H1", "H H1"], 2.02, "hydrogen", "dihydrogen"],
  ["Cl2", ["Cl Cl1", "Cl Cl1"], 70.9, "chlorine"],
  ["Br2", ["Br Br1", "Br Br1"], 159.81, "bromine"],
  ["I2", ["I I1", "I I1"], 253.81, "iodine"],
  ["NH3", ["NH3"], 17.03, "ammonia"],
  ["HCl", ["ClH"], 36.46, "hydrochloric acid", "hydrogen chloride"],
  ["H2S", ["SH2"], 34.08, "hydrogen sulfide", "hydrogen sulphide"],
  // (an electron unpaired on N, and no H)
  ["NO", ["N. O2", "O N2"], 30.01, "nitric oxide", "nitrogen monoxide"],
  ["NO2", ["N+. O1 O2", "O N2", "O- N1"], 46.01, "nitrogen dioxide"],
  // (N-, N+, O: no N of five bonds)
  ["N2O", ["N+ N2 O2", "N- N2", "O N2"], 44.01, "nitrous oxide", "dinitrogen monoxide"],
  ["SO2Cl2", ["Cl S1", "Cl S1", "O S2", "O S2", "S Cl1 Cl1 O2 O2"], 134.96, "sulfuryl chloride", "sulphuryl chloride"],
  ["NH4OH", ["NH4+", "OH-"], 35.05, "ammonium hydroxide"],
  ["NH4OAc", ["C C1 O1 O2", "CH3 C1", "NH4+", "O C2", "O- C1"], 77.08, "ammonium acetate"],
  ["PCl3", ["Cl P1", "Cl P1", "Cl P1", "P Cl1 Cl1 Cl1"], 137.33, "phosphorus trichloride"],
  // (a metal of group 1 or 2 and its halides are ions)
  ["CaCl2", ["Ca2+", "Cl-", "Cl-"], 110.98, "calcium chloride"],
  ["NaNO2", ["N O1 O2", "Na+", "O N2", "O- N1"], 69.0, "sodium nitrite"],
  ["F2", ["F F1", "F F1"], 38.0, "fluorine", "difluorine"],
  ["CS2", ["C S2 S2", "S C2", "S C2"], 76.13, "carbon disulfide", "carbon disulphide"],
  ["N2H4", ["NH2 N1", "NH2 N1"], 32.05, "hydrazine"],
  ["NH2NH2", ["NH2 N1", "NH2 N1"], 32.05],
  ["H2NNH2", ["NH2 N1", "NH2 N1"], 32.05],
  ["NH2OH", ["NH2 O1", "OH N1"], 33.03, "hydroxylamine"],
  ["H2NOH", ["NH2 O1", "OH N1"], 33.03],
  ["NH4HCO3", ["C O1 O1 O2", "NH4+", "O C2", "O- C1", "OH C1"], 79.06, "ammonium bicarbonate", "ammonium hydrogencarbonate", "ammonium hydrogen carbonate"],
  ["(NH4)2SO4", ["NH4+", "NH4+", "O S2", "O S2", "O- S1", "O- S1", "S O1 O1 O2 O2"], 132.13, "ammonium sulfate", "ammonium sulphate"],
  ["NH4F", ["F-", "NH4+"], 37.04, "ammonium fluoride"],
  ["NH4Br", ["Br-", "NH4+"], 97.94, "ammonium bromide"],
  // (the C's H, as a formate's)
  ["HCO2NH4", ["CH O1 O2", "NH4+", "O C2", "O- C1"], 63.06, "ammonium formate"],
  ["AgNO3", ["Ag+", "N+ O1 O1 O2", "O N2", "O- N1", "O- N1"], 169.87, "silver nitrate"],
];
/** Those that are a SMILES too: methanol and hydroxylamine, offered after the gas. */
const SMILES_TOO = ["CO", "NO"];

describe("a small compound at a point of the page", () => {
  it.each(TABLE)("%s is drawn right, typed by its formula or a name", async (formula, atoms, mass, ...names) => {
    for (const text of [formula, ...names]) {
      const { first, does, label, formula: counted } = typed(text);
      expect([label, does, first], text).toEqual([formula, "named", SMILES_TOO.includes(text) ? ["label", "smiles"] : ["label"]]);
      expect(massOf(counted!), text).toBeCloseTo(mass, 1);
    }
    const drawn = await namedArriving(formula, style);
    expect(drawnAs(drawn as Parameters<typeof drawnAs>[0])).toEqual(atoms);
    expect(drawn.atoms.reduce((n, a) => n + (a.charge ?? 0), 0)).toBe(0);
  });

  it("pasted alone, its name is drawn and its formula is words, as a scheme writes a reagent; none is refused", async () => {
    for (const [formula, atoms, , ...names] of TABLE) {
      for (const name of names) expect(drawnAs((await pasted(name)) as Parameters<typeof drawnAs>[0]), name).toEqual(atoms);
      expect(await pasted(formula), formula).toBeNull();
    }
  });

  it("is read in small letters where a digit says that it is a formula: co2, n2; no and co are what they were", () => {
    for (const [formula] of TABLE) if (/\d/.test(formula)) expect(typed(formula.toLowerCase()).label, formula).toBe(formula);
    expect([typed("no").label, typed("co").label, typed("No").label]).toEqual([null, null, null]);
  });
});

/** `label` typed on an atom with these many bonds to carbons, as SMILES, and what its words are taken for. */
function onAtom(label: string, bonds: number) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const x = store.getState().addAtom(0, 0, "C");
  for (let k = 0; k < bonds; k++) store.getState().addBond(x, store.getState().addAtom(k ? 1.5 : -1.5, 0, "C"), 1);
  store.getState().writeLabel([x], label);
  const { model } = store.getState();
  return [model.atoms.find((a) => a.id === x)!.el, smilesToCopy(model).smiles, keptAsWords(model, x)];
}

describe("a small compound's formula as an atom's label", () => {
  it("is the group on its bonds, as it was: a sulfonyl, a carbonyl, a nitroso; what is no group is words", () => {
    expect(onAtom("SO2", 2).slice(0, 2)).toEqual(["SO2", "S(C)(C)(=O)=O"]);
    expect(onAtom("CO", 2).slice(0, 2)).toEqual(["CO", "C(C)(C)=O"]);
    expect(onAtom("NO", 1).slice(0, 2)).toEqual(["NO", "N(C)=O"]);
    for (const label of ["CO2", "SO3", "N2", "O2", "N2O"]) expect(onAtom(label, 1).slice(0, 2), label).toEqual([label, "*C"]);
    expect(onAtom("co2", 1)[0]).toBe("co2");
  });

  it("bonded to nothing is the compound", () => {
    expect(["CO2", "SO2", "SO3", "CO", "N2", "O2", "N2O"].map((l) => onAtom(l, 0))).toEqual([
      ["CO2", "O=C=O", null],
      ["SO2", "O=S=O", null],
      ["SO3", "O=S(=O)=O", null],
      ["CO", "[C-]#[O+]", null],
      ["N2", "N#N", null],
      ["O2", "O=O", null],
      ["N2O", "[N-]=[N+]=O", null],
    ]);
  });
});
