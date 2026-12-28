/**
 * Clean-up: a structure laid out afresh by Meno's own engine - the drawing a
 * chemist would make of it (docs/LAYOUT-2D.md) - where it was drawn, with
 * the groups a chemist would write by name written so (lib/chem/contract),
 * as one undo step.
 */
import { contractGraph, hiddenIn, labelTrials, namedContractions, type ContractGraph, type Contraction } from "../../../../lib/chem/contract";
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { chemistry, valencesAt } from "../../../../lib/chem/molecule";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { drawnBy } from "../../../../lib/settings/drawnBy";
import type { Layout2D } from "../../../../lib/layout/engine";
import type { WorkspaceDocument } from "../document";
import { emptyWorkspaceDocument } from "../emptyDocument";
import { endpointsHeld } from "./endpointsHeld";
import { expandAbbreviation, writtenAsLabels, type LabelDrawnOut, type WrittenAsLabel } from "./labelsWritten";
import { relayout, type Relayout } from "./relayout";
import type { Atom, EditorState, Model, Sel } from "../store/types";
import type { Relation } from "../../../../lib/chem/relation";
import { gapsOfAll, gapsWhereMoved } from "./crossings";
import { drawingOf, readAs, undrawnHydrogens } from "./drawing";
import { sameAtomsHeld } from "./atomsHeld";
import { laidApart, unitsApart } from "./complexesApart";
import { alike, fewestNamed, liesOnItself, type NamedOf } from "./namedWhereCrossed";
import { complexKeptOf, keptIdentity, lettersTakeMore, unpacked, type KeptComplex } from "./complexesKept";
import { matchesOf, type Matched } from "./keptMatched";
import { clearingAtMetals, fourForms, inputLaid, layoutJob, movedBy, nextFree, overlapsMade, OverlapsRefused, relayingFrom, segmentsCross, statedOf, stereoOf, withSugarsAsAsked, type LayoutJob } from "./engineLayout";
import { givenKept } from "./givenKept";
import { eachOn, fragmentsHolding, fragmentsOf, neighboursIn, piecesOf, structuresApart } from "./pieces";
import { atLabelOfSeveral, heldWaysKept } from "./heldGroup";
import { withHydrogensAsAsked } from "./hydrogensAsked";
import { bridgedRingAtoms, NOT_DRAWN_FLAT, withRingsAsAsked } from "./perspectiveAsked";
import { openDoubleBonds, openRuns, readStereo } from "../../../../lib/layout/drawn";
import { compared, type Said } from "../../../../lib/chem/perception/stereo/compare";
import { aheadPossible, layOut, layOutAhead, layOutAround } from "./layOut";
import { breath } from "../utils/breath";
import { atOnce, stepsInTurns, type Steps } from "../utils/inTurns";
import { WAY_LEAST } from "../utils/layoutOnWay";
import { LetGo, NotInTime } from "../../../../lib/work/keptWorker";
import { AT_STANDARD_LENGTH, partWidened, type FixedDrawing } from "../../../../lib/layout/around";
import type { Wedge } from "../../../../lib/layout/stereo";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { HELD_NAME } from "../../../../lib/layout/names";
import { facesGiven, facesHeld, facesShown } from "./facesDrawn";
import type { FaceHand } from "../../../../lib/chem/perception/faceHands";
import { cisTransOfGiven, givenAtoms, tetraOfGiven, type Given } from "./givenConfiguration";
import { movingCN, type ConfiguredCentre } from "../../../../lib/chem/stereoOpen";
import { lonePairCentres } from "../../../../lib/chem/lonePairCentres";
import type { Cumulated } from "../../../../lib/layout/stereo";
import { atTrueSize } from "../../../../lib/chem/magnified2d";
import { writtenAlong } from "../../../../lib/chem/arrowSides";
import { arrowEnds, betweenStructures } from "../../../../lib/chem/reactionScheme";
import { formulaOf } from "../../../../lib/io/coordinates";
import { constitutionKey } from "../../../../lib/chem/identity";
import { elementBeside } from "../../../../lib/chem/labelOnBonds";
import { metal as anyMetal } from "../../../../lib/chem/perception/elements";
import { newmansIn } from "../projections/newman";
import { sugarDepthLost } from "../projections/projection";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { arrangedCentre } from "../../../../lib/chem/arrangement";
import { renumbered } from "../../../../lib/chem/perception/polyhedral";
import { isMetal } from "../../../../lib/layout/perceive";
import { ARRANGED, arrangementMarked } from "../utils/arrangement";
import { alikeIn } from "./alikeGroups";
import { arrangementsMarked } from "./arrangementsMarked";
import { withChelatePairs } from "./chelatePairs";
import { labelsDrawnOut, structureInputOf } from "./identityOf";
import { labelsClearing } from "./labelsAtMetals";
import { groupsKept } from "../configuration/kept";
import * as ownMath from "../../../../lib/ownMath";
import { CLEAN_UP_DEFAULTS, ratioAsked, type BondLies, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { groupsRound, skeletonOf } from "./skeletonKept";
import { bondTurn, heldInDepth, inPerspective, NOT_TURNED, placesAfter, relayoutMoved, relayoutTurned, turnAsked, whereItLay } from "./wayRound";
import { drawnAlike, mappedSteps, stepsHolding } from "./alikeAcross";
import { reactionOf } from "./atomMap";
import { staySaid, tiedOn, WHYS, type Stayed, type Tied } from "./tiedTo";
import { ionsBeside, setsTogether } from "./ionsBeside";
import { clearOfEachOther, type Stood } from "./keptClear";
import { guestsIn, guestsKept } from "./guestsKept";
import { CleanUpStopped, CleanUpSuperseded, laidOnFreeIds, watchStructures, type CleanUpPage } from "./meanwhile";
import { ALIKE_NOT_SHAPED, cameNoNearer, DoesNotFold, laidToShape, NOT_SHAPED, shapeLostBy } from "./toShape";

export { fragmentOf, fragmentsHolding, fragmentsOf } from "./pieces";

/**
 * The pieces a Clean-up of `around` takes - those holding it, or every one on the page - each as it is (`partOf`): each with a bond,
 * and, `lone`, each label alone that Clean-up judges (`loneLabel`). A structure of several parts is laid out piece by piece.
 */
export function piecesAsked(model: Model, around: number | Iterable<number> | null, lone: boolean): Model[] {
  const bonded = new Set(model.bonds.flatMap((b) => [b.a, b.b, ...(b.endpoints ?? [])]));
  const ids =
    around == null
      ? [...fragmentsOf(model, false), ...(lone ? model.atoms.filter((a) => !bonded.has(a.id)).map((a) => new Set([a.id])) : [])]
      : fragmentsHolding(model, typeof around === "number" ? [around] : around, false);
  const each = eachOn(model, ids);
  return ids.map((p, i) => heldTogether(model, p, each[i])).filter((part) => part.bonds.length > 0 || (lone && loneLabel(part)));
}

/** Some of a structure: these atoms, and the bonds between them. */
export const partOf = (model: Model, ids: Set<number>): Model => heldTogether(model, ids, { atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds });

/** `partOf`, of its atoms and the bonds that are on them, already found. */
function heldTogether(model: Model, ids: ReadonlySet<number>, { atoms, bonds }: Model): Model {
  // (a haptic bond whose ring is not all in the part binds none in it; a residue under its label, taken with only what is at its C=O,
  //  still bonded by that: chem/heldGroup)
  return endpointsHeld(
    heldWaysKept(model, {
      atoms,
      bonds: bonds.filter((b) => ids.has(b.a) && ids.has(b.b)),
    }),
  );
}

/**
 * The structures that hold these atoms, each as a part of the drawing - as *3D structure* makes them (chem/make3d), and as a drawing's
 * atoms are numbered in their own order (utils/drawnNumbers): one function, so that the two agree. A hydrogen bond is no bond of a
 * structure: the drawing's pieces that hold these atoms are taken by every bond drawn - a water a hydrogen bond holds comes with them -
 * and each is then split by the structure's bonds, so what a hydrogen bond alone joins - an enol and a water, an acid's dimer, a salt's
 * ion - is two structures, and neither holds it (CTFILE.md, *Bonds*).
 */
export function structuresIn(model: Model, atoms: Iterable<number>): Model[] {
  const structure = { ...model, bonds: model.bonds.filter((b) => !b.hydrogen) };
  return fragmentsHolding(model, atoms)
    .flatMap((ids) => fragmentsHolding(structure, ids))
    .map((ids) => partOf(structure, ids));
}

/**
 * The atoms of `part` Clean-up leaves drawn out, whatever groups they are
 * in: those `expanded` holds - just drawn out of their label - a
 * stereocentre's, wedged, and any atom with more to it than its element and
 * charge (an isotope, a radical, an atom map...), which a label would not
 * say. A valence set to its element's own at its charge says nothing more
 * (`saysMore`): a file's VAL=4 on every Si leaves TMS and OTBS to be
 * written by name. So are the two atoms of a bond that is a query or a
 * reacting centre; and an H drawn as an atom that an arrow points to
 * (`referred`), or that shows something the atom it is on does not
 * (`ownLook`).
 */
function keptDrawn(part: Model, expanded: ReadonlySet<number>, referred: ReadonlySet<number>): Set<number> {
  const keep = new Set([...expanded, ...referred].filter((id) => part.atoms.some((a) => a.id === id)));
  const at = new Map(part.atoms.map((a) => [a.id, a]));
  for (const b of part.bonds) {
    const [a, c] = [at.get(b.a)!, at.get(b.b)!];
    if (b.query || b.reactingCentre) keep.add(a.id).add(c.id);
    if (a.el === "H" && ownLook(a, b, c)) keep.add(a.id);
    if (c.el === "H" && ownLook(c, b, a)) keep.add(c.id);
  }
  for (const a of part.atoms) {
    if (a.stereoCentre || Object.keys(chemistry(a)).some((k) => saysMore(a, k))) keep.add(a.id);
  }
  const drawing = drawingOf(part);
  for (const b of drawing.bonds) if (b.wedge) keep.add(part.atoms[b.wedge.narrow].id);
  return keep;
}

/**
 * What of `m` - a structure, the labels on it `out` drawn out - no label takes in for what the page names of it (`tied`) or for what is
 * put on part of it (docs/LAYOUT-2D.md, *What a group is left drawn for*), each with why. Atoms: each an arrow has an end on or an orbital
 * is on, a map that stands was made of, or a mark that stands is on. Bonds, no label taking in both atoms of one: each an arrow has an end
 * on or an orbital is on, each of a ring filled with a colour or given a circle, each with such a mark, each single one drawn bold, hashed
 * or dashed but the front edge of a ring in perspective, and each whose atoms or itself are not all of one colour and highlight, or whose
 * atoms are not all bold or numbered alike, so that a group written is of one look, which its label takes. A label on the page with any of these goes into no larger one.
 * `edges`: a front edge of two bold bonds, a ring of a PPh3 seen from its corner, taken for Clean-up's own too - where the fewest names
 * of a complex are looked for, or its PPh3 drawn out so could not be written again.
 */
function heldDrawn(m: Model, out: readonly LabelOut[], tied: Tied | undefined, edges: boolean): { atoms: Map<number, Stayed["why"]>; bonds: Map<number, Stayed["why"]> } {
  const atoms = new Map<number, Stayed["why"]>();
  const bonds = new Map<number, Stayed["why"]>();
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const labels = new Map(out.map((l) => [l.atom.id, l]));
  const hold = (id: number, why: Stayed["why"]) => {
    const label = labels.get(id);
    if (label) for (const b of label.bonds) bonds.set(b.id, why);
    else if (at.has(id)) atoms.set(id, why);
  };
  // (an atom of a label drawn out: numbered as its label is)
  const drawnOut = new Map(out.flatMap((l) => [...l.ids].map((id) => [id, l.atom] as const)));
  const numbered = (a: Atom) => (drawnOut.get(a.id) ?? a).numberShown;
  // (the front edge of a ring drawn in perspective: bold, a wedge widening to it at either end - Clean-up's own, as a phenyl's on a phosphine)
  const widens = (b: Model["bonds"][number], id: number, along = edges): boolean =>
    m.bonds.some((w) => w !== b && (w.a === id || w.b === id) && ((w.display === "wedge" && w.narrow !== id) || (along && w.display === "bold" && widens(w, w.a === id ? w.b : w.a, false))));
  for (const b of m.bonds) {
    const [p, q] = [at.get(b.a)!, at.get(b.b)!];
    if (p.el === "H" || q.el === "H") continue;
    const unlike = numbered(p) !== numbered(q) || p.weight !== q.weight || (["color", "highlight"] as const).some((k) => p[k] !== q[k] || (!!b[k] && b[k] !== p[k]));
    // (a double bond's "bold" is only the line its second one lies beside, Clean-up's own)
    const line = b.order === 1 && (b.display === "hashed" || b.display === "dashed" || (b.display === "bold" && !(widens(b, b.a) && widens(b, b.b))));
    if (unlike || line) bonds.set(b.id, "mark");
  }
  if (!tied) return { atoms, bonds };
  for (const [id, why] of tied.atoms) if (why === "mark") hold(id, why);
  for (const id of tied.mapped) if (at.has(id)) atoms.set(id, "map");
  for (const [id, why] of tied.atoms) if (why !== "mark") hold(id, why);
  for (const b of m.bonds) if (tied.bonds.has(b.id)) bonds.set(b.id, tied.bonds.get(b.id)!);
  return { atoms, bonds };
}

/**
 * The main-group atoms of six bonds of `m`, by their places, whose arrangement is stated - drawn, or given by its source (`From`) - and
 * could be another: kept drawn out, as no label (SF4Cl) says which of two isomers it is. A metal is in no group written by name.
 */
function arrangementsStated(m: Model, from: Pick<From, "asNew" | "arranged">): number[] {
  const bonded = new Map<number, number>();
  for (const b of m.bonds) for (const id of [b.a, b.b]) bonded.set(id, (bonded.get(id) ?? 0) + 1);
  const stated = m.atoms.filter(
    (a) => !isMetal(readAs(a)) && arrangedCentre(readAs(a), bonded.get(a.id) ?? 0) && (from.arranged?.has(a.id) || (!from.asNew && !arrangementMarked(a, m.atoms, m.bonds))),
  );
  if (!stated.length) return [];
  const ids = new Set(stated.map((a) => a.id));
  // (one that can be arranged one way only - SF5's - says nothing: marked as open where it could be another)
  const plain = { ...m, atoms: m.atoms.map((a) => (ids.has(a.id) ? { ...a, unsure: undefined } : a)) };
  return arrangementsMarked(plain, new Set(m.atoms.map((a) => a.id).filter((id) => !ids.has(id)))).atoms.flatMap((a, i) => (ids.has(a.id) && a.unsure ? [i] : []));
}

/**
 * The atoms of `part` that say its configuration, besides those `keptDrawn` holds: written into a label with their groups they would say
 * it no more, so no label takes one in (docs/LAYOUT-2D.md, *What no label takes in*). Both atoms of a double bond that has an E and a Z -
 * as the drawing or its source gives it (`given`), or open, marked so or not, for a label says neither that there are two nor which: the N
 * of an imine, a hydrazone, an oxime ether and an azo compound, so that Boc is the label on it and never NBoc - the two ends of an axis,
 * an allene's and a biaryl's, and of a longer run of double bonds, and each centre. A double bond with two groups alike at an end has
 * neither, and its N goes into a label as any other. Read of the drawing as it came, before a label on it is drawn out: a double bond
 * into one, NBoc on a C=N, has none that anybody stated.
 */
function sayingConfiguration(part: Model, given: Given | undefined, straight: ReadonlySet<number>): Set<number> {
  const out = new Set<number>(straight);
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const atom = (i: number) => part.atoms[i]?.id;
  const add = (...ids: (number | undefined)[]) => ids.forEach((id) => id != null && id >= 0 && index.has(id) && out.add(id));
  const alike = alikeIn(part);
  // (as the drawing says it)
  const said = stereoOf(part);
  for (const c of said.centres.keys()) if (!alike(c)) add(c);
  add(...sidedDoubles(part, said).flat());
  for (const key of said.axes.keys()) {
    const [p, q] = key.split(",").map(Number);
    if (!alike(p, q) && !alike(q, p)) add(p, q);
  }
  // (as its source gives it)
  for (const d of given?.configuration?.doubles ?? []) add(part.bonds[d.bond]?.a, part.bonds[d.bond]?.b);
  for (const x of [...(given?.axes ?? []), ...(given?.cumulated ?? []), ...(given?.configuration?.axes ?? []), ...(given?.configuration?.cumulated ?? [])]) add(...x.atoms.map(atom));
  // (and each that could have one, stated or not - a C=N beside an N or O with an H among them, which the layout marks as open nowhere,
  //  and a drawing puts on one side all the same: lib/chem/stereoOpen `movingCN`)
  const { atoms, bonds } = elementsAndBonds(part);
  if (!bonds.some((b) => b.order === 2)) return out;
  const open = openDoubleBonds({ atoms, bonds });
  add(...open.straight.map(atom), ...open.either.flatMap((k) => [atom(bonds[k].a), atom(bonds[k].b)]));
  for (const k of movingCN(atoms, bonds).keys()) {
    const [p, q] = [atom(bonds[k].a)!, atom(bonds[k].b)!];
    const grouped = (id: number) => part.bonds.some((b) => !b.hydrogen && (b.a === id || b.b === id) && !((b.a === p && b.b === q) || (b.a === q && b.b === p)));
    if (grouped(p) && grouped(q) && !alike(p, q) && !alike(q, p)) add(p, q);
  }
  return out;
}

/** The two atoms, by id, of each double bond of `m` that is E or Z as drawn: none with two groups alike at an end, which is neither. */
function sidedDoubles(m: Model, said: Said = stereoOf(m)): [number, number][] {
  const alike = alikeIn(m);
  return [...said.doubles.keys()].map((key) => key.split(",").map(Number) as [number, number]).filter(([p, q]) => !alike(p, q) && !alike(q, p));
}

/** Whether an H drawn, or its bond, has a colour, a highlight or a kind of number that the atom it is on has not: written into that atom's label, it would be lost (of a structure all in one colour, nothing is). */
function ownLook(h: Model["atoms"][number], bond: Model["bonds"][number], on: Model["atoms"][number]): boolean {
  const own = (x: { color?: string; highlight?: string }) => (!!x.color && x.color !== on.color) || (!!x.highlight && x.highlight !== on.highlight);
  return own(h) || own(bond) || (!!h.numberShown && h.numberShown !== on.numberShown);
}

/** Whether `key` of an atom's chemistry says what a label would not: its charge never; its valence where it is not its element's own at that charge (the hydrogens the same either way). */
function saysMore(a: Model["atoms"][number], key: string): boolean {
  if (key === "charge") return false;
  if (key === "valence") return a.valence !== valencesAt(a.el, a.charge ?? 0, a.radical)[0];
  return true;
}

/**
 * What a Clean-up is asked, beside which structures: of a selection, each structure only partly selected is cleaned by that part
 * (`part`: the selection's atoms and bonds, a bond counting by its two ends).
 */
export type CleanUpAsked = {
  part?: { atoms: Iterable<number>; bonds: Iterable<number> };
  /** Stopped by the chemist before it is done: it ends there and then, nothing of it applied (`CleanUpStopped`), what was asked of the engine for it let go of. */
  stop?: AbortSignal;
};

/** Said where the bond named to lie level or upright is of no structure cleaned up. */
export const BOND_NOT_CLEANED = "The bond named to lie level or upright is not in what was cleaned up, so nothing was moved.";

/** The words before why a part could not be cleaned up alone. */
export const PART_NOT_ALONE = "This part cannot be cleaned up alone: ";

/** Said where the part selected is only a ring system drawn in perspective, which Clean-up keeps as drawn. */
export const PART_IN_PERSPECTIVE = "This part is drawn in perspective and stays as it is";

/**
 * Whether `structure` (ids) is taken whole with its atoms `left` out: none, or only H's drawn at its stereocentres, which the layout
 * counts with their centres and draws where a wedge needs them (engineLayout `layoutJob`).
 */
function wholeWithout(model: Model, structure: ReadonlySet<number>, left: readonly number[]): boolean {
  if (!left.length) return true;
  const out = new Set(left);
  if (!model.atoms.every((a) => !out.has(a.id) || readAs(a) === "H")) return false;
  const centres = new Set([...layoutJob(partOf(model, new Set(structure)), undefined, false, true).folded.values()].flat());
  return left.every((id) => centres.has(id));
}

/**
 * The atoms of `structure` (ids) the selection makes a part of (docs/LAYOUT-2D.md, *A part between fixed neighbours*): its selected
 * atoms and the two ends of each selected bond, widened to whole ring systems - or null where the structure is cleaned whole: where
 * one atom or one bond of it is selected (a bond alone, or with its two ends, is one), none, or where the part widened takes in all of it -
 * all but the H's drawn at its stereocentres (`wholeWithout`). The rings are the core's (lib/chem/perception/facts), of the structure's own bonds.
 */
export function partSelected(model: Model, structure: ReadonlySet<number>, atoms: Iterable<number>, bonds: Iterable<number>): number[] | null {
  const own = model.bonds.filter((b) => structure.has(b.a) && structure.has(b.b));
  const byId = new Map(own.map((b) => [b.id, b]));
  const chosenBonds = [...new Set(bonds)].flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const ends = new Set(chosenBonds.flatMap((b) => [b.a, b.b]));
  const lone = [...new Set(atoms)].filter((id) => structure.has(id) && !ends.has(id));
  if (chosenBonds.length + lone.length < 2) return null;
  const ids = [...structure];
  const index = new Map(ids.map((id, i) => [id, i]));
  const el = new Map(model.atoms.map((a) => [a.id, readAs(a)]));
  const graph = { atoms: ids.map((id) => ({ el: el.get(id) ?? "C" })), bonds: own.filter(ofTheStructure).map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order })) };
  const facts = factsOf(graph);
  const part = new Set([...ends, ...lone].map((id) => index.get(id)!));
  for (let grew = true; grew; ) {
    grew = false;
    graph.bonds.forEach((b, k) => {
      if (part.has(b.a) === part.has(b.b) || !facts.inRing[k]) return;
      const system = facts.ringSystems.find((sys) => sys.atoms.includes(b.a))!;
      for (const a of system.atoms) part.add(a);
      grew = true;
    });
  }
  if (wholeWithout(model, structure, ids.filter((_, i) => !part.has(i)))) return null;
  return [...part].map((i) => ids[i]).sort((p, q) => p - q);
}

