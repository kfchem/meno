/**
 * What an atom's symbol stands for, with its bonds and its charge: the element, or a group that is written by the same letters. The one
 * place this is decided: the file writer, the SMILES, a formula, identity, R and S and every other reader of a drawing's atoms ask here.
 *
 * - He, Ne and Ar form no bonds: with one drawn, the symbol is no element's. Ar is an aryl group's symbol as well as argon's (IUPAC
 *   GR-9.2; docs/CTFILE.md, *Abbreviations*).
 * - Y is yttrium's symbol and a variable's (the maintainer, 2026-10-17): with one bond, in a substituent's place, it stands for a group
 *   as X and Z do; alone, or with several bonds, it is yttrium. A bond that only a metal takes - lent to it by a donor, or to a whole
 *   ring - is no substituent's.
 * - A group's symbol carries no charge: with one, it is the element's ion - Y3+, or HeH+ and ArH+, which are drawn with a bond.
 * - A hydrogen bond is no bond of a structure, and does not count.
 *
 * A symbol that stands for a group is read as any label is that names no group Meno has the atoms of - R, X -: "*" in a SMILES, no
 * formula, a label in a file. Pure.
 */

/** The elements that form no bonds. */
const NO_BONDS: ReadonlySet<string> = new Set(["He", "Ne", "Ar"]);
/** The elements whose symbol is a variable's too. */
const VARIABLES: ReadonlySet<string> = new Set(["Y"]);

/** An atom as far as this asks: a group it holds under its label (`abbrev`) or a list of elements is read as that. */
export type SymbolAtom = { id: number; el: string; charge?: number; abbrev?: unknown; list?: unknown };
/** A bond as far as this asks: its atoms by id, and whether it is one of its own kind. */
export type SymbolBond = { a: number; b: number; hydrogen?: boolean; dative?: boolean; coordination?: boolean; endpoints?: readonly number[] };

/** Whether a symbol is an element's that can stand for a group too, by its bonds. */
export const eitherSymbol = (el: string): boolean => NO_BONDS.has(el) || VARIABLES.has(el);

const NONE: ReadonlySet<number> = new Set();

/** The atoms of a drawing, by id, whose symbol is an element's and stands for a group there. */
export function groupSymbols(model: { atoms: readonly SymbolAtom[]; bonds: readonly SymbolBond[] }): ReadonlySet<number> {
  const asked = model.atoms.filter((a) => eitherSymbol(a.el) && !a.charge && !a.abbrev && !a.list);
  if (!asked.length) return NONE;
  const bonds = new Map(asked.map((a) => [a.id, [] as SymbolBond[]]));
  for (const b of model.bonds) if (!b.hydrogen) for (const i of [b.a, b.b]) bonds.get(i)?.push(b);
  const plain = (b: SymbolBond) => !b.dative && !b.coordination && !b.endpoints?.length;
  return new Set(asked.filter((a) => (NO_BONDS.has(a.el) ? bonds.get(a.id)!.length > 0 : bonds.get(a.id)!.length === 1 && bonds.get(a.id)!.every(plain))).map((a) => a.id));
}
