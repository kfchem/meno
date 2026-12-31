/**
 * One molecule brought to its lowest energy from where it is, in MMFF94 or MMFF94s, with what is asked of it held: what a *Minimise with
 * restraints* step of Meno's own asks of its workers (./minimisers, ./minimiseWorker). The field is ../chem/forcefield/mmff, the way down
 * ../chem/forcefield/settle; whether each centre and double bond is still as it came, ../chem/forcefield/stereoKept.
 */
import type { In3d } from "../chem/cip/in3d";
import type { Why } from "../chem/forcefield/lbfgs";
import { mmff } from "../chem/forcefield/mmff";
import type { MmffAtom } from "../chem/forcefield/mmff/molecule";
import type { Variant } from "../chem/forcefield/mmff/parameters";
import type { Missed, Restraint } from "../chem/forcefield/restraints";
import { settled } from "../chem/forcefield/settle";
import { changedFrom, shownBy, type Changed } from "../chem/forcefield/stereoKept";
import { COORDINATION_BOND } from "../chem/molecule";

export type MinimiseAsked = {
  /** The molecule as it came, every hydrogen an atom, its bonds by atom with their orders, its places in angstroms. */
  atoms: readonly MmffAtom[];
  bonds: In3d["bonds"];
  xyz: readonly number[];
  /** Where it starts from, where that is not where it came. */
  start?: readonly number[];
  restraints: readonly Restraint[];
  field: Variant;
  /** The most steps. */
  steps: number;
};

export type MinimiseSaid =
  /** Why it was not begun, and the atoms that is for where it is for some. */
  | { refused: readonly string[]; atoms: readonly number[] }
  | {
      xyz: number[];
      /** The field's own energy there, in kcal/mol, the restraints' not in it. */
      energy: number;
      why: Why;
      missed: Missed;
      /** How many of the field's numbers its rules made, its tables having none. */
      byRule: number;
      /** Each centre and double bond that is no longer as it came. */
      changed: Changed[];
    };

export function minimiseAsked({ atoms, bonds, xyz, start, restraints, field: variant, steps }: MinimiseAsked): MinimiseSaid {
  const field = mmff({ atoms, bonds: bonds.map(({ a1, a2, order }) => (order === COORDINATION_BOND ? { a: a1, b: a2, order: 1, dative: true } : { a: a1, b: a2, order })) }, { variant });
  if ("refused" in field) return field;
  if (start && start.length !== xyz.length) return { refused: ["Where its restraints were first held is not the molecule's atoms"], atoms: [] };
  const made = settled(field.energy, Float64Array.from(start ?? xyz), { restraints, steps });
  if ("refused" in made) return { ...made, atoms: [] };
  const came: In3d = { atoms, bonds, xyz };
  const places = Array.from(made.places);
  return { xyz: places, energy: made.energy, why: made.why, missed: made.missed, byRule: field.told.length, changed: changedFrom(shownBy(came), { ...came, xyz: places }) };
}
