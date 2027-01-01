/**
 * The known answers of Meno's SMILES reader, as data: each row written from the OpenSMILES specification by hand - none from any
 * program's tests or any paper. Rows marked `d` carry a derivation a fresh reviewer redoes without looking at it: the table is kept
 * here whole, its checks below it, so that it can be handed over as it stands. H is per atom, in the SMILES's order; atoms and
 * bonds are counted from 1 in `q`, `iso`, `cls` and `orders`, as a chemist counts them.
 */
import { describe, expect, it } from "vitest";
import { cipOf, cipInput } from "./cip/testdata/cipFrom";
import { identityText } from "./identity";
import { octahedralOf, readSmiles, SmilesError, trigonalOf, type SmilesErrorCode } from "./smiles";

/** What a row expects. Every field given is checked; one left out is not. */
type Expected = {
  /** How many atoms and bonds. */
  n?: [number, number];
  /** Each atom's element, in order. */
  el?: string[];
  /** Each atom's H. */
  h?: number[];
  /** Charges by atom, from 1; every other atom has none. */
  q?: Record<number, number>;
  /** Mass numbers by atom, from 1; every other atom has none. */
  iso?: Record<number, number>;
  /** Atom classes by atom, from 1; every other atom has none. */
  cls?: Record<number, number>;
  /** Bond orders by their two atoms ("1-6"), after the aromatic bonds are given single and double ones; other bonds not checked. */
  orders?: Record<string, number>;
  /** How many double bonds, after the aromatic bonds are given single and double ones. */
  doubles?: number;
  /** Refused, with this code. */
  refused?: SmilesErrorCode;
  /** The same compound as this SMILES (Meno's identity: constitution and every configuration). */
  same?: string;
  /** Another compound than this SMILES - its mirror image, where the row says so. */
  notSame?: string;
  /** What the CIP rules say of it ("C1:S" - the element, its atom counted from 0 - "C1=C2:E", "C1=..=C4:Z"). */
  cip?: string[];
  /** What the CIP rules say of the row's first SMILES alone - its others, the same compound by `same`, count their atoms otherwise. */
  cipFirst?: string[];
  /** How many H in all. */
  hSum?: number;
  /** The pairs of neighbours across at its one metal, each by the two elements. */
  across?: string[];
  /** Its one metal's arrangement, in space, the same as this SMILES's - its hand included. */
  arranged?: string;
  /** Its one metal's arrangement, in space, not the same as this SMILES's. */
  notArranged?: string;
  /** A trigonal bipyramid's axis, by its two elements. */
  axis?: string;
  /** Its lent bonds, each from the atom that lends to the one that takes, from 1. */
  lent?: string[];
};

type Row = { id: string; d?: true; smiles: string[]; expect: Expected };

// --- the table (design 4.1) ----------------------------------------------------------------------------------------------------

