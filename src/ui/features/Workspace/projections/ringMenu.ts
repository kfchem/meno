/**
 * What the menu of an atom or a bond of a structure offers on its rings (docs/EDITOR-2D.md, *Projections*): *Draw as chair* on a flat
 * six-ring - one ring after another of the same structure - and on a structure that holds a projection *Draw flat*, *Flip chair* and
 * *Fuse a chair*. Pure: the drawing and what was right-clicked in, what is offered out; the window runs what is chosen.
 */
import { fragmentOf } from "../chem/cleanUp";
import type { Model } from "../store/types";
import { flipOf, type Flip } from "./flip";
import { chairFromFlat, type FromFlat } from "./fromFlat";
import { fusableBonds } from "./fuse";
import { isProjection, projectedAtoms } from "./projection";

/** What was right-clicked: an atom or a bond, by id, and the atom its structure is found from. */
export type MenuTarget = { kind: "atom" | "bond"; id: number | null; at: number };

/**
 * *Draw as chair* on the flat six-ring right-clicked (`chairFromFlat`): the chair, or why not. A structure that holds a projection already -
 * another of its rings drawn as a chair, a sugar's next unit - keeps it as it lies, moved along whole beside the new chair
 * (`projectedAtoms`); none where the ring right-clicked is itself one, or is no flat six-ring the tool draws.
 */
export function chairOffered(model: Model, target: MenuTarget): FromFlat | { refused: string } | null {
  const ids = fragmentOf(model, target.at);
  const part = { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
  const atom = target.kind === "atom" ? target.id : model.bonds.find((b) => b.id === target.id)?.a;
  if (atom == null) return null;
  return isProjection(model, ids) ? chairFromFlat(part, atom, projectedAtoms(part)) : chairFromFlat(part, atom);
}

/**
 * What the menu offers on a structure that holds a projection (`isProjection`): always *Draw flat*; the ring flip of its one chair, or why
 * not (`flipOf`); and, a ring bond of its one chair right-clicked, that bond to fuse a chair on (`fusableBonds`). None where it holds none.
 */
export function projectionOffered(model: Model, target: MenuTarget): { flip: Flip | null; fuseOn: number | null } | null {
  const ids = fragmentOf(model, target.at);
  if (!isProjection(model, ids)) return null;
  const flip = flipOf(model, ids);
  // (a ring bond of the chair right-clicked: a ring fused on it, the three ways)
  const fuseOn = target.kind === "bond" && target.id != null && fusableBonds(model, ids).includes(target.id) ? target.id : null;
  return { flip, fuseOn };
}
