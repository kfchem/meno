import type { Row } from "../table";

/** What is between N and the rest of the acid: the structure of the L form, drawn from its N ("" for what has no centre), and the locants of the side chain. */
type Amino = { stem: string; /** Other than its stem and "e". */ acid?: string; side: string; locants: readonly string[]; n?: string; amide?: false; rule?: string; old?: true; /** Read after a hand only, its ring beside the acid's own chain. */ handed?: true };

const COMMON = "P-103.1.1.1";
const LESS = "P-103.1.1.2";
/** Words in general use beside those the rules list (P-103.1.1.3). */
const USE = "P-103.1.1.3";
const SELENIUM = USE;
/** "homo" before a word is one more CH2 (3AA-2.3). */
const HOMO = USE;
const RING = ["1", "2", "3", "4", "5", "6"];

/** Numbered from the acid's carbon; an atom on a carbon has its number, without it where it is the only one of its kind; a ring beside the chain has its own numbers, and the chain Greek letters (P-103.1.2, P-103.2.1). */
const AMINO: Amino[] = [
  { stem: "alanin", side: "C", locants: ["3"] },
  { stem: "valin", side: "C(C)C", locants: ["3", "4", "4'"] },
  { stem: "leucin", side: "CC(C)C", locants: ["3", "4", "5", "5'"] },
  { stem: "isoleucin", side: "[C@@H](C)CC", locants: ["3", "", "4", "5"] },
  { stem: "alloisoleucin", side: "[C@H](C)CC", locants: ["3", "", "4", "5"], rule: "P-103.1.3.2.2" },
  { stem: "serin", side: "CO", locants: ["3", "O"] },
  { stem: "threonin", side: "[C@@H](C)O", locants: ["3", "4", "O"] },
  { stem: "allothreonin", side: "[C@H](C)O", locants: ["3", "4", "O"], rule: "P-103.1.3.2.2" },
  { stem: "cystein", side: "CS", locants: ["3", "S"] },
  { stem: "methionin", side: "CCSC", locants: ["3", "4", "", ""] },
  { stem: "phenylalanin", side: "CC1=CC=CC=C1", locants: ["\u03b2", ...RING] },
  { stem: "tyrosin", side: "CC1=CC=C(O)C=C1", locants: ["\u03b2", "1", "2", "3", "4", "O", "5", "6"] },
  { stem: "tryptophan", acid: "tryptophan", side: "CC1=CNC2=CC=CC=C12", locants: ["\u03b2", "3", "2", "1", "", "7", "6", "5", "4", ""] },
  { stem: "histidin", side: "CC1=CNC=N1", locants: ["\u03b2", "4", "5", "N\u03c4", "2", ""], n: "N\u03b1" },
  { stem: "asparagin", side: "CC(=O)N", locants: ["3", "", "", "N4"], n: "N2" },
  { stem: "glutamin", side: "CCC(=O)N", locants: ["3", "4", "", "", "N5"], n: "N2" },
  { stem: "aspart", acid: "aspartic acid", side: "CC(=O)O", locants: ["3", "4", "", "O4"], amide: false },
  { stem: "glutam", acid: "glutamic acid", side: "CCC(=O)O", locants: ["3", "4", "5", "", "O5"], amide: false },
  { stem: "lysin", side: "CCCCN", locants: ["3", "4", "5", "6", "N6"], n: "N2" },
  { stem: "arginin", side: "CCCNC(=N)N", locants: ["3", "4", "5", "N\u03b4", "", "", "N\u03c9"], n: "N\u03b1" },
  { stem: "ornithin", side: "CCCN", locants: ["3", "4", "5", "N5"], n: "N2", rule: LESS },
  { stem: "citrullin", side: "CCCNC(=O)N", locants: ["3", "4", "5", "N5", "", "", ""], n: "N2", rule: LESS },
  { stem: "homoserin", side: "CCO", locants: ["3", "4", "O"], rule: LESS },
  { stem: "homocystein", side: "CCS", locants: ["3", "4", "S"], rule: LESS },
  { stem: "norvalin", side: "CCC", locants: ["3", "4", "5"], rule: "P-103.1.1.3", old: true },
  { stem: "norleucin", side: "CCCC", locants: ["3", "4", "5", "6"], rule: "P-103.1.1.3", old: true },
  { stem: "selenocystein", side: "C[SeH]", locants: ["3", "Se"], rule: SELENIUM, old: true },
  { stem: "selenomethionin", side: "CC[Se]C", locants: ["3", "4", "Se", ""], rule: SELENIUM, old: true },
  { stem: "selenohomocystein", side: "CC[SeH]", locants: ["3", "4", "Se"], rule: HOMO, old: true },
  { stem: "ethionin", side: "CCSCC", locants: ["3", "4", "", "", ""], rule: USE, old: true },
  { stem: "homoarginin", side: "CCCCNC(=N)N", locants: ["3", "4", "5", "6", "N6", "", "", "N\u03c9"], n: "N2", rule: HOMO, old: true },
  { stem: "homophenylalanin", side: "CCC1=CC=CC=C1", locants: ["\u03b2", "\u03b3", ...RING], rule: HOMO, old: true },
  { stem: "allysin", side: "CCCC=O", locants: ["3", "4", "5", "6", ""], rule: USE, old: true },
  // (without a hand "phenylglycine" is glycine with a phenyl group, on nitrogen or carbon)
  { stem: "cyclohexylglycin", side: "C1CCCCC1", locants: RING, rule: "P-103.1.1.3", old: true, handed: true },
  { stem: "phenylglycin", side: "C1=CC=CC=C1", locants: RING, rule: "P-103.1.1.3", old: true, handed: true },
];

