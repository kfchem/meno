import { modelWithout } from "../document";
import type { Caption, Carried3D, Drawn, EditorState, Model, Sel, Thing, ThingAt } from "../store/types";
import { drawnOf } from "../fileActions";
import { styleOf } from "../../../../lib/chem/style";
import { carriedByCycle, cycleThings } from "./cycles";
import { partToCopy, schemeAmong } from "./copyPaste";
import { withMapsTaken } from "./mapsCopied";
import { atomsTaken, bondsAmong, withTheirHydrogens } from "./selection";
import { anySelected } from "../store/slices/selectionSlice";
import { pointedAt } from "./pointedAt";
import { numbersLeftBy } from "./mentions";
import { tiedGone, tieRenumbered } from "./tiedCaptions";
import { carriedOf } from "./workspace";
import { setMembers, structuresOf } from "../workflow/entries";
import { namesCarried } from "../workflow/atomsNamed";
import { partsOf } from "../workflow/parts";
import { runsCarried } from "../workflow/setsLaid";
import { pageOf } from "./pageOf";
import { relationAtoms } from "../../../../lib/chem/relation";
import { freeSelected } from "./orbitals";
import { refPageOf } from "./relations";
import { slideCarried, stepsWithout, thingAt } from "../presenting/slideSteps";
import { entryPartSelected } from "./menuOn3d";
import { partCopied } from "./partOf3d";
import { stacksTaken } from "./stacks";
import { style3dOf } from "../style3dOf";
import { editorLayoutOptions } from "../layoutOptions";
import { asTaken } from "./wordsStand";

/** `part` holding the arrows on the atoms `relations`, and no others. */
function withRelations(part: Drawn, relations: NonNullable<Drawn["relations"]>): Drawn {
  const { relations: _was, ...rest } = part;
  return relations.length ? { ...rest, relations } : rest;
}

/**
 * What a copy takes of the page as it is (`state`): the drawing's part, and the molecules in 3D - those
 * selected, or with nothing selected the one under the pointer - as they are shown; and those molecules' ids,
 * for a cut. Copy takes it to the clipboard; a drag with the copy key held (`copiesOnDrag`) puts it down at
 * once, where it was, to be dragged. What is under the pointer is taken only where nothing at all is selected (`anySelected`): not
 * besides a molecule in 3D selected, nor in place of a conversation, a wire or a mark, which a copy does not carry, or of atoms selected in
 * a molecule in 3D or words in a PDF - but for that molecule itself, whole, where it is the thing in front under the pointer (`pointedAt`).
 * (`only`: one molecule in 3D, alone - what its own menu was opened on - whatever else is selected or pointed at)
 * (`cut`: what a cut takes away, where that is less than the part - a bond selected alone goes alone, as Delete takes it: its two
 *  atoms are copied with it, a bond being nothing without them, and left where they are - docs/EDITOR-2D.md, *Selecting*; and so an
 *  electron-pushing arrow or an arrow between atoms selected for itself, with the atoms it is drawn on and the bonds among them. A
 *  structure of which that leaves nothing, two carbons and their bond, takes its number and its other words along, as deleted)
 * (`at`: where in the part a thing of the page is, where the part has a slide)
 */
