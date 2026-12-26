/**
 * Compounds' numbers as words write them (docs/EDITOR-2D.md, *Numbering a
 * scheme's compounds*): what reads as a number, which numbers are one
 * family, how a number is written anew in the letters it had. Pure: no page,
 * no structure.
 */
import { untied, type WordsStyle } from "./captions";

/** A number as it reads: its digits' value, and what follows them - a letter or two, a prime - or nothing. */
export type NumberParts = { digits: number; suffix: string };

const PARTS = /^(\d+)([a-z]{0,2}['\u2032]*)$/;
/** Two letters after digits that say a unit or an ordinal, never a member of a family: 5 mg typed as 5mg, 2nd. */
const NOT_MEMBERS: ReadonlySet<string> = new Set(["kg", "mg", "ug", "ng", "pg", "ml", "ul", "nl", "dl", "km", "cm", "mm", "um", "nm", "pm", "ms", "us", "ns", "ps", "fs", "eq", "wt", "hz", "ev", "pt", "px", "st", "nd", "rd", "th"]);

/**
 * A compound's number read: digits - 1 or more - then up to two lower-case
 * letters and a prime (3, 5a, 12ab, 7'); spaces round it aside. Null for
 * anything else: a name (A, S3, IV), a yield, 5mg, 2nd, 2.5, 0.
 */
export function numberParts(text: string): NumberParts | null {
  const m = PARTS.exec(text.trim());
  if (!m || NOT_MEMBERS.has(m[2])) return null;
  const digits = Number(m[1]);
  return digits >= 1 && Number.isSafeInteger(digits) ? { digits, suffix: m[2] } : null;
}

/**
 * The numbers of compounds in the order they are numbered, from `from`: each
 * as it reads now, none (null), or a name - never written anew, and no place
 * taken by it (null in what is given back). Those that share their digits,
 * one of them at least with a letter or a prime (5a and 5b; 4, 4a and 4d),
 * are one family: they take one place, where the first of them is met, and
 * keep their letters. Read off the numbers each time; nothing is kept.
 */
export function familyNumbers(now: readonly (string | null)[], from: number): (string | null)[] {
  const read = now.map((n) => (n == null ? null : numberParts(n)));
  const families = new Set(read.flatMap((p) => (p?.suffix ? [p.digits] : [])));
  const placeOf = new Map<number, number>();
  let next = from;
  return read.map((p, i) => {
    if (!p) return now[i] == null ? String(next++) : null;
    if (!families.has(p.digits)) return String(next++);
    const place = placeOf.get(p.digits) ?? next++;
    placeOf.set(p.digits, place);
    return `${place}${p.suffix}`;
  });
}

/**
 * How the letters of a number are set once it is written anew - `was`, whose
 * letters are set as `styles`, now `text`: its digits as its first was, the
 * letters that follow them, where they stay, each as it was.
 */
export function numberRestyled(was: string, styles: readonly (WordsStyle | undefined)[], text: string): (WordsStyle | undefined)[] {
  const [a, b] = [numberParts(was), numberParts(text)];
  const kept = a && b && a.suffix === b.suffix ? a.suffix.length : 0;
  const head = Array.from({ length: text.length - kept }, () => styles[0]);
  return kept ? [...head, ...styles.slice(was.trimEnd().length - kept, was.trimEnd().length)] : head;
}

/** Letters of words that are a compound's number, tied to it: where they stand, the atom that names the compound, and whether they are its letters only (the d of 4a-d). */
export type Mention = { from: number; to: number; of: number; suffix?: true };

/** The tied numbers among letters set as `styles`, in order. */
export function mentionsIn(styles: readonly (WordsStyle | undefined)[]): Mention[] {
  const out: Mention[] = [];
  styles.forEach((s, i) => {
    if (s?.of == null) return;
    const last = out[out.length - 1];
    if (last && last.to === i && last.of === s.of && !!last.suffix === (s.shows === "suffix")) last.to = i + 1;
    else out.push({ from: i, to: i + 1, of: s.of, ...(s.shows === "suffix" ? { suffix: true as const } : {}) });
  });
  return out;
}

/** What a tied number says where its compound's reads `number`: all of it, or - `suffix` - its letters; null where it has none. */
export const mentionSays = (m: Pick<Mention, "suffix">, number: string): string | null => (m.suffix ? numberParts(number)?.suffix || null : number.trim());

/**
 * Words with their tied numbers written as `says` gives each - its letters
 * as they are to read, or null to let its tie go, the letters staying as
 * they are. Every other letter is left as it is. The same where nothing
 * changes.
 */
export function mentionsWritten(text: string, styles: readonly (WordsStyle | undefined)[], says: (m: Mention, letters: string) => string | null): { text: string; styles: (WordsStyle | undefined)[] } | null {
  let out: { text: string; styles: (WordsStyle | undefined)[] } | null = null;
  for (const m of mentionsIn(styles).reverse()) {
    const letters = text.slice(m.from, m.to);
    const now = says(m, letters);
    if (now === letters) continue;
    const { text: t, styles: st }: { text: string; styles: (WordsStyle | undefined)[] } = out ?? { text, styles: [...styles] };
    const was = st.slice(m.from, m.to);
    const put = now == null ? was.map(untied) : m.suffix ? Array.from(now, (_, i) => was[Math.min(i, was.length - 1)]) : numberRestyled(letters, was, now);
    out = { text: t.slice(0, m.from) + (now ?? letters) + t.slice(m.to), styles: [...st.slice(0, m.from), ...put, ...st.slice(m.to)] };
  }
  return out;
}

const SUFFIX = /^[a-z]{1,2}['\u2032]*/;
const NEXT = /^(?:\s?[-\u2010-\u2013,]\s?|\s(?:and|to|or)\s)/;

/**
 * The compounds that letters selected in words name by their numbers, all of
 * the letters read: one number - 5a - or several a hyphen, a comma, "and" or
 * "to" joins, letters alone after them of the same digits: 4a-d is 4a and
 * 4d. `atomOf`: the atom that names the compound of a number in use, or null.
 * Null where any of it is no number in use.
 */
export function mentionsRead(letters: string, atomOf: (number: string) => number | null): { number: string; mention: Mention }[] | null {
  const out: { number: string; mention: Mention }[] = [];
  const add = (from: number, said: string, number: string, suffix: boolean) => {
    const of = atomOf(number);
    if (of != null) out.push({ number, mention: { from, to: from + said.length, of, ...(suffix ? { suffix: true as const } : {}) } });
    return of != null;
  };
  let at = letters.length - letters.trimStart().length;
  const end = letters.trimEnd().length;
  let digits: number | null = null;
  while (at < end) {
    const rest = letters.slice(at, end);
    const whole = /^[A-Za-z]*\d*[a-z]{0,2}['\u2032]*(?![A-Za-z\d])/.exec(rest)?.[0] ?? "";
    const letter: string | undefined = digits != null ? SUFFIX.exec(rest)?.[0] : undefined;
    const said: string | null = whole && add(at, whole, whole, false) ? whole : letter && add(at, letter, `${digits}${letter}`, true) ? letter : null;
    if (!said) return null;
    digits = numberParts(said)?.digits ?? digits;
    at += said.length;
    if (at === end) return out;
    const joined = NEXT.exec(letters.slice(at, end))?.[0];
    if (!joined) return null;
    at += joined.length;
  }
  return null;
}
