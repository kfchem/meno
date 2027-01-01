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
];