/**
 * What Clean-up, having made `before` into `after`, adds to the selection `sel`, of the structures selected whole (`wholeWithout`): each
 * atom new to the drawing - an H drawn to carry a wedge, an atom of a label drawn out, a haptic bond's star - that is joined, itself or
 * through other new ones, to their selected atoms alone, and each new bond between two of them. So what was selected whole is so still,
 * and what is done next is done to all of it. Where a part of a structure is selected, those atoms are what was picked, and they stay
 * the ones selected, whatever is drawn on them: the next key is for them alone.
 *
 * Of a structure whose bonds are not all selected - its atoms picked one by one, no bond with them - the new atoms alone, no new bond:
 * a bond's right-click menu acts on every bond selected, and a wedge chosen there for one new C-H would be drawn on all of them.
 */
export function selectionAdded(before: Model, sel: Pick<Sel, "atoms" | "bonds">, after: Model): Sel {
  const was = new Set(before.atoms.map((a) => a.id));
  const fresh = after.atoms.filter((a) => !was.has(a.id)).map((a) => a.id);
  const [atoms, bonds] = [new Set<number>(), new Set<number>()];
  if (!sel.atoms.size) return { atoms, bonds };
  // (the atoms of the structures selected whole; and of those, the atoms of the ones whose bonds are selected with them - one atom by
  //  itself has none, and is so where no bond between two selected atoms is left out anywhere)
  const [growing, bonded] = [new Set<number>(), new Set<number>()];
  const left = before.bonds.filter((b) => sel.atoms.has(b.a) && sel.atoms.has(b.b) && !sel.bonds.has(b.id));
  for (const ids of fragmentsHolding(before, sel.atoms, false)) {
    if (!wholeWithout(before, ids, [...ids].filter((id) => !sel.atoms.has(id)))) continue;
    const withBonds = !(ids.size > 1 ? left.some((b) => ids.has(b.a)) : left.length);
    for (const id of ids) {
      if (!sel.atoms.has(id)) continue;
      growing.add(id);
      if (withBonds) bonded.add(id);
    }
  }
  const next = neighboursIn(after, false);
  const done = new Set<number>();
  for (const id of fresh) {
    if (done.has(id)) continue;
    // (the new atoms joined to one another, and the atoms that were there they are joined to)
    const [group, on] = [new Set([id]), new Set<number>()];
    for (const u of group) for (const v of next.get(u) ?? []) (was.has(v) ? on : group).add(v);
    for (const u of group) done.add(u);
    if (!on.size || ![...on].every((v) => growing.has(v))) continue;
    for (const u of group) atoms.add(u);
    if ([...on].every((v) => bonded.has(v))) for (const u of group) bonded.add(u);
  }
  const had = new Set(before.bonds.map((b) => b.id));
  for (const b of after.bonds) if (!had.has(b.id) && bonded.has(b.a) && bonded.has(b.b)) bonds.add(b.id);
  return { atoms, bonds };
}

/**
 * `piece` with the part `chosen` (ids) drawn afresh between the rest's atoms (lib/layout/around `layoutAround`, in the worker) and
 * nothing else of it redrawn: as edits to `model`, only the part's atoms, their H's, and the bonds of the part and to it. Every atom
 * outside the part stays exactly where it is and every bond outside it keeps its look; a centre beside the part keeps its wedges on
 * its own bonds (lib/layout/around `FixedDrawing.held`). A ring system drawn in perspective is held with the rest. None where every
 * atom of the part comes back to its place (`AT_STANDARD_LENGTH`): the part is left exactly as drawn. Throws, moving nothing, where
 * the part cannot be cleaned up alone, saying why. `chosen`, `{round}`: every group on the skeleton those atoms are, which stays where it
 * is (./skeletonKept `groupsRound`; *Skeleton* *As it lies*).
 */
async function partCleaned(model: Model, piece: Model, chosen: readonly number[] | { round: ReadonlySet<number> }, style: DrawingStyle, referred: ReadonlySet<number>, signal?: AbortSignal): Promise<Relayout | null> {
  // (every group on a skeleton that stays as it lies: a centre there whose wedges say nothing stays as it is drawn too)
  const round = "round" in chosen ? chosen.round : null;
  const job = layoutJob(piece, undefined, false, !!round, referred);
  const { ids } = job;
  const n = ids.length;
  const index = new Map(ids.map((id, i) => [id, i]));
  const byId = new Map(piece.atoms.map((a) => [a.id, a]));
  // (a ring system drawn in perspective - a chair, a cage's solid - is kept as it lies, as Clean-up of the whole keeps it: held with the rest)
  const deep = (i: number) => i < n && (byId.get(ids[i])?.z != null || !!job.recognised?.has(i));
  const onSkeleton = round && groupsRound(job.input, new Set([...round].flatMap((id) => index.get(id) ?? [])), n);
  if (onSkeleton && !onSkeleton.groups.length) return null;
  const input = onSkeleton?.input ?? job.input;
  const widened = onSkeleton?.groups ?? partWidened(input, (chosen as readonly number[]).flatMap((id) => (index.has(id) ? [index.get(id)!] : [])));
  const held = new Set(widened.filter(deep));
  if (held.size) {
    const systems = factsOf(input).ringSystems;
    for (const sys of systems) if (sys.atoms.some((a) => held.has(a))) for (const a of sys.atoms) held.add(a);
  }
  const part = widened.filter((a) => !held.has(a) && a < n);
  if (!part.length && round) return null;
  if (!part.length) throw new PartRefused(PART_IN_PERSPECTIVE);
  // (where the drawing is, over the style's bond length: the part drawn at the standard length, never smaller)
  const k = NOMINAL_BOND_LENGTH;
  const at = input.atoms.map((_, i) => (i < n ? { x: byId.get(ids[i])!.x / k, y: byId.get(ids[i])!.y / k } : null));
  // (the rest's wedges and drawn H's, as the layout has them: each wedge from its narrow end, to an H folded into its centre as -1)
  const foldedInto = new Map<number, number>();
  for (const [c, hs] of job.folded) for (const h of hs) foldedInto.set(h, c);
  const wedges: Wedge[] = [];
  const hydrogens: { on: number; at: { x: number; y: number } }[] = [];
  for (const b of piece.bonds) {
    if (b.stereo !== "up" && b.stereo !== "down") continue;
    const narrow = b.narrow ?? b.a;
    const other = narrow === b.a ? b.b : b.a;
    const from = index.get(narrow);
    if (from == null) continue;
    if (foldedInto.get(other) === from) {
      const h = byId.get(other)!;
      wedges.push({ from, to: -1, stereo: b.stereo });
      hydrogens.push({ on: from, at: { x: h.x / k, y: h.y / k } });
    } else if (index.has(other)) wedges.push({ from, to: index.get(other)!, stereo: b.stereo });
  }
  // (and an H the page refers to, plain, as it is drawn: with the rest, where its centre is, it stays there - with the part, drawn again)
  for (const [c, hs] of job.folded) {
    const h = hs.find((id) => referred.has(id));
    if (h != null && !hydrogens.some((x) => x.on === c)) hydrogens.push({ on: c, at: { x: byId.get(h)!.x / k, y: byId.get(h)!.y / k } });
  }
  const fixed: FixedDrawing = { at, stereo: { wedges, hydrogens }, unit: 1, held: true, deep: input.atoms.flatMap((_, i) => (deep(i) ? [i] : [])) };
  const r = await layOutAround(input, part, fixed, signal);
  if ("refused" in r) throw round ? new LayoutRefused(GROUPS_NOT_LAID, piece) : new PartRefused(`${PART_NOT_ALONE}${r.refused}`);
  // (a part that comes back where it was is left exactly as drawn: no bond's look, no drawn H changed - a clean part is never made worse)
  if (r.part.every((i) => !!at[i] && ownMath.hypot(r.layout.x[i] - at[i]!.x, r.layout.y[i] - at[i]!.y) <= AT_STANDARD_LENGTH)) return null;
  const change = await inPageTurns(relayingFrom(model, piece, job, r.layout, style, false, true), signal);
  // (nothing of the rest redrawn: what stays where it is takes no edit - its places exact, its depth, its wedges as drawn)
  const moving = new Set([...r.part, ...r.moved.flat()]);
  const flipped = new Set(r.flipped);
  const still = new Set(ids.flatMap((id, i) => (i < n && !moving.has(i) ? [id] : [])));
  const stays = (id: number) => still.has(id) || (foldedInto.has(id) && !moving.has(foldedInto.get(id)!));
  const carried = (a: Relayout["atoms"][number]): Relayout["atoms"][number] => {
    const i = index.get(a.id);
    const was = byId.get(a.id);
    if (i == null || !r.moved.some((b) => b.includes(i)) || was?.z == null) return a;
    // (a branch carried keeps its depth - turned over its bond, the other way)
    return { ...a, z: flipped.has(i) ? -was.z : was.z, ...(was.stereoCentre != null ? { stereoCentre: was.stereoCentre } : {}) };
  };
  return {
    ...change,
    atoms: change.atoms.filter((a) => !stays(a.id)).map(carried),
    bonds: change.bonds.filter((b) => {
      const bond = piece.bonds.find((x) => x.id === b.id);
      // (a bond outside the part keeps its look exactly)
      return !bond || !(stays(bond.a) && stays(bond.b));
    }),
    // (and two bonds of the rest that cross are drawn as they were)
    ...(change.gaps ? { gaps: gapsWhereMoved(piece, change.gaps, (id) => !stays(id)) } : {}),
  };
}

/**
 * `piece` with the part `chosen` cleaned up as *Way round* asks of a part (docs/EDITOR-2D.md, *Clean up with options*): the whole of
 * `piece` - the rest and the part together, as one rigid thing - turned about its middle until the bond named lies level or upright,
 * then the part drawn afresh between the rest's atoms (`partCleaned`), and the whole turned again, where the part moved the bond, to lay
 * it so exactly. Every atom of `piece` moves; the rest's keep their distances to each other. Throws, moving nothing, where `piece`
 * holds a ring system in perspective - as it lies, or once turned either time (`heldInDepth`) - which is never turned, or where the part
 * cannot be cleaned up alone.
 */
async function partTurned(model: Model, piece: Model, chosen: readonly number[], wayRound: BondLies, style: DrawingStyle, referred: ReadonlySet<number>, signal?: AbortSignal): Promise<Relayout> {
  const refused = () => new PartRefused(`This structure ${NOT_TURNED.replace(/^it /, "")}`);
  if (inPerspective(piece)) throw refused();
  const bond = piece.bonds.find((b) => b.id === wayRound.bond)!;
  const none: Relayout = { atoms: [], bonds: [] };
  const was = placesAfter(piece, none);
  // (turned first, as one: the rest and the part together)
  const first = relayoutTurned(piece, none, bondTurn(was.get(bond.a)!, was.get(bond.b)!, wayRound.lies));
  if (heldInDepth(piece, first)) throw refused();
  const to = new Map(first.atoms.map((a) => [a.id, a]));
  const turnedOf = (a: Model["atoms"][number]) => (to.has(a.id) ? { ...a, x: to.get(a.id)!.x, y: to.get(a.id)!.y } : a);
  const turnedPiece: Model = { ...piece, atoms: piece.atoms.map(turnedOf) };
  const turnedModel: Model = { ...model, atoms: model.atoms.map(turnedOf) };
  // (then the part cleaned between the rest's atoms where they now lie; and the bond, should the part have moved it, laid so exactly)
  const cleaned = (await partCleaned(turnedModel, turnedPiece, chosen, style, referred, signal)) ?? none;
  const now = placesAfter(turnedPiece, cleaned);
  const last = relayoutTurned(turnedPiece, cleaned, bondTurn(now.get(bond.a)!, now.get(bond.b)!, wayRound.lies));
  if (heldInDepth(turnedPiece, last)) throw refused();
  return last;
}

/** A part that could not be cleaned up alone, and why: said as it is, a sentence of its own. */
class PartRefused extends Error {}

/** The ids free on a page, from the next on: one for all the structures drawn anew in one step, moved on past each id one of them takes. */
export type FreeIds = { next: number };

/** The ids free on `page`, for what is drawn out of the labels of the structures drawn anew there in one step (`From.ids`). */
export const freeIdsOf = (page: { nextId: number }): FreeIds => ({ next: page.nextId });

/**
 * Where a structure laid out afresh comes from (docs/LAYOUT-2D.md, *One door*) - what there is to read of it, and nothing else. A
 * drawing on the page (`kind` "drawn"): what *Expand abbreviation* has just drawn out of a label (`expanded`) is left drawn out. One
 * nobody drew, just arrived (`kind` "new": a plugin's drawing of a SMILES, a molecule from 3D, Meno's own reading of a SMILES, a ring by
 * its size): what its source gives of its configuration (`given`), the double bonds its text leaves open (`open`), whether its forms
 * are a drawing nobody made (`asNew`: a four-bond metal's cross or X is not kept - docs/LAYOUT-2D.md, *A metal with four bonds* - but
 * laid out as from a SMILES), and of such a drawing the metals, by id, whose arrangement its input gave (`arranged`: their donors kept
 * opposite each other as it has them, and not marked as not given). A structure on the page never goes without the page's free ids (`ids`,
 * `freeIdsOf`): what is drawn out of its labels takes them, for its own first free one may be an atom of the structure beside it. One not
 * on the page yet has its own alone.
 */
export type From = ({ kind: "drawn"; ids: FreeIds } | { kind: "new"; ids?: undefined }) & {
  expanded?: ReadonlySet<number>;
  given?: Given;
  open?: OpenDoubles;
  asNew?: boolean;
  arranged?: ReadonlySet<number>;
  /** Not drawn yet: Meno's own reading of a SMILES, its atoms where nothing has put them, all it states given (engineLayout `layoutJob`'s `unplaced`). */
  unplaced?: boolean;
  /**
   * A drawing the chemist made, cleaned up (`cleanUp`): a centre whose wedges say no configuration is laid out with none, and marked so
   * (engineLayout `layoutJob`'s `unwedged`), rather than the whole left as drawn.
   */
  unwedged?: boolean;
  /**
   * The H's, by id, that something on the page refers to (`hydrogensReferredTo`): each a centre's own drawn again, the same atom, so
   * that what refers to it still does (engineLayout `layoutJob`'s `referred`; docs/LAYOUT-2D.md, *An H the page refers to*).
   */
  referred?: ReadonlySet<number>;
  /** What the page's arrows, orbitals, filled rings and atom maps name of it (./tiedTo): in no label written, and a label a map was made of left as it is. */
  tied?: Tied;
  /** Which of its groups that have a name are written by it, every other drawn out (./namedWhereCrossed `fewestNamed`): put down, and cleaned up where the key's own drawing lies on itself. */
  named?: NamedOf;
  /** The labels on its drawing drawn out, once for all the drawings tried of it with groups named (`named`): each names them by the same ids. */
  labelsOut?: { page?: ReturnType<typeof labelsOut> };
  /** Laid out by the engine though a drawing of it is kept (./complexesKept): what makes the drawings that are kept. */
  byEngine?: true;
  /** Aborted once nobody waits for it any more - the drawing changed, the paste undone: what is asked of the engine is let go of, and it is refused (`LetGo`). */
  signal?: AbortSignal;
};

/**
 * A structure laid out afresh: the labels on its drawing drawn out to be judged, each with the first id its atoms took (`drawnOut`,
 * document `drawnOutAsJudged`; none written back as it was), the groups written by name (`labels`; none where they are drawn out), the
 * structure as it was laid out (`part`, those labels drawn out and these written), and the edits that lay it out (`change`, of `part`).
 * `stayed`: asked to write or draw out every group, those it left as they were for what is tied to them or put on them (./tiedTo).
 * `unfolded`: a shape asked for, it is drawn as it comes, no nearer that shape (./toShape `cameNoNearer`).
 */
export type Cleaned = { labels: WrittenAsLabel[]; drawnOut: LabelDrawnOut[]; part: Model; change: Relayout; stayed?: readonly Stayed[]; unfolded?: boolean };

/**
 * A label on the drawing a Clean-up drew out to judge it: the label's atom as it was (`atom`), the first id its group's atoms and bonds
 * took (`from`), its group's atoms, the label's own among them (`ids`), and its bonds as they were (`bonds`).
 */
type LabelOut = { atom: Model["atoms"][number]; from: number; ids: ReadonlySet<number>; bonds: Model["bonds"] };

/**
 * Whether an atom is a label a Clean-up judges (docs/EDITOR-2D.md, *Clean up with options*): a group or formula's label - an
 * abbreviation, or a group held under an element's symbol - with nothing on the atom its group would not say again: no charge, isotope,
 * map, R group, or configuration of its own. Judged where Meno draws it out (`labelsOut`); a label it cannot - R, X, words it has no
 * group for - stays as it is.
 */
export function labelJudged(a: Model["atoms"][number]): boolean {
  if (a.el === "*" || (!a.abbrev && isElementSymbol(a.el)) || a.stereoCentre) return false;
  return Object.keys(chemistry(a)).every((k) => k === "abbrev");
}

/** Whether a piece is a label alone that Clean-up judges: one atom, a label (`labelJudged`) that stands for atoms bonded together. */
export function loneLabel(part: Model): boolean {
  if (part.atoms.length !== 1 || part.bonds.length) return false;
  const a = part.atoms[0];
  if (!labelJudged(a)) return false;
  return !!(a.abbrev ?? labelRead(a, standingBeside(part)(a.id)))?.bonds.length;
}