export function partTaken(state: EditorState, only?: number): { part: Drawn; ids3d: number[]; cut?: Drawn; at?: (t: Thing) => ThingAt | null } | null {
  const { model, hovered, hovered3d, molecules3d, selFlow } = state;
  // (a set selected takes what it holds along, selected or not - as it does when dragged)
  const held = only != null ? [] : state.sets.filter((b) => selFlow.sets.has(b.id)).map((b) => setMembers(state, b));
  // (the pictures selected go with it - and a set's, a Render step's - and the words)
  const heldPictures = new Set(held.flatMap((h) => h.pictures));
  const pictures = only != null ? [] : state.pictures.filter((p) => state.selPictures.has(p.id) || heldPictures.has(p.id));
  const words = only != null ? [] : state.captions.filter((c) => state.selCaptions.has(c.id));
  // (and the PDFs and texts' sheets selected: carried whole, by what they are - a PDF whole, a page of it selected)
  const pdfs = only != null ? [] : state.pdfs.filter((p) => state.selPdfs.has(p.id) || state.selPdfPage?.id === p.id);
  const sheets = only != null ? [] : state.texts.filter((t) => t.at && state.selTexts.has(t.id));
  // (and the slides selected, in the talk's order; and the shapes selected, from the back)
  const slides = only != null ? [] : state.slides.filter((s) => state.selSlides.has(s.id));
  const shapes = only != null ? [] : state.shapes.filter((s) => state.selShapes.has(s.id));
  // (and the arrows and "+" signs selected for themselves - one pointing at something - but not the words over an arrow, unless they
  //  are selected themselves: an arrow and its words are two things)
  const lone = only != null ? [] : state.arrows.filter((a) => state.selArrows.has(a.id));
  const lonePluses = only != null ? [] : state.pluses.filter((p) => state.selPluses.has(p.id));
  // (and the writing by hand selected, each piece whole)
  const inks = only != null ? [] : state.inks.filter((k) => state.selInks.has(k.id));
  // (and the catalytic cycles selected, with what lies on them and the words of their arrows coming in and going out)
  const cycles = only != null ? [] : state.cycles.filter((c) => state.selCycles.has(c.id));
  const onCycles = cycles.length ? cycles.map((c) => carriedByCycle(c, cycleThings(model, state.captions, styleOf(state.docStyle), cycles))) : [];
  words.push(...state.captions.filter((c) => onCycles.some((o) => o.captions.includes(c.id)) && !words.some((w) => w.id === c.id)));
  // (and the arrows on the atoms selected for themselves - electron-pushing arrows, arrows between atoms - with the atoms they are drawn
  //  on: copied, not cut, as a bond's two ends)
  const pushes = only != null ? [] : (state.relations ?? []).filter((r) => state.selPushes?.has(r.id));
  // (an orbital free on the page is drawn on no atom: it goes by itself)
  const orbitals = only != null ? [] : freeSelected(state);
  const pushAtoms = new Set(pushes.flatMap((r) => relationAtoms(r, refPageOf(model)) ?? []));
  const others = pictures.length + words.length + pdfs.length + sheets.length + slides.length + shapes.length + lone.length + lonePluses.length + inks.length + cycles.length + pushes.length > 0;
  const heldAtoms = new Set([...held.flatMap((h) => h.structures.flat()), ...onCycles.flatMap((o) => o.atoms)]);
  const own = only != null ? { atoms: new Set<number>(), bonds: new Set<number>() } : state.sel;
  const chosen = heldAtoms.size ? { atoms: new Set([...own.atoms, ...heldAtoms]), bonds: new Set([...own.bonds, ...bondsAmong(model, heldAtoms)]) } : own;
  // (and the H's at a stereocentre selected, which say its configuration, and those on a wedge: they go with it, as Delete takes them)
  const sel = withTheirHydrogens(model, chosen);
  // (what the copy holds of the drawing: the selection, and the atoms of the arrows selected with it)
  const copied = pushAtoms.size ? { atoms: new Set([...sel.atoms, ...pushAtoms]), bonds: sel.bonds } : sel;
  const sel3d = new Set([...stacksTaken(state), ...held.flatMap((h) => h.molecules)]);
  const flow = only != null || (!selFlow.sets.size && !selFlow.steps.size) ? undefined : namesCarried(partsOf(state, selFlow.sets, selFlow.steps, (step) => runsCarried(pageOf(state), step, state.repeatPasses?.[step.id]?.was)), state.fullModel);
  const pointed = only == null && !anySelected(state);
  const front = state.chosen3d && pointedAt(state);
  const around = pointed ? hovered.atomId ?? model.bonds.find((b) => b.id === hovered.bondId)?.a ?? null : null;
  const whole = partToCopy(drawnOf(state), copied, around);
  // (of the arrows on its atoms, those selected, and those among the atoms selected for themselves - not one that only lies on an
  //  arrow's atoms)
  const taken = atomsTaken(model, sel);
  const drawn = whole && pushAtoms.size ? withRelations(whole, (whole.relations ?? []).filter((r) => state.selPushes.has(r.id) || (relationAtoms(r, refPageOf(model)) ?? []).every((id) => taken.has(id)))) : whole;
  // (the atoms the part holds only as the ends of a bond selected alone, or of an arrow selected for itself, and the H's that go with
  //  those: copied, not cut)
  const ends = drawn ? new Set([...atomsTaken(model, copied)].filter((id) => !sel.atoms.has(id))) : new Set<number>();
  const ids3d =
    only != null ? [only] : sel3d.size ? [...sel3d] : hovered3d && !drawn && (pointed || (front?.kind === "molecule3d" && front.id === state.chosen3d?.id)) ? [hovered3d.id] : [];
  const carried = copiedMolecules(state, ids3d);
  if (!drawn && !carried.length && !flow && !others) return null;
  // (and words that belong to a molecule in 3D copied: by its place among those copied, as a paste numbers them)
  const copied3d = state.molecules3d.filter((m) => ids3d.includes(m.id)).map((m) => m.id);
  words.push(...state.captions.filter((c) => c.of && "molecule" in c.of && copied3d.includes(c.of.molecule) && !words.some((w) => w.id === c.id)));
  const amongWords = drawn?.captions ?? [];
  // (and brackets round the atoms copied, all of them, with those selected - from the back, as they lie)
  const atomsCopied = new Set(drawn?.atoms.map((a) => a.id) ?? []);
  const allShapes = only != null ? [] : state.shapes.filter((s) => state.selShapes.has(s.id) || (s.around?.length && s.around.every((id) => atomsCopied.has(id))));
  // (an arrow without its words as long as it is drawn, and words without their arrow as they lie: ./wordsStand)
  const asDrawn = asTaken({ ...state, model }, [...(drawn?.arrows ?? []), ...lone.filter((a) => !drawn?.arrows?.some((x) => x.id === a.id))], [...amongWords, ...words.filter((c) => !amongWords.some((a) => a.id === c.id))], editorLayoutOptions(styleOf(state.docStyle)));
  const allWords = asDrawn.captions.map((c) => tieRenumbered(c, (id) => id, (id) => { const at = copied3d.indexOf(id); return at < 0 ? undefined : at; }));
  // (each arrow and "+" once: among the atoms, or selected for itself)
  const allArrows = asDrawn.arrows;
  const allPluses = [...(drawn?.pluses ?? []), ...lonePluses.filter((p) => !drawn?.pluses?.some((x) => x.id === p.id))];
  const all: Drawn = {
    ...(drawn ?? { atoms: [], bonds: [] }),
    ...(allArrows.length ? { arrows: allArrows } : {}),
    ...(allPluses.length ? { pluses: allPluses } : {}),
    ...(allWords.length ? { captions: allWords } : {}),
    ...(carried.length ? { molecules3d: carried } : {}),
    ...(flow ? { flow } : {}),
    ...(pictures.length ? { pictures } : {}),
    ...(pdfs.length ? { pdfs } : {}),
    ...(sheets.length ? { sheets } : {}),
    ...(allShapes.length ? { shapes: allShapes } : {}),
    ...(inks.length ? { inks } : {}),
    ...(cycles.length ? { cycles } : {}),
    ...(orbitals.length ? { relations: [...(drawn?.relations ?? []), ...orbitals] } : {}),
  };
  // (a number in words tied to a compound that does not go with them, which it is: tied to it still, pasted on this page)
  const numbersLeft = numbersLeftBy(allWords, atomsCopied);
  if (numbersLeft.length) all.numbersLeft = { page: state.pageKey, of: numbersLeft };
  // (the atom maps that go whole with it, and what the others put on it: utils/mapsCopied)
  const part = withMapsTaken(all, { ...state, model: state.fullModel ?? model }, ids3d);
  // (a slide's steps go with it, on what goes with it; and where they show more, the copy says which taking of them it is, and of which
  //  page: cut by it, and pasted there, it has them all again)
  let at: ((t: Thing) => ThingAt | null) | undefined;
  if (slides.length) {
    const on = (at = placesIn(part, copied3d, state));
    part.slides = slides.map((s) => slideCarried(s, on));
    const apart = slides.map((s) => ({ slide: s.id, steps: stepsWithout(s, (t) => !!on(t)) })).filter((x) => x.steps);
    if (apart.length) part.apart = { taken: crypto.randomUUID(), page: state.pageKey, slides: apart };
  }
  // (a bond between two such ends goes only where it is selected itself; one to an atom that goes, with that atom; an arrow on the atoms
  //  where it is selected itself, or with the atoms it is drawn on; and of the reaction arrows, "+" signs and words, those selected
  //  themselves and those among the atoms that go, as Delete takes them - not a compound's number, or an arrow, that only lies by such
  //  ends)
  const among = ends.size ? schemeAmong(drawnOf(state), sel.atoms) : null;
  const goes = <T extends { id: number }>(all: readonly T[], own: readonly { id: number }[], near: readonly { id: number }[]) => all.filter((x) => own.some((o) => o.id === x.id) || near.some((n) => n.id === x.id));
  const cut = among
    ? withRelations(
        {
          ...part,
          atoms: part.atoms.filter((a) => !ends.has(a.id)),
          bonds: part.bonds.filter((b) => sel.bonds.has(b.id) || !ends.has(b.a) || !ends.has(b.b)),
          ...(part.arrows ? { arrows: goes(part.arrows, lone, among.arrows) } : {}),
          ...(part.pluses ? { pluses: goes(part.pluses, lonePluses, among.pluses) } : {}),
          ...(part.captions ? { captions: goes(part.captions, [...words, ...tiedToNothing(model, sel, part.captions)], among.captions) } : {}),
        },
        (part.relations ?? []).filter((r) => state.selPushes?.has(r.id) || (relationAtoms(r, refPageOf(model)) ?? []).every((id) => !ends.has(id))),
      )
    : undefined;
  return { part, ids3d: molecules3d.filter((m) => ids3d.includes(m.id)).map((m) => m.id), ...(cut ? { cut } : {}), ...(at ? { at } : {}) };
}

