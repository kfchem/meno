/**
 * The symbols of amino acids, nucleosides, nucleotides and sugars - Cys, dA, ATP, GlcNAc - and the compound each names
 * (docs/EDITOR-2D.md, *Symbols of residues*, with the recommendations the symbols are of): the one place that knows them. The
 * structures are written here, as those of ./abbreviations are.
 *
 * A symbol alone is the free compound: Cys, L-cysteine. With a hyphen, which stands for a bond, it is the group left when that bond is
 * made: -Cys is bonded by its N, Cys- by its C=O; a nucleoside by its 5'-O and its 3'-O; a sugar, Glc-, by its C-1. An amino acid is
 * L where nothing is said, a sugar D but the few known as L (`hand`): D-Ala, L-Glc are the other hand. Me before an amino acid is a
 * methyl on its N.
 */
import { kekuleOrders } from "./kekulize";
import { readSmiles, smilesWritten, type SmilesAtomOut, type SmilesBond } from "./smiles";
import { movedAtom, movedBond } from "./structureBonds";

export type Residue = {
  symbol: string;
  also?: string[];
  /** A nucleoside's one letter: an element's, or used for other things, so only offered beside them (`residueByLetter`). */
  letter?: string;
  name: string;
  /** The hand meant where none is said; none, for a compound with no centre, or whose hand is not said with its symbol. */
  hand?: "D" | "L";
  kind: "amino acid" | "nucleoside" | "nucleotide" | "sugar";
  /**
   * The free compound. Its places by atom class: 1, the atom that loses an H to the bond of a hyphen before the symbol; to that of
   * one after it, 2, the OH that goes, or 3, the atom that loses an H. And a side chain's, where a line of them writes a group in
   * brackets (./peptideLine: Ser(tBu), Asp(OtBu)): 4, the atom that loses an H to it, or 5, the OH it stands in place of. Arg's is the
   * NH2 of its guanidine, His's its N-tau, the one drawn with the H.
   */
  smiles: string;
};

/** An amino acid by its side chain, written from the alpha carbon: L. */
const amino = (symbol: string, name: string, side: string, also?: string[]): Residue => ({ symbol, ...(also ? { also } : {}), name, hand: "L", kind: "amino acid", smiles: `[NH2:1][C@@H](${side})C(=O)[OH:2]` });
/** An amino acid written whole. */
const written = (symbol: string, name: string, smiles: string, hand?: "L"): Residue => ({ symbol, name, ...(hand ? { hand } : {}), kind: "amino acid", smiles });
/** A sugar, in its ring of six, its anomeric centre not said. */
const sugar = (symbol: string, name: string, hand: "D" | "L", smiles: string): Residue => ({ symbol, name, hand, kind: "sugar", smiles });