const ROWS: Row[] = [
  // atoms, bonds, H, charges
  { id: "K1", smiles: ["C"], expect: { n: [1, 0], h: [4] } },
  { id: "K2", smiles: ["CCO"], expect: { orders: { "1-2": 1, "2-3": 1 }, h: [3, 2, 1] } },
  { id: "K3a", smiles: ["C=C"], expect: { orders: { "1-2": 2 }, h: [2, 2] } },
  { id: "K3b", smiles: ["C#N"], expect: { orders: { "1-2": 3 }, h: [1, 0] } },
  { id: "K4", smiles: ["CC(C)(C)C"], expect: { n: [5, 4], orders: { "1-2": 1, "2-3": 1, "2-4": 1, "2-5": 1 }, h: [3, 0, 3, 3, 3] } },
  { id: "K5", smiles: ["C1CC1", "C%12CC%12", "C0CC0"], expect: { n: [3, 3], orders: { "1-2": 1, "2-3": 1, "1-3": 1 }, h: [2, 2, 2] } },
  { id: "K6", smiles: ["C1CC1C1CC1"], expect: { n: [6, 7], h: [2, 2, 1, 1, 2, 2] } },
  { id: "K7", smiles: ["C=1CCCCC1", "C1CCCCC=1", "C=1CCCCC=1"], expect: { orders: { "1-6": 2, "1-2": 1 }, doubles: 1 } },
  { id: "K8", smiles: ["C1.C1"], expect: { n: [2, 1], orders: { "1-2": 1 }, h: [3, 3] } },
  { id: "K9", smiles: ["[Na+].[Cl-]"], expect: { n: [2, 0], q: { 1: 1, 2: -1 }, h: [0, 0] } },
  { id: "K10a", smiles: ["[NH4+]"], expect: { h: [4], q: { 1: 1 } } },
  { id: "K10b", smiles: ["[OH-]"], expect: { h: [1], q: { 1: -1 } } },
  { id: "K10c", smiles: ["[O-2]"], expect: { h: [0], q: { 1: -2 } } },
  { id: "K10d", smiles: ["[Fe+2]", "[Fe++]"], expect: { q: { 1: 2 } } },
  { id: "K10e", smiles: ["[Fe+3]"], expect: { q: { 1: 3 } } },
  { id: "K11", smiles: ["CC(=O)[O-]"], expect: { h: [3, 0, 0, 0], q: { 4: -1 } } },
  { id: "K12a", smiles: ["[13CH4]"], expect: { iso: { 1: 13 }, h: [4] } },
  { id: "K12b", smiles: ["[2H]O[2H]"], expect: { el: ["H", "O", "H"], iso: { 1: 2, 3: 2 }, h: [0, 0, 0] } },
  { id: "K12c", smiles: ["[H][H]"], expect: { el: ["H", "H"], n: [2, 1], h: [0, 0] } },
  { id: "K13a", smiles: ["[CH3:1][CH2:2][OH:3]"], expect: { cls: { 1: 1, 2: 2, 3: 3 }, h: [3, 2, 1] } },
  { id: "K13b", smiles: ["[CH4:007]"], expect: { cls: { 1: 7 }, h: [4] } },
  { id: "K14a", smiles: ["*C"], expect: { el: ["*", "C"], h: [0, 3] } },
  { id: "K14b", smiles: ["[*]"], expect: { el: ["*"], n: [1, 0] } },
  { id: "K15a", smiles: ["[CH3]"], expect: { h: [3] } },
  { id: "K15b", smiles: ["[C]"], expect: { h: [0] } },
  { id: "K15c", smiles: ["[SiH4]"], expect: { h: [4] } },
  { id: "K16a", smiles: ["S"], expect: { h: [2] } },
  { id: "K16b", smiles: ["CS(C)=O"], expect: { h: [3, 0, 3, 0] } },
  { id: "K16c", smiles: ["CS(C)(=O)=O"], expect: { h: [3, 0, 3, 0, 0] } },
  // (three bonds: the next normal valence of S, 4, one H)
  { id: "K16d", smiles: ["CS(C)C"], expect: { h: [3, 1, 3, 3] } },
  { id: "K17a", smiles: ["P"], expect: { h: [3] } },
  { id: "K17b", smiles: ["CP(C)C"], expect: { h: [3, 0, 3, 3] } },
  { id: "K17c", smiles: ["CP(C)(C)=O"], expect: { h: [3, 0, 3, 3, 0] } },
  // (four bonds: the next normal valence of P, 5, one H)
  { id: "K17d", smiles: ["CP(C)(C)C"], expect: { h: [3, 1, 3, 3, 3] } },
  { id: "K18a", smiles: ["B"], expect: { h: [3] } },
  { id: "K18b", smiles: ["F"], expect: { h: [1] } },
  { id: "K18c", smiles: ["Cl"], expect: { h: [1] } },
  { id: "K18d", smiles: ["Br"], expect: { h: [1] } },
  { id: "K18e", smiles: ["I"], expect: { h: [1] } },
  { id: "K18f", smiles: ["O"], expect: { h: [2] } },
  { id: "K18g", smiles: ["N"], expect: { h: [3] } },
  // (by the specification an N of four bonds is given one H, up to its next normal valence, 5; Meno refuses it - SO-Q2, A)
  { id: "K19", smiles: ["CN(C)(C)C"], expect: { refused: "too-many-bonds" } },
  { id: "K20", smiles: ["C[N+](C)(C)C"], expect: { q: { 2: 1 }, h: [3, 0, 3, 3, 3] } },

  // aromatic
  { id: "A1", smiles: ["c1ccccc1"], expect: { n: [6, 6], doubles: 3, h: [1, 1, 1, 1, 1, 1], same: "C1=CC=CC=C1" } },
  { id: "A2", smiles: ["c1ccccc1c1ccccc1", "c1ccccc1-c1ccccc1"], expect: { n: [12, 13], orders: { "6-7": 1 }, doubles: 6, h: [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1] } },
  { id: "A3", smiles: ["c1cc[nH]c1"], expect: { doubles: 2, h: [1, 1, 1, 1, 1] } },
  { id: "A4", smiles: ["c1ccncc1"], expect: { doubles: 3, h: [1, 1, 1, 0, 1, 1] } },
  { id: "A5", smiles: ["c1ccoc1", "c1ccsc1", "c1cc[se]c1"], expect: { doubles: 2, h: [1, 1, 1, 0, 1] } },
  { id: "A6", smiles: ["O=c1cc[nH]cc1"], expect: { orders: { "1-2": 2, "3-4": 2, "6-7": 2 }, doubles: 3, h: [0, 0, 1, 1, 1, 1, 1] } },
  { id: "A7", smiles: ["C[n+]1ccccc1"], expect: { q: { 2: 1 }, doubles: 3, h: [3, 0, 1, 1, 1, 1, 1] } },
  { id: "A8", smiles: ["[o+]1ccccc1"], expect: { q: { 1: 1 }, doubles: 3, h: [0, 1, 1, 1, 1, 1] } },
  { id: "A9", smiles: ["[cH-]1cccc1"], expect: { q: { 1: -1 }, doubles: 2, h: [1, 1, 1, 1, 1] } },
  { id: "A10", smiles: ["c1ccc2ccccc2c1"], expect: { n: [10, 11], doubles: 5, h: [1, 1, 1, 0, 1, 1, 1, 1, 0, 1] } },
  { id: "A11a", smiles: ["c1ccnc1", "c1cccc1"], expect: { refused: "ring-cannot-alternate" } },
  { id: "A11b", smiles: ["cc", "C:C"], expect: { refused: "aromatic-no-ring" } },
  { id: "A12", smiles: ["C1=CC=CC=C1"], expect: { doubles: 3, same: "c1ccccc1" } },
  // (porphine with one ring part written Kekulé: 11 double bonds as the reader gives them, 14 H - the drawing path, which gives a
  //  file's aromatic bonds theirs, still refuses it until it reads by this reader, as on main)
  { id: "A13", smiles: ["c1cc2cc3ccc(cc4nc(cc5ccc(cc1n2)[nH]5)C=C4)[nH]3"], expect: { doubles: 11, hSum: 14 } },
  // (a * in an aromatic ring, *The Wildcard Atomic Symbol*: it may take a double bond or not; a * on a ring is joined by a single bond)
  { id: "A14", smiles: ["c1ccc*c1", "c1ccc[*]c1", "*1ccccc1"], expect: { n: [6, 6], doubles: 3, hSum: 5 } },
  { id: "A15", smiles: ["*1cccc1"], expect: { doubles: 2, h: [0, 1, 1, 1, 1] } },
  { id: "A16", smiles: ["Oc1c(*)cccc1"], expect: { orders: { "3-4": 1 }, doubles: 3 } },
  // (a single bond written inside an aromatic ring: c1cc-ccc1 is benzene, 1=6, 2=3, 4=5)
  { id: "A17", smiles: ["c1cc-ccc1"], expect: { orders: { "1-6": 2, "2-3": 2, "4-5": 2, "3-4": 1, "1-2": 1, "5-6": 1 }, h: [1, 1, 1, 1, 1, 1] } },
  // (a ring with an atom whose H and charge leave it a double bond it cannot have - a valence left open - is refused, as c1ccnc1 is)
  { id: "A18", smiles: ["c1cc[o+]c1", "C[n+]1cccc1", "c1cc[n]c1", "c1cc[c-]c1"], expect: { refused: "ring-cannot-alternate" } },
  { id: "A19", smiles: ["c1cc[o+]cc1", "c1cc[nH+]cc1", "C[n+]1ccccc1"], expect: { doubles: 3 } },
  { id: "A19b", smiles: ["c1cc[cH-]c1"], expect: { doubles: 2, hSum: 5 } },

  // tetrahedral, double bond, allene
  { id: "S1", d: true, smiles: ["N[C@@H](C)C(=O)O"], expect: { cip: ["C1:S"] } },
  { id: "S2", d: true, smiles: ["N[C@H](C)C(=O)O"], expect: { cip: ["C1:R"] } },
  { id: "S3", d: true, smiles: ["C[C@H](N)C(=O)O", "[C@H](N)(C)C(=O)O", "C[C@@H](C(=O)O)N"], expect: { same: "N[C@@H](C)C(=O)O" } },
  { id: "S4", d: true, smiles: ["F[C@](Cl)(Br)I", "[C@](F)(Cl)(Br)I", "F[C@@](Br)(Cl)I", "Cl[C@](F)(I)Br"], expect: { same: "F[C@](Cl)(Br)I", notSame: "F[C@@](Cl)(Br)I", cipFirst: ["C1:S"] } },
  { id: "S5a", d: true, smiles: ["[C@TH1](F)(Cl)(Br)I"], expect: { same: "[C@](F)(Cl)(Br)I", cip: ["C0:S"] } },
  { id: "S5b", d: true, smiles: ["[C@TH2](F)(Cl)(Br)I"], expect: { same: "[C@@](F)(Cl)(Br)I", cip: ["C0:R"] } },
  { id: "S6", d: true, smiles: ["O[C@H]1CCCC[C@H]1O"], expect: { cip: ["C1:S", "C6:R"] } },
  { id: "S7", d: true, smiles: ["O[C@H]1CCCC[C@@H]1O"], expect: { cip: ["C1:S", "C6:S"] } },
  { id: "S8", d: true, smiles: ["[C@H](C)C"], expect: { refused: "centre-count" } },
  // (a bare @ on five neighbours is @TB1, as the specification's S[As@@](F)(Cl)(Br)N is @TB2: this C of five is refused for its bonds)
  { id: "S8b", d: true, smiles: ["C[C@](C)(C)(C)C"], expect: { refused: "too-many-bonds" } },
  { id: "D1", d: true, smiles: ["F/C=C/F", "F\\C=C\\F"], expect: { cip: ["C1=C2:E"] } },
  { id: "D1b", d: true, smiles: ["C(\\F)=C/F"], expect: { cip: ["C0=C2:E"] } },
  { id: "D2", d: true, smiles: ["F/C=C\\F"], expect: { cip: ["C1=C2:Z"] } },
  { id: "D2b", d: true, smiles: ["C(/F)=C/F"], expect: { cip: ["C0=C2:Z"] } },
  { id: "D3", d: true, smiles: ["F/C=C/C=C/C"], expect: { cip: ["C1=C2:E", "C3=C4:E"] } },
  { id: "D4", d: true, smiles: ["F/C=C(/Cl)Br"], expect: { cip: ["C1=C2:Z"] } },
  { id: "D5", d: true, smiles: ["FC=CF", "F/C=CF"], expect: { cip: [] } },
  { id: "D6a", d: true, smiles: ["F/C(\\Cl)=C/F"], expect: { refused: "directions-conflict" } },
  { id: "D6b", d: true, smiles: ["F/C(/Cl)=C/F"], expect: { n: [5, 4], cip: ["C1=C3:Z"] } },
  // (two marks at one end that are the double bonds' beside it, where the bond between has no other end to be cis or trans to: a
  //  dibenzylideneacetone as it is mostly written, both E; a sulfoxide's; a triene's across; the one Z. Marked at its far end too, it is asked, and they conflict)
  { id: "D6c", d: true, smiles: ["O=C(/C=C/c1ccccc1)/C=C/c1ccccc1", "O=C(\\C=C\\c1ccccc1)\\C=C\\c1ccccc1", "C(=O)(/C=C/c1ccccc1)/C=C/c1ccccc1"], expect: { same: "O=C(\\C=C\\c1ccccc1)/C=C/c1ccccc1", notSame: "O=C(/C=C\\c1ccccc1)/C=C/c1ccccc1", cipFirst: ["C2=C3:E", "C10=C11:E"] } },
  { id: "D6d", d: true, smiles: ["O=S(/C=C/C)/C=C/C"], expect: { same: "O=S(\\C=C\\C)/C=C/C", cip: ["C2=C3:E", "C5=C6:E"] } },
  { id: "D6e", d: true, smiles: ["C=C(/C=C\\C)/C=C/C"], expect: { same: "C=C(\\C=C/C)/C=C/C", cip: ["C2=C3:Z", "C5=C6:E"] } },
  { id: "D6f", d: true, smiles: ["F/C=C(/C=C/C)/C=C/C"], expect: { refused: "directions-conflict" } },
  { id: "D6g", d: true, smiles: ["O=C(/F)/C=C/C"], expect: { refused: "directions-conflict" } },
  { id: "D7", d: true, smiles: ["C/C=C/1.C1", "C/C=C1.C\\1"], expect: { same: "C/C=C/C", cip: ["C1=C2:E"] } },
  { id: "D8a", d: true, smiles: ["F/C=C=C=C/F"], expect: { cip: ["C1=..=C4:E"] } },
  { id: "D8b", d: true, smiles: ["F/C=C=C=C\\F"], expect: { cip: ["C1=..=C4:Z"] } },
  { id: "L1", d: true, smiles: ["OC(Cl)=[C@]=C(C)F", "OC(Cl)=[C@@]=C(F)C", "OC(Cl)=[C@AL1]=C(C)F"], expect: { same: "OC(Cl)=[C@]=C(C)F", notSame: "OC(Cl)=[C@@]=C(C)F", cipFirst: ["C1~C4:P"] } },
  { id: "L2", d: true, smiles: ["C=[C@]=C(C)F"], expect: { refused: "mark-count" } },

  // metal classes
  { id: "M1", smiles: ["Cl[Pt@SP1](Cl)(<-[NH3])<-[NH3]"], expect: { across: ["Cl-N", "Cl-N"], lent: ["4-2", "5-2"] } },
  { id: "M2", smiles: ["Cl[Pt@SP1](<-[NH3])(Cl)<-[NH3]"], expect: { across: ["Cl-Cl", "N-N"] } },
  { id: "M3a", smiles: ["F[Pt@SP1](Cl)(Br)I"], expect: { across: ["Br-F", "Cl-I"] } },
  { id: "M3b", smiles: ["F[Pt@SP2](Cl)(Br)I"], expect: { across: ["Br-I", "Cl-F"] } },
  { id: "M3c", smiles: ["F[Pt@SP3](Cl)(Br)I"], expect: { across: ["Br-Cl", "F-I"] } },
  { id: "M4a", smiles: ["O[Co@OH1](F)(Cl)(Br)(I)N"], expect: { across: ["Br-F", "Cl-I", "N-O"] } },
  { id: "M4b", smiles: ["O[Co@OH2](F)(Cl)(Br)(I)N"], expect: { across: ["Br-F", "Cl-I", "N-O"], notArranged: "O[Co@OH1](F)(Cl)(Br)(I)N" } },
  { id: "M5", smiles: ["O[Co@OH3](F)(Cl)(Br)(I)N"], expect: { across: ["Br-F", "Cl-N", "I-O"] } },
  { id: "M6", smiles: ["S[As@TB1](F)(Cl)(Br)N", "S[As@TB2](Br)(Cl)(F)N", "S[As@TB3](F)(Cl)(N)Br"], expect: { axis: "N-S", arranged: "S[As@TB1](F)(Cl)(Br)N" } },
  // (a bare @ or @@ on five neighbours: @TB1 or @TB2, *Trigonal Bipyramidal Centers*' own example)
  { id: "M6b", smiles: ["S[As@@](F)(Cl)(Br)N"], expect: { axis: "N-S", arranged: "S[As@TB2](F)(Cl)(Br)N", notArranged: "S[As@TB1](F)(Cl)(Br)N" } },
  { id: "M6c", smiles: ["S[As@](F)(Cl)(Br)N"], expect: { arranged: "S[As@TB1](F)(Cl)(Br)N" } },
  { id: "M7", smiles: ["[Pt@SP4]", "[Co@OH31]", "[As@TB21]", "[C@SP1](F)(Cl)(Br)I"], expect: { refused: "mark-unknown" } },
  // (M8, every OH and TB number: generated below from the specification's two tables, entered apart from the code's)

  // lent bonds (Meno's addition)
  { id: "T1", smiles: ["CN(C)(C)->O"], expect: { same: "C[N+](C)(C)[O-]", q: { 2: 1, 5: -1 }, orders: { "2-5": 1 }, lent: [] } },
  { id: "T2", smiles: ["[NH3]->[BH3]"], expect: { same: "[NH3+][BH3-]", q: { 1: 1, 2: -1 }, h: [3, 3], lent: [] } },
  { id: "T3", smiles: ["[Pt]<-[PH3]"], expect: { lent: ["2-1"], h: [0, 3], q: {} } },
];

