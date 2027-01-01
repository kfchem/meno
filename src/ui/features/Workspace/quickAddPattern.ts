/**
 * A pattern, a SMARTS, typed in Quick Add's field (docs/EDITOR-2D.md, *A pattern typed in the field*): when a text is looked for as one,
 * the rows that offer what it matches to be selected, and what is said where it matches nothing or cannot be read.
 */
import { readSmarts, smartsErrorSaid } from "../../../lib/chem/smarts";
import type { PatternFound } from "./chem/patternPlaces";
import type { FieldRead, FieldReading, Refused } from "./quickAddSmiles";

/** What a pattern matches, as one selection: the atoms and bonds of the structures drawn; the atoms of one molecule in 3D; or several molecules in 3D, whole. */
export type PatternPick = { of: "drawn"; atoms: readonly number[]; bonds: readonly number[] } | { of: "atoms3d"; id: number; atoms: readonly number[] } | { of: "molecules3d"; ids: readonly number[] };
/** A pattern typed in the field, and what of the page it would select: in so many places of so many structures - at least, where a search was stopped. */
export type PatternReading = { typed: string; as: "pattern"; pick: PatternPick; places: number; structures: number; atLeast: boolean };

/** What the field does with a pattern typed in it: looks for it on the page as it is now and, on Enter, selects what it matches (utils/patternTyped). */
export type PatternTyped = { find: (text: string, signal: AbortSignal) => Promise<PatternFound>; draw: (r: PatternReading) => void };

/**
 * What only a pattern has in its brackets: a sign that joins tests, an atomic number, a pattern inside, or a count that no SMILES has
 * ([NX3], [R2], [*H]) - and not what a name has there: bicyclo[2.2.1], benzo[a], dibenzo[b,d], [1,2,4]triazolo[1,5-a].
 */
const PATTERN_ONLY = /\[[^\]]*(?:[;&!]|#\d|\$\(|,[A-Z#*]|(?:[A-Z*]|^)[XDRvxr]\d|\[[XDRvxr]\d)|\[[XDRvxr]\d/;

/**
 * How the field's text is taken, beside what else it reads as: looked for on the page (`look`) - `alone`, where it is nothing else, so that
 * it is said where nothing matches, and `plain` where it can be meant as nothing else; not read, and why, where it is plainly meant as one; or as no pattern (null). A name the dictionary,
 * a template or an entry has is that and no pattern, though its letters might be read as one: Ac, Ph.
 */
export function asPattern(text: string, read: FieldRead): { look: true; alone: boolean; plain: boolean } | { why: string } | null {
  const t = text.trim();
  if (!t) return null;
  const plainly = PATTERN_ONLY.test(t);
  const others = read.readings.filter((r) => r.as !== "words");
  const smiles = others.some((r) => r.as === "smiles");
  if (others.length && !smiles && !plainly) return null;
  try {
    readSmarts(t);
  } catch (e) {
    return plainly && !others.length ? { why: smartsErrorSaid(e) } : null;
  }
  return { look: true, alone: !others.length, plain: plainly };
}

/** What a pattern found offers: what it matches in the structures drawn, then in 3D - one molecule's atoms, or, in several, the molecules, as the page has the atoms of one selected at a time (store/oneSelection). */
export function patternReadings(typed: string, { drawn, solid }: PatternFound): PatternReading[] {
  const out: PatternReading[] = [];
  if (drawn.places) out.push({ typed, as: "pattern", pick: { of: "drawn", atoms: drawn.atoms, bonds: drawn.bonds }, places: drawn.places, structures: drawn.structures, atLeast: drawn.untold > 0 });
  const [one] = solid.in;
  const places = solid.in.reduce((n, m) => n + m.places, 0);
  if (one) out.push({ typed, as: "pattern", pick: solid.in.length === 1 ? { of: "atoms3d", id: one.id, atoms: one.atoms } : { of: "molecules3d", ids: solid.in.map((m) => m.id) }, places, structures: solid.in.length, atLeast: solid.untold > 0 });
  return out;
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
/** A pattern's row, in words. */
export function patternSaid(r: PatternReading): string {
  const least = r.atLeast ? "at least " : "";
  if (r.pick.of === "molecules3d") return `Select what holds it in 3D: ${least}${r.structures} molecules`;
  const where = r.pick.of === "drawn" ? many(r.structures, "structure", "structures") : "1 molecule in 3D";
  return `Select what matches: ${least}${many(r.places, "place", "places")} in ${where}`;
}

/** What is said, quietly, where nothing matches - or where it could not be told of all. */
export function nothingMatches({ drawn, solid }: PatternFound): string {
  const untold = drawn.untold + solid.untold;
  return untold ? `nothing found, and ${many(untold, "structure", "structures")} could not be searched to the end` : "nothing on the page matches";
}

const refusedAs = (why: string): Refused => ({ head: "Pattern", headIsFormula: false, why });

/** What the field's text reads as with the pattern it is: what it matches after the SMILES it is too, before words to be set at a point; what else was refused of it gone where it matches; and, where it is nothing else, that nothing matches or why it is not read. */
export function withPattern(text: string, read: FieldRead, found: PatternFound | null): FieldRead {
  const as = asPattern(text, read);
  if (!as) return read;
  if ("why" in as) return read.readings.length ? read : { ...read, refused: refusedAs(as.why) };
  const rows = found ? patternReadings(text, found) : [];
  if (rows.length) {
    const words = read.readings.findIndex((r) => r.as === "words" && !r.over);
    const at = words < 0 ? read.readings.length : words;
    const readings: FieldReading[] = [...read.readings.slice(0, at), ...rows, ...read.readings.slice(at)];
    return { ...read, readings, group: read.refused ? null : read.group, refused: null };
  }
  return found && as.alone && !read.readings.length ? { ...read, refused: refusedAs(nothingMatches(found)) } : read;
}
