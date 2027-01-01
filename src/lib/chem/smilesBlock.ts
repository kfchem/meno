/**
 * The block between bars that may follow a SMILES after a space, `C[C@H](F)Cl |&1:1|`: what a SMILES has no mark for, said of its atoms
 * by their places in it, the first 0. Its form is the published one ("ChemAxon Extended SMILES and SMARTS", docs.chemaxon.com, the
 * sections named below): features one after another with commas between. Read are its AND, OR and absolute groups, its radicals, and the
 * labels of its open atoms (`*`), an R group's number among them. Whatever else it says is named (`unheld`), so that it can be said: never
 * dropped with no word. What it says of an atom the SMILES does not have, or in no form of the page's, is a fault of the text, with its place.
 * Written are the AND and OR groups and the numbers of R groups, and those alone (`blockWritten`).
 */
import type { StereoGroup } from "./molecule";
import { SmilesError, character } from "./smilesError";

/** Where a block stands in a text: its first bar, and past its last. */
export type BlockPlace = { at: number; end: number };

/**
 * A radical as the block names one (*Radicals*, `^1:` to `^7:`): monovalent; divalent, a divalent singlet, a divalent triplet; trivalent,
 * its doublet, its quartet.
 */
export type BlockRadical = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** What a block says: each atom's group, radical and label, by its place in the SMILES; whether it says its configuration is relative (`r`); which parts, by their places among those between the dots, are one compound (`f:`, of a reaction alone: `readBlock`'s `parts`); and what Meno does not hold of it, each named in a few words, once. */
export type SmilesBlock = { groups: Map<number, StereoGroup>; radicals: Map<number, BlockRadical>; labels: Map<number, string>; relative: boolean; compounds: number[][]; unheld: string[] };

