/**
 * The words of nucleosides and nucleotides (P-105, P-106), and the bases by the names that 2-Carb-33.6 joins sugars to. A base stands here in the form
 * its nucleosides have: the hydrogen of a purine's ring of five atoms on 9. What moves it, a group on 7 or 3, is not read but on xanthine.
 */
import type { Row } from "../table";

const RULE = "P-105.2.1";
const base = (word: string, structure: string, locants: readonly string[], more: Partial<Row> = {}): Row => ({ word, kind: "functional", structure, locants, rule: RULE, status: "read", source: "calculated", ...more });
const XANTHINE_9H = ["N1C=NC2=C1NC(=O)NC2=O", ["9", "8", "7", "5", "4", "3", "2", "", "1", "6", ""]] as const;
const XANTHINE_7H = ["N1C=NC2=C1C(=O)NC(=O)N2", ["7", "8", "9", "4", "5", "6", "", "1", "2", "", "3"]] as const;
// (the atoms in the order 9, 8, 7, 5, 4, 3, 2, 1, 6, with what is on 2 and 6 after each)
export const BASES: Row[] = [
  base("adenin(e)", "N1C=NC2=C1N=CN=C2N", ["9", "8", "7", "5", "4", "3", "2", "1", "6", "N6"], { also: { N: "N6" } }),
  base("guanin(e)", "N1C=NC2=C1N=C(N)NC2=O", ["9", "8", "7", "5", "4", "3", "2", "N2", "1", "6", ""], { also: { N: "N2" } }),
  base("hypoxanthin(e)", "N1C=NC2=C1N=CNC2=O", ["9", "8", "7", "5", "4", "3", "2", "1", "6", ""]),
  // (by itself the 7H form, which the crystal and water hold and of which theophylline and caffeine are made; the 9H one under a sugar or another group on 9)
  base("xanthin(e)", ...XANTHINE_9H, { alone: { unless: "9", structure: XANTHINE_7H[0], locants: XANTHINE_7H[1] } }),
  base("9h-xanthin(e)", ...XANTHINE_9H),
  base("7h-xanthin(e)", ...XANTHINE_7H),
  base("cytosin(e)", "N1C(=O)N=C(N)C=C1", ["1", "2", "", "3", "4", "N4", "5", "6"], { also: { N: "N4" } }),
  base("uracil", "N1C(=O)NC(=O)C=C1", ["1", "2", "", "3", "4", "", "5", "6"]),
  base("thymin(e)", "N1C(=O)NC(=O)C(C)=C1", ["1", "2", "", "3", "4", "", "5", "", "6"]),
  // (sulfur in place of a base's oxygen, P-105.2.1)
  ...[["uracil", "N1C(=O)NC(=S)C=C1", "4"], ["uracil", "N1C(=S)NC(=O)C=C1", "2"]].map(([word, structure, at]) => base(`${at}-thio${word}`, structure, ["1", "2", "", "3", "4", "", "5", "6"])),
  base("2-thiocytosin(e)", "N1C(=S)N=C(N)C=C1", ["1", "2", "", "3", "4", "N4", "5", "6"], { also: { N: "N4" } }),
  ...[["2-", "N1C(=S)NC(=O)C(C)=C1"], ["4-", "N1C(=O)NC(=S)C(C)=C1"]].map(([at, structure]) => base(`${at}thiothymin(e)`, structure, ["1", "2", "", "3", "4", "", "5", "", "6"])),
  base("6-thioguanin(e)", "N1C=NC2=C1N=C(N)NC2=S", ["9", "8", "7", "5", "4", "3", "2", "N2", "1", "6", ""], { also: { N: "N2" } }),
  // (the groups on a nucleoside's 5'-oxygen by their usual words: trityl itself has no numbers)
  ...[["4,4'-dimethoxytrityl", "*C(C1=CC=CC=C1)(C2=CC=C(OC)C=C2)C3=CC=C(OC)C=C3"], ["4-methoxytrityl", "*C(C1=CC=CC=C1)(C2=CC=CC=C2)C3=CC=C(OC)C=C3"]].map(([word, structure]): Row => ({ word, kind: "prefix", structure, rule: "P-29.6.2.2", status: "read", source: "calculated", substitution: "none" })),
];

