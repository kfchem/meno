import { halogens, metal } from "./perception/elements";

/**
 * A formula with its charge written behind it, as chemists type an ion: SO42-, SO4 2-, SO4(2-), Fe3+, Fe+++, [Fe(CN)6]3-. One rule, asked
 * wherever such a text is set or read - a label (./abbreviations `labelRuns`, ./layout2d), a label on its bonds (./labelOnBonds), words
 * (./captions), an atom's label as it is typed (utils/labelTyping) - so that the figure that goes with the sign is the same figure in
 * each. Two readings of one text are told apart by what the elements can be, never by a guess: where that does not tell, the figure is
 * the formula's count.
 */

const SIGN = "[+\\-\\u2212]";
/** What says the charge: in parentheses or not, behind a space or not, a figure and a sign, or the sign as often as it counts. */
const WRITTEN = new RegExp(`^([^\\s^]*[\\p{L}\\d)\\]])(?:\\s?\\(([1-9]\\d?)?(${SIGN})\\)|\\s([1-9]\\d?)?(${SIGN})|\\^([1-9]\\d?)?(${SIGN})|(${SIGN})\\8*)$`, "u");

/**
 * The figures at the end of `body`, a formula before its sign, that go with the sign and are no count: a metal's one - Fe3+, M2+, Ln3+; a
 * bracket's - [Fe(CN)6]4-; of two or more, the last, 2 to 9 - SO42-. (A charge is never written 0 or 1, nor a count of 1: C60- is C60 with
 * its charge, C10H15- C10H15 with its. A cage of carbons, C84-, keeps both its figures.)
 */
export function chargeFigures(body: string): string {
  const ion = /^(\p{Lu}\p{Ll}?)(\d)$/u.exec(body);
  if (ion && (metal.has(ion[1]) || ion[1] === "M" || ion[1] === "Ln")) return ion[2];
  const bracket = /\](\d+)$/.exec(body);
  if (bracket) return bracket[1];
  const last = /(\d+)([2-9])$/.exec(body);
  return !last || last[1] === "1" || /^C\d\d$/.test(body) ? "" : last[2];
}

/** `text` as its formula and the charge written behind it, or null where it ends in no sign. What says the charge is the text from the formula's end on. */
export function chargeWritten(text: string): { body: string; charge: number } | null {
  const m = WRITTEN.exec(text);
  if (!m) return null;
  const sign = m[3] ?? m[5] ?? m[7] ?? m[8];
  const times = m[8] ? text.length - m[1].length : 1;
  const figures = m[8] && times === 1 ? chargeFigures(m[1]) : "";
  const n = Number(m[2] ?? m[4] ?? m[6] ?? (figures || times));
  // (a charge of none, [Ru(bpy)3]0+, is none)
  if (!n) return null;
  return { body: m[1].slice(0, m[1].length - figures.length), charge: sign === "+" ? n : -n };
}

/** The most negative charge an atom of a nonmetal has: its shell full. */
const FULL: Readonly<Record<string, number>> = { H: 1, B: 5, C: 4, Si: 4, Ge: 4, N: 3, P: 3, As: 3, Sb: 3, O: 2, S: 2, Se: 2, Te: 2 };
/** The nonmetals that are no ion of two positive charges or more. */
const NEVER_TWICE: ReadonlySet<string> = new Set(["H", "F", "O"]);

/** Whether an atom of `el` by itself can have this charge: Fe 3+, O 2-, N 3- - no I 3-, which is three iodines and a minus, no H 2+ and nothing of ten or more. */
export function elementHasCharge(el: string, charge: number): boolean {
  if (Math.abs(charge) > 9) return false;
  if (charge < 0) return -charge <= (halogens.has(el) ? 1 : (FULL[el] ?? 9));
  return charge < 2 || !NEVER_TWICE.has(el);
}

/** The charge an atom of a nonmetal has as an ion in a salt: O 2-, N 3-, Cl -; null for a metal and for one that has none. */
export const anionCharge = (el: string): number | null => (halogens.has(el) ? -1 : /^(?:O|S|Se|Te)$/.test(el) ? -2 : /^(?:N|P|As)$/.test(el) ? -3 : null);

/**
 * Ions written side by side, a space between them - Na+ Cl-, Ca2+ 2Cl-, NMe3+ Cl- -: each as it is written, with the figure before it that
 * says how many there are. Null where there is one alone, or anything there is no ion.
 */
export function ionsBeside(text: string): { ion: string; before: string }[] | null {
  const written = text.split(" ").reduce<string[]>((out, t) => (out.length && /^(?:[1-9]\d?)?[+\-\u2212]$/.test(t) ? [...out.slice(0, -1), `${out[out.length - 1]} ${t}`] : [...out, t]), []);
  if (written.length < 2) return null;
  const ions = written.map((t) => /^((?:[2-9]|[1-9]\d)?)([\p{Lu}[(].*)$/u.exec(t));
  return ions.every((m) => m && chargeWritten(m[2])) ? ions.map((m) => ({ before: m![1], ion: m![2] })) : null;
}