/** A structure whose layout was made and could not be taken - its stereochemistry not kept, an atom put on another, asked flat and not to be drawn so: why (`said`: a sentence of its own, said as it is), and the structure as it was laid out (`part`, its labels written). */
export class LayoutRefused extends Error {
  constructor(
    message: string,
    readonly part: Model,
    readonly said?: true,
  ) {
    super(message);
    this.name = "LayoutRefused";
  }
}

/** One trial of the groups written by name: those groups, the structure with them written, what the engine was given and what it laid out, and how much that hides (lib/chem/contract `hiddenIn`). */
type Trial = { labels: WrittenAsLabel[]; part: Model; job: LayoutJob; laid: Layout2D; hidden: number };

/** What a structure's source gives to read beside its drawing (`From`), its open double bonds already marked on it: the ends to keep straight on, by id. */
type Read = Pick<From, "given" | "asNew" | "arranged" | "unplaced" | "unwedged" | "referred" | "signal"> & { straight: ReadonlySet<number>; hydrogens: CleanUpOptions["hydrogens"]; perspective: CleanUpOptions["perspective"] };

/**
 * The one door every whole structure is laid out through (docs/LAYOUT-2D.md, *One door*): the Clean-up key, *Clean up this structure*,
 * *Clean up with options* and *Draw flat* (`cleanUp`), and every placement - a SMILES typed, looked up or pasted, a molecule from 3D, a step's structure
 * (`laidOut`), a conversation's new structure (conversation/change `planStructure`), a ring by its size (utils/quickAddSmiles `layRing`).
 * In this order, once: the groups a chemist would write by name tried (lib/chem/contract `contractionTrials`), and for each trial the
 * sugars' own chairs laid aside as the key lays them aside, the drawing read (`layoutJob`), given what its source gives (`withGiven`),
 * its open double bonds' ends kept straight on, its sugars as `options.chairs` asks, and laid out by the engine off the drawing's thread
 * (`layOut`); the trial that hides least put on the drawing (`relayoutFrom`). Placed (`labels` "drawnOut"), each of its groups is then
 * drawn out where its label stands, as *Expand abbreviation* lays one onto its bond, no other atom moved - or, where a group so drawn
 * out would lie on an atom or a bond or across a bond, the structure is laid out with every group drawn out. Throws where it cannot be
 * laid out - a `LayoutRefused` where the layout was made and could not be taken: its stereochemistry not the one drawn, or its atoms
 * (./atomsHeld: as many of each element and of each isotope after as before, H drawn or not).
 *
 * No label says less than its group (docs/LAYOUT-2D.md, *What no label takes in*): what says a configuration is kept out of every label
 * (`sayingConfiguration`), a label that stands for other atoms than its group is not written (`labelsThatHold`), and the drawing made is
 * compared with the structure as it was before its labels - its centres, each E or Z, its axes (`configurationStated`,
 * `configurationKept`): laid out once more with no group written where a label lost one, and refused where that does not keep it either.
 *
 * How, `options` says: one record (lib/chem/cleanUpOptions), given by the entrance that asks - the key its first choices, every
 * placement `labels` "drawnOut", *Draw flat* `chairs` "flat", *Clean up with options* the chemist's picks - and kept nowhere. Nothing
 * here asks who called. `labels`: the groups a chemist would write by name written so, where that hides less ("auto"), or every group
 * drawn out ("drawnOut" - a structure placed is never written in labels): laid onto its bond on the drawing the key makes, so that the
 * key, pressed on it, writes them and moves nothing else. `chairs`: each sugar a chair where it is known which, and a ring drawn in
 * perspective kept as it lies ("auto"), or every sugar flat and every ring laid out flat as any structure's ("flat"). `perspective`: a
 * cage seen in space where the rules draw it so ("auto"), or every ring system of two rings and more flat, refused where no flat drawing
 * of it reads ("flat", chem/perspectiveAsked). `wayRound`: the
 * drawing so made the way round Meno's rules lay it ("standard"), or turned as a whole about its middle (chem/wayRound) - by the step
 * of the lattice that leaves it nearest how it lay ("asItLies"), or until the bond named lies level or upright (`{bond, lies}`, the
 * bond's two atoms kept drawn, no label hiding them; a structure that does not hold the bond, the standard way round); a structure
 * that holds a ring system in perspective, which is never turned, refused, saying why. `skeleton`: laid out whole ("auto"), or, of a
 * drawing on the page, its rings, its longest chain and what joins them left as they lie, only its groups laid out round them
 * ("asItLies", `groupsLaid`); a structure with none of these as ever. `shape`: that drawing as it comes ("asItComes"),
 * or folded toward a width by a height, with the way round asked for its frame (chem/toShape); one that comes no nearer, refused.
 *
 * A complex on the page, *Labels* *Auto*: where the drawing so made lies on itself (./namedWhereCrossed `liesOnItself`), it is drawn as one
 * put down is (`laidOut`) - its groups drawn out but for the fewest names that show it well, by the same `fewestNamed` - if that lies on
 * itself at fewer places. One that is a complex whose finished drawing is kept takes that drawing, which is the one this makes
 * (`asKept`): nothing is laid out.
 *
 * Laid out elsewhere, each for its reason: a part between fixed neighbours (`partCleaned`) moves only that part; a conversation's
 * rewrite of some atoms (conversation/rewriteDraft) is ruled to move no atom it keeps; a record read from a file without coordinates
 * (lib/io/unplaced) is the pure library's, which cannot call this; a group is laid onto its bond (document `expandAbbreviation`,
 * lib/chem/abbreviationPlace); *Draw as chair* is the chemist's own projection.
 */
export async function drawnAfresh(part: Model, from: From, options: CleanUpOptions, style?: DrawingStyle): Promise<Cleaned> {
  const kept = await asKept(part, from, options, style);
  if (kept) return kept;
  if (from.kind === "new" || from.named || options.labels !== "auto" || !part.atoms.some((a) => isMetal(readAs(a)))) return drawnAsAsked(part, from, options, style);
  const own = await drawnAsAsked(part, from, options, style);
  const lying = liesOnItself(drawnModel(own)).length;
  if (!lying) return own;
  // (a complex the key's own way lays over itself: as it is put down - its groups drawn out but for the fewest names that show it well)
  const { signal } = from;
  const over = (e: unknown) => !!signal?.aborted || e instanceof LetGo;
  const made = new Map<Model, Cleaned>();
  const once: From = { ...from, labelsOut: {} };
  const fewest = await fewestNamed(
    async (named) => {
      const done = await drawnAsAsked(part, { ...once, named }, { ...options, labels: "drawnOut" }, style);
      const drawn = drawnModel(done);
      made.set(drawn, done);
      return drawn;
    },
    () => true,
    (e) => over(e) || e instanceof NotInTime,
  ).catch((e: unknown) => {
    if (over(e)) throw e;
    return null;
  });
  return fewest && liesOnItself(fewest).length < lying ? made.get(fewest)! : own;
}

/** Whether a Clean-up is asked for what a drawing is kept of: the first choice of every option, or that with every group drawn out. */
const asksAsKept = (options: CleanUpOptions): boolean =>
  (options.labels === "auto" || options.labels === "drawnOut") && (Object.keys(CLEAN_UP_DEFAULTS) as (keyof CleanUpOptions)[]).every((k) => k === "labels" || options[k] === CLEAN_UP_DEFAULTS[k]);

/**
 * `part`, a complex on the page whose finished drawing is kept (./complexesKept) - the same compound in every configuration, however it is
 * drawn - as that drawing has it, its middle where it was: each atom where the kept drawing's is, the groups Clean-up writes by name
 * written, and nothing laid out. Null, where it is laid out as ever: any other structure; another option asked, or letters that take
 * more room than those it was made with; a metal of four bonds drawn in the other form, the cross or the X, which stays the chemist's; one
 * the page names some of, or that has a mark, a colour or an atom left drawn where a name would hide it; and every group asked drawn out where
 * the kept drawing has no room for one.
 */
async function asKept(part: Model, from: From, options: CleanUpOptions, style: DrawingStyle | undefined): Promise<Cleaned | null> {
  if (from.byEngine || from.kind !== "drawn" || from.named || from.given || !style || !asksAsKept(options) || lettersTakeMore(style)) return null;
  if (!part.atoms.some((a) => isMetal(readAs(a)))) return null;
  const { expanded, referred, tied } = from;
  // (but for the mark of a metal whose arrangement is not given, which the kept drawing has too)
  const named = (a: Atom) => !!expanded?.has(a.id) || !!referred?.has(a.id) || !!tied?.mapped.has(a.id) || (!!tied?.atoms.has(a.id) && !(tied.atoms.get(a.id) === "mark" && a.unsure?.as.startsWith(ARRANGED)));
  if (part.atoms.some(named) || part.bonds.some((b) => tied?.bonds.has(b.id) || b.stereo === "either" || b.stereo === "wavy")) return null;
  await breathFor(from.signal);
  const kept = await complexKeptOf(part);
  if (!kept) return null;
  const drawn = complexOf(unpacked(kept));
  if (options.labels === "drawnOut" && drawn.atoms.some(labelJudged)) return null;
  const page = await labelsOut(part, from.ids, style, new Set(), options.labels === "drawnOut");
  const whole = (await labelsOut(drawn, freeIdsOf({ nextId: nextFree(drawn) }), style, new Set(), true)).model;
  await breathFor(from.signal);
  // (put down, only those the kept drawing has by name itself: every other group drawn out)
  const there = new Set(drawn.atoms.flatMap((a) => (labelJudged(a) ? [a.id] : [])));
  const names = options.labels === "drawnOut" ? [] : (kept.names ?? []).filter(([, at]) => !from.asNew || there.has(at));
  for (const to of matchesOf(whole, page.model)) {
    const done = laidAsKept(page, whole, names.filter(([, at]) => to.has(at)), to, !!from.asNew);
    if (done && keptIdentity(drawnModel(done)) === kept.is) return done;
  }
  return null;
}

/**
 * `laid`, a structure just laid out new, with its complex as its finished drawing is kept, where one is (`asKept`): so that a compound has the
 * one drawing by its name, by a SMILES, by a file and from 3D, and Clean-up moves nothing of it. As it was, where none is, or where its other
 * pieces, a salt's ions, would have no room beside it.
 */
export async function asKeptLaid(laid: Model, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  const part = complexOf(laid);
  const done = await asKept(part, { kind: "drawn", asNew: true, ids: freeIdsOf({ nextId: nextFree(laid) }), unwedged: true, signal }, CLEAN_UP_DEFAULTS, style);
  if (!done) return laid;
  const drawn = drawnModel(done);
  const mine = new Set(part.atoms.map((a) => a.id));
  const rest = laid.atoms.filter((a) => !mine.has(a.id));
  if (rest.some((a) => drawn.atoms.some((b) => ownMath.hypot(a.x - b.x, a.y - b.y) < 1.5 * NOMINAL_BOND_LENGTH))) return laid;
  return { ...laid, atoms: [...drawn.atoms, ...rest], bonds: [...drawn.bonds, ...laid.bonds.filter((b) => !mine.has(b.a))] };
}

/** `asKept`, its structure with its labels drawn out (`page`), each atom of the kept drawing drawn out (`whole`) the one of it `to` says; `asNew`: `From.asNew`. */
function laidAsKept({ model: m, out }: Awaited<ReturnType<typeof labelsOut>>, whole: Model, names: NonNullable<KeptComplex["names"]>, to: Matched, asNew: boolean): Cleaned | null {
  const forms = fourForms(m);
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  // (one form is the other where either has none: an alkene's metal has four bonds or five, by how the alkene is bound)
  const otherForm = ([i, form]: [number, string]) => (forms.get(at.get(to.get(whole.atoms[i].id)!)!) ?? form) !== form;
  if (!asNew && [...fourForms(whole)].some(otherForm)) return null;
  const labels = names.map(([label, id, on]): WrittenAsLabel => ({ label, at: to.get(id)!, atoms: [...groupFrom(whole, id, on)].map((x) => to.get(x)!) }));
  // (what is said of an atom, or put on it, that its name would hide: laid out as ever)
  const stays = keptDrawn(m, new Set(), new Set());
  const held = heldDrawn(m, out, undefined, false).bonds;
  if (labels.some((l) => l.atoms.some((id) => stays.has(id)) || m.bonds.some((b) => held.has(b.id) && l.atoms.includes(b.a) && l.atoms.includes(b.b)))) return null;
  const { model: part, same } = groupsWritten(m, labels, out);
  const reads = new Map(names.map(([, id, , side]) => [to.get(id)!, side]));
  const here = new Map(whole.atoms.map((a) => [to.get(a.id)!, a]));
  const mean = (of: (id: number) => number) => part.atoms.reduce((t, a) => t + of(a.id), 0) / part.atoms.length;
  const was = new Map(part.atoms.map((a) => [a.id, a]));
  const [dx, dy] = [mean((id) => was.get(id)!.x - here.get(id)!.x), mean((id) => was.get(id)!.y - here.get(id)!.y)];
  const atoms = part.atoms.map((a) => {
    const { x, y, z, stereoCentre, reads: side, unsure } = here.get(a.id)!;
    const way = reads.has(a.id) ? reads.get(a.id) : side;
    return { id: a.id, x: x + dx, y: y + dy, ...(z != null ? { z } : {}), ...(stereoCentre != null ? { stereoCentre } : {}), ...(way ? { reads: way } : {}), ...(unsure?.as.startsWith(ARRANGED) ? { arrangementOpen: true } : {}) };
  });
  const between = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const look = new Map(whole.bonds.map((b) => [between(to.get(b.a)!, to.get(b.b)!), b]));
  const mine = part.bonds.flatMap((b) => {
    const k = look.get(between(b.a, b.b));
    return k ? [{ id: b.id, kept: k.id, stereo: k.stereo, narrow: k.narrow == null ? undefined : to.get(k.narrow), display: k.display }] : [];
  });
  if (mine.length !== part.bonds.length) return null;
  const pageBond = new Map(mine.map((b) => [b.kept, b.id]));
  const behind = whole.bonds.flatMap((b) => (b.behindLaid ?? []).flatMap((front) => (pageBond.has(b.id) && pageBond.has(front) ? [{ back: pageBond.get(b.id)!, front: pageBond.get(front)! }] : [])));
  return {
    labels: labels.filter((l) => !same.has(l.at)),
    drawnOut: out.filter((l) => !same.has(l.atom.id)).map((l) => ({ at: l.atom.id, from: l.from })),
    part,
    change: { atoms, bonds: mine.map(({ kept: _kept, ...b }) => b), gaps: { among: part.bonds.map((b) => b.id), behind } },
  };
}

/** The piece of `m` that holds its metal, which Clean-up lays out alone: a salt's complex ion. */
export const complexOf = (m: Model): Model => {
  const metals = new Set(m.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));
  const ids = fragmentsOf(m, false).find((p) => [...p].some((id) => metals.has(id)));
  return ids ? partOf(m, ids) : m;
};

/** The atoms of the group of `m` that is joined by its atom `at` to `on`, outside it; the whole of `at`'s own piece, joined to none. */
function groupFrom(m: Model, at: number, on: number | null): Set<number> {
  const group = new Set([at]);
  for (const id of group) for (const b of m.bonds) if (b.a === id || b.b === id) for (const next of [b.a, b.b]) if (!(id === at && next === on)) group.add(next);
  return group;
}

/** `drawnAfresh`, by the groups `options.labels` asks for, or `from.named` names, whether or not a complex so drawn lies on itself. */
async function drawnAsAsked(part: Model, from: From, options: CleanUpOptions, style?: DrawingStyle): Promise<Cleaned> {
  const was = configurationStated(part, from);
  const faces = facesStated(part, from);
  const same = (done: Cleaned) => sameOnMetal(part, drawnModel(done));
  const kept = (done: Cleaned) => same(done) && configurationKept(was, part, drawnModel(done)) && facesHeld(faces, drawnModel(done));
  if (options.skeleton === "asItLies" && from.kind === "drawn" && style) {
    const done = await groupsLaid(part, from, options, style);
    if (done && !(sameAtomsHeld(part, drawnModel(done)) && kept(done))) throw new LayoutRefused(GROUPS_NOT_LAID, part);
    if (done) return done;
  }
  let done = await laidAfresh(part, from, options, style);
  // (a label that says less than its group: laid out with none written, whichever it was - what stood written on the page stays so)
  if (!kept(done) && options.labels !== "kept") done = await laidAfresh(part, from, { ...options, labels: "kept" }, style);
  if (!sameAtomsHeld(part, drawnModel(done))) throw new LayoutRefused(NOT_ITS_ATOMS, part);
  if (!same(done)) throw new LayoutRefused(NOT_ITS_COMPOUND, part);
  if (!kept(done)) throw new LayoutRefused(NOT_ITS_CONFIGURATION, part);
  return done;
}

/**
 * `part`, a drawing on the page, with its skeleton as it lies (*Skeleton*, ./skeletonKept `skeletonOf`): its groups written by name or
 * drawn out as `options.labels` asks, as the door writes them, and then only its groups laid out, round the skeleton (`partCleaned`) - each
 * ring, the longest chain and what joins them where they were, every bond of them with its look, a chair a chair. A bond named to lie
 * level or upright: the whole then turned as one. Null, where `part` has no skeleton to keep: drawn as ever.
 *
 * A name written now hides no atom of the skeleton from this: what the skeleton holds with every label drawn out stays, the atom a label
 * stands at too (an anilide's C and N, between its two rings, under NHPh) - but for one whose label so lies on something, where the
 * groups laid out with it lie on less.
 */
async function groupsLaid(part: Model, from: From, options: CleanUpOptions, style: DrawingStyle): Promise<Cleaned | null> {
  if (!skeletonOf(part).size) return null;
  const done = await drawnAfresh(part, from, { ...CLEAN_UP_DEFAULTS, labels: options.labels }, style);
  const there = new Set(part.atoms.map((a) => a.id));
  const out = new Set(done.drawnOut.map((l) => l.at));
  const labels = new Set(done.part.atoms.filter(labelJudged).map((a) => a.id));
  const round = skeletonOf(done.part, (id) => !there.has(id) || out.has(id) || labels.has(id));
  if (!round.size) return null;
  const laidRound = async (held: Set<number>): Promise<Cleaned> => ({ ...done, change: (await partCleaned(done.part, done.part, { round: held }, style, from.referred ?? new Set(), from.signal)) ?? { atoms: [], bonds: [] } });
  const drawn = options.labels === "kept" ? new Set<number>() : skeletonOf(labelsDrawnOut(part));
  const stay = done.part.atoms.flatMap((a) => (drawn.has(a.id) && !round.has(a.id) && !out.has(a.id) ? [a.id] : []));
  let laid = await laidRound(new Set([...round, ...stay]));
  const lying = stay.length ? liesOnItself(drawnModel(laid)) : [];
  if (lying.some((of) => of.some((id) => labels.has(id) && stay.includes(id)))) {
    const afresh = await laidRound(round);
    if (liesOnItself(drawnModel(afresh)).length < lying.length) laid = afresh;
  }
  return typeof options.wayRound === "object" && laid.part.bonds.some((b) => b.id === (options.wayRound as BondLies).bond) ? wayRoundOf(part, laid, options.wayRound) : laid;
}

/** Why groups are not laid out round a skeleton that is to stay as it lies. */
export const GROUPS_NOT_LAID = "its groups could not be laid out round its skeleton as it lies, so nothing was moved";

/** What is said where something else was asked of a structure that a skeleton left as it lies does not take: a shape, fewer H's, a ring laid flat. */
export const SKELETON_KEPT = "The skeleton stays as it lies: its shape, its H's and its rings are as they were drawn.";