/** What a feature starts with: labels, coordinates, a radical, a stereo group, or its own letters and a colon; an "r" may stand alone. */
const FEATURE = /^(?:\$|\(|\^\d|[&o]\d*:|[A-Za-z@]+:|LOG=|r[,|])/;
const isSpace = (c: string | undefined): boolean => c === " " || c === "\t" || c === "\n" || c === "\r";

/** The end of the SMILES in `text`: past any spaces at its start, up to the first space after it. */
function wordEnd(text: string): number {
  let i = 0;
  while (isSpace(text[i])) i++;
  while (i < text.length && !isSpace(text[i])) i++;
  return i;
}

/**
 * Where the block after the SMILES in `text` stands, on its line: a bar with one of the page's features straight after it (a bar and a
 * space, as between a table's columns, begins none), up to the next bar - a bar in a label is written as its number. Null where there
 * is none; `end` past the text's length where it is not closed.
 */
export function blockPlace(text: string): BlockPlace | null {
  let at = wordEnd(text);
  while (text[at] === " " || text[at] === "\t") at++;
  if (text[at] !== "|" || !FEATURE.test(text.slice(at + 1, at + 40))) return null;
  const close = text.slice(at + 1).search(/[|\r\n]/);
  return { at, end: close < 0 || text[at + 1 + close] !== "|" ? text.length + 1 : at + close + 2 };
}

/** The SMILES in `text`, without spaces before it, the block after it, where there is a whole one, and what follows both. */
export function withBlock(text: string): { smiles: string; block?: string; rest: string } {
  const place = blockPlace(text);
  const whole = place && place.end <= text.length ? place : null;
  const end = wordEnd(text);
  return { smiles: text.slice(0, end).trimStart(), ...(whole ? { block: text.slice(whole.at, whole.end) } : {}), rest: text.slice(whole ? whole.end : end) };
}

const RING_SIDES = "ring double bonds' cis or trans";
const LAYOUT = "layout";
const DATA = "data";
const LABELS = "labels of some atoms";

/** What each feature Meno does not hold is, in the words of a sentence, by the letters it starts with. */
const UNHELD: readonly (readonly [RegExp, string])[] = [
  [/^(wU|wD)$/, LAYOUT],
  [/^w$/, "wavy bonds"],
  [/^C$/, "bonds lent to a metal"],
  [/^H$/, "hydrogen bonds"],
  [/^m$/, "bonds to the middle of several atoms"],
  [/^(Sg|SgH)$/, "repeat units' brackets"],
  [/^(SgD|atomProp)$/, DATA],
  [/^f$/, "grouping of parts"],
  [/^(RG|LOG|LO|AP_\d)$/, "R groups' own structures"],
  [/^(LN|rb|s|u)$/, "search conditions"],
  [/^(LP|lp)$/, "lone pairs"],
  [/^(THB|TLB|TEB|@|@@)$/, "sides of its groups"],
];

/** The labels between two `$`, a semicolon between them, each character written as its number, `&#59;`, put back. */
function labelsIn(inside: string): string[] {
  const labels = [""];
  for (const [piece, code] of inside.matchAll(/&#(\d{1,5});|;|[^;&]+|&/g)) {
    if (piece === ";") labels.push("");
    else labels[labels.length - 1] += code ? String.fromCharCode(Number(code)) : piece;
  }
  return labels;
}

/** Where the feature that starts at `from` ends: the comma before the next one's start, outside any parentheses or braces, or `end`. */
function featureEnd(text: string, from: number, end: number): number {
  let depth = 0;
  for (let i = from; i < end; i++) {
    if (text[i] === "(" || text[i] === "{") depth++;
    else if (text[i] === ")" || text[i] === "}") depth--;
    else if (text[i] === "," && depth <= 0 && FEATURE.test(text.slice(i + 1, i + 40))) return i;
  }
  return end;
}

/**
 * What the block of `text` at `place` says of the atoms of its SMILES, `atoms` of them; `open`, whether an atom is a `*`, which alone
 * takes a label, and `ringsCis`, whether every double bond of a ring is in one of seven atoms or fewer, where it can only be cis.
 * `parts`: of a reaction, how many parts it has between its dots, which `f:0.1,2.3` puts together as compounds (*Fragment grouping*),
 * counted from 0 through the whole text as the atoms are; of a structure alone none, and what `f:` says is named as not held.
 */
export function readBlock(text: string, place: BlockPlace, atoms: number, open: (atom: number) => boolean, ringsCis: () => boolean, parts?: number): SmilesBlock {
  const out: SmilesBlock = { groups: new Map(), radicals: new Map(), labels: new Map(), relative: false, compounds: [], unheld: [] };
  const fault = (why: string, at: number, length: number) => new SmilesError("block", why, { at, length });
  if (place.end > text.length) throw fault(`the | at ${character(place.at)} is not closed by another`, place.at, 1);
  const counted = `${atoms} atom${atoms === 1 ? "" : "s"}`;
  const unheld = (what: string) => void (out.unheld.includes(what) || out.unheld.push(what));
  const end = place.end - 1;
  /** The atoms listed from `from` to `to`, commas between them. */
  const listed = (from: number, to: number): number[] => {
    if (!/^\d+(,\d+)*,?$/.test(text.slice(from, to))) throw fault(`between its bars, at ${character(from)}, atoms are listed by their numbers: &1:0,2`, from, Math.max(1, to - from));
    return text.slice(from, to).split(",").filter(Boolean).map((n) => {
      if (Number(n) >= atoms) throw fault(`between its bars it names atom ${n}, counted from 0, and it has ${counted}`, from, to - from);
      return Number(n);
    });
  };
  for (let i = place.at + 1; i < end; ) {
    if (text[i] === ",") {
      i++;
      continue;
    }
    if (text[i] === "$") {
      const close = text.indexOf("$", i + 1);
      if (close < 0 || close >= end) throw fault(`the $ at ${character(i)} is not closed by another`, i, 1);
      const inside = text.slice(i + 1, close);
      // (values beside the atoms, `_AV:`, are none of their labels)
      if (inside.startsWith("_AV:")) unheld(DATA);
      else {
        const labels = labelsIn(inside);
        if (labels.length > atoms) throw fault(`between its bars it labels ${labels.length} atoms, and it has ${counted}`, i, close + 1 - i);
        labels.forEach((given, atom) => {
          const label = given.trim();
          if (!label || label === "star_e") return;
          const numbered = /^_R(\d{1,3})$/.exec(label);
          if (open(atom) && numbered) out.labels.set(atom, `R${Number(numbered[1])}`);
          // (an attachment point, a query's "any halogen", a polymer's bead - and a name beside an atom that is an element)
          else if (!open(atom) || /^_|_[pe]$/.test(label) || label.length > 40) unheld(LABELS);
          else out.labels.set(atom, label);
        });
      }
      i = close + 1;
      continue;
    }
    const to = featureEnd(text, i, end);
    const feature = text.slice(i, to);
    const radical = /^\^([1-7]):/.exec(feature);
    const group = /^(?:([&o])(\d{0,4})|a):/.exec(feature);
    const letters = /^([A-Za-z@]+(?:_\d)?)[:=]/.exec(feature)?.[1];
    if (feature.startsWith("(")) unheld(LAYOUT);
    else if (feature === "r" || letters === "r") out.relative = true;
    else if (radical) for (const atom of listed(i + radical[0].length, to)) out.radicals.set(atom, Number(radical[1]) as BlockRadical);
    else if (group) {
      for (const atom of listed(i + group[0].length, to)) {
        if (out.groups.has(atom)) throw fault(`between its bars it puts atom ${atom}, counted from 0, in two stereo groups`, i, to - i);
        out.groups.set(atom, group[1] ? { kind: group[1] === "&" ? "and" : "or", n: Number(group[2] || 1) } : { kind: "abs" });
      }
    } else if (letters === "f" && parts != null) {
      const from = i + 2;
      if (!/^\d+(\.\d+)*(,\d+(\.\d+)*)*,?$/.test(text.slice(from, to))) throw fault(`between its bars, at ${character(from)}, the parts of one compound are listed with dots between them: f:0.1,2.3`, from, Math.max(1, to - from));
      const had = new Set<number>(out.compounds.flat());
      for (const together of text.slice(from, to).split(",").filter(Boolean)) {
        const of = together.split(".").map(Number);
        for (const part of of) {
          if (part >= parts) throw fault(`between its bars it names part ${part}, counted from 0, and it has ${parts}`, i, to - i);
          if (had.has(part)) throw fault(`between its bars it puts part ${part}, counted from 0, in two compounds`, i, to - i);
          had.add(part);
        }
        out.compounds.push(of);
      }
    } else if (letters === "c" || letters === "t" || letters === "ctu") {
      // (a double bond in a ring of up to seven is cis however it is written)
      if (!ringsCis()) unheld(RING_SIDES);
    } else if (letters) unheld(UNHELD.find(([of]) => of.test(letters))?.[1] ?? `part "${letters}"`);
    else throw fault(`what is between its bars at ${character(i)} is not read`, i, Math.max(1, to - i));
    i = to;
  }
  return out;
}

/** "a", "a and b", "a, b and c". */
const inWords = (words: readonly string[]): string => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

/** What a block says that the drawing does not hold (`unheld`), in one sentence; null where it holds all. */
export const unheldSaid = (unheld: readonly string[]): string | null => (unheld.length ? `Not drawn, of what the text says between its bars: ${inWords(unheld.map((x) => `the ${x}`))}.` : null);

/**
 * The block a SMILES of `count` atoms is written with, atoms by their places in its text: its AND and OR groups (`groups`), and the
 * numbers of its R groups (`rs`, R1's 1) - "" where it has neither, so that any other structure's text has no block. Groups of a kind are
 * numbered from 1 by their first atoms: what they were called is not the structure's.
 */
export function blockWritten(count: number, { groups = [], rs = new Map() }: { groups?: readonly { kind: "and" | "or"; atoms: readonly number[] }[]; rs?: ReadonlyMap<number, number> }): string {
  const sorted = groups.filter((g) => g.atoms.length).map((g) => ({ kind: g.kind, atoms: [...g.atoms].sort((p, q) => p - q) })).sort((p, q) => p.atoms[0] - q.atoms[0]);
  const said = (["and", "or"] as const).flatMap((kind) => sorted.filter((g) => g.kind === kind).map((g, k) => `${kind === "and" ? "&" : "o"}${k + 1}:${g.atoms.join(",")}`));
  const labels = rs.size ? [`$${Array.from({ length: count }, (_, i) => (rs.has(i) ? `_R${rs.get(i)}` : "")).join(";")}$`] : [];
  return said.length || labels.length ? `|${[...labels, ...said].join(",")}|` : "";
}
