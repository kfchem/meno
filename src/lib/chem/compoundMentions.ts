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

/** The signs that join a range's two ends, within a character class: 3a-c, 1\u20134, 3a\u301cc. */
export const RANGE_SIGNS = "\\-\\u2010-\\u2013\\u2212\\u301c\\uff5e";
const SUFFIX = /^[a-z]{1,2}['\u2032]*/;
const NEXT = new RegExp(`^(?:\\s?[${RANGE_SIGNS},]\\s?|,?\\s(?:and|to|or)\\s)`);
const RANGE_JOIN = new RegExp(`^\\s?[${RANGE_SIGNS}]\\s?$`);

/**
 * The numbers `its` of the words `text` that are read together, by their
 * places in `its`: a range's two ends (3a-c, 4a-4d, 1-4), and letters alone
 * with the number their digits are of (3a,b; 3a, b and c). Every other number
 * by itself.
 */
export function numberRuns(text: string, its: readonly { from: number; to: number; suffix?: true }[]): number[][] {
  const out: number[][] = [];
  its.forEach((m, i) => {
    const between = i ? text.slice(its[i - 1].to, m.from) : "";
    if (between && (RANGE_JOIN.test(between) || (m.suffix && NEXT.exec(between)?.[0] === between))) out[out.length - 1].push(i);
    else out.push([i]);
  });
  return out;
}

/** One number of those read together: how its letters read, whether they are its letters only, its compound's number now (none, null), and whether a range's sign stands before it. */
export type RunPart = { letters: string; suffix?: true; now: string | null; range?: boolean };

/**
 * Whether numbers read together still say what they said once each is written
 * as its compound's number now: their digits as far from one another as they
 * were - none, for one family's: 3a-c as 6a-c - and a range's second end
 * still after its first. 3a-c is not 6a-c once 3c is 7, nor 1-3 the same
 * three compounds as 1-4. Names (A-C) say what the chemist gave them.
 */
export function runHolds(run: readonly RunPart[]): boolean {
  let digits = 0;
  const read = run.map((p) => {
    const was = numberParts(p.suffix ? `${digits}${p.letters}` : p.letters);
    if (was) digits = was.digits;
    return { ...p, was, is: p.now == null ? was : numberParts(p.now) };
  });
  return read.every((b, i) => {
    const a = read[i - 1];
    if (!a?.was || !b.was) return true;
    if (!a.is || !b.is || (b.suffix && !b.is.suffix) || b.is.digits - a.is.digits !== b.was.digits - a.was.digits) return false;
    return !b.range || b.is.digits !== a.is.digits || !(a.was.suffix < b.was.suffix) || a.is.suffix < b.is.suffix;
  });
}

/** Those of the numbers `its` in `text` that are read together with another, each by how it reads and by the number `now` gives its compound. */
export const runParts = <M extends { from: number; to: number; suffix?: true }>(text: string, its: readonly M[], run: readonly number[], now: (m: M) => string | null): RunPart[] =>
  run.map((i, k) => ({ letters: text.slice(its[i].from, its[i].to), ...(its[i].suffix ? { suffix: true as const } : {}), now: now(its[i]), range: k > 0 && RANGE_JOIN.test(text.slice(its[i - 1].to, its[i].from)) }));

/** Letters that name a compound, in order: tied to it, or - `tied` false - left as they were though they read as its number (`WordsStyle.maybe`), or theirs lost. */
export type Named = { from: number; to: number; of: number | "lost"; tied: boolean; suffix?: true };

export function namedIn(text: string, styles: readonly (WordsStyle | undefined)[]): Named[] {
  const out: Named[] = [];
  styles.forEach((s, i) => {
    const of = s?.of ?? (s?.maybe === "words" ? undefined : s?.maybe);
    if (of == null) return;
    const [tied, last] = [s!.of != null, out[out.length - 1]];
    if (last && last.to === i && last.of === of && last.tied === tied) last.to = i + 1;
    else out.push({ from: i, to: i + 1, of, tied });
  });
  return out.map((m) => ((m.tied ? styles[m.from]!.shows === "suffix" : /^[a-z]{1,2}['\u2032]*$/.test(text.slice(m.from, m.to))) ? { ...m, suffix: true as const } : m));
}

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
