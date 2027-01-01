import { groupSides, labelSidesFree, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { rowsOverBonds } from "../../../../lib/chem/layoutStructures";
import type { LabelSide } from "../../../../lib/layout/names";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";

/** Each side's name as the atom's menu says it. */
export const LABEL_SIDE_NAMES: Record<LabelSide, string> = { left: "Left", right: "Right", above: "Above", below: "Below" };

/**
 * The sides the label of each atom of `ids` can be set to run to and be drawn so (store/types `Atom.labelSide`; lib/chem/layout2d
 * `labelSidesFree`): of those its label takes, the ones no bond of it leaves toward. An atom with none is not in it. One pass over
 * the drawing, however many atoms are asked.
 */
export function labelSidesIn(model: Pick<Model, "atoms" | "bonds">, ids: Iterable<number>, opts: LayoutOptions): Map<number, LabelSide[]> {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const asked = [...new Set(ids)].flatMap((id) => (index.has(id) ? [index.get(id)!] : []));
  if (!asked.length) return new Map();
  const free = labelSidesFree(
    model.atoms.map((a) => layoutAtomOf(a)),
    layoutBonds(model.bonds, index),
    opts,
    asked,
  );
  return new Map([...free].map(([i, sides]) => [model.atoms[i].id, sides]));
}

/** The sides the label of each atom of `ids` takes where it is a group's, however its bonds lie (lib/chem/layout2d `groupSides`). An element's is not in it. */
export function groupSidesIn(model: Pick<Model, "atoms" | "bonds">, ids: Iterable<number>): Map<number, LabelSide[]> {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const asked = [...new Set(ids)].flatMap((id) => (index.has(id) ? [index.get(id)!] : []));
  if (!asked.length) return new Map();
  const sides = groupSides(
    model.atoms.map((a) => layoutAtomOf(a)),
    layoutBonds(model.bonds, index),
    asked,
  );
  return new Map([...sides].map(([i, s]) => [model.atoms[i].id, s]));
}

/** Of `ids`, the atoms whose label is a row that lies on a bond beside it and is not set on two lines: a CHOH in the middle of a chain (lib/chem/layoutStructures `rowsOverBonds`). */
export function rowsOverBondsIn(model: Pick<Model, "atoms" | "bonds">, ids: Iterable<number>, opts: LayoutOptions): number[] {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const asked = [...new Set(ids)].flatMap((id) => (index.has(id) ? [index.get(id)!] : []));
  const over = rowsOverBonds(
    model.atoms.map((a) => layoutAtomOf(a)),
    layoutBonds(model.bonds, index),
    opts,
    asked,
  );
  return over.map((i) => model.atoms[i].id);
}

/** The sides the label of atom `id` can be set to run to (`labelSidesIn`): null where it has none. */
export function labelSidesOf(model: Pick<Model, "atoms" | "bonds">, id: number, opts: LayoutOptions): readonly LabelSide[] | null {
  return labelSidesIn(model, [id], opts).get(id) ?? null;
}

/**
 * `model` with each label side set by hand that can no longer be drawn let go (`labelSidesIn`): its label retyped to one that
 * cannot take it, its H gone, a bond now on that side. The model itself where every one can.
 */
export function labelSidesKept<M extends Pick<Model, "atoms" | "bonds">>(model: M, opts: LayoutOptions): M {
  const set = model.atoms.filter((a) => a.labelSide).map((a) => a.id);
  if (!set.length) return model;
  const free = labelSidesIn(model, set, opts);
  const gone = new Set(model.atoms.filter((a) => a.labelSide && !free.get(a.id)?.includes(a.labelSide)).map((a) => a.id));
  if (!gone.size) return model;
  return {
    ...model,
    atoms: model.atoms.map((a) => {
      if (!gone.has(a.id)) return a;
      const { labelSide: _gone, ...rest } = a;
      return rest as typeof a;
    }),
  };
}
