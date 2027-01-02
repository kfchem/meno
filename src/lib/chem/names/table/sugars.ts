/**
 * The words of sugars' names (P-102). A configurational prefix says, in a D sugar, on which side each OH stands in the Fischer projection from the
 * lowest numbered centre on ("R" right, "L" left); in an L sugar every one is on the other side. A kept name is a prefix and a chain, and no more:
 * the hands stand here once.
 */
export const PREFIXES: Readonly<Record<string, string>> = {
  glycero: "R",
  erythro: "RR", threo: "LR",
  ribo: "RRR", arabino: "LRR", xylo: "RLR", lyxo: "LLR",
  allo: "RRRR", altro: "LRRR", gluco: "RLRR", manno: "LLRR", gulo: "RRLR", ido: "LRLR", galacto: "RLLR", talo: "LLLR",
};

/**
 * A name that is kept (tables 10.2 and 10.3, P-102.5.3.2): its prefix, the atoms of its chain, its carbonyl group's place, and the places without OH.
 * `found`: the hand it is nearly always met with, given first where a name has no D or L; D for the others.
 */
export type KeptSugar = { prefix: string; chain: number; carbonyl: number; deoxy?: readonly number[]; found?: "L" };
const aldoses = (chain: number, names: Record<string, string>) => Object.entries(names).map(([stem, prefix]): [string, KeptSugar] => [stem, { prefix, chain, carbonyl: 1 }]);
const ketoses = (chain: number, names: Record<string, string>) => Object.entries(names).map(([stem, prefix]): [string, KeptSugar] => [stem, { prefix, chain, carbonyl: 2 }]);
const changed = (stem: string, prefix: string, chain: number, ...deoxy: number[]): [string, KeptSugar] => [stem, { prefix, chain, carbonyl: 1, deoxy }];
export const KEPT_SUGARS: Readonly<Record<string, KeptSugar>> = Object.fromEntries([
  ...aldoses(4, { erythr: "erythro", thre: "threo" }),
  ...aldoses(5, { rib: "ribo", arabin: "arabino", xyl: "xylo", lyx: "lyxo" }),
  ...aldoses(6, { all: "allo", altr: "altro", gluc: "gluco", mann: "manno", gul: "gulo", id: "ido", galact: "galacto", tal: "talo" }),
  ...ketoses(4, { erythrul: "glycero" }),
  ...ketoses(5, { ribul: "erythro", xylul: "threo" }),
  ...ketoses(6, { psic: "ribo", fruct: "arabino", tagat: "lyxo" }),
  ...[changed("fuc", "galacto", 6, 6), changed("rhamn", "manno", 6, 6), ...ketoses(6, { sorb: "xylo" })].map(([stem, row]): [string, KeptSugar] => [stem, { ...row, found: "L" }]),
  // (the ketoses of these two, 6-deoxy-L-tagatose and 6-deoxy-L-fructose)
  ...ketoses(6, { fucul: "lyxo", rhamnul: "arabino" }).map(([stem, row]): [string, KeptSugar] => [stem, { ...row, deoxy: [6], found: "L" }]),
  changed("quinov", "gluco", 6, 6), changed("deoxyrib", "ribo", 5, 2),
  // (the 3,6- and 2,6-dideoxyhexoses of bacteria and of glycosides, by the hexose each is without two OH groups of)
  changed("abequ", "galacto", 6, 3, 6), changed("tyvel", "manno", 6, 3, 6), changed("parat", "gluco", 6, 3, 6),
  ...[changed("colit", "galacto", 6, 3, 6), changed("ascaryl", "manno", 6, 3, 6)].map(([stem, row]): [string, KeptSugar] => [stem, { ...row, found: "L" }]),
  changed("digitox", "allo", 6, 2, 6), changed("oliv", "gluco", 6, 2, 6),
  ...ketoses(7, { sedoheptul: "altro", mannoheptul: "manno" }),
]);

/** The chain of a systematic name (P-102.5.1, P-102.5.2.3): "hex" of hexose and hex-2-ulose. */
export const CHAINS: Readonly<Record<string, number>> = { tri: 3, tetr: 4, pent: 5, hex: 6, hept: 7, oct: 8, non: 9, dec: 10 };
/** From the anomeric atom to the one whose oxygen is in the ring (P-102.3.4.1). */
export const SUGAR_RINGS: Readonly<Record<string, number>> = { oxir: 1, oxet: 2, furan: 3, pyran: 4, septan: 5 };
/** A word that is a sugar's own group, in brackets or not: "(alpha-D-glucopyranosyl)", "(alpha-D-glucopyranosyluronic acid)". */
export const GLYCOSYL_GROUP = /osyl(?:uronic[ _]acid)?[)\]}]*$/;
/** The groups of pentoses whose ring is not said: on the nitrogen of a base they are the five-membered ones that nucleosides have (P-106.1). */
export const PENTOSE_OF_NUCLEOSIDES = /(rib|arabin)osyl$/;
/** Another element in place of oxygen (P-102.5.5). */
export const IN_PLACE_OF_O: Readonly<Record<string, string>> = { thio: "S", seleno: "[Se]", telluro: "[Te]" };
/** Disaccharides by their kept names (P-102.7.1), as the names made by the rule. */
export const DISACCHARIDES: Readonly<Record<string, string>> = {
  sucrose: "beta-D-fructofuranosyl alpha-D-glucopyranoside",
  trehalose: "alpha-D-glucopyranosyl alpha-D-glucopyranoside",
  lactose: "beta-D-galactopyranosyl-(1->4)-?D-glucopyranose",
  maltose: "alpha-D-glucopyranosyl-(1->4)-?D-glucopyranose",
  cellobiose: "beta-D-glucopyranosyl-(1->4)-?D-glucopyranose",
};
/**
 * What an ester may be said of after the whole compound's word, "sucrose octaacetate", "isosorbide dinitrate", beside the disaccharides; the word for all
 * OH groups; the one whose single ester is on its CH2OH in general use; and, last, the ester whose place is in use for two compounds.
 */
