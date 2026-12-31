/**
 * A SMARTS read: the pattern of a part of a structure, its atoms and bonds each a test. Read from the language's own published manual
 * alone (Daylight Theory Manual, chapter 4, *SMARTS - A Language for Describing Molecular Patterns*), with OpenSMILES for what the two
 * share: branches, ring closures, dots, stereo marks. Every atom and bond test of its two tables, `!`, `&`, `,` and `;` in their order,
 * recursion, the grouping of components, and the two forms of an atom map. What it says of a structure is ./smarts's.
 *
 * A text that is no SMARTS is refused with one fault: its code, its place, and why in a sentence (`SmartsError`). Refused too, and
 * never read as something else (docs/FILE-IO.md, *SMARTS*):
 * - an extension of the language by some program or other - `^2`, `{2-4}`, `z` - which means nothing in the manual;
 * - a mass number written after its element, `[Cr6]`: by the grammar it is chromium of mass 6, and meant is a carbon in a ring of six;
 * - a stereo mark with too few atoms written round it to say a hand;
 * - `>`: the pattern of a reaction.
 *
 * `H` is the element hydrogen only where the bracket is a hydrogen as a SMILES writes one - `[H]`, `[2H]`, `[H+]`, `[H:1]` - and
 * everywhere else a count, `[H1]`, `[*H]`, `[!H]`, `[H,Cl]`; in a longer test the element is written `#1`. A symbol of two letters is
 * read before two tests of one: `[Rh]` is rhodium and `[R&h]` a ring atom with a hydrogen.
 */
import { elementOf } from "./elements";
import { character, type Place } from "./smilesError";
import { CLASS_NUMBERS, type StereoClass } from "./smilesText";
import { endedOnce } from "./smilesWhy";

/** Every fault a SMARTS is refused for, one code each. */
export type SmartsErrorCode =
  | "empty"
  | "too-long"
  | "too-deep"
  | "bracket-open"
  | "bracket-close"
  | "bracket-empty"
  | "needs-brackets"
  | "not-a-test"
  | "number-missing"
  | "mass-after"
  | "map-only"
  | "operator-nothing"
  | "inside-open"
  | "inside-empty"
  | "mark-unknown"
  | "mark-count"
  | "branch-open"
  | "branch-close"
  | "branch-empty"
  | "branch-first"
  | "group-after"
  | "bond-before-branch"
  | "bond-nothing"
  | "bond-lent"
  | "dot-nothing"
  | "ring-open"
  | "ring-first"
  | "ring-self"
  | "ring-twice"
  | "ring-bonds-differ"
  | "ring-percent"
  | "space"
  | "reaction";

/** A SMARTS not read: one fault, its code, its place, and why in words (`message`, with no opening). */
export class SmartsError extends Error {
  readonly code: SmartsErrorCode;
  readonly at: number;
  readonly length: number;
  constructor(code: SmartsErrorCode, why: string, place: Place) {
    super(why);
    this.name = "SmartsError";
    this.code = code;
    this.at = place.at;
    this.length = place.length;
  }
}

/** A SMARTS not read, said whole, with where: "This SMARTS could not be read: a [ is not closed. (character 3)". */
export function smartsErrorSaid(e: unknown): string {
  if (e instanceof SmartsError) return `This SMARTS could not be read: ${endedOnce(e.message)}${e.code === "empty" ? "" : ` (${character(e.at)})`}`;
  return e instanceof Error ? e.message : String(e);
}

/** The tests that count, `D`, `H`, `h`, `X`, `v`, `R`, `r` and `x`. */
type Count = "degree" | "hydrogens" | "implicit" | "connections" | "valence" | "rings" | "ringSize" | "ringBonds";
/** What an atom is asked. A number not written is null where the manual gives "at least one" or "any ring", and 1 where it gives "exactly one". */
export type AtomTest =
  | { is: "any" | "aromatic" | "aliphatic" }
  /** Its atomic number, and whether it is aromatic where that is asked too: `C` false, `c` true, `#6` neither. */
  | { is: "element"; number: number; aromatic?: boolean }
  | { is: "mass" | "charge"; n: number }
  | { is: Count; n: number | null }
  /** Its hand or its arrangement; `unstated`, one not stated does too (`?`). */
  | { is: "mark"; class: StereoClass; number: number; unstated: boolean }
  /** `$(...)`: the atom is the first of this pattern. */
  | { is: "inside"; pattern: Smarts };

