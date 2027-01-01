/** Whether a file gives a molecule's atoms their places, or it is laid out as it is read (./unplaced). */
import type { Molecule } from "../chem/molecule";

/** Whether a molecule's atoms - two or more - all stand at one point: a file written with no coordinates. */
export function unplaced(atoms: readonly { x: number; y: number; z?: number }[]): boolean {
  if (atoms.length < 2) return false;
  const [a] = atoms;
  const near = (p: number, q: number) => Math.abs(p - q) < 1e-6;
  return atoms.every((b) => near(b.x, a.x) && near(b.y, a.y) && near(b.z ?? 0, a.z ?? 0));
}

/**
 * Whether a molecule is whole enough to be laid out: every bond between two
 * of its own atoms, none from an atom to itself, and not cut short - a
 * record that ends before the atoms its counts line gives, whose missing
 * atoms the reader makes up at the origin (CtMolecule's `cut`, where the
 * reader marks it). Laid out, a damaged file's 999 made-up carbons took
 * seconds, and a bond to an atom it lacks threw.
 */
function whole(m: Molecule): boolean {
  if ((m.ct as { cut?: boolean } | undefined)?.cut) return false;
  const n = m.atoms.length;
  return m.bonds.every((b) => b.a1 >= 0 && b.a2 >= 0 && b.a1 < n && b.a2 < n && b.a1 !== b.a2);
}

/** Whether a molecule read is one Meno lays out as it reads it: whole, and given no coordinates. */
export function laidOutAsRead(m: Molecule): boolean {
  return unplaced(m.atoms) && whole(m);
}
