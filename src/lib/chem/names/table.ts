/**
 * The one table of nomenclature: what a row is, the checks on rows, and the finder built from them. A word of a name is written in
 * `table/` and nowhere else; the reader (./read) finds its words here, and a writer takes its words from the same rows. Rule numbers are
 * those of the 2013 recommendations of IUPAC (Nomenclature of Organic Chemistry).
 */
import { fusedNumberings } from "../perception/locants";
import { LOCANT_PARENTS, skeletonOf } from "../perception/locantParents";
import { readSmiles, type Configuration } from "../smiles";

/** `preferred`: used in preferred names. `general`: allowed beside them. `read`: older forms, read and never written. */
export type Status = "preferred" | "general" | "read";

export type Kind =
  /** The word of a steroid's parent, before its ending (P-101.2). */
  | "stereoparent"
  /** A basic numerical term (P-14.2.1): `value`. */
  | "numeral"
  /** What makes a numerical term one for compound groups (P-14.2.2), or such a term whole (`value`). */
  | "times"
  /** The stem of the hydride of an atom that is not carbon, where a number before it makes a chain of them (P-21.2.2). */
  | "atom stem"
  /** The stem of a chain's name: `value` carbon atoms. */
  | "stem"
  /** What closes a chain's stem into a ring. */
  | "ring"
  /** What says a bridged skeleton, its descriptor after it: `value` rings (P-23.2). */
  | "cage"
  /** A bridged or branched skeleton with a name of its own and its own numbers, without its ending: `structure`, its `locants` from 1 on. */
  | "skeleton"
  /** The vowel put between a stem and a multiplied ending (P-16.8.2). */
  | "joiner"
  /** The ending of a saturated parent. */
  | "saturated"
  /** The ending of a double or triple bond: `value` is its order. */
  | "unsaturated"
  /** A free valence: `value` is its order; with a `structure`, what stands between the parent and the place it is attached by. */
  | "valence"
  /** A parent with a name of its own. */
  | "parent"
  /** A parent whose name holds its characteristic group (P-34): it takes no suffix. With `ester`, an acid whose hydrogen the groups named before it take. */
  | "functional"
  /** An atom in a ring or chain in place of carbon: `value` is its bonding number. */
  | "atom"
  /** How many like rings are joined in a row: `value` (P-28.2.1, P-28.3.1). */
  | "assembly"
  /** The ending of a ring with such atoms: `value` is its size. */
  | "heteroring"
  /** Hydrogen added to a ring's double bonds, by twos (P-31.2.2). */
  | "hydrogenation"
  /** What makes an acid's name its acyl group's (P-65.1.7.4.1). */
  | "acyl"
  /** A functional class name that stands last (P-15.2). */
  | "class"
  /** The hydrogen an acid keeps in an ester of its other groups. */
  | "acid hydrogen"
  /** A substituent with a name of its own. */
  | "prefix"
  /** What joins like parents, its free valences two or more (P-15.3.1.2). */
  | "centre"
  /** The principal characteristic group. */
  | "suffix"
  /** An acid whose hydrogen a group named before it takes: the functional class name of an ester. */
  | "ester"
  /** An ion of a salt that is not organic, and an acid of a halogen named after its base (P-77.1). */
  | "salt"
  | "hydrohalide"
  /** The ending of an ion: with a `structure` its group, without one a hydron put on the parent. */
  | "ion"
  /** What is made from the compound named before it, a word of its own: an oxime, an anhydride. */
  | "derivative"
  /** A word about the configuration. */
  | "stereo";