/** Whether a centre said (`said`) carries an H of its own. */
const carriesH = (said: Said): boolean => [...said.centres.keys()].some((id) => (said.hydrogens.get(id) ?? 0) > 0);

/** Whether `options` ask something of `part` that its skeleton, left as it lies, does not take (`SKELETON_KEPT`). */
const skeletonAsked = (part: Model, o: CleanUpOptions): boolean =>
  o.skeleton === "asItLies" &&
  skeletonOf(part).size > 0 &&
  (o.shape !== "asItComes" || (o.hydrogens !== "auto" && carriesH(stereoOf(part))) || ((o.chairs === "flat" || o.perspective === "flat") && inPerspective(part)));

/** Why a drawing laid out afresh is not taken where it would not show the structure's configuration. */
export const NOT_ITS_CONFIGURATION = "the structure could not be laid out keeping its stereochemistry, so nothing was moved";

/**
 * What is stated of the configuration of a structure to be laid out afresh, before any of its groups is written or drawn out: what its
 * source gives (`withGiven`), else what its drawing says - but of the double bonds its text leaves open, which are drawn open
 * (`openMarked`).
 */
function configurationStated(part: Model, from: From): Said {
  const { model, straight } = openMarked(part, from);
  const given = from.given;
  const job = given && layoutJob(model, givenAtoms(given), from.unplaced, from.unwedged, from.referred);
  const said = job && givenFits(job, model) ? statedOf(withGiven(job, model, given), model) : stereoOf(model);
  if (!straight.size) return said;
  return { ...said, doubles: new Map([...said.doubles].filter(([key]) => !key.split(",").every((id) => straight.has(Number(id))))) };
}

/** Which face its metal is on of each ring bound face-on with unlike groups, by atom id: what the source gives, else what the drawing shows. */
function facesStated(part: Model, from: From): FaceHand[] {
  const job = from.given && layoutJob(part, givenAtoms(from.given), from.unplaced, from.unwedged, from.referred);
  if (!job || !givenFits(job, part)) return facesShown(part);
  const id = (k: number) => job.ids[k];
  return (withGiven(job, part, from.given!).input.faces ?? []).map((f) => ({ ...f, metal: id(f.metal), ring: f.ring.map(id) }));
}

/**
 * Whether `now`, `part` laid out afresh, shows all of the configuration stated of it (`was`): each centre, each double bond's E or Z and
 * each axis there as it was, by atom id - what a label stands for with it, or it would not be there (lib/chem/perception/stereo/compare
 * `compared`). What ./engineLayout `relayoutFrom` asks of the structure with its labels written, asked here of the one before them - but
 * of a group a label holds, which is asked there alone.
 */
function configurationKept(was: Said, part: Model, now: Model): boolean {
  const atSuch = atLabelOfSeveral(part);
  return compared(was, stereoOf(now), new Map(), { was: alikeIn(part), now: alikeIn(now) }, "configuration changed").every((d) => d.how === "closed" || atSuch(d));
}

/**
 * What of a trial's groups (`Contraction`, by `m`'s atoms) is written by name: each whose label stands for the atoms it is written in
 * place of - as many of each element and isotope, H drawn or not (./atomsHeld), and their charge - and takes in none that says the
 * structure's configuration (`saying`). One that does not is not written, and its group stays drawn; the others are written all the same.
 */
function labelsThatHold(m: Model, saying: ReadonlySet<number>): (cs: readonly Contraction[]) => WrittenAsLabel[] {
  const known = new Map<string, boolean>();
  const doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: m };
  let charge: number | null = null;
  const holds = (labels: readonly WrittenAsLabel[]) => {
    const written = writtenAsLabels(doc, labels).model;
    return written === m || (sameAtomsHeld(m, written) && chargeHeld(written) === (charge ??= chargeHeld(m)));
  };
  return (cs) => {
    const labels = cs.map((c) => ({ atoms: c.atoms.map((i) => m.atoms[i].id), at: m.atoms[c.at].id, label: c.label })).filter((l) => !l.atoms.some((id) => saying.has(id)));
    if (!labels.length || holds(labels)) return labels;
    return labels.filter((l) => {
      const key = `${l.label} ${l.at} ${l.atoms.join()}`;
      if (!known.has(key)) known.set(key, holds([l]));
      return known.get(key)!;
    });
  };
}

/** The charge of a drawing, each label's group counted with the charges its atoms have. */
const chargeHeld = (m: Model): number => labelsDrawnOut(m).atoms.reduce((t, a) => t + (a.charge ?? 0), 0);

/**
 * Whether two drawings of a structure with a metal are one compound, whatever its configuration: the same atoms bound to the same, each label's
 * group as it is bound where its label stands (./identityOf `structureInputOf`) - a ring by its face or by one atom, which the count of its
 * atoms (./atomsHeld) does not tell apart. A label Meno has no group for (L, X, Cp') is itself: a structure whose ligands are not stated is the
 * same as no other to identity, and yet stays what it was here. Of drawings with no metal at an atom or a label's bond, true.
 */
function sameOnMetal(a: Model, b: Model): boolean {
  if (![a, b].some((m) => m.atoms.some((x) => anyMetal.has(elementBeside({ to: x }) ?? "")))) return true;
  const [was, now] = [a, b].map((m) => {
    const { unstated: _count, ...input } = structureInputOf(m).input;
    return constitutionKey({ ...input, atoms: input.atoms.map((x) => (x.el === "*" || isElementSymbol(x.el) ? x : { ...x, el: x.el + HELD_NAME })) });
  });
  return was === now;
}

/** Why a drawing laid out afresh is not taken where it would be another compound than the structure: a ligand bound otherwise to its metal. */
export const NOT_ITS_COMPOUND = "the structure could not be laid out as the compound it is, so nothing was moved";

/** Why a drawing laid out afresh is not taken where it would hold other atoms than the structure. */
export const NOT_ITS_ATOMS = "the structure could not be laid out keeping all its atoms, so nothing was moved";

/** `drawnAfresh`, before its drawing is held to the structure's own atoms. */
async function laidAfresh(part: Model, from: From, options: CleanUpOptions, style?: DrawingStyle): Promise<Cleaned> {
  // (a breath for the page between each step of its own - what asked, the reading, each trial, the layout taken, each group drawn out -
  //  so that its frames go on between them, none of them longer than a layout's own on its way to the engine)
  const { signal } = from;
  await breathFor(signal);
  const flat = options.chairs === "flat";
  const marked = openMarked(part, from);
  const { straight } = marked;
  // (the labels on the drawing judged as any group is, whoever wrote them: each that Meno can draw out drawn out where it stands, and
  //  written again only where the rules write it - but where every label is to be kept as written)
  // (one an atom map standing on the page was made of, or with a mark that stands, left as it is: drawn out, neither would stand any more)
  const stays = marked.model.atoms.filter(labelJudged).flatMap((a): Stayed[] => {
    const why = from.tied?.mapped.has(a.id) ? "map" : from.tied?.atoms.has(a.id) && a.unsure ? "mark" : null;
    return why ? [{ atoms: [a.id], label: true, why }] : [];
  });
  // (every group drawn out as asked: by the chemist, or put down - not where the key looks for the fewest names)
  const allOut = options.labels === "drawnOut" && !(from.named && from.kind === "drawn");
  const drawOut = () => labelsOut(marked.model, from.kind === "drawn" ? from.ids : freeIdsOf({ nextId: nextFree(marked.model) }), style, new Set(stays.flatMap((s) => s.atoms)), allOut);
  const page = options.labels === "kept" ? { model: marked.model, out: [] } : await (from.labelsOut ? (from.labelsOut.page ??= drawOut()) : drawOut());
  const m = page.model;
  // (a label written again as it was - its group, in its words, where it stood - is that label as it was, nothing of it changed; but
  //  where every group is to be drawn out)
  const asWas = options.labels === "drawnOut" ? [] : page.out;
  const read: Read = { given: from.given, asNew: from.asNew, arranged: from.arranged, unplaced: from.unplaced, unwedged: from.unwedged, referred: from.referred, signal, straight, hydrogens: options.hydrogens, perspective: options.perspective };
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  // (each atom's H not drawn as the page counts them, so that no label written loses or adds one)
  const undrawn = undrawnHydrogens(m);
  // (what an arrow or a map on the page names, or what is put on part of a group: drawn)
  const held = heldDrawn(m, page.out, from.tied, !!from.named);
  const graph = contractGraph(
    m.atoms.map((a) => ({ el: readAs(a), charge: a.charge, hs: undrawn.get(a.id) ?? 0 })),
    m.bonds.map((b) => ({
      ...(held.bonds.has(b.id) ? { kept: true as const } : {}),
      a1: index.get(b.a)!,
      a2: index.get(b.b)!,
      order: b.order,
      ...(b.dative ? { dative: true } : {}),
      ...(b.coordination ? { coordination: true } : {}),
      ...(b.hydrogen ? { hydrogen: true } : {}),
      ...(b.endpoints ? { endpoints: b.endpoints.flatMap((e) => (index.has(e) ? [index.get(e)!] : [])) } : {}),
    })),
  );
  // (and a centre whose configuration its source gives, kept drawn out as one wedged on the page is - no label hides it: the key, on
  //  the drawing placed, finds it wedged there)
  const keep = new Set([...keptDrawn(m, from.expanded ?? new Set(), from.referred ?? new Set())].map((id) => index.get(id)!));
  for (const i of givenAtoms(from.given)) keep.add(i);
  for (const i of arrangementsStated(m, from)) keep.add(i);
  // (nor an atom that says what the structure's configuration is, read before the labels on the drawing were drawn out)
  // (and the E or Z that a group a label held as it was drawn - a file's NBoc, with its atoms' places - shows once it is drawn out)
  const saying = sayingConfiguration(marked.model, from.given, straight);
  if (m !== marked.model) for (const id of sidedDoubles(m).flat()) saying.add(id);
  for (const id of saying) keep.add(index.get(id)!);
  // (and the bond named to lie level or upright, drawn: no label hides its two atoms)
  const named = typeof options.wayRound === "object" ? m.bonds.find((b) => b.id === (options.wayRound as BondLies).bond) : undefined;
  if (named) for (const id of [named.a, named.b]) keep.add(index.get(id)!);
  const others = new Set(keep);
  for (const id of held.atoms.keys()) keep.add(index.get(id)!);
  // (the atoms of the labels on the drawing, drawn out: of two groups alike, the one written already written again)
  const written = new Set(page.out.flatMap((l) => [...l.ids].map((id) => index.get(id)!)));
  // (and asked flat, a bridged ring system drawn on the page: no label takes its place - an adamantyl's Ad)
  if (options.perspective === "flat") for (const i of bridgedRingAtoms(m)) if (!written.has(i)) keep.add(i);
  const trials = labelTrials(graph, keep, options.labels, written);
  const labelsOf = labelsThatHold(m, saying);
  // (asked for every group by its name, or for every one drawn out: those left as they were, each with why)
  const stayed = [
    ...(allOut ? stays : []),
    ...(options.labels === "byName" || options.labels === "byNameAlkylsDrawn"
      ? groupsHeld(m, held, labelsOf(labelTrials(unheld(graph), others, options.labels, written).next().value || []), labelsOf(labelTrials(graph, keep, options.labels, written).next().value || []))
      : []),
  ];
  const wayRound = options.wayRound === "asItLies" || named ? options.wayRound : "standard";
  const ratio = ratioAsked(options.shape);
  const turned = (done: Cleaned): Cleaned => ({ ...(ratio ? done : wayRoundOf(m, done, wayRound)), ...(stayed.length ? { stayed } : {}), ...(unfolded ? { unfolded } : {}) });
  // (and, a shape asked for, the drawing so made folded toward it, the way round asked for its frame: chem/toShape. One asked flat that has
  //  no flat drawing is folded no further: `takenOn` says so. One drawn as it comes, no nearer that shape: `unfolded`, said)
  let unfolded = false;
  const shaped = async (t: Trial): Promise<Trial> => {
    if (!ratio || t.laid.notFlat) return t;
    const laid = await laidToShape(m, t, ratio, wayRound, signal);
    unfolded = cameNoNearer(t.laid, laid, ratio);
    return { ...t, laid };
  };
  const placed = from.kind === "new";
  const taken = (out: readonly LabelOut[]): LabelDrawnOut[] => out.map((l) => ({ at: l.atom.id, from: l.from }));
  // (some of a complex's groups by name, and no other: laid out so, once - one of them a label of the drawing's as it was, that label)
  const byName = options.labels !== "drawnOut" ? null : from.named?.(m, labelsOf(namedContractions(graph, keep, written, false, 1)));
  if (byName?.length) {
    const t = await trialLaying(m, [...byName], read, flat, layingNow, page.out)();
    await breathFor(signal);
    const same = writtenBack(t.labels, page.out);
    return turned({ labels: t.labels.filter((l) => !same.has(l.at)), drawnOut: taken(page.out.filter((l) => !same.has(l.atom.id))), part: t.part, change: await takenOn(await shaped(t), style, flat, placed, signal) });
  }
  let best: Trial | null = null;
  let bare: Trial | null = null;
  // (each trial's next, should it hide anything, laid out alongside it on a worker beside the drawing's - which groups that one writes
  //  hangs only on whether this one hides any, not on how much - and taken where it is the one asked for: two trials in the time of one)
  const hidden: number[] = [];
  let next: { trial: readonly Contraction[]; laying: () => Promise<Trial> } | null = null;
  for (let trial = trials.next(); !trial.done; ) {
    const laying = next && sameTrial(next.trial, trial.value) ? next.laying : trialLaying(m, labelsOf(trial.value), read, flat, layingNow, asWas);
    await breathFor(signal);
    const after = trialAfter(graph, keep, hidden, options.labels, written);
    next = after ? { trial: after, laying: aheadLaying(() => trialLaying(m, labelsOf(after), read, flat, layOutAhead, asWas)) } : null;
    const t = await laying();
    hidden.push(t.hidden);
    if (t.part === m) bare = t;
    if (!best || t.hidden < best.hidden) best = t;
    trial = trials.next(t.hidden);
  }
  await breathFor(signal);
  const change = await takenOn(await shaped(best!), style, flat, placed, signal);
  // (every group drawn out: laid out so whole, asked for only where the groups have no room where their names stand)
  const whole = async (): Promise<Relayout> => takenOn(await shaped(bare ?? (await trialLaid(m, [], read, flat))), style, flat, placed, signal);
  if (options.labels !== "drawnOut" || best!.part === m) {
    // (the key: the names where a placement draws the groups out, one drawing - but where a shape is asked for, or every name)
    const stood = options.labels === "auto" && best!.part !== m && !ratio ? await namesStanding(m, best!, change, whole, style, signal) : null;
    const same = writtenBack(best!.labels, asWas);
    return turned({
      labels: best!.labels.filter((l) => !same.has(l.at)),
      drawnOut: taken(page.out.filter((l) => !same.has(l.atom.id))),
      part: best!.part,
      change: stood ?? change,
    });
  }
  // (placed: each group drawn out where its label stands - or, where one cannot be, the structure laid out with every group drawn out)
  const { inPlace, out } = await groupsOut(m, best!, change, whole, style);
  // (and the labels at a metal clear of each other with the groups drawn out, as they were with their names)
  if (inPlace && m.atoms.some((a) => isMetal(readAs(a)))) await inPageTurns(clearingAtMetals(m, out, style, false, new Set(best!.part.atoms.map((a) => a.id))), signal);
  return turned({ labels: [], drawnOut: taken(page.out), part: m, change: out });
}

/** `g` with no bond of it to stay drawn. */
const unheld = (g: ContractGraph): ContractGraph => ({ ...g, bonds: g.bonds.map(({ kept: _kept, ...b }) => b) });

/**
 * Of the groups that would be written by name but for what holds them (`free`), those left drawn out (`now`: the labels written) by what
 * `held` names in them, each with why: a tosyl of which only the tolyl is written, its SO2 drawn, is one, and a methyl. Not one
 * written but for one atom: Boc beside its N.
 */
function groupsHeld(m: Model, held: ReturnType<typeof heldDrawn>, free: readonly WrittenAsLabel[], now: readonly WrittenAsLabel[]): Stayed[] {
  const written = new Set(now.flatMap((x) => x.atoms));
  const hydrogens = new Set(m.atoms.flatMap((a) => (a.el === "H" ? [a.id] : [])));
  return free.flatMap((g): Stayed[] => {
    const inside = new Set(g.atoms);
    const left = g.atoms.filter((id) => !written.has(id) && !hydrogens.has(id)).length;
    if (!left || (left === 1 && g.atoms.some((id) => written.has(id)))) return [];
    const whys = new Set([...g.atoms.map((id) => held.atoms.get(id)), ...m.bonds.map((b) => (inside.has(b.a) && inside.has(b.b) ? held.bonds.get(b.id) : undefined))]);
    const why = WHYS.find((w) => whys.has(w));
    return why ? [{ atoms: g.atoms, why }] : [];
  });
}

/**
 * `m` with each label on it that Clean-up judges (`labelJudged`) - but those `stays` names - drawn out where it stands, as *Expand
 * abbreviation* draws one out (document `expandAbbreviation`), its new atoms and bonds taking their ids on from `ids` - which it moves
 * on past them - and each label so drawn out. A label Meno cannot draw out stays, and so does a salt's on a bond - CO2Na, SO3Na -,
 * unless every label is asked drawn out (`salts`): no bond would join its Na+ to the structure, and what is made of that in 3D would be
 * without it.
 */
async function labelsOut(m: Model, ids: FreeIds, style: DrawingStyle | undefined, stays: ReadonlySet<number>, salts: boolean): Promise<{ model: Model; out: LabelOut[] }> {
  let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: m, nextId: ids.next };
  const out: LabelOut[] = [];
  for (const a of m.atoms) {
    if (!labelJudged(a) || stays.has(a.id)) continue;
    await breath();
    // (its ids taken, and the next free moved past them, at once: another structure of the same Clean-up takes none of them)
    const from = ids.next;
    const before: WorkspaceDocument = { ...doc, nextId: from };
    const next = expandAbbreviation(before, a.id, undefined, style);
    if (next === before || !next.expanded) continue;
    if (!salts && m.bonds.some((b) => b.a === a.id || b.b === a.id) && inPieces(next.model, next.expanded)) continue;
    ids.next = Math.max(ids.next, next.nextId);
    out.push({ atom: a, from, ids: new Set(next.expanded), bonds: m.bonds.filter((b) => b.a === a.id || b.b === a.id) });
    const { expanded: _drawnOut, ...rest } = next;
    doc = rest;
  }
  return { model: out.length ? groupsKept(doc.model, new Set(out.flatMap((l) => [...l.ids]))) : m, out };
}

/** Whether these atoms, a group drawn out, are more than one piece: some that no bond joins to the rest. */
function inPieces(m: Model, atoms: readonly number[]): boolean {
  const own = new Set(atoms);
  const within = m.bonds.filter((b) => own.has(b.a) && own.has(b.b));
  const seen = new Set([atoms[0]]);
  for (let size = 0; size !== seen.size; ) {
    size = seen.size;
    for (const b of within) if (seen.has(b.a) || seen.has(b.b)) seen.add(b.a).add(b.b);
  }
  return seen.size < own.size;
}

/** The labels of `out` that `labels` writes again as they were: the same group - the atoms its label was drawn out as - in the same words, where it stood. By id. */
function writtenBack(labels: readonly WrittenAsLabel[], out: readonly LabelOut[]): Set<number> {
  const same = new Set<number>();
  for (const l of out) {
    const w = labels.find((x) => x.at === l.atom.id);
    if (w && w.label === l.atom.el && w.atoms.length === l.ids.size && w.atoms.every((id) => l.ids.has(id))) same.add(l.atom.id);
  }
  return same;
}

/**
 * `done`, a structure laid out afresh from `m` the standard way round, the way round `wayRound` asks (chem/wayRound): turned as a whole
 * about its middle, nothing else of it changed - each label reading as after a turn by hand; as it is, where no turn is asked or none
 * is needed. Throws, saying why, where it holds a ring system in perspective - as it is laid out, or once turned (`heldInDepth`) - which is
 * never turned.
 */