/** What a bond is asked. `up` and `down` are `/` and `\`, from its atom `a` to its atom `b`. */
export type BondTest = { is: "single" | "double" | "triple" | "quadruple" | "aromatic" | "any" | "ring" } | { is: "up" | "down"; unstated: boolean };

/** Tests joined: all of (`;`) one of (`,`) all of (`&`) tests, each as it is or not (`!`). */
export type Tests<T> = readonly (readonly (readonly { not: boolean; test: T }[])[])[];

export type SmartsAtom = Place & {
  tests: Tests<AtomTest>;
  /** Its neighbours in the order a stereo mark reads them: the atom before it, its ring closures as their digits come, the atoms after it. */
  around: number[];
  /** Written first: no atom before it. */
  first: boolean;
  /** Its component group, where it is in one: atoms of one group lie in one molecule, of two groups in two. */
  group?: number;
  /** Its map number, and whether an unmapped atom does too (`:?1`): kept, and no condition on a structure that is no reaction. */
  map?: { n: number; unmapped: boolean };
};
export type SmartsBond = Place & { a: number; b: number; tests: Tests<BondTest> };
export type Smarts = { text: string; atoms: SmartsAtom[]; bonds: SmartsBond[] };

/** The longest SMARTS read, in characters. */
export const MOST_PATTERN = 10_000;
/** How many patterns deep one inside another is read. */
export const MOST_DEEP = 30;

/** The elements written without brackets, two letters first. */
const PLAIN = ["Cl", "Br", "B", "C", "N", "O", "P", "S", "F", "I"];
/** The aromatic symbols, two letters first: `te` is Meno's own addition, as in a SMILES. */
const AROMATIC_SYMBOLS = ["se", "as", "te", "b", "c", "n", "o", "p", "s"];
const BOND_SIGNS: Record<string, Exclude<BondTest["is"], "up" | "down">> = { "-": "single", "=": "double", "#": "triple", $: "quadruple", ":": "aromatic", "~": "any", "@": "ring" };
/** The tests of one letter with a number after it: their name, and the number none written is. */
const COUNTS: Record<string, { is: Count; none: number | null }> = {
  D: { is: "degree", none: 1 },
  H: { is: "hydrogens", none: 1 },
  h: { is: "implicit", none: null },
  X: { is: "connections", none: 1 },
  v: { is: "valence", none: 1 },
  R: { is: "rings", none: null },
  r: { is: "ringSize", none: null },
  x: { is: "ringBonds", none: null },
};
/** A bond not written: single or aromatic. */
const UNWRITTEN: Tests<BondTest> = [[[{ not: false, test: { is: "single" } }], [{ not: false, test: { is: "aromatic" } }]]];

const isDigit = (c: string | undefined): boolean => c != null && c >= "0" && c <= "9";
const isSpace = (c: string | undefined): boolean => c === " " || c === "\t" || c === "\n" || c === "\r";
const digitsFrom = (text: string, i: number, to: number): number => {
  let j = i;
  while (j < to && isDigit(text[j])) j++;
  return j;
};

/** A SMARTS's atoms and bonds; throws a `SmartsError`, the first fault in the text, where it is not one. Spaces before and after it are skipped. */
export function readSmarts(text: string): Smarts {
  let from = 0;
  let to = text.length;
  while (from < to && isSpace(text[from])) from++;
  while (to > from && isSpace(text[to - 1])) to--;
  if (from === to) throw new SmartsError("empty", "it is empty", { at: 0, length: 0 });
  if (to - from > MOST_PATTERN) throw new SmartsError("too-long", `it is longer than ${MOST_PATTERN.toLocaleString("en-US")} characters`, { at: from + MOST_PATTERN, length: to - from - MOST_PATTERN });
  return patternIn(text, from, to, 0);
}

