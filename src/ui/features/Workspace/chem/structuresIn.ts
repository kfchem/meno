/** Some of a drawing taken as a part of it, and the structures that hold given atoms: apart from ./cleanUp, which lays them out. */
import type { Model } from "../store/types";
import { endpointsHeld } from "./endpointsHeld";
import { heldWaysKept } from "./heldGroup";
import { fragmentsHolding } from "./pieces";

/** Some of a structure: these atoms, and the bonds between them. */
export const partOf = (model: Model, ids: Set<number>): Model => heldTogether(model, ids, { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds });

/** `partOf`, of its atoms and the bonds that are on them, already found. */
export function heldTogether(model: Model, ids: ReadonlySet<number>, { atoms, bonds }: Model): Model {
  // (a haptic bond whose ring is not all in the part binds none in it; a residue under its label, taken with only what is at its C=O,
  //  still bonded by that: chem/heldGroup)
  return endpointsHeld(
    heldWaysKept(model, {
      atoms,
      bonds: bonds.filter((b) => ids.has(b.a) && ids.has(b.b)),
    }),
  );
}

/**
 * The structures that hold these atoms, each as a part of the drawing - as *3D structure* makes them (chem/make3d), and as a drawing's
 * atoms are numbered in their own order (utils/drawnNumbers): one function, so that the two agree. A hydrogen bond is no bond of a
 * structure: the drawing's pieces that hold these atoms are taken by every bond drawn - a water a hydrogen bond holds comes with them -
 * and each is then split by the structure's bonds, so what a hydrogen bond alone joins - an enol and a water, an acid's dimer, a salt's
 * ion - is two structures, and neither holds it (CTFILE.md, *Bonds*).
 */
export function structuresIn(model: Model, atoms: Iterable<number>): Model[] {
  const structure = { ...model, bonds: model.bonds.filter((b) => !b.hydrogen) };
  return fragmentsHolding(model, atoms)
    .flatMap((ids) => fragmentsHolding(structure, ids))
    .map((ids) => partOf(structure, ids));
}
