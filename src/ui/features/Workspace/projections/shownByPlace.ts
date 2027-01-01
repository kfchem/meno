/**
 * A bond drawn by hand on a drawing with depth - a cage, a chair laid out from its flat structure (docs/EDITOR-2D.md, *Drawn in
 * perspective*) - can make stereocentres: a methyl on a CH2 of bicyclo[3.2.1]octane makes its carbon one, and has its bridgeheads matter,
 * whose configuration changed nothing before. Where each group is, the drawing shows; and it is read from there only at an atom said to
 * show its configuration by its place (`stereoCentre`), as every atom of a ring the tool puts down is from the start, and as Clean-up says
 * of the centres it is given. So the ones the bond makes are said to: a group put at an axial place is axial, and one put between two
 * places has the page's mark. A centre that was open before, two compounds by its two ways, stays open: neither the drawing said it nor
 * does the bond.
 *
 * On a cage a plain bond says a configuration only where it stands at a place that has a word, axial or equatorial, the one the pointer had
 * as it was drawn (lib/chem/perception/projection/cageWords). Drawn elsewhere it can be off from where the compound's own drawing has it, and
 * be read as the other epimer: Clean-up draws a methyl on some of these atoms with a wedge, or with the cage a little otherwise. So a centre
 * the bond makes with its groups at no such place - on a boat, a ring of five, a ring that looks flat - is said to be shown by nothing
 * (`stereoCentre` false): open, and marked so. What Clean-up draws is said by Clean-up, and never asked here; a centre open before it is open after.
 *
 * A bond drawn by no one's hand says nothing wherever it stands: a group typed with an atom selected goes out where there is room, and the bond
 * of a C=O made single lies between the two places, where the double bond was. A centre such a bond makes is open, and marked, too. So is one
 * made by another element or group in the place of a cage's atom, or of a group on it - one of two methyls alike made an OH: neither place was
 * anyone's word for the group now there. An open centre keeps its mark as it is cleaned up, drawn flat and back.
 */
import { decidingBy } from "../../../../lib/chem/isomerPlaces";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { groupPlaces, type GroupPlace } from "../../../../lib/chem/perception/projection/cageWords";
import { stereocentresIn } from "../../../../lib/chem/perception/stereo/from2d";
import { readStereo, sameConfiguration } from "../../../../lib/layout/drawn";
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


/** Whether a plain bond drawn there by hand says nothing: at a place that has no word, or between two. */
const wordless = (at: GroupPlace | null): boolean => at === "unnamed" || at === "between";

/** At what place an atom of `part`, by id, has its groups (lib/chem/perception/projection/cageWords `groupPlaces`). */
function placeIn(part: Model): (id: number) => GroupPlace | null {
  const { atoms, bonds, index } = drawingOf(part);
  const places = groupPlaces(atoms, bonds);
  return (id) => places(index.get(id)!);
}

/**
 * The centres of `part` left open whose two ways are two compounds, by id. Not the bridgeheads of bicyclo[3.2.1]octane itself, whose cage closes
 * one way only: the core's own question (lib/chem/perception/stereo/open) calls those open, and a methyl drawn there would leave them so.
 */
function leftOpenBy(part: Model): number[] {
  const unsaid = unwedgedIn(part).filter((a) => !a.stereoCentre);
  if (!unsaid.length) return [];
  const { input } = identityInputOf(part);
  const deciding = decidingBy(input, null, WAYS_TRIED);
  if (!deciding) return unsaid.map((a) => a.id);
  const plain = plainHydrogenAtoms(input);
  const kept = part.atoms.filter((_, i) => !plain[i]);
  return deciding.atoms.map((i) => kept[i].id);
}

/**
 * `model`, a bond of it drawn from atom `a` to atom `b` just now, with each stereocentre that the bond made at an atom with a depth said to be
 * shown by its place, or by nothing (this file's header); `before`, the drawing without it. `drawn` false: the bond put there by no hand, its
 * group typed or its order made single.
 */
export function centresMadeShown(model: Model, before: Model, a: number, b: number, drawn = true): Model {
  return madeShown(model, before, [a, b], drawn);
}