/** A bond's tests turned to run from its other end: up from the one is down from the other. */
const turned = (tests: Tests<BondTest>): Tests<BondTest> =>
  tests.map((some) => some.map((all) => all.map((t) => ("unstated" in t.test ? { not: t.not, test: { is: t.test.is === "up" ? ("down" as const) : ("up" as const), unstated: t.test.unstated } } : t))));

type Pending = Place & { tests: Tests<BondTest> };

/** The pattern written in `text` from `from` to `to`, `deep` patterns inside others. One walk with its own stack: nesting has no depth to run out of but `MOST_DEEP`. */
function patternIn(text: string, from: number, to: number, deep: number): Smarts {
  const atoms: SmartsAtom[] = [];
  const bonds: SmartsBond[] = [];
  const joined = new Set<string>();
  let prev: number | null = null;
  let bond: Pending | null = null;
  /** The branches open, each with the atom it leaves and where its ( is; how many atoms there were at it. */
  const open: { prev: number; at: number; atoms: number }[] = [];
  /** The rings open by number: the atom, the bond written there, its place among the atom's neighbours. */
  const rings = new Map<number, { atom: number; bond: Pending | null; slot: number; at: number; length: number }>();
  let group: { n: number; at: number; atoms: number } | null = null;
  let groups = 0;
  let closed = false;
  let dot = -1;
  const fault = (code: SmartsErrorCode, why: string, at: number, length = 1) => new SmartsError(code, why, { at, length });
  const bondAlone = (b: Pending) => fault("bond-nothing", `the ${text.slice(b.at, b.at + b.length)} at ${character(b.at)} joins no atom`, b.at, b.length);
  const join = (a: number, b: number, p: Pending | null, place: Place) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (joined.has(key)) throw fault("ring-twice", "a ring closure joins two atoms already joined", place.at, place.length);
    joined.add(key);
    bonds.push({ a, b, tests: p?.tests ?? UNWRITTEN, at: p?.at ?? place.at, length: p?.length ?? 0 });
  };
  const atom = (tests: Tests<AtomTest>, place: Place, map?: SmartsAtom["map"]) => {
    if (closed) throw fault("group-after", "a group in parentheses is followed by a dot, or by nothing", place.at, place.length);
    const n = atoms.length;
    atoms.push({ tests, around: [], first: prev == null, ...(group ? { group: group.n } : {}), ...(map ? { map } : {}), ...place });
    if (prev != null) {
      join(prev, n, bond, place);
      atoms[prev].around.push(n);
      atoms[n].around.push(prev);
    }
    prev = n;
    bond = null;
  };
  let i = from;
  while (i < to) {
    const c = text[i];
    if (isSpace(c)) throw fault("space", `there is a space after ${character(i - 1)}; a SMARTS has none`, i);
    if (c === ">") throw fault("reaction", "it has a >, as the pattern of a reaction has; Meno reads the pattern of one structure", i);
    if (c === "(") {
      if (closed) throw fault("group-after", "a group in parentheses is followed by a dot, or by nothing", i);
      if (bond) throw fault("bond-before-branch", `the bond at ${character((bond as Pending).at)} is written inside the parenthesis: C(=O)`, (bond as Pending).at, (bond as Pending).length);
      if (prev == null) {
        if (open.length || group) throw fault("branch-first", "a ( comes before any atom", i);
        group = { n: groups++, at: i, atoms: atoms.length };
      } else open.push({ prev, at: i, atoms: atoms.length });
      i++;
      continue;
    }
    if (c === ")") {
      if (bond) throw bondAlone(bond);
      const from = open.length ? open[open.length - 1] : group;
      if (!from) throw fault("branch-close", "a ) closes no (", i);
      if (from.atoms === atoms.length) throw fault("branch-empty", "the parentheses hold no atom", from.at, i + 1 - from.at);
      if (prev == null) throw fault("dot-nothing", "a dot has no atom after it", dot);
      if (open.length) prev = open.pop()!.prev;
      else {
        group = null;
        prev = null;
        closed = true;
      }
      i++;
      continue;
    }
    if (c === ".") {
      if (bond) throw bondAlone(bond);
      if (prev == null && !closed) throw fault("dot-nothing", "a dot has no atom before it", i);
      prev = null;
      closed = false;
      dot = i;
      i++;
      continue;
    }
    if (isDigit(c) || c === "%") {
      if (c === "%" && !(isDigit(text[i + 1]) && isDigit(text[i + 2]) && i + 2 < to)) throw fault("ring-percent", "% is followed by two digits: %12", i);
      const length = c === "%" ? 3 : 1;
      const number = Number(c === "%" ? text.slice(i + 1, i + 3) : c);
      const label = text.slice(i, i + length);
      if (prev == null) throw fault("ring-first", `the ring number ${label} comes before any atom`, i, length);
      const was = rings.get(number);
      if (!was) {
        rings.set(number, { atom: prev, bond, slot: atoms[prev].around.length, at: i, length });
        atoms[prev].around.push(-1);
      } else {
        if (was.atom === prev) throw fault("ring-self", `the ring number ${label} joins an atom to itself`, i, length);
        const [there, here]: (Pending | null)[] = [was.bond, bond];
        if (there && here && JSON.stringify(there.tests) !== JSON.stringify(turned(here.tests)))
          throw fault("ring-bonds-differ", `the ring number ${label} is written with one bond at one end and another at the other`, i, length);
        if (here && !there) join(prev, was.atom, here, { at: i, length });
        else join(was.atom, prev, there, { at: i, length });
        atoms[was.atom].around[was.slot] = prev;
        atoms[prev].around.push(was.atom);
        rings.delete(number);
      }
      bond = null;
      i += length;
      continue;
    }
    const arrow = text.slice(i, i + 2);
    if (arrow === "->" || c === "<") throw fault("bond-lent", "a SMARTS has no arrow for a lent bond; - or ~ finds one", i, arrow === "->" || arrow === "<-" ? 2 : 1);
    if (c in BOND_SIGNS || c === "/" || c === "\\" || c === "!" || c === "&" || c === "," || c === ";") {
      if (bond) throw bondAlone(bond);
      const read = testsIn<BondTest>(text, i, to, (k) => {
        const s = text[k];
        if (s === "/" || s === "\\") {
          const unstated = text[k + 1] === "?" && k + 1 < to;
          return { test: { is: s === "/" ? "up" : "down", unstated }, next: k + (unstated ? 2 : 1) };
        }
        return s in BOND_SIGNS && text.slice(k, k + 2) !== "->" ? { test: { is: BOND_SIGNS[s] }, next: k + 1 } : null;
      });
      bond = { tests: read.tests, at: i, length: read.next - i };
      if (prev == null) throw bondAlone(bond);
      i = read.next;
      continue;
    }
    if (c === "[") {
      // (its ] is the one that closes it: a pattern inside it has brackets of its own)
      let close = i + 1;
      for (let nested = 0; close < to && (text[close] !== "]" || nested); close++) nested += text[close] === "[" ? 1 : text[close] === "]" ? -1 : 0;
      if (close >= to) throw fault("bracket-open", "a [ is not closed", i);
      const { tests, map } = bracketIn(text, i, close, deep);
      atom(tests, { at: i, length: close + 1 - i }, map);
      i = close + 1;
      continue;
    }
    if (c === "]") throw fault("bracket-close", "a ] closes no [", i);
    const two = text.slice(i, i + 2);
    // (Fe is no F: its e is nothing by itself, where the n of Sn is an aromatic nitrogen, and Sn an S and an n)
    const plain = elementOf(two) && !PLAIN.includes(two) && !plainAtom(two, 1) ? null : plainAtom(text, i);
    if (!plain) {
      const element = elementOf(two) && two.length === 2 ? two : elementOf(c) ? c : null;
      if (element) throw fault("needs-brackets", `${element} is written in brackets: [${element}]`, i, element.length);
      if (c in COUNTS) throw fault("needs-brackets", `${c} is written in brackets: [${c}]`, i);
      throw fault("not-a-test", `the ${c} at ${character(i)} is not part of a SMARTS`, i);
    }
    atom([[[{ not: false, test: plain.test }]]], { at: i, length: plain.length });
    i += plain.length;
  }
  if (bond) throw bondAlone(bond);
  if (open.length) throw fault("branch-open", "a ( is not closed", open[open.length - 1].at);
  if (group) throw fault("branch-open", "a ( is not closed", (group as { at: number }).at);
  if (rings.size) {
    const left = [...rings.values()][0];
    throw fault("ring-open", `the ring number ${text.slice(left.at, left.at + left.length)} is not closed`, left.at, left.length);
  }
  if (prev == null && !closed) throw fault("dot-nothing", "a dot has no atom after it", dot);
  const pattern: Smarts = { text: text.slice(from, to), atoms, bonds };
  atoms.forEach((a, n) => marksCounted(pattern, a, n, text));
  return pattern;
}