const AMINO_ACIDS: Residue[] = [
  amino("Ala", "alanine", "C"),
  amino("Arg", "arginine", "CCCNC(=N)[NH2:4]"),
  amino("Asn", "asparagine", "CC([NH2:4])=O"),
  amino("Asp", "aspartic acid", "CC(=O)[OH:5]"),
  amino("Cys", "cysteine", "C[SH:4]"),
  amino("Gln", "glutamine", "CCC([NH2:4])=O"),
  amino("Glu", "glutamic acid", "CCC(=O)[OH:5]"),
  written("Gly", "glycine", "[NH2:1]CC(=O)[OH:2]"),
  amino("His", "histidine", "Cc1c[nH:4]cn1"),
  amino("Ile", "isoleucine", "[C@@H](C)CC"),
  amino("Leu", "leucine", "CC(C)C"),
  amino("Lys", "lysine", "CCCC[NH2:4]"),
  amino("Met", "methionine", "CCSC"),
  amino("Phe", "phenylalanine", "Cc1ccccc1"),
  written("Pro", "proline", "[NH:1]1[C@@H](CCC1)C(=O)[OH:2]", "L"),
  amino("Ser", "serine", "C[OH:4]"),
  amino("Thr", "threonine", "[C@H]([OH:4])C"),
  amino("Trp", "tryptophan", "Cc1c[nH:4]c2ccccc12"),
  amino("Tyr", "tyrosine", "Cc1ccc([OH:4])cc1"),
  amino("Val", "valine", "C(C)C"),
  amino("Sec", "selenocysteine", "C[SeH:4]"),
  amino("Pyl", "pyrrolysine", "CCCCNC(=O)[C@H]1[C@H](C)CC=N1"),
  written("Aib", "2-aminoisobutyric acid", "[NH2:1]C(C)(C)C(=O)[OH:2]"),
  amino("Abu", "2-aminobutyric acid", "CC"),
  amino("Nva", "norvaline", "CCC"),
  amino("Nle", "norleucine", "CCCC"),
  amino("Tle", "tert-leucine", "C(C)(C)C"),
  amino("Orn", "ornithine", "CCC[NH2:4]"),
  amino("Dab", "2,4-diaminobutyric acid", "CC[NH2:4]"),
  amino("Dap", "2,3-diaminopropionic acid", "C[NH2:4]"),
  amino("Cit", "citrulline", "CCCNC(N)=O"),
  amino("Hcy", "homocysteine", "CC[SH:4]"),
  amino("Hse", "homoserine", "CC[OH:4]"),
  amino("Pen", "penicillamine", "C(C)(C)[SH:4]"),
  written("Hyp", "4-hydroxyproline (trans)", "[NH:1]1[C@@H](C[C@@H]([OH:4])C1)C(=O)[OH:2]", "L"),
  written("Sar", "sarcosine", "C[NH:1]CC(=O)[OH:2]"),
  written("bAla", "beta-alanine", "[NH2:1]CCC(=O)[OH:2]"),
  written("pGlu", "pyroglutamic acid", "[NH:1]1[C@@H](CCC1=O)C(=O)[OH:2]", "L"),
  amino("Phg", "phenylglycine", "c1ccccc1"),
  amino("Cha", "3-cyclohexylalanine", "CC1CCCCC1"),
  amino("1-Nal", "3-(1-naphthyl)alanine", "Cc1cccc2ccccc12", ["1Nal"]),
  amino("2-Nal", "3-(2-naphthyl)alanine", "Cc1ccc2ccccc2c1", ["2Nal"]),
  written("Pip", "pipecolic acid", "[NH:1]1[C@@H](CCCC1)C(=O)[OH:2]", "L"),
  // (its name says its hands, (3S,4S): no D or L of its own)
  written("Sta", "statine", "[NH2:1][C@@H](CC(C)C)[C@@H](O)CC(=O)[OH:2]"),
  amino("aIle", "alloisoleucine", "[C@H](C)CC"),
  amino("aThr", "allothreonine", "[C@@H]([OH:4])C"),
];

/** Each base, joined to its sugar by the N it is written from. */
const BASES = { A: "n8cnc9c(N)ncnc89", C: "n8ccc(N)nc8=O", G: "n8cnc9c(=O)[nH]c(N)nc89", U: "n8ccc(=O)[nH]c8=O", T: "n8cc(C)c(=O)[nH]c8=O" };
/** A nucleoside after its 5'-O: a ribose's, or without the 2'-O. */
const onRibose = (base: string) => `C[C@H]1O[C@@H](${base})[C@H](O)[C@@H]1[OH:3]`;
const onDeoxyribose = (base: string) => `C[C@H]1O[C@@H](${base})C[C@@H]1[OH:3]`;