/** Greek letters as they are spelled, and the N of a side chain that one of them says (P-103.2.1). */
export const GREEK_LETTERS: Readonly<Record<string, string>> = { alpha: "\u03b1", beta: "\u03b2", gamma: "\u03b3", delta: "\u03b4", epsilon: "\u03b5" };
export const GREEK_NITROGEN: Readonly<Record<string, string>> = { "\u03b1": "N2", "\u03b3": "N4", "\u03b4": "N5", "\u03b5": "N6" };
/** The letters a nitrogen has, spelled: of arginine's and histidine's side chains too. */
export const NITROGEN_LETTERS: Readonly<Record<string, string>> = { ...GREEK_LETTERS, omega: "\u03c9", tau: "\u03c4", pi: "\u03c0" };

const GREEK = /\u03b2/;
const rows = (stem: string, acid: string, rule: string, old: boolean | undefined, amide: boolean, made: (end: string) => { structure: string; locants: string[] }): Row[] => {
  const row = (word: string, by: string, end: string, more: Partial<Row> = {}): Row => ({ word, kind: "functional", ...made(end), amino: true, rule: by, status: old ? "read" : "general", source: "read", ...more });
  // (the hydrazide is the amide with one more N, and that N is N': P-66.3.3.1)
  const { structure, locants } = made("N");
  const hydrazide = { structure: `${structure}N`, locants: [...locants, "N'"], also: { "N'1": "N'" } };
  return [row(acid, rule, "O"), row(`${stem}at(e)`, "P-103.2.6", "O", { ester: true }), ...(amide ? [row(`${stem}amide`, "P-103.2.7", "N"), row(`${stem}ohydrazide`, "P-66.3.1.2.4", "N", hydrazide)] : [])];
};

/** The nitrogens of a row by the letters of their carbons too, where its locants are numbers: "N\u03b5" of lysine is N6; its first has the letter of the centre. Those of arginine have numbers too. */
function lettered(r: Row): Row {
  const first = r.locants![0];
  const has = (l: string) => r.locants!.includes(l);
  const also = Object.entries(GREEK_NITROGEN).flatMap(([l, n]) => (has(n) ? [[`N${l}`, n]] : has(`N${l}`) ? [[n, `N${l}`]] : []));
  // (the chain's carbons by their letters, as older names have them: "beta-chloro-L-alanine")
  const chain = Object.fromEntries(Object.values(GREEK_LETTERS).flatMap((l, i) => (r.locants!.includes(String(i + 2)) && r.locants!.includes("2") && !has(l) && !has("\u03b1") ? [[l, String(i + 2)]] : [])));
  // (the ring of histidine with its hydrogen near to the side chain, where a group is on that nitrogen, P-103.1.2)
  const moved = /^histidin/.test(r.word) ? { at: "N\u03c0", structure: r.structure!.replace("CNC=N1", "CN=CN1"), locants: r.locants!.map((l, i, all) => (l === "N\u03c4" ? "" : all[i - 2] === "N\u03c4" ? "N\u03c0" : l)) } : undefined;
  return plainN({ ...r, ...(moved ? { moved } : {}), also: { ...chain, ...(/^N/.test(first) && r.structure!.includes("@") && !has("N\u03b1") ? { "N\u03b1": first } : {}), ...Object.fromEntries(also), ...r.also } });
}

