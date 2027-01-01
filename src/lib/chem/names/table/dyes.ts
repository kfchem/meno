/**
 * Dyes and molecules of materials by the names they are known by, read and never written; each structure was worked out from its systematic
 * name. A salt is one compound here, its ions beside each other. A square bracket stands as a round one, as in every name read (../words).
 */
import type { Row } from "../table";
import { none, old } from "./everyday";

const whole = (word: string, structure: string, rule: string, locants = "", more: Partial<Row> = {}) =>
  old(word, "functional", structure, rule, locants ? locants.split(" ").map((l) => (l === "." ? "" : l)) : undefined, { ...(locants ? {} : none), ...more });
const rings = (word: string, structure: string, rule: string, locants: string, more: Partial<Row> = {}) =>
  old(word, "parent", structure, rule, locants.split(" ").map((l) => (l === "." ? "" : l)), { mancude: true, fused: true, ...more });

const DIMETHYLANILINE = "CN(C)C1=CC=C(C=C1)";
/** Carbon 9, its first ring, carbon 10, the second ring, and the bridge, numbered on from the end at carbon 10 (P-25.4.3). */
const TRIPTYCENE = ["C12C3=CC=CC=C3C(C4=CC=CC=C41)C5=CC=CC=C25", "9 9a 1 2 3 4 4a 10 10a 5 6 7 8 8a 11 16 15 14 13 12"] as const;

export const DYES: Row[] = [
  ...["triptycen(e)", "9,10-dihydro-9,10-(1,2)benzenoanthracen(e)", "9,10-dihydro-9,10-o-benzenoanthracen(e)"].map((w) => old(w, "parent", TRIPTYCENE[0], "P-25.4.3", TRIPTYCENE[1].split(" "))),
  ...[["truxen(e)", { holds: ["5", "10", "15"] }], ["diindeno(1,2-a:1',2'-c)fluoren(e)", { hydrogen: "5" }]].map(([w, more]) =>
    rings(w as string, "C1CCCC2C1C3C4CC5CCCCC5C4C6CC7CCCCC7C6C3C2", "P-25.3.6.1", "4 3 2 1 15a 4a 4b 4c 5 5a 6 7 8 9 9a 9b 9c 10 10a 11 12 13 14 14a 14b 14c 15", more as Partial<Row>),
  ),
  rings("anthra(2,1,9-def:6,5,10-d'e'f')diisoquinolin(e)", "C1NCC2CCC3C4CCC5CNCC6CCC(C7CCC1C2C73)C4C65", "P-25.3.1.3", "1 2 3 3a 4 5 5a 5b 6 7 7a 8 9 10 10a 11 12 12a 12b 13 14 14a . . . ."),
  // (the closed form first, the open acid after it; only the closed one's places are those of the spiro name)
  whole("fluorescein", "O=C1OC2(C3=CC=CC=C31)C4=CC=C(O)C=C4OC5=CC(O)=CC=C25", "P-24.5.1", ". . . . . 7 6 5 4 . . 8' 7' . . 5' . . . 4' . . 2' 1' .", { other: "O=C(O)C1=CC=CC=C1C2=C3C=CC(=O)C=C3OC4=CC(O)=CC=C24" }),
  whole("rhodamine b", "CCN(CC)C1=CC2=C(C=C1)C(=C3C=CC(=[N+](CC)CC)C=C3O2)C4=CC=CC=C4C(=O)O.[Cl-]", "P-73.1.2"),
  whole("rhodamine 6g", "CCNC1=CC2=C(C=C1C)C(=C3C=C(C)C(=[NH+]CC)C=C3O2)C4=CC=CC=C4C(=O)OCC.[Cl-]", "P-73.1.2"),
  whole("methylene blue", "CN(C)C1=CC2=C(C=C1)N=C3C=CC(=[N+](C)C)C=C3S2.[Cl-]", "P-73.1.2"),
  whole("crystal violet", `${DIMETHYLANILINE}C(=C2C=CC(=[N+](C)C)C=C2)C3=CC=C(C=C3)N(C)C.[Cl-]`, "P-73.1.2"),
  whole("malachite green", `${DIMETHYLANILINE}C(=C2C=CC(=[N+](C)C)C=C2)C3=CC=CC=C3.[Cl-]`, "P-73.1.2"),
  whole("methyl orange", `${DIMETHYLANILINE}N=NC2=CC=C(C=C2)S(=O)(=O)[O-].[Na+]`, "P-68.3.1.3.2"),
  whole("methyl red", `${DIMETHYLANILINE}N=NC2=CC=CC=C2C(=O)O`, "P-68.3.1.3.2"),
  whole("quinacridon(e)", "O=C1C2=CC=CC=C2NC3=CC4=C(C=C31)NC5=CC=CC=C5C4=O", "P-64.3.1", ". . . 1 2 3 4 . 5 . 6 . . 13 . 12 . 11 10 9 8 . . ."),
  whole("indigo", "O=C1C(=C2C(=O)C3=CC=CC=C3N2)NC4=CC=CC=C41", "P-64.3.1", ". 3 2 2' 3' . . 4' 5' 6' 7' . 1' 1 . 7 6 5 4 .", { marks: "2E" }),
  whole("alizarin", "O=C1C2=CC=CC=C2C(=O)C3=C1C=CC(O)=C3O", "P-64.3.1", ". . . 5 6 7 8 . . . . . 4 3 . . . ."),
  whole("tetrathiafulvalen(e)", "C1=CSC(S1)=C2SC=CS2", "P-22.2.2", "4 5 . . . . . 4' 5' ."),
  ...["", "7,7,8,8-"].map((l) => whole(`${l}tetracyanoquinodimethan(e)`, "N#CC(C#N)=C1C=CC(=C(C#N)C#N)C=C1", "P-66.5.1.1")),
  whole("tetraphenylethylen(e)", "C1=CC=CC=C1C(C2=CC=CC=C2)=C(C3=CC=CC=C3)C4=CC=CC=C4", "P-31.1.2.1"),
  old("4-bora-3a,4a-diaza-s-indacen(e)", "functional", "[BH2-]1N2C=CC=C2C=C3C=CC=[N+]13", "P-25.3.1.3", ["4", "", "3", "2", "1", "", "8", "", "7", "6", "5", ""]),
];
