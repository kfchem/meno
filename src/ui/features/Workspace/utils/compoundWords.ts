/**
 * How a compound's number is written in a page's words (docs/PDF.md, *A compound's number*): the number as Meno writes it, its family, the
 * caption's line that sets it, and what is no compound's - from the words alone. What finds them by their structures is ./pageStructures.
 */

/** A compound's number as a figure sets one under or beside its structure: 12, 3a, (4b), 7' - words of a figure that are no part of a structure. */
export const COMPOUND_NUMBER = { test: (text: string): boolean => labelText(text) != null };

/** A number: 12, 3a, 7' - or a supporting information's, S3 (a figure takes one only set bold: `numbersIn`). */
const NUMBER = /^S?\d{1,3}[a-z]{0,2}['\u2032]*$/;

/**
 * Whether a compound's number, as `labelText` writes it, is a supporting information's: S3, ent-S5. A figure sets a page's number so
 * (S14), and an excited state's, plain; a compound's it sets bold.
 */
export const SUPPORTING = /^(?:.*-)?S\d/;

/** A Roman numeral of two letters or more, II to XXXIX, with its letter: IV, XIIa - a lone I, V or X is an element's symbol or a variable's name. */
const ROMAN = /^(?=[IVX]{2})X{0,3}(IX|IV|V?I{0,3})[a-z]?$/;

/** An amount or an ordinal set with no space, never a compound's number: 5ml, 10mg, 3eq, 2nd. (A 2h may be either: `mayBeHours`.) */
const AMOUNT = /^\d+(?:ml|mg|kg|cm|mm|nm|pm|eq|st|nd|rd|th)$/;

/**
 * Whether a number set plainly may be hours with no space, "2h", as well as the eighth compound of its family: it is taken for the compound's
 * only where `text` - its figure's words, its page's - names another of the family, a 2a or a 2g.
 */
export function mayBeHours(label: string, text: string): boolean {
  const family = /^(\d{1,3})h$/.exec(label);
  return !!family && !new RegExp(`(?<![\\p{L}\\p{N}.])${family[1]}[a-gi-z](?![\\p{L}\\p{N}])`, "u").test(text);
}

/** The mark of an enantiomer, a racemate or a sign of rotation before a number, with its dash: ent-21, rac-3, (+)-12, (-)-12, (\u00b1)-5. */
const MARK = /^(ent|rac|\([+\-\u2212\u2013\u00b1]\))[-\u2010\u2013]/;

/**
 * The display items a chemistry paper numbers, by the words that name them, singular and plural: a scheme, a figure (fig.), a chart, a
 * table, an equation (eq). A number after one is that item's, never a compound's - in a figure ("Scheme 4") and in the text
 * ("Schemes 2 and 3", "Figures 1-3": ./compoundMentions).
 */
export const DISPLAY_ITEMS = "schemes?|figures?|figs?|charts?|tables?|equations?|eqs?";

/** What names the number after it a display item's or an entry's, not a compound's: "Table 1.", "Scheme 2", "Fig. 3", "entry 4". */
export const CAPTION_NUMBER = new RegExp(`\\b(${DISPLAY_ITEMS}|entry|entries|steps?)\\.?\\s*$`, "i");

/**
 * A compound's number as Meno writes it - its parentheses and spaces set aside, its primes as ', its mark's sign and dash as typed
 * ((-)-12 for a (\u2212)-12 set with a minus or an en dash, as a page's text and its figure may set it differently) - where words are one;
 * else none.
 */
export function labelText(text: string): string | null {
  let t = text.trim().replace(/^\(\s+/, "(").replace(/\s+\)$/, ")");
  // (its parentheses: not a sign of rotation's own, (+)-12)
  if (t.startsWith("(") && !MARK.test(t)) t = t.slice(1);
  if (t.endsWith(")")) t = t.slice(0, -1);
  const mark = MARK.exec(t);
  const rest = mark ? t.slice(mark[0].length) : t;
  if ((!NUMBER.test(rest) && !ROMAN.test(rest)) || AMOUNT.test(rest)) return null;
  return `${mark ? `${mark[1].replace(/[\u2212\u2013]/g, "-")}-` : ""}${rest.replace(/\u2032/g, "'")}`;
}

/** A family's member as `labelText` writes it: its mark, its number, one or two letters, its primes. */
const MEMBER = /^((?:ent|rac|\([+\-\u00b1]\))-)?(S?\d{1,3})([a-z]{1,2})('*)$/;

/**
 * A number's family, as `labelText` writes it: the number with the one or two letters after its digits taken off, its mark and its
 * primes kept - "12c" -> "12", "3ab" -> "3", "ent-12c" -> "ent-12", "12c'" -> "12'", "S4b" -> "S4". None for a number with no such
 * letter ("12", "12'") or a Roman numeral ("IVa").
 */
export function familyOf(label: string): string | null {
  const m = MEMBER.exec(label);
  return m ? `${m[1] ?? ""}${m[2]}${m[4]}` : null;
}

/**
 * A compound's number set at the head of a line with its yield, where the line is one word - its number and yield in one weight:
 * "21, 83%, 1:1 d.r." - the number before the line's first comma, as `labelText` writes it; else none. What follows the comma is a
 * word ("2, Pd(OAc)2", "5a, E") or a yield or a ratio ("21, 83%", "2b, <1%", "10, 96:4 e.r."): where it begins with a digit that is
 * neither - a list ("2, 4, 5", "6', 8a', 11'"), a locant's name ("1, 3-dichlorobenzene"), a size or a heat ("10, 20 nm", "10, 80 °C")
 * - none (found in review).
 */
export function leadingLabel(text: string): string | null {
  return leading(text)?.label ?? null;
}

/** `leadingLabel`, and how many of the line's characters it takes from the line's start - its number's own part of the line's box. */
export function leading(text: string): { label: string; chars: number } | null {
  const m = /^(\s*)([^,\s]+),\s+(.*)$/s.exec(text);
  const label = m ? labelText(m[2]) : null;
  if (!label || !m) return null;
  // (what follows begins with a digit: a yield or a ratio, or no number with its yield)
  if (/^[<>~≤≥]?\s*\d/.test(m[3]) && !YIELD_OR_RATIO.test(m[3])) return null;
  return { label, chars: m[1].length + m[2].length };
}

/** What may follow a compound's number on its line, where it begins with a digit: a yield (83%, <1%) or a ratio (96:4, 1.3:1). */
const YIELD_OR_RATIO = /^[<>~≤≥]?\s*\d+(\.\d+)?\s*(%|:\s*\d)/;

/** A title's line: a display item's or an entry's name and its number at its head - "Scheme 3. Synthesis of 12", "Table 1", "entry 4". */
export const TITLE = new RegExp(`^(${DISPLAY_ITEMS}|entry|entries|steps?)\\.?\\s*[S\\d]`, "i");

/** A title that says what is done, its number the product's wherever that is drawn: "Synthesis of X (6)", "Total synthesis of X (6)", "Conversion of 4 to X (6)". */
export const MADE_TITLE = /^(?:\p{L}+\s+){0,2}(?:synthes[ie]s|preparations?|formations?|conversions?|reductions?|oxidations?|routes?|access|approach(?:es)?|transformations?|isolations?)\s+(?:of|to|towards?|from|into)\b/iu;

/** How many words a name before a number in parentheses may be - "alkaloid (12)", "methyl ester (4b)" - more, and it is a sentence. */
const NAME_WORDS = 4;

/** How a caption's line sets its number: the line alone, spaced characters, its head, after a name, or a bold run mid-line. */
export type CaptionShape = "alone" | "spaced" | "head" | "named" | "bold-run";

/**
 * One line of a figure's words read as a structure's caption: the compound's number it sets, as `labelText` writes it, and the
 * characters it takes - else none. Taken: the number alone, "12", "(12)", "ent-12", "(±)-12", "IV"; spaced single characters, two or
 * three, digits then at most one letter - "1 2", "1 2 a"; the number heading the line before a comma, a semicolon, a parenthesis, a
 * colon, a centred dot or a variable's "X =" - "12 (R = H)", "12, 85%", "12: R = Me", "12 R = Me", "12 · HCl"; else the number with
 * its yield, a variable or a name after a space, spaced tokens of up to two characters, or after a method's letter (`captionSpaced`:
 * "12 85%", "12 R1 -", "12 Lactone A", "1 2a", "B 12, 80%"); the number in parentheses after a name of at most four words -
 * "alkaloid (12)". None in a title's line ("Scheme 3. ...", "Table 1", "entry 4"), a
 * list or a size after the comma ("2, 3", "10, 20 nm"), a yield alone ("85%"), two numbers ("12 (13)"), or a sentence ending in one in
 * parentheses (more than four words before it, a display item's name right before it, or a comma).
 */
export function captionOf(raw: string): { label: string; from: number; to: number; shape: Exclude<CaptionShape, "bold-run"> } | null {
  const lead = raw.length - raw.trimStart().length;
  const s = raw.trim();
  if (!s || TITLE.test(s) || MADE_TITLE.test(s)) return null;
  const whole = labelText(s);
  if (whole) return { label: whole, from: lead, to: lead + s.length, shape: "alone" };
  // (single characters set apart: "1 2" for 12, "1 2 a" for 12a - whether they are set tight enough to be one is the figure's to say)
  const tokens = s.split(/\s+/);
  if (tokens.length >= 2 && tokens.length <= 3 && /^\d( \d)*( [a-z])?$/.test(tokens.join(" "))) {
    const spaced = labelText(tokens.join(""));
    if (spaced) return { label: spaced, from: lead, to: lead + s.length, shape: "spaced" };
  }
  // (the number heading the line, what follows it a compound's: its R group, its yield, its salt)
  const m = /^(\S+?)(?=$|,|;|\s*\(|\s*:|\s*·|\s+[A-Z][\w'′]{0,3}\s*=|\s+[a-z]\s*=)/.exec(s);
  const head = m ? labelText(m[1]) : null;
  if (m && head) {
    const after = s.slice(m[1].length);
    const comma = /^\s*[,;]\s*(.*)$/.exec(after);
    // (a digit after the comma that is no yield nor ratio: a list, a size, a heat; a number of the shape in parentheses: two numbers;
    //  a digit after the colon: a ratio, "1:1 d.r.")
    const list = comma && /^[<>~≤≥]?\s*\d/.test(comma[1]) && !YIELD_OR_RATIO.test(comma[1]);
    const paren = /^\s*\(\s*(\S+?)\s*\)/.exec(after);
    const twoNumbers = paren && labelText(paren[1]) && !/=/.test(paren[1]);
    if (!list && !twoNumbers && !/^\s*%/.test(after) && !/^\s*:\s*\d/.test(after)) return { label: head, from: lead, to: lead + m[1].length, shape: "head" };
  }
  const more = captionSpaced(s, lead);
  if (more) return more;
  // (a name, then its number in parentheses)
  const p = /\(\s*([^()\s]+?)\s*\)\s*[.,;]?$/.exec(s);
  if (p) {
    const before = s.slice(0, p.index);
    const named = labelText(p[1]);
    if (named && /\p{L}{3,}/u.test(before) && !CAPTION_NUMBER.test(before) && before.trim().split(/\s+/).length <= NAME_WORDS && !/[,;]\s*$/.test(before))
      return { label: named, from: lead + p.index, to: lead + s.length, shape: "named" };
  }
  return null;
}

/** A yield after the number and a space, no comma between: "12 85%", "12 92 ee", "12 yield 85%", "12 Yield 80% (75%)". */
const YIELD_AFTER_SPACE = /^(yield\s*)?[<>~]?\d{1,3}(\.\d)?\s*(%|ee\b|yield)/i;

/** A variable after the number and a space, its value cut off or its "=" set as a colon or a dash: "12 R", "12 R1 -", "12 X: Br". */
const VARIABLE_AFTER_SPACE = /^(R|X|Y|Z|Ar)[\d'′]{0,2}\s*([=:\-–−]|$)/;

/** A capitalised word of four letters or more after the number and a space: "12 Lactone A". */
const NAME_AFTER_SPACE = /^[A-Z][a-z]{3,}/;

/** A display item's or an entry's word after the number: "12 Scheme 2" is no caption. */
const ITEM_AFTER = new RegExp(`^(${DISPLAY_ITEMS}|entry|entries|steps?)\\b`, "i");

/** A method's or a condition's single capital letter before the number, then a comma and the yield: "B 12, 80%" - not L, a ligand's: "L 4, 80%". */
const LETTER_BEFORE = /^([A-KM-Z])(\s+)(\S+?),\s*(.*)$/s;

/**
 * The shapes of a caption `captionOf` reads where the number heads its line with no comma, colon or parenthesis after it, tried after
 * the head before those: the number, a space, then its yield ("12 85%", "12 92 ee"), a variable whose value is cut off or set with a
 * colon or a dash ("12 R", "12 R1 -", "12 X: Br"), or a capitalised name of at most `NAME_WORDS` words in all ("12 Lactone A") - no
 * display item's word nor an entry's ("12 Scheme 2"); two or three tokens of at most two characters, at least one of one character,
 * the first beginning with a digit and none a lone letter, that together are one number ("1 2a" for 12a, "1 01" for 101 - never
 * "12 h", "1 23 45"); or a single capital letter, a space, the number, a comma and its yield or ratio ("B 12, 80%": a method's letter),
 * the number's characters only. Whether spaced characters are set tight enough to be one is the figure's to say.
 */
function captionSpaced(s: string, lead: number): { label: string; from: number; to: number; shape: "head" | "spaced" } | null {
  const h = /^(\S+?)\s+(.*)$/s.exec(s);
  const head = h ? labelText(h[1]) : null;
  if (h && head) {
    const rest = h[2];
    const taken = { label: head, from: lead, to: lead + h[1].length, shape: "head" as const };
    if (YIELD_AFTER_SPACE.test(rest) || VARIABLE_AFTER_SPACE.test(rest)) return taken;
    if (NAME_AFTER_SPACE.test(rest) && !ITEM_AFTER.test(rest) && rest.split(/\s+/).length <= NAME_WORDS) return taken;
  }
  const tokens = s.split(/\s+/);
  if (tokens.length >= 2 && tokens.length <= 3 && tokens.every((t) => t.length <= 2) && tokens.some((t) => t.length === 1) && /^\d/.test(tokens[0]) && !tokens.some((t) => /^[a-z]$/.test(t))) {
    const spaced = labelText(tokens.join(""));
    if (spaced) return { label: spaced, from: lead, to: lead + s.length, shape: "spaced" };
  }
  const q = LETTER_BEFORE.exec(s);
  const letter = q ? labelText(q[3]) : null;
  if (q && letter && YIELD_OR_RATIO.test(q[4])) {
    const from = lead + q[1].length + q[2].length;
    return { label: letter, from, to: from + q[3].length, shape: "head" };
  }
  return null;
}

/** An atom's label that is a variable group: R, Ar, X, Y or Z alone with at most two digits or primes after it (R, R1, R', Ar2); or one holding a capital R no lower-case letter follows (OR, NR2, CO2R - never Rh, Br). */
const VARIABLE_ALONE = /^(R|Ar|X|Y|Z)[\d'\u2032]{0,2}$/;

const VARIABLE_IN = /R(?![a-z])/;
export function isVariableLabel(label: string): boolean {
  return VARIABLE_ALONE.test(label) || VARIABLE_IN.test(label);
}