/** An atom written without brackets: `*`, `a`, `A`, or an element of the organic subset, aromatic in lowercase. */
function plainAtom(text: string, i: number): { test: AtomTest; length: number } | null {
  const c = text[i];
  if (c === "*") return { test: { is: "any" }, length: 1 };
  if (c === "a") return { test: { is: "aromatic" }, length: 1 };
  const symbol = PLAIN.find((s) => text.startsWith(s, i));
  if (symbol) return { test: { is: "element", number: elementOf(symbol)!.number, aromatic: false }, length: symbol.length };
  if (c === "A") return elementOf(text.slice(i, i + 2)) && text.length > i + 1 ? null : { test: { is: "aliphatic" }, length: 1 };
  if (AROMATIC_SYMBOLS.includes(c)) return { test: { is: "element", number: elementOf(c.toUpperCase())!.number, aromatic: true }, length: 1 };
  return null;
}

/** Tests joined by `!`, `&`, `,` and `;` from `from`, each read by `test` (null where none starts); two side by side are joined as by `&`. */
function testsIn<T>(text: string, from: number, to: number, test: (i: number) => { test: T; next: number } | null): { tests: Tests<T>; next: number } {
  const all: { not: boolean; test: T }[][][] = [[[]]];
  let not = false;
  /** Where the sign is that wants a test after it. */
  let wants = -1;
  let i = from;
  while (i < to) {
    const c = text[i];
    const some = all[all.length - 1];
    if (c === "!") {
      not = !not;
      wants = i++;
      continue;
    }
    if (c === "&" || c === "," || c === ";") {
      if (wants >= 0 || i === from) throw new SmartsError("operator-nothing", `the ${c} at ${character(i)} has no test before it`, { at: i, length: 1 });
      if (c === ",") some.push([]);
      else if (c === ";") all.push([[]]);
      wants = i++;
      continue;
    }
    const read = test(i);
    if (!read) break;
    some[some.length - 1].push({ not, test: read.test });
    not = false;
    wants = -1;
    i = read.next;
  }
  if (wants >= 0) throw new SmartsError("operator-nothing", `the ${text[wants]} at ${character(wants)} has no test after it`, { at: wants, length: 1 });
  return { tests: all, next: i };
}

