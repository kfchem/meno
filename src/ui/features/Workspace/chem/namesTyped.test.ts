// A text typed in Quick Add's field and pasted on the page: names are names, whatever their case; a word in small letters is no row of
// elements; and what is plainly no SMILES is not told of one's fault (docs/EDITOR-2D.md, *Quick Add*). The formulas are written by hand.
import { describe, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../../lib/clipboard";
import { COMPOUND_NAMES } from "../../../../lib/chem/compoundNames";
import { standardWeight } from "../../../../lib/chem/isotopes";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { enterDoes, fieldReadings, fieldRows, readSmiles } from "../quickAddSmiles";
import { structureOnClipboard } from "./fromClipboard";
import { smilesArriving } from "./fromSmiles";
import { resolve } from "./resolve";

// (no plugin at hand: a name is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", async (original) => ({
  ...(await original<typeof import("../../../../lib/roles/worker")>()),
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(DEFAULT_STYLE_CHOICE);
const NO_NAME = "no name";
const said = (words: string) => (words.startsWith("Meno has no compound by the name") ? NO_NAME : words.startsWith("This SMILES could not be read") ? "a SMILES' fault" : words);

/** What Enter draws of `text` typed at a point of the page, by its formula and those of the rows after it; or what is said. */
async function typed(text: string): Promise<string> {
  const { readings, group } = fieldReadings(text, true, { on: "point", draw: () => {} });
  const does = enterDoes(fieldRows(readings, false, group), 0, false, group);
  if (does !== "smiles") return readings.map((r) => ("formula" in r ? r.formula : r.as)).join(", ");
  const error = await readSmiles(text, async (s) => void (await smilesArriving(s, style, "ignore")), "a plugin");
  return error ? said(error.error) : "a SMILES";
}

/** What a paste of `text` is: how many atoms are drawn, "words", or what is said. */
async function pasted(text: string): Promise<string> {
  await writeClipboard([{ flavor: "text", text }]);
  return structureOnClipboard(style).then(
    (found) => (found ? `${found.atoms.length} atoms` : "words"),
    (e: Error) => said(e.message),
  );
}

/** Text, typed, pasted. */
const TABLE: [string, string, string][] = [
  // (the solvents most used, by name)
  ["water", "H2O", "1 atoms"],
  ["ether", "C4H10O", "5 atoms"],
  ["diethyl ether", "C4H10O", "5 atoms"],
  ["tetrahydrofuran", "C4H8O", "5 atoms"],
  ["acetone", "C3H6O", "4 atoms"],
  ["acetonitrile", "C2H3N", "3 atoms"],
  ["chloroform", "CHCl3", "4 atoms"],
  ["dichloromethane", "CH2Cl2", "3 atoms"],
  ["methanol", "CH4O", "2 atoms"],
  ["ethanol", "C2H6O", "3 atoms"],
  ["isopropanol", "C3H8O", "4 atoms"],
  ["hexane", "C6H14", "6 atoms"],
  ["cyclohexane", "C6H12", "6 atoms"],
  ["benzene", "C6H6", "6 atoms"],
  ["toluene", "C7H8", "7 atoms"],
  ["pyridine", "C5H5N", "6 atoms"],
  ["ethyl acetate", "C4H8O2", "6 atoms"],
  ["acetic acid", "C2H4O2", "4 atoms"],
  ["dimethylformamide", "C3H7NO", "5 atoms"],
  ["dimethyl sulfoxide", "C2H6OS", "4 atoms"],
  // (and by their short forms, in small letters)
  ["thf", "C4H8O", "words"],
  ["dmso", "C2H6OS", "words"],
  ["dmf", "C3H7NO", "words"],
  ["meoh", "CH4O", "words"],
  ["etoh", "C2H6O", "words"],
  ["h2o", "H2O", "words"],
  ["et2o", "C4H10O", "words"],
  ["dcm", "CH2Cl2", "words"],
  ["mecn", "C2H3N", "words"],
  ["etoac", "C4H8O2", "words"],
  ["chcl3", "CHCl3", "words"],
  ["acoh", "C2H4O2", "words"],
  // (reagents, by name and by short form)
  ["ammonia", "H3N", "1 atoms"],
  ["triethylamine", "C6H15N", "7 atoms"],
  ["sodium chloride", "ClNa", "2 atoms"],
  ["potassium carbonate", "CK2O3", "6 atoms"],
  ["sodium hydroxide", "HNaO", "2 atoms"],
  ["hydrochloric acid", "ClH", "1 atoms"],
  ["sulfuric acid", "H2O4S", "5 atoms"],
  ["sodium borohydride", "BH4Na", "2 atoms"],
  ["acetic anhydride", "C4H6O3", "7 atoms"],
  ["aniline", "C6H7N", "7 atoms"],
  ["phenol", "C6H6O", "7 atoms"],
  ["imidazole", "C3H4N2", "5 atoms"],
  ["bromine", "Br2", "2 atoms"],
  ["thionyl chloride", "Cl2OS", "4 atoms"],
  ["nacl", "ClNa", "words"],
  ["naoh", "HNaO", "words"],
  ["et3n", "C6H15N", "words"],
  ["k2co3", "CK2O3", "words"],
  ["nabh4", "BH4Na", "words"],
  ["lda", "C6H14LiN", "words"],
  ["nah", "HNa", "words"],
  ["hcl", "ClH", "words"],
  ["tfa", "C2HF3O2", "words"],
  ["koh", "HKO", "words"],
  ["kf", "FK", "words"],
  ["cui", "CuI", "words"],
  ["tbscl", "C6H15ClSi", "words"],
  ["tmsotf", "C4H9F3O3SSi", "words"],
  ["nbs", "C4H4BrNO2", "words"],
  // (with a slip)
  ...["toluen", "benzaldehide", "pyridin", "watr", "methnol", "acetonitril", "chlorofrom", "tetrahydrofurane", "ethanl", "dioxan"].map((t): [string, string, string] => [t, NO_NAME, NO_NAME]),
  // (formulas)
  ["NaBH4", "BH4Na", "words"],
  ["Pd(OAc)2", "C4H6O4Pd", "words"],
  ["PhMe", "C7H8", "words"],
  ["H2SO4", "H2O4S", "words"],
  ["K2CO3", "CK2O3", "words"],
  ["PdCl2", "Cl2Pd", "words"],
  ["CuI", "CuI", "words"],
  ["MeOH", "CH4O", "words"],
  ["CH2Cl2", "CH2Cl2", "words"],
  ["Pd(PPh3)4", "C72H60P4Pd", "words"],
  ["Ac2O", "C4H6O3", "words"],
  ["t-BuOK", "C4H9KO", "words"],
  // (a scheme's words)
  ["rt", NO_NAME, "words"],
  ["no", NO_NAME, "words"],
  ["on", NO_NAME, "words"],
  ["in", NO_NAME, "words"],
  ["hv", NO_NAME, "words"],
  ["10%", NO_NAME, "words"],
  ["80", NO_NAME, "words"],
  ["80C", NO_NAME, "words"],
  ["2 h", NO_NAME, "words"],
  ["8", "C8H16", "words"],
  ["Boc-Ala-OH", "C8H15NO4", "words"],
  ["Rt", NO_NAME, "words"],
  ...["reflux", "overnight", "yield", "heat", "workup", "quench", "dark", "then", "bath", "some", "set", "memo"].map((t): [string, string, string] => [t, NO_NAME, NO_NAME]),
  // (in another case)
  ["Water", "H2O", "1 atoms"],
  ["Toluene", "C7H8", "7 atoms"],
  ["WATER", "H2O, C29H43N9O9", "1 atoms"],
  ["NACL", "ClNa, C16H29N5O6S", "words"],
  // (a SMILES, and one with a slip in it: told so)
  ["CCO", "a SMILES", "3 atoms"],
  ["CCQ", "C11H20N4O5S2", "a SMILES' fault"],
  ["C1CC(C", "a SMILES' fault", "a SMILES' fault"],
  ["1CCCCC1", "a SMILES' fault", "a SMILES' fault"],
];

describe("a text typed in Quick Add's field, and pasted", () => {
  it.each(TABLE)("%j is %s, and %s", async (text, field, page) => {
    expect([await typed(text), await pasted(text)]).toEqual([field, page]);
  });

  it("written as a formula is that formula, whatever word it spells", () => {
    expect(resolve("WAtEr", "molecule").readings[0]).toMatchObject({ label: "WAtEr", formula: "C5H3ErN4W" });
  });

  it("is a group on an atom still, by its letters", () => {
    const on = (text: string) => fieldReadings(text, true, { on: "atom", draw: () => {} }).readings.map((r) => ("label" in r ? r.label : r.as));
    expect(on("no")).toEqual(["NO"]);
    expect(on("tfa")).toEqual(["Tfa", "TFA"]);
  });
});

/** The structures the dictionary has by a name alone: the name, its formula, its molar mass in g/mol, its SMILES. */
const STRUCTURES: [string, string, number, string][] = [
  ["heptane", "C7H16", 100.21, "CCCCCCC"],
  ["cyclohexane", "C6H12", 84.16, "C1CCCCC1"],
  ["o-xylene", "C8H10", 106.17, "Cc1ccccc1C"],
  ["m-xylene", "C8H10", 106.17, "Cc1cccc(C)c1"],
  ["p-xylene", "C8H10", 106.17, "Cc1ccc(C)cc1"],
  ["mesitylene", "C9H12", 120.2, "Cc1cc(C)cc(C)c1"],
  ["ethylene glycol", "C2H6O2", 62.07, "OCCO"],
  ["piperidine", "C5H11N", 85.15, "C1CCNCC1"],
  ["pyrrolidine", "C4H9N", 71.12, "C1CCNC1"],
  ["morpholine", "C4H9NO", 87.12, "C1COCCN1"],
  ["naphthalene", "C10H8", 128.17, "c1ccc2ccccc2c1"],
  ["furan", "C4H4O", 68.07, "c1ccoc1"],
  ["pyrrole", "C4H5N", 67.09, "c1cc[nH]c1"],
  ["thiophene", "C4H4S", 84.14, "c1ccsc1"],
  ["indole", "C8H7N", 117.15, "c1ccc2[nH]ccc2c1"],
  ["quinoline", "C9H7N", 129.16, "c1ccc2ncccc2c1"],
  ["styrene", "C8H8", 104.15, "C=Cc1ccccc1"],
  ["urea", "CH4N2O", 60.06, "NC(N)=O"],
];

/** Each atom's element, charge, bond orders and neighbours' elements, in order: the same of two drawings of one of these. */
const shape = (g: { atoms: { el: string }[]; bonds: { a1: number; a2: number; order: number }[] }) =>
  g.atoms.map((a, i) => a.el + g.bonds.filter((b) => b.a1 === i || b.a2 === i).map((b) => g.atoms[b.a1 === i ? b.a2 : b.a1].el + b.order).sort().join("")).sort();

const massOf = (formula: string) => [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((sum, [, el, n]) => sum + standardWeight(el)! * Number(n || 1), 0);

describe("the dictionary's names", () => {
  it.each(STRUCTURES)("%s is %s, %f g/mol, %s", (name, formula, mass, smiles) => {
    const [r] = resolve(name, "molecule").readings;
    const [drawn] = resolve(smiles, "molecule").readings;
    expect(r).toMatchObject({ as: "label", name, formula });
    expect(massOf(formula)).toBeCloseTo(mass, 1);
    expect(shape((r as { group: Parameters<typeof shape>[0] }).group)).toEqual(shape((drawn as { group: Parameters<typeof shape>[0] }).group));
  });

  it("each draw what their label does", () => {
    for (const [label, ...names] of COMPOUND_NAMES)
      for (const name of names) {
        const [r] = resolve(name, "molecule").readings;
        const [own] = resolve(label, "molecule").readings.filter((x) => x.as === "label");
        expect([name, r && "formula" in r && r.formula]).toEqual([name, own && "formula" in own && own.formula]);
        expect(own, label).toBeDefined();
      }
  });
});
