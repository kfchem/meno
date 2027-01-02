import type { Row } from "../table";

const ACROSS = ["1", "2", "3", "4", "5", "6"];
type More = Partial<Row>;
const ion = (word: string, charge: "cation" | "anion", kind: Row["kind"], structure: string, rule: string, more: More = {}): Row => ({ word, kind, structure, ion: charge, rule, status: "preferred", source: "read", ...more });
const metal = (word: string, structure: string) => ion(word, "cation", "salt", structure, "P-65.6.2.1");
const simple = (word: string, structure: string, more: More = {}) => ion(word, "anion", "salt", structure, "P-77.1.1", more);

/** The metals whose hydrides are salts of the ion H-; on the others hydrogen is bonded, or how it is held is not settled. */
export const WITH_HYDRIDE_IONS: readonly string[] = ["Li", "Na", "K", "Rb", "Cs", "Ca", "Sr", "Ba"];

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

const CHROMENYLIUM = "[O+]1=CC=CC2=CC=CC=C12";
const ON_CHROMENE = ["1", "2", "3", "4", "4a", "5", "6", "7", "8", "8a"];
const ISOCHROMENYLIUM = "C1=[O+]C=CC2=CC=CC=C12";
const ON_ISOCHROMENE = ON_CHROMENE;
const XANTHYLIUM = "C1=CC=CC2=[O+]C3=CC=CC=C3C=C12";
const ON_XANTHENE = ["1", "2", "3", "4", "4a", "10", "10a", "5", "6", "7", "8", "8a", "9", "9a"];

const charged = (word: string, structure: string, rule: string, more: More = {}): Row => ({ word, kind: "prefix", structure, rule, status: "preferred", source: "read", ...more });
const onAtom = (atom: string, status: Row["status"] = "preferred"): More => ({ locants: [atom], status });

/** Substituents with a charge of their own: of an ion that has a senior one (P-72.6, P-73.6), and of a zwitterion (P-74.2). */
export const CHARGED_PREFIXES: Row[] = [
  charged("azaniumyl", "*[NH3+]", "P-73.6", { ...onAtom("N"), apart: true }),
  charged("ammonio", "*[NH3+]", "P-73.6", onAtom("N", "general")),
  charged("azaniumylidene", "*=[NH2+]", "P-73.6", onAtom("N")),
  charged("iminio", "*=[NH2+]", "P-73.6", onAtom("N", "general")),
  charged("oxidaniumyl", "*[OH2+]", "P-73.6", onAtom("O")),
  charged("sulfaniumyl", "*[SH2+]", "P-73.6", onAtom("S")),
  charged("sulfonio", "*[SH2+]", "P-73.6", onAtom("S", "general")),
  charged("phosphaniumyl", "*[PH3+]", "P-73.6", onAtom("P")),
  charged("phosphonio", "*[PH3+]", "P-73.6", onAtom("P", "general")),
  charged("diazonio", "*[N+]#N", "P-73.6", { status: "general" }),
  charged("oxido", "*[O-]", "P-72.6.2"),
  charged("sulfido", "*[S-]", "P-72.6.2"),
  charged("azanidyl", "*[NH-]", "P-72.6.3", onAtom("N")),
  charged("carboxylato", "*C(=O)[O-]", "P-72.6.1"),
  // (the ending of the anion, "carbodithioate", with "ato"; that of -CO-S(-) and -CS-O(-) is one word, P-72.2.2.2.1.1. In brackets as the acids' own words are, P-65.2.1.6)
  charged("carbodithioato", "*C(=S)[S-]", "P-72.6.1", { enclosed: true }),
  charged("carbothioato", "*C(=O)[S-]", "P-72.6.1", { enclosed: true, swapped: [{ structure: "*C(=S)[O-]" }] }),
  charged("sulfonato", "*S(=O)(=O)[O-]", "P-72.6.1"),
  charged("sulfinato", "*S(=O)[O-]", "P-72.6.1"),
  charged("phosphinato", "*[PH](=O)[O-]", "P-72.6.1", { locants: ["P", "", ""], status: "read" }),
  charged("phosphonato", "*P(=O)([O-])[O-]", "P-72.6.1"),
];