/** The tests in a bracket, `text` from `open` (its "[") to `close` (its "]"), and its map. */
function bracketIn(text: string, open: number, close: number, deep: number): { tests: Tests<AtomTest>; map?: SmartsAtom["map"] } {
  const whole = text.slice(open, close + 1);
  if (close === open + 1) throw new SmartsError("bracket-empty", "[] asks nothing of its atom", { at: open, length: 2 });
  const mapped = /:(\??)(\d{1,8})$/.exec(text.slice(open + 1, close));
  const map = mapped ? { n: Number(mapped[2]), unmapped: mapped[1] === "?" } : undefined;
  const to = mapped ? open + 1 + mapped.index : close;
  if (to === open + 1) throw new SmartsError("map-only", `${whole} has a map number and no atom: [*:1] is any atom, mapped`, { at: open, length: whole.length });
  const hydrogen = /^\d*H(?:\++|-+|[+-]\d+)?$/.test(text.slice(open + 1, to));
  /** Where the element last read ends: a number there would be its mass, written after it. */
  let elementEnds = -1;
  const read = testsIn<AtomTest>(text, open + 1, to, (i) => {
    const c = text[i];
    const place = { at: i, length: 1 };
    const digits = digitsFrom(text, i + 1, to);
    if (isDigit(c)) {
      if (elementEnds === i) {
        const symbol = text[i - 1];
        const number = text.slice(i, digits);
        const meant = symbol in COUNTS && text[i - 2] !== "[" ? `, and [${text[i - 2]};${symbol}${number}] asks both of ${text[i - 2]} and ${symbol}${number}` : "";
        throw new SmartsError("mass-after", `the ${number} at ${character(i)} follows an element: a mass number is written before it, [13C]${meant}`, { at: i, length: digits - i });
      }
      return { test: { is: "mass", n: Number(text.slice(i, digits)) }, next: digits };
    }
    if (c === "*") return { test: { is: "any" }, next: i + 1 };
    if (c === "$") return insideIn(text, i, to, deep);
    if (c === "#") {
      if (digits === i + 1) throw new SmartsError("number-missing", "# is followed by an atomic number: [#6]", place);
      return { test: { is: "element", number: Number(text.slice(i + 1, digits)) }, next: digits };
    }
    if (c === "+" || c === "-") {
      const sign = c === "+" ? 1 : -1;
      if (digits > i + 1) return { test: { is: "charge", n: sign * Number(text.slice(i + 1, digits)) || 0 }, next: digits };
      let next = i + 1;
      while (next < to && text[next] === c) next++;
      return { test: { is: "charge", n: sign * (next - i) }, next };
    }
    if (c === "@") return markIn(text, i, to, whole);
    if (c === ":") throw new SmartsError("not-a-test", `the : at ${character(i)} is not followed by a map number at the end of its bracket`, place);
    // (an element of two letters, then one of one, then a test of one letter)
    const two = text.slice(i, Math.min(i + 2, to));
    if (two.length === 2 && elementOf(two)) {
      elementEnds = i + 2;
      return { test: { is: "element", number: elementOf(two)!.number, aromatic: false }, next: i + 2 };
    }
    const low = AROMATIC_SYMBOLS.find((s) => text.startsWith(s, i) && i + s.length <= to);
    if (low) {
      elementEnds = i + low.length;
      return { test: { is: "element", number: elementOf(low[0].toUpperCase() + low.slice(1))!.number, aromatic: true }, next: i + low.length };
    }
    if (c === "H" && hydrogen) return { test: { is: "element", number: 1 }, next: i + 1 };
    if (c in COUNTS) {
      const { is, none } = COUNTS[c];
      return { test: { is, n: digits > i + 1 ? Number(text.slice(i + 1, digits)) : none }, next: digits };
    }
    if (elementOf(c)) {
      elementEnds = i + 1;
      return { test: { is: "element", number: elementOf(c)!.number, aromatic: false }, next: i + 1 };
    }
    if (c === "a" || c === "A") return { test: { is: c === "a" ? "aromatic" : "aliphatic" }, next: i + 1 };
    if (isSpace(c)) throw new SmartsError("space", `there is a space after ${character(i - 1)}; a SMARTS has none`, place);
    throw new SmartsError("not-a-test", `the ${c} at ${character(i)} is no test of a SMARTS`, place);
  });
  return { tests: read.tests, ...(map ? { map } : {}) };
}