// --- the specification's equivalent writings, and its two tables (re-entered here as the specification prints them) -------------

/** *Octahedral Centers*: all one arrangement. */
const OH_SAME = [
  "C[Co@](F)(Cl)(Br)(I)S",
  "F[Co@@](S)(I)(C)(Cl)Br",
  "S[Co@OH5](F)(I)(Cl)(C)Br",
  "Br[Co@OH9](C)(S)(Cl)(F)I",
  "Br[Co@OH12](Cl)(I)(F)(S)C",
  "Cl[Co@OH15](C)(Br)(F)(I)S",
  "Cl[Co@OH19](C)(I)(F)(S)Br",
  "I[Co@OH27](Cl)(Br)(F)(S)C",
];

/** *Trigonal Bipyramidal Centers*: all one arrangement. */
const TB_SAME = ["S[As@TB1](F)(Cl)(Br)N", "S[As@TB2](Br)(Cl)(F)N", "S[As@TB5](F)(N)(Cl)Br", "F[As@TB10](S)(Cl)(N)Br", "F[As@TB15](Cl)(S)(Br)N", "Br[As@TB20](Cl)(S)(F)N"];

/** The TB table, row by row: the viewing axis from and towards (the neighbours a to e), the number for @ and the number for @@. */
const TB_TABLE = `
  a e TB1 TB2
  a d TB3 TB4
  a c TB5 TB6
  a b TB7 TB8
  b e TB9 TB11
  b d TB10 TB12
  b c TB13 TB14
  c e TB15 TB20
  c d TB16 TB19
  d e TB17 TB18`;

