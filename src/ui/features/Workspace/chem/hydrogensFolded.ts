/** What a layout of a drawing is given of its centres (engineLayout `layoutJob`), and what a selection of a structure is judged whole by (./partSelected): the configuration it keeps, and the H's that are its centres' own. */
import type { DrawnStereo } from "../../../../lib/layout/drawn";
import { saidOf } from "../../../../lib/chem/perception/stereo/compare";
import { keepsAny, keptAsDrawn, keptReading } from "../configuration/kept";
import type { Model } from "../store/types";
import type { drawingOf } from "./drawing";
import { plainHydrogensOf } from "./stereoOf";
import { bondsAt } from "./unreadWedges";

type Drawing = ReturnType<typeof drawingOf>;

/** What `part` states: what its drawing keeps, where it keeps any (configuration/kept), else what its marks say (`stereo`). */
export const configurationDrawn = (part: Model, drawing: Drawing, stereo: DrawnStereo) =>
  keepsAny(part) ? keptAsDrawn(part, drawing, keptReading(part, saidOf(drawing.atoms, drawing.bonds, part.atoms.map((a) => a.id), () => false, stereo)).said) : stereo;

/**
 * Each H of `part` drawn on a stereocentre (`tetra`) and bonded to nothing else, by its place, with its centre's: the centre's own, which
 * a layout counts with it and draws where a wedge needs it. Not an H that is more than an H (a 2H, a 3H), which folded into its centre's
 * count would be lost, and would leave the centre two H's alike where its groups differ only by isotope.
 */
export function hydrogensFolded(part: Model, drawing: Drawing, tetra: { has(at: number): boolean }, bondsOf = bondsAt(drawing.bonds)): Map<number, number> {
  const foldedInto = new Map<number, number>();
  // (each bond of the drawing counted, a hydrogen bond too: an H drawn with one stays an atom here. Never into a metal of the d or f
  //  block: its H is an atom of its own, as identity keeps it - the core's test says so)
  const plain = plainHydrogensOf(part, drawing.bonds);
  part.atoms.forEach((_, h) => {
    if (!plain[h]) return;
    const b = drawing.bonds[bondsOf.get(h)![0]];
    const c = b.a === h ? b.b : b.a;
    if (tetra.has(c)) foldedInto.set(h, c);
  });
  return foldedInto;
}
