/**
 * Structures whose preferred name is a retained word that ./index does not have: a name written by the rules for one of them is right, and
 * not the preferred one. A locant says where groups may be (as in a row of the table). One that gets its row is taken out here.
 */
export type Kept = { structure: string; locants: readonly string[]; rule: string; /** With no group more. */ whole?: true; /** The chain may go on. */ part?: true };

const ring = (group: string, more: readonly string[], rule: string): Kept => ({ structure: `C1=CC=CC=C1${group}`, locants: ["2", "3", "4", "5", "6", "1", ...more], rule });
const arene = (structure: string, locants: readonly string[], rule = "P-22.1.3"): Kept => ({ structure, locants, rule, whole: true });

export const KEPT_PARENTS: Kept[] = [
  { structure: "C(=O)O", locants: ["1", "", "O"], rule: "P-65.1.1.1" },
  { structure: "CC(=O)O", locants: ["2", "1", "", "O"], rule: "P-65.1.1.1" },
  { structure: "C(=O)(C(=O)O)O", locants: ["1", "", "2", "", "O", "O"], rule: "P-65.1.1.1" },
  { structure: "NCC(=O)O", locants: ["N", "2", "1", "", "O"], rule: "P-103.1.1.1", part: true },
  { structure: "C(=O)N", locants: ["1", "", "N"], rule: "P-66.1.1.1.2.1" },
  { structure: "CC(=O)N", locants: ["2", "1", "", "N"], rule: "P-66.1.1.1.2.1" },
  { structure: "C(=O)(C(=O)N)N", locants: ["1", "", "2", "", "N", "N"], rule: "P-66.1.1.1.2.1" },
  { structure: "CC#N", locants: ["2", "1", ""], rule: "P-66.5.1.1.1" },
  { structure: "C(#N)C#N", locants: ["1", "", "2", ""], rule: "P-66.5.1.1.1" },
  { structure: "C=O", locants: ["1", ""], rule: "P-66.6.1.1.1", whole: true },
  { structure: "CC=O", locants: ["2", "", ""], rule: "P-66.6.1.1.1" },
  { structure: "C(=O)C=O", locants: ["1", "", "2", ""], rule: "P-66.6.1.1.1", whole: true },
  ring("O", [""], "P-63.1.1.1"),
  ring("N", ["N"], "P-62.2.1.1.1"),
  ring("C(=O)O", ["", "", "O"], "P-65.1.1.1"),
  ring("C(=O)N", ["", "", "N"], "P-66.1.1.1.2.1"),
  ring("C#N", ["", ""], "P-66.5.1.1.1"),
  ring("C=O", ["", ""], "P-66.6.1.1.1"),
  arene("C1=CC=CC=C1OC", ["2", "3", "4", "5", "6", "1", "", ""], "P-63.2.4.1"),
  { structure: "C(C=CC1=CC=CC=C1)(C2=CC=CC=C2)=O", locants: ["1", "2", "3", ..."CCCCCCCCCCCC", ""], rule: "P-64.2.1.1" },
  arene("C1=CC=CC=C1C", ["2", "3", "4", "5", "6", "1", ""]),
  arene("C1=CC=CC(C)=C1C", ["3", "4", "5", "6", "1", "", "2", ""]),
  arene("C1=CC=C(C)C=C1C", ["4", "5", "6", "1", "", "2", "3", ""]),
  arene("C1=CC(C)=CC=C1C", ["2", "3", "4", "", "5", "6", "1", ""]),
  arene("C#C", ["1", "2"], "P-31.1.1.1"),
  arene("C#CC", ["1", "2", "3"], "P-14.3.4.2"),
  arene("C=CC", ["1", "2", "3"], "P-14.3.4.2"),
];

export const KEPT_PREFIXES: Kept[] = [
  arene("*CC1=CC=CC=C1", ["", "", "", "", "", "", ""], "P-29.6.1"),
  arene("*=CC1=CC=CC=C1", ["", "", "", "", "", "", ""], "P-29.6.1"),
  { structure: "*NC1=CC=CC=C1", locants: ["N", "1", "2", "3", "4", "5", "6"], rule: "P-62.2.1.1.1" },
  { structure: "*C=O", locants: ["1", ""], rule: "P-65.1.7.1" },
  { structure: "*C=S", locants: ["1", ""], rule: "P-65.1.7.1" },
];
