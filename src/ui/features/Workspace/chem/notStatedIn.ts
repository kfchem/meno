/** Which metals of a structure drawn have ligands it does not state (./make3d gives it on), apart from making anything in 3D. */
import { notStatedAt } from "../../../../lib/chem/ligandsNotStated";
import type { Model } from "../store/types";

/**
 * The atoms of a structure that are a metal whose ligands are not stated (lib/chem/ligandsNotStated): LnPd, MgX, or a metal an L
 * or an X is bonded to. Such a structure has no composition to make in 3D, so none is made: it is left out as a bare atom is, by
 * the same path, and the chemist told why. An atom list (its `list`) is no ligand token.
 */
export function notStatedIn(part: Model): Model["atoms"] {
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const labels = part.atoms.map((a) => (a.list ? "" : a.el));
  const bonds = part.bonds.flatMap((b) => {
    const p = index.get(b.a);
    const q = index.get(b.b);
    return p == null || q == null ? [] : [[p, q] as const];
  });
  return notStatedAt(labels, bonds).map((i) => part.atoms[i]);
}