export type Row = {
  /** As written, lower case; an end left out before a vowel in round brackets (P-16.7): "an(e)". */
  word: string;
  kind: Kind;
  value?: number;
  /** The entry of perception/classSkeletons a stereoparent is, and what its name has after the ending: "olide". */
  stereoparent?: string;
  /** Of a bicyclic lactam's word: the place its double bond is from, and the one that has carbon for the parent's own element. */
  lactam?: { double?: string; carba?: string };
  /** Of a stereoparent: the place of its acid's carbon where the name gives none. */
  acidAt?: string;
  tail?: string;
  /** A SMILES, its rings with single and double bonds; `*` is the parent's atom it is on. */
  structure?: string;
  /** Structures by what stands before the word: "1,2-" or "o-". */
  isomers?: Readonly<Record<string, string>>;
  /** `isomers` are very many, and worked out when they are first asked for: no list is made of them all. */
  late?: true;
  /** A ring with as many double bonds as it can have: they are set anew for the hydrogen its name gives (P-14.7, P-31.2.2). */
  mancude?: true;
  /**
   * Rings fused together: `structure`, or the entry `skeleton` of perception/locantParents, (an entry's name too where it has isomers) is the bare skeleton, and its locants are those
   * perception/locants gives it. With `isomers`, `structure` is the one meant where the name does not say.
   */
  fused?: true;
  skeleton?: string;
  /** Where its hydrogen is when the name does not say (P-14.7.1). */
  hydrogen?: string;
  /** The hydrogen its word says by itself, beyond what a ring's double bonds ask for: that of the two carbons of chlorin. */
  holds?: readonly string[];
  /** The atoms of its bridges that have no double bond (P-25.4.2). */
  bridge?: readonly string[];
  /** The places held by "epoxy" alone, which is on no atom with a double bond (P-31.2.2). */
  epoxy?: readonly string[];
  /** The nitrogens that hold hydrogen where the name does not say, each way there is, the one meant first before the others. */
  tautomers?: readonly (readonly string[])[];
  /** It is a group, attached by the place that stands before it: "2-pyridyl". */
  attached?: true;
  /** A word for rings that share single atoms only (P-24.2). */
  spiro?: true;
  ester?: true;
  /** What the class name of an ester means with fewer groups than its acid has places for, where it is used so. */
  fewer?: readonly string[];
  /** The same acid with S in another of its places: the letter in the name says which of them is meant, and without one both are. */
  swapped?: readonly { structure: string; locants?: readonly string[] }[];
  /** Another compound the same word is used for, without places: read after the first. */
  other?: string;
  /** Two rings that face each other, each by the places a turn about its own axis puts on one another in reverse: groups on both make two compounds. */
  facing?: readonly (readonly string[])[];
  /** An amino acid by its own name: `structure` is its L form (P-103.1.3.1), and a group without a place may be on its N too. */
  amino?: true;
  /** The hands of `structure` are kept in space whatever is put on it, and go where a centre is none: "sn-glycerol". */
  spatial?: true;
  /** A group held by its carbon, right before the word, is on the oxygens of its phosphorus acid first: "diethylphosphonoacetate". */
  onAcid?: true;
  /** One group wherever its word stands, never the two its parts would name: "chloroformyl". */
  united?: true;
  /** Read with "L-" or "D-" before it only. */
  handed?: true;
  /** The same compound with a hydrogen on another atom, for a group at the place that only this form has: its structure, its atoms in the row's order. */
  moved?: { at: string; structure: string; locants: readonly string[] };
  /** It is, or makes of its parent, an ion: read in a salt only. */
  ion?: "cation" | "anion";
  /** Other locants an atom is given: each with the one it stands for. */
  also?: Readonly<Record<string, string>>;
  /** Another numbering the same word is used with: a name is read by both. */
  otherLocants?: readonly string[];
  /** The place by which a group of this ring is held in general use where its name gives none: 1 of imidazolyl, 4 of morpholinyl, 3 of indolyl. The others come after it. */
  heldBy?: string;
  /** The form the word means with no group at the place `unless`, where hydrogen can be on one of two atoms. */
  alone?: { unless: string; structure: string; locants: readonly string[] };
  /** ... and what `also` is there. */
  otherAlso?: Readonly<Record<string, string>>;
  /** The configuration the word itself says: "2E". */
  marks?: string;
  /** `marks` hold only where the name does not say another at their place: "lycopene" is all-trans, and "(13Z)-lycopene" is not; "(Z)-fumaric acid" is nothing. */
  marksYield?: true;
  /** A double bond with two groups alike at an end of the word's own compound, which a group on one of them tells apart: the chain's four atoms by their places, and how they stand. */
  across?: readonly { chain: readonly [string, string, string, string]; cis: boolean }[];
  /** The configuration by a word right before its own, where it is settled which that is: by the sign of "(-)-" and "l-" (./table/naturalNames SIGNS), or by the word itself, "9-cis-". */
  hands?: Readonly<Record<string, string>>;
  /** Of a group: what stands after it in the compounds whose own sign is known to go with these hands. Before any other whole name a sign is that compound's, not the alcohol's, and says nothing. */
  signedWith?: readonly string[];
  /**
   * The configuration within the molecule belongs to the word, and the hand does not: "epicatechin" is cis and "catechin" trans, of two mirror images
   * each. The one that is met in nature is given; the word alone is that one and then the other.
   */
  related?: string;
  /** What the rules let be put on it: nothing, or the groups of P-15.1.8.2.2 only. Read all the same where its atoms have locants; for writing. */
  substitution?: "none" | "listed";
  /** Of a ring's ending: saturated; the nitrogen it asks for; the atoms one of which is named last. Of a skeleton: the last atom of its ring, whose double bond goes back to 1. */
  full?: true;
  nitrogen?: "alone" | "not alone" | "none" | "some";
  last?: readonly string[];
  /** The locant of each atom of `structure` but `*`, in its order; "" for one that takes no group; "*" for where the group goes that the row cannot be without. */
  locants?: readonly string[];
  /** It cannot be without a group of its own: "-oxy", "-carbonyl". */
  needs?: "a group";
  /** With "di" before it, it would be another group's name: "bis" (P-16.3.6). */
  apart?: true;
  /** An ending read only with this number before it: "di" of "dicarbothioic S,S-acid", a letter for each. */
  only?: number;
  /** In brackets after its parent though there is one of it: its own number, "di" of "dithioic", would be that of the groups (P-13.2.2.2, P-16.3.5 (b)). */
  enclosed?: true;
  /** A suffix that stands at the end of a chain only, or never there where the name leaves its place out (a ketone: P-64.1.1). */
  at?: "end" | "within";
  /** A suffix that is a chain with its group, put on a ring only (P-15.6). */
  onRing?: true;
  /** The letters of a group that protects nitrogen, read on an amino acid only. */
  onAmino?: true;
  /** An acyl group of an acid that keeps its name (P-65.1.7.2, P-65.1.7.3.1). */
  acyl?: true;
  /** A word in use that begins with an acyl word and is a parent of its own: a group before it is on it, not on the acyl word alone. */
  begins?: true;
  /** A numerical term that stands only inside a longer one, or never begins one (P-14.2.1.1.1). */
  joined?: "only" | "never";
  /** How many groups it has to have on it, its free valence not counted: "phosphoryl" two, "tin hydride" three. */
  filled?: number;
  rule: string;
  status: Status;
  /** `read`: from a list or an example of the rule; `calculated`: from what the rule says. */
  source: "read" | "calculated";
};

