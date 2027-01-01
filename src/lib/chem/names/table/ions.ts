import type { Row } from "../table";

const ACROSS = ["1", "2", "3", "4", "5", "6"];
type More = Partial<Row>;
const ion = (word: string, charge: "cation" | "anion", kind: Row["kind"], structure: string, rule: string, more: More = {}): Row => ({ word, kind, structure, ion: charge, rule, status: "preferred", source: "read", ...more });
const metal = (word: string, structure: string) => ion(word, "cation", "salt", structure, "P-65.6.2.1");
const simple = (word: string, structure: string, more: More = {}) => ion(word, "anion", "salt", structure, "P-77.1.1", more);

/** The ions that are not organic in the salts of organic compounds, each a word of its own. */
export const SIMPLE_IONS: Row[] = [
  metal("lithium", "[Li+]"),
  metal("sodium", "[Na+]"),
  metal("potassium", "[K+]"),
  metal("caesium", "[Cs+]"),
  { ...metal("cesium", "[Cs+]"), status: "read" },
  metal("magnesium", "[Mg+2]"),
  metal("calcium", "[Ca+2]"),
  simple("fluoride", "[F-]"),
  simple("chloride", "[Cl-]"),
  simple("bromide", "[Br-]"),
  simple("iodide", "[I-]"),
  simple("hydroxide", "[OH-]", { rule: "P-72.2.2.2.2" }),
  // ("disulfate" is another ion)
  simple("sulfate", "[O-]S(=O)(=O)[O-]", { apart: true }),
  simple("hydrogen sulfate", "OS(=O)(=O)[O-]", { apart: true }),
  // (and "dicarbonate" another)
  simple("carbonate", "[O-]C(=O)[O-]", { rule: "P-65.6.2.1", apart: true }),
  simple("hydrogen carbonate", "OC(=O)[O-]", { rule: "P-65.6.2.3.2", apart: true }),
  simple("nitrate", "[O-][N+](=O)[O-]"),
  simple("perchlorate", "[O-]Cl(=O)(=O)=O", { apart: true }),
  simple("tetrafluoroborate", "F[B-](F)(F)F", { apart: true, status: "general" }),
  simple("hexafluorophosphate", "F[P-](F)(F)(F)(F)F", { apart: true, status: "general" }),
];

/** An acid of a halogen beside the unaltered name of its base (P-77.1.3 (3)). */
export const HYDROHALIDES: Row[] = ([["hydrofluoride", "F"], ["hydrochloride", "Cl"], ["hydrobromide", "Br"], ["hydroiodide", "I"]] as const).map(([word, structure]) => ({ word, kind: "hydrohalide", structure, rule: "P-77.1.3", status: "general", source: "read" }));

/** The endings of ions, and the ions that keep a name. An ending without a structure puts a hydron on an atom of the parent. */
export const IONS: Row[] = [
  ion("ium", "cation", "ion", "", "P-73.1.1.2", { structure: undefined, value: 1 }),
  ion("aminium", "cation", "ion", "*[NH3+]", "P-73.1.2.1"),
  ion("aminide", "anion", "ion", "*[NH-]", "P-72.2.2.2.3"),
  ion("olate", "anion", "ion", "*[O-]", "P-72.2.2.2.2"),
  ion("thiolate", "anion", "ion", "*[S-]", "P-72.2.2.2.2"),
  ion("ammonium", "cation", "functional", "[NH4+]", "P-73.1.1.1", { locants: ["N"] }),
  ion("azanium", "cation", "functional", "[NH4+]", "P-73.1.1.2", { locants: ["N"], status: "general" }),
  ion("anilinium", "cation", "functional", "[NH3+]C1=CC=CC=C1", "P-73.1.2.1", { locants: ["N", ...ACROSS] }),
  ion("methoxide", "anion", "functional", "[O-]C", "P-72.2.2.2.2"),
  ion("ethoxide", "anion", "functional", "[O-]CC", "P-72.2.2.2.2", { locants: ["", "1", "2"] }),
  ion("propoxide", "anion", "functional", "[O-]CCC", "P-72.2.2.2.2", { locants: ["", "1", "2", "3"] }),
  ion("butoxide", "anion", "functional", "[O-]CCCC", "P-72.2.2.2.2", { locants: ["", "1", "2", "3", "4"] }),
  ion("tert-butoxide", "anion", "functional", "[O-]C(C)(C)C", "P-72.2.2.2.2", { substitution: "none" }),
  ion("isopropoxide", "anion", "functional", "[O-]C(C)C", "P-72.2.2.2.2", { substitution: "none", status: "general" }),
  ion("phenoxide", "anion", "functional", "[O-]C1=CC=CC=C1", "P-72.2.2.2.2", { locants: ["", ...ACROSS] }),
  ion("phenolate", "anion", "functional", "[O-]C1=CC=CC=C1", "P-72.2.2.2.2", { locants: ["", ...ACROSS], status: "general" }),
];
/** The alcohol that is a cation by itself, and its esters of acids with more than one OH. */
export const CHOLINE = "choline";
export const CHOLINE_ESTERS: Readonly<Record<string, string>> = { sulfate: "C[N+](C)(C)CCOS(=O)(=O)[O-]", sulphate: "C[N+](C)(C)CCOS(=O)(=O)[O-]", phosphate: "C[N+](C)(C)CCOP(=O)(O)[O-]" };