/** `$(...)`: the pattern whose first atom the atom is. */
function insideIn(text: string, i: number, to: number, deep: number): { test: AtomTest; next: number } {
  if (text[i + 1] !== "(" || i + 1 >= to) throw new SmartsError("inside-open", "$ is followed by a pattern in parentheses: [$(CO)]", { at: i, length: 1 });
  let close = i + 2;
  for (let nested = 0; close < to && (text[close] !== ")" || nested); close++) nested += text[close] === "(" ? 1 : text[close] === ")" ? -1 : 0;
  if (close >= to) throw new SmartsError("inside-open", "a $( is not closed", { at: i, length: 2 });
  if (close === i + 2) throw new SmartsError("inside-empty", "$() holds no pattern", { at: i, length: 3 });
  if (deep + 1 > MOST_DEEP) throw new SmartsError("too-deep", `its patterns lie more than ${MOST_DEEP} deep one inside another`, { at: i, length: 2 });
  return { test: { is: "inside", pattern: patternIn(text, i + 2, close, deep + 1) }, next: close + 1 };
}

/** A stereo mark: `@`, `@@`, or `@` with its class and number, and `?` after it. A bare one's class is by its atom's neighbours (`marksCounted`): TH until then. */
function markIn(text: string, i: number, to: number, whole: string): { test: AtomTest; next: number } {
  let k = i + 1;
  let test: Extract<AtomTest, { is: "mark" }>;
  const cls = text.slice(k, Math.min(k + 2, to));
  if (/^(TH|AL|SP|TB|OH)$/.test(cls)) {
    const end = digitsFrom(text, k + 2, to);
    const number = Number(text.slice(k + 2, end));
    if (end === k + 2 || number < 1 || number > CLASS_NUMBERS[cls as StereoClass]) throw new SmartsError("mark-unknown", `${whole} has a mark a SMARTS does not have`, { at: i, length: end - i });
    test = { is: "mark", class: cls as StereoClass, number, unstated: false };
    k = end;
  } else {
    const twice = text[k] === "@" && k < to;
    test = { is: "mark", class: BARE, number: twice ? 2 : 1, unstated: false };
    if (twice) k++;
    if (text[k] === "@" && k < to) throw new SmartsError("mark-unknown", `${whole} has a mark a SMARTS does not have`, { at: i, length: k + 1 - i });
  }
  if (text[k] === "?" && k < to) {
    test.unstated = true;
    k++;
  }
  return { test, next: k };
}
/** The class of a bare `@` as it is read, before its atom's neighbours are known; never in a pattern given back. */
const BARE = "" as StereoClass;