const NUCLEOSIDES: { is: Residue; after5O: string; phosphates: string }[] = [
  { symbol: "Ado", letter: "A", name: "adenosine", base: BASES.A, on: onRibose, phosphates: "A" },
  { symbol: "Cyd", letter: "C", name: "cytidine", base: BASES.C, on: onRibose, phosphates: "C" },
  { symbol: "Guo", letter: "G", name: "guanosine", base: BASES.G, on: onRibose, phosphates: "G" },
  { symbol: "Urd", letter: "U", name: "uridine", base: BASES.U, on: onRibose, phosphates: "U" },
  { symbol: "dA", also: ["dAdo"], name: "2'-deoxyadenosine", base: BASES.A, on: onDeoxyribose, phosphates: "dA" },
  { symbol: "dC", also: ["dCyd"], name: "2'-deoxycytidine", base: BASES.C, on: onDeoxyribose, phosphates: "dC" },
  { symbol: "dG", also: ["dGuo"], name: "2'-deoxyguanosine", base: BASES.G, on: onDeoxyribose, phosphates: "dG" },
  { symbol: "dT", also: ["dThd"], name: "thymidine", base: BASES.T, on: onDeoxyribose, phosphates: "dT" },
].map(({ base, on, phosphates, ...n }) => ({ is: { ...n, kind: "nucleoside" as const, smiles: `[OH:1]${on(base)}` }, after5O: on(base).replace(":3", ""), phosphates }));

const NUCLEOTIDES: Residue[] = NUCLEOSIDES.flatMap(({ is, after5O, phosphates }) =>
  ["mono", "di", "tri"].map((count, k) => ({
    symbol: `${phosphates}${"MDT"[k]}P`,
    name: `${is.name} 5'-${count}phosphate`,
    kind: "nucleotide" as const,
    smiles: `${"OP(=O)(O)".repeat(k + 1)}O${after5O}`,
  })),
);

// (the three whose sugar is most often in a ring of five where it is bonded - ribose, arabinose, fructose - have no place marked: which
//  ring a group of them would be is not said by the symbol)
const SUGARS: Residue[] = [
  sugar("Glc", "glucopyranose", "D", "[OH:2]C1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"),
  sugar("Gal", "galactopyranose", "D", "[OH:2]C1O[C@H](CO)[C@H](O)[C@H](O)[C@H]1O"),
  sugar("Man", "mannopyranose", "D", "[OH:2]C1O[C@H](CO)[C@@H](O)[C@H](O)[C@@H]1O"),
  sugar("Fuc", "fucopyranose", "L", "[OH:2]C1O[C@@H](C)[C@@H](O)[C@@H](O)[C@@H]1O"),
  sugar("Rha", "rhamnopyranose", "L", "[OH:2]C1O[C@@H](C)[C@H](O)[C@@H](O)[C@H]1O"),
  sugar("Xyl", "xylopyranose", "D", "[OH:2]C1OC[C@@H](O)[C@H](O)[C@H]1O"),
  sugar("Ara", "arabinopyranose", "L", "OC1OC[C@H](O)[C@H](O)[C@H]1O"),
  sugar("Rib", "ribopyranose", "D", "OC1OC[C@@H](O)[C@@H](O)[C@H]1O"),
  sugar("Fru", "fructopyranose", "D", "OCC1(O)OC[C@@H](O)[C@@H](O)[C@@H]1O"),
  sugar("GlcN", "glucosamine (pyranose)", "D", "[OH:2]C1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1N"),
  sugar("GalN", "galactosamine (pyranose)", "D", "[OH:2]C1O[C@H](CO)[C@H](O)[C@H](O)[C@H]1N"),
  sugar("GlcNAc", "N-acetylglucosamine (pyranose)", "D", "[OH:2]C1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1NC(C)=O"),
  sugar("GalNAc", "N-acetylgalactosamine (pyranose)", "D", "[OH:2]C1O[C@H](CO)[C@H](O)[C@H](O)[C@H]1NC(C)=O"),
  sugar("GlcA", "glucuronic acid (pyranose)", "D", "[OH:2]C1O[C@H](C(=O)O)[C@@H](O)[C@H](O)[C@H]1O"),
  sugar("IdoA", "iduronic acid (pyranose)", "L", "[OH:2]C1O[C@@H](C(=O)O)[C@@H](O)[C@H](O)[C@H]1O"),
  // (its hand is its name's own: no D or L said)
  { symbol: "Neu5Ac", name: "N-acetylneuraminic acid", kind: "sugar", smiles: "[OH:2]C1(C(=O)O)C[C@H](O)[C@@H](NC(C)=O)[C@H]([C@H](O)[C@H](O)CO)O1" },
];

