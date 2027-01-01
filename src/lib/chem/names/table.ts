/**
 * The one table of nomenclature: what a row is, the checks on rows, and the finder built from them. A word of a name is written in
 * `table/` and nowhere else; the reader (./read) finds its words here, and a writer takes its words from the same rows. Rule numbers are
 * those of the 2013 recommendations of IUPAC (Nomenclature of Organic Chemistry).
 */
import { readSmiles } from "../smiles";

/** `preferred`: used in preferred names. `general`: allowed beside them. `read`: older forms, read and never written. */
export type Status = "preferred" | "general" | "read";

export type Kind =
  /** A basic numerical term (P-14.2.1): `value`. */
  | "numeral"
  /** What makes a numerical term one for compound groups (P-14.2.2), or such a term whole (`value`). */
  | "times"
  /** The stem of a chain's name: `value` carbon atoms. */
  | "stem"
  /** What closes a chain's stem into a ring. */
  | "ring"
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
  /** A substituent with a name of its own. */
  | "prefix"
  /** The principal characteristic group. */
  | "suffix"
  /** An acid whose hydrogen a group named before it takes: the functional class name of an ester. */
  | "ester"
  /** A word about the configuration. */
  | "stereo";

export type Row = {
  /** As written, lower case; an end left out before a vowel in round brackets (P-16.7): "an(e)". */
  word: string;
  kind: Kind;
  value?: number;
  /** A SMILES, its rings with single and double bonds; `*` is the parent's atom it is on. */
  structure?: string;
  /** The locant of each atom of `structure` but `*`, in its order; "" for one that takes no group; "*" for where the group goes that the row cannot be without. */
  locants?: readonly string[];
  /** It cannot be without a group of its own: "-oxy", "-carbonyl". */
  needs?: "a group";
  /** With "di" before it, it would be another group's name: "bis" (P-16.3.6). */
  apart?: true;
  /** A suffix that stands at the end of a chain only, or never there where the name leaves its place out (a ketone: P-64.1.1). */
  at?: "end" | "within";
  /** A numerical term that stands only inside a longer one, or never begins one (P-14.2.1.1.1). */
  joined?: "only" | "never";
  rule: string;
  status: Status;
  /** `read`: from a list or an example of the rule; `calculated`: from what the rule says. */
  source: "read" | "calculated";
};

/** A row's structure as atoms, without the parent's atom: where it is joined to it, and by what order. */
export type Fragment = {
  atoms: { el: string; charge: number; h: number; locant: string }[];
  bonds: { a: number; b: number; order: number }[];
  joins: { atom: number; order: number }[];
};

const made = new Map<Row, Fragment>();

export function fragmentOf(row: Row): Fragment {
  const known = made.get(row);
  if (known) return known;
  const s = readSmiles(row.structure ?? "");
  const place = new Map<number, number>();
  s.atoms.forEach((a, i) => a.el !== "*" && place.set(i, place.size));
  const inside = s.bonds.map((b, i) => ({ a: place.get(b.a1), b: place.get(b.a2), order: s.orders[i] }));
  const f: Fragment = {
    atoms: [...place.keys()].map((i, k) => ({ el: s.atoms[i].el, charge: s.atoms[i].charge ?? 0, h: s.hydrogens[i], locant: row.locants?.[k] ?? "" })),
    bonds: inside.flatMap((b) => (b.a != null && b.b != null ? [{ a: b.a, b: b.b, order: b.order }] : [])),
    joins: inside.flatMap((b) => (b.a == null || b.b == null ? [{ atom: (b.a ?? b.b)!, order: b.order }] : [])),
  };
  made.set(row, f);
  return f;
}

/** What is wrong with a row, or null. */
export function rowFault(row: Row): string | null {
  if (!/^P-\d+(\.\d+)*$/.test(row.rule)) return "no rule";
  if (row.word !== row.word.toLowerCase() || !/^[a-z]/.test(row.word)) return "a word not in lower case";
  if (["numeral", "stem", "unsaturated", "valence"].includes(row.kind) && !row.value) return "no value";
  const whole = ["prefix", "suffix", "ester", "parent"].includes(row.kind);
  if (!whole) return null;
  if (!row.structure) return "no structure";
  const f = fragmentOf(row);
  if (f.joins.length === 0 !== (row.kind === "parent")) return "no place to attach it";
  if (row.locants && row.locants.length !== f.atoms.length) return "locants for other atoms than it has";
  return row.needs && !row.locants?.includes("*") ? "no place for the group it needs" : null;
}

/** The ways a row's word is written: whole, and with its end left out, which only a vowel after it allows. */
export function formsOf(row: Row): { text: string; elided: boolean }[] {
  const m = /^(.*)\((\w)\)$/.exec(row.word);
  return m ? [{ text: m[1] + m[2], elided: false }, { text: m[1], elided: true }] : [{ text: row.word, elided: false }];
}

type Node = { next: Map<string, Node>; rows: { row: Row; elided: boolean }[] };
export type Found = { row: Row; end: number; elided: boolean };

/** Whether a vowel comes next in the name, its locants passed over: "butan-2-ol" (P-16.7.1 (a)). */
function beforeVowel(text: string, at: number): boolean {
  const next = /(?:-[\d,' ()]*[\d')]-)?[aeiouy]/y;
  next.lastIndex = at;
  return next.test(text);
}

/** The finder: every row whose word stands in `text` at `at`. */
export function finderOf(rows: readonly Row[]): (text: string, at: number) => Found[] {
  const root: Node = { next: new Map(), rows: [] };
  for (const row of rows)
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
