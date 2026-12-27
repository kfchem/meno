import { buildTextLabels, labelHulls, labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { chemistry } from "../../../../lib/chem/molecule";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { isName } from "../../../../lib/layout/names";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";

/** A box on the page. */
type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * How far a drawing's labels reach: about each atom that has one, as far as
 * the layout sets its letters - a reagent written over a reaction's arrow,
 * Pd(PPh3)4, reaches well past its atom.
 */
export const labelBoxes = (model: Model, style: DrawingStyle): Box[] => labelBoxesIn(model, editorLayoutOptions(style));

/** The same, in the layout's own options. */
export function labelBoxesIn(model: Pick<Model, "atoms" | "bonds">, opts: LayoutOptions): Box[] {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const atoms = model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.labelSide ? { labelSide: a.labelSide } : {}), ...(a.numberText ? { numberText: a.numberText } : {}) }));
  const set = labelSetOf(opts);
  return buildTextLabels(atoms, opts, layoutBonds(model.bonds, index)).flatMap((t) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const hull of labelHulls(t, opts.fontPx, set, false)) {
      for (const q of hull) {
        x0 = Math.min(x0, t.x + q.x);
        y0 = Math.min(y0, t.y + q.y);
        x1 = Math.max(x1, t.x + q.x);
        y1 = Math.max(y1, t.y + q.y);
      }
    }
    return x0 <= x1 ? [{ x0, y0, x1, y1 }] : [];
  });
}

/**
 * The part of a drawing whose labels can reach past half a bond: its atoms
 * that may carry one - all but plain carbons - and those bonded to them,
 * which decide where its letters go; of a group's name between two bonds
 * (CHPh in a chain) those bonded to these too, whose bonds its letters keep
 * off. A carbon written bare is no further
 * than half a bond round its atom, which every atom is given anyway; so a
 * thousand records of a stack are not all set out in letters to be
 * measured, only their labels' atoms.
 */
export function labelledPart(model: Model): Model {
  const labelled = new Set(model.atoms.filter((a) => a.el !== "C" || a.charge || a.isotope || a.radical || a.hCount != null).map((a) => a.id));
  if (!labelled.size) return { atoms: [], bonds: [] };
  const near = new Set(labelled);
  const named = new Set(model.atoms.filter((a) => isName(a.el)).map((a) => a.id));
  const byName = new Set<number>();
  for (const b of model.bonds) {
    for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) {
      if (labelled.has(p)) near.add(q);
      if (named.has(p)) byName.add(q);
    }
  }
  if (byName.size) {
    for (const b of model.bonds) {
      if (byName.has(b.a)) near.add(b.b);
      if (byName.has(b.b)) near.add(b.a);
    }
  }
  return { atoms: model.atoms.filter((a) => near.has(a.id)), bonds: model.bonds.filter((b) => near.has(b.a) && near.has(b.b)) };
}
