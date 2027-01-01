/**
 * A molecule in 3D's atom-map numbers as a file holds them (docs/FILE-IO.md,
 * *Atom numbers in files*): its atoms are written in its own order - the
 * order its file or its making gave it, which a map never changes - and
 * each mapped atom's number goes in the format's own field for it, a
 * molfile's atom-atom mapping column.
 */
import type { Molecule3D } from "../store/types";
import { atomNumbersOf } from "./atomNumbers";

/**
 * A molecule in 3D's atoms as a writer is given them (`atoms`, one for each
 * of its atoms, in its own order), each given its atom-map number in the
 * frame written - as its ball shows it, from the one place a map number is
 * given (utils/atomNumbers `atomNumbersOf`): a conformer may put two alike
 * atoms each in the other's place, and their numbers go with them. An atom
 * with no map number is as it was. The frame as the writers take it: the
 * first, or one of those after it, held within those it has.
 */
export function mapNumbersWritten<A extends object>(
  atoms: readonly A[],
  m: Pick<Molecule3D, "atoms" | "frames" | "mapFrames">,
  frame?: number,
): (A & { map?: number })[] {
  const n = m.atoms.length;
  const count = 1 + (m.frames ?? []).filter((f) => f.length === 3 * n).length;
  const k = Math.min(Math.max(0, Math.round(frame ?? 0)), count - 1);
  const numbers = atomNumbersOf(m, "map", k);
  return atoms.map((a, i) => (numbers[i] > 0 ? { ...a, map: numbers[i] } : a));
}
