/**
 * A bridged or compact polycycle laid as its parent skeleton lies (docs/LAYOUT-2D.md, *A bridged or compact polycycle lies as its parent
 * skeleton*): which skeleton a piece has, its atoms by locant, and how that skeleton lies - one part at the left, another to its right
 * rising so many degrees, a third below the line between them - are the core's (`skeletonParentsOf`); here only whether a drawing lays
 * it so.
 *
 * The frame is set by the skeleton before anything that hangs from it is weighed, as a steroid's is (./steroidFrame): of the ways a
 * piece is grown, only those that lay each of its skeletons so go on to be set right - or all, where none does. A frame is a turn and a
 * mirror of the same drawing, so this chooses only which way round the drawing lies and which face of it is shown: never the shape of
 * a ring, nor how a cage is drawn in perspective - a mirrored frame shows a cage from its other side, as it always has.
 */
import type { Grown } from "./assemble";
import type { Point } from "./geometry";
import type { Molecule } from "./perceive";
import { skeletonParentsOf, type FoundSkeleton } from "../chem/perception/skeletonParents";
import * as ownMath from "../ownMath";

/**
 * How far, in degrees, the line from the left part to the right may be off the rise the skeleton lies at, and the drawing still lie so:
 * half the lattice's turn of 60, so that of the turns of one drawing one lies so, either way round.
 */
export const SKELETON_WITHIN = 30;

/** The middle of some atoms, where `pos` puts them. */
const middleOf = (atoms: readonly number[], pos: Grown): Point => {
  let x = 0;
  let y = 0;
  for (const a of atoms) {
    const p = pos.get(a)!;
    x += p.x;
    y += p.y;
  }
  return { x: x / atoms.length, y: y / atoms.length };
};

/** How far apart two directions are, in degrees. */
const apart = (u: number, v: number) => Math.abs(((u - v + 540) % 360) - 180);

/** Whether a drawing lays a skeleton as it lies: its right part at the rise from its left one, within `SKELETON_WITHIN`, its third part below that line. */
export function liesAsParent(s: FoundSkeleton, pos: Grown): boolean {
  const [l, r, b] = [middleOf(s.left, pos), middleOf(s.right, pos), middleOf(s.below, pos)];
  const rise = (ownMath.atan2(r.y - l.y, r.x - l.x) * 180) / Math.PI;
  // (below the line from l to r: clockwise of it, the page's y up)
  const below = (r.x - l.x) * (b.y - l.y) - (r.y - l.y) * (b.x - l.x) < 0;
  return apart(rise, s.rise) <= SKELETON_WITHIN && below;
}

/** Each molecule's skeletons, asked of the core once. */
const found = new WeakMap<Molecule, readonly FoundSkeleton[]>();

/** The parent skeletons of a piece, from the core (`skeletonParentsOf`), asked of the molecule's graph and its ring systems. */
export function skeletonsIn(mol: Molecule, piece: readonly number[]): FoundSkeleton[] {
  let all = found.get(mol);
  if (!all) found.set(mol, (all = skeletonParentsOf({ atoms: mol.input.atoms, bonds: mol.bonds }, { around: mol.neighbours, ringSystems: mol.systems })));
  const here = new Set(piece);
  return all.filter((s) => here.has(s.left[0]));
}

/** Of drawings of a piece, those that lay each of its skeletons as it lies - all of them, where none does, or it has none. */
export function skeletonsLaid<T extends { pos: Grown }>(skeletons: readonly FoundSkeleton[], drawings: T[]): T[] {
  if (!skeletons.length) return drawings;
  const laid = drawings.filter((c) => skeletons.every((s) => liesAsParent(s, c.pos)));
  return laid.length ? laid : drawings;
}