/** What a prefix does to a base's ring (P-105.2.1; "aza" and "deaza" as in general use). */
export const RING_WORDS = { hydro: "hydro", oxo: "oxo", thio: "thio", aza: "aza", deaza: "deaza", oxide: "oxide" } as const;
const PURINE = ["9", "8", "7", "5", "4", "3", "2"];
/**
 * The form of a base that has a place for a group where its usual form has none: with the group on a nitrogen atom of the ring the amino group is
 * an imino group, and with the group on an oxygen atom the hydrogen beside it is gone.
 */
export const FORMS: Readonly<Record<string, Readonly<Record<string, { structure: string; locants: readonly string[]; cation?: true }>>>> = {
  adenine: { "1": { structure: "N1C=NC2=C1N=CNC2=N", locants: [...PURINE, "1", "6", "N6"] } },
  cytosine: { "3": { structure: "N1C(=O)NC(=N)C=C1", locants: ["1", "2", "", "3", "4", "N4", "5", "6"] } },
  // (a group on 7 takes no hydrogen away, and the name says none is gone: the base is a cation, as "7-methylguanosine 5'-(dihydrogen phosphate)" has it)
  guanine: { "7": { structure: "N1C=NC2=C1N=C(N)NC2=O", locants: [...PURINE, "N2", "1", "6", ""], cation: true }, O6: { structure: "N1C=NC2=C1N=C(N)N=C2O", locants: [...PURINE, "N2", "1", "6", "O6"] } },
  hypoxanthine: { O6: { structure: "N1C=NC2=C1N=CN=C2O", locants: [...PURINE, "1", "6", "O6"] } },
  uracil: { O4: { structure: "N1C(=O)N=C(O)C=C1", locants: ["1", "2", "", "3", "4", "O4", "5", "6"] }, O2: { structure: "N1C(O)=NC(=O)C=C1", locants: ["1", "2", "O2", "3", "4", "", "5", "6"] } },
  thymine: { O4: { structure: "N1C(=O)N=C(O)C(C)=C1", locants: ["1", "2", "", "3", "4", "O4", "5", "", "6"] }, O2: { structure: "N1C(O)=NC(=O)C(C)=C1", locants: ["1", "2", "O2", "3", "4", "", "5", "", "6"] } },
};

