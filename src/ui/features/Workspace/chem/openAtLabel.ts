/**
 * A double bond into a label, where the label is drawn out: NBoc on a C=N, written so by hand or read from a file. The label shows no
 * side of that bond, so nobody has stated its E or Z, and the group drawn out lies on one side only because it has to lie somewhere:
 * the bond is marked open, as the page marks every double bond whose E or Z is not stated (docs/EDITOR-2D.md, *What a label does not
 * say*). A group that a label holds as it was drawn (its atom's `abbrev`) lies as it was drawn, and keeps the side it had.
 */
import { openDoubleBonds } from "../../../../lib/layout/drawn";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import type { Model } from "../store/types";

/**
 * `model` with those of its double bonds `ids` that could have an E and a Z (lib/layout/drawn `openDoubleBonds`) marked as of neither: a
 * label was just drawn out at an end of each. One already marked stays as it is. `model` itself where there is none.
 */
export function openAtLabel(model: Model, ids: readonly number[]): Model {
  const asked = new Set(model.bonds.flatMap((b) => (ids.includes(b.id) && b.order === 2 && (b.stereo ?? "none") === "none" ? [b.id] : [])));
  if (!asked.size) return model;
  const d = drawingOf(model);
  const open = openDoubleBonds({
    atoms: d.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  const straight = new Set(open.straight);
  const marked = new Set(d.bonds.flatMap((b, k) => (open.either.includes(k) || (b.order === 2 && straight.has(b.a) && straight.has(b.b)) ? [pair(model.atoms[b.a].id, model.atoms[b.b].id)] : [])));
  const here = (b: Model["bonds"][number]) => asked.has(b.id) && marked.has(pair(b.a, b.b));
  return model.bonds.some(here) ? { ...model, bonds: model.bonds.map((b) => (here(b) ? { ...b, stereo: "either" as const } : b)) } : model;
}

const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
