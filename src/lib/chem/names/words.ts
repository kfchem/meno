/**
 * A name's text and the words found in it: every word of the table at every place, its left out vowels restored (P-16.7), numerical
 * terms put together (P-14.2.1.2), locants (P-14.3) and the letters of a configuration (P-91.2.1.1). Nothing is chosen here.
 */
import { withSides } from "./stereoparents";
import { caroteneAt } from "./carotenes";
import { lignanAt } from "./lignans";
import { skeletonNamed, skeletonsOf, type Cage } from "./cages";
import { isotopesAt } from "./isotopes";
import { carbonicChainAt } from "./table/amideKinds";
import { atomAcidAt } from "./table/atomAcids";
import { finderOf, type Found, type Kind, type Row } from "./table";
import { TABLE } from "./table/index";
import { NITROGEN_LETTERS } from "./table/amino";
import { SPELLED_PLACES } from "./table/conjunctive";
import { IN_TURN } from "./table/others";
import { ATOMS, LAMBDAS } from "./table/rings";
import { SIGNS } from "./table/naturalNames";
import { TIMES } from "./table/sugars";

/** The text as it is read: one character for each written, so a place in it is a place in what was typed. `low` is it in lower case. */
export type Text = { as: string; low: string };

/** The longest chain that is read: the numbers of P-14.2 go on to 9999, and no structure of thousands of atoms can be drawn or compared. */
const LONGEST = 1000;
const SAME: Record<string, string> = { "[": "(", "{": "(", "]": ")", "}": ")", "\u00b9": "1", "\u00b2": "2", "\u00b3": "3", "\u2074": "4", "\u2075": "5", "\u2076": "6", "\u3000": " ", "\u00a0": " ", "\u3001": ",", "\u30fc": "-", "\u00ad": "-" };

