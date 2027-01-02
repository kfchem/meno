/**
 * Kept names of a benzene ring on a short chain. In use 2 to 6 are the ring's places and the Greek letters the chain's ("3,4-dimethoxycinnamic acid",
 * "beta-nitrostyrene"); by the rules the numbers of an acid, an aldehyde or a ketone are the chain's, and the ring's are primed (P-64.2.1.2, P-65.1.2.1).
 * A number both could mean is read both ways, the one in use first; a name in which one place is only the ring's is read by the ring alone.
 */
import type { Row, Status } from "../table";

const RING = "C1=CC=CC=C1";
const SIX = ["1", "2", "3", "4", "5", "6"];
const PRIMED = SIX.map((l) => `${l}'`);
const GREEK = { "2": "\u03b1", "3": "\u03b2", "4": "\u03b3" } as const;

/** `chain`: a locant for each atom before the ring, in Greek letters; `first`: whose numbers come first. */
function both(word: string, kind: Row["kind"], before: string, chain: string, rule: string, more: Partial<Row> = {}, first: "ring" | "chain" = "ring"): Row {
  const letters = chain.split(" ").map((l) => (l === "-" ? "" : l));
  const numbers = Object.fromEntries(Object.entries(GREEK).filter(([, l]) => letters.includes(l)));
  const ring = { locants: [...letters, ...SIX] }, own = { locants: [...letters, ...PRIMED], also: numbers };
  const [one, other] = first === "ring" ? [ring, own] : [own, ring];
  return { word, kind, structure: before + RING, rule, status: "read", source: "calculated", ...one, otherLocants: other.locants, otherAlso: other === own ? numbers : undefined, ...more };
}
const lettered = (word: string, kind: Row["kind"], before: string, chain: string, rule: string, more: Partial<Row> = {}): Row => ({ word, kind, structure: before + RING, rule, status: "read", source: "calculated", locants: [...chain.split(" ").map((l) => (l === "-" ? "" : l)), ...SIX], ...more });

const TRANS = { marks: "\u03b1E" } as const;
const KEPT_ACID = "P-65.1.1.2.2";
/** An acid with what is named after it: its esters, its acyl group, aldehyde, amide and nitrile. */
function acid(stem: string, chain: string, letters: string, rule: string, more: Partial<Row> = {}, status: Status = "read"): Row[] {
  return [
    both(`${stem}ic acid`, "functional", `OC(=O)${chain}`, `- - - ${letters}`, rule, { ...more, status }),
    both(`${stem}at(e)`, "functional", `OC(=O)${chain}`, `- - - ${letters}`, rule, { ...more, status, ester: true }),
    both(`${stem}oyl`, "prefix", `*C(=O)${chain}`, `- - ${letters}`, rule, { ...more, acyl: true }),
    both(`${stem}amid(e)`, "functional", `NC(=O)${chain}`, `N - - ${letters}`, "P-66.1.1.1.2", more),
    both(`${stem}onitril(e)`, "functional", `N#C${chain}`, `- - ${letters}`, "P-66.5.1.2.1", more),
  ];
}

export const PHENYL_CHAINS: Row[] = [
  ...acid("cinnam", "C=C", "\u03b1 \u03b2", KEPT_ACID, { ...TRANS, substitution: "none" }, "general"),
  both("cinnamaldehyd(e)", "functional", "O=CC=C", "- - \u03b1 \u03b2", "P-66.6.1.2.1", TRANS),
  lettered("cinnamyl", "prefix", "*CC=C", "\u03b1 \u03b2 \u03b3", "P-32.3", { marks: "\u03b2E" }),
  ...["hydrocinnam", "dihydrocinnam"].flatMap((stem) => [...acid(stem, "CC", "\u03b1 \u03b2", KEPT_ACID), both(`${stem}aldehyd(e)`, "functional", "O=CCC", "- - \u03b1 \u03b2", "P-66.6.1.2.1")]),
  ...acid("mandel", "C(O)", "\u03b1 -", KEPT_ACID),
  both("phenylacetic acid", "functional", "OC(=O)C", "- - - \u03b1", KEPT_ACID),
  both("phenylacetat(e)", "functional", "OC(=O)C", "- - - \u03b1", KEPT_ACID, { ester: true }),
  both("acetophenon(e)", "functional", "CC(=O)", "\u03b1 - -", "P-64.2.1.2", { status: "general" }, "chain"),
  both("propiophenon(e)", "functional", "CCC(=O)", "\u03b2 \u03b1 - -", "P-64.2.1.2", {}, "chain"),
  both("butyrophenon(e)", "functional", "CCCC(=O)", "\u03b3 \u03b2 \u03b1 - -", "P-64.2.1.2", {}, "chain"),
  lettered("benzylamin(e)", "functional", "NC", "N \u03b1", "P-62.2.1.1.1"),
  // ("beta-methylphenylethylamine": the letter is the chain's)
  lettered("phenylethylamin(e)", "functional", "NCC", "N \u03b1 \u03b2", "P-62.2.1.1.1"),
  // (the phenyl group on the propyl chain's end, as the word is used: 1-phenylpropan-2-amine; the one on nitrogen is "N-phenylisopropylamine")
  ...["phenyl", "beta-phenyl", "\u03b2-phenyl"].map((ring) => lettered(`${ring}isopropylamin(e)`, "functional", "NC(C)C", "N \u03b1 - \u03b2", "P-62.2.1.2")),
  lettered("phenetol(e)", "functional", "CCO", "\u03b2 \u03b1 -", "P-63.2.2.2"),
];