/** `model`, its atom `id` made another element or group just now: where that makes a centre, said as by a bond no hand drew - at the atom itself and, where it is a group on another, at that one. */
export function centresChangedShown(model: Model, before: Model, id: number): Model {
  if (!before.atoms.some((x) => x.z != null)) return model;
  const was = new Set(unwedgedIn(structureWith(before, id)).map((x) => x.id));
  if (unwedgedIn(structureWith(model, id)).every((x) => was.has(x.id))) return model;
  const near = before.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  return madeShown(model, before, near.length === 1 ? [id, near[0]] : [id], false);
}

/** `centresMadeShown`, of a change at the atoms `at`. */
function madeShown(model: Model, before: Model, at: readonly number[], drawn: boolean): Model {
  const ends = new Set(at);
  if (!before.atoms.some((x) => ends.has(x.id) && x.z != null)) return model;
  const part = structureWith(model, at[0]);
  // (the atoms there were: a group typed is Meno's drawing, its own centres said by it)
  const had = new Set(before.atoms.map((x) => x.id));
  const centres = unwedgedIn(part).filter((x) => had.has(x.id));
  if (!centres.length) return model;
  const parts = at.filter((end) => had.has(end)).map((end) => structureWith(before, end));
  const was = new Set(parts.flatMap(unwedgedIn).map((x) => x.id));
  const open = new Set(parts.flatMap(leftOpenBy));
  // (an end that was no centre says nothing by a word left at it - a group taken off, and another drawn; nor one a bond drawn before left open)
  const made = centres.filter((x) => (ends.has(x.id) && (!was.has(x.id) || x.stereoCentre === false)) || (x.stereoCentre == null && !open.has(x.id)));
  if (!made.length) return model;
  const place = placeIn(part);
  // (at the end of a bond no hand drew: its one free place, or an atom of a ring the tool put down, which says so of every group)
  const says = (x: Atom, at = place(x.id)) => (drawn || !ends.has(x.id) ? !wordless(at) : at === "only" || (at === null && x.stereoCentre === true));
  const said = new Map(made.map((x) => [x.id, says(x)]));
  return { ...model, atoms: model.atoms.map((x) => (said.has(x.id) ? { ...x, stereoCentre: said.get(x.id)! } : x)) };
}

/**
 * `model`, its atoms `moved` put elsewhere just now, `before` the drawing as it was: a centre said to be shown by nothing, a group of it led
 * away from where it was drawn, is shown by its place where that has a word. And one shown by its place, a group of it led off, is shown by
 * nothing where it stands between two places now, or at one with no word that says otherwise than the drawing did before: no bond drawn there
 * by hand says anything either. Led about the place it was at, it says what it said.
 */
export function centresMovedShown(model: Model, moved: ReadonlySet<number>, before: Model): Model {
  const ends = new Set(model.bonds.flatMap((b) => (moved.has(b.a) === moved.has(b.b) ? [] : [b.a, b.b])));
  const now = new Map<number, boolean>();
  for (const x of model.atoms) {
    if (!ends.has(x.id) || x.stereoCentre == null || (x.stereoCentre && x.z == null)) continue;
    const part = structureWith(model, x.id);
    if (x.stereoCentre && !unwedgedIn(part).some((c) => c.id === x.id)) continue;
    const at = placeIn(part)(x.id);
    if (!x.stereoCentre) {
      if (!wordless(at)) now.set(x.id, true);
    } else if (at === "between" || (at === "unnamed" && !saysAsBefore(part, before, x.id))) now.set(x.id, false);
  }
  return now.size ? { ...model, atoms: model.atoms.map((x) => (now.has(x.id) ? { ...x, stereoCentre: now.get(x.id)! } : x)) } : model;
}

/** Whether the centre `id` of `part` is read as it was in the drawing `before`. */
function saysAsBefore(part: Model, before: Model, id: number): boolean {
  const [now, was] = [part, structureWith(before, id)].map((m) => {
    const { atoms, bonds, index } = drawingOf(m);
    return { read: readStereo(atoms, bonds).tetra.get(index.get(id)!), ids: m.atoms.map((x) => x.id).join() };
  });
  return !!now.read && !!was.read && now.ids === was.ids && sameConfiguration(now.read, was.read);
}
