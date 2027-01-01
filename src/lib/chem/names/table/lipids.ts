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