function wayRoundOf(m: Model, done: Cleaned, wayRound: CleanUpOptions["wayRound"]): Cleaned {
  if (wayRound === "standard") return done;
  if (heldInDepth(done.part, done.change)) throw new Error(NOT_TURNED);
  const angle = turnAsked(m, done.part, done.change, wayRound);
  if (angle === 0) return { ...done, change: whereItLay(done.part, done.change) };
  const turned = relayoutTurned(done.part, done.change, angle);
  if (heldInDepth(done.part, turned)) throw new Error(NOT_TURNED);
  return { ...done, change: whereItLay(done.part, turned) };
}

/** The structure a door's call lays out (`drawnAfresh`), as it is then: its labels written. */
export function drawnModel(c: Pick<Cleaned, "part" | "change">): Model {
  return relayout({ ...emptyWorkspaceDocument(), model: c.part, nextId: nextFree(c.part) }, c.change).model;
}

/** Several structures' edits as one. */
function allOf(changes: readonly Relayout[]): Relayout {
  return {
    atoms: changes.flatMap((c) => c.atoms),
    bonds: changes.flatMap((c) => c.bonds),
    added: changes.flatMap((c) => c.added ?? []),
    removed: changes.flatMap((c) => c.removed ?? []),
    eta: changes.flatMap((c) => c.eta ?? []),
    ...gapsOfAll(changes),
  };
}

/** `m` with the groups `labels` written by name, read, and laid out by the engine; how much it hides. */
function trialLaid(m: Model, labels: WrittenAsLabel[], read: Read, flat: boolean): Promise<Trial> {
  return trialLaying(m, labels, read, flat, layingNow)();
}

/** A breath for the page (utils/breath), and refused after it where nobody waits any more. */
async function breathFor(signal?: AbortSignal): Promise<void> {
  await breath();
  if (signal?.aborted) throw new LetGo();
}

/** The longest turn a step of a Clean-up takes on the page's own thread, in milliseconds: a page of a hundred complexes has many at once, each its own turns, and none of them is to hold a frame up. */
const PAGE_TURN_MOST_MS = 16;

/** How often, at most, what goes on the page is made ready for a page the chemist changes meanwhile. */
const READY_TRIES = 2;

/** `steps` gone through in turns that let the page go on between them (utils/inTurns), and refused where nobody waits any more. */
async function inPageTurns<T>(steps: Steps<T>, signal?: AbortSignal): Promise<T> {
  const done = await stepsInTurns(steps, { most: PAGE_TURN_MOST_MS, stopped: () => !!signal?.aborted });
  if (signal?.aborted) throw new LetGo();
  return done as T;
}

/** A layout begun now (`layOut`) and given when asked for: where it fails, that is seen there, not before. */
function layingNow(input: LayoutJob["input"], signal?: AbortSignal): () => Promise<Layout2D> {
  const laid = layOut(input, signal);
  laid.catch(() => undefined);
  return () => laid;
}

/**
 * A trial laid out ahead of being asked for (`trialLaying`, chem/layOut `layOutAhead`): begun now where there is a worker beside the
 * drawing's to lay it out on; else - nothing to be gained - or where it cannot be read now, read and laid out when it is asked for, as
 * any other.
 */
function aheadLaying(begun: () => () => Promise<Trial>): () => Promise<Trial> {
  let trial: (() => Promise<Trial>) | null = null;
  try {
    if (aheadPossible()) trial = begun();
  } catch {
    trial = null;
  }
  return () => (trial ??= begun())();
}

/** `m` with the groups `labels` written by name, one that is a label of its drawing as it was (`asWas`, `writtenBack`) that label's own atom, by id in `same`. */
function groupsWritten(m: Model, labels: readonly WrittenAsLabel[], asWas: readonly LabelOut[]): { model: Model; same: Set<number> } {
  const same = writtenBack(labels, asWas);
  const written = labels.length ? writtenAsLabels({ ...emptyWorkspaceDocument(), model: m }, labels).model : m;
  const kept = asWas.filter((l) => same.has(l.atom.id));
  const own = new Map(kept.map((l) => [l.atom.id, l.atom]));
  if (!own.size) return { model: written, same };
  // (and its bond marked as it was)
  const marks = new Map(kept.flatMap((l) => l.bonds.map((b) => [b.id, b.stereo] as const)));
  return { model: { atoms: written.atoms.map((a) => own.get(a.id) ?? a), bonds: written.bonds.map((b) => (b.order === 2 && marks.has(b.id) && marks.get(b.id) !== b.stereo ? { ...b, stereo: marks.get(b.id) } : b)) }, same };
}

/**
 * A trial (`trialLaid`) read now and its layout begun by `lay`: the trial, laid out, once asked for. A label of the drawing it writes
 * again as it was (`asWas`, `writtenBack`) is the label's own atom, as it was.
 */
function trialLaying(
  m: Model,
  labels: WrittenAsLabel[],
  read: Read,
  flat: boolean,
  lay: (input: LayoutJob["input"], signal?: AbortSignal) => () => Promise<Layout2D>,
  asWas: readonly LabelOut[] = [],
): () => Promise<Trial> {
  const written = groupsWritten(m, labels, asWas).model;
  const job = jobOf(written, m, read, flat);
  const laying = lay(inputLaid(job, written), read.signal);
  let trial: Promise<Trial> | null = null;
  return () => (trial ??= laying().then((laid) => ({ labels, part: written, job, laid, hidden: hiddenIn(job.input, laid) })));
}

/**
 * The trial `labelTrials` asks for after those whose counts hidden are `hidden` and one more, should that one hide anything - less
 * than any before it: which groups it writes hangs on that alone. Null where there is none.
 */
function trialAfter(
  graph: ContractGraph,
  keep: ReadonlySet<number>,
  hidden: readonly number[],
  labels: CleanUpOptions["labels"],
  written: ReadonlySet<number>,
): readonly Contraction[] | null {
  const trials = labelTrials(graph, keep, labels, written);
  let t = trials.next();
  for (const h of hidden) {
    if (t.done) return null;
    t = trials.next(h);
  }
  if (t.done) return null;
  t = trials.next(Number.MIN_VALUE);
  return t.done ? null : t.value;
}

/** Whether two trials write the same groups. */
function sameTrial(p: readonly Contraction[], q: readonly Contraction[]): boolean {
  const said = (cs: readonly Contraction[]) => JSON.stringify(cs.map((c) => [c.label, c.at, c.atoms]));
  return said(p) === said(q);
}

/** A trial's layout as edits to the structure it laid out; where they cannot be made, a `LayoutRefused` saying why. */
async function takenOn(t: Trial, style: DrawingStyle | undefined, flat: boolean, placed: boolean, signal?: AbortSignal): Promise<Relayout> {
  if (t.laid.notFlat) throw new LayoutRefused(NOT_DRAWN_FLAT[t.laid.notFlat], t.part, true);
  try {
    return await inPageTurns(relayingFrom(t.part, t.part, t.job, t.laid, style, flat), signal);
  } catch (e) {
    if (e instanceof LetGo) throw e;
    // (a structure placed, laid out with an atom on another and its stereochemistry kept: put down so, each such atom marked - the
    //  least-faulty drawing there is, rather than one nobody made, as it came. A drawing on the page is left as it is, as before)
    if (placed && e instanceof OverlapsRefused) return e.change;
    throw new LayoutRefused(e instanceof Error ? e.message : String(e), t.part);
  }
}

/**
 * What the engine is given for `written` - `m` with some of its groups written by name - from its drawing and what its source gives
 * (`read`, by `m`'s atoms).
 */
function jobOf(written: Model, m: Model, read: Read, flat: boolean): LayoutJob {
  const all = new Set(written.atoms.map((a) => a.id));
  // (a sugar's ring in depth that holds no projection the chemist chose - off its places, or Meno's own chair of every unit: drawn as the
  //  layout draws the compound - projections/projection `sugarDepthLost`)
  const { lost, own } = flat ? { lost: new Set<number>(), own: new Set<number>() } : sugarDepthLost(written, all);
  // (Meno's own chairs laid aside where a unit is drawn afresh - one kind of drawing; else kept where the layout draws the structure flat
  //  for a reason of its own: only the chemist's Draw as chair puts such a chair there)
  const aside = lost.size ? new Set([...lost, ...own]) : lost;
  const given = read.given && givenOnto(read.given, m, written);
  const job0 = layoutJob(written, givenAtoms(given), read.unplaced, read.unwedged, read.referred);
  // (a drawing nobody made keeps no metal's form - but one whose arrangement its input gave keeps the form it carries, the X of a square-planar centre so arranged)
  const arranged = read.arranged ?? new Set<number>();
  const plain = read.asNew
    ? { ...job0, asNew: true as const, ...(arranged.size ? { arranged } : {}), input: { ...job0.input, atoms: job0.input.atoms.map(({ fourForm, ...a }, i) => (fourForm && arranged.has(job0.ids[i]) ? { ...a, fourForm } : a)) } }
    : job0;
  const asRead: LayoutJob = { ...withChelatePairs(plain, written), ...(aside.size ? { depthLost: aside } : {}), ...(own.size ? { depthOwn: own } : {}) };
  let job: LayoutJob = given && givenFits(asRead, written) ? withGiven(asRead, written, given) : asRead;
  // (a run so given is drawn as given, not kept straight at its ends as the plugin's drawing of it may have them - a drawing of the
  //  structure with nothing given, which leaves an odd cumulene open: layout/drawn `openDoubleBonds`)
  if (job !== asRead && given?.cumulated.length) {
    const ends = new Set(given.cumulated.flatMap((c) => c.atoms));
    job = { ...job, input: { ...job.input, atoms: job.input.atoms.map(({ linear, ...a }, k) => (linear && !ends.has(k) ? { ...a, linear } : a)) } };
  }
  // (and one left open with one group at each end: each end kept straight on from it, so that it states neither cis nor trans - ST-4.4 -
  //  whatever the plugin's drawing of it said)
  const { straight } = read;
  if (straight.size) {
    const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
    const straightOn = (b: Model["bonds"][number]) => b.order === 2 && straight.has(b.a) && straight.has(b.b);
    const linear = new Set(job.ids.flatMap((id, k) => (straight.has(id) ? [k] : [])));
    // (an odd cumulene's the same, by its run's two ends: the cis or trans the plugin's drawing of it read, its ends now kept straight on)
    const runOpen = (c: Cumulated) => linear.has(c.atoms[0]) && linear.has(c.atoms[1]);
    const runs = job.input.cumulated ?? [];
    // (read from the plugin's drawing, whether or not another run of it is given, which takes the place of what the drawing read)
    const pictured = [...(asRead.input.cumulated ?? []), ...runs].filter(runOpen);
    const opened = [...written.bonds.filter(straightOn).map((b) => pair(b.a, b.b)), ...pictured.map((c) => pair(job.ids[c.atoms[0]], job.ids[c.atoms[1]]))];
    const { cumulated: _c, ...input } = job.input;
    const kept = runs.filter((c) => !runOpen(c));
    job = {
      ...job,
      opened,
      input: {
        ...input,
        atoms: job.input.atoms.map((a, k) => (linear.has(k) ? { ...a, linear: true } : a)),
        // (nor asked of the engine to lay out the cis or trans the plugin's drawing read: with its ends straight on it could show none, and
        //  `opened` keeps it from being taken as the drawing's - so this keeps the engine's input to what the text says, not a case of its own)
        bonds: job.input.bonds.map((b) => (b.stereo && b.order === 2 && linear.has(b.a) && linear.has(b.b) ? { a: b.a, b: b.b, order: b.order } : b)),
        ...(kept.length ? { cumulated: kept } : {}),
      },
    };
  }
  return withHydrogensAsAsked(withRingsAsAsked(withSugarsAsAsked(job, written, flat), read.perspective), read.hydrogens);
}

/**
 * `given`, said by the atoms and bonds of `from`, said by those of `to` - `from` with some groups written by name, which keeps every other
 * atom's and bond's id: what is said of an atom or bond `to` does not have is left out (a label stands for it, and states none of it).
 */
function givenOnto(given: Given, from: Model, to: Model): Given {
  if (from === to) return given;
  const atomAt = new Map(to.atoms.map((a, i) => [a.id, i]));
  const bondAt = new Map(to.bonds.map((b, k) => [b.id, k]));
  const atom = (i: number) => atomAt.get(from.atoms[i]?.id ?? NaN);
  const atoms = (is: readonly number[]) => {
    const out = is.map(atom);
    return out.every((x): x is number => x != null) ? out : null;
  };
  const pairOnto = <T extends { atoms: readonly [number, number]; refs: readonly [number, number] }>(r: T): T[] => {
    const a = atoms(r.atoms);
    const refs = atoms(r.refs);
    return a && refs ? [{ ...r, atoms: [a[0], a[1]], refs: [refs[0], refs[1]] }] : [];
  };
  const centreOnto = (c: ConfiguredCentre): ConfiguredCentre[] => {
    const at = atom(c.atom);
    const neighbours = atoms(c.neighbours);
    return at != null && neighbours ? [{ ...c, atom: at, neighbours }] : [];
  };
  const c = given.configuration;
  const configuration = c && {
    ...c,
    centres: c.centres.flatMap(centreOnto),
    doubles: c.doubles.flatMap((d) => {
      const bond = bondAt.get(from.bonds[d.bond]?.id ?? NaN);
      const ends = atoms(d.ends);
      return bond != null && ends ? [{ ...d, bond, ends: [ends[0], ends[1]] as [number, number] }] : [];
    }),
    ...(c.axes ? { axes: c.axes.flatMap(pairOnto) } : {}),
    ...(c.cumulated ? { cumulated: c.cumulated.flatMap(pairOnto) } : {}),
  };
  return {
    axes: given.axes.flatMap(pairOnto),
    cumulated: given.cumulated.flatMap(pairOnto),
    ...(configuration ? { configuration } : {}),
    ...(given.own ? { own: given.own.flatMap(centreOnto) } : {}),
    ...(given.shaped ? { shaped: given.shaped.flatMap((x) => renumbered(x, atom) ?? []) } : {}),
    ...(given.ends ? { ends: given.ends.flatMap((x) => ((a) => (a ? [{ ...x, atoms: [a[0], a[1]] as const }] : []))(atoms(x.atoms))) } : {}),
  };
}

/** What `given` says of `part`, some whole pieces of `model`: `givenOnto`, and the faces of its rings bound to a metal. */
function givenOfPart(given: Given, model: Model, part: Model): Given {
  const at = placesIn(model.atoms, part.atoms);
  const faces = given.faces?.flatMap((f) => (at(f.metal) == null ? [] : [{ ...f, metal: at(f.metal)!, ring: f.ring.map((i) => at(i)!) }]));
  return { ...givenOnto(given, model, part), ...(faces?.length ? { faces } : {}) };
}

/** The double bonds `open` leaves open that are `part`'s, some whole pieces of `model`. */
function openOfPart(open: OpenDoubles, model: Model, part: Model): OpenDoubles | undefined {
  const [atom, bond] = [placesIn(model.atoms, part.atoms), placesIn(model.bonds, part.bonds)];
  const mine = { straight: open.straight.flatMap((i) => atom(i) ?? []), either: open.either.flatMap((k) => bond(k) ?? []) };
  return mine.straight.length || mine.either.length ? mine : undefined;
}

/** The place in `to` of what has a place in `from`, by its number; undefined where `to` does not have it. */
function placesIn(from: readonly { id: number }[], to: readonly { id: number }[]): (i: number) => number | undefined {
  const at = new Map(to.map((x, i) => [x.id, i]));
  return (i) => at.get(from[i]?.id ?? NaN);
}

/**
 * A structure placed (`m`), laid out as trial `t` laid it out - some of its groups written by name - with each of those groups drawn out
 * where its label stands, one after another, as *Expand abbreviation* lays one onto its bond (document `expandAbbreviation`, the
 * dictionary's group turned or mirrored clear of what is drawn), and no other atom moved: as edits to `m`, its own atoms in the places
 * the group's do, a centre whose arrangement nobody gave (SF4Cl's S) marked so. Null where a group drawn out is not the atoms it stood for.
 */
async function drawnOut(m: Model, t: Trial, change: Relayout, style: DrawingStyle | undefined): Promise<Relayout | null> {
  let doc: WorkspaceDocument = relayout({ ...emptyWorkspaceDocument(), model: t.part, nextId: nextFree(m) }, change);
  const placed = new Map<number, { x: number; y: number }>();
  const gone: number[] = [];
  const written = new Set<number>();
  const open = new Set<number>();
  for (const g of t.labels) {
    await breath();
    const a = doc.model.atoms.find((x) => x.id === g.at);
    // (a group that could not be written - not joined to the rest by one bond - was laid out as it is drawn)
    if (!a || a.el !== g.label) continue;
    written.add(g.at);
    // (the dictionary's group laid out afresh on the bond as it lies now - not the one held where it was written, turned)
    const { abbrev: _held, ...label } = a;
    const fresh = { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((x) => (x.id === g.at ? label : x)) } };
    const out = expandAbbreviation(fresh, g.at, undefined, style);
    if (out === fresh || !out.expanded) return null;
    const matched = groupMatched(m, g, out.model, out.expanded);
    if (!matched) return null;
    matched.at.forEach((p, id) => placed.set(id, p));
    gone.push(...matched.gone);
    for (const id of matched.open) open.add(id);
    doc = out;
  }
  const atoms = [
    // (the atom a group is joined by: where its label was, read as the atom it is - no side of a label kept for it)
    ...change.atoms.map((x) => {
      if (!written.has(x.id)) return x;
      const { reads: _side, ...at } = x;
      return { ...at, ...(open.has(x.id) ? { arrangementOpen: true } : {}) };
    }),
    ...[...placed].map(([id, p]) => ({ id, x: p.x, y: p.y, ...(open.has(id) ? { arrangementOpen: true } : {}) })),
  ];
  return { ...change, atoms, bonds: [...change.bonds, ...edgesFlattened(m, atoms, change.bonds)], removed: [...(change.removed ?? []), ...gone] };
}

/**
 * Of `m`, its bonds drawn bold or as a wedge toward the viewer between two atoms that had a depth and have none by `atoms` - a phenyl's near
 * edge, its ring once turned on its bond and now flat -: plain, as edits, but for those `said` has. What such an edge stated is the depth.
 */
function edgesFlattened(m: Model, atoms: Relayout["atoms"], said: Relayout["bonds"]): Relayout["bonds"] {
  const deep = new Set(m.atoms.flatMap((a) => (a.z != null ? [a.id] : [])));
  const flat = new Set(atoms.flatMap((a) => (a.z == null && deep.has(a.id) ? [a.id] : [])));
  const has = new Set(said.map((b) => b.id));
  return m.bonds.flatMap((b) => ((b.display === "bold" || b.display === "wedge") && flat.has(b.a) && flat.has(b.b) && !has.has(b.id) ? [{ id: b.id, stereo: b.stereo, narrow: undefined, display: undefined }] : []));
}

/**
 * The groups of trial `t` of `m` drawn out, as a placement has them (docs/LAYOUT-2D.md, *One door*): each where its name stands
 * (`inPlace`), no other atom moved - or, where one so drawn out would lie on an atom or a bond or across a bond, `whole`: the structure laid
 * out with every group drawn out. So too where one only lies near another part of it (./namedWhereCrossed `liesOnItself`) and `whole` lies
 * on itself at fewer places.
 */