/** The OH table, row by row: the shape, the viewing axis from a towards (b to f), the number for @ and the number for @@. */
const OH_TABLE = `
  U a f OH1 OH2
  U a e OH3 OH16
  U a d OH6 OH18
  U a c OH19 OH24
  U a b OH25 OH30
  Z a f OH4 OH14
  Z a e OH5 OH15
  Z a d OH7 OH17
  Z a c OH20 OH23
  Z a b OH26 OH29
  4 a f OH10 OH8
  4 a e OH11 OH9
  4 a d OH13 OH12
  4 a c OH22 OH21
  4 a b OH28 OH27`;

/**
 * The four atoms of a shape, by their places in the order written, as they go round the square anticlockwise for @: the U lists them
 * round; the Z's first two are one side, its winding theirs, its last two the side across; the 4's second and third are one side, its
 * winding theirs, then its first, then its last.
 */
const ROUND_OF_SHAPE: Record<string, number[]> = { U: [0, 1, 2, 3], Z: [0, 1, 3, 2], "4": [1, 2, 0, 3] };

// --- the checks ------------------------------------------------------------------------------------------------------------------

const LETTERS = "abcdef";
const pair = (p: number, q: number) => `${Math.min(p, q) + 1}-${Math.max(p, q) + 1}`;
const sameAs = (smiles: string) => identityText(cipInput(smiles));

