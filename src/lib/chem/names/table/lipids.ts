import type { Row } from "../table";

/** Glycerol with its carbons numbered in space (P-107.3.2): in the projection with the chain upright and the OH at 2 to the left, carbon 1 is on top. */
export const NUMBERED_IN_SPACE = "sn-";
const GLYCEROL = "glycerol";
/** ... and with nothing said of the hand (the same rule has a letter for that): what "glycerol" alone is read as where groups have places. */
export const HAND_UNKNOWN = "xi-";
export const ALONE = /glycerol$/i;
const STEM = "glycero-";

/** The ester of choline on phosphorus, its inner salt: the word, and what it is from the phosphorus on. */
export const PHOSPHOCHOLINE = { word: "phosphocholine", structure: "P(=O)([O-])OCC[N+](C)(C)C" } as const;
/** What is on phosphorus, after the place: the ester of choline is its inner salt (P-107.3.3 to P-107.3.5). */
const ON_PHOSPHORUS: readonly (readonly [string, string, readonly string[], string])[] = [
  [PHOSPHOCHOLINE.word, PHOSPHOCHOLINE.structure, ["", "", "", "", "", "", "", "", "", ""], "P-107.3.4"],
  ["phosphoethanolamine", "P(=O)(O)OCCN", ["", "", "", "", "", "", "N"], "P-107.3.5"],
  ["phospho-l-serine", "P(=O)(O)OC[C@H](N)C(=O)O", ["", "", "", "", "", "", "N", "", "", ""], "P-107.3.3"],
  ["phosphate", "P(=O)(O)O", ["", "", "", ""], "P-107.3.1"],
];

const ends = (word: string, structure: string, locants: readonly string[], rule: string, more: Partial<Row> = {}): Row => ({ word, kind: "functional", structure, rule, status: "read", source: "read", locants, ...more });