/**
 * "N" without a number where a name has several nitrogens. On an amide it is the amide's (P-66.1.1.3) and, in general use, the one beside the centre after it
 * ("N-acetylglycinamide"); on an acid the one beside the centre, and after it that of a side chain which takes groups as well ("N-acetyl-L-lysine").
 */
function plainN(r: Row): Row {
  const [first] = r.locants!;
  if (!/^N./.test(first)) return r;
  const other = r.locants!.includes("N1") ? "N1" : r.locants!.find((l) => /^N[456]$/.test(l));
  const ways = other === "N1" ? [other, first] : other ? [first, other] : [first];
  const by = (n: string) => ({ ...r.also, N: n });
  return { ...r, also: by(ways[0]), ...(ways[1] ? { otherLocants: r.locants, otherAlso: by(ways[1]) } : {}) };
}

type Alone = readonly [words: readonly string[], structure: string, locants: readonly string[], rule: string, handed?: true];
const PHENYLGLYCINE = ["N[C@@H](C1=CC=CC=C1)C(=O)O", ["N", "\u03b1", ...RING, "", "", ""]] as const;
/** Words that stand for one compound each, without an ester's or an amide's word made from them. */
const ALONE: Alone[] = [
  [["cysteic acid"], "N[C@@H](CS(=O)(=O)O)C(=O)O", ["N", "2", "3", "", "", "", "", "", "", ""], USE],
  [["homocysteic acid"], "N[C@@H](CCS(=O)(=O)O)C(=O)O", ["N", "2", "3", "4", "", "", "", "", "", "", ""], HOMO],
  [["pyroglutamic acid"], "N1C(=O)CC[C@H]1C(=O)O", ["1", "5", "", "4", "3", "2", "", "", ""], USE],
  [["methionine s-oxide", "methionine-s-oxide", "methionine sulfoxide"], "N[C@@H](CCS(=O)C)C(=O)O", ["N", "2", "3", "4", "", "", "", "", "", ""], USE],
  [["methionine s,s-dioxide", "methionine-s,s-dioxide", "methionine sulfone"], "N[C@@H](CCS(=O)(=O)C)C(=O)O", ["N", "2", "3", "4", "", "", "", "", "", "", ""], USE],
  // (the acid group beside the centre is the amide: 1-amides of aspartic and glutamic acids)
  [["isoasparagine", "alpha-asparagine"], "N[C@@H](CC(=O)O)C(=O)N", ["N2", "2", "3", "4", "", "", "1", "", "N1"], USE],
  [["isoglutamine", "alpha-glutamine"], "N[C@@H](CCC(=O)O)C(=O)N", ["N2", "2", "3", "4", "5", "", "", "1", "", "N1"], USE],
  [["2-phenylglycine", "alpha-phenylglycine"], ...PHENYLGLYCINE, USE, true],
  [["dehydroalanine", "alpha,beta-dehydroalanine", "alpha,beta-didehydroalanine"], "NC(=C)C(=O)O", ["N", "2", "3", "", "", ""], USE],
];
const alone = ALONE.flatMap(([words, structure, locants, rule, handed]) =>
  words.map((word): Row => ({ word, kind: "functional", structure, locants, amino: true, rule, status: "read", source: "read", ...(handed ? { handed } : {}) })));