type Point = [number, number, number];
const det = (p: Point, q: Point, r: Point) => p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);

/**
 * An arrangement in space, by its atoms' labels, the same for two arrangements that one turn of the whole takes into the other, and not
 * otherwise: the axis from `axis[0]` (up) to `axis[1]` (down), the rest round it anticlockwise seen from `axis[0]`, at equal angles.
 */
function arrangedKey(axis: [string, string], around: string[]): string {
  const at = new Map<string, Point>([
    [axis[0], [0, 0, 1]],
    [axis[1], [0, 0, -1]],
  ]);
  around.forEach((label, k) => {
    const t = (2 * Math.PI * k) / around.length;
    at.set(label, [Math.round(Math.cos(t) * 1e6) / 1e6, Math.round(Math.sin(t) * 1e6) / 1e6, 0]);
  });
  const labels = [...at.keys()].sort();
  const opposite = (p: Point, q: Point) => Math.abs(p[0] + q[0]) + Math.abs(p[1] + q[1]) + Math.abs(p[2] + q[2]) < 1e-6;
  // (which are across: the pairs pointing opposite ways; and the hand: the turn of the first three labels, in order, that span space -
  //  three of a trigonal bipyramid's plane do not)
  const across = labels.flatMap((p, i) => labels.slice(i + 1).flatMap((q) => (opposite(at.get(p)!, at.get(q)!) ? [`${p}-${q}`] : [])));
  const triples = labels.flatMap((p, i) => labels.slice(i + 1).flatMap((q, j) => labels.slice(i + j + 2).map((r) => [p, q, r])));
  const three = triples.find(([p, q, r]) => Math.abs(det(at.get(p)!, at.get(q)!, at.get(r)!)) > 1e-6)!;
  const hand = Math.sign(det(at.get(three[0])!, at.get(three[1])!, at.get(three[2])!));
  return `${across.join(" ")} | ${three.join(" ")} ${hand}`;
}