/** A nucleoside's kept name (P-105.1; pseudouridine: 2-Carb-33.7): its base, the place its ribose is on, and the places of the ribose without OH. */
export type Nucleoside = { base: string; at: string; deoxy?: readonly number[] };
export const NUCLEOSIDES: Readonly<Record<string, Nucleoside>> = {
  adenosine: { base: "adenine", at: "9" }, guanosine: { base: "guanine", at: "9" }, inosine: { base: "hypoxanthine", at: "9" }, xanthosine: { base: "xanthine", at: "9" },
  cytidine: { base: "cytosine", at: "1" }, uridine: { base: "uracil", at: "1" }, thymidine: { base: "thymine", at: "1", deoxy: [2] }, pseudouridine: { base: "uracil", at: "5" },
};
/** The stems of the nucleotides' names (P-106.1), "adenylic acid" and the salt's "adenylate", with the nucleoside each is an ester of. */
export const NUCLEOTIDES: Readonly<Record<string, string>> = {
  adenyl: "adenosine", guanyl: "guanosine", inosin: "inosine", xanthyl: "xanthosine", cytidyl: "cytidine", uridyl: "uridine", thymidyl: "thymidine",
};
/** A nucleotide as a group in a row of them (P-106.3.3, P-106.3.4), "adenylyl", with its nucleoside. */
export const RESIDUES: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(NUCLEOTIDES).map(([stem, of]) => [`${stem.replace(/yl$/, "")}ylyl`, of]));
/** The sugar of them all, as its group; the hydrogens an acid's ester says it has; the phosphoric acids by their phosphorus atoms (P-106.2). */
export const RIBOSYL = "beta-D-ribofuranosyl";
/** The same sugar with the one place turned that a nucleoside's own name can leave without oxygen: thymidine's 2'. */
export const TURNED = { at: 2, sugar: "beta-D-arabinofuranosyl" } as const;
export const HYDROGENS: Readonly<Record<string, number>> = { hydrogen: 1, dihydrogen: 2, trihydrogen: 3, tetrahydrogen: 4, pentahydrogen: 5, hexahydrogen: 6 };
export const PHOSPHATES: Readonly<Record<string, number>> = { phosphate: 1, monophosphate: 1, diphosphate: 2, triphosphate: 3, tetraphosphate: 4, pentaphosphate: 5, pyrophosphate: 2 };
export const PHOSPHATE = "phosphate";
export const CARBONATE = "carbonate";
export const CYCLIC = "cyclic";
export const THIO = "thio";
/** The phosphoric groups on an oxygen of the sugar by their short words (P-106.3.3), "3'-phospho-". */
export const PHOSPHO: Readonly<Record<string, string>> = { phospho: "phosphono", diphospho: "(hydroxy(phosphonooxy)phosphoryl)" };
/** The end of a nucleotide's name after its stem (P-106.1), and a sugar's as it stands in an ester of a diphosphate. */
export const NUCLEOTIDE_ACID = "ic acid";
export const NUCLEOTIDE_SALT = "ate";
export const SUGAR_IN_ESTER = { free: /ose$/, group: "osyl" };

/** The nitrogen atoms of the base with no hydrogen to give for a group. */
export const NO_HYDROGEN: Readonly<Record<string, string>> = { adenosine: "137", guanosine: "37", inosine: "37", xanthosine: "7", cytidine: "3" };

/** Sugar nucleotides by their usual short form, "UDP-glucose" (the nucleotides' own abbreviations, P-106.1): the letters of the nucleoside, "d" before them for the 2'-deoxy one, and its phosphates. */
export const SHORT_NUCLEOSIDES: Readonly<Record<string, string>> = { U: "uridine", G: "guanosine", A: "adenosine", C: "cytidine", I: "inosine", T: "thymidine" };
export const SHORT_PHOSPHATES: Readonly<Record<string, string>> = { DP: "dihydrogen diphosphate", MP: "hydrogen phosphate" };
/** The words that stay in capitals where a whole name is written in them: these, and two hands together. */
export const KEPT_CAPITALS = /^(?:DL|RS|SR|D?[UGACIT][DM]P)$/;
/** The same said in words, "uridine diphosphate glucose", "uridine diphosphoglucose". */
export const PHOSPHATES_BEFORE: Readonly<Record<string, string>> = { diphosphate: "DP", diphospho: "DP", monophosphate: "MP" };
/** A sugar's word in them, by the name its group is made from; the amino sugars' last letters are their acetyl groups. */
export const SHORT_SUGARS: Readonly<Record<string, string>> = {
  Glc: "glucose", Gal: "galactose", Man: "mannose", Xyl: "xylose", Fuc: "fucose", Rha: "rhamnose", Ara: "arabinose", Rib: "ribose", GlcA: "glucuronic acid", GalA: "galacturonic acid",
  GlcNAc: "N-acetylglucosamine", GalNAc: "N-acetylgalactosamine", ManNAc: "N-acetylmannosamine", Neu5Ac: "N-acetylneuraminic acid", NeuAc: "N-acetylneuraminic acid",
};
/** The sugars that nucleotides have as L where no letter says it, beside those that are met as L everywhere. */
export const L_ON_NUCLEOTIDES: readonly string[] = ["arabin"];
/** Ribose is joined by its 5-oxygen where no anomer is said ("ADP-ribose"), and its ring is free. */
export const RIBOSE_BY_5 = "((2R,3S,4R)-3,4,5-trihydroxyoxolan-2-yl)methyl";