/** A row's structure as atoms, without the parent's atom: where it is joined to it, and by what order. */
export type Fragment = {
  atoms: { el: string; charge: number; h: number; isotope?: number; locant: string }[];
  bonds: { a: number; b: number; order: number }[];
  joins: { atom: number; order: number }[];
  /** The centres of an amino acid in its L form, or of a word whose hands are kept in space. */
  centres?: ({ atom: number } & Configuration)[];
};

const made = new WeakMap<Row, Map<string, Fragment>>();

export function fragmentOf(row: Row, structure = row.structure ?? ""): Fragment {
  if (!made.has(row)) made.set(row, new Map());
  const known = made.get(row)!.get(structure);
  if (known) return known;
  if (row.fused) {
    const f = fusedFragment(row, structure);
    made.get(row)!.set(structure, f);
    return f;
  }
  const s = readSmiles(structure);
  const place = new Map<number, number>();
  s.atoms.forEach((a, i) => a.el !== "*" && place.set(i, place.size));
  const inside = s.bonds.map((b, i) => ({ a: place.get(b.a1), b: place.get(b.a2), order: s.orders[i] }));
  const f: Fragment = {
    atoms: [...place.keys()].map((i, k) => ({ el: s.atoms[i].el, charge: s.atoms[i].charge ?? 0, h: s.hydrogens[i], ...(s.atoms[i].isotope ? { isotope: s.atoms[i].isotope } : {}), locant: row.locants?.[k] ?? "" })),
    bonds: inside.flatMap((b) => (b.a != null && b.b != null ? [{ a: b.a, b: b.b, order: b.order }] : [])),
    joins: inside.flatMap((b) => (b.a == null || b.b == null ? [{ atom: (b.a ?? b.b)!, order: b.order }] : [])),
    ...(row.amino || row.spatial ? { centres: s.atoms.flatMap((a, i) => (a.tetra ? [{ atom: i, ...a.tetra }] : [])) } : {}),
  };
  made.get(row)!.set(structure, f);
  return f;
}

/** A row for rings put together by a name that says of what (./fusion, ./spiroFused): `word` is that name, and the skeleton is given. */
export function rowOfFusion(word: string, skeleton: Fragment, more: Partial<Row> = {}): Row {
  const row: Row = { word, kind: "parent", mancude: true, fused: true, structure: word, rule: "P-25.3.1.3", status: "general", source: "calculated", ...more };
  made.set(row, new Map([[word, skeleton]]));
  return row;
}

/** A fused system's skeleton with its atoms in the order of their locants. */
function fusedFragment(row: Row, structure: string): Fragment {
  const entry = LOCANT_PARENTS.find((e) => e.name === (row.skeleton ?? structure));
  const read = entry ? null : readSmiles(structure);
  const { els, bonds } = entry ? skeletonOf(entry) : { els: read!.atoms.map((a) => a.el), bonds: read!.bonds.map((b) => ({ a: b.a1, b: b.a2 })) };
  if (row.locants) return { atoms: els.map((el, i) => ({ el, charge: 0, h: 0, locant: row.locants![i] })), bonds: bonds.map((b) => ({ ...b, order: 1 })), joins: [] };
  const way = fusedNumberings({ atoms: els.map((el) => ({ el })), bonds: bonds.map((b) => ({ ...b, order: 1 })) }, true)?.[0];
  if (!way) throw new Error(`${row.word}: a fused system without a numbering`);
  const at = (i: number) => way.atoms.indexOf(i);
  return { atoms: way.atoms.map((i, k) => ({ el: els[i], charge: 0, h: 0, locant: way.locants[k] })), bonds: bonds.map((b) => ({ a: at(b.a), b: at(b.b), order: 1 })), joins: [] };
}