/** Every symbol's compound. */
export const RESIDUE_TABLE: readonly Residue[] = [...AMINO_ACIDS, ...NUCLEOSIDES.map((n) => n.is), ...NUCLEOTIDES, ...SUGARS];

/** Symbols that name one of two compounds, not saying which: the two. */
const UNSTATED: ReadonlyMap<string, [string, string]> = new Map([
  ["Asx", ["Asp", "Asn"]],
  ["Glx", ["Glu", "Gln"]],
  ["Nal", ["1-Nal", "2-Nal"]],
]);

const BY_SYMBOL = new Map(RESIDUE_TABLE.flatMap((r) => [r.symbol, ...(r.also ?? [])].map((s) => [s, r] as const)));

/** What a symbol reads as: its compound, the free one - or, with a hyphen, a group (`side`: the hyphen before it, or after). `smiles`: the compound's; a group's "*" first. */
export type ResidueRead = { residue: Residue; side?: "before" | "after"; name: string; smiles: string };

const SEEN = new Map<string, ResidueRead | null>();

/** A symbol as it is written, in its very letters: Cys, D-Ala, MeAla, -Cys, Cys-. Null for any other text, and for what cannot be - the other hand of glycine, a methyl on a nucleoside. */
export function residueRead(label: string): ResidueRead | null {
  if (!SEEN.has(label)) SEEN.set(label, readOf(label));
  return SEEN.get(label)!;
}

/** An amino acid bonded by its N, `label` (-Phe), with a group in place of the OH at its C=O: `end`, that group's SMILES, with its "*" (*OC, as -Phe-OMe says). Null for any other label. */
export const residueEnded = (label: string, end: string): ResidueRead | null => (residueRead(label)?.side === "before" ? readOf(label, end) : null);

/** What a label in a residue's very letters says: which, the hand written, whether it is the other than its own, a methyl on its N, and its hyphen. */
function saidBy(label: string): { residue: Residue; said?: "D" | "L"; mirrored: boolean; methylated: boolean; side?: "before" | "after" } | null {
  const m = /^(-?)(?:([DL])-)?(.+?)(-?)$/.exec(label);
  if (!m || (m[1] && m[4])) return null;
  // (Met is methionine, MeAla alanine with a methyl)
  const methylated = !BY_SYMBOL.has(m[3]) && m[3].startsWith("Me");
  const residue = BY_SYMBOL.get(methylated ? m[3].slice(2) : m[3]);
  if (!residue) return null;
  const said = m[2] as "D" | "L" | undefined;
  if (said && !residue.hand) return null;
  // (the other hand of pyrrolysine would leave its ring's two centres unsaid)
  if (said && said !== residue.hand && residue.symbol === "Pyl") return null;
  if (methylated && residue.kind !== "amino acid") return null;
  const side = m[1] ? "before" : m[4] ? "after" : undefined;
  return { residue, ...(said ? { said } : {}), mirrored: said != null && said !== residue.hand, methylated, ...(side ? { side } : {}) };
}

function readOf(label: string, end?: string): ResidueRead | null {
  const is = saidBy(label);
  if (!is) return null;
  const { residue, said, methylated, side } = is;
  const smiles = smilesOf(residue, is.mirrored, methylated, side, end);
  if (!smiles) return null;
  const hand = said ?? residue.hand;
  // (its other N's not meant: the methyl is on the alpha N)
  const methyl = methylated ? (/N|n/.test(residue.smiles.replace(/\[NH2?:1\]/, "")) ? "alpha-N-methyl-" : "N-methyl-") : "";
  const by = side && `, by its ${residue.kind === "amino acid" ? (side === "before" ? "N" : "C=O") : residue.kind === "nucleoside" ? (side === "before" ? "5'-O" : "3'-O") : residue.symbol === "Neu5Ac" ? "C-2" : "C-1"}`;
  return { residue, ...(side ? { side } : {}), name: `${methyl}${hand ? `${hand}-` : ""}${residue.name}${by ?? ""}`, smiles };
}

