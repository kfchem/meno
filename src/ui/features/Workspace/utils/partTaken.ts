import type { Carried3D, Drawn, EditorState, Thing, ThingAt } from "../store/types";
import { drawnOf } from "../fileActions";
import { styleOf } from "../../../../lib/chem/style";
import { carriedByCycle, cycleThings } from "./cycles";
import { partToCopy } from "./copyPaste";
import { atomsTaken, bondsAmong } from "./selection";
import { tieRenumbered } from "./tiedCaptions";
import { carriedOf } from "./workspace";
import { setMembers, structuresOf } from "../workflow/entries";
import { partsOf } from "../workflow/parts";
import { relationAtoms } from "../../../../lib/chem/relation";
import { freeSelected } from "./orbitals";
import { refPageOf } from "./relations";
import { slideCarried, stepsWithout, thingAt } from "../presenting/slideSteps";

/** `part` holding the arrows on the atoms `relations`, and no others. */
function withRelations(part: Drawn, relations: NonNullable<Drawn["relations"]>): Drawn {
  const { relations: _was, ...rest } = part;
  return relations.length ? { ...rest, relations } : rest;
}

/**
 * What a copy takes of the page as it is (`state`): the drawing's part, and the molecules in 3D - those
 * selected, or with nothing selected the one under the pointer - as they are shown; and those molecules' ids,
 * for a cut. Copy takes it to the clipboard; a drag with the copy key held (`copiesOnDrag`) puts it down at
 * once, where it was, to be dragged.
 * (`only`: one molecule in 3D, alone - what its own menu was opened on)
 * (`cut`: what a cut takes away, where that is less than the part - a bond selected alone goes alone, as Delete takes it: its two
 *  atoms are copied with it, a bond being nothing without them, and left where they are - docs/EDITOR-2D.md, *Selecting*; and so an
 *  electron-pushing arrow or an arrow between atoms selected for itself, with the atoms it is drawn on and the bonds among them)
 */