async function groupsOut(m: Model, t: Trial, change: Relayout, whole: () => Promise<Relayout>, style: DrawingStyle | undefined): Promise<{ inPlace: boolean; out: Relayout }> {
  const out = await drawnOut(m, t, change, style);
  // (never a group drawn out onto another atom or a bond, as no layout is taken that puts one there - engineLayout `relayoutFrom` - nor
  //  across a bond)
  if (!out || overlapsMade(m, out).length || drawnAcross(m, out, t.labels)) return { inPlace: false, out: await whole() };
  const near = groupsLying(m, out, t.labels);
  if (!near) return { inPlace: true, out };
  const other = await whole().catch((e: unknown) => {
    if (!(e instanceof LayoutRefused)) throw e;
    return null;
  });
  return other && groupsLying(m, other, t.labels) < near ? { inPlace: false, out: other } : { inPlace: true, out };
}

/** At how many places `m`, laid out by `change`, lies on itself with an atom of one of `groups` but the one it is joined by. */
const groupsLying = (m: Model, change: Relayout, groups: readonly WrittenAsLabel[]): number =>
  liesOnItself(drawnModel({ part: m, change })).filter((ids) => groups.some((g) => ids.some((id) => id !== g.at && g.atoms.includes(id)))).length;

/**
 * `stood`, edits to trial `t`'s structure taken from a layout of more atoms, moved so that the middle of its atoms stays where it is drawn,
 * as a layout of its own keeps it: so done again, nothing moves. Not where a ring kept in perspective stands as it was.
 */
function middleKept(t: Trial, stood: Relayout): void {
  const drawn = new Map(t.part.atoms.map((a) => [a.id, a]));
  const ids = new Set(t.job.ids);
  const pairs = stood.atoms.flatMap((a) => (ids.has(a.id) ? [[drawn.get(a.id)!, a] as const] : []));
  if (!pairs.length || pairs.some(([was, a]) => was.z != null && a.z != null && was.x === a.x && was.y === a.y)) return;
  const off = (of: (a: { x: number; y: number }) => number) => pairs.reduce((sum, [was, a]) => sum + of(was) - of(a), 0) / pairs.length;
  movedBy(stood, off((a) => a.x), off((a) => a.y));
}

/**
 * The names of trial `t` of `m` where a placement has the groups they stand for, where that is not where `change` has them: the structure
 * laid out with every group drawn out (`groupsOut`), each name at the atom its group is joined by, no other atom moved - so that the key,
 * pressed on a structure just placed, writes its names and moves nothing else. Null where `change` is that drawing already; where the
 * structure cannot be laid out so; where a complex's groups lie on something there, as it is placed with those by name; and, of any other
 * structure, where the names lie on more there than in `change`.
 */
async function namesStanding(m: Model, t: Trial, change: Relayout, whole: () => Promise<Relayout>, style: DrawingStyle | undefined, signal?: AbortSignal): Promise<Relayout | null> {
  const laid = await groupsOut(m, t, change, whole, style).catch((e: unknown) => {
    if (!(e instanceof LayoutRefused)) throw e;
    return null;
  });
  if (!laid || laid.inPlace || !sameAtomsHeld(m, drawnModel({ part: m, change: laid.out }))) return null;
  const metals = m.atoms.some((a) => isMetal(readAs(a)));
  if (metals && groupsLying(m, laid.out, t.labels)) return null;
  const there = new Set(t.part.atoms.map((a) => a.id));
  const bonds = new Set(t.part.bonds.map((b) => b.id));
  const stood: Relayout = {
    ...laid.out,
    atoms: laid.out.atoms.filter((a) => there.has(a.id)),
    bonds: laid.out.bonds.filter((b) => bonds.has(b.id)),
  };
  if (metals) await inPageTurns(clearingAtMetals(t.part, stood, style), signal);
  middleKept(t, stood);
  // (a complex whose names so lie on something is drawn as it is placed, with the fewest of them: `drawnAfresh`)
  return metals || liesOnItself(drawnModel({ part: t.part, change: stood })).length <= liesOnItself(drawnModel({ part: t.part, change })).length ? stood : null;
}

/** Whether a bond of one of `groups` drawn out (`out`, edits to `m`) crosses another bond. */
function drawnAcross(m: Model, out: Relayout, groups: readonly WrittenAsLabel[]): boolean {
  const gone = new Set(out.removed ?? []);
  // (a haptic bond's star and its bonds lie over their pi system by design: left out, as overlapsMade leaves them)
  const at = new Map(m.atoms.filter((a) => !gone.has(a.id) && a.el !== "*").map((a) => [a.id, { x: a.x, y: a.y }]));
  for (const a of out.atoms) if (at.has(a.id)) at.set(a.id, { x: a.x, y: a.y });
  const mine = new Set(groups.flatMap((g) => g.atoms));
  const bonds = m.bonds.filter((b) => !b.endpoints?.length && at.has(b.a) && at.has(b.b));
  for (const b of bonds) {
    if (!mine.has(b.a) && !mine.has(b.b)) continue;
    for (const c of bonds) {
      if (c.a === b.a || c.a === b.b || c.b === b.a || c.b === b.b) continue;
      if (segmentsCross(at.get(b.a)!, at.get(b.b)!, at.get(c.a)!, at.get(c.b)!)) return true;
    }
  }
  return false;
}

/**
 * The atoms of group `g` of `m` matched to the same group drawn out (`made`, ids in `drawn`), the atom it is joined by to itself: each of
 * its other atoms by element and bonds within the group, and each H drawn on it to an H the group draws on the same atom - else taken away,
 * as a layout takes away an H that states nothing (`gone`). Each matched atom's place in `drawn`, and those marked there as arranged
 * no way given (`open`). Null where the two are not one group.
 */
function groupMatched(m: Model, g: WrittenAsLabel, drawn: Model, made: readonly number[]): { at: Map<number, { x: number; y: number }>; gone: number[]; open: number[] } | null {
  const ours = new Set(g.atoms);
  const theirs = new Set(made);
  const ourEl = new Map(m.atoms.filter((a) => ours.has(a.id)).map((a) => [a.id, readAs(a)]));
  const theirAt = new Map(drawn.atoms.filter((a) => theirs.has(a.id)).map((a) => [a.id, a]));
  const near = (model: Model, set: ReadonlySet<number>) => {
    const n = new Map<number, number[]>();
    for (const b of model.bonds) {
      if (!set.has(b.a) || !set.has(b.b)) continue;
      n.set(b.a, [...(n.get(b.a) ?? []), b.b]);
      n.set(b.b, [...(n.get(b.b) ?? []), b.a]);
    }
    return n;
  };
  const ourNear = near(m, ours);
  const theirNear = near(drawn, theirs);
  const elOurs = (id: number) => ourEl.get(id);
  const elTheirs = (id: number) => theirAt.get(id)?.el;
  const heavy = (n: Map<number, number[]>, el: (id: number) => string | undefined, id: number) => (n.get(id) ?? []).filter((x) => el(x) !== "H");
  // (its atoms other than H, out from the one it is joined by)
  const order: number[] = [];
  const seen = new Set([g.at]);
  for (const queue = [g.at]; queue.length; ) {
    const u = queue.shift()!;
    order.push(u);
    for (const v of heavy(ourNear, elOurs, u)) {
      if (!seen.has(v)) {
        seen.add(v);
        queue.push(v);
      }
    }
  }
  const theirHeavy = made.filter((id) => elTheirs(id) !== "H");
  if (order.length !== g.atoms.filter((id) => elOurs(id) !== "H").length || order.length !== theirHeavy.length) return null;
  const to = new Map<number, number>();
  const used = new Set<number>();
  const fits = (u: number, c: number) => {
    if (used.has(c) || elTheirs(c) !== elOurs(u)) return false;
    const mine = heavy(ourNear, elOurs, u);
    const its = heavy(theirNear, elTheirs, c);
    if (mine.length !== its.length) return false;
    // (its neighbours matched so far are the matches of its own, and only those)
    const matched = mine.filter((v) => to.has(v)).map((v) => to.get(v)!);
    return matched.length === its.filter((x) => used.has(x)).length && matched.every((x) => its.includes(x));
  };
  const go = (k: number): boolean => {
    if (k === order.length) return true;
    const u = order[k];
    for (const c of k === 0 ? [g.at] : theirHeavy) {
      if (!fits(u, c)) continue;
      to.set(u, c);
      used.add(c);
      if (go(k + 1)) return true;
      to.delete(u);
      used.delete(c);
    }
    return false;
  };
  if (!go(0)) return null;
  const at = new Map<number, { x: number; y: number }>();
  const place = (id: number, c: number) => {
    const p = theirAt.get(c)!;
    at.set(id, { x: p.x, y: p.y });
  };
  to.forEach((c, u) => u !== g.at && place(u, c));
  const gone: number[] = [];
  for (const h of g.atoms.filter((id) => elOurs(id) === "H")) {
    const on = (ourNear.get(h) ?? []).find((v) => to.has(v));
    const c = on == null ? undefined : (theirNear.get(to.get(on)!) ?? []).find((x) => elTheirs(x) === "H" && !used.has(x));
    if (c == null) {
      gone.push(h);
      continue;
    }
    used.add(c);
    place(h, c);
  }
  return { at, gone, open: [...to].flatMap(([u, c]) => (arrangementMarked(theirAt.get(c), drawn.atoms, drawn.bonds) ? [u] : [])) };
}

/**
 * `model` with the double bonds its text leaves open (`From.open`, by its indices - and, where its source gave its configuration, those
 * the field leaves open; and, of a drawing nobody made, an odd cumulene's cis or trans nobody gave) drawn so: a wavy bond on a group; and
 * the ends of one with one group at each end, to be kept straight on, by id.
 */
function openMarked(model: Model, from: From): { model: Model; straight: Set<number> } {
  const { given } = from;
  let open = given?.configuration ? bothOpen(from.open, openOfField(model, given, from.unplaced)) : from.open;
  // (an odd cumulene's cis or trans in a drawing nobody made that Meno's own reading of the text did not give - a MOL block cannot say one,
  //  and a text Meno's reader does not take gives none: open, as one the text leaves open is; its picture shows one only by chance)
  if (from.asNew) open = bothOpen(open, runsOpenOf(model, given));
  // (a double bond the structure's own text leaves open, with an end of two groups: a wavy bond on a group - Brecher 2006, ST-4.4)
  const either = new Set(open?.either ?? []);
  // (one left open with one group at each end, its ends kept straight on: the plugin's own mark of either configuration taken off it,
  //  so that the drawing says it once, by its straight ends, and Clean-up keeps them straight as it keeps any drawn so - layout/drawn
  //  `straightEnds` reads no end of a bond so marked)
  const straight = new Set((open?.straight ?? []).map((i) => model.atoms[i]?.id).filter((id): id is number => id != null));
  const straightOn = (b: Model["bonds"][number]) => b.order === 2 && straight.has(b.a) && straight.has(b.b);
  if (!either.size && !straight.size) return { model, straight };
  return {
    model: {
      ...model,
      bonds: model.bonds.map((b, i) => {
        if (either.has(i) && b.order === 2) return { ...b, stereo: "either" as const };
        if (straightOn(b) && b.stereo === "either") {
          const { stereo: _s, ...rest } = b;
          return rest;
        }
        return b;
      }),
    },
    straight,
  };
}

/** What *Draw flat* asks of Clean-up: *Chairs* *Flat*, the rest as the key draws. */
export const DRAWN_FLAT: CleanUpOptions = Object.freeze({ ...CLEAN_UP_DEFAULTS, chairs: "flat" });

/** What every placement asks of the one door (`laidOut`, a ring by its size): *Labels* *Drawn out*, the rest as the key draws. */
export const PLACED: CleanUpOptions = Object.freeze({ ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });

/** What `part` is to be laid out from where it is a drawing kept as it came, as it came (chem/givenKept): what it was given, as nobody's drawing. */
function keptAsGiven(part: Model): Pick<From, "given" | "asNew"> {
  const given = givenKept(part);
  return given ? { given, asNew: true } : {};
}

/** How many structures a Clean-up has under way at once: enough that the workers always have the next to lay out, few enough that one stopped leaves them little still to do. */
const AT_ONCE = 8;

/** Each of `things` worked by `work`, `AT_ONCE` of them at a time, settled as `Promise.allSettled` settles them: in the order given. Rejects with `why` as `over` ends, no other begun. */
async function settledInTurn<T, R>(things: readonly T[], work: (thing: T) => Promise<R>, over: AbortSignal, why: () => Error): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = Array.from({ length: things.length });
  let next = 0;
  const hand = async (): Promise<void> => {
    while (next < things.length && !over.aborted) {
      const k = next++;
      [out[k]] = await Promise.allSettled([work(things[k])]);
    }
  };
  const all = Promise.all(Array.from({ length: Math.min(AT_ONCE, things.length) }, hand));
  let asked = () => {};
  const ended = new Promise<never>((_, fail) => {
    asked = () => fail(why());
    if (over.aborted) asked();
    else over.addEventListener("abort", asked);
  });
  return Promise.race([all.then(() => out), ended]).finally(() => over.removeEventListener("abort", asked));
}

/**
 * Cleans up the fragment an atom is in - or the fragments a selection's
 * atoms are in, or every structure on the canvas -
 * each where it was: laid out afresh by Meno's own engine (engineLayout),
 * off the drawing's thread, the groups a chemist would write by name
 * written so, and applied as one undo step. What *Expand abbreviation* has
 * just drawn out is left drawn out. One the chemist
 * edits meanwhile stays as it is made then, and the others go on (./meanwhile);
 * refuses, rather than changing anything, if every one was, or if the new
 * layout would not say the stereochemistry the old one said. A centre whose wedges say no
 * configuration is laid out with none and marked, the rest as ever; a
 * drawing kept as it came is laid out from what it was given (chem/givenKept). Of a structure only partly
 * selected (`asked.part`), only that part is drawn afresh, between the
 * rest's atoms, and nothing else of it (`partCleaned`). A projection - a ring drawn in
 * perspective, a chair the Projections tool put down - is kept where it is
 * and what is flat on it laid out onto it (`relayoutFrom`). `options`, what
 * this one Clean-up is asked (lib/chem/cleanUpOptions): the key's, the first
 * choices; *Clean up with options*, the chemist's picks; *Draw flat* on a
 * chair, `DRAWN_FLAT` - every ring laid out flat as any structure. *Reaction*
 * *Alike across the arrow*: every structure of each mapped reaction step it
 * asks about cleaned up, and each after an arrow then set the way round of
 * the one before it (chem/alikeAcross) - in the same one step; what could
 * not be set so, said (`NotAllAsAsked`). A group an arrow, an orbital or an atom map
 * on the page has atoms of, or with a colour, a number or a mark on part of it,
 * stays drawn out, only that one (`heldDrawn`); asked for every group by its
 * name, how many, and why, is said so too. Stopped (`asked.stop`), it ends there and then and
 * nothing of it is applied (`CleanUpStopped`).
 */
