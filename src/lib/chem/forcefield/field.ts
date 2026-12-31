/**
 * What every force field gives: made once for a molecule, it says in a chemist's words what it cannot do and what it took in place of
 * something it has not, and gives the energy and its gradient at any places of the atoms. A minimiser takes `energy` as it is.
 */
import type { Radical } from "../molecule";

export type FieldAtom = { el: string; charge?: number; radical?: Radical };
/** A bond by its atoms' indices, its order as drawn; a donor's to a metal `dative`; one to a ring or chain bound through all its atoms with those atoms (`endpoints`). */
export type FieldBond = { a: number; b: number; order: number; dative?: boolean; endpoints?: readonly number[] };
/** A molecule, or several: every hydrogen an atom. */
export type FieldMolecule = { atoms: readonly FieldAtom[]; bonds: readonly FieldBond[] };

/** The kinds of term a field may have, each by its own field's name for it. */
export type TermKind = "bonds" | "angles" | "stretch-bends" | "out of plane" | "inversions" | "torsions" | "van der Waals" | "charges";

/** A field; `Kind`, the kinds of term it always gives, where the field is known. */
export type ForceField<Kind extends TermKind = never> = {
  /** The field's name, as shown. */
  name: string;
  /** What it did that is not plain: a type taken for want of the right one, a bond order shared, a number made by a rule. Each a sentence. */
  told: readonly string[];
  /** The energy (kcal/mol) of the atoms at `x` (three coordinates each, in angstroms), its gradient written into `g`. Nothing is made in a call. */
  energy(x: Float64Array, g: Float64Array): number;
  /** The energy at `x` by kind of term. */
  parts(x: Float64Array): Readonly<Record<Kind, number> & Partial<Record<TermKind, number>>>;
};

/** Why a field cannot be made for a molecule: each reason a sentence, and the atoms they are for (none where the whole is meant) - and those of each reason (`each`), where the field tells them apart. */
export type Refused = { refused: readonly string[]; atoms: readonly number[]; each?: readonly (readonly number[])[] };
