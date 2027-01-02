import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { abbreviationOf, abbreviationStructure } from "./abbreviations";
import { cipOf } from "./cip/testdata/cipFrom";
import { compoundNamed } from "./compoundNames";
import { identity } from "./identity";
import { structureFormula } from "./ligands";
import { readName } from "./names/read";
import { reagentOf } from "./reagents";
import { ALSO_MEANT, SHORT_FOR, SHORT_NAMES } from "./shortNames";

/** A structure as a text of its own, its deuterium atoms told from hydrogen by another element in their place. */
const same = (smiles: string) => identity(smilesInput(smiles.replace(/\[2H\]/g, "[At]"))).text;

// each one's molecular formula, counted by hand from what the letters stand for
const FORMULAS: Record<string, string> = {
  MIBK: "C6H12O", "o-DCB": "C6H4Cl2", TCB: "C6H3Cl3", TCE: "C2HCl3", "1,1,2,2-tetrachloroethane": "C2H2Cl4", DMI: "C5H10N2O",
  TMU: "C5H12N2O", GBL: "C4H6O2", tetrahydropyran: "C5H10O", DMC: "C3H6O3", DEC: "C5H10O3", NMF: "C2H5NO", DEG: "C4H10O3", TEG: "C6H14O4",
  "DMSO-d6": "C2D6OS", "THF-d8": "C4D8O", "DMF-d7": "C3D7NO", CD3OD: "CD4O", C2D5OD: "C2D6O", "acetone-d6": "C3D6O", C6D6: "C6D6", C6D5CD3: "C7D8",
  C6D12: "C6D12", C5D5N: "C5D5N", "dioxane-d8": "C4D8O2", "DCE-d4": "C2D4Cl2", C2D2Cl4: "C2D2Cl4", CD3CO2D: "C2D4O2", CF3CO2D: "C2DF3O2",
  C6D5Cl: "C6D5Cl", C6D5Br: "C6D5Br", C6D5NO2: "C6D5NO2",
  NMI: "C4H6N2", DTBMP: "C14H23N", "2,6-di-tert-butylpyridine": "C13H21N", TMP: "C9H19N", "1,2,2,6,6-pentamethylpiperidine": "C10H21N",
  PMDTA: "C9H23N3", HMTA: "C6H12N4", DMEDA: "C4H12N2", MEA: "C2H7NO", diethanolamine: "C4H11NO2", triethanolamine: "C6H15NO3",
  "N-ethylmorpholine": "C6H13NO", TBAOH: "C16H37NO", TMAH: "C4H13NO", "Triton B": "C10H17NO",
  TCA: "C2HCl3O2", DCA: "C2H2Cl2O2", EDTA: "C10H16N2O8", EGTA: "C14H24N2O10", DTPA: "C14H23N3O10", NTA: "C6H9NO6",
  "Meldrum's acid": "C6H8O4", MTPA: "C10H9F3O3",
  BPO: "C14H10O4", CHP: "C9H12O2", DTBP: "C8H18O2", TBPB: "C11H14O3", UHP: "CH6N2O3", HTIB: "C13H13IO4S", TEMPOL: "C9H18NO2",
  "Collins reagent": "C10H10CrN2O3",
  TCEP: "C9H15O6P", BME: "C2H6OS", TMDSO: "C4H14OSi2", B2cat2: "C12H8B2O4", Rongalite: "CH3NaO3S",
  DCDMH: "C5H6Cl2N2O2", DIH: "C5H6I2N2O2", NBSac: "C7H4BrNO3S", NBA: "C2H4BrNO", NPSP: "C14H9NO2Se", "Chloramine-T": "C7H7ClNNaO2S", "Vilsmeier reagent": "C3H7Cl2N",
  HCTU: "C11H15ClF6N5OP", TATU: "C10H15BF4N6O", TSTU: "C9H16BF4N3O3", TPTU: "C10H16BF4N3O2", TFFH: "C5H12F7N2P", PyBrOP: "C12H24BrF6N3P2",
  CDMT: "C5H6ClN3O2", DSC: "C9H8N2O7", DEPC: "C5H10NO3P", FDPP: "C18H10F5O2P", IBCF: "C5H9ClO2", IIDQ: "C18H25NO3", MSNT: "C11H12N4O4S",
  TCDI: "C7H6N4S", DTBAD: "C10H18N2O4", TMAD: "C6H12N4O2", ADDP: "C12H20N4O2", "2-chloro-1,3-dimethylimidazolinium chloride": "C5H10Cl2N2",
  CSI: "CClNO3S", "dimethyl sulfate": "C2H6O4S", "trimethyl phosphate": "C3H9O4P", "diethyl pyrocarbonate": "C6H10O5", DHP: "C5H8O",
  "2,2-dimethoxypropane": "C5H12O2", "Boc-ON": "C13H14N2O3", BSA: "C8H21NOSi2", BSTFA: "C8H18F3NOSi2", MSTFA: "C6H12F3NOSi", SESCl: "C5H13ClO2SSi",
  "MTPA-Cl": "C10H8ClF3O2", NEM: "C6H7NO2", PMSF: "C7H7FO2S", PITC: "C7H5NS", FDNB: "C6H3FN2O4",
  BINOL: "C20H14O2", SAMP: "C6H14N2O", RAMP: "C6H14N2O", "tert-butanesulfinamide": "C4H11NOS", TBAHS: "C16H37NO4S", TEBAC: "C13H22ClN", CTAB: "C19H42BrN",
  "9,10-dicyanoanthracene": "C16H8N2",
  AIBN: "C8H12N4", ACHN: "C14H20N4", ninhydrin: "C9H6O4", TosMIC: "C9H9NO2S", HMPT: "C6H18N3P", "ethyl diazoacetate": "C4H6N2O2", DMAD: "C6H6O4",
  PTAD: "C8H5N3O2", TCNE: "C6N4", TCNQ: "C12H4N4", TTF: "C6H4S4", MVK: "C4H6O", tetrafluoroethylene: "C2F4", BHT: "C15H24O",
  DPPH: "C18H12N5O6", DMPO: "C6H11NO", DNPH: "C6H6N4O4", DTNB: "C14H8N2O8S2", TNT: "C7H5N3O6", TEOS: "C8H20O4Si", TMOS: "C4H12O4Si",
  APTES: "C9H23NO3Si", BTMSA: "C8H18Si2", TBTA: "C30H30N10", TBAPF6: "C16H36F6NP", SDS: "C12H25NaO4S", HEPES: "C8H18N2O4S",
  MOPS: "C7H15NO4S", GABA: "C4H9NO2", Trolox: "C14H18O4", "Michler's ketone": "C17H20N2O", "Bredereck's reagent": "C9H22N2O",
  "Danishefsky's diene": "C8H16O2Si", "Seyferth-Gilbert reagent": "C3H7N2O3P", "Woollins' reagent": "C12H10P2Se4", "Girard's reagent T": "C5H14ClN3O",
  "Girard's reagent P": "C7H10ClN3O", "Wieland-Miescher ketone": "C11H14O2", "Hajos-Parrish ketone": "C10H12O2",
};