/** The one metal's arrangement read from a SMILES, by element: an OH centre's or a TB centre's. */
function readArranged(smiles: string): string {
  const r = readSmiles(smiles);
  const marks = r.marks.filter((m) => m.class === "OH" || m.class === "TB");
  expect(marks, smiles).toHaveLength(1);
  const m = marks[0];
  const got = m.class === "OH" ? octahedralOf(m.number, m.neighbours) : trigonalOf(m.number, m.neighbours);
  expect(got, smiles).not.toBeNull();
  const label = (i: number) => r.atoms[i].el;
  return arrangedKey([label(got!.axis[0]), label(got!.axis[1])], got!.around.map(label));
}

function check(row: Row, smiles: string) {
  const x = row.expect;
  const what = `${row.id} ${smiles}`;
  if (x.refused) {
    let error: unknown = null;
    try {
      readSmiles(smiles);
    } catch (e) {
      error = e;
    }
    expect(error, what).toBeInstanceOf(SmilesError);
    expect((error as SmilesError).code, what).toBe(x.refused);
    return;
  }
  const r = readSmiles(smiles);
  // (the single and double bonds the reader itself gives its aromatic ones)
  const orders = r.orders;
  if (x.n) expect([r.atoms.length, r.bonds.length], what).toEqual(x.n);
  if (x.el) expect(r.atoms.map((a) => a.el), what).toEqual(x.el);
  if (x.h) expect(r.hydrogens, what).toEqual(x.h);
  const byAtom = (f: (a: (typeof r.atoms)[number]) => number | undefined) => Object.fromEntries(r.atoms.flatMap((a, i) => (f(a) ? [[i + 1, f(a)]] : [])));
  if (x.q) expect(byAtom((a) => a.charge), what).toEqual(x.q);
  if (x.iso) expect(byAtom((a) => a.isotope), what).toEqual(x.iso);
  if (x.cls) expect(byAtom((a) => a.cls), what).toEqual(x.cls);
  if (x.orders) {
    const read = Object.fromEntries(r.bonds.map((b, k) => [pair(b.a1, b.a2), orders[k]]));
    for (const [k, o] of Object.entries(x.orders)) expect([k, read[k]], what).toEqual([k, o]);
  }
  if (x.doubles != null) expect(orders.filter((o) => o === 2).length, what).toBe(x.doubles);
  if (x.same) expect(sameAs(smiles), what).toBe(sameAs(x.same));
  if (x.notSame) expect(sameAs(smiles), what).not.toBe(sameAs(x.notSame));
  if (x.cip) expect(cipOf(smiles).sort(), what).toEqual([...x.cip].sort());
  if (x.cipFirst && smiles === row.smiles[0]) expect(cipOf(smiles).sort(), what).toEqual([...x.cipFirst].sort());
  if (x.hSum != null) expect(r.hydrogens.reduce((p, q) => p + q, 0), what).toBe(x.hSum);
  if (x.across) {
    expect(r.arrangements, what).toHaveLength(1);
    expect(r.arrangements![0].pairs.map(([p, q]) => [r.atoms[p].el, r.atoms[q].el].sort().join("-")).sort(), what).toEqual(x.across);
  }
  if (x.arranged) expect(readArranged(smiles), what).toBe(readArranged(x.arranged));
  if (x.notArranged) expect(readArranged(smiles), what).not.toBe(readArranged(x.notArranged));
  if (x.axis) {
    const m = r.marks.find((k) => k.class === "TB")!;
    const t = trigonalOf(m.number, m.neighbours)!;
    expect(t.axis.map((i) => r.atoms[i].el).sort().join("-"), what).toBe(x.axis);
  }
  if (x.lent) expect(r.bonds.filter((b) => b.coordination).map((b) => `${b.a1 + 1}-${b.a2 + 1}`), what).toEqual(x.lent);
}

