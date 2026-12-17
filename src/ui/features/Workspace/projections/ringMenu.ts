/**
 * What the menu of an atom or a bond of a structure offers on its rings (docs/EDITOR-2D.md, *Projections*): *Draw as chair* on a flat
 * six-ring - one ring after another of the same structure - and on a structure that holds a projection *Draw flat*, *Flip chair* and
 * *Fuse a chair*; and what a menu on some rings offers on just those (`onRingsOffered`). Pure: the drawing and what was right-clicked in,
 * what is offered out; the window runs what is chosen.
 */
import { fragmentOf } from "../chem/cleanUp";
import type { Model } from "../store/types";
import { chairsIn } from "./chair";
import { type Flip } from "./flip";
import { chairFromFlat, type FromFlat } from "./fromFlat";
import { fusableBonds } from "./fuse";
import { chairsAsked, deepRings, flipsAsked, flipsOn } from "./onRings";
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
 * What the menu offers on a structure that holds a projection (`isProjection`): always *Draw flat*; the ring flip of every chair of it, or
 * why not (`flipsOn`); and, a ring bond of its one chair right-clicked, that bond to fuse a chair on (`fusableBonds`). None where it holds
 * none.
 */
export function projectionOffered(model: Model, target: MenuTarget): { flip: Flip | null; fuseOn: number | null } | null {
  const ids = fragmentOf(model, target.at);
  if (!isProjection(model, ids)) return null;
  const flip = flipsOn(model, chairsIn(model, ids));
  // (a ring bond of the chair right-clicked: a ring fused on it, the three ways)
  const fuseOn = target.kind === "bond" && target.id != null && fusableBonds(model, ids).includes(target.id) ? target.id : null;
  return { flip, fuseOn };
}

/** What a menu on some rings offers on just those: the flat six-rings drawn as chairs (or why not), the chairs flipped, and the rings drawn with depth to lay flat. */
export type OnRings = { asChair: true | { refused: string } | null; flip: boolean; deep: number[][] };

/**
 * What a menu on the rings `rings` offers on them (docs/EDITOR-2D.md, *Projections*): a ring right-clicked inside, or the rings a selection
 * holds whole - every ring outside them keeping its form. *Draw as chair* where a flat six-ring of them is one the tool draws, or why none
 * can be (`chairsAsked`); *Flip chair* where one of them is a chair of the tool's (`flipsAsked`); and the rings of them drawn with depth that
 * *Draw flat* lays flat (`deepRings`). None where nothing is offered on them. Read as the menu opens: what each row does is worked out once it
 * is chosen (`chairsOn`, `flipsOn`, ./flatBeside).
 */
export function onRingsOffered(model: Model, rings: readonly (readonly number[])[]): OnRings | null {
  if (!rings.length) return null;
  const asChair = chairsAsked(model, rings);
  const flip = flipsAsked(model, rings);
  const deep = deepRings(model, rings);
  return asChair || flip || deep.length ? { asChair, flip, deep } : null;
}