/** A residue's free compound, atom by atom, and its places (`Residue.smiles`; -1 for one it has not). */
export type ResidueAtoms = { atoms: SmilesAtomOut[]; bonds: SmilesBond[]; place: (cls: number) => number };

/** What an amino acid's symbol alone names - Ala, D-Ala, MeAla -, atom by atom, to be put in a line of them (./peptideLine). Null for any other label. */
export function residueAtoms(label: string): ResidueAtoms | null {
  const is = saidBy(label);
  return is && !is.side && is.residue.kind === "amino acid" ? atomsOf(is.residue, is.mirrored, is.methylated) : null;
}

/** The compound's SMILES, or its group's bonded at one side of it, "*" first: mirrored, a methyl put on its N, an amino acid's `end` put in place of the OH at its C=O; null where it has no such place, or no H there to lose. */
function smilesOf(r: Residue, mirrored: boolean, methyl: boolean, side?: "before" | "after", end?: string): string | null {
  const free = atomsOf(r, mirrored, methyl);
  if (!free) return null;
  const { atoms, bonds, place } = free;
  if (end) {
    const oh = r.kind === "amino acid" ? place(2) : -1;
    const g = readSmiles(end);
    const star = g.atoms.findIndex((a) => a.el === "*");
    const joins = g.bonds.find((b) => b.a1 === star || b.a2 === star);
    if (oh < 0 || !joins) return null;
    const carbonyl = bonds.flatMap((b) => (b.a1 === oh ? [b.a2] : b.a2 === oh ? [b.a1] : []))[0];
    // (the group's first atom where the OH was, the rest of it after the residue's own)
    const first = joins.a1 === star ? joins.a2 : joins.a1;
    let next = atoms.length;
    const to = g.atoms.map((_, i) => (i === star ? carbonyl : i === first ? oh : next++));
    const ends = kekuleOrders(g.atoms, g.bonds);
    g.atoms.forEach(({ el, charge, tetra }, i) => {
      if (i !== star) atoms[to[i]] = movedAtom({ el, hs: g.hydrogens[i], ...(charge ? { charge } : {}), ...(tetra ? { tetra } : {}) }, (k) => to[k]);
    });
    g.bonds.forEach((b, i) => {
      if (b !== joins) bonds.push({ ...movedBond(b, (k) => to[k]), order: ends[i] });
    });
  }
  if (!side) return smilesWritten(atoms, bonds).text;
  const leaves = side === "after" ? place(2) : -1;
  // (an OH that goes: the bond in its place, what it was on as it was)
  if (leaves >= 0) atoms[leaves] = { el: "*", hs: 0 };
  const star = leaves >= 0 ? leaves : putOn(free, place(side === "before" ? 1 : 3), "*", 0);
  return star < 0 ? null : smilesWritten(atoms, bonds, star).text;
}

/** `el` put on the atom at `at` in place of one of its H: where it stands, or -1 where there is no such atom, or no H on it to lose. */
function putOn({ atoms, bonds }: Pick<ResidueAtoms, "atoms" | "bonds">, at: number, el: string, hs: number): number {
  if (at < 0 || !atoms[at].hs) return -1;
  atoms[at] = { ...atoms[at], hs: atoms[at].hs - 1 };
  atoms.push({ el, hs });
  bonds.push({ a1: at, a2: atoms.length - 1, order: 1 });
  return atoms.length - 1;
}

