import type { StructureBond } from "./ligands";
import type { SmilesAtom } from "./smiles";

/**
 * Among the neighbours of a group's stereocentre (`SmilesAtom.tetra`), the
 * atom outside that the group is attached to: what stood as "*" in its
 * SMILES. No atom of the group, so no index, and no H (-1): which atom it is
 * is known only where the group is put on something (`movedAtom`).
 */
export const OUTSIDE = -4;

/**
 * A bond of a structure moved into another by `to` (each atom's new index,
 * or none): its atoms, its pi system's, and its cis or trans's refs - a ref
 * of -1, the atom outside that the structure is attached to, given as
 * `outside` where the caller knows it. Its cis or trans is dropped only
 * where a ref has no place.
 */
export function movedBond(b: StructureBond, to: (i: number) => number | undefined, outside?: number): StructureBond {
  const { cisTrans, ...rest } = b;
  const moved: StructureBond = { ...rest, a1: to(b.a1)!, a2: to(b.a2)!, ...(b.endpoints ? { endpoints: b.endpoints.map((e) => to(e)!) } : {}) };
  if (!cisTrans) return moved;
  const refs = cisTrans.refs.map((r) => (r === -1 ? outside : to(r)));
  return refs[0] != null && refs[1] != null ? { ...moved, cisTrans: { refs: [refs[0], refs[1]], cis: cisTrans.cis } } : moved;
}

/**
 * An atom of a structure moved into another by `to`, as `movedBond` moves a
 * bond: its configuration's neighbours by their new indices, its H (-1) as it
 * was, and the atom outside that the structure is attached to (`OUTSIDE`)
 * given as `outside` - that atom's index, or -1 where an H stands there: a
 * configuration has its H last, and its sense turned as the order is. Its
 * configuration is dropped where a neighbour has no place, or where it has
 * two H, which is no centre.
 */
export function movedAtom<A extends SmilesAtom>(a: A, to: (i: number) => number | undefined, outside?: number): A {
  const { tetra, ...others } = a;
  const rest = others as A;
  if (!tetra) return rest;
  const out = tetra.neighbours.indexOf(OUTSIDE);
  const moved = tetra.neighbours.map((n) => (n === OUTSIDE ? outside : n === -1 ? -1 : to(n)));
  if (moved.some((n) => n == null) || moved.filter((n) => n === -1).length > 1) return rest;
  const neighbours = moved as number[];
  if (out < 0 || outside !== -1) return { ...rest, tetra: { neighbours, volume: tetra.volume } };
  const past = neighbours.length - 1 - out;
  neighbours.push(...neighbours.splice(out, 1));
  return { ...rest, tetra: { neighbours, volume: past % 2 ? (-tetra.volume as 1 | -1) : tetra.volume } };
}
