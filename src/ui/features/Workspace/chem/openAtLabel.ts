/**
 * A double bond into a label, where the label is drawn out: NBoc on a C=N, written so by hand or read from a file. The label shows no
 * side of that bond, so nobody has stated its E or Z, and the group drawn out lies on one side only because it has to lie somewhere:
 * the bond is marked open, as the page marks every double bond whose E or Z is not stated (docs/EDITOR-2D.md, *What a label does not
 * say*). A group that a label holds as it was drawn (its atom's `abbrev`) lies as it was drawn, and keeps the side it had.
 */
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { openDoubleBonds } from "../../../../lib/layout/drawn";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import type { Model } from "../store/types";

/**
 * `model` with those of its double bonds `ids` that could have an E and a Z (lib/layout/drawn `openDoubleBonds`) marked as of neither: a
 * label was just drawn out at an end of each. One already marked stays as it is. `model` itself where there is none. Asked of each
 * bond's own structure alone, one at a time: what else is on the page has no say in it, and asked of the whole page it took seconds.
 */
export function openAtLabel(model: Model, ids: readonly number[]): Model {
  const asked = model.bonds.filter((b) => ids.includes(b.id) && b.order === 2 && (b.stereo ?? "none") === "none");
  if (!asked.length) return model;
  const ends = new Set(asked.flatMap((b) => [b.a, b.b]));
  const marked = new Set<string>();
  for (const places of structuresOf(model.atoms, model.bonds)) {
    if (places.some((i) => ends.has(model.atoms[i].id))) for (const p of openPairsOf(model, new Set(places.map((i) => model.atoms[i].id)))) marked.add(p);
  }
  const here = new Set(asked.flatMap((b) => (marked.has(pair(b.a, b.b)) ? [b.id] : [])));
  return here.size ? { ...model, bonds: model.bonds.map((b) => (here.has(b.id) ? { ...b, stereo: "either" as const } : b)) } : model;
}

/** The double bonds of one structure, its atoms given, that could have an E and a Z and state neither, by their two atoms. */
function openPairsOf(model: Model, own: ReadonlySet<number>): string[] {
  const m = { ...model, atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
  const d = drawingOf(m);
  const open = openDoubleBonds({
    atoms: d.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  const straight = new Set(open.straight);
  return d.bonds.flatMap((b, k) => (open.either.includes(k) || (b.order === 2 && straight.has(b.a) && straight.has(b.b)) ? [pair(m.atoms[b.a].id, m.atoms[b.b].id)] : []));
}

const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