/** The free compound atom by atom: mirrored, a methyl put on its N; null where its N has no H to lose. */
function atomsOf(r: Residue, mirrored: boolean, methyl: boolean): ResidueAtoms | null {
  const read = readSmiles(r.smiles);
  const orders = kekuleOrders(read.atoms, read.bonds);
  const atoms: SmilesAtomOut[] = read.atoms.map((a, i) => ({
    el: a.el,
    hs: read.hydrogens[i],
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.tetra ? { tetra: mirrored ? { ...a.tetra, volume: a.tetra.volume === 1 ? -1 : 1 } : a.tetra } : {}),
  }));
  const bonds: SmilesBond[] = read.bonds.map((b, i) => ({ ...b, order: orders[i] }));
  const place = (cls: number) => read.atoms.findIndex((a) => a.cls === cls);
  if (methyl && putOn({ atoms, bonds }, place(1), "C", 3) < 0) return null;
  return { atoms, bonds, place };
}

/** The two a symbol that does not say which of them it means may be: Asx, Asp or Asn. Null for any other. */
export const residueUnstated = (label: string): [string, string] | null => UNSTATED.get(label) ?? null;

/** The twenty amino acids of the genetic code by their one letter, as a line of letters writes them (./peptideLine). */
export const AMINO_ACID_LETTERS: Readonly<Record<string, string>> = {
  A: "Ala", R: "Arg", N: "Asn", D: "Asp", C: "Cys", Q: "Gln", E: "Glu", G: "Gly", H: "His", I: "Ile",
  L: "Leu", K: "Lys", M: "Met", F: "Phe", P: "Pro", S: "Ser", T: "Thr", W: "Trp", Y: "Tyr", V: "Val",
};

/** A nucleoside by its one letter - A, C, G, U -, which means other things first. */
export const residueByLetter = (text: string): ResidueRead | null => {
  const r = RESIDUE_TABLE.find((x) => x.letter === text);
  return r ? residueRead(r.symbol) : null;
};

/** The symbols and, for each, its letters small. */
const SPELT = new Map([...BY_SYMBOL.keys()].map((s) => [s.toLowerCase(), s]));

/** The symbol a text typed in small letters spells, whole: cys is Cys, -glcnac -GlcNAc. A letter typed as a capital stays one. Null for any other text. */
export function residueSpelt(typed: string): string | null {
  const m = /^(-?)(.*?)(-?)$/s.exec(typed)!;
  const symbol = SPELT.get(m[2].toLowerCase());
  if (!symbol || [...m[2]].some((c, i) => c !== symbol[i] && c.toUpperCase() !== symbol[i])) return null;
  const label = m[1] + symbol + m[3];
  return residueRead(label) && label;
}

/** Whether a text begins with a residue bonded by its N, in its very letters or small ones, and goes on after another hyphen: -Phe-OMe, -phe-ala. */
export const residueBegins = (text: string): boolean =>
  [...text.matchAll(/-(?=.)/g)].some(({ index }) => {
    const head = text.slice(0, index);
    return index > 0 && residueRead(residueSpelt(head) ?? head)?.side === "before";
  });

/**
 * The symbol a text in small letters spells that is written so for a group too, as meo and eto are: pro, OPr, and ado, OAd. The group
 * comes first, the residue after it; Pro and Ado are the residues. Null for any other text.
 */
export const residueAfterGroup = (typed: string): string | null => (typed === "pro" || typed === "ado" ? residueSpelt(typed) : null);

/**
 * The two ways a symbol typed where it is bonded may be meant, neither said by it: the group on either side of it - Cys is -Cys or
 * Cys- - or, for one that names one of two compounds, those - Asx, Asp or Asn. Null for any other text, and for one bonded one way only.
 */
export function residueWays(label: string): [string, string] | null {
  const unstated = UNSTATED.get(label);
  if (unstated) return unstated;
  const read = residueRead(label);
  if (!read || read.side) return null;
  const [before, after] = [`-${label}`, `${label}-`];
  return residueRead(before) && residueRead(after) ? [before, after] : null;
}