/** The endings of ions, and the ions that keep a name. An ending without a structure puts a hydron on an atom of the parent. */
export const IONS: Row[] = [
  ion("ium", "cation", "ion", "", "P-73.1.1.2", { structure: undefined, value: 1 }),
  // (a hydron taken away from an atom of the parent, and a hydride)
  ion("id(e)", "anion", "ion", "", "P-72.2.2.1", { structure: undefined, value: -1 }),
  // (a hydride ion added to an atom of the parent)
  ion("uide", "anion", "ion", "", "P-72.3", { structure: undefined, value: -2 }),
  ion("ylium", "cation", "ion", "", "P-73.2.2.1.1", { structure: undefined, value: 0 }),
  ion("aminium", "cation", "ion", "*[NH3+]", "P-73.1.2.1"),
  ion("diazonium", "cation", "ion", "*[N+]#N", "P-73.2.2.3"),
  ion("aminide", "anion", "ion", "*[NH-]", "P-72.2.2.2.3"),
  // (a nitrogen with two charges, on one group)
  ion("aminediide", "anion", "ion", "*[N-2]", "P-72.2.2.2.3"),
  ion("olate", "anion", "ion", "*[O-]", "P-72.2.2.2.2"),
  ion("thiolate", "anion", "ion", "*[S-]", "P-72.2.2.2.2"),
  ion("selenolate", "anion", "ion", "*[Se-]", "P-72.2.2.2.2"),
  // (table 7.4: the suffixes of amides, imines and amidines with a hydron)
  ion("iminium", "cation", "ion", "*=[NH2+]", "P-73.1.2.1"),
  ion("amidium", "cation", "ion", "*(=O)[NH3+]", "P-73.1.2.1", { at: "end" }),
  ion("carboxamidium", "cation", "ion", "*C(=O)[NH3+]", "P-73.1.2.1"),
  ion("imidamidium", "cation", "ion", "*(=[NH2+])N", "P-73.1.2.1", { at: "end" }),
  ion("carboximidamidium", "cation", "ion", "*C(=[NH2+])N", "P-73.1.2.1"),
  ion("carboxamidinium", "cation", "ion", "*C(=[NH2+])N", "P-73.1.2.1", { status: "general" }),
  ion("guanidinium", "cation", "functional", "NC(=[NH2+])N", "P-73.1.2.1", { locants: ["1", "", "2", "3"], also: { N: "1", "N'": "3", "N''": "2" } }),
  ion("uronium", "cation", "functional", "OC(=[NH2+])N", "P-73.1.2.2", { locants: ["O", "", "N'", "N"], also: { "1": "N", "2": "O", "3": "N'" } }),
  ion("thiouronium", "cation", "functional", "SC(=[NH2+])N", "P-73.1.2.2", { locants: ["S", "", "N'", "N"], also: { "1": "N", "2": "S", "3": "N'" } }),
  ion("isothiouronium", "cation", "functional", "SC(=[NH2+])N", "P-73.1.2.2", { locants: ["S", "", "N'", "N"], also: { "1": "N", "2": "S", "3": "N'" }, status: "general" }),
  ion("benzamidinium", "cation", "functional", "NC(=[NH2+])C1=CC=CC=C1", "P-73.1.2.1", { locants: ["N", "", "N'", ...ACROSS], status: "general" }),
  ion("ammonium", "cation", "functional", "[NH4+]", "P-73.1.1.1", { locants: ["N"] }),
  ion("azanium", "cation", "functional", "[NH4+]", "P-73.1.1.2", { locants: ["N"], status: "general" }),
  ion("phosphanium", "cation", "functional", "[PH4+]", "P-73.1.1.2", { locants: ["P"] }),
  ion("sulfanium", "cation", "functional", "[SH3+]", "P-73.1.1.2", { locants: ["S"] }),
  ion("oxidanium", "cation", "functional", "[OH3+]", "P-73.1.1.2", { locants: ["O"] }),
  ion("oxonium", "cation", "functional", "[OH3+]", "P-73.1.1.1", { locants: ["O"], status: "general" }),
  ion("pyrylium", "cation", "parent", "[O+]1=CC=CC=C1", "P-73.3.2", { locants: ACROSS }),
  ion("thiopyrylium", "cation", "parent", "[S+]1=CC=CC=C1", "P-73.3.2", { locants: ACROSS }),
  ion("chromenylium", "cation", "parent", CHROMENYLIUM, "P-73.3.2", { locants: ON_CHROMENE }),
  ion("flavylium", "cation", "parent", "[O+]1=C(C2=CC=CC=C2)C=CC3=CC=CC=C13", "P-73.3.2", { locants: ["1", "2", "1'", "2'", "3'", "4'", "5'", "6'", "3", "4", "4a", "5", "6", "7", "8", "8a"], status: "general" }),
  ion("xanthylium", "cation", "parent", XANTHYLIUM, "P-73.3.2", { locants: ON_XANTHENE }),
  ion("isochromenylium", "cation", "parent", ISOCHROMENYLIUM, "P-73.3.2", { locants: ON_ISOCHROMENE }),
  ion("thiochromenylium", "cation", "parent", CHROMENYLIUM.replace("O", "S"), "P-73.3.2", { locants: ON_CHROMENE }),
  ion("thioxanthylium", "cation", "parent", XANTHYLIUM.replace("O", "S"), "P-73.3.2", { locants: ON_XANTHENE }),
  // (the same rings by words that are in use)
  ion("1-benzopyrylium", "cation", "parent", CHROMENYLIUM, "P-73.3.2", { locants: ON_CHROMENE, status: "read" }),
  ion("benzopyrylium", "cation", "parent", CHROMENYLIUM, "P-73.3.2", { locants: ON_CHROMENE, status: "read" }),
  ion("2-benzopyrylium", "cation", "parent", ISOCHROMENYLIUM, "P-73.3.2", { locants: ON_ISOCHROMENE, status: "read" }),
  ion("anilinium", "cation", "functional", "[NH3+]C1=CC=CC=C1", "P-73.1.2.1", { locants: ["N", ...ACROSS] }),
  ion("methoxide", "anion", "functional", "[O-]C", "P-72.2.2.2.2"),
  ion("ethoxide", "anion", "functional", "[O-]CC", "P-72.2.2.2.2", { locants: ["", "1", "2"] }),
  ion("propoxide", "anion", "functional", "[O-]CCC", "P-72.2.2.2.2", { locants: ["", "1", "2", "3"] }),
  ion("butoxide", "anion", "functional", "[O-]CCCC", "P-72.2.2.2.2", { locants: ["", "1", "2", "3", "4"] }),
  ion("tert-butoxide", "anion", "functional", "[O-]C(C)(C)C", "P-72.2.2.2.2", { substitution: "none" }),
  ion("isopropoxide", "anion", "functional", "[O-]C(C)C", "P-72.2.2.2.2", { substitution: "none", status: "general" }),
  ion("phenoxide", "anion", "functional", "[O-]C1=CC=CC=C1", "P-72.2.2.2.2", { locants: ["", ...ACROSS] }),
  ion("phenolate", "anion", "functional", "[O-]C1=CC=CC=C1", "P-72.2.2.2.2", { locants: ["", ...ACROSS], status: "general" }),
  // (the ring whose five atoms share the charge has no places said, P-76)
  ion("cyclopentadienide", "anion", "functional", "[CH-]1C=CC=C1", "P-76", { locants: ACROSS.slice(0, 5), status: "general" }),
  ion("aminoxide", "anion", "functional", "[O-]N", "P-72.2.2.2.2", { locants: ["O", "N"] }),
];
/** The words that `writeAnions.ts` puts in place of a hydride's: for a hydride ion added, for a hydroxylamine without its hydron, and for an aci-nitro compound without its own (P-67.1.6). */
export const UIDE = "uide";
export const AMINOXIDE = "aminoxide";
/** An amine's N with both hydrons gone (P-72.2.2.2.3), and the whole of ethyne (P-72.2.2.1). */
export const AMINEDIIDE = "aminediide";
export const ETHYNEDIIDE = "ethynediide";
export const AZINATE = "azinate";
/** The ending of an acid's ion with Se for S (P-65.1.5.1), and with S for O in a sulfonate (P-65.3.2.1). */
export const SELENO_FOR_THIO = { thiolate: ["thiolate", "selenolate"], acid: ["thioate", "selenoate"], sulfonate: ["sulfonate", "sulfonothioate"] } as const;
/** The acyl group of an imidic acid by the word of its amide (P-65.1.7.2.2, P-66.4.1.2.1.3). */
export const ACYL_OF_AMIDINE = [{ amidine: "imidamide", acyl: "imidoyl" }, { amidine: "guanidine", acyl: "carbamimidoyl" }] as const;
/** The alcohol that is a cation by itself, and its esters of acids with more than one OH. */
export const CHOLINE = "choline";
export const CHOLINE_ESTERS: Readonly<Record<string, string>> = { sulfate: "C[N+](C)(C)CCOS(=O)(=O)[O-]", sulphate: "C[N+](C)(C)CCOS(=O)(=O)[O-]", phosphate: "C[N+](C)(C)CCOP(=O)(O)[O-]" };
/** The hydrogen an anion keeps, a word of its own (P-65.6.2.3), and the ending of an amide that is a metal's. */
export const HYDROGEN = "hydrogen ";
export const METAL_AMIDE = "amide";
/** The charge of an ion in brackets at the end of its name: "(2-)". */
export const CHARGE_NUMBER = /\((\d)([+-])\)$/;
/** The word behind an amino acid's name for its form with a hydron moved from the acid to the amine (P-103.2.4.4). */
export const ZWITTERION = "zwitterion";

/** The acids with more than one OH whose esters are named with fewer groups too, and no hydrogen said: by the rule the anion (P-67.1.3.2), in general use the acid. */
export const PARTIAL_ESTERS: readonly string[] = ["sulfate", "sulphate", "phosphate", "diphosphate", "triphosphate"];

/** The group left of oxalic acid (P-65.1.2.2.3), and the two parts its ion is said by. */
export const OXALIC_GROUP = { acid: "oxalo", ion: "carboxylatocarbonyl" };