export const POLYOLS: readonly string[] = [
  "sorbitol", "mannitol", "galactitol", "erythritol", "threitol", "xylitol", "ribitol", "arabinitol", "pentaerythritol", "isosorbide", "isomannide", "1,4-sorbitan", "sorbitan",
];
export const ON_ALL = "per";
export const ONE_ON_CH2OH: ReadonlySet<string> = new Set(["sorbitan"]);
/** The one whose OH groups are all alike, so that any number of esters is one compound. */
export const ALL_ALIKE: ReadonlySet<string> = new Set(["pentaerythritol"]);
export const OF_TWO: ReadonlySet<string> = new Set(["sucrose 6-phosphate"]);
/** Sugars of two rings by the word a glycoside has for them, "quercetin 3-O-rutinoside", joined as they are in the glycosides met in nature. */
export const TWO_IN_GLYCOSIDES: Readonly<Record<string, string>> = {
  rutinos: "alpha-L-rhamnopyranosyl-(1->6)-beta-D-glucopyranos",
  neohesperidos: "alpha-L-rhamnopyranosyl-(1->2)-beta-D-glucopyranos",
  sophoros: "beta-D-glucopyranosyl-(1->2)-beta-D-glucopyranos",
  sambubios: "beta-D-xylopyranosyl-(1->2)-beta-D-glucopyranos",
  gentiobios: "beta-D-glucopyranosyl-(1->6)-beta-D-glucopyranos",
  robinobios: "alpha-L-rhamnopyranosyl-(1->6)-beta-D-galactopyranos",
};
/** Esters said after the name (P-102.5.6.1.1), by their acyl groups; the halogens of "acetobromo-". */
export const INORGANIC: Readonly<Record<string, string>> = { phosphate: "phosphono", diphosphate: "hydroxy(phosphonooxy)phosphoryl", sulfate: "sulfo" };
/** An ester of one of them said to keep more hydrogens than it has: a phosphate keeps two, a diphosphate three, a sulfate one (P-67.1.3.2). */
export const TOO_MANY_HYDROGENS = /(?:(?:tri|tetra|penta)hydrogen phosph|(?:tetra|penta)hydrogen (?:di|pyro)phosph|(?:di|tri|tetra)hydrogen sul(?:f|ph))ate/;
/** The ester that may have a second group beside the sugar's, "beta-D-mannopyranosyl octyl hydrogen phosphate". */
export const PHOSPHATE = "phosphate";
export const SUGAR_ESTERS: Readonly<Record<string, string>> = { acetate: "acetyl", benzoate: "benzoyl" };
export const ACETOHALO: Readonly<Record<string, string>> = { fluoro: "fluoride", chloro: "chloride", bromo: "bromide", iodo: "iodide" };
export const AT_ANOMER: Readonly<Record<string, string>> = { fluoride: "F", chloride: "Cl", bromide: "Br", iodide: "I", azide: "N(=[N+]=[N-])", trichloroacetimidate: "ClC(Cl)(Cl)C(=N)O", phosphate: "OP(=O)(O)O", diphosphate: "OP(=O)(O)OP(=O)(O)O", sulfate: "OS(=O)(=O)O" };
export const TIMES: Readonly<Record<string, number>> = { di: 2, tri: 3, tetra: 4, penta: 5, hexa: 6, hepta: 7, octa: 8, bis: 2, tris: 3, tetrakis: 4, pentakis: 5, hexakis: 6 };
/** How often a group is said after a compound's name, "3,7-di-O-", "3-monosulfate"; the word of an ether; and the ends of a uronic acid's glycosides with those of its group. */
export const HOW_OFTEN: Readonly<Record<string, number>> = { mono: 1, ...TIMES };
export const ETHER = "ether";
export const URONIDES: Readonly<Record<string, string>> = { "osiduronic acid": "uronosyl", uronide: "uronosyl" };
/** An atom that takes one group or two, and is in no group of a sugar: the group is read on it, and found again by it. */
export const HOLDER = { word: "germane", group: "germyl", el: "Ge" };
/** What a group's name has after it where it is joined by an oxygen, "glucopyranosyloxy" (P-102.6.1.2). */
export const ON_OXYGEN = "oxy";
/** The leaves that stand for a sugar's group in another compound's name, one for each group in it, with their hydrogens; none is HOLDER, which may hold that compound itself. */
export type Holder = { group: string; el: string; h: number };
export const HOLDERS: readonly Holder[] = [{ group: "stannyl", el: "Sn", h: 3 }, { group: "plumbyl", el: "Pb", h: 3 }, { group: "stibanyl", el: "Sb", h: 2 }];
/** The rings a name without one may be of, in the order they are given; the prefixes that say there is none; the sugar of one centre; H in place of OH; all OH acetylated, with a halogen. */
export const COMMON_RINGS: readonly string[] = ["pyran", "furan"];
/** The sugars that are met in chains in rings of six, where a long chain's name says no ring (the short symbols' own rule, 2-Carb-38.4). */
export const SIX_IN_CHAINS: readonly string[] = ["gluc", "galact", "mann", "fuc", "rhamn", "xyl", "quinov"];
export const CHAIN_ONLY: readonly string[] = ["aldehydo", "keto"];
export const TRIOSE_WORD = "glyceraldehyde";
export const WITHOUT_O = "deoxy";
/** A nitrogen between two places that have lost their OH, "1,5-dideoxy-1,5-imino-" (2-Carb-34.1). */
export const BRIDGING_N = "imino";
/** Two hydrogens less at a CHOH, which is then C=O (2-Carb-12.2); and the 2-ulose of an aldose, said without its place (2-Carb-12.1). */
export const WITHOUT_2H = "dehydro";
export const OSULOSE = "osulose";
export const ACETO = "aceto";
/** D-Glucitol by the name that is no longer recommended (2-Carb-19.1): always this one where no letter is before it. */
export const GLUCITOL = "sorbitol";
/** Water less between two OH groups (P-102.5.6.7.1); the sugars whose 1,2-unsaturated alditols are spoken of as glycals (2-Carb-17.2), by their stems. */
export const ANHYDRO = "anhydro";
export const GLYCALS: readonly string[] = ["gluc", "galact", "all", "rhamn", "fuc", "xyl", "arabin"];
/** Neuraminic acid and its group, with what stands before and after the letter of its anomer in the name made by the rule (2-Carb-14.2). */
export const NEURAMINIC = /(^|[- ([])(?:(alpha-|beta-|[\u03b1\u03b2]-)?)(?:D-)?neuramin(yl|ic_acid)/g;
export const NEURAMINIC_NAME: readonly [string, string] = ["5-amino-3,5-dideoxy-D-glycero-", "D-galacto-non-2-ulo"];
export const NEURAMINIC_ENDS = { group: "pyranosonosyl", ring: "pyranosonic_acid", open: "osonic_acid" };
/** Ascorbic acid, L where no letter says it (2-Carb-21.2): the enol lactone of the three forms it is a mixture of. */
export const ASCORBIC = /^(?:([DL])-)?ascorbic_acid$/;
export const ASCORBIC_NAME = "threo-hex-2-enono-1,4-lactone";

/** The sign of the D compound, where it is the same in every usual solvent (that of the L compound is the other one). */
export const SIGN_OF_D: Readonly<Record<string, "+" | "-">> = {
  glucose: "+", galactose: "+", mannose: "+", xylose: "+", fructose: "-", ribose: "-", arabinose: "-", glyceraldehyde: "+", sorbose: "+", fucose: "+",
  "tartaric acid": "-", "dimethyl tartrate": "-", "diethyl tartrate": "-", "diisopropyl tartrate": "-",
  // (an ester's sign is its own: L-lactic acid is (+), its methyl and ethyl esters (-))
  "lactic acid": "-", "methyl lactate": "+", "ethyl lactate": "+", "malic acid": "+", "dimethyl malate": "+", "diethyl malate": "+",
  "mandelic acid": "-", "methyl mandelate": "-", "ethyl mandelate": "-",
  // (of the amino acids those with one sign in water and in acid; leucine, serine, cysteine, methionine, histidine, asparagine and tryptophan have two)
  alanine: "-", valine: "-", isoleucine: "-", lysine: "-", ornithine: "-", arginine: "-", glutamine: "-", "glutamic acid": "-", "aspartic acid": "-",
  proline: "+", phenylalanine: "+", tyrosine: "+", threonine: "+",
};

/** Hydroxy acids whose D and L are fixed by use, as the name with R and S that is read for the D compound, for the L compound and for both. */
const handsOf = (D: string, L: string) => ({ D, L, DL: `rac-${D}` });
export const HANDS_OF_ACIDS: Readonly<Record<string, Readonly<Record<"D" | "L" | "DL", string>>>> = {
  tartar: handsOf("(2S,3S)", "(2R,3R)"), tartr: handsOf("(2S,3S)", "(2R,3R)"), lact: handsOf("(2R)", "(2S)"), mal: handsOf("(2R)", "(2S)"), mandel: handsOf("(R)", "(S)"),
};