/** The alcohol, the aldehyde and the nitrile that an amino acid's word is given the ending of (P-103.2.8), the older words for the last two, and its cation (P-103.2.4.2). */
const ENDS: readonly (readonly [end: string, carbon: string, locants: readonly string[]])[] = [
  ["ol", "CO", ["1", "O1"]], ["al", "C=O", ["1", ""]], ["aldehyde", "C=O", ["1", ""]], ["onitrile", "C#N", ["1", ""]], ["enitrile", "C#N", ["1", ""]], ["e nitrile", "C#N", ["1", ""]],
];
const changed = (stem: string, from: string, before: readonly string[], more: Partial<Row> = {}): Row[] =>
  // (serinol has no centre, its two arms alike; of proline the centre closes the ring)
  // (1 is the nitrogen of proline and an atom of the ring of phenylalanine, never the last carbon as well: P-103.1.1)
  ENDS.filter(([end]) => !(stem === "serin" && end === "ol") && !(/^seleno/.test(stem) && / /.test(end))).map(([end, carbon, last]) => ({ word: `${stem}${end}`, kind: "functional", structure: from + carbon, locants: [...before, ...last.map((l) => (before.includes(l) ? "" : l))], amino: true, rule: "P-103.2.8", status: "read", source: "read", ...more }));
const cation = (word: string, structure: string, locants: readonly string[]): Row => ({ word, kind: "functional", structure, locants, ion: "cation", amino: true, rule: "P-103.2.4", status: "read", source: "read" });
/** Those with a second basic nitrogen say how many charges they have (P-103.2.4.3.2). */
const TWO_BASES = /^(?:lys|argin|ornith|homoargin)in$/;
const CHANGED: Row[] = [
  ...AMINO.filter((a) => a.amide !== false && !a.handed).flatMap(({ stem, side, locants, n = "N" }) => {
    const before = [n, GREEK.test(locants[0]) ? "\u03b1" : "2", ...locants];
    return [...changed(stem, `N[C@@H](${side})`, before), ...(TWO_BASES.test(stem) || n === "N\u03b1" ? [] : [cation(`${stem}ium`, `[NH3+][C@@H](${side})C(=O)O`, [...before, "", "", ""])])];
  }),
  ...changed("glycin", "NC", ["N", "2"]),
  ...changed("beta-alanin", "NCC", ["N", "3", "2"]),
  ...changed("prolin", "N1CCC[C@H]1", ["1", "5", "4", "3", "2"], { also: { N: "1" } }),
  cation("glycinium", "[NH3+]CC(=O)O", ["N", "2", "", "", ""]),
  cation("prolinium", "[NH2+]1CCC[C@H]1C(=O)O", ["1", "5", "4", "3", "2", "", "", ""]),
  cation("lysinium(1+)", "[NH3+][C@@H](CCCCN)C(=O)O", ["N2", "2", "3", "4", "5", "6", "N6", "", "", ""]),
  cation("lysinium(2+)", "[NH3+][C@@H](CCCC[NH3+])C(=O)O", ["N2", "2", "3", "4", "5", "6", "N6", "", "", ""]),
  // (strictly two cations and one anion, P-103.2.4.3.2: so are those drawn of which the rules show no drawing; of arginine the acid is not whole beside its guanidine)
  cation("ornithinium(1+)", "[NH3+][C@@H](CCC[NH3+])C(=O)[O-]", ["N2", "2", "3", "4", "5", "N5", "", "", ""]),
  cation("argininium(1+)", "[NH3+][C@@H](CCCNC(=[NH2+])N)C(=O)[O-]", ["N2", "2", "3", "4", "5", "N5", "", "", "", "", "", ""]),
  cation("histidinium(1+)", "[NH3+][C@@H](CC1=CNC=[NH+]1)C(=O)[O-]", ["N\u03b1", "2", "\u03b2", "4", "5", "N\u03c4", "2", "", "", "", ""]),
  cation("ornithinium(2+)", "[NH3+][C@@H](CCC[NH3+])C(=O)O", ["N2", "2", "3", "4", "5", "N5", "", "", ""]),
  cation("argininium(2+)", "[NH3+][C@@H](CCCNC(=[NH2+])N)C(=O)O", ["N2", "2", "3", "4", "5", "N5", "", "", "", "", "", ""]),
  cation("histidinium(2+)", "[NH3+][C@@H](CC1=CNC=[NH+]1)C(=O)O", ["N\u03b1", "2", "\u03b2", "4", "5", "N\u03c4", "2", "", "", "", ""]),
];

