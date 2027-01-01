/**
 * The graph the core reads (foundation part 1, design 3.2): atoms, bonds between them, and a configuration riding on it as given - a
 * centre's, a double bond's, an axis's - until it is stored apart. It is the layout's input without what is an instruction to the layout.
 * The layout and the other readers name it again for themselves (`LayoutAtom` is a `ChemAtom` with its `linear`); structurally they are one.
 */
import type { Axial, CisTrans, Tetrahedral } from "./stereo/types";

export type ChemAtom = {
  el: string;
  charge?: number;
  hs?: number;
  /** Its configuration, where it is a stereocentre. */
  tetra?: Tetrahedral;
  /**
   * For a star ("*") at the centre of a pi system bound to a metal through
   * all its atoms (a haptic bond): the system's atoms.
   */
  pi?: readonly number[];
};

/**
 * A bond between two atoms, by index, of an order - 4 is an aromatic bond, made only by the aromatic forms - and, a double bond, its
 * configuration; a quadruple bond is of order 3, and said so (`isQuadruple`); and, a bond from an end of an allyl on a metal to a group,
 * the group's side (./allylEnds).
 */
export type ChemBond = { a: number; b: number; order: number; stereo?: CisTrans; quadruple?: true; allyl?: "syn" | "anti" };

/**
 * Whether a bond is a quadruple bond: held as a bond of order 3 that is said to be one, never as an order of 4, which is an aromatic
 * bond's everywhere - so that what knows of no such bond reads a triple one, a linear end and all. On a bond of any other order the word
 * says nothing.
 */
export const isQuadruple = (b: { order?: number; quadruple?: boolean }): boolean => b.order === 3 && !!b.quadruple;

/** The bonding pairs a bond of a whole order is: its order, and a quadruple bond's four. */
export const bondingPairs = (b: { order: number; quadruple?: boolean }): number => (isQuadruple(b) ? 4 : b.order);

/**
 * A bond's order as a text tells it from another: its number, and for a quadruple bond, of order 3, "3q". What a structure's symmetry and
 * identity read it by, and every key that says whether a structure has changed: a triple bond made a quadruple one is another structure,
 * and a structure without such a bond has the key its bonds' orders alone give it. A group on an allyl's end is on a side of it,
 * "1syn" or "1anti" (./allylEnds).
 */
export const orderSaid = (b: { order: number; quadruple?: boolean; allyl?: "syn" | "anti" }): string => (isQuadruple(b) ? "3q" : b.allyl ? `${b.order}${b.allyl}` : `${b.order}`);

/**
 * Whether a drawn bond is a bond of the structure: a covalent bond is, and a coordination bond; a hydrogen bond, drawn between a donor's H
 * and an acceptor (dotted, GR-1.8), is not - it closes no ring, joins no two molecules into one, and takes no place round an atom.
 */
export const ofTheStructure = (b: { hydrogen?: boolean }): boolean => !b.hydrogen;

export type ChemGraph = {
  atoms: readonly ChemAtom[];
  bonds: readonly ChemBond[];
  /** Its axes of chirality (BINAP's, an allene's), a biaryl's shown by a wedge. */
  axes?: readonly Axial[];
};
