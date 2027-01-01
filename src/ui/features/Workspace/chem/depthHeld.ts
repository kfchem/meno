/**
 * A ring in perspective drawn with no depth and recognised as one (lib/chem/perception/projection/depth) is read by the convention - the lower atoms of a
 * mostly-horizontal ring the nearer - which follows the page. A move of Meno's that turns the drawing on the page, or turns it over, would
 * so read another compound: turned half round, or turned over left for right, its mirror image. So before such a move the depth the reading
 * worked out is stored on its atoms, and the move carries it as it carries any depth drawn: the compound is kept (docs/EDITOR-2D.md,
 * *Drawn in perspective*). Clean-up, which leaves the drawing where it is, stores none.
 */
import type { Atom, Model } from "../store/types";
import { withRecognisedDepth } from "../../../../lib/chem/perception/projection/depth";
import { cageViews } from "../../../../lib/layout/recognised";
import { fragmentsHolding } from "./pieces";
import { partOf } from "./structuresIn";
import { drawingOf } from "./drawing";
import type { WorkspaceDocument } from "../document";

/** A depth the reading worked out for an atom, and whether the atom is a stereocentre the drawing itself shows: one of a cage only a mark says is none (lib/chem/perception/projection/cageMarks). */
export type HeldDepth = { z: number; centre: boolean };

/** The depth the reading works out for each atom of a recognised ring in the structures holding `atoms`, by id: none for an atom with a depth of its own. */
export function recognisedDepthOf(model: Model, atoms: Iterable<number>): Map<number, HeldDepth> {
  const out = new Map<number, HeldDepth>();
  for (const ids of fragmentsHolding(model, atoms)) {
    const part = partOf(model, ids);
    if (!part.atoms.length) continue;
    const d = drawingOf(part);
    const seen = withRecognisedDepth(d.atoms, d.bonds, cageViews);
    part.atoms.forEach((a, i) => {
      const z = seen[i]?.z;
      if (a.z == null && z != null && d.atoms[i].z == null) out.set(a.id, { z, centre: !!seen[i].centre });
    });
  }
  return out;
}

/**
 * `doc` with each of `held`'s depths stored on its atom, the atom a stereocentre of its drawing in perspective where the reading takes it for
 * one, as a tool's projection stores it: read once, as the drawing lies before the move, and carried by the move with the depth.
 */
export function depthStored(doc: WorkspaceDocument, held: ReadonlyMap<number, HeldDepth>): WorkspaceDocument {
  if (!held.size) return doc;
  const stored = (a: Atom): Atom => {
    const h = held.get(a.id);
    return h ? { ...a, z: h.z, ...(h.centre ? { stereoCentre: true as const } : {}) } : a;
  };
  return { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map(stored) } };
}