/** The amino acids by their own names, their esters and amides (P-103). No word here is said to be a preferred one: the rules say none (P-100). */
export const AMINO_ACIDS: Row[] = ([
  ...AMINO.flatMap(({ stem, acid = `${stem}e`, side, locants, n = "N", amide = true, rule = COMMON, old, handed }) =>
    rows(stem, acid, rule, old, amide, (end) => ({
      structure: `N[C@@H](${side})C(=O)${end}`,
      // (the N of the amide is N1, and then the other is N2)
      locants: [end === "N" && n === "N" ? "N2" : n, GREEK.test(locants[0]) || handed ? "\u03b1" : "2", ...locants, "", "", end === "N" ? "N1" : acid.endsWith("ic acid") ? "O1" : ""],
    })).map((r) => (handed ? { ...r, handed } : r)),
  ),
  ...rows("glycin", "glycine", COMMON, false, true, (end) => ({ structure: `NCC(=O)${end}`, locants: [end === "N" ? "N2" : "N", "2", "", "", end === "N" ? "N1" : ""] })),
  ...rows("sarcosin", "sarcosine", LESS, false, false, (end) => ({ structure: `CNCC(=O)${end}`, locants: ["", "N", "2", "", "", ""] })),
  // (the letter first: it is what is written)
  ...rows("\u03b2-alanin", "\u03b2-alanine", LESS, false, false, (end) => ({ structure: `NCCC(=O)${end}`, locants: ["N", "3", "2", "", "", ""] })),
  ...rows("beta-alanin", "beta-alanine", LESS, false, true, (end) => ({ structure: `NCCC(=O)${end}`, locants: [end === "N" ? "N3" : "N", "3", "2", "", "", end === "N" ? "N1" : ""] })),
  ...rows("prolin", "proline", COMMON, false, true, (end) => ({ structure: `N1CCC[C@H]1C(=O)${end}`, locants: ["1", "5", "4", "3", "2", "", "", end === "N" ? "N" : ""] })).map((r) => (/^prolin(?:amide|ohydrazide)$/.test(r.word) ? r : { ...r, also: { N: "1" } })),
  ...rows("pyroglutam", "pyroglutamic acid", USE, true, false, () => ({ structure: "N1C(=O)CC[C@H]1C(=O)O", locants: ["1", "5", "", "4", "3", "2", "", "", ""] })).filter((r) => r.ester),
  ...alone,
  ...CHANGED,
] as Row[]).map(lettered);

/** Both hands in equal parts (P-103.1.3.1). */
export const BOTH_HANDS = "DL-";
/** The hand of a residue that is not known (P-103.3.4). */
export const UNKNOWN_HAND = "\u03be-";
/** The last word of a chain that ends in an alcohol or an aldehyde: the amino acid's own, its last "e" gone, and "tryptophan" has none (P-103.2.8). */
export const NO_ACID_END = /(?:in|tryptophan)(?:ol|al)$/;
/** The last word that is an amino acid's hydrazide (P-66.3.1.2.4, P-103.2.7). */
export const HYDRAZIDE_END = /ohydrazide$/;
/** The acyl group of an amino acid in a peptide's name (P-103.2.5): `acid` is its acid's word; `common`: one of Table 10.4, whose L is not said in a peptide (P-103.3.4); `by`: the locant of the carbon that acylates, its first where none is given; `front`: groups its word holds. */
export type AminoAcyl = { word: string; acid: string; common: boolean; by?: string; front?: string };

const ACYL_STEMS: Readonly<Record<string, string>> = { tryptophan: "tryptophyl", cystein: "cysteinyl", homocystein: "homocysteinyl", selenocystein: "selenocysteinyl", selenohomocystein: "selenohomocysteinyl", asparagin: "asparaginyl", glutamin: "glutaminyl" };
/** The carboxyl groups of the two acids that have two, by the letter and the number that say which acylates (P-103.2.5). */
export const ACID_SIDES: Readonly<Record<string, Readonly<Record<string, string>>>> = { "aspartic acid": { "\u03b1": "1", "\u03b2": "4" }, "glutamic acid": { "\u03b1": "1", "\u03b3": "5" } };