/** A group of an ester or ether is on "O1", "O2" or "O3": nothing is on carbon. */
export const LIPIDS: Row[] = [
  ends(NUMBERED_IN_SPACE + GLYCEROL, "OC[C@@H](O)CO", ["O1", "", "", "O2", "", "O3"], "P-107.3.2", { spatial: true }),
  ends(HAND_UNKNOWN + GLYCEROL, "OCC(O)CO", ["O1", "", "", "O2", "", "O3"], "P-107.3.2"),
  ...ON_PHOSPHORUS.flatMap(([w, s, l, rule]) => [
    ends(`${NUMBERED_IN_SPACE}${STEM}3-${w}`, `OC[C@@H](O)CO${s}`, ["O1", "", "", "O2", "", "", ...l], rule, { spatial: true }),
    ends(`${NUMBERED_IN_SPACE}${STEM}1-${w}`, `OC[C@H](O)CO${s}`, ["O3", "", "", "O2", "", "", ...l], rule, { spatial: true }),
  ]),
];
/** The phosphate of glycerol as a word after it: "sn-glycerol 3-phosphate", "sn-glycerol 1-(dihydrogen phosphate)" (P-107.3.2). */
export const PHOSPHATE_AFTER = /sn-glycerol[ -]([13])-(?:phosphate|\(dihydrogen phosphate\))$/i;
export const PHOSPHATE_WITHIN = "sn-glycero-$1-phosphate";
/** A group put on by its place, and whether its O is said: "1,2-di-O-", "3-". */
export const PLACED = /(^|[a-z]yl-|ono-|[)\]}]-)([123](?:,[123])*)-((?:di|tri|bis|tris)-)?(O-)?(?=[a-z([{])/gi;

/**
 * What a glycerol's phosphorus carries, by the word after the place: from the phosphorus on, "@" the glycerol by its oxygen, "~" an OH that is O- in the
 * anion, "#" the groups said to be on nitrogen. The first is as the rule draws it; a second one is the inner salt, for a nitrogen with nothing on it.
 */
export const ON_GLYCEROL: Readonly<Record<string, readonly string[]>> = {
  phosphate: ["P(=O)(~)(@)~"], // P-107.3.2
  diphosphate: ["P(=O)(~)(@)OP(=O)(~)~"],
  pyrophosphate: ["P(=O)(~)(@)OP(=O)(~)~"],
  phosphocholine: ["P(=O)([O-])(@)OCC[N+](C)(C)C"], // P-107.3.4
  phosphoethanolamine: ["P(=O)(~)(@)OCCN#", "P(=O)([O-])(@)OCC[NH3+]"], // P-107.3.5
  "phospho-L-serine": ["P(=O)(~)(@)OC[C@H](N#)C(=O)~"], // P-107.3.3
  "phospho-D-serine": ["P(=O)(~)(@)OC[C@@H](N#)C(=O)~"],
  // (usually the L one, P-107.3.3: it is the first, and the hand left open after it)
  phosphoserine: ["P(=O)(~)(@)OC[C@H](N#)C(=O)~", "P(=O)(~)(@)OCC(N#)C(=O)~"],
  phosphomethanol: ["P(=O)(~)(@)OC"],
  phosphoethanol: ["P(=O)(~)(@)OCC"],
};
/** Those of them that are written, where groups are on the glycerol (P-107.3.1, P-107.3.4, P-107.3.5), and the one written of glycerol alone too, whose ester has no other name here. */
export const HEADS_WRITTEN = [PHOSPHOCHOLINE.word, "phosphoethanolamine", "phosphate"] as const;
export const WRITTEN_ALONE: string = PHOSPHOCHOLINE.word;
/** "sn-glycero-3-phosphocholine", and with no hand said where none is known. */
export const glyceroWord = (head: string, place: 1 | 3, inSpace: boolean) => `${inSpace ? NUMBERED_IN_SPACE : ""}${STEM}${place}-${head}`;
/** A chain's word that begins with a number, which stands in brackets after "di" (P-16.3.4 c, d): "di(hexadecanoyl)", but "diacetyl". */
export const NUMBER_FIRST = /^(?:pent|hex|hept|oct|non|dec|undec|dodec|icos|(?:hen|do)(?:icos|cos|triacont)|(?:tri|tetra)(?:dec|cos|cont|acont))/;
/** ... and as a group, "...-sn-glycero-3-phospho": joined by its phosphorus. */
export const PHOSPHO = "P(=O)(~)(@)";
/** 1D-myo-Inositol by its O-1, as I-4 numbers it; "2" to "6" are what its other oxygens carry. */
export const INOSITOL_ON_PHOSPHORUS = "O[C@@H]1[C@H](O{2})[C@H](O{3})[C@@H](O{4})[C@H](O{5})[C@H]1O{6}";
/** The phosphate on one of them. */
export const PHOSPHATE_GROUP = "P(=O)(~)~";

/** Words for the chains of ethers, kept by use: what each is by the rules. */
export const ETHER_CHAINS: Readonly<Record<string, string>> = {
  lauryl: "dodecyl", myristyl: "tetradecyl", palmityl: "hexadecyl", stearyl: "octadecyl", arachidyl: "icosyl", behenyl: "docosyl", lignoceryl: "tetracosyl",
  palmitoleyl: "(9Z)-hexadec-9-en-1-yl", oleyl: "(9Z)-octadec-9-en-1-yl", linoleyl: "(9Z,12Z)-octadeca-9,12-dien-1-yl",
};
/** The same words where a phosphatidyl compound has no other chains: it is an ester of two fatty acids by its own word (Lip-2.3), and "dioleyl" on it is meant as their acyl groups. */
export const ACYL_MEANT: Readonly<Record<string, string>> = {
  lauryl: "lauroyl", myristyl: "myristoyl", palmityl: "palmitoyl", stearyl: "stearoyl", arachidyl: "icosanoyl", behenyl: "docosanoyl", lignoceryl: "tetracosanoyl",
  palmitoleyl: "palmitoleoyl", oleyl: "oleoyl", linoleyl: "linoleoyl",
};
/** An acid whose kind is understood where none is said (the lipid document's list of acids). */
export const ACID_UNDERSTOOD: Readonly<Record<string, string>> = { linolenoyl: "alpha-linolenoyl" };
/** The acids of "glycerol tridecanoate" by use: three with ten carbons, not one with thirteen. */
export const THREE_OF = /^dec[ae]no/;
/** An alkyl group on "glycerol" is on an oxygen though no "O" says so (Lip-1.12) where it is as long as a fatty acid's chain (Lip-1.1); a shorter one is as often meant on carbon. */
export const FATTY = 10;
/** Names of whole compounds kept by use, and what they are by the rules. */
export const GLYCEROL_BY_USE: Readonly<Record<string, string>> = { nitroglycerin: "1,2,3-trinitroglycerol", nitroglycerine: "1,2,3-trinitroglycerol" };
/** Said of a glycerol whose hand is both (Lip-1.13). */
export const BOTH_HANDS = "rac-";
/** An ester by its acid whose group has another stem: a trinitrate has three nitro groups on oxygen. */
export const NITRIC = { stem: "nitr", group: "nitro", acid: "O[N+](=O)[O-]" } as const;
export const PHOSPHATE = "phosphate";