/** The prime of a fusion atom's place stands before its letter or after it (P-14.3.1): "4'a" is read as "4a'", as long as it. */
const FUSED_PRIME = /(\d)('+)([a-g])(?=[,\-HRS)])/g;

export function textOf(typed: string): Text {
  // (a name in the plain letters of a keyboard is asked again and again in its parts: only its brackets and a fusion atom's primes are changed)
  if (/^[ -_a-~]*$/.test(typed)) {
    const as = typed.replace(/[[{]/g, "(").replace(/[\]}]/g, ")").replace(FUSED_PRIME, "$1$3$2");
    return { as, low: as.toLowerCase() };
  }
  const plain = Array.from({ length: typed.length }, (_, i) => {
    let c = typed[i];
    const code = c.charCodeAt(0);
    if (code >= 0xff01 && code <= 0xff5e) c = String.fromCharCode(code - 0xfee0);
    if (/[\u2010-\u2015\u2212]/.test(c)) return "-";
    if (/[\u2032\u2019\u02b9`]/.test(c)) return "'";
    return SAME[c] ?? c;
  }).join("");
  // (a letter whose lower case is two characters would move every place after it)
  const as = plain.replace(FUSED_PRIME, "$1$3$2");
  return { as, low: Array.from({ length: as.length }, (_, i) => (as[i].toLowerCase().length === 1 ? as[i].toLowerCase() : as[i])).join("") };
}

const finder = finderOf(TABLE);
/** What the table has there, and an acid of phosphorus and its kin made from its word where the table has no row as long. */
const withAtomAcids = (found: Found[], text: string, at: number): Found[] => [...found, ...[...atomAcidAt(text, at), ...carbonicChainAt(text, at)].filter((a) => !found.some((f) => f.end >= a.end))];

/** By a word that says a known compound's configuration, the rows it may stand before, each with the configuration it says there. */
const SAID = new Map<string, Map<Row, Row>>();
for (const row of TABLE)
  for (const [key, marks] of Object.entries(row.hands ?? {}))
    for (const word of SIGNS[key] ?? [key.toLowerCase()]) SAID.set(word, (SAID.get(word) ?? new Map<Row, Row>()).set(row, { ...row, marks }));
/** The configuration and its mirror image. */
const bothOf = (hand: string) => [hand, hand.replace(/[RS]/g, (c) => (c === "R" ? "S" : "R"))];
/** A word of two mirror images as each of them; any other as it is. */
const bothHands = (f: Found): Found[] => (f.row.related ? bothOf(f.row.related).map((marks) => ({ ...f, row: { ...f.row, marks } })) : [f]);
/** A place with a bonding number behind it: "1\u03bb6", "1lambda^6", "1lambda(6)". */
const HIGH = `(?:${LAMBDAS.map((l) => l.replace("^", "\\^")).join("|")})(?:(\\d)|\\((\\d)\\))`;
const BONDED = new RegExp(`(\\d+)(?:${HIGH})?([,-])`, "y");
/** ... and one before the hydride of a single atom, which has no places: "\u03bb5-phosphane" (P-21.1.2.1). */
const BONDED_ALONE = new RegExp(`${HIGH}-`, "y");

/** A list of locants and the hyphen after it; the letters of a side chain may be spelled. */
const SPELLED = `(?:${Object.keys(SPELLED_PLACES).join("|")})(?=[,-])`;
/** The letter of a nitrogen of an amino acid, by itself or spelled: "N-epsilon-", "N(alpha)-". */
const LETTER = `(?:${Object.keys(NITROGEN_LETTERS).join("|")}|[\u03b1-\u03c9])`;
const ON_NITROGEN = new RegExp(`^N[\\^(-]*(${LETTER})\\)?$`);
const nitrogen = (l: string) => l.replace(ON_NITROGEN, (_, letter: string) => `N${NITROGEN_LETTERS[letter] ?? letter}`);
/** The letter of the atoms a group is on, after their places or after how often it is said: "3-O-", "6-C-", "3,7-di-O-" (P-102.5.6.1, P-102.5.3). */
const ON_LETTER = /(\d+'*(?:,\d+'*)*)-([OC])-/y;
const ON_LETTERS = new RegExp(`(\\d+'*(?:,\\d+'*)+)-(?=(?:${Object.keys(TIMES).join("|")})-?([OC])-)`, "y");
const AFTER_TIMES = /-?[OC]-/y;
// (the two letters of a peroxy group with S or Se in it, P-65.6.3.3.7.1: "OS-"; selenium and tellurium; the carbon of a group of carbonic acid, first in its brackets: "(C-hydroxycarbonimidoyl)", P-65.1.3.1.2)
const LOCANTS = new RegExp(/(?:(?:(?:OSe?|SeO|SO)(?=-)|(?:Se|Te|As|Sb|B)(?=[,-])|(?<=[([{])C(?=[,-])|[NOSP](?:\(\d+\)|~\d+~)(?=[,-])|[omp](?=[,-])|(?:N\^?-?(?:\(NITROGEN\)|(?!beta-alan)NITROGEN)(?=[,-])|[NOSPn](?:\^?(?:\d+|[\u03b1-\u03c9]))?)'*|N'+\^?\d+[a-z]?'*(?=[,-])|[\u03b1-\u03b4]|\d+a?(?:-?(?:alpha|beta|xi)|[\u03b1\u03b2\u03be])(?=[,-])|SPELLED|\d+(?:\^\d+)?(?:[a-z](?=[,'(^-])(?:\^\d+)?)?'*(?:\(\d+(?:\^\d)?'*\)|\(\d+(?:\^\d+)?[a-z]?'*H(?:, ?\d+(?:\^\d+)?[a-z]?'*H)*\))?)(?:, ?|(?=-)))+-/.source.replace("SPELLED", SPELLED).split("NITROGEN").join(LETTER), "y");

/** R, S, E and Z with their places, RS and SR for a racemate (P-93.1.3), and the sides of a steroid: "(3beta,20R)-". */
const MARK = "(?:(?:\\d+[a-z]?(?:\\^\\d+)?'*)?(?:RS|SR|[RSrsEZ])|\\d+a?(?:alpha|beta|xi|[\u03b1\u03b2\u03be]))";
const MARKS = new RegExp(`\\(${MARK}(?:, ?${MARK})*\\)-?`, "y");
/** The words found in one text, each place asked once; `far` is how far any word of it has reached. */
export class Words {
  private readonly known = new Map<number, Found[]>();
  private readonly numbers = new Map<number, Numeral[]>();
  /** Whether a "(2H)" is an isotope here: set where the name is nothing without one. */
  isotopic = false;
  constructor(readonly text: Text) {}

  at(place: number, ...kinds: Kind[]): Found[] {
    return this.found(place, kinds).flatMap(bothHands);
  }

  /** ... as the table has them: a word of two mirror images is one row. */
  private found(place: number, kinds: readonly Kind[]): Found[] {
    let all = this.known.get(place);
    if (!all) this.known.set(place, (all = [...withAtomAcids(finder(this.text.low, place), this.text.low, place), ...lignanAt(this.text.low, place), ...caroteneAt(this.text.low, place)]));
    return all.filter((f) => kinds.includes(f.row.kind));
  }

  /** The numerical terms at a place: a basic one, or smaller before larger joined (P-14.2.1.2). */
  numerals(place: number): Numeral[] {
    const known = this.numbers.get(place);
    if (known) return known;
    const out: Numeral[] = [];
    const more = (from: number, sum: number, last: number, count: number) => {
      for (const { row, end } of finder(this.text.low, from)) {
        if (row.kind !== "numeral") continue;
        const value = row.value!;
        const rank = Math.floor(Math.log10(value) + 1e-9);
        // ("hen" and "do" are for a number put together, "di" for two alone; eleven is a word of its own)
        if (rank <= last || (count && !elidable(this.text.low, from, row.word))) continue;
        if (row.joined !== "only") out.push({ value: sum + value, end, whole: this.text.low[end - 1] === "a" });
        if (row.joined !== "never") more(end, sum + value, value === 11 ? 1 : rank, count + 1);
      }
    };
    more(place, 0, -1, 0);
    this.numbers.set(place, out);
    return out;
  }

  /** The stems of a chain's name at a place (P-21.2.1): a numerical term stands without its last vowel. A chain longer than LONGEST is not read. */
  stems(place: number): { size: number; end: number }[] {
    const small = this.at(place, "stem").map((f) => ({ size: f.row.value!, end: f.end }));
    const large = this.numerals(place).flatMap((n) => (n.value >= 5 && n.value <= LONGEST ? [{ size: n.value, end: n.whole ? n.end - 1 : n.end }] : []));
    return [...small, ...large.filter((n, i) => large.findIndex((m) => m.size === n.size && m.end === n.end) === i)];
  }

  /** How many times what follows is there (P-14.2, P-16.3); a term that goes on as a larger number is that number only (P-16.3.6). */
  times(place: number): { n: number; end: number; compound: boolean }[] {
    const said = this.timesSaid(place);
    if (!/\d'*-$/.test(this.text.as.slice(0, place))) return said;
    return said.map((t) => {
      AFTER_TIMES.lastIndex = t.end;
      const letter = AFTER_TIMES.exec(this.text.as);
      return letter ? { ...t, end: t.end + letter[0].length } : t;
    });
  }

  private timesSaid(place: number): { n: number; end: number; compound: boolean }[] {
    const alone = this.at(place, "times").flatMap((f) => (f.row.value ? [{ n: f.row.value, end: f.end, compound: true }] : []));
    const terms = this.numerals(place);
    const longest = Math.max(0, ...terms.map((t) => t.end));
    return [
      ...alone,
      ...terms.flatMap((t) => {
        if (t.value < 2) return [];
        const kis = t.whole ? this.at(t.end, "times").filter((f) => !f.row.value) : [];
        if (kis.length) return [{ n: t.value, end: kis[0].end, compound: true }];
        return t.end === longest ? [{ n: t.value, end: t.end, compound: false }] : [];
      }),
    ];
  }

  /** A list of locants and the hyphen after it (P-14.3.3). */
  locants(place: number): { locants: string[]; added: string[]; end: number } | null {
    // (the oxygens at those places, "3-O-": as "O3-"; a carbon has no letter of its own)
    for (const said of [ON_LETTER, ON_LETTERS]) {
      said.lastIndex = place;
      const held = said.exec(this.text.as);
      if (held) return { added: [], locants: held[1].split(",").map((l) => (held[2] === "O" ? `O${l}` : l)), end: place + held[0].length };
    }
    LOCANTS.lastIndex = place;
    const m = LOCANTS.exec(this.text.as);
    if (!m || /,-$/.test(m[0])) return null;
    // (hydrogen added for a suffix, P-14.7.2: "2(1H)-")
    const added: string[] = [];
    const plain = m[0].slice(0, -1).replace(/\((\d+(?:\^\d+)?[a-z]?'*H(?:, ?\d+(?:\^\d+)?[a-z]?'*H)*)\)/g, (_, h: string) => (added.push(...h.replace(/[H ]/g, "").split(",")), ""));
    return { added, locants: plain.split(/, ?/).map(withSides).map(nitrogen).map((l) => l.replace(/^([NOSP])[(~](\d+)[)~]$/, "$1$2")).map((l) => l.replace(/^(\D'*)\^/, "$1").replace(/^n/, "N")).map((l) => SPELLED_PLACES[l] ?? l), end: place + m[0].length };
  }

  /** Places of a ring's atoms of which one at least has a bonding number that is not the usual one (P-14.1.3): "1\u03bb6,2-". */
  bonding(place: number): { locants: string[]; high: [string, number][]; end: number } | null {
    const [locants, high]: [string[], [string, number][]] = [[], []];
    for (let end = place; ; ) {
      BONDED.lastIndex = end;
      const m = BONDED.exec(this.text.low);
      if (!m) return null;
      locants.push(m[1]);
      if (m[2] ?? m[3]) high.push([m[1], Number(m[2] ?? m[3])]);
      end += m[0].length;
      if (m[4] === "-") return high.length ? { locants, high, end } : null;
    }
  }

  /** The bonding number before the hydride of a single atom (P-21.1.2.1). */
  bondingAlone(place: number): { value: number; end: number } | null {
    BONDED_ALONE.lastIndex = place;
    const m = BONDED_ALONE.exec(this.text.low);
    return m ? { value: Number(m[1] ?? m[2]), end: place + m[0].length } : null;
  }

  /** Chains of like atoms that are not carbon, or of two elements in turn, each atom's row in its order (P-21.2.2, P-21.2.3.1); `ring`: closed. */
  hydrides(place: number, ring: boolean): { rows: Row[]; like: boolean; end: number }[] {
    return this.numerals(place).flatMap((n) => {
      if (n.value < 2) return [];
      const like = this.at(n.end, "atom stem").map((f) => ({ rows: Array.from({ length: n.value }, () => f.row), like: true, end: f.end }));
      const turn = this.at(n.end, "atom").flatMap((a) =>
        this.at(a.end, "atom").flatMap((b) => {
          const [ends, between] = [a.row, b.row].map((r) => r.structure!.replace(/[[\]]/g, ""));
          if (!b.elided || !(IN_TURN.ends as readonly string[]).includes(ends) || !(IN_TURN.between as readonly string[]).includes(between)) return [];
          // (the ends are the element that comes later, P-21.2.3.1)
          if (ATOMS.indexOf(a.row) < ATOMS.indexOf(b.row)) return [];
          return [{ rows: Array.from({ length: 2 * n.value - (ring ? 0 : 1) }, (_, i) => (i % 2 ? b.row : a.row)), like: false, end: b.end }];
        }),
      );
      return [...like, ...turn];
    });
  }

  /** Where the rings of an assembly are joined, each pair in its order along the row (P-28.2.1, P-28.3.1): "1,1'-", "1^1,2^1:2^4,3^1-", "1,1':4',1''-". */
  junctions(place: number): { pairs: [string, string][]; end: number } | null {
    const list = /\d+(?:\^\d+)?[a-z]?'*,\d+(?:\^\d+)?[a-z]?'*(?::\d+(?:\^\d+)?[a-z]?'*,\d+(?:\^\d+)?[a-z]?'*)*-/y;
    list.lastIndex = place;
    const m = list.exec(this.text.as);
    return m ? { pairs: m[0].slice(0, -1).split(":").map((p) => p.split(",") as [string, string]), end: place + m[0].length } : null;
  }

  /** A bridged or spiro skeleton by its descriptor (P-23.2, P-24.2): "bicyclo[2.2.1]", "spiro[4.5]", each way it can be read. */
  cages(place: number): { cage: Cage; end: number }[] {
    return this.at(place, "cage").flatMap((f) => {
      const m = /^\(((?:[\d.,^]|\(\d+(?:,\d+)?\))+)\)/.exec(this.text.low.slice(f.end));
      return m ? skeletonsOf(f.row, m[1]).map((cage) => ({ cage, end: f.end + m[0].length })) : [];
    });
  }

  /** A skeleton by its own name, its ending left off: "p-menth". */
  skeletons(place: number): { cage: Cage; end: number }[] {
    return this.at(place, "skeleton").map((f) => ({ cage: skeletonNamed(f.row), end: f.end }));
  }

  /** Indicated hydrogen before a ring's name (P-14.7.1): "2H-", "1H,3H-", "1H,1'H-". */
  hydrogens(place: number): { locants: string[]; end: number } | null {
    const list = /\d+(?:\^\d+)?[a-z]?'*H(?:, ?\d+(?:\^\d+)?[a-z]?'*H)*-/y;
    list.lastIndex = place;
    const m = list.exec(this.text.as);
    return m ? { locants: m[0].replace(/[H -]/g, "").split(","), end: place + m[0].length } : null;
  }

  /** What says which isomer a word is: "1,2-", "o-", "ortho-". */
  isomer(place: number): { key: string; end: number } | null {
    const list = /(\d+'?(?:,\d+'?)*|ortho|meta|para|[omp])-/y;
    list.lastIndex = place;
    const m = list.exec(this.text.low);
    return m ? { key: /^[omp]/.test(m[1]) ? m[1][0] : m[1], end: place + m[0].length } : null;
  }

  /** A known compound or its group with a word before it that says its configuration: "(-)-menthol", "l-menthyl", "9-cis-retinal". */
  said(place: number): Found[] {
    return [...SAID].flatMap(([word, rows]) =>
      this.text.low.startsWith(word, place) ? this.found(place + word.length, ["functional", "prefix"]).flatMap((f) => (!rows.has(f.row) || f.elided ? [] : this.ownSign(place, f) ? [{ ...f, row: rows.get(f.row)! }] : this.lettersFirst(place, rows.get(f.row)!, bothHands(f)))) : [],
    );
  }

  /** Whether a sign before a group is the alcohol's: inside a name it is, at its front it is the sign of the whole, which is known for some. */
  private ownSign(place: number, f: Found): boolean {
    return !f.row.signedWith || place > 0 || f.row.signedWith.includes(this.text.low.slice(f.end).trim());
  }

  /** Both hands of a group at the front of a whole name, where a capital before it is more likely the group's: the hand of that letter first, "D-menthylamine". */
  private lettersFirst(place: number, said: Row, both: Found[]): Found[] {
    return /[DL]/.test(this.text.as[place]) && both.length === 2 && both[1].row.marks === said.marks ? [both[1], both[0]] : both;
  }

  /** The hand of an amino acid (P-103.1.3.1), a capital: a small l or d is the sense light is turned in. */
  hand(place: number): { hand: Hand; end: number } | null {
    const m = /^(DL|D,L|L|D)-/.exec(this.text.as.slice(place, place + 4));
    return m ? { hand: m[1].replace(",", "") as Hand, end: place + m[0].length } : null;
  }

  /** Isotopes before a name (P-82.2.1): asked only where the name is nothing without them. */
  isotopes(place: number): ReturnType<typeof isotopesAt> {
    return this.isotopic ? isotopesAt(this.text.as, place) : null;
  }

  /** Descriptors in brackets before a name: "(2R,3S)-", "(E)-". */
  marks(place: number): { marks: { label: string; locant: string }[]; end: number } | null {
    const list = MARKS;
    list.lastIndex = place;
    const m = list.exec(this.text.as);
    if (!m) return null;
    return { marks: m[0].replace(/[()\- ]/g, "").split(",").map(withSides).map((d) => { const two = /RS$|SR$/.test(d) ? 2 : 1; return { label: d.slice(-two), locant: d.slice(0, -two) }; }), end: place + m[0].length };
  }
}

export type Hand = "L" | "D" | "DL";
export type Numeral = { value: number; end: number; whole: boolean };

/** Whether a term may stand there inside a longer one: "cosa" is "icosa" after a vowel, and "icosa" stands after none (P-14.2.1.2). */
function elidable(text: string, at: number, word: string): boolean {
  const vowel = /[aeiou]/.test(text[at - 1]);
  return word.startsWith("cos") ? vowel : word.startsWith("icos") ? !vowel : true;
}
