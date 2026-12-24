/**
 * A bond drawn by hand on a drawing with depth - a cage, a chair laid out from its flat structure (docs/EDITOR-2D.md, *Drawn in
 * perspective*) - can make stereocentres: a methyl on a CH2 of bicyclo[3.2.1]octane makes its carbon one, and has its bridgeheads matter,
 * whose configuration changed nothing before. Where each group is, the drawing shows; and it is read from there only at an atom said to
 * show its configuration by its place (`stereoCentre`), as every atom of a ring the tool puts down is from the start, and as Clean-up says
 * of the centres it is given. So the ones the bond makes are said to: a group put at an axial place is axial, and one put between two
 * places has the page's mark. A centre that was open before, two compounds by its two ways, stays open: neither the drawing said it nor
 * does the bond.
 *
 * On a cage's ring that looks flat no plain bond says a configuration, wherever it is drawn (lib/chem/perception/projection/cageMarks):
 * Clean-up draws a wedge there. A centre the bond makes on one is said to be shown by nothing (`stereoCentre` false): open, and marked so.
 */
import { decidingOf } from "../../../../lib/chem/isomers";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { markedInCages } from "../../../../lib/chem/perception/projection/cageMarks";
import { stereocentresIn } from "../../../../lib/chem/perception/stereo/from2d";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import { identityInputOf } from "../chem/identityOf";
import type { Atom, Model } from "../store/types";
import { structureWith } from "./rings";

/** The most ways of giving a drawing's open centres that are gone through for which of them matter; past them every one is taken to. */
const WAYS_TRIED = 64;

/**
 * The ring atoms of `part` at a depth that are stereocentres with no wedge. An atom between two cages has a depth too, only so that both
 * can be drawn: which of its groups is in front is no one's word.
 */
function unwedgedIn(part: Model): Atom[] {
  const drawing = drawingOf(part);
  const is = stereocentresIn(drawing.atoms, drawing.bonds);
  const { sizeAt } = factsOf({ atoms: part.atoms.map((x) => ({ el: x.el })), bonds: drawing.bonds });
  const wedged = new Set(part.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.narrow));
  return part.atoms.filter((a, i) => a.z != null && !wedged.has(a.id) && sizeAt(i) > 0 && is(i));
}


/** The atoms of `part`'s cages where a plain bond states nothing, by id. */
function onFlatLooking(part: Model): Set<number> {
  const { atoms, bonds } = drawingOf(part);
  const graph = { atoms: atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs })), bonds: bonds.map(({ a, b, order }) => ({ a, b, order })) };
  return new Set([...markedInCages(graph, (i) => atoms[i], (i) => atoms[i].z != null)].map((i) => part.atoms[i].id));
}

/** The centres of `part` left open whose two ways are two compounds, by id: not the bridgeheads of bicyclo[3.2.1]octane itself, whose cage closes one way only. */
function openIn(part: Model): number[] {
  const unsaid = unwedgedIn(part).filter((a) => !a.stereoCentre);
  if (!unsaid.length) return [];
  const { input } = identityInputOf(part);
  const deciding = decidingOf(input, WAYS_TRIED);
  if (!deciding) return unsaid.map((a) => a.id);
  const plain = plainHydrogenAtoms(input);
  const kept = part.atoms.filter((_, i) => !plain[i]);
  return deciding.atoms.map((i) => kept[i].id);
}

/**
 * `model`, a bond of it drawn from atom `a` to atom `b` just now, with each stereocentre that the bond made at an atom with a depth said to be
 * shown by its place, or by nothing (this file's header); `before`, the drawing without it.
 */
export function centresMadeShown(model: Model, before: Model, a: number, b: number): Model {
  if (!before.atoms.some((x) => (x.id === a || x.id === b) && x.z != null)) return model;
  const part = structureWith(model, a);
  const centres = unwedgedIn(part);
  if (!centres.length) return model;
  const parts = [a, b].filter((end) => before.atoms.some((x) => x.id === end)).map((end) => structureWith(before, end));
  const was = new Set(parts.flatMap(unwedgedIn).map((x) => x.id));
  const open = new Set(parts.flatMap(openIn));
  // (an end that was no centre says nothing by a word left at it - a group taken off, and another drawn; nor one a bond drawn before left open)
  const ends = new Set([a, b]);
  const made = centres.filter((x) => (ends.has(x.id) && (!was.has(x.id) || x.stereoCentre === false)) || (x.stereoCentre == null && !open.has(x.id)));
  if (!made.length) return model;
  const flat = onFlatLooking(part);
  const said = new Map(made.map((x) => [x.id, !flat.has(x.id)]));
  return { ...model, atoms: model.atoms.map((x) => (said.has(x.id) ? { ...x, stereoCentre: said.get(x.id)! } : x)) };
}