export const AMINO_ACYLS: AminoAcyl[] = [
  ...AMINO.map(({ stem, acid = `${stem}e`, rule }) => ({ word: ACYL_STEMS[stem] ?? `${stem.replace(/in$/, "")}yl`, acid, common: !rule })),
  ...Object.entries(ACID_SIDES).flatMap(([acid, sides]) => Object.values(sides).map((by) => ({ word: `${acid.replace("ic acid", "")}-${by}-yl`, acid, common: true, by }))),
  ...["glycine", "proline"].map((acid) => ({ word: acid.replace("ine", "yl"), acid, common: true })),
  ...["sarcosine", "\u03b2-alanine", "beta-alanine"].map((acid) => ({ word: acid.replace("ine", "yl"), acid, common: false })),
  // (in general use the acid's "in" stays too)
  ...["serine", "threonine", "histidine", "leucine", "valine", "proline"].map((acid) => ({ word: acid.replace("ine", "inyl"), acid, common: true })),
  { word: "pyroglutamyl", acid: "proline", common: true, front: "5-oxo-" },
];
/** The acyl groups as groups of another compound, each with its own hand and places ("(N-acetyl-L-alanyl)amino"): a ring's N has no C=O before it, and a letter for the second acid group is the peptides' alone. */
export const AMINO_ACYL_GROUPS: Row[] = AMINO_ACYLS.flatMap(({ word, acid, by, front }) => {
  const r = AMINO_ACIDS.find((a) => a.word === acid)!;
  if (front) return [];
  // (by the second acid group the letter is part of the word: "L-gamma-glutamyl")
  const letter = by && Object.keys(GREEK_LETTERS).find((l) => ACID_SIDES[acid]?.[GREEK_LETTERS[l]] === by);
  if (by === "1") return [];
  if (letter) {
    const side = acid === "aspartic acid" ? "C" : "CC";
    return [{ ...r, word: `${letter}-${acid.replace("ic acid", "")}yl`, kind: "prefix", structure: `N[C@@H](${side}C(*)=O)C(=O)O`, locants: ["N", "2", ...(side === "C" ? ["3", "4"] : ["3", "4", "5"]), "", "1", "", "O1"], rule: "P-103.2.5", status: "read", acyl: true } as Row];
  }
  if (by) return [];
  const less = <T,>(l: readonly T[]) => l.slice(0, -1);
  const own = { structure: r.structure!.replace(/O$/, "*"), locants: less(r.locants!), ...(r.otherLocants ? { otherLocants: less(r.otherLocants) } : {}) };
  return [{ ...r, word, kind: "prefix", ...own, rule: "P-103.2.5", status: "read", acyl: true } as Row];
});
/** What ends right before a residue's word where a place or a number is said for it: "4-", "N-", "N6-", "di". */
export const PLACE_OR_NUMBER = /(?:^|[-,])(?:[NOSC]|[NOSC]?\(?\d+'*[a-z]?\)?|N-?(?:alpha|epsilon|omega)|[omp]|di|bis|tri|tris|tetra)-?$/i;
/** "Glycyl alcohol": what an acyl group does not make. */
export const ALCOHOL = /^ ?alcohol$/i;
/** What follows a peptide's name and is its last residue's (P-103.2.6). */
export const LAST_WORDS = / (?:ester|\S*(?:am|anil)ide\)?)$/i;
/** The last words of a peptide whose L is not said (P-103.3.4): the acids of Table 10.4, their esters and amides. */
export const COMMON_LAST: ReadonlySet<string> = new Set([...AMINO.filter((a) => !a.rule), { stem: "glycin", acid: undefined }, { stem: "prolin", acid: undefined }].flatMap(({ stem, acid = `${stem}e` }) => [acid, `${stem}ate`, `${stem}amide`, `${stem}ohydrazide`, `${stem}al`, `${stem}ol`, `${stem}onitrile`]));

const CHIRAL = [...new Set(AMINO_ACIDS.filter((r) => r.structure!.includes("@")).map((r) => r.word.replace("(e)", "e")))].sort((a, b) => b.length - a.length).join("|");
const HAND_FIRST = new RegExp(`^((?:.*-)?)(DL|[DL])-((?:\\d|(?:${Object.keys(GREEK_LETTERS).join("|")}|[\u03b1-\u03c9]|[NOSpmo]|Se)(?=[-(,\\d]))(?:(?!-(?:DL|[DL])-).)*?[a-z)])-?(${CHIRAL})$`, "i");
/** "D-4-hydroxyphenylglycine" with its hand where the rules have it, right before the acid's own word (P-103.1.3.1): "4-hydroxy-D-phenylglycine"; null for any other name. */
export const handAtWord = (name: string): string | null => {
  // ("gamma-L-glutamyltyramine": the letter of the acid group is part of the group's word)
  const sided = name.replace(/(?<![a-z])(beta|gamma)-(DL|[DL])-(?=(?:aspart|glutam)yl)/gi, "$2-$1-");
  if (sided !== name) return sided;
  const m = HAND_FIRST.exec(name);
  return m && /[a-z]/i.test(m[3]) ? `${m[1]}${m[3]}-${m[2]}-${m[4]}` : null;
};
const HAND_INSIDE = new RegExp(`^(.+-)(?:\\(([RS])\\)|([RS]))-(${CHIRAL}|carnitine)$`, "i");
/** "O-acetyl-(R)-carnitine" with its one centre's letter where the rules have it, before the whole name (P-91.3); null for any other name. */
export const letterAtWord = (name: string): string | null => {
  const m = HAND_INSIDE.exec(name);
  if (!m) return null;
  // ("O-4,8-dimethylnonanoyl-": one group on that atom)
  const one = /^([NOS])-(?![([{])((?:(?!-[NOS]-).)+)-$/.exec(m[1]);
  const [front, letter] = [one ? `${one[1]}-(${one[2]})-` : m[1], (m[2] ?? m[3]).toUpperCase()];
  // (R is L-carnitine, its esters too: the group's own centres are then not asked)
  return /^carnitine$/i.test(m[4]) ? `${front}${letter === "R" ? "L" : "D"}-${m[4]}` : `(${letter})-${front.replace(/-$/, "")}${m[4]}`;
};
/** The word before the brackets of a ring of residues (P-103.3.5.4). */
export const RING_OF_RESIDUES = /^cyclo-?(?=[([{])/i;
/** The word after an amino acid's or a peptide's name for the amide it makes with an amine, and the amine's own ending (P-66.1.1.3.4). */
export const AMIDE_OF: readonly (readonly [end: string, amine: string, of?: "ammonia" | "two nitrogens"])[] = [["anilide", "aniline"], ["hydrazide", "hydrazine", "two nitrogens"], ["toluidide", "toluidine"], ["amide", "amine", "ammonia"]];
/** The halides of an acid, said after its own name (P-65.5.1 has "benzoyl chloride"), and how many of its groups they or the amides are of. */
export const HALIDE_OF: Readonly<Record<string, string>> = { fluoride: "F", chloride: "Cl", bromide: "Br", iodide: "I" };
export const ON_GROUPS: readonly (readonly [RegExp, number])[] = [[/^di(?=(?:anilide|amide|hydrazide|fluoride|chloride|bromide|iodide)$)/i, 2], [/^bis(?=\(.*\)$)/i, 2], [/^tri(?=(?:anilide|amide|hydrazide|chloride)$)/i, 3], [/^tris(?=\(.*\)$)/i, 3]];
/** A name whose last word is an amino acid's own. */
export const ENDS_IN_ACID = new RegExp(`(?:${AMINO_ACIDS.filter((r) => !r.ester && /\(=O\)O$/.test(r.structure!)).map((r) => r.word).join("|")})$`, "i");
/** A name whose last word is an amino acid's amide. */
export const ENDS_IN_AMIDE = new RegExp(`(?:${AMINO_ACIDS.filter((r) => /amide$/.test(r.word)).map((r) => r.word).join("|")})$`, "i");
/** An ester of an acid with two carboxyl groups: the word of its acid before "ate". */
export const TWO_SIDED = new RegExp(`(${Object.keys(ACID_SIDES).map((a) => a.replace("ic acid", "")).join("|")})ate$`, "i");

/** Anions whose salts are sold with one acid group whole, and are named without saying so: "sodium L-glutamate". */
export const LEAVES_ONE_ACID = /(?:glutam|aspart)ate$/i;
/** A glycosyl group on a side chain: the one OH of serine and threonine is on C-3, said or not; the N of a glycosylated asparagine is its amide's in general use, N4 by the rule (P-103.2.1). */
export const GLYCOSYL_ON: readonly (readonly [RegExp, string])[] = [
  [/^3-O-(?=.*osyl[)\]}]?-(?:[DL]-)?(?:allo)?(?:serine|threonine)$)/i, "O-"],
  [/^N-(?=.*osyl[)\]}]?-(?:[DL]-)?asparagine$)/i, "N4-"],
];
