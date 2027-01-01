/**
 * The words of nucleosides and nucleotides (P-105, P-106), and the bases by the names that 2-Carb-33.6 joins sugars to. A base stands here in the form
 * its nucleosides have: the hydrogen of a purine's ring of five atoms on 9. What moves it, a group on 7 or 3, is not read.
 */
import type { Row } from "../table";

const RULE = "P-105.2.1";
const base = (word: string, structure: string, locants: readonly string[], more: Partial<Row> = {}): Row => ({ word, kind: "functional", structure, locants, rule: RULE, status: "read", source: "calculated", ...more });
// (the atoms in the order 9, 8, 7, 5, 4, 3, 2, 1, 6, with what is on 2 and 6 after each)
export const BASES: Row[] = [
  base("adenin(e)", "N1C=NC2=C1N=CN=C2N", ["9", "8", "7", "5", "4", "3", "2", "1", "6", "N6"], { also: { N: "N6" } }),
  base("guanin(e)", "N1C=NC2=C1N=C(N)NC2=O", ["9", "8", "7", "5", "4", "3", "2", "N2", "1", "6", ""], { also: { N: "N2" } }),
  base("hypoxanthin(e)", "N1C=NC2=C1N=CNC2=O", ["9", "8", "7", "5", "4", "3", "2", "1", "6", ""]),
  base("xanthin(e)", "N1C=NC2=C1NC(=O)NC2=O", ["9", "8", "7", "5", "4", "3", "2", "", "1", "6", ""]),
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
/** The sugar of them all, as its group; the hydrogens an acid's ester says it has; the phosphoric acids by their phosphorus atoms (P-106.2). */
export const RIBOSYL = "beta-D-ribofuranosyl";
export const HYDROGENS: Readonly<Record<string, number>> = { hydrogen: 1, dihydrogen: 2, trihydrogen: 3, tetrahydrogen: 4 };
export const PHOSPHATES: Readonly<Record<string, number>> = { phosphate: 1, monophosphate: 1, diphosphate: 2, triphosphate: 3 };
export const PHOSPHATE = "phosphate";
export const CARBONATE = "carbonate";
export const CYCLIC = "cyclic";
export const THIO = "thio";
/** The end of a nucleotide's name after its stem (P-106.1), and a sugar's as it stands in an ester of a diphosphate. */
export const NUCLEOTIDE_ACID = "ic acid";
export const NUCLEOTIDE_SALT = "ate";
export const SUGAR_IN_ESTER = { free: /ose$/, group: "osyl" };

/** The nitrogen atoms of the base with no hydrogen to give for a group. */
export const NO_HYDROGEN: Readonly<Record<string, string>> = { adenosine: "137", guanosine: "37", inosine: "37", xanthosine: "7", cytidine: "3" };