/** Whether a bond is written as a double bond and nothing else: what the run of an allene is written with. */
export const isDouble = (b: SmartsBond): boolean => b.tests.length === 1 && b.tests[0].length === 1 && b.tests[0][0].length === 1 && !b.tests[0][0][0].not && b.tests[0][0][0].test.is === "double";

/**
 * The two ends of the run of cumulated double bonds the atom is the middle of, as the pattern writes them - each end, and the atom before
 * it on the run - or null where it is the middle of none.
 */
export function runEnds(p: Smarts, middle: number): { end: number; before: number }[] | null {
  const doubles = (n: number) => p.bonds.flatMap((b) => (isDouble(b) && (b.a === n || b.b === n) ? [b.a === n ? b.b : b.a] : []));
  if (p.atoms[middle].around.length !== 2 || doubles(middle).length !== 2) return null;
  const ends = p.atoms[middle].around.map((next) => {
    let [before, end, steps] = [middle, next, 1];
    while (steps <= p.atoms.length && p.atoms[end].around.length === 2 && doubles(end).length === 2) {
      [before, end] = [end, p.atoms[end].around.find((n) => n !== before)!];
      steps++;
    }
    return { end, before, steps };
  });
  return ends[0].steps === ends[1].steps ? ends : null;
}

/** How many atoms round it each class of mark is said over, all of them written; a tetrahedral one may leave one out. */
const WRITTEN: Record<StereoClass, number> = { TH: 4, AL: 2, SP: 4, TB: 5, OH: 6 };

/** An atom's stereo marks against the atoms written round it: a bare one given its class by them, as OpenSMILES has it; one they cannot say is refused. */
function marksCounted(p: Smarts, a: SmartsAtom, n: number, text: string): void {
  for (const some of a.tests)
    for (const all of some)
      for (const { test } of all) {
        if (test.is !== "mark") continue;
        const round = a.around.length;
        const written = text.slice(a.at, a.at + a.length);
        const why = (said: string) => new SmartsError("mark-count", `${written} has ${round} ${round === 1 ? "atom" : "atoms"} written round it, and its mark ${said}`, a);
        const ends = runEnds(p, n);
        if (test.class === BARE) test.class = round === 6 ? "OH" : round === 5 ? "TB" : ends ? "AL" : "TH";
        if (test.class === "TH" && round !== 3 && round !== 4) throw why("says a hand only of three or four");
        if (test.class === "AL" && !(ends && ends.every((e) => [1, 2].includes(p.atoms[e.end].around.length - 1)))) throw why("needs an allene's: a run of = with one or two atoms at each end");
        if (test.class !== "TH" && round !== WRITTEN[test.class]) throw why(`needs ${WRITTEN[test.class]}`);
      }
}