describe("Meno's SMILES reader, against the known answers written from the specification", () => {
  for (const row of ROWS) {
    it(`${row.id}${row.d ? " (d)" : ""}: ${row.smiles.join("  ")}`, () => {
      for (const smiles of row.smiles) check(row, smiles);
    });
  }

  it("keeps every row's ID once, and marks the rows a fresh reviewer derives again", () => {
    expect(new Set(ROWS.map((r) => r.id)).size).toBe(ROWS.length);
    expect(ROWS.filter((r) => r.d).map((r) => r.id[0])).toEqual(expect.arrayContaining(["S", "D", "L"]));
    expect(ROWS.filter((r) => r.d).every((r) => "SDL".includes(r.id[0]))).toBe(true);
  });
});

describe("the specification's own equivalent writings of one centre", () => {
  it("reads the eight octahedral writings as one arrangement, its hand included", () => {
    const keys = OH_SAME.map(readArranged);
    expect(new Set(keys).size, keys.join("\n")).toBe(1);
  });

  it("reads the six trigonal-bipyramidal writings as one arrangement, its hand included", () => {
    const keys = TB_SAME.map(readArranged);
    expect(new Set(keys).size, keys.join("\n")).toBe(1);
  });
});

describe("M8: every OH and TB number, against the specification's two tables entered apart from the code's", () => {
  it("reads each of the thirty OH numbers as its row says: the axis from a, the shape, the turn", () => {
    const rows = [...OH_TABLE.matchAll(/([UZ4]) a ([b-f]) OH(\d+) OH(\d+)/g)];
    expect(rows).toHaveLength(15);
    const numbers = new Set<number>();
    for (const [, shape, towards, anti, clock] of rows) {
      for (const [n, turn] of [
        [Number(anti), "@"],
        [Number(clock), "@@"],
      ] as const) {
        numbers.add(n);
        // (six neighbours labelled a to f in the order written, round a cobalt)
        const r = readSmiles(`[Cl:1][Co@OH${n}]([Cl:2])([Cl:3])([Cl:4])([Cl:5])[Cl:6]`);
        const label = (i: number) => LETTERS[r.atoms[i].cls! - 1];
        const m = r.marks[0];
        const got = octahedralOf(m.number, m.neighbours)!;
        const read = arrangedKey([label(got.axis[0]), label(got.axis[1])], got.around.map(label));
        const four = [..."bcdef"].filter((l) => l !== towards);
        const round = ROUND_OF_SHAPE[shape].map((k) => four[k]);
        const expected = arrangedKey(["a", towards], turn === "@" ? round : [round[0], round[3], round[2], round[1]]);
        expect([n, read]).toEqual([n, expected]);
      }
    }
    expect([...numbers].sort((p, q) => p - q)).toEqual(Array.from({ length: 30 }, (_, k) => k + 1));
  });

  it("reads each of the twenty TB numbers as its row says: the axis from and towards, the turn of the other three", () => {
    const rows = [...TB_TABLE.matchAll(/([a-e]) ([a-e]) TB(\d+) TB(\d+)/g)];
    expect(rows).toHaveLength(10);
    const numbers = new Set<number>();
    for (const [, from, towards, anti, clock] of rows) {
      for (const [n, turn] of [
        [Number(anti), "@"],
        [Number(clock), "@@"],
      ] as const) {
        numbers.add(n);
        const r = readSmiles(`[Cl:1][As@TB${n}]([Cl:2])([Cl:3])([Cl:4])[Cl:5]`);
        const label = (i: number) => LETTERS[r.atoms[i].cls! - 1];
        const m = r.marks[0];
        const got = trigonalOf(m.number, m.neighbours)!;
        const read = arrangedKey([label(got.axis[0]), label(got.axis[1])], got.around.map(label));
        const three = [..."abcde"].filter((l) => l !== from && l !== towards);
        const expected = arrangedKey([from, towards], turn === "@" ? three : [...three].reverse());
        expect([n, read]).toEqual([n, expected]);
      }
    }
    expect([...numbers].sort((p, q) => p - q)).toEqual(Array.from({ length: 20 }, (_, k) => k + 1));
  });

  it("gives the thirty OH numbers thirty arrangements, and the twenty TB numbers twenty", () => {
    const oh = new Set(Array.from({ length: 30 }, (_, k) => readArranged(`F[Co@OH${k + 1}](Cl)(Br)(I)(N)O`)));
    const tb = new Set(Array.from({ length: 20 }, (_, k) => readArranged(`F[As@TB${k + 1}](Cl)(Br)(I)N`)));
    expect([oh.size, tb.size]).toEqual([30, 20]);
  });
});
