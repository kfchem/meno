/**
 * The force field for a molecule, whichever is chosen: the chosen one, or, where it refuses, the Universal Force Field for the whole
 * molecule, which refuses only what is no structure. Never two fields in one molecule, and one field for all its conformers: their energies
 * are of one kind only so. A field depends on the atoms and bonds alone, so whoever asks once has it for every conformer.
 */
import type { FieldMolecule, ForceField, Refused } from "./field";
import { mmff } from "./mmff";
import { uff, type UffOptions } from "./uff";

export type FieldName = "MMFF94" | "MMFF94s" | "UFF";
/** The field, the name of the one used, and, where that is not the one chosen, why: each reason a sentence. */
export type Chosen = { field: ForceField; used: FieldName; why: readonly string[] };

/** The field `chosen` for `molecule`, or UFF in its place; refused only where the molecule is no structure. */
export function fieldFor(molecule: FieldMolecule, chosen: FieldName, options: UffOptions = {}): Chosen | Refused {
  // (deuterium and tritium are hydrogen to a force field)
  const plain = molecule.atoms.some((a) => a.el === "D" || a.el === "T") ? { ...molecule, atoms: molecule.atoms.map((a) => (a.el === "D" || a.el === "T" ? { ...a, el: "H" } : a)) } : molecule;
  const first = chosen === "UFF" ? null : mmff(plain, { variant: chosen });
  if (first && !("refused" in first)) return { field: first, used: chosen, why: [] };
  const field = uff(plain, options);
  if ("refused" in field) return field;
  return { field, used: "UFF", why: first ? [`${chosen} cannot do this molecule, so UFF is used for the whole of it.`, ...first.refused] : [] };
}
