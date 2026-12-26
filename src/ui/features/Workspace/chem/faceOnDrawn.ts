/**
 * A ligand drawn with a line from its metal to each of its atoms, as the same drawn with one bond to its middle: what identity reads round
 * the metal - which of its donors lie across from each other, how they stand, its own configuration - it reads of the ligand as one donor,
 * however the ligand is drawn (lib/chem/perception/faceOnForm has the ligand's own form).
 */
import { boundAt, faceOnSystems, type FaceOnBond } from "../../../../lib/chem/perception/faceOn";
import { statedHydrogens } from "../../../../lib/layout/drawingOf";
import { greatest } from "../../../../lib/chem/lists";
import type { Model } from "../store/types";
import { readAs } from "./drawing";
import { holdsMetal } from "./facesDrawn";

/** A ligand bound face-on by lines: its metal and its atoms, by their places in the drawing, and those lines, by theirs. */
export type Lined = { metal: number; atoms: number[]; lines: number[] };

/** The ligands of `part` bound face-on with a line to each atom (lib/chem/perception/faceOn `faceOnSystems`): an alkene where the drawing says it is one, as the page's formula and the 3D read it. */
export function linedFaceOn(part: Model): Lined[] {
  if (!holdsMetal(part.atoms)) return [];
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const bonds = part.bonds.map((b): FaceOnBond => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)!, ...boundAt(b, index) }));
  const stated = statedHydrogens(part);
  return faceOnSystems(part.atoms.map((a) => ({ el: readAs(a), x: a.x, y: a.y, ...(stated.has(a.id) ? { hs: stated.get(a.id) } : {}) })), bonds).filter((s) => s.lines.length);
}

/** `part` with each of `lined` bound by one bond to its middle, its lines gone: the drawing's own atoms where they were, a star for each after them. */
export function byMiddles(part: Model, lined: readonly Lined[]): Model {
  const gone = new Set(lined.flatMap((s) => s.lines));
  const atoms = [...part.atoms];
  const bonds = part.bonds.filter((_, k) => !gone.has(k));
  let next = Math.max(greatest(part.atoms.map((a) => a.id)), greatest(part.bonds.map((b) => b.id))) + 1;
  for (const s of lined) {
    const on = s.atoms.map((i) => part.atoms[i]);
    const mean = (of: "x" | "y") => on.reduce((sum, a) => sum + a[of], 0) / on.length;
    const star = next++;
    atoms.push({ id: star, x: mean("x"), y: mean("y"), r: 0.9, el: "*" });
    bonds.push({ id: next++, a: part.atoms[s.metal].id, b: star, order: 1, coordination: true, endpoints: on.map((a) => a.id), attach: "all" });
  }
  return { atoms, bonds };
}
