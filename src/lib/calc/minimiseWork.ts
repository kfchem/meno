/**
 * One molecule brought to its lowest energy from where it is, in the force field asked for, with what is asked of it held: what a *Minimise
 * with restraints* step of Meno's own asks of its workers (./minimisers, ./minimiseWorker). Which field it goes by is ../chem/forcefield/fieldFor's
 * to say, the way down ../chem/forcefield/settle's; whether each centre and double bond is still as it came, ../chem/forcefield/stereoKept's.
 */
import type { In3d } from "../chem/cip/in3d";
import type { Why } from "../chem/forcefield/lbfgs";
import type { FieldAtom, FieldBond, Refused } from "../chem/forcefield/field";
import { fieldFor, type FieldName } from "../chem/forcefield/fieldFor";
import type { Missed, Restraint } from "../chem/forcefield/restraints";
import { settled } from "../chem/forcefield/settle";
import { changedFrom, shownBy, type Changed } from "../chem/forcefield/stereoKept";
import { COORDINATION_BOND } from "../chem/molecule";

/** A metal's bond to the middle of a ring, a chain or a double bond, by its atoms. */
type Middle = { metal: number; atoms: readonly number[] };

export type MinimiseAsked = {
  /** The molecule as it came, every hydrogen an atom, its bonds by atom with their orders, a metal's to the middle of a ring, a chain or a double bond apart (`centres`), its places in angstroms. */
  atoms: readonly FieldAtom[];
  bonds: In3d["bonds"];
  centres?: readonly Middle[];
  xyz: readonly number[];
  /** Where it starts from, where that is not where it came. */
  start?: readonly number[];
  restraints: readonly Restraint[];
  field: FieldName;
  /** The most steps. */
  steps: number;
};

export type MinimiseSaid =
  /** Why it was not begun, and the atoms that is for where it is for some. */
  | Refused
  | {
      /** The field it went by; and, where that is not the one asked for, what that one has nothing for, and at which atoms. */
      used: FieldName;
      instead?: Refused;
      xyz: number[];
      /** The field's own energy there, in kcal/mol, the restraints' not in it. */
      energy: number;
      why: Why;
      missed: Missed;
      /** How many of MMFF94's numbers its own rules made, its tables having none. */
      byRule: number;
      /** Each centre and double bond that is no longer as it came. */
      changed: Changed[];
    };

const fieldBond = ({ a1, a2, order }: In3d["bonds"][number]): FieldBond => (order === COORDINATION_BOND ? { a: a1, b: a2, order: 1, dative: true } : { a: a1, b: a2, order });
/** The places of `atoms`' middle, of those in `xyz`. */
const middleAt = (atoms: readonly number[], xyz: readonly number[]) => [0, 1, 2].map((c) => atoms.reduce((s, i) => s + xyz[3 * i + c], 0) / atoms.length);

export function minimiseAsked({ atoms, bonds, centres = [], xyz, start = xyz, restraints, field: asked, steps }: MinimiseAsked): MinimiseSaid {
  if (start.length !== xyz.length) return { refused: ["Where its restraints were first held is not the molecule's atoms"], atoms: [] };
  // (each middle a star, as the field has it, after the molecule's own atoms, no atom of what is given back; none of a ring its bonds hold by each atom already)
  const middles = centres.filter(({ metal, atoms: its }) => !bonds.some(({ a1, a2 }) => (a1 === metal && its.includes(a2)) || (a2 === metal && its.includes(a1))));
  const chosen = fieldFor({ atoms: [...atoms, ...middles.map(() => ({ el: "*" }))], bonds: [...bonds.map(fieldBond), ...middles.map((m, k) => ({ a: m.metal, b: atoms.length + k, order: 1, endpoints: m.atoms }))] }, asked);
  if ("refused" in chosen) return chosen;
  const { field, used, instead } = chosen;
  const made = settled(field.energy, Float64Array.from([...start, ...middles.flatMap((m) => middleAt(m.atoms, start))]), { restraints, steps });
  if ("refused" in made) return { ...made, atoms: [] };
  // (a double bond on a metal by its middle is read as one of two carbons still: which way round it is, asked too)
  const came: In3d = { atoms, bonds, xyz };
  const places = Array.from(made.places.subarray(0, xyz.length));
  return { used, ...(instead ? { instead } : {}), xyz: places, energy: made.energy, why: made.why, missed: made.missed, byRule: used === "UFF" ? 0 : field.told.length, changed: changedFrom(shownBy(came), { ...came, xyz: places }) };
}