export function partTaken(state: EditorState, only?: number): { part: Drawn; ids3d: number[]; cut?: Drawn } | null {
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
  const sel = heldAtoms.size
    ? { atoms: new Set([...state.sel.atoms, ...heldAtoms]), bonds: new Set([...state.sel.bonds, ...bondsAmong(model, heldAtoms)]) }
    : state.sel;
  // (what the copy holds of the drawing: the selection, and the atoms of the arrows selected with it)
  const copied = pushAtoms.size ? { atoms: new Set([...sel.atoms, ...pushAtoms]), bonds: sel.bonds } : sel;
  const sel3d = new Set([...state.sel3d, ...held.flatMap((h) => h.molecules)]);
  const flow = only != null || (!selFlow.sets.size && !selFlow.steps.size) ? undefined : partsOf(state, selFlow.sets, selFlow.steps);
  const around =
    hovered.atomId ?? model.bonds.find((b) => b.id === hovered.bondId)?.a ?? null;
  const whole = partToCopy(drawnOf(state), copied, flow || others ? null : around);
  // (of the arrows on its atoms, those selected, and those among the atoms selected for themselves - not one that only lies on an
  //  arrow's atoms)
  const taken = atomsTaken(model, sel);
  const drawn = whole && pushAtoms.size ? withRelations(whole, (whole.relations ?? []).filter((r) => state.selPushes.has(r.id) || (relationAtoms(r, refPageOf(model)) ?? []).every((id) => taken.has(id)))) : whole;
  // (the atoms the part holds only as the ends of a bond selected alone, or of an arrow selected for itself: copied, not cut)
  const ends = drawn ? new Set([...atomsTaken(model, copied)].filter((id) => !sel.atoms.has(id))) : new Set<number>();
  const nothingSelected = !sel.atoms.size && !sel.bonds.size && !sel3d.size && !flow && !others;
  const ids3d =
    only != null ? [only] : sel3d.size ? [...sel3d] : nothingSelected && hovered3d && !drawn ? [hovered3d.id] : [];
  const carried = copiedMolecules(state, ids3d);
  if (!drawn && !carried.length && !flow && !others) return null;
  // (and words that belong to a molecule in 3D copied: by its place among those copied, as a paste numbers them)
  const copied3d = state.molecules3d.filter((m) => ids3d.includes(m.id)).map((m) => m.id);
  words.push(...state.captions.filter((c) => c.of && "molecule" in c.of && copied3d.includes(c.of.molecule) && !words.some((w) => w.id === c.id)));
  const amongWords = drawn?.captions ?? [];
  const allWords = [...amongWords, ...words.filter((c) => !amongWords.some((a) => a.id === c.id))].map((c) => tieRenumbered(c, (id) => id, (id) => { const at = copied3d.indexOf(id); return at < 0 ? undefined : at; }));
  // (each arrow and "+" once: among the atoms, or selected for itself)
  const allArrows = [...(drawn?.arrows ?? []), ...lone.filter((a) => !drawn?.arrows?.some((x) => x.id === a.id))];
  const allPluses = [...(drawn?.pluses ?? []), ...lonePluses.filter((p) => !drawn?.pluses?.some((x) => x.id === p.id))];
  const part: Drawn = {
    ...(drawn ?? { atoms: [], bonds: [] }),
    ...(allArrows.length ? { arrows: allArrows } : {}),
    ...(allPluses.length ? { pluses: allPluses } : {}),
    ...(allWords.length ? { captions: allWords } : {}),
    ...(carried.length ? { molecules3d: carried } : {}),
    ...(flow ? { flow } : {}),
    ...(pictures.length ? { pictures } : {}),
    ...(pdfs.length ? { pdfs } : {}),
    ...(sheets.length ? { sheets } : {}),
    ...(shapes.length ? { shapes } : {}),
    ...(inks.length ? { inks } : {}),
    ...(cycles.length ? { cycles } : {}),
    ...(orbitals.length ? { relations: [...(drawn?.relations ?? []), ...orbitals] } : {}),
  };
  // (a slide's steps go with it, on what goes with it; and where they show more, the copy says which taking of them it is, and of which
  //  page: cut by it, and pasted there, it has them all again)
  if (slides.length) {
    const on = placesIn(part, copied3d, state);
    part.slides = slides.map((s) => slideCarried(s, on));
    const apart = slides.map((s) => ({ slide: s.id, steps: stepsWithout(s, (t) => !!on(t)) })).filter((x) => x.steps);
    if (apart.length) part.apart = { taken: crypto.randomUUID(), page: state.pageKey, slides: apart };
  }
  // (a bond between two such ends goes only where it is selected itself; one to an atom that goes, with that atom; an arrow on the atoms
  //  where it is selected itself, or with the atoms it is drawn on)
  const cut = ends.size
    ? withRelations(
        { ...part, atoms: part.atoms.filter((a) => !ends.has(a.id)), bonds: part.bonds.filter((b) => sel.bonds.has(b.id) || !ends.has(b.a) || !ends.has(b.b)) },
        (part.relations ?? []).filter((r) => state.selPushes?.has(r.id) || (relationAtoms(r, refPageOf(model)) ?? []).every((id) => !ends.has(id))),
      )
    : undefined;
  return { part, ids3d: molecules3d.filter((m) => ids3d.includes(m.id)).map((m) => m.id), ...(cut ? { cut } : {}) };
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

/**
 * The molecules in 3D with these ids as a copy takes them: as they are
 * shown - turned, at the frame shown, and with the list open under each
 * and the row chosen in it, its surface or motion given - as a saved
 * workspace carries them (utils/workspace `carriedOf`), so that the
 * pictures a copy puts on the clipboard show the surface the canvas
 * shows, as an export's do.
 */
export function copiedMolecules(state: Parameters<typeof carriedOf>[0], ids: readonly number[]): Carried3D[] {
  return carriedOf(state).filter((_, i) => ids.includes(state.molecules3d[i].id));
}