export async function cleanUp(
  store: CleanUpPage,
  around: number | Iterable<number> | null = null,
  options: CleanUpOptions = CLEAN_UP_DEFAULTS,
  asked: CleanUpAsked = {},
): Promise<void> {
  const flat = options.chairs === "flat" && options.skeleton !== "asItLies";
  // (each structure shown magnified laid out at its true size, and shown as large again: store relayout, utils/trueSize)
  const held = store.getState().model;
  const model = atTrueSize(held);
  const expanded = store.getState().justExpanded();
  const aroundIds = around == null ? null : typeof around === "number" ? [around] : [...around];
  // (*Reaction*, *Alike across the arrow*: every structure of each step the structures asked about lie in, and of each step joined to
  //  one of those, cleaned up - chem/alikeAcross; the steps read off the page as it is shown, where its arrows are)
  const steps =
    options.reaction === "alike" && !asked.part
      ? stepsHolding(mappedSteps(held, store.getState().arrows, store.getState().pluses, store.getState().cycles), aroundIds && piecesAsked(held, aroundIds, true).flatMap((p) => p.atoms.map((a) => a.id)))
      : [];
  const asking = aroundIds && steps.length ? [...aroundIds, ...steps.flatMap((s) => [...s.before, ...s.after].flat())] : aroundIds;
  // (each piece as it is: a structure of several parts is laid out piece by piece, its parts keeping where they stand; a label alone
  //  judged as any label is - but where every label is kept as written)
  const all = piecesAsked(model, asking, options.labels !== "kept");
  if (!all.length) return; // nothing to lay out
  // (a Newman pair is drawn as it is: two atoms at one place, which no flat layout keeps - Draw flat lays it out. A ring in perspective is
  //  kept by the layout itself, `relayoutFrom`)
  const isKept = (part: Model) => !flat && newmansIn(part).length > 0;
  const parts = all.filter((part) => !isKept(part));
  const pairs = all.filter(isKept).map((part) => ({ part, formula: partFormula(part), why: "it is a Newman projection, drawn as it is - Draw flat, in its right-click menu, lays it out flat" }));
  if (!parts.length) throw new CleanUpRefused(pairs, all.length);
  // (in the style it is drawn in: a bond to a terminal label drawn long enough for its labels)
  const style = styleOf(store.getState().docStyle);
  // (a structure only partly selected, by its part; one wholly selected, or by one atom or bond of it, whole)
  const chosen = new Map<Model, number[]>();
  if (asked.part) {
    const [atoms, bonds] = [[...asked.part.atoms], [...asked.part.bonds]];
    for (const part of parts) {
      const c = partSelected(model, new Set(part.atoms.map((a) => a.id)), atoms, bonds);
      if (c) chosen.set(part, c);
    }
  }
  const wholes = parts.filter((part) => !chosen.has(part));
  const partly = [...chosen];
  // (the bond named to lie level or upright, where one is: of a structure cleaned up, or nothing is moved)
  const bondNamed = typeof options.wayRound === "object" ? options.wayRound : null;
  const ofBond = (part: Model) => (bondNamed && part.bonds.some((b) => b.id === bondNamed.bond) ? bondNamed : null);
  if (bondNamed && !parts.some(ofBond)) throw new Error(BOND_NOT_CLEANED);
  const firstFree = store.getState().nextId;
  const ids = freeIdsOf({ nextId: firstFree });
  // (and each H something on the page refers to drawn again, the same atom: what refers to it still does - and no group written that
  //  would take away what an arrow, an orbital, a ring's fill or an atom map names)
  const { referred, tied } = tiesOf(store.getState());
  // (each followed on the page meanwhile: one edited, or all of it stopped, ends there, what is asked of the engine for it let go of -
  //  ./meanwhile)
  const placeOf = new Map(parts.map((part, k) => [part, k]));
  const watched = watchStructures(store, parts.map((part) => part.atoms.map((a) => a.id)), asked.stop);
  const { signal, over } = watched;
  const signalOf = (part: Model) => watched.signalOf(placeOf.get(part)!);
  const stands = (part: Model) => watched.stands(placeOf.get(part)!);
  const work = async () => {
    // (each on its own: one that cannot be laid out, refused, named with the rest below)
    const [settled, partSettled] = await Promise.all([
      // (through the one door, the groups a chemist would write by name written so: `drawnAfresh`)
      //  (a centre whose wedges say nothing laid out with none, marked; a drawing kept as it came laid out from what it was given, as it was
      //  placed: chem/givenKept)
      settledInTurn(wholes, (part) => drawnAfresh(part, { kind: "drawn", expanded, ids, unwedged: true, referred, tied, signal: signalOf(part), ...keptAsGiven(part) }, options, style), signal, over),
      // (a part, with a bond of its structure named to lie level or upright: the structure turned so as one, and the part cleaned - `partTurned`)
      settledInTurn(partly, ([part, atoms]) => (ofBond(part) ? partTurned(model, part, atoms, ofBond(part)!, style, referred, signalOf(part)) : partCleaned(model, part, atoms, style, referred, signalOf(part))), signal, over),
    ]);
    const laid = settled.map((r) => (r.status === "fulfilled" ? r.value : null));
    for (let tries = 0; ; tries++) {
      // (the structures after each arrow then set the way round of the structure before it, as one with the rest: chem/alikeAcross - that
      //  one as the page has it now, where it was edited meanwhile)
      const page = store.getState().model;
      const still = wholes.flatMap((part, i) => (stands(part) ? [i] : []));
      const alike = steps.length ? await drawnAlike(steps, still.map((i) => ({ part: wholes[i], done: laid[i] })), atTrueSize(page), { style, referred, options, beside: store.getState(), signal }) : null;
      // (and on the page between two of the chemist's steps, never into one)
      await watched.free();
      if (signal.aborted) throw over();
      // (an edit made since: they are set as the page is by now)
      if (alike && store.getState().model !== page) continue;
      const changes = new Map(still.map((i, n) => [i, alike?.changes[n] ?? null]));
      const making = putting(settled, partSettled, laid.map((c, i) => (stands(wholes[i]) ? c : null)), alike && { changes: wholes.map((_, i) => changes.get(i) ?? null), notAlike: alike.notAlike });
      // (what goes on the page, and all that is worked out of it there, made ready in turns before any of it is put on, so that the page
      //  goes from the one drawing to the other without standing still - and made anew for the page as it is by then, where the chemist has
      //  gone on meanwhile; one who does so again and again is not waited for: put on then as it is)
      if (tries >= READY_TRIES) return atOnce(making);
      const now = store.getState().model;
      const put = await inPageTurns(making, signal);
      const ahead = put.anew && put.anew.change.atoms.length >= WAY_LEAST ? store.getState().relayoutAhead?.(put.anew) : undefined;
      if (ahead) {
        await inPageTurns(ahead, signal);
        // (put on in a turn of its own, not at the end of the last one of these)
        await breath();
      }
      await watched.free();
      if (signal.aborted) throw over();
      if (store.getState().model === now) return put;
    }
  };
  /** What goes on the page as it now is of all that was laid out - each structure's own, or as one after an arrow is drawn (`alike`) - and what is left as drawn. */
  function* putting(settled: PromiseSettledResult<Cleaned>[], partSettled: PromiseSettledResult<Relayout | null>[], laid: readonly (Cleaned | null)[], alike: { changes: (Relayout | null)[]; notAlike?: NonNullable<Awaited<ReturnType<typeof drawnAlike>>>["notAlike"] } | null) {
    const each = laid.map((c, i) => (c && alike?.changes[i] ? { ...c, change: alike.changes[i]! } : c));
    // (the ions of a salt beside each other as they stood, and an ion of one atom with them, where it was asked about: chem/ionsBeside)
    const inParts = new Set(all.flatMap((part) => part.atoms.map((a) => a.id)));
    const [lone, there] = [new Set(aroundIds ?? model.atoms.map((a) => a.id)), store.getState().model];
    const bonded = new Set(model.bonds.flatMap((b) => [b.a, b.b, ...(b.endpoints ?? [])]));
    const single = !each.some((c) => c) || there !== held ? [] : model.atoms.filter((a) => !inParts.has(a.id) && !bonded.has(a.id));
    // (and what stands inside a ring of a structure cleaned up, asked about or not: it stays where it stood against that ring - chem/guestsKept)
    const inside = guestsIn([...wholes.map((part) => (stands(part) ? part : null)), ...single.map((a) => ({ atoms: [a], bonds: [] }))]).filter((g) => each[g.host]);
    const alone = single.filter((a, k) => ((a.charge || a.joined != null) && lone.has(a.id)) || inside.some((g) => g.guest === wholes.length + k));
    const pieces = [...wholes.map((part, i) => (stands(part) ? { part, laid: each[i] } : null)), ...alone.map((a) => ({ part: { atoms: [a], bonds: [] }, laid: null }))];
    const guests = inside.map((g) => (g.guest < wholes.length ? g : { ...g, guest: wholes.length + alone.indexOf(single[g.guest - wholes.length]) }));
    const ions = guestsKept(pieces, ionsBeside(pieces, ratioAsked(options.shape) != null, store.getState().pluses), guests);
    // (and each kept off the others it did not touch, those that stand together as one, a guest with what it is in: chem/keptClear)
    const together = guests.reduce((sets, { guest, host }) => {
      const its = sets.filter((s) => s.includes(guest) || s.includes(host));
      return [...sets.filter((s) => !its.includes(s)), [...new Set([...its.flat(), host, guest])]];
    }, setsTogether(pieces.map((p) => p?.part ?? null), store.getState().pluses));
    const grouped = new Set(together.flat());
    const drawnSo = (part: Model, change: Relayout | null) => (change ? drawnModel({ part, change }) : part);
    const nowOf = (i: number) => drawnSo(pieces[i]!.laid?.part ?? pieces[i]!.part, ions[i]);
    const units = [...together, ...wholes.flatMap((part, i) => (stands(part) && !grouped.has(i) ? [[i]] : []))];
    const stood: Stood[] = [];
    for (const unit of units) {
      stood.push({ was: unit.map((i) => pieces[i]!.part), now: unit.map(nowOf), stays: unit.some((i) => i < wholes.length && !pieces[i]!.laid) });
      yield;
    }
    for (const [i, [part]] of partly.entries()) {
      const r = partSettled[i];
      if (stands(part)) stood.push({ was: [part], now: [drawnSo(part, r.status === "fulfilled" ? r.value : null)], stays: true });
    }
    for (const { part } of pairs) stood.push({ was: [part], now: [part], stays: true });
    const asOne = new Set(stood.flatMap((u) => u.was.flatMap((m) => m.atoms.map((a) => a.id))));
    // (the page's other structures stay, and one cleaned up by itself stays clear of them - at an arrow, along its row)
    const others = structuresApart(atTrueSize(there)).filter((m) => !m.atoms.some((a) => asOne.has(a.id)));
    if (stood.length === 1 && others.length && !stood[0].stays) Object.assign(stood[0], rowOf(there, store.getState(), asOne));
    const aside = yield* clearOfEachOther(stood, others, [...store.getState().arrows.map((a) => [arrowEnds(a).from, arrowEnds(a).to] as const), ...store.getState().pluses.map((p) => [p, p] as const)], style);
    units.forEach((unit, u) => {
      const by = aside[u];
      if (by) for (const i of unit) ions[i] = relayoutMoved(pieces[i]!.laid?.part ?? pieces[i]!.part, ions[i] ?? { atoms: [], bonds: [] }, by);
    });
    const cleaned = each.flatMap((c, i) => (c ? [{ ...c, change: ions[i] ?? c.change }] : []));
    const ionsMoved = [...wholes.flatMap((_, i) => (each[i] ? [] : [ions[i]])), ...ions.slice(wholes.length)].filter((c): c is Relayout => !!c);
    const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
    // each structure laid out on its own: one that cannot be - its stereochemistry not kept, an atom put on
    // another - left as it is drawn, named, and the rest laid out all the same, as one step
    // (one edited meanwhile is the chemist's: nothing of it changed, and nothing said)
    const unlaid = [
      ...settled.flatMap((r, i) => (r.status === "rejected" && !(r.reason instanceof LayoutRefused) && stands(wholes[i]) ? [{ part: wholes[i], why: why(r.reason), ...(r.reason instanceof DoesNotFold ? { said: true as const } : {}) }] : [])),
      ...partSettled.flatMap((r, i) => (r.status === "rejected" && stands(partly[i][0]) ? [{ part: partly[i][0], why: why(r.reason), ...(r.reason instanceof PartRefused ? { said: true as const } : {}) }] : [])),
    ];
    // (each with the part it was laid out from: what is left as drawn is named by its atoms as they are on the page)
    const refused = settled.flatMap((r, i) => (r.status === "rejected" && r.reason instanceof LayoutRefused && stands(wholes[i]) ? [{ part: r.reason.part, from: wholes[i], why: r.reason.message, ...(r.reason.said ? { said: true as const } : {}) }] : []));
    const partChanges = partSettled.flatMap((r, i) => (r.status === "fulfilled" && r.value && stands(partly[i][0]) ? [r.value] : []));
    const edited = parts.filter((part) => !stands(part)).length;
    // (what was drawn out of its labels, on ids the chemist's own new atoms have not taken meanwhile)
    const by = Math.max(0, store.getState().nextId - firstFree);
    const onPage = (id: number) => (id >= firstFree ? id + by : id);
    const anew = cleaned.length || partChanges.length ? laidOnFreeIds({ change: allOf([...cleaned.map((c) => c.change), ...ionsMoved, ...partChanges]), labels: cleaned.flatMap((c) => c.labels), drawnOut: cleaned.flatMap((c) => c.drawnOut) }, firstFree, by) : null;
    return { cleaned, laid, alike, left: [...unlaid.map((u) => ({ ...u, from: u.part })), ...refused], edited, onPage, anew };
  }
  const { cleaned, laid, alike, left, edited, onPage, anew } = await work()
    .catch((e: unknown) => Promise.reject(signal.aborted ? over() : e))
    .finally(watched.end);
  if (anew) store.getState().relayout(anew);
  // (`from`, the part as it is on the page - what is named by its atoms; `part`, as it was laid out - what its formula is read from)
  const named = [...left.map((l) => ({ part: l.from, formula: partFormula(l.part), why: l.why, ...(l.said ? { said: l.said } : {}) })), ...pairs];
  // (and what was laid out, but not all as asked: structures not alike across the arrow, groups left drawn out for what is tied to them)
  const stayed = cleaned.flatMap((c) => c.stayed ?? []);
  // (a shape asked for as well, and lost by the way round of the structure before the arrow: said, never dropped in silence)
  const ratio = options.skeleton === "asItLies" ? null : ratioAsked(options.shape);
  // (and what else was asked of a structure whose skeleton stays as it lies: said too)
  const skeletons = wholes.flatMap((part, i) => (laid[i] && skeletonAsked(part, options) ? part.atoms.map((a) => a.id) : []));
  const unshaped = ratio ? laid.flatMap((c, i) => (c && alike?.changes[i] && shapeLostBy(c.part, c.change, alike.changes[i]!, ratio) ? c.part.atoms.map((a) => a.id) : [])) : [];
  // (a structure drawn as it comes, no nearer the shape asked for: said, not left to be found out)
  const unfolded = cleaned.flatMap((c) => (c.unfolded ? c.part.atoms.map((a) => a.id) : []));
  const also = [alike?.notAlike?.said, unshaped.length ? ALIKE_NOT_SHAPED : undefined, unfolded.length ? NOT_SHAPED : undefined, skeletons.length ? SKELETON_KEPT : undefined, staySaid(stayed)].filter((x): x is string => !!x).join(" ");
  if (named.length) throw new CleanUpRefused(named, all.length - edited, also || undefined);
  if (also) {
    // (about their atoms that are on the page: a smaller label written inside a group that stays - t-Bu on the Si of a silyl ether - has
    //  taken the others in, and a line about an atom that is gone is not shown: utils/tiedSaying)
    const there = new Set(store.getState().model.atoms.map((a) => a.id));
    throw new NotAllAsAsked(also, [...(alike?.notAlike?.atoms ?? []), ...unshaped, ...unfolded, ...skeletons, ...stayed.flatMap((s) => s.atoms)].map(onPage).filter((id) => there.has(id)));
  }
}

export { CleanUpStopped, CleanUpSuperseded, type CleanUpPage } from "./meanwhile";

/**
 * Along what a structure cleaned up by itself, its atoms `ids`, may be moved aside (chem/keptClear `Stood`): anywhere, one at no arrow; one
 * on a side of a reaction arrow, or written over it, along that arrow alone, so that it stays in its row; one at arrows that go two ways,
 * nowhere (`stays`).
 */
function rowOf(model: Model, page: Pick<EditorState, "arrows" | "pluses"> & Partial<Pick<EditorState, "cycles">>, ids: ReadonlySet<number>): Pick<Stood, "along" | "stays"> {
  const ways = page.arrows.filter(betweenStructures).flatMap((arrow) => {
    const { reactants, products } = reactionOf(model, arrow, page.pluses, page.arrows, page.cycles);
    const sides = [...reactants, ...products];
    const over = writtenAlong(model, arrow, page.pluses, new Set(sides.flat()), page.cycles);
    if (![...sides, ...over.map((o) => o.ids)].some((s) => s.some((id) => ids.has(id)))) return [];
    const { from, to } = arrowEnds(arrow);
    const long = ownMath.hypot(to.x - from.x, to.y - from.y);
    return long > 0 ? [{ x: (to.x - from.x) / long, y: (to.y - from.y) / long }] : [];
  });
  if (!ways.length) return {};
  const [along] = ways;
  return ways.every((w) => Math.abs(w.x * along.y - w.y * along.x) < SAME_ROW) ? { along } : { stays: true };
}

/** Two arrows go along one row where the one is turned from the other by less than this, as the sine of it: some five degrees. */
const SAME_ROW = 0.09;

/** What of the drawing the page's arrows, orbitals, filled and circled rings, marks and atom maps name (./tiedTo `tiedOn`), and of its H's drawn as atoms those they refer to (`hydrogensReferredTo`), one a map was made of among them. */
export function tiesOf(page: Pick<EditorState, "model" | "relations" | "arrows" | "structureMaps" | "ringFills" | "aromaticRings">): { referred: Set<number>; tied: Tied } {
  const tied = tiedOn(page);
  const referred = hydrogensReferredTo(page.relations, page.model);
  for (const a of page.model.atoms) if (a.el === "H" && tied.mapped.has(a.id)) referred.add(a.id);
  return { referred, tied };
}

/**
 * The H's drawn as atoms that something on the page refers to (docs/LAYOUT-2D.md, *An H the page refers to*): each end of an arrow
 * between atoms and of an electron-pushing arrow that is the H, its bond, or a gap at it. By id. A caption names a structure, by any
 * of its atoms - not the H - and stays with it whichever atom that is (utils/tiedCaptions).
 */
export function hydrogensReferredTo(relations: readonly Relation[], model: Model): Set<number> {
  const hydrogen = new Set(model.atoms.flatMap((a) => (a.el === "H" ? [a.id] : [])));
  const bondEnds = new Map(model.bonds.map((b) => [b.id, [b.a, b.b]]));
  const out = new Set<number>();
  for (const r of relations)
    for (const e of r.ends) {
      const on = "atom" in e && !e.h ? [e.atom] : "bond" in e ? (bondEnds.get(e.bond) ?? []) : "gap" in e ? e.gap : [];
      for (const id of on) if (hydrogen.has(id)) out.add(id);
    }
  return out;
}

/**
 * What was laid out all the same, but not all as asked: structures *Alike across the arrow* could not draw alike (chem/alikeAcross
 * `drawnAlike`), and groups and labels left as they were for what is tied to them (./tiedTo `staySaid`). In its own words, about those
 * atoms (`atoms`, as they are on the page now).
 */
export class NotAllAsAsked extends Error {
  constructor(
    said: string,
    readonly atoms: readonly number[],
  ) {
    super(said);
    this.name = "NotAllAsAsked";
  }
}

/**
 * The words a Clean-up that ended in `e` says, or null where it says nothing. One whose every structure
 * changed while it was worked on - an undo, a redo, any edit of the chemist's own - ends quietly, as *Stop* does: nothing of it is
 * applied, and that is not a failure. Anything else is one.
 */
export function failureSaid(e: unknown): string | null {
  if (e instanceof CleanUpSuperseded || e instanceof CleanUpStopped) return null;
  return `Clean-up failed: ${e instanceof Error ? e.message : String(e)}`;
}

/**
 * What Clean-up left as drawn, each structure by its formula and why: the
 * rest of what it was asked about laid out all the same (`of`, how many in
 * all). Its message says so whole.
 */
export class CleanUpRefused extends Error {
  /** What it left as drawn, each by its formula, and why. */
  readonly refused: readonly { formula: string; why: string }[];
  /** The atoms of what it left as drawn, as they are on the page: what its words are about. */
  readonly atoms: readonly number[];
  constructor(
    refused: readonly { formula: string; why: string; part?: Model; said?: true }[],
    readonly of: number,
    also?: string,
  ) {
    // (of one among others laid out, not "nothing was moved": that one was left as it is; a part's words, said as they are; and what
    //  else there is to say of the rest - what was not drawn alike - after it)
    const each = refused.map((r) => `${r.formula}: ${r.said ? r.why : r.why.replace(/, so nothing was moved\.?$/, ", so it was left as it is")}`).join("; ");
    const own = of === 1 ? (refused[0].said ? `${refused[0].why}.` : `Clean-up left ${refused[0].formula} as drawn: ${refused[0].why}.`) : `Clean-up left ${refused.length} of ${of} structures as drawn - ${each}.`;
    super(also ? `${own} ${also}` : own);
    this.name = "CleanUpRefused";
    this.atoms = refused.flatMap((r) => r.part?.atoms.map((a) => a.id) ?? []);
    this.refused = refused.map(({ formula, why }) => ({ formula, why }));
  }
}

/** A structure's formula as Hill writes one, its H carried counted as the page counts them (`undrawnHydrogens`); a label not an element written as it is. */
export function partFormula(part: Model): string {
  // (each atom's undrawn H as the page counts them - chem/drawing `undrawnHydrogens`: a dative, coordination or hydrogen bond as a
  //  drawing counts it, a valence a file sets first - so the formula said is the compound's: H3N->BH3 is BH6N; the chemistry check's
  //  ruling)
  const hs = undrawnHydrogens(part);
  const atoms: { el: string }[] = [];
  for (const a of part.atoms) {
    if (a.el === "*") continue;
    // (a held group's label written as it reads - the reader's mark stays out of a text a person sees; counted as the name it is)
    atoms.push({ el: a.el });
    // (a label not an element - an abbreviation - carries none counted here)
    for (let k = 0; k < (hs.get(a.id) ?? 0); k++) atoms.push({ el: "H" });
  }
  // (and its charge, as a formula writes one: NH4+, SO4 2-)
  const charge = part.atoms.reduce((t, a) => t + (a.charge ?? 0), 0);
  return formulaOf(atoms) + (charge ? `${Math.abs(charge) > 1 ? ` ${Math.abs(charge)}` : ""}${charge > 0 ? "+" : "-"}` : "");
}

/** Whether `given`'s atom indices are the job's: none of the drawing's atoms folded into another's. (The stars the engine is given for rings bound atom by atom come after them.) */
const givenFits = (job: LayoutJob, model: Model) => job.ids.length === model.atoms.length;

/**
 * `job` given what the structure's source says of its configuration (`Given`) in place of what its drawing says: the text's axes and odd
 * cumulenes, and - where the plugin sent its reading beside the drawing - its centres and double bonds, each as given and the drawing's own
 * reading of them set aside. A centre whose fourth place is a lone pair is given only where Meno's own rules hold one there
 * (lib/chem/lonePairCentres); one whose atoms are not the drawing's is not given. Meno's own centres (`Given.own`) are laid over the
 * plugin's, or - where it sent none - over the drawing's own reading, whose other centres and double bonds stand. The drawing laid out is
 * then held to the whole of it (`LayoutJob.stated`).
 */