/** How a copy `part` of the page - with the molecules in 3D `ids3d` - names a thing of it: by its place among those copied, a structure by an atom of it that is; null, of one it does not take. */
export function placesIn(part: Drawn, ids3d: readonly number[], state: Pick<EditorState, "fullModel" | "molecules3d">): (t: Thing) => ThingAt | null {
  const has = new Set(part.atoms.map((a) => a.id));
  let structures: number[][] | null = null;
  const other = (id: number) => (structures ??= structuresOf(state.fullModel)).find((s) => s.includes(id))?.find((x) => has.has(x));
  return thingAt((id) => (has.has(id) ? id : has.size ? other(id) : undefined), {
    molecule: state.molecules3d.filter((m) => ids3d.includes(m.id)),
    picture: part.pictures,
    pdf: part.pdfs,
    text: part.sheets,
    arrow: part.arrows,
    plus: part.pluses,
    caption: part.captions,
    shape: part.shapes,
    ink: part.inks,
    cycle: part.cycles,
    relation: part.relations,
  });
}

/** The words among `captions` tied to a structure of which nothing is left with `sel` deleted: a carbon left with no bond goes too. */
function tiedToNothing(model: Model, sel: Pick<Sel, "atoms" | "bonds">, captions: readonly Caption[]): Caption[] {
  return captions.some((c) => c.of) ? tiedGone({ model, captions: captions as Caption[] }, modelWithout(model, sel.atoms, sel.bonds)) : [];
}

