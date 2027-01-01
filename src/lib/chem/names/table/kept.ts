/**
 * Structures whose preferred name is a retained word that no row of ./index has: a name written by the rules for one of them is right, and
 * not the preferred one. A locant says where groups may be (as in a row of the table). One that gets its row is taken out here.
 */
export type Kept = { structure: string; locants: readonly string[]; rule: string; /** The chain may go on. */ part?: true };

export const KEPT_PARENTS: Kept[] = [
  { structure: "NCC(=O)O", locants: ["N", "2", "1", "", "O"], rule: "P-103.1.1.1", part: true },
  { structure: "N1CCCC1C(=O)O", locants: ["1", "5", "4", "3", "2", "", "", "O"], rule: "P-103.1.1.1" },
  { structure: "NC(CC(=O)O)C(=O)O", locants: ["N", "2", "3", "4", "", "", "1", "", ""], rule: "P-103.1.1.1" },
  { structure: "NC(CCC(=O)O)C(=O)O", locants: ["N", "2", "3", "4", "5", "", "", "1", "", ""], rule: "P-103.1.1.1" },
  { structure: "NCC(=O)N", locants: ["N", "2", "1", "", ""], rule: "P-103.2", part: true },
  { structure: "NCC=O", locants: ["N", "2", "", ""], rule: "P-103.2", part: true },
  { structure: "C(=O)=O", locants: ["1", "", ""], rule: "P-65.2.1" },
  { structure: "C(=S)=S", locants: ["1", "", ""], rule: "P-65.2.1" },
  { structure: "C(=O)=S", locants: ["1", "", ""], rule: "P-65.2.1" },
  { structure: "C(C=CC1=CC=CC=C1)(C2=CC=CC=C2)=O", locants: ["1", "2", "3", ..."CCCCCCCCCCCC", ""], rule: "P-64.2.1.1" },
];

export const KEPT_PREFIXES: Kept[] = [{ structure: "*C=S", locants: ["1", ""], rule: "P-65.1.7.1" }];