function withGiven(read: LayoutJob, model: Model, given: Given, ungivenDoubles: "kept" | "dropped" = "kept"): LayoutJob {
  // (and how the donors of a centre of five or six stand, where the text or the molecule in 3D says it whole: laid out in its form, ./shapesLaid)
  const job = given.shaped?.length ? { ...read, shapes: [...given.shaped] } : read;
  const c = given.configuration;
  const own = given.own ?? [];
  // (and which face of a ring bound face-on its metal is on, where a molecule in 3D says it, or the text's marks at the ring's atoms: chem/facesDrawn)
  const faces = given.faces ?? facesGiven(job.input, [...(c?.centres ?? []), ...own]);
  const side = (b: { a: number; b: number }) => given.ends?.find((x) => x.atoms.includes(b.a) && x.atoms.includes(b.b))?.side;
  const sided = given.ends?.length ? { bonds: job.input.bonds.map((b) => (side(b) ? { ...b, allyl: side(b)! } : b)) } : {};
  const input = { ...job.input, ...sided, ...(given.axes.length ? { axes: given.axes } : {}), ...(given.cumulated.length ? { cumulated: given.cumulated } : {}), ...(faces.length ? { faces } : {}) };
  if (!c && !own.length) return { ...job, given: true, stated: true, input };
  const n = job.ids.length;
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const bondsThere = new Set(input.bonds.map((b) => pair(b.a, b.b)));
  const bonded = (x: number, y: number) => bondsThere.has(pair(x, y));
  const around = new Map<number, number[]>();
  for (const b of input.bonds) for (const [x, y] of [[b.a, b.b], [b.b, b.a]]) around.set(x, [...(around.get(x) ?? []), y]);
  const drawing = drawingOf(model);
  const keepsPyramid = lonePairCentres(drawing.atoms, drawing.bonds);
  // (the plugin's centres, where it sent them, and Meno's own laid over them; where it sent none, Meno's own laid over the drawing's reading)
  const centres = new Map(
    [...(c?.centres ?? []), ...own]
      .filter((x) => x.atom < n && x.neighbours.every((k) => k < n && bonded(x.atom, k)) && (x.neighbours.length === 4 || (input.atoms[x.atom].hs ?? 0) > 0 || keepsPyramid(x.atom)))
      .map((x) => [x.atom, tetraOfGiven(x, x.neighbours.length === 3 && !((input.atoms[x.atom].hs ?? 0) > 0))] as const),
  );
  // (a double bond by its atoms: the block's bond numbers are the drawing's, as it was read)
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  if (!c) return { ...job, given: true, stated: true, input: { ...input, atoms: input.atoms.map((a, k) => (centres.has(k) ? { ...a, tetra: centres.get(k)! } : a)) } };
  const doubles = new Map(
    c.doubles.flatMap((d) => {
      const b = model.bonds[d.bond];
      return b ? [[pair(index.get(b.a)!, index.get(b.b)!), d] as const] : [];
    }),
  );
  return {
    ...job,
    given: true,
    stated: true,
    input: {
      ...input,
      atoms: input.atoms.map((a, k) => {
        const { tetra: _drawn, ...rest } = a;
        const t = centres.get(k);
        return t ? { ...rest, tetra: t } : rest;
      }),
      bonds: input.bonds.map((b) => {
        const d = doubles.get(pair(b.a, b.b));
        // (a double bond the plugin gives nothing of, which the drawing reads cis or trans - an aromatic macrocycle's, which Meno's own
        //  rules read and the toolkit's do not: as the drawing reads it, as before; the two are listed in the differential)
        if (!d && ungivenDoubles === "kept") return b;
        if (!d) {
          const { stereo: _drawn, ...bare } = b;
          return bare;
        }
        const { stereo: _drawn, ...rest } = b;
        const ct = b.order === 2 ? cisTransOfGiven(d, b.a, b.b, (x) => around.get(x) ?? []) : null;
        return ct ? { ...rest, stereo: ct } : rest;
      }),
    },
  };
}

/**
 * How much of what a structure's source gives (`Given`) its drawing `model` does not show, read by the one reader: of its stereocentres, its
 * double bonds' cis or trans, and its axes, how many are not shown, of how many given. None where the given cannot be laid on the drawing's
 * atoms. For a drawing kept as it came (fromSmiles `drawingOf`), so that what it leaves out is said.
 */
export function notShownOf(model: Model, given: Given): { centres: [number, number]; doubles: [number, number]; axes: [number, number] } | null {
  const read = layoutJob(model, givenAtoms(given));
  if (!givenFits(read, model)) return null;
  const stated = statedOf(withGiven(read, model, given), model);
  // (each unit given and not shown as given: lost, turned or no longer one - lib/chem/perception/stereo/compare `compared`)
  const shown = stereoOf(model);
  // (one drawing, so one test of where its groups are alike, either side)
  const alike = alikeIn(model);
  const lost = compared(stated, shown, new Map(), { was: alike, now: alike }, "configuration changed").filter((d) => d.how !== "closed");
  const [centres, doubles, axes] = (["centre", "double", "axis"] as const).map((kind) => lost.filter((d) => d.kind === kind).length);
  return { centres: [centres, stated.centres.size], doubles: [doubles, stated.doubles.size], axes: [axes, stated.axes.size] };
}

/**
 * The double bonds of a structure whose source gave its configuration beside its drawing (`Given`) that could be cis or trans and that it
 * does not name: open, so drawn that they state neither - each end straight on, or a wavy bond on a group (Brecher 2006, ST-4.4), as the
 * layout's own test has them (lib/layout/drawn `openDoubleBonds`). Read from what was given and the drawing alone: nothing of Meno's own
 * reading of a SMILES. None where the plugin sent no configuration, or its atoms are not the drawing's.
 */
export function openOfField(model: Model, given: Given, unplaced = false): OpenDoubles | null {
  if (!given.configuration) return null;
  const read = layoutJob(model, givenAtoms(given), unplaced);
  if (!givenFits(read, model)) return null;
  // (what was given held, the drawing's own cis or trans of every other double bond set aside: what is left that could have one is open)
  return openDoubleBonds(withGiven(read, model, given, "dropped").input);
}

/**
 * A drawing kept as it came (fromSmiles `drawingOf`, where Meno's layout could not be made) with its open double bonds - the text's, and the
 * field's - drawn so that they state neither: a wavy bond on each (its ends cannot be put straight on without a layout). Else it would state
 * whatever the plugin's picture shows.
 */
export function openAsCame(model: Model, given: Given | undefined, open: OpenDoubles | undefined): Model {
  const all = bothOpen(open, given ? openOfField(model, given) : null);
  if (!all) return model;
  const ends = new Set(all.straight.map((i) => model.atoms[i]?.id));
  const either = new Set(all.either);
  return { ...model, bonds: model.bonds.map((b, i) => (b.order === 2 && (either.has(i) || (ends.has(b.a) && ends.has(b.b))) ? { ...b, stereo: "either" as const } : b)) };
}

/** Two sets of open double bonds as one: the text's, where Meno read it, and the field's. */
function bothOpen(p: OpenDoubles | null | undefined, q: OpenDoubles | null | undefined): OpenDoubles | undefined {
  if (!p) return q ?? undefined;
  if (!q) return p;
  return { straight: [...new Set([...p.straight, ...q.straight])], either: [...new Set([...p.either, ...q.either])] };
}

/**
 * `model` placed: a structure that has only just arrived, before it is added - a plugin's drawing of a SMILES, a molecule from 3D, a step's
 * structure - laid out through the one door (`drawnAfresh`) as the Clean-up key lays it out, every group drawn out: the key, pressed on
 * it, writes its labels and moves no other atom. In `style` - the app's, unless given. `given`: what its source gives of its configuration;
 * `open`: the double bonds its text leaves open (`OpenDoubles`). `asNew`: a drawing nobody made - a plugin's coordinates - whose forms are
 * not kept as a chemist's are (a four-bond metal's cross or X: docs/LAYOUT-2D.md, *A metal with four bonds*), but laid out as from a
 * SMILES; `arranged`, of such a drawing, the metals (by id) whose arrangement its input gave: their donors kept opposite each other as it
 * has them, and not marked as not given. `unplaced`: a structure nobody has drawn yet - Meno's own reading of a SMILES, its atoms not laid
 * out, all it states `given` - laid out from that alone, once (`From.unplaced`). A structure of several pieces - a salt's ions - is set out
 * together, then each piece with bonds laid out again on its own where it stands, as the key lays each out; so is a complex, whose metal's
 * form is known only from its first layout. `signal`: `From.signal`. A complex keeps by name those of its groups that drawn out would lie on
 * another part of it, or keep what its source gives from showing (`shows`), and no other (./namedWhereCrossed `fewestNamed`). Two complexes
 * or more in one model are each laid out so alone, and then set beside each other (./complexesApart): `shows` is asked of each. One
 * whose finished drawing is kept is put down as that has it (`asKeptLaid`), but `byEngine`, which is how those are made.
 */
export async function laidOut(
  model: Model,
  style: DrawingStyle = styleOf(drawnBy().drawingStyle),
  given?: Given,
  open?: OpenDoubles,
  asNew = false,
  arranged: ReadonlySet<number> = new Set(),
  unplaced = false,
  signal?: AbortSignal,
  shows: (drawn: Model) => boolean = () => true,
  byEngine = false,
): Promise<Model> {
  if (!model.bonds.length) return model;
  const from: From = { kind: "new", given, open, asNew, arranged, signal, ...(unplaced ? { unplaced } : {}) };
  if (!model.atoms.some((a) => isMetal(readAs(a)))) return laidOutOnce(model, from, style);
  // (several complexes at once: each alone, as it is drawn where it comes alone, and then set beside each other - ./complexesApart)
  const units = unitsApart(model, piecesOf(model));
  if (units) {
    const parts = units.map(({ ids }) => {
      const part = partOf(model, new Set(ids));
      return { part, said: { given: given && givenOfPart(given, model, part), open: open && openOfPart(open, model, part) } };
    });
    return laidApart(model, parts, ({ part, said }) => laidOut(part, style, said.given, said.open, asNew, arranged, unplaced, signal, shows, byEngine), style, { arranged, unplaced });
  }
  const laid = await fewestNamed((named) => laidOutOnce(model, { ...from, named }, style), shows, (e) => !!signal?.aborted || e instanceof LetGo || e instanceof NotInTime);
  return asNew && !byEngine ? asKeptLaid(laid, style, signal) : laid;
}

/**
 * A structure Meno has drawn without the door - a dictionary's (utils/quickAddSmiles `namedDrawn`), a file's given no places
 * (lib/io/unplaced) - as it is put down: as it is, but a complex whose drawing lies on itself somewhere, which is laid out as any other is
 * (`laidOut`) where that lies on itself at fewer places; and the labels at its metal clear of each other and of the other ligands' bonds, as
 * Clean-up has them (./labelsAtMetals). Dropped with `signal`.
 */
export async function complexPlaced(drawn: Model, style?: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  if (!complexToLay(drawn)) return inPageTurns(labelsClearing(drawn, style), signal);
  const laid = await laidOut(drawn, style, undefined, undefined, true, arrangedByName(drawn), undefined, signal, undefined, true).catch((e: unknown) => {
    if (signal?.aborted) throw e;
    return drawn;
  });
  return liesOnItself(laid).length < liesOnItself(drawn).length ? laid : inPageTurns(labelsClearing(drawn, style), signal);
}

/**
 * A compound typed (utils/quickAddSmiles `namedArriving`), its drawing by the dictionary `placed` (`complexPlaced`), as the key lays it out: once more through the door, as a SMILES' drawing is (`laidOutOnce`) - its groups drawn out where the key writes their names,
 * the bonds at its metals as long as `style`'s letters need, four of them the upright cross or the X - so that the key, pressed on it,
 * writes its labels and moves nothing else. A complex with groups by name is cleaned up, and the names that writes drawn out where they stand
 * (`namesOut`): the key's own drawing again. As it was, where the key refuses it, or where it would lie on itself at more places so. Dropped
 * with `signal`.
 */
export async function asKeyLays(placed: Model, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  if (!placed.bonds.length) return placed;
  if (placed.atoms.some((a) => isMetal(readAs(a))) && placed.atoms.some(labelJudged)) {
    const laid = namesOut(await cleanedByEngine(placed, style, signal), style);
    return liesOnItself(laid).length > liesOnItself(placed).length ? placed : laid;
  }
  return inStyle(placed, style, signal);
}

/** `drawn`, a finished drawing, laid out once more as the key lays it out in `style`, its groups by name as they are, so that its bonds have the room this style's letters take. As it was, where the key refuses it, or where it would lie on itself at more places so. */
export async function inStyle(drawn: Model, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  const laid = await eachAgain(drawn, drawn.atoms.some(labelJudged) ? { ...PLACED, labels: "kept" } : PLACED, style, signal).catch((e: unknown) => {
    if (signal?.aborted) throw e;
    return drawn;
  });
  return liesOnItself(laid).length > liesOnItself(drawn).length ? drawn : laid;
}

/** `m` as the Clean-up key draws it, each of its pieces laid out by the engine (`From.byEngine`), the groups a chemist would write by name written; a piece the key refuses, as it is. */
export async function cleanedByEngine(m: Model, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  const ids = freeIdsOf({ nextId: nextFree(m) });
  const pieces = piecesAsked(m, null, true);
  const mine = new Set(pieces.flatMap((p) => p.atoms.map((a) => a.id)));
  const cleaned = await Promise.all(
    pieces.map((part) =>
      drawnAfresh(part, { kind: "drawn", ids, unwedged: true, byEngine: true, signal }, CLEAN_UP_DEFAULTS, style).then(drawnModel, (e: unknown) => {
        if (signal?.aborted || !(e instanceof LayoutRefused)) throw e;
        return part;
      }),
    ),
  );
  const rest = m.atoms.filter((a) => !mine.has(a.id));
  return { atoms: [...cleaned.flatMap((c) => c.atoms), ...rest], bonds: cleaned.flatMap((c) => c.bonds) };
}

/** The most kinds of names `namesOut` tries one with another: two to that power of drawings, none of them laid out. */
const NAMES_TRIED = 5;

/**
 * `cleaned`, a complex as the key draws it, with the names it writes drawn out where they stand, no other atom moved - but for those that so drawn
 * would lie on another part of it: the fewest, those alike on a like atom together (docs/LAYOUT-2D.md, *A complex put down*). Where none
 * will do, the drawing that lies on itself at the fewest places.
 */
export function namesOut(cleaned: Model, style: DrawingStyle): Model {
  const kinds = [...alike(cleaned, cleaned.atoms.flatMap((a) => (labelJudged(a) ? [{ at: a.id, atoms: [a.id], label: a.el }] : []))).values()].slice(0, NAMES_TRIED);
  const sets = Array.from({ length: 1 << kinds.length }, (_, by) => new Set(kinds.flatMap((k, i) => (by & (1 << i) ? k.map((g) => g.at) : [])))).sort((p, q) => p.size - q.size);
  let best = { drawn: cleaned, lying: Infinity };
  for (const stay of sets) {
    let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: cleaned, nextId: nextFree(cleaned) };
    for (const a of cleaned.atoms) {
      if (!labelJudged(a) || stay.has(a.id)) continue;
      const { expanded: _drawnOut, ...next } = expandAbbreviation(doc, a.id, undefined, style);
      doc = next;
    }
    const lying = liesOnItself(doc.model).length;
    if (lying < best.lying) best = { drawn: doc.model, lying };
    if (!lying) break;
  }
  return best.drawn;
}

/** The metals of a drawing from the dictionary whose donors lie across from each other as its name says: those a drawing nobody arranged would be marked at, and this one is not. */
function arrangedByName(drawn: Model): Set<number> {
  const open = arrangementsMarked(drawn).atoms;
  return new Set(drawn.atoms.flatMap((a, i) => (open[i] !== a && !a.unsure ? [a.id] : [])));
}

/** Whether a drawing is a complex's that lies on itself somewhere: one `complexPlaced` lays out. */
const complexToLay = (drawn: Model): boolean => drawn.bonds.length > 0 && drawn.atoms.some((a) => isMetal(readAs(a))) && liesOnItself(drawn).length > 0;

/** `model` laid out as `laidOut` says, with the groups `from.named` writes by name, if any: once whole, then each of its pieces, or a complex, once more as the key lays it out. */
async function laidOutOnce(model: Model, from: From, style: DrawingStyle): Promise<Model> {
  const { signal } = from;
  let options = PLACED;
  const named = from.named && ((m: Model, groups: readonly WrittenAsLabel[]) => {
    const chosen = from.named!(m, groups);
    // (what is written by name here stays so when it is laid out once more)
    if (chosen?.length) options = { ...PLACED, labels: "kept" };
    return chosen;
  });
  const whole = drawnModel(await drawnAfresh(model, { ...from, ...(named ? { named } : {}) }, PLACED, style));
  // (a complex too, though it is one piece: a metal's four bonds, as they grew, are nearer the X or the upright cross, and the key lays it
  //  out in that form - so what is put down is what the key gives. Where the key refuses it, it stays as laid out)
  if (piecesOf(whole).length < 2 && !whole.atoms.some((a) => isMetal(readAs(a)))) return whole;
  return eachAgain(whole, options, style, signal);
}

/** `whole` with each of its pieces laid out once more where it stands, as the key lays each out; a structure of one piece the key refuses, as it is. */
async function eachAgain(whole: Model, options: CleanUpOptions, style: DrawingStyle, signal?: AbortSignal): Promise<Model> {
  const alone = piecesOf(whole).length < 2;
  // (each piece read from the drawing just made, as the key reads it - what was given is drawn there)
  const ids = freeIdsOf({ nextId: nextFree(whole) });
  const again = (atoms: Set<number>) =>
    drawnAfresh(partOf(whole, atoms), { kind: "drawn", ids, byEngine: true, signal }, options, style).catch((e: unknown) => {
      if (!alone || signal?.aborted) throw e;
      return null;
    });
  const pieces = (await Promise.all(fragmentsOf(whole, false).map(again))).flatMap((p) => p ?? []);
  if (!pieces.length) return whole;
  return relayout({ ...emptyWorkspaceDocument(), model: whole, nextId: nextFree(whole) }, allOf(pieces.map((p) => p.change))).model;
}

/**
 * The double bonds a structure's own text leaves without a configuration that could have one, by the drawing's indices (layout/drawn
 * `openDoubleBonds`): the ends to keep straight on, by atom, and the bonds to give a wavy bond, by bond.
 */
export type OpenDoubles = { straight: readonly number[]; either: readonly number[] };

/** `model`'s atoms and bonds as lib/layout/drawn reads which double bonds and runs could have an E and a Z: each atom's element, H and charge, and each bond's order. */
function elementsAndBonds(model: Model) {
  const d = drawingOf(model);
  return {
    atoms: d.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
  };
}

/**
 * The odd cumulenes (a butatriene's) of a drawing nobody made that `given` - Meno's own reading of the structure's text - does not give,
 * open (layout/drawn `openRuns`), by the drawing's indices: none where there are none.
 */
function runsOpenOf(model: Model, given: Pick<Given, "cumulated"> | undefined): OpenDoubles | null {
  const d = elementsAndBonds(model);
  const o = openRuns({
    ...d,
    ...(given?.cumulated.length ? { cumulated: given.cumulated } : {}),
  });
  if (!o.straight.length && !o.either.length) return null;
  // (the bonds by the model's own, by their atoms)
  const ids = model.atoms.map((a) => a.id);
  const either = o.either.flatMap((k) => {
    const [p, q] = [ids[d.bonds[k].a], ids[d.bonds[k].b]];
    const i = model.bonds.findIndex((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
    return i >= 0 ? [i] : [];
  });
  return { straight: o.straight, either };
}

/**
 * A plugin's drawing kept as it came - not laid out (`laidOut` refused) - with each odd cumulene's cis or trans (a butatriene's) it shows
 * other than the text gives marked unsaid: its double bond at an end of the run "either", drawn with a wavy bond. A MOL block cannot say a
 * run's cis or trans, so what the plugin's picture shows of one is chance: kept, it would state an isomer the text never wrote, or one it
 * left open. One the text gives (`given`), shown as given, stays. The same model where there is none.
 */
export function runsAsCame(model: Model, given: Pick<Given, "cumulated"> | undefined): Model {
  const d = drawingOf(model);
  const shown = readStereo(d.atoms, d.bonds).cumulated;
  if (!shown.length) return model;
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const told = new Map((given?.cumulated ?? []).map((c) => [pair(c.atoms[0], c.atoms[1]), c.cis]));
  const ends = new Set(shown.filter((r) => told.get(pair(r.atoms[0], r.atoms[1])) !== r.cis).map((r) => model.atoms[r.atoms[0]].id));
  if (!ends.size) return model;
  // (the run's own double bond at that end: an end of a run has no other)
  return {
    ...model,
    // (a bond read from a block carries "none" for no mark)
    bonds: model.bonds.map((b) => ((ends.has(b.a) || ends.has(b.b)) && b.order === 2 && (b.stereo ?? "none") === "none" ? { ...b, stereo: "either" as const } : b)),
  };
}
