// A text typed in Quick Add's field and pasted on the page: names are names, whatever their case; a word in small letters is no row of
// elements; and what is plainly no SMILES is not told of one's fault (docs/EDITOR-2D.md, *Quick Add*). The formulas are written by hand.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../../lib/clipboard";
import { compoundNamed, COMPOUND_NAMES } from "../../../../lib/chem/compoundNames";
import { isConditionWord } from "../../../../lib/chem/conditionWords";
import { standardWeight } from "../../../../lib/chem/isotopes";
import { keptLabel, liveLabel } from "../../../../lib/chem/smartLabel";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { useNotices } from "../../../notices";
import { createWorkspaceDocument } from "../document";
import { enterDoes, fieldReadings, fieldRows, readSmiles } from "../quickAddSmiles";
import { connectStoreToDocument, createEditorStore } from "../store";
import { labelReading } from "../utils/labelTyping";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { structureOnClipboard } from "./fromClipboard";
import { smilesArriving } from "./fromSmiles";
import { namesRead } from "./patternOff";
import { resolve } from "./resolve";
import "../../../../testing/cleaningThere";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a name is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", async (original) => ({
  ...(await original<typeof import("../../../../lib/roles/worker")>()),
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

// (a paste waits 300 ms for a name to be read: the words of names are made before, as in a worker that has started)
beforeAll(async () => void (await namesRead(["ethane"])));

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
  // (without their last e, or with one too many, as other languages spell them: read as names, not by the dictionary's own words)
  ["toluen", NO_NAME, "7 atoms"],
  ["pyridin", NO_NAME, "6 atoms"],
  ["tetrahydrofurane", NO_NAME, "5 atoms"],
  ["dioxan", NO_NAME, "The name pasted is that of several compounds."],
  // (with a slip)
  ...["benzaldehide", "watr", "methnol", "acetonitril", "chlorofrom", "ethanl"].map((t): [string, string, string] => [t, NO_NAME, NO_NAME]),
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
  ["nitric acid", "HNO3", "4 atoms"],
  ["HNO3", "HNO3", "words"],
  ["hno3", "HNO3", "words"],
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
  ...["reflux", "overnight", "yield", "heat", "workup", "quench", "dark", "then", "bath"].map((t): [string, string, string] => [t, NO_NAME, "words"]),
  // (a compound's name Meno has not, and a word no scheme writes)
  ...["ryanodine", "some", "set", "memo"].map((t): [string, string, string] => [t, NO_NAME, NO_NAME]),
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

/** What each of them is typed on an atom, where that is not the text as it was typed: a name - water, reflux - is words there. */
const ON_ATOM: Record<string, string> = {
  thf: "THF", dmso: "DMSO", dmf: "DMF", meoh: "MeOH", etoh: "EtOH", h2o: "H2O", et2o: "Et2O", dcm: "DCM", mecn: "MeCN", etoac: "EtOAc", chcl3: "CHCl3", acoh: "AcOH",
  nacl: "NaCl", naoh: "NaOH", et3n: "Et3N", k2co3: "K2CO3", nabh4: "NaBH4", lda: "LDA", nah: "NaH", hcl: "HCl", tfa: "Tfa", koh: "KOH", kf: "KF", cui: "CuI",
  hno3: "HNO3", tbscl: "TBSCl", tmsotf: "TMSOTf", nbs: "NBS",
  // (a carbon with a mass number typed before it)
  // (words too, and groups first there: nitroso, indium, S-OMe, S-Et, O-MEM)
  no: "NO", on: "NO", in: "In", some: "SOMe", set: "SEt", memo: "OMEM",
};

/** `text` typed on a carbon of ethane, as the label box keeps it: what the atom is then, what is said, and what it is once undone. */
function labelled(text: string) {
  useNotices.setState({ notices: [] });
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("load", (d) => ({ ...d, model: drawnFromSmiles("CC") }));
  const { id } = store.getState().model.atoms[0];
  const now = () => store.getState().model.atoms.find((a) => a.id === id)!.el;
  store.getState().beginLabelEdit(id, "");
  store.getState().setLabelEditValue(keptLabel(text, labelReading));
  store.getState().commitLabelEdit(text);
  const el = now();
  const said = useNotices.getState().notices.map((n) => n.text);
  doc.undo();
  return { el, said, undone: now() };
}

