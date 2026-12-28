/**
 * A molecule in 3D read as the formula drawn of it (./make3d `formulaOf`): its reading (lib/chem/drawingFrom3d), and what the layout is
 * given of it. Apart from what draws it, so that a worker reads it too (./formulaReadWorker).
 */
import { drawingFrom3d, type DrawingFrom3d } from "../../../../lib/chem/drawingFrom3d";
import type { LayoutInput } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { centresStatingNothingDropped } from "../utils/centresStated";

/** What is asked: a molecule's atoms, bonds and places, as `drawingFrom3d` takes them. */
export type FormulaAsked = Parameters<typeof drawingFrom3d>;
export type FormulaRead = { read: DrawingFrom3d; model: Model; input: LayoutInput };

/** A molecule in 3D read, and as the layout takes it. */
export function formulaRead(...asked: FormulaAsked): FormulaRead {
  const read = drawingFrom3d(...asked);
  return { read, ...unplacedOf(read) };
}

/**
 * What `drawingFrom3d` read as the page holds a drawing nobody has laid out (utils/smilesDrawn `smilesUnplaced`, a SMILES's): its atoms on
 * one point, the engine's input beside it, each configuration that states nothing left out.
 */
export function unplacedOf(read: DrawingFrom3d): { model: Model; input: LayoutInput } {
  const atoms = read.atoms.map((a, i) => ({
    id: i + 1, el: a.el, x: 0, y: 0, r: 0.9,
    ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.radical ? { radical: a.radical } : {}), ...(a.valence != null ? { valence: a.valence } : {}),
  })) as Model["atoms"];
  const bonds = read.bonds.map((b, k) => ({ id: 1000 + k, a: b.a + 1, b: b.b + 1, order: b.order, ...(b.quadruple ? { quadruple: true } : {}), ...(b.coordination ? { coordination: true } : {}) })) as Model["bonds"];
  return { model: { atoms, bonds }, input: centresStatingNothingDropped(read.input as LayoutInput, atoms) };
}