/** Those whose systematic name Meno's reading of names does not have: no name to read them back from, or one of an older kind. */
const NOT_BY_NAME = ["DPPH", "HCTU", "HMTA", "HTIB", "TATU", "TEMPOL", "TFFH", "Woollins' reagent"];

describe("short names of whole compounds", () => {
  it("are each of the formula its compound has, a salt neutral as a whole, attached by nothing", () => {
    expect(SHORT_NAMES.map((r) => r.label).sort()).toEqual(Object.keys(FORMULAS).sort());
    for (const r of SHORT_NAMES) {
      const s = abbreviationStructure(r.label)!;
      expect([r.label, structureFormula(s)]).toEqual([r.label, FORMULAS[r.label]]);
      expect([r.label, s.atoms.reduce((n, a) => n + (a.charge ?? 0), 0), s.attach]).toEqual([r.label, 0, []]);
    }
  });

  it("have the structure their systematic name is read as", () => {
    const unread: string[] = [];
    for (const r of SHORT_NAMES) {
      const read = readName(r.name);
      if ("stopped" in read) { unread.push(r.label); continue; }
      // (one whose hand its letters do not say is read without it)
      const flat = r.enantiomers ? r.smiles!.replace(/\[C@@?\]/g, "C") : r.smiles!;
      expect([r.label, read.readings.map((x) => same(x.smiles))]).toEqual([r.label, [same(flat)]]);
    }
    expect(unread.sort()).toEqual(NOT_BY_NAME);
    // (hexamethylenetetramine by the systematic name of its cage)
    const cage = readName("1,3,5,7-tetraazatricyclo[3.3.1.1^3,7]decane");
    expect("readings" in cage && same(cage.readings[0].smiles)).toBe(same(reagentOf("HMTA")!.reagent.smiles!));
  });

  it("have the hand their descriptor says, and none where none is said", () => {
    const hand = (label: string) => cipOf(reagentOf(label)!.reagent.smiles!).map((c) => c.split(":")[1]).join("");
    expect(["MTPA", "MTPA-Cl", "SAMP", "RAMP", "Wieland-Miescher ketone", "Hajos-Parrish ketone"].map(hand)).toEqual(["S", "R", "S", "R", "S", "S"]);
    const marked = (label: string) => abbreviationStructure(label)!.atoms.some((a) => "tetra" in a && a.tetra);
    expect(["MTPA", "(R)-MTPA", "(S)-Mosher's acid", "SAMP"].map(marked)).toEqual([false, true, true, true]);
    // (an axis the letters do not say is not passed over where a descriptor says it)
    expect(abbreviationOf("(R)-BINOL")).toBeUndefined();
  });

  it("of two meanings have the other among the compounds the dictionary draws", () => {
    for (const [letters, other] of Object.entries(ALSO_MEANT)) {
      expect([letters, compoundNamed(letters) != null, abbreviationStructure(other)?.attach.length]).toEqual([letters, true, 0]);
    }
  });

  it("for a compound of another label are read in any case, by its own name", () => {
    for (const [label, name, ...letters] of SHORT_FOR) for (const l of letters) for (const typed of [l, l.toLowerCase()]) expect([typed, compoundNamed(typed)]).toEqual([typed, { label, name }]);
  });
});
