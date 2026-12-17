/**
 * Why a SMILES cannot be read, in a few plain words about the SMILES itself: a formula written for it, a ring left open, a parenthesis
 * or bracket not closed, a symbol that is no element or wants brackets, an atom with more bonds than it can take. Meno's own words, for
 * the faults Meno's own reader finds (./smiles `readSmiles`, ./smilesError `SmilesError`), and the sentence a person is given of one
 * (`notReadSaid`). Nothing here is any program's.
 */
import { elementOf } from "./elements";
import { ionic } from "./perception/elements";
import { implicitHydrogens } from "./molecule";
import type { SmilesError } from "./smilesError";

/** The atoms a SMILES may write without brackets. */
const ORGANIC = new Set(["B", "C", "N", "O", "P", "S", "F", "Cl", "Br", "I", "b", "c", "n", "o", "p", "s", "*"]);
/** A text written as a formula - SnCl4, C6H6, H2O: element symbols, each once, a count after one of them at least. */
const FORMULA = /^(?:[A-Z][a-z]?\d*)+$/;
const HALOGENS = new Set(["F", "Cl", "Br", "I"]);

/** One of the 118 elements, by its symbol as written (case and all). */
const isElement = (symbol: string): boolean => elementOf(symbol) != null;

/** 1st, 2nd, 3rd, 4th... */
export function ordinal(k: number): string {
  const tens = k % 100;
  const suffix = tens >= 10 && tens <= 20 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[k % 10] ?? "th";
  return `${k}${suffix}`;
}

/** An atom's symbol and charge as written: O-, N+, Fe2+. */
export function withCharge(symbol: string, q: number): string {
  return symbol + (q === 0 ? "" : (Math.abs(q) === 1 ? "" : String(Math.abs(q))) + (q > 0 ? "+" : "-"));
}

/** The elements of a text that reads like a formula, with their counts, in order - or null. */
export function asFormula(text: string): [string, number][] | null {
  if (!FORMULA.test(text)) return null;
  const parts = [...text.matchAll(/([A-Z][a-z]?)(\d*)/g)].map((m) => [m[1], m[2] ? Number(m[2]) : 1] as [string, number]);
  const names = parts.map(([name]) => name);
  if (new Set(names).size !== names.length || !names.every(isElement)) return null;
  return Math.max(...parts.map(([, n]) => n)) >= 2 ? parts : null;
}

/**
 * A SMILES offered for a formula's parts, before it is read: a halide's of one atom - a salt of groups 1 and 2 as ions,
 * [Mg+2].[Cl-].[Cl-], where as many halogens as its charge; any other, each halogen bonded to the one atom, SnCl4 as
 * Cl[Sn](Cl)(Cl)Cl - none for any other. A SMILES for it, not the one: a formula does not say how its atoms are bonded (AlCl3 is
 * two in one as a solid). Offered only where it reads (./smiles `readSmiles`).
 */
export function formulaSmiles(parts: [string, number][]): string | null {
  if (!(parts.length === 2 && parts[0][1] === 1 && parts[0][0] !== "H" && HALOGENS.has(parts[1][0]))) return null;
  const [[centre], [x, n]] = parts;
  const charge = ionic.get(centre);
  if (charge != null) return n === charge ? `[${centre}+${charge > 1 ? charge : ""}]` + `.[${x}-]`.repeat(n) : null;
  const atom = ORGANIC.has(centre) ? centre : `[${centre}]`;
  return x + atom + `(${x})`.repeat(Math.max(0, n - 2)) + x;
}

/** What a formula typed is told: a SMILES for it, where one that reads is offered (`formulaSmiles`), else what a SMILES writes. */
export function formulaSentence(smiles: string | null): string {
  return smiles ? `it reads like a formula; a SMILES for it is ${smiles}` : "it reads like a formula; a SMILES writes the atoms and how they are bonded, as CCO for ethanol";
}

/**
 * Why an aromatic ring - its atoms by their places among the SMILES's (0
 * the first) - cannot be read as written: "its aromatic ring of 5 atoms
 * (1, 2, 3, 4 and 5) cannot have alternating double bonds". One sentence,
 * wherever Meno's reader finds it (lib/chem/kekulize `aromaticRefusal`).
 */
export function ringCannotAlternate(atoms: readonly number[]): string {
  const ring = [...atoms].sort((a, b) => a - b);
  const listed = ring.length === 1 ? String(ring[0] + 1) : ring.slice(0, -1).map((a) => String(a + 1)).join(", ") + ` and ${ring[ring.length - 1] + 1}`;
  return `its aromatic ring of ${ring.length} ${ring.length === 1 ? "atom" : "atoms"} (${listed}) cannot have alternating double bonds`;
}

/**
 * What typed input is told where Meno's own reader refuses its aromatic ring (`ringCannotAlternate`): where an atom of the ring is
 * written with both an H and a charge (`chargedWithH`, by place, as c1cc[cH+]cc1's [cH+]), that this leaves it no double bond -
 * the place to look, since its H may be one too many as well as one too few; else what is likely left out of it.
 */
export function typedRingRefused(atoms: readonly number[], chargedWithH: readonly number[] = []): string {
  const at = chargedWithH.filter((a) => atoms.includes(a)).sort((a, b) => a - b);
  if (!at.length) return `${ringCannotAlternate(atoms)}: is a charge or an H missing?`;
  const listed = at.length === 1 ? `atom ${at[0] + 1} is` : `atoms ${at.slice(0, -1).map((a) => a + 1).join(", ")} and ${at[at.length - 1] + 1} are`;
  return `${ringCannotAlternate(atoms)} as written: ${listed} written with an H and a charge, which leave no room for a double bond`;
}

/**
 * The atoms written with both an H and a charge whose bonds and H then fill their valence, by place (a ring's [cH+] or [cH-], of
 * two ring bonds and its H: three, all a charged carbon holds - the room left judged as the Kekulé form judges it, by
 * `implicitHydrogens`): where `typedRingRefused` says to look. Not a pyridinium's [nH+], which has room for its double bond.
 */
export function chargedWithH(atoms: readonly { el: string; hs?: number; charge?: number }[], bonds: readonly { a1: number; a2: number }[]): number[] {
  const degree = atoms.map(() => 0);
  for (const b of bonds) {
    degree[b.a1]++;
    degree[b.a2]++;
  }
  return atoms.flatMap((a, i) => (a.hs && a.charge && implicitHydrogens(a.el, degree[i] + a.hs, a.charge) <= 0 ? [i] : []));
}

/**
 * A SMILES Meno's reader refuses, said as a person is told it: "This SMILES could not be read: <why>." - its why the reader's
 * (`fault`), with no opening of its own. Where it is in the text is not said in words: the field it was typed in selects it.
 */
export function notReadSaid(fault: Pick<SmilesError, "message">): string {
  return `This SMILES could not be read: ${endedOnce(fault.message)}`;
}

/**
 * A SMILES Meno's reader refuses, as the error a structure asked for from it fails with: what a person is told (`notReadSaid`), and
 * where the fault is in the text given (`at`, zero-based, and `length`, the characters at fault) - what Quick Add's field selects.
 */
export class SmilesNotRead extends Error {
  readonly at: number;
  readonly length: number;
  constructor(fault: Pick<SmilesError, "message" | "at" | "length">) {
    super(notReadSaid(fault));
    this.name = "SmilesNotRead";
    this.at = fault.at;
    this.length = fault.length;
  }
}

/** A sentence given one mark at its end: a full stop, unless it already ends on one - a why that asks ends on its own question mark. */
export const endedOnce = (said: string): string => (/[.?!]$/.test(said) ? said : `${said}.`);