/**
 * What a copy takes where atoms or bonds are selected in a PDB entry: those atoms, a bond's two with it, as a molecule of their own
 * (utils/partOf3d `partCopied`) - and what of the entry a cut takes away, a bond selected alone going alone. Null, where none are.
 */
export function entryPartTaken(state: EditorState): { part: Drawn; ids3d: number[]; parts3d: { id: number; atoms: number[]; bonds: number[] } } | null {
  const of = entryPartSelected(state);
  if (!of) return null;
  const style = style3dOf(state);
  const { id } = of.m;
  const carried = partCopied(of.m, of.copied, (look) => style[look].biopolymers === "ribbons", state.turns3d[id], state.frames3d[id] ?? 0);
  return carried && { part: { atoms: [], bonds: [], molecules3d: [carried] }, ids3d: [], parts3d: { id, atoms: of.atoms, bonds: of.bonds } };
}

/**
 * The molecules in 3D with these ids as a copy takes them: as they are
 * shown - turned, at the frame shown, and with the list open under each
 * and the row chosen in it, its surface or motion given - as a saved
 * workspace carries them (utils/workspace `carriedOf`), so that the
 * pictures a copy puts on the clipboard show the surface the canvas
 * shows, as an export's do.
 */
export function copiedMolecules(state: Parameters<typeof carriedOf>[0], ids: readonly number[]): Carried3D[] {
  return carriedOf(state, ids);
}