describe("a text typed in Quick Add's field, and pasted", () => {
  it.each(TABLE)("%j is %s, and %s", async (text, field, page) => {
    expect([await typed(text), await pasted(text)]).toEqual([field, page]);
  });

  it("is words, pasted, where it is a word of a scheme's conditions, in any case, joined to another or with a full stop", async () => {
    for (const text of ["Reflux", "OVERNIGHT", "work-up", "one-pot", "reflux/overnight", "o/n", "o.n.", "r.t.", "aq.", "cat.", "h\u03bd", "sat", "neat", "microwave", "quant.", "dropwise"]) expect([text, await pasted(text)]).toEqual([text, "words"]);
    // (no part of a list of them that has another word in it)
    for (const text of ["reflux-aspirin", "ryanodine", "warfarin", "refluxane"]) expect([text, await pasted(text)]).toEqual([text, NO_NAME]);
  });

  it("no word of a scheme's conditions is a compound's name the dictionary has", () => {
    for (const word of ["reflux", "ice", "light", "air", "neat", "cat", "sat", "led", "dry", "open", "add", "step"]) {
      expect([word, isConditionWord(word), compoundNamed(word)]).toEqual([word, true, null]);
    }
  });

  it("written as a formula is that formula, whatever word it spells", () => {
    expect(resolve("WAtEr", "molecule").readings[0]).toMatchObject({ label: "WAtEr", formula: "C5H3ErN4W" });
  });

  it("typed on an atom is the group its letters write, or the words it is", () => {
    const labels = Object.fromEntries(TABLE.map(([text]) => [text, labelled(text).el]));
    expect(labels).toEqual(Object.fromEntries(TABLE.map(([text]) => [text, ON_ATOM[text] ?? text])));
  });

  it("is a group on an atom still, by its letters", () => {
    const on = (text: string) => fieldReadings(text, true, { on: "atom", draw: () => {} }).readings.map((r) => ("label" in r ? r.label : r.as));
    expect(on("no")).toEqual(["NO"]);
    expect(on("tfa")).toEqual(["Tfa", "TFA"]);
    // (a compound by its name, and no group of its letters)
    expect(["water", "ether", "bath", "home"].map(on)).toEqual([["H2O"], ["Et2O"], [], []]);
  });

  it("a word typed on an atom is kept as typed and said to be words, one step to undo; as it is typed no letter of it is made a capital", () => {
    for (const word of ["water", "Water", "ether", "bath", "then", "home", "name", "know", "who", "snip", "hopi", "ice", "lime", "chat", "pass", "soho"]) {
      const { el, said, undone } = labelled(word);
      expect([word, el, liveLabel(word, labelReading), undone]).toEqual([word, word, word, "C"]);
      expect(said, word).toEqual([`${word} is not an element or a group Meno reads, so it is kept as words, and this atom is no longer a carbon. Undo brings the carbon back.`]);
    }
  });

  it("a group typed in small letters on an atom is that group, whatever word it spells", () => {
    const groups = {
      me: "Me", ph: "Ph", boc: "Boc", ome: "OMe", no2: "NO2", cf3: "CF3", come: "COMe", cook: "COOK", set: "SEt", net: "NEt", oac: "OAc", nhboc: "NHBoc", otbs: "OTBS",
      cooh: "COOH", choh: "CHOH", choac: "CHOAc", sotol: "SOTol", hotf: "HOTf", nih: "NiH", clzn: "ZnCl", mgbr: "MgBr", zncn: "ZnCN", znbu: "ZnBu", phio: "PhIO", npent: "n-Pent", nhsecbu: "NHsec-Bu", mgotbu: "MgOt-Bu", opg: "OPG", cocl: "COCl", oat: "OAt",
    };
    expect(Object.fromEntries(Object.keys(groups).map((t) => [t, keptLabel(t, labelReading)]))).toEqual(groups);
    // (and written as it is written, any row of elements)
    expect(["WAtEr", "BAtH", "HOMe"].map((t) => keptLabel(t, labelReading))).toEqual(["WAtEr", "BAtH", "HOMe"]);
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

  it("the plain alkanes, methane to icosane, are had by name, each its chain; icosane by its other name too", async () => {
    const names = "methane ethane propane butane pentane hexane heptane octane nonane decane undecane dodecane tridecane tetradecane pentadecane hexadecane heptadecane octadecane nonadecane icosane eicosane".split(" ");
    for (const [i, name] of names.entries()) {
      const n = Math.min(i + 1, 20);
      const [r] = resolve(name, "molecule").readings;
      expect(r, name).toMatchObject({ as: "label", formula: `C${n > 1 ? n : ""}H${2 * n + 2}` });
      const { atoms, bonds } = (r as { group: { atoms: { el: string }[]; bonds: { a1: number; a2: number; order: number }[] } }).group;
      // (a chain: every carbon with one neighbour or two, and none left out)
      const degrees = atoms.map((_, k) => bonds.filter((b) => b.a1 === k || b.a2 === k).length).sort();
      expect([name, atoms.every((a) => a.el === "C"), degrees]).toEqual([name, true, n === 1 ? [0] : [1, 1, ...Array<number>(n - 2).fill(2)]]);
    }
    expect([await typed("Butane"), await pasted("butane"), await pasted("methane")]).toEqual(["C4H10", "4 atoms", "1 atoms"]);
    // (a word such a name ends, no compound of the dictionary's, is none still)
    for (const word of ["isobutane", "cyclooctane", "bromoethane", "urethane"]) expect(compoundNamed(word), word).toBeNull();
  });

  it("each draw what their label does", () => {
    for (const [label, ...names] of COMPOUND_NAMES)
      for (const name of names) {
        const [r] = resolve(name, "molecule").readings;
        const [own] = resolve(label, "molecule").readings.filter((x) => x.as === "label");
        expect([name, r && "formula" in r && r.formula]).toEqual([name, own && "formula" in own && own.formula]);
        expect(own, label).toBeDefined();
      }
  }, measured(3_950));
});