/** The structures a row's word can be: one, or its isomers, each once. */
export const structuresOf = (row: Row): string[] => (row.isomers ? [...new Set(Object.values(row.isomers))] : row.structure || row.skeleton ? [row.structure ?? ""] : []);

/** What is wrong with a row, or null. */
export function rowFault(row: Row): string | null {
  if (!/^P-\d+(\.\d+)*$/.test(row.rule)) return "no rule";
  if (row.word !== row.word.toLowerCase() || !/^((\d+,)*\d+['h]?-|\(\d(\.\d)*\))?[a-z\u03b1-\u03bb]|^\([a-z]+\)|^\([+\-\u00b1]\)-$/.test(row.word)) return "a word not in lower case";
  if (["numeral", "stem", "unsaturated", "valence", "atom", "assembly", "cage", "heteroring"].includes(row.kind) && !row.value) return "no value";
  if (row.kind === "centre") return structuresOf(row).some((s) => fragmentOf(row, s).joins.length < 2) || !structuresOf(row).length ? "no two places to join" : null;
  const whole = ["prefix", "suffix", "ester", "parent", "functional", "acyl", "class"].includes(row.kind);
  if (!whole) return null;
  // (made by one rule, each from its word: read and written in largeStructures.test.ts)
  if (row.late) return null;
  const all = structuresOf(row);
  if (!all.length) return "no structure";
  for (const f of all.map((s) => fragmentOf(row, s))) {
    if (f.joins.length === 0 !== ["parent", "functional"].includes(row.kind)) return "no place to attach it";
    if (row.locants && row.locants.length !== f.atoms.length) return "locants for other atoms than it has";
  }
  return row.needs && !row.locants?.includes("*") ? "no place for the group it needs" : null;
}

/** The ways a row's word is written: whole, and with its end left out, which only a vowel after it allows. */
export function formsOf(row: Row): { text: string; elided: boolean }[] {
  // (an "e" or an "a": "copper(i)" ends with its oxidation number)
  const m = /^(.*)\(([ae])\)$/.exec(row.word);
  return m ? [{ text: m[1] + m[2], elided: false }, { text: m[1], elided: true }] : [{ text: row.word, elided: false }];
}

type Node = { next: Map<string, Node>; rows: { row: Row; elided: boolean }[] };
export type Found = { row: Row; end: number; elided: boolean };

/** Whether a vowel comes next in the name, its locants and the brackets of joined rings passed over: "butan-2-ol" (P-16.7.1 (a)), "ethan(2H)ol" (P-82.2.1), "[1,1'-bi(cyclohexan)]-1-ol". */
export function beforeVowel(text: string, at: number): boolean {
  const next = /\)*(?:-\d(?:[\d,'^ ()a-h\u03b1\u03b2\u03be]|-?(?:alpha|beta|xi))*-)?(?:\(\d+[a-z]{1,2}\d*(?:,\d+[a-z]{1,2}\d*)*\))?[aeiouy]/y;
  next.lastIndex = at;
  return next.test(text);
}

/** The finder: every row whose word stands in `text` at `at`. */
export function finderOf(rows: readonly Row[]): (text: string, at: number) => Found[] {
  const root: Node = { next: new Map(), rows: [] };
  for (const row of rows.flatMap((r) => [r, ...(r.fewer ?? []).map((structure): Row => ({ ...r, structure, fewer: undefined })), ...(r.swapped ?? []).map((s): Row => ({ ...r, ...s, swapped: undefined })), ...(r.other ? [{ ...r, structure: r.other, other: undefined, locants: undefined }] : [])]))
    for (const { text, elided } of formsOf(row)) {
      let n = root;
      for (const c of text) {
        let to = n.next.get(c);
        if (!to) n.next.set(c, (to = { next: new Map(), rows: [] }));
        n = to;
      }
      n.rows.push({ row, elided });
    }
  return (text, at) => {
    const found: Found[] = [];
    for (let n: Node | undefined = root, i = at; n; n = n.next.get(text[i++]))
      for (const { row, elided } of n.rows) if (!elided || beforeVowel(text, i)) found.push({ row, end: i, elided });
    return found;
  };
}
