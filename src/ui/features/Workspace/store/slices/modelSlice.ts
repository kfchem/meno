import { editorLayoutOptions } from "../../layoutOptions";
import { leftTogether } from "../../utils/readNotes";
import { sayOfWorkspace } from "../../../../notices";
import { cutShort, madeWords, wordsSaid } from "../../chem/keptAsWords";
import { tieRenumbered, wordsNotCutFreed, namesAtoms } from "../../utils/tiedCaptions";
import { paperNumbered } from "../../utils/compoundNumbers";
import { tiedAgain } from "../../utils/mentions";
import { aroundRenumbered } from "../../utils/bracketsRound";
import { styleOf } from "../../../../../lib/chem/style";
import type { Ref } from "../../../../../lib/chem/reference";
import { wordsAsLaid } from "../../utils/arrowWords";
import { wordsSet } from "../../../../../lib/chem/captions";
import { carriedPastH, labelSetOf, type LabelWeight } from "../../../../../lib/chem/layout2d";
import type { LabelSide } from "../../../../../lib/layout/names";
import { labelSidesIn, rowsOverBondsIn } from "../../utils/labelSide";
import type { ShowBox } from "../../utils/viewShow";
import { centredAt, drawnInStyle } from "../../utils/copyPaste";
import { chairDrawing, FIRST_FORM } from "../../projections/chair";
import { projectionBond } from "../../projections/extend";
import { CHAIR_CHANGED, withChair } from "../../projections/fromFlat";
import { sameStereo } from "../../chem/sameStereo";
import { HAWORTH_SCALE, haworthDrawing } from "../../projections/haworth";
import { withDoubleHydrogens } from "../../configuration/doubleHydrogens";
import { useAppSettings } from "../../../../../lib/settings/appSettings";
import { bondKeyPatch, bondKindPatchOn, bondKindStepPatch, doubleClickPatch, patchChangesNothing, type BondKey, type BondKindName } from "../../utils/bondKinds";
import { gestureStep } from "../../../../../lib/doc/document";
import { isQuadruple } from "../../../../../lib/chem/perception/graph";
import { gestureLabel } from "../../../../../lib/doc/stepWords";
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { newBondFrom } from "../../utils/geometry";
import { arrowsCleared } from "../../utils/arrowsClear";
import { bondLengthFrom } from "../../utils/magnified";
import { appearedNow } from "../../utils/appear";
import type { DocumentStore } from "../../../../../lib/doc";
import * as ops from "../../document";
import { isWatched, keepingAhead, tellKept } from "../../configuration/keptAhead";
import { drawnAheadOf } from "../../utils/drawnAhead";
import type { Steps } from "../../utils/inTurns";
import { removeConversations } from "../../conversation/ops";
import { depthStored, recognisedDepthOf } from "../../chem/depthHeld";
import { keepBack, nextFrame, notMade, sayKeptBack } from "../keptBack";
import { moveDropped, moveFrame, settledAfter } from "../moveSettled";
import { heldDrawnOut, heldFrom, heldSaying, heldTurnedOver, heldTurnedSaying, labelsTurnedWhole } from "../../chem/heldGroup";
import { renumbering } from "../../chem/atomMap";
import { whileMoving } from "../../chem/crossings";
import { useReadings } from "../../../../../lib/calc/readings";
import type { ImportedScheme, WorkspaceDocument } from "../../document";
import type { GroupStructure } from "../../../../../lib/chem/ligands";
import type { ArrowLook } from "../../../../../lib/chem/reactionArrow";
import { ARROW_LENGTH_BONDS } from "../../../../../lib/chem/reactionScheme";
import { EditorState, Atom, Bond, Arrow, Model, Drawn, type ArrowAtomMap, type ArrowFormPatch, type CopyTaken, type Molecule3D, type MarkAt, type Slide, type Thing, type ThingAt } from "../types";
import { atomsTaken, bondsAmong, drawingHeld, marksAtOf, turnedOver, turnedOverArrows } from "../../utils/selection";
import { turnedOverRest, turnOverMiddle } from "../../utils/turnOver";
import { oneAtomOrBond } from "../../utils/menuScope";
import { placesIn } from "../../utils/partTaken";
import { fragmentOf } from "../../chem/pieces";
import { selectionAdded } from "../../chem/partSelected";
import { keepingCentres } from "../../configuration/turnedOver";
import { endsRenamed } from "../../utils/cycles";
import { drawnDeleted, flowCut } from "../../utils/drawnDeleted";
import { arrowsAlone, selectionScheme, wordsLeft } from "../../utils/selectionScheme";
import { atomsMiddle, turnOf } from "../../utils/turnBy";
import { mapRelinked, relinked } from "../../utils/drawnLink";
import { withoutMapsLeft } from "../../utils/mapsCopied";
import { pairsHeld } from "../../chem/structureMaps";
import { pictureBytes } from "../../../../../lib/picture/held";
import { resultKey } from "../../../../../lib/calc/results";
import type { SavedText, Workspace } from "../../utils/workspace";
import { StoreApi } from "zustand";
import { nextIdAfter } from "../../workflow/saved";
import { membersFound, removeWire } from "../../workflow/model";
import { markOfKey } from "../../utils/markPlaces";
import { heldSettled } from "../../workflow/held";
import { takenAsOpened } from "../../workflow/drawnTaken";
import { keysOfEarlierForm } from "../../workflow/flow";
import { byOf } from "../../workflow/doers";
import { picturesOfEntries } from "../../workflow/renderStep";
import { framesFitted } from "../../workflow/fitFrames";
import { namesFound, namesRenumbered } from "../../workflow/atomsNamed";
import { appendParts, carriedRenumbered, NO_PARTS, removeParts, runsRelinked } from "../../workflow/parts";
import { flowLeaves, runningSteps } from "../../workflow/leaves";
import { selectionHeld, type SelectionHeld } from "../oneSelection";
import { recordsShownAdded, recordsShownOf, shownModel, stacksTaken } from "../../utils/stacks";
import { editAtTrueSize } from "../../utils/trueSize";
import { extentIn } from "../../style3dOf";
import { hapticStars } from "../../chem/eta";
import { workspace3dOf } from "../../../../../lib/chem/workspaceStyle3d";
import { firstTurn } from "../../utils/firstTurn";
import { lastPut, notePut } from "../putSeen";
import { noteTurns } from "../turnJournal";
import { fischerCentres, fischerWedges } from "../../utils/fischer";
import { sayWords } from "../../utils/noticeWhile";
import { byItsAtoms, hasSteps, leftNamed, placedAgain, putInPlace, slideCut, slideReplaced, slideStepsSettled, standsOn, stepsNotPastedSaid, stepsWithout, thingBack, thingLists, thingOpened } from "../../presenting/slideSteps";
import { freeOrbitals } from "../../../../../lib/chem/relation";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/**
 * After a deletion, nothing is under the pointer until it moves again, and
 * the selection holds only what is still there. The view stays where it is.
 */
function forgetDeleted(set: SetState) {
  set((prev: EditorState) => ({ ...prev, hovered: { atomId: null, bondId: null }, sel: drawingHeld(prev.sel, prev.model) }));
}

/**
 * All that a Delete of what is selected takes. The arrows and pluses among
 * it go with it, as with a cut, and those selected for themselves - but not
 * the words over an arrow, unless they are in it themselves: they stay where
 * they stand, over none (an arrow and its words are two things). The
 * molecules in 3D selected, and a workflow's sets and steps, in the same step.
 */
function withAmong(st: EditorState): SelectionHeld {
  const among = selectionScheme(st);
  const ids = (xs: { id: number }[]) => new Set(xs.map((x) => x.id));
  // (and of a stack of molecules in 3D selected whole, those out of sight too: utils/stacks)
  return { ...selectionHeld(st), sel3d: stacksTaken(st), selArrows: ids(among.arrows), selPluses: ids(among.pluses), selCaptions: ids(among.captions) };
}

/**
 * What `appendModel` (../../document) added to `model`, whose next id was
 * `start`: every atom and bond numbered from there on - ids are handed out
 * in order and never again, an Sgroup's among them - selected, so that it
 * can be dragged straight on.
 */
/**
 * Where the atoms numbered from `start` on lie, a bond's length round them
 * for their labels: what was just put down, to be shown (utils/viewShow).
 * None, where none were.
 */
export function addedBox(start: number, model: Model): ShowBox | null {
  const atoms = model.atoms.filter((a) => a.id >= start);
  if (!atoms.length) return null;
  const pad = NOMINAL_BOND_LENGTH;
  return {
    x0: Math.min(...atoms.map((a) => a.x)) - pad,
    x1: Math.max(...atoms.map((a) => a.x)) + pad,
    y0: Math.min(...atoms.map((a) => a.y)) - pad,
    y1: Math.max(...atoms.map((a) => a.y)) + pad,
  };
}

/** `box` taken out to the words on the page numbered from `start` on, as they are set in the workspace's style: a scheme's put down with its structures. */
function withWordsAdded(box: ShowBox | null, st: EditorState, start: number): ShowBox | null {
  if (!st.captions.some((c) => c.id >= start)) return box;
  const opts = editorLayoutOptions(styleOf(st.docStyle));
  const words = wordsAsLaid(st, opts).filter((c) => c.id >= start);
  let out = box;
  for (const c of words) {
    const set = wordsSet(c, opts, labelSetOf(opts));
    const b = { x0: c.x - set.halfW, x1: c.x + set.halfW, y0: c.y - set.halfH, y1: c.y + set.halfH };
    out = out ? { x0: Math.min(out.x0, b.x0), x1: Math.max(out.x1, b.x1), y0: Math.min(out.y0, b.y0), y1: Math.max(out.y1, b.y1) } : b;
  }
  return out;
}

function added(start: number, model: Model): EditorState["sel"] {
  return {
    atoms: new Set(model.atoms.filter((a) => a.id >= start).map((a) => a.id)),
    bonds: new Set(model.bonds.filter((b) => b.id >= start).map((b) => b.id)),
  };
}

/**
 * Model edits go to the tab's document, which is what undo, redo and saving
 * act on. The store keeps a mirror of it for rendering (see ../index.tsx), so
 * components still read `model` and `arrows` exactly as before.
 *
 * Each action is one undo step, except where a gesture produces several edits
 * in a row - those share a coalesce key so a drag stays one step.
 */
/** What a press may change that a pinch begun with it takes back (`notePress`, `takeBackPress`): the selection, besides the document. */
const SELECTION_KEYS = ["sel", "selAnchor", "sel3d", "chosen3d", "selFlow", "pdfSel", "pdfBox", "selPictures", "selTexts", "selCaptions", "selPdfs", "selPdfPage", "selSlides", "selShapes", "selArrows", "selPluses", "selInks", "selPushes", "selMarks"] as const;
/**
 * *Renumber atoms* on a map of a scheme, for each of its maps (document `schemeMapsChanged`): every complete one's Before put in IUPAC's
 * order (chem/atomMap `renumbering`) - what each first numbers is then numbered so - and every one shown.
 */
const renumberedIn = (drawn: ReadonlyMap<number, number>) => (map: ArrowAtomMap): ArrowAtomMap => (map.complete ? { ...map, ...renumbering(map, drawn), shown: true } : map.shown ? map : { ...map, shown: true });

type PressNote = { depth: number; state: WorkspaceDocument; selection: Pick<EditorState, (typeof SELECTION_KEYS)[number]> };
/** The press noted last, by its document: none once taken back. */
const pressNotes = new WeakMap<DocumentStore<WorkspaceDocument>, PressNote>();

/**
 * A chair the Quick Add icon put down, by the model it left: its ring atoms' ids in the solid's order, its ring's middle, its form and its
 * bond's length. A click on the icon while the model is still one of these - the chair the last step put down or turned, nothing since -
 * turns that chair to its other form instead of putting down another (`putChair`).
 */
type ChairPut = { ids: number[]; at: { x: number; y: number }; form: 0 | 1; length: number };
const chairPuts = new WeakMap<Model, ChairPut>();

/** A Haworth ring the Quick Add icon put down, by the model it left: its atoms' ids, its middle and its size - the same way as `chairPuts`. */
type HaworthPut = { ids: number[]; at: { x: number; y: number }; size: 5 | 6 };
const haworthPuts = new WeakMap<Model, HaworthPut>();

/**
 * The slides last cut from a page that had steps: which taking of them it was (`Drawn.apart`, `WorkspaceDocument.slidesCut`), so that
 * only what was copied by it is them; each as it was, and its id once pasted, so that a paste after that is a copy of it; how the copy names what
 * was cut with them (`on`); and what a structure left there is named by, its naming atom gone (`left`).
 */
type SlidesCut = { taken: string; on: (t: Thing) => ThingAt | null; left: ReturnType<typeof leftNamed>; slides: Map<number, { slide: Slide; now: number }> };
const slidesCut = new WeakMap<DocumentStore<WorkspaceDocument>, SlidesCut>();

/** How near the chair just put down Quick Add is opened for its icon to turn that chair, in bonds from its ring's middle: on it, not beside it. */
const CHAIR_TURN_REACH = 2;

/** Nothing selected but what a call names: the page's selection of every other kind left out of what it carries. */
const NOTHING_ELSE_SELECTED = { selArrows: new Set<number>(), selPluses: new Set<number>(), selCaptions: new Set<number>(), selPictures: new Set<number>(), selTexts: new Set<number>(), selPdfs: new Set<number>(), selSlides: new Set<number>(), selShapes: new Set<number>(), selInks: new Set<number>(), selCycles: new Set<number>(), selConversations: new Set<number>(), sel3d: new Set<number>(), selPushes: new Set<number>(), selMarks: new Set<string>() };

/** Each move or turn made by a call, not a gesture of the pointer: a step of its own. */
let drawnMoves = 0;

/**
 * The atoms `turning` turned over, left to right (`vertical`) or top to bottom, with what `st` - the page, its selection the atoms
 * turned - carries (docs/EDITOR-2D.md, *Turn over*): one step, "turn over". The menu's Turn over and a conversation's both end here.
 * Nothing is turned where a group under a label could then say what it said in no place: the labels of that structure's groups are given
 * back - none where it is turned.
 */
function turnOverIn(doc: DocumentStore<WorkspaceDocument>, st: EditorState, turning: Set<number>, axis: "vertical" | "horizontal"): readonly string[] {
  const { model } = st;
  // (marks put by hand turned over with them)
  const markAts = marksAtOf(model, turning, (p) => (axis === "vertical" ? { x: -p.x, y: p.y } : { x: p.x, y: -p.y }));
  // (the arrows, "+" signs and words among them, and those selected for themselves, too - the words' places, their letters upright - as a drag takes them)
  const among = selectionScheme(st);
  const words = among.captions;
  // (all of it - and the pictures, texts' sheets, PDFs, slides, shapes and molecules in 3D selected with it - about the middle of all it moves, which so stays where it was)
  const mid = turnOverMiddle(st, { arrows: among.arrows, pluses: among.pluses, captions: words })!;
  // (a ring in perspective with no depth: its worked-out depth stored first, so that it is turned over as one drawn with depth is - the
  //  same compound seen from its other side, not its mirror image: chem/depthHeld)
  // (the groups labels hold as they were drawn turned over with them, drawn out for it: chem/heldGroup)
  const under = heldDrawnOut(model, labelsTurnedWhole(model, turning));
  const all = under.groups.size ? new Set([...turning, ...[...under.groups.values()].flatMap((g) => g.atoms)]) : turning;
  const held = recognisedDepthOf(under.model, all);
  const base = held.size ? depthStored({ ...ops.emptyWorkspaceDocument(), model: under.model }, held).model : under.model;
  // (and each centre it turns with only some of its neighbours, or whose neighbour it turns, kept too: configuration/turnedOver)
  const over = keepingCentres(base, all, turnedOver(base, all, axis, mid));
  // (a label has no depth of its own: its group's is its group's)
  const depths = new Map([...held].filter(([id]) => !under.groups.has(id)));
  const mirroredAt = (p: { x: number; y: number }) => ({ x: axis === "vertical" ? 2 * mid.x - p.x : p.x, y: axis === "horizontal" ? 2 * mid.y - p.y : p.y });
  const mirrored = (p: { id: number; x: number; y: number }) => ({ id: p.id, ...mirroredAt(p) });
  const places = over.atoms.map((p) => (under.groups.has(p.id) ? { id: p.id, ...mirroredAt(under.groups.get(p.id)!.at) } : p));
  const groups = heldTurnedOver(under, base, over, axis, mirroredAt);
  const scheme = { arrows: turnedOverArrows(among.arrows, mid, axis), pluses: among.pluses.map(mirrored), captions: words.map(mirrored) };
  const turned = (d: WorkspaceDocument) => {
    const laid = ops.placeAtoms(ops.withHeldGroups(depthStored(d, depths), groups), places, over.bonds);
    // (a group whose label is turned over without all its neighbours, or they without it: its centres say what they said, as `keepingCentres`
    //  keeps those drawn, and a double bond what the page shows of it)
    const said = heldTurnedSaying(d.model, laid.model, { atoms: turning, axis });
    return "heldBy" in said ? said : { ...laid, model: said };
  };
  // (and the electron-pushing arrows on it, each bent to its other side, and its orbitals, each as its image points)
  // (where no place of a group can say it, nothing is turned over, as nothing is moved: `heldAsMoved`)
  let heldBy: readonly string[] = [];
  doc.edit("turn over", (d) => {
    const to = turned(d);
    if ("heldBy" in to) {
      heldBy = to.heldBy;
      return d;
    }
    return ops.turnOrbitalsOver(ops.turnPushesOver(ops.placeMarks(to, { markAts, ...scheme, ...turnedOverRest(st, axis, mid) }), turning), d, turning, axis);
  });
  return heldBy;
}

/** What a Clean-up puts on the page (`relayout`): laid out at true size - the places given are -, the labels it judged drawn out first, with the ids they took when it laid them out (utils/trueSize). */
const relaid = (d: WorkspaceDocument, { change, labels, drawnOut }: ops.LaidAnew): WorkspaceDocument =>
  // (and the arrows beside what it laid out drawn back off it: utils/arrowsClear)
  arrowsCleared(d, editAtTrueSize(d, (t) => {
    const out = drawnOut.length ? ops.drawnOutAsJudged(t, drawnOut) : t;
    return ops.relayout(labels.length ? ops.writtenAsLabels(out, labels) : out, change);
  }));

/** What was made ready of it (`relayoutAhead`): the page it was made on, and the page with it. */
const madeAhead = new WeakMap<ops.LaidAnew, { on: WorkspaceDocument; out: WorkspaceDocument }>();

const UNDO = {
  drawn: "Undo takes the bond away.",
  changed: "Undo brings the bond back as it was.",
  deleted: "Undo brings back what was deleted.",
  cut: "Undo brings back what was cut.",
  charged: "Undo brings its charge back as it was.",
};

/**
 * An edit of bonds - drawn, or (`how`) changed or deleted -, or of a charge, as the step `name`: and, where it makes a label words - a
 * compound's a bond goes to (MeOH, THF on a carbon), or CHOH left with one of its two -, that said (chem/keptAsWords). True where it
 * changed anything.
 */
function editBonds(doc: DocumentStore<WorkspaceDocument>, name: string, edit: (d: WorkspaceDocument) => WorkspaceDocument, how: keyof typeof UNDO = "drawn"): boolean {
  const before = doc.getState().model;
  const done = doc.edit(name, edit);
  const made = done && madeWords(before, doc.getState().model);
  if (made) {
    const text = `${wordsSaid(made.label, made.as, { has: how === "charged" ? "this atom has" : "now has", on: how === "drawn" ? "a" : "this" })} ${UNDO[how]}`;
    sayWords(doc, made.atom, made.as, text);
  }
  return !!done;
}

export const createModelSlice = (
  doc: DocumentStore<WorkspaceDocument>,
  set: SetState,
  get: GetState,
) => ({
  addAtom: (x: number, y: number, el: string = "C", r: number = 0.9) => {
    const id = doc.getState().nextId;
    doc.edit("add atom", (d) => ops.addAtom(d, x, y, el, r));
    return id;
  },

  addBond: (a: number, b: number, order: Bond["order"] = 1) => {
    const id = doc.getState().nextId;
    editBonds(doc, "add bond", (d) => ops.addBond(d, a, b, order));
    return id;
  },

  connectAtoms: (
    a: number,
    b: number,
    order: Bond["order"] = 1,
  ): number | null => {
    const before = doc.getState();
    if (a === b || ops.hasBond(before, a, b)) return null;
    editBonds(doc, "add bond", (d) => ops.connectAtoms(d, a, b, order));
    return before.nextId;
  },

  /** New atom plus the bond that holds it: one step for the whole gesture. */
  addAtomBonded: (
    baseId: number,
    x: number,
    y: number,
    el: string = "C",
    order: Bond["order"] = 1,
  ) => {
    const id = doc.getState().nextId;
    editBonds(doc, "extend bond", (d) =>
      ops.addAtomBonded(d, baseId, x, y, el, order),
    );
    return id;
  },

  /** Two atoms and the bond between them: one step. */
  addBondedPair: (
    first: { x: number; y: number; el?: string },
    second: { x: number; y: number; el?: string },
    order: Bond["order"] = 1,
  ) => {
    // (come into view as every structure put down does - marked first: utils/appear)
    set((prev: EditorState) => ({ ...prev, appeared: appearedNow(prev.appeared, doc.getState().nextId, 2, performance.now()) }));
    doc.edit("draw bond", (d) => ops.addBondedPair(d, first, second, order));
  },

  replaceDraggedAtomWith: (movingId: number, targetId: number) => {
    editBonds(doc, "merge atoms", (d) =>
      ops.replaceDraggedAtomWith(d, movingId, targetId),
    );
  },

  bondOut: (id: number, toward: { x: number; y: number }, order: Bond["order"] = 1) => {
    const { model } = get();
    // (an atom of a chair, a Haworth ring or a Newman pair: its next free position, exact, and no other atom joined there; none free, nothing)
    const placed = projectionBond(model, id);
    if (placed === "full") return null;
    if (placed) return get().addAtomBonded(id, placed.x, placed.y, "C", order);
    const end = newBondFrom(model.atoms, model.bonds, id, toward, bondLengthFrom(model.atoms, id), order);
    if (!end) return null;
    // (one gesture, one undo step: the atom and its bond together - or the bond alone, onto the atom it ends on)
    const near = get().findAtomNear(end.x, end.y, NOMINAL_BOND_LENGTH * 0.3, id);
    if (near != null) return get().connectAtoms(id, near, order) == null ? null : near;
    return get().addAtomBonded(id, end.x, end.y, "C", order);
  },

  findAtomNear: (
    x: number,
    y: number,
    tol: number = NOMINAL_BOND_LENGTH * 0.3,
    excludeId: number | null = null,
  ): number | null => {
    let best: { id: number; d: number } | null = null;
    // (a haptic bond's star is no atom to land on: chem/eta)
    const stars = hapticStars(get().model);
    for (const a of get().model.atoms) {
      if ((excludeId != null && a.id === excludeId) || stars.has(a.id)) continue;
      const d = Math.hypot(x - a.x, y - a.y);
      if (d <= tol && (!best || d < best.d)) best = { id: a.id, d };
    }
    return best ? best.id : null;
  },

  moveAtoms: (moves: { id: number; x: number; y: number }[], gesture: string, marks?: ops.MarkPlaces) => {
    // (a frame of a drag or a turn: a mark between bonds it leaves apart kept until it ends - `settleMove`)
    moveFrame(doc, gesture);
    nextFrame(doc);
    const moved = (d: WorkspaceDocument) => {
      const to = ops.movedWith(d, moves, marks);
      if (to === d) keepBack(doc, gesture, d, moves);
      return to;
    };
    whileMoving(() => doc.edit(gestureLabel(gesture), moved, gestureStep(`move-atoms:${gesture}`)));
  },

  editMoving: (gesture: string, to: (d: WorkspaceDocument) => WorkspaceDocument) => {
    doc.edit(gestureLabel(gesture), to, gestureStep(`move-atoms:${gesture}`));
  },

  placeSolid: (moves: { id: number; x: number; y: number; z?: number }[], name: string) => {
    doc.edit(name, (d) => {
      const laid = ops.placeAtoms(d, moves);
      return laid === d ? d : { ...laid, model: heldSaying(d.model, laid.model) };
    });
  },

  joinGroup: (atomId: number, group: GroupStructure) => {
    // (drawn at true size, and shown as large as the structure it is joined to: utils/trueSize)
    doc.edit(ops.GROUP_STEP, (d) => editAtTrueSize(d, (t) => ops.joinGroup(t, atomId, group), atomId));
  },

  addSolid: (atoms: Omit<Atom, "id">[], bonds: { a: { id: number } | { new: number }; b: { id: number } | { new: number } }[], name: string) => {
    doc.edit(name, (d) => {
      const ids = atoms.map((_, n) => d.nextId + n);
      const end = (e: { id: number } | { new: number }) => ("id" in e ? e.id : ids[e.new]);
      return {
        ...d,
        nextId: d.nextId + atoms.length + bonds.length,
        model: {
          ...d.model,
          atoms: [...d.model.atoms, ...atoms.map((a, n) => ({ ...a, id: ids[n] }))],
          bonds: [...d.model.bonds, ...bonds.map((b, n): Bond => ({ id: d.nextId + atoms.length + n, a: end(b.a), b: end(b.b), order: 1 }))],
        },
      };
    });
  },

  dropMoveAtoms: (gesture: string) => {
    moveDropped(doc);
    doc.drop(`move-atoms:${gesture}`);
  },

  dropGesture: (coalesceKey: string) => {
    doc.drop(coalesceKey);
  },

  holdRecognisedDepth: (atoms: ReadonlySet<number>, gesture: string, with3d = false) => {
    // (a ring in perspective with no depth, about to be turned: its worked-out depth stored first, in the same step - chem/depthHeld)
    const held = recognisedDepthOf(get().model, atoms);
    if (!held.size) return;
    const before = doc.getState();
    doc.edit(gestureLabel(gesture), (d) => depthStored(d, held), gestureStep(with3d ? gesture : `move-atoms:${gesture}`));
    // (turned with molecules in 3D, the step is theirs - `turnMolecules3d` -, and begins here: an undo of it puts their turns back too)
    if (with3d) noteTurns(doc, gesture, before, doc.getState(), {}, {});
  },

  settleMove: (gesture: string, atoms: Iterable<number>, byHand = true) => {
    // (what the move has left behind settled, in the move's own step: ../moveSettled)
    const moved = new Set(atoms);
    if (!moved.size) return;
    // (let go where a group under a label could say in no place what it says - a drag, a turn -: the drawing is not there, and why is said,
    //  once; a conversation says it in its answer)
    sayKeptBack(doc, gesture, byHand);
    const settled = settledAfter(doc, gesture, moved);
    if (settled(get().model) === get().model) return;
    doc.edit(gestureLabel(gesture), (d) => ({ ...d, model: settled(d.model) }), gestureStep(`move-atoms:${gesture}`));
  },

  turnSelectionOver: (axis: "vertical" | "horizontal") => {
    const { sel, model } = get();
    // (a bond selected turns its two atoms: utils/selection `atomsTaken`)
    const taken = atomsTaken(model, sel);
    if (!taken.size) return;
    // (one atom, or one bond - alone, or with its two atoms: the whole structure it is in turned over, about that structure's middle -
    //  the selection kept as it is. Turned alone, an atom would not move and a bond would only swap its two atoms)
    const one = oneAtomOrBond(get());
    const turning = one == null ? taken : fragmentOf(model, one);
    const heldBy = turnOverIn(doc, { ...get(), sel: { atoms: turning, bonds: one == null ? sel.bonds : new Set(model.bonds.filter((b) => turning.has(b.a)).map((b) => b.id)) } }, turning, axis);
    if (heldBy.length) sayOfWorkspace(notMade(heldBy, "turned over"), undefined, doc);
  },

  turnOver: (atoms: ReadonlySet<number>, axis: "vertical" | "horizontal") => {
    // (as a selection of those atoms and nothing else is turned over, the H's that go with them too: the page's selection itself never
    //  touched)
    const turning = atomsTaken(get().model, { atoms: new Set(atoms), bonds: new Set() });
    if (!turning.size) return;
    turnOverIn(doc, { ...get(), ...NOTHING_ELSE_SELECTED, sel: { atoms: turning, bonds: bondsAmong(get().model, turning) } }, turning, axis);
  },

  turnDrawn: (atoms: ReadonlySet<number>, angle: number) => {
    // (as the turn handle turns a selection of those atoms and nothing else, let go at `angle`: about their middle, the H's that go with
    //  them turned too - one step)
    const turning = atomsTaken(get().model, { atoms: new Set(atoms), bonds: new Set() });
    const about = atomsMiddle(get().model, turning);
    if (!about || !angle) return;
    const gesture = `turn-${++drawnMoves}`;
    get().holdRecognisedDepth(turning, gesture);
    const at = turnOf({ ...get(), ...NOTHING_ELSE_SELECTED, sel: { atoms: turning, bonds: bondsAmong(get().model, turning) } }, turning, about)(angle);
    get().moveAtoms(at.moves, gesture, at.marks);
    get().settleMove(gesture, turning, false);
  },

  moveDrawn: (atoms: ReadonlySet<number>, by: { x: number; y: number }) => {
    // (as a drag moves a selection of those atoms and nothing else: the H's that go with them, and the arrows, "+" signs and words among
    //  them - the words over an arrow carried that are not among them themselves left where they stand - one step)
    const moving = atomsTaken(get().model, { atoms: new Set(atoms), bonds: new Set() });
    if (!moving.size || (!by.x && !by.y)) return;
    const st = { ...get(), ...NOTHING_ELSE_SELECTED, sel: { atoms: moving, bonds: bondsAmong(get().model, moving) } };
    const among = selectionScheme(st, moving);
    const shifted = (p: { id: number; x: number; y: number }) => ({ id: p.id, x: p.x + by.x, y: p.y + by.y });
    const gesture = `move-${++drawnMoves}`;
    get().moveAtoms(withDoubleHydrogens(st.model, st.model.atoms.filter((a) => moving.has(a.id)).map(shifted)), gesture, {
      arrows: arrowsAlone(st, among.arrows, among.captions).map(shifted),
      pluses: among.pluses.map(shifted),
      captions: among.captions.map(shifted),
      wordsLeft: wordsLeft(st.captions, among.arrows, among.captions),
    });
    get().settleMove(gesture, moving, false);
  },

  deleteNamed: (parts: { atoms?: Iterable<number>; bonds?: Iterable<number>; arrows?: Iterable<number>; pluses?: Iterable<number>; captions?: Iterable<number> }) => {
    // (as the Delete key deletes a selection of those things and nothing else - an arrow alone, its words left standing - one step)
    const ids = (xs?: Iterable<number>) => new Set(xs ?? []);
    const deleted = editBonds(doc, "delete selection", (d) => ops.deleteDrawn(d, ids(parts.atoms), ids(parts.bonds), ids(parts.arrows), ids(parts.pluses), ids(parts.captions)), "deleted");
    if (deleted) forgetDeleted(set);
    return deleted;
  },

  rewriteStructure: (edit: ops.StructureEdit) => {
    // (a structure made as it is given, whole - its kept atoms by their ids - one step: an atom left out leaves the selection with it)
    const done = doc.edit("rewrite structure", (d) => ops.structureRewritten(d, edit));
    if (done) forgetDeleted(set);
    return done;
  },

  putMark: (of: ops.MarkOf, at: MarkAt | null, gesture?: string) => {
    doc.edit(at ? "move mark" : "unit" in of ? "delete brackets" : "put mark back", (d) => ops.putMark(d, of, at), gesture ? gestureStep(`mark:${gesture}`) : undefined);
  },

  deleteSelection: (asked?: SelectionHeld) => {
    // (a page of a PDF spread selected: put back in its row, where Meno lays it - nothing taken away; one step, none where it lies there)
    const page = asked ? null : get().selPdfPage;
    if (page) {
      doc.edit("put page back", (d) => ops.unplacePdfPage(d, page.id, page.page));
      return;
    }
    const { sel, sel3d, selFlow, selPictures, selTexts, selCaptions, selPdfs, selSlides, selShapes, selArrows, selPluses, selInks, selCycles, selConversations, selPushes, selMarks, steps, talking } = { ...get(), ...(asked ?? withAmong(get())) };
    if (!sel.atoms.size && !sel.bonds.size && !sel3d.size && !selFlow.sets.size && !selFlow.steps.size && !selFlow.wires?.size && !selPictures.size && !selTexts.size && !selCaptions.size && !selPdfs.size && !selSlides.size && !selShapes.size && !selArrows.size && !selPluses.size && !selInks.size && !selCycles.size && !selConversations.size && !selPushes.size && !selMarks.size) return;
    // (a step that runs or has a run the chemist keeps, or a set that holds its molecules itself, among it: asked about first, before any
    //  of it goes - workflow/leaves)
    const { stays } = flowLeaves(get(), selFlow, "delete");
    if (!asked && (stays.sets.length || stays.steps.length)) return set({ askDelete: { ...stays, selected: withAmong(get()) } });
    const gone = steps.filter((s) => selFlow.steps.has(s.id));
    // (the conversations selected by their cards, as a card's Delete takes one - but not one whose turn runs: kept, as its Delete is refused)
    const quiet = [...selConversations].filter((id) => !talking[id]?.running);
    // (the arrows on the atoms and the wires selected for themselves, taken away; the marks selected put back where the drawing puts
    //  them, first, while their atoms are there - a mark is not taken away: docs/EDITOR-2D.md, *Selecting*)
    const freed = (d: WorkspaceDocument) =>
      [...selMarks].reduce(
        (x, key) => {
          const of = markOfKey(key);
          return of ? ops.putMark(x, of, null) : x;
        },
        [...(selFlow.wires ?? [])].reduce((x, id) => removeWire(x, id), [...selPushes].reduce((x, id) => ops.removePush(x, id), d)),
      );
    const deleted = editBonds(doc, "delete selection", (d) =>
      removeConversations(
      removeParts(
        ops.removeCycles(
        ops.removeInks(
        ops.removeShapes(
        ops.removeSlides(
          ops.removePdfs(
            ops.removeTexts(
              ops.removePictures(ops.removeMolecules3d(ops.deleteDrawn(freed(d), sel.atoms, sel.bonds, selArrows, selPluses, selCaptions), sel3d), selPictures),
              selTexts,
            ),
            selPdfs,
          ),
          selSlides,
        ),
        selShapes,
        ),
        selInks,
        ),
        selCycles,
        ),
        selFlow.sets,
        selFlow.steps,
      ),
      quiet,
      ),
      "deleted",
    );
    // (the marks put back let go of, as all that Delete takes is)
    if (selMarks.size) set((prev: EditorState) => ({ ...prev, selMarks: new Set([...prev.selMarks].filter((key) => !selMarks.has(key))) }));
    if (!deleted) return;
    forgetDeleted(set);
    // (the steps' jobs stopped, as when a step is deleted on its own)
    for (const s of gone) get().forgetStepJobs(s);
  },

  moveAtom: (id: number, x: number, y: number, along?: { id: number; x: number; y: number }[]) => {
    const { model } = doc.getState();
    const done = doc.edit("move atom", (d) => ops.moveAtom(d, id, x, y, along), {
      coalesceKey: `move-atom:${id}`,
    });
    // (kept where it is by a group under a label, as in `settleMove`)
    const atom = done ? undefined : model.atoms.find((a) => a.id === id);
    if (!atom || (atom.x === x && atom.y === y)) return;
    const heldBy = heldFrom(model, ops.placeAtoms(doc.getState(), [{ id, x, y }, ...(along ?? [])]).model);
    if (heldBy.length) sayOfWorkspace(notMade(heldBy, "moved there"), undefined, doc);
  },

  setAtomNumbers: (of: Parameters<typeof ops.setAtomNumbers>[1], show: boolean, drawn: readonly number[] = []) => {
    doc.edit(show ? "show atom numbers" : "hide atom numbers", (d) => ops.setAtomNumbers(d, of, show, drawn));
  },
  setAtomNumberKind: (molecules: readonly number[], kind: Parameters<typeof ops.setAtomNumberKind>[2], drawn: readonly number[] = []) => {
    doc.edit("change atom numbering", (d) => ops.setAtomNumberKind(d, molecules, kind, drawn));
  },

  setAtomMap: (arrowId: number, map: ArrowAtomMap | null) => {
    // (a map made shown with the scheme it joins: its scheme's maps hidden shown with it - one numbering, shown or hidden as one)
    doc.edit("map atoms", (d) => {
      const out = ops.setAtomMap(d, arrowId, map);
      return map?.shown ? ops.schemeShownWith(out, { arrow: arrowId }) : out;
    });
  },

  addStructureMaps: (maps: readonly ArrowAtomMap[], replacing: readonly number[] = [], cycles: readonly (number | undefined)[] = []) => {
    if (maps.length)
      doc.edit("map atoms", (d) => {
        const { doc: out, ids } = ops.addStructureMaps(d, maps, replacing, cycles);
        return ids.reduce((x, id) => (x.structureMaps?.find((m) => m.id === id)?.map.shown ? ops.schemeShownWith(x, { structureMap: id }) : x), out);
      });
  },

  joinStructures: (ids: Iterable<number>) => {
    const atoms = [...ids];
    doc.edit("make one structure", (d) => ops.joinStructures(d, atoms));
  },

  separateStructures: (ids: Iterable<number>) => {
    const atoms = [...ids];
    doc.edit("separate structures", (d) => ops.separateStructures(d, atoms));
  },

  // (a scheme's maps shown or hidden, renumbered or stepped on as one: chem/schemeNumbers - from any of its structures' menus)
  showStructureMaps: (ids: readonly number[], shown: boolean) => {
    doc.edit(shown ? "show atom map" : "hide atom map", (d) => ops.schemeMapsChanged(d, ids.map((id) => ({ structureMap: id })), (map) => (map.shown === shown ? map : { ...map, shown })));
  },

  otherStructureMaps: (ids: readonly number[]) => {
    doc.edit("show another atom map", (d) =>
      ops.schemeMapsChanged(d, ids.map((id) => ({ structureMap: id })), (map, named) =>
        named && map.maps.length > 1 ? { ...map, chosen: (map.chosen + 1) % map.maps.length, shown: true } : map.shown ? map : { ...map, shown: true },
      ),
    );
  },

  renumberStructureMaps: (ids: readonly number[]) => {
    doc.edit("renumber atoms", (d) => {
      const drawn = new Map(d.model.atoms.map((a, i) => [a.id, i]));
      return ops.schemeMapsChanged(d, ids.map((id) => ({ structureMap: id })), renumberedIn(drawn));
    });
  },

  pairStructureMap: (id: number, pairs: { before: number[]; after: number[] }) => {
    doc.edit("pair conformers", (d) => ops.setStructureMaps(d, (d.structureMaps ?? []).map((m) => (m.id === id ? { ...m, map: { ...m.map, pairs } } : m))));
  },

  renumberAtomMap: (arrowId: number) => {
    const map = get().arrows.find((a) => a.id === arrowId)?.atomMap;
    if (!map?.complete) return;
    doc.edit("renumber atoms", (d) => {
      const drawn = new Map(d.model.atoms.map((a, i) => [a.id, i]));
      return ops.schemeMapsChanged(d, [{ arrow: arrowId }], renumberedIn(drawn));
    });
  },

  showAtomMap: (arrowId: number, shown: boolean) => {
    const map = get().arrows.find((a) => a.id === arrowId)?.atomMap;
    if (map) doc.edit(shown ? "show atom map" : "hide atom map", (d) => ops.schemeMapsChanged(d, [{ arrow: arrowId }], (m) => (m.shown === shown ? m : { ...m, shown })));
  },

  otherAtomMap: (arrowId: number) => {
    const map = get().arrows.find((a) => a.id === arrowId)?.atomMap;
    if (map && map.maps.length > 1)
      doc.edit("show another atom map", (d) =>
        ops.schemeMapsChanged(d, [{ arrow: arrowId }], (m, named) => (named ? { ...m, chosen: (m.chosen + 1) % m.maps.length, shown: true } : m.shown ? m : { ...m, shown: true })),
      );
  },

  setPropertiesShown: (atoms: readonly number[], show: boolean) => {
    doc.edit(show ? "show properties" : "hide properties", (d) => ops.setPropertiesShown(d, atoms, show));
  },

  setStereoShown: (of: Parameters<typeof ops.setStereoShown>[1], show: boolean) => {
    doc.edit(show ? "show R/S" : "hide R/S", (d) => ops.setStereoShown(d, of, show));
  },

  notePress: () => {
    const st = get();
    const selection = Object.fromEntries(SELECTION_KEYS.map((k) => [k, st[k]])) as PressNote["selection"];
    pressNotes.set(doc, { depth: doc.history().undoDepth, state: doc.getState(), selection });
  },

  takeBackPress: () => {
    const note = pressNotes.get(doc);
    pressNotes.delete(doc);
    get().endGestures();
    if (!note) return false;
    const back = doc.takeBackTo(note.depth, note.state);
    set((prev: EditorState) => ({ ...prev, ...note.selection }));
    return back;
  },

  drawStrokeAt: (start: { x: number; y: number }, nodes: Parameters<typeof ops.addStroke>[2]) => {
    doc.edit("draw chain", (d) => ops.addStrokeAt(d, start, nodes));
  },

  bindRing: (metal: number, ring: readonly number[]) => {
    doc.edit("bind ring", (d) => ops.bindRing(d, metal, ring));
  },

  drawStroke: (
    baseId: number,
    nodes: Parameters<typeof ops.addStroke>[2],
    kind: "bond" | "chain",
  ) => {
    doc.edit(kind === "chain" ? "draw chain" : "extend bond", (d) =>
      ops.addStroke(d, baseId, nodes),
    );
  },

  stepCharge: (id: number, step: 1 | -1) => {
    if (!doc.getState().model.atoms.some((a) => a.id === id)) return;
    editBonds(doc, "change charge", (d) => ops.chargeStepped(d, id, step), "charged");
  },

  stepCharges: (ids: Iterable<number>, step: 1 | -1) => {
    const want = new Set(ids);
    editBonds(
      doc,
      "change charge",
      (d) => d.model.atoms.filter((a) => want.has(a.id)).reduce((x, atom) => ops.chargeStepped(x, atom.id, step), d),
      "charged",
    );
  },

  toggleRadical: (id: number) => {
    const atom = doc.getState().model.atoms.find((a) => a.id === id);
    if (!atom) return;
    doc.edit("change radical", (d) =>
      ops.setAtomChemistry(d, id, { ...atom, radical: atom.radical ? undefined : "doublet" }),
    );
  },

  // (an unpaired electron given to every atom of `ids`, or taken from each, as one step - an atom's menu reaching the atoms
  //  selected with it: docs/EDITOR-2D.md, *Selecting*)
  setRadicals: (ids: Iterable<number>, on: boolean) => {
    const atoms = doc.getState().model.atoms;
    const changing = [...new Set(ids)].map((id) => atoms.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a && !!a.radical !== on);
    if (!changing.length) return;
    doc.edit(on ? "add unpaired electron" : "remove unpaired electron", (d) =>
      changing.reduce((acc, atom) => ops.setAtomChemistry(acc, atom.id, { ...atom, radical: on ? "doublet" : undefined }), d),
    );
  },

  // (the side each atom's label runs to, set from its menu - every atom selected with it - as one step; null, Meno's again)
  setLabelSides: (ids: Iterable<number>, side: LabelSide | null) => {
    // (a side set only on the atoms whose labels can take it and run so clear of their bonds - the others refused: utils/labelSide)
    const d0 = doc.getState();
    const free = side ? labelSidesIn(d0.model, ids, editorLayoutOptions(styleOf(d0.style))) : null;
    const taking = free ? [...free].filter(([, sides]) => sides.includes(side!)).map(([id]) => id) : [...ids];
    if (!taking.length) return;
    doc.edit("label side", (d) => ops.setLabelSides(d, taking, side));
  },

  // (the labels of a part set bold from its menu, as one step; null, regular again)
  setLabelWeight: (ids: Iterable<number>, weight: LabelWeight | null) => {
    doc.edit("label weight", (d) => ops.setLabelWeight(d, ids, weight));
  },

  deleteAtom: (id: number) => {
    if (editBonds(doc, "delete atom", (d) => ops.deleteParts(d, [id], []), "deleted")) {
      forgetDeleted(set);
    }
  },

  deleteBond: (id: number) => {
    if (editBonds(doc, "delete bond", (d) => ops.deleteParts(d, [], [id]), "deleted")) {
      forgetDeleted(set);
    }
  },

  relayout: (laid: ops.LaidAnew) => {
    const { labels } = laid;
    const { model: before, sel } = get();
    const ready = madeAhead.get(laid);
    const flat = laid.step === "draw flat";
    const edited = ready?.on === doc.getState() ? doc.edit(flat ? "draw flat" : "clean up", () => ready.out, { settled: true }) : doc.edit(flat ? "draw flat" : "clean up", (d) => relaid(d, laid));
    if (!edited) return;
    if (labels.length) forgetDeleted(set);
    // (what it draws anew on what is selected, an H to carry a wedge, selected with it)
    const { atoms, bonds } = selectionAdded(before, sel, get().model);
    if (atoms.size || bonds.size) set((prev) => ({ ...prev, sel: { atoms: new Set([...prev.sel.atoms, ...atoms]), bonds: new Set([...prev.sel.bonds, ...bonds]) } }));
  },

  relayoutAhead: function* (laid: ops.LaidAnew): Steps<WorkspaceDocument | void> {
    const on = doc.getState();
    // (on a copy: the edit and all that settles with it, then what its structures state kept with it, as the page's own look would keep it)
    const copy = doc.fork();
    if (!copy.edit("clean up", (d) => relaid(d, laid))) return;
    yield;
    const made = copy.getState();
    if (isWatched(doc)) {
      const model = yield* keepingAhead(on.model, made.model);
      if (model !== made.model) copy.edit("clean up", (d) => ({ ...d, model }), { joinTop: true, onto: made });
    }
    yield;
    // (settled as one edit of the page as it is, so that nothing is left to settle as it is put on)
    const whole = doc.fork();
    const out = doc.getState() === on && whole.edit("clean up", () => copy.getState()) ? whole.getState() : copy.getState();
    if (isWatched(doc)) tellKept(on.model, out.model);
    yield;
    // (and as the page will draw it: utils/drawnAhead)
    const draw = drawnAheadOf(doc);
    if (draw) yield* draw(shownModel(out.model, get().recordsShown));
    madeAhead.set(laid, { on, out });
    return out;
  },

  justExpanded: () =>
    new Set(doc.history().undoLabel === "expand abbreviation" ? (doc.getState().expanded ?? []) : []),

  updateBond: (id: number, patch: Partial<Bond>) => {
    editBonds(doc, bondChangeLabel(get().model.bonds.find((b) => b.id === id), patch), (d) => ops.updateBond(d, id, patch), "changed");
  },

  // (which of two crossing bonds is in front, said from the right-click menu: one step, named for what was done - chem/crossings)
  orderCrossing: (bondId: number, otherId: number, how: "front" | "behind") => {
    doc.edit(how === "front" ? "put bond in front" : "put bond behind", (d) => ops.orderCrossing(d, bondId, otherId, how));
  },

  // (bonds chosen a kind from the right-click menu: all of them, one step - each that already has it one step on in that kind's
  //  round, about itself, where the kind is the right-clicked bond's own: utils/bondKinds `bondKindStepPatch`; nothing, where
  //  it would change nothing)
  readFischer: (at: number) => {
    const patches = fischerWedges(fischerCentres(get().model, at));
    if (!patches.length) return false;
    doc.edit("read as a Fischer projection", (d) => patches.reduce((acc, [id, patch]) => ops.updateBond(acc, id, patch), d));
    return true;
  },
  setBondsKind: (ids: readonly number[], kind: BondKindName, stepOn = false) => {
    const { model } = get();
    const patches = ids.flatMap((id) => {
      const bond = model.bonds.find((b) => b.id === id);
      if (!bond) return [];
      const patch = stepOn ? bondKindStepPatch(kind, bond, model.atoms, model.bonds) : bondKindPatchOn(kind, bond, model.atoms, model.bonds);
      return patchChangesNothing(bond, patch) ? [] : [[id, patch] as const];
    });
    if (!patches.length) return false;
    editBonds(doc, "change bonds' kind", (d) => patches.reduce((acc, [id, patch]) => ops.updateBond(acc, id, patch), d), "changed");
    return true;
  },

  // (a bond key with the pointer on a bond: what it makes of that bond, and of no other - selected or not, whatever is selected
  //  (the maintainer, 2026-11-14: the bond keys act only on what the pointer is over) - one step; nothing, where it would change nothing)
  bondKey: (id: number, key: BondKey) => {
    const { model } = get();
    const bond = model.bonds.find((b) => b.id === id);
    if (!bond) return false;
    const patch = bondKeyPatch(key, bond, model.atoms, model.bonds);
    if (patchChangesNothing(bond, patch)) return false;
    editBonds(doc, bondChangeLabel(bond, patch), (d) => ops.updateBond(d, id, patch), "changed");
    return true;
  },

  // (clicks on a bond, so many in a row: one turns it as the 1 key does (the maintainer, 2026-11-17), two make it double, a double's
  //  second line on its next side as the 2 key does, three a triple)
  bondClicked: (id: number, clicks: number) => {
    const { model } = get();
    const bond = model.bonds.find((b) => b.id === id);
    if (!bond) return;
    // (one click: the key 1's round - a double or triple made single, a single round its wedge, hashed wedge, the other end narrow)
    if (clicks <= 1) {
      get().bondKey(id, 1);
      return;
    }
    if (clicks === 2) {
      const patch = doubleClickPatch(bond, model.atoms, model.bonds);
      if (bond.order === 2) get().setBondDoubleMode(id, patch.doubleMode!);
      else get().updateBond(id, patch);
      return;
    }
    get().updateBond(id, { order: 3, stereo: "none", quadruple: undefined });
  },

  // (a click's turn of a bond taken back - where the drawing is still the one it made - so that the second click of a slow
  //  double-click makes the bond double from what it was, as one step: utils/press `turnTakenBack`)
  takeBackTurn: (after: unknown) => {
    if (get().model !== after) return false;
    return doc.undo();
  },

  setBondOrder: (id: number, order: Bond["order"]) => {
    editBonds(doc, "change bond order", (d) => ops.updateBond(d, id, { order, quadruple: undefined }), "changed");
  },

  setBondDoubleMode: (id: number, mode: NonNullable<Bond["doubleMode"]>) => {
    doc.edit("change double bond", (d) =>
      ops.updateBond(d, id, { doubleMode: mode }),
    );
  },

  setBondStereo: (id: number, stereo: NonNullable<Bond["stereo"]>) => {
    doc.edit("change stereo", (d) => ops.updateBond(d, id, { stereo }));
  },

  /**
   * The structure a tab opens with. That is where the document starts, not
   * an edit made to it: nothing to undo, nothing unsaved. Meno's own record
   * - an Office document's object opened again - brings its slides and its
   * writing by hand with it, numbered from the first.
   */
  openModel: (next: Model & Pick<Drawn, "inks" | "slides" | "molecules3d" | "structureMaps">, scheme?: ImportedScheme) => {
    const replaced = ops.replaceModel(doc.getState(), next);
    const drawn = ops.withImportedScheme(replaced, scheme);
    // (and its atom maps between structures, on the drawing's own atoms as they were)
    const opened = next.structureMaps?.length ? ops.addStructureMaps(drawn, next.structureMaps.map((m) => m.map)).doc : drawn;
    const withInks = (next.inks ?? []).reduce((d, { id: _, ...k }) => ops.addInk(d, k), opened);
    // (its slides' steps on what it opens with them, not what stays of the page's: its pictures, PDFs and texts are not opened, nor so any step of theirs)
    const brought = thingLists(withInks, { ...replaced, relations: [] });
    doc.reset(ops.addSlides(withInks, next.slides ?? [], thingOpened((id) => id, brought)), "open structure");
    get().forgetInteraction();
    // (each molecule in 3D showing the frame its file says - numbered from
    // the first, in order, as replaceModel left them to be - and each stack
    // of drawings the record marked, where it carries one: utils/stacks)
    const recordsShown = recordsShownOf(next.atoms);
    const turns3d = shownTurns(scheme, 1, {});
    const frames3d = shownFrames(scheme, 1, {});
    const lists3d = shownLists(scheme, 1, {});
    // (a record's molecules in 3D - a document's object opened again - as its copy had them: turned, showing the frame and the
    //  list it showed, as a paste or a workspace opened has them; the view is not the document's, so the scheme does not carry it)
    // (and of a stack of them, the one it showed: utils/stacks)
    const opened3d = doc.getState().molecules3d ?? [];
    const stacksShown: EditorState["stacksShown"] = {};
    (next.molecules3d ?? []).forEach((m, i) => {
      if (m.turn) turns3d[i + 1] = m.turn;
      if (m.frame) frames3d[i + 1] = m.frame;
      if (m.list) lists3d[i + 1] = { list: m.list.id, row: m.list.row, pointed: null, ...(m.list.iso != null ? { iso: m.list.iso } : {}) };
      const stack = opened3d[i]?.stack;
      if (m.shown && stack) stacksShown[stack.id] = i + 1;
    });
    set((prev: EditorState) => ({ ...prev, turns3d, frames3d, lists3d, stacksShown, recordsShown, model: shownModel(prev.fullModel, recordsShown) }));
  },

  joinReadings: () => {
    doc.amend((d) => ops.withReadings(d, useReadings.getState().bySource), { learnt: true });
  },

  openWorkspace: (ws: Workspace, start = false) => {
    const { drawn } = ws;
    // (its texts, those read - utils/workspace `readKept` - numbered from the first; a molecule one is of, by its place, as the molecules are numbered;
    // and those whose words could not be read after them, numbered on, kept as the file named them: store/types `LostText`)
    const read = ws.texts.filter((t) => t.text != null);
    const unread = ws.texts.filter((t) => t.text == null);
    const placed = (t: SavedText) => ({ ...(t.markdown ? { markdown: true as const } : {}), ...(t.at ? { at: t.at } : {}), ...(t.point != null ? { point: t.point } : {}), ...(t.reading === false ? { reading: false as const } : {}), ...(t.icon ? { icon: true as const } : {}), ...(t.level ? { level: t.level } : {}), ...(t.of ? { of: "step" in t.of ? t.of : { molecule: t.of.molecule + 1 } } : {}) });
    const texts = read.map((t, i) => ({ id: i + 1, name: t.name, text: t.text!, ...placed(t) }));
    const textsLost = unread.map((t, i) => ({ id: read.length + i + 1, name: t.name, sha256: t.sha256, ...placed(t) }));
    const shownSaved = ws.textShown != null ? ws.texts[ws.textShown] : undefined;
    const shown = shownSaved ? (shownSaved.text != null ? texts[read.indexOf(shownSaved)] : textsLost[unread.indexOf(shownSaved)])?.id ?? null : null;
    const opened = (d: WorkspaceDocument) => {
      // (its counter of ids going on past the one its file kept, where it kept one: an id given before it was saved is not given again)
      const next = ops.withImportedScheme(ops.replaceModel(d, drawn, ws.nextId), ops.schemeOf(drawn));
      // (a workflow's parts by their own ids, each set's members as the file said them: utils/workspace - and a step naming atoms only where
      //  the file has them: workflow/atomsNamed)
      const workflow = ws.workflow ? { ...namesFound(ws.workflow, drawn), nextWorkflowId: nextIdAfter(ws.workflow) } : {};
      // (sets of a file saved before sets kept their members: what lies inside each frame, read once - and each result set
      //  wired on held off the page, as every edit keeps them: workflow/held - here too where it opens with no edit, start)
      const found = membersFound(ops.setDocumentStyle3d(ops.setDocumentStyle(
        {
          ...next,
          ...workflow,
          // (a page of its own: the view follows changes of style on one page, not from one page to another - FollowStyle)
          pageId: ops.newPageId(),
          aromaticEnabled: ws.aromaticEnabled,
          aromaticRings: ws.aromaticRings,
          texts,
          textsLost,
          nextTextId: ws.texts.length + 1,
          pdfs: ws.pdfs.map((p, i) => ({ ...p, id: i + 1 })),
          nextPdfId: ws.pdfs.length + 1,
          pictures: (drawn.pictures ?? []).map((p, i) => ({ ...p, id: i + 1 })),
          nextPictureId: (drawn.pictures ?? []).length + 1,
          slides: [],
          nextSlideId: 1,
          inks: (drawn.inks ?? []).map((k, i) => ({ ...k, id: i + 1 })),
          nextInkId: (drawn.inks ?? []).length + 1,
          // (its atom maps between structures, as it was saved: what they show is written again below, as every edit's settling writes it)
          // (one made on a catalytic cycle, of that cycle as it is numbered here - of one not read, of none)
          ...(ws.structureMaps?.length
            ? {
                structureMaps: ws.structureMaps.map(({ cycle, ...m }) => {
                  const at = cycle == null ? undefined : next.cycles?.[(drawn.cycles ?? []).findIndex((c) => c.id === cycle)]?.id;
                  return at == null ? m : { ...m, cycle: at };
                }),
                nextStructureMapId: ws.structureMaps.length + 1,
              }
            : {}),
          conversations: (ws.conversations ?? []).map((c, i) => ({ ...c, id: i + 1 })),
          nextConversationId: (ws.conversations ?? []).length + 1,
        },
        // (a file saved without one: Settings' style, set as it is - fixed, not converted; opened in a tab, no change made)
        ws.style ?? useAppSettings.getState().drawingStyle,
      ),
        // (and its styles in 3D - a file saved before workspaces carried them: Settings' as it opens, fixed from then on)
        ws.style3d ?? workspace3dOf(useAppSettings.getState().style3d),
      ));
      // (and what its atom maps show on its drawing and its molecules in 3D, as every edit's settling writes it: a file saved before an
      //  arrow's map numbered its molecules in 3D gets their numbers as it opens - no form of its own, the same code as after an edit)
      const mapped = ops.mapsSettledAsOpened(found);
      // (its slides, their steps on what it opened with them: each thing by its place in its list - of the cycles, after any the page
      //  had, which stay; of the texts, among those read and those that could not be)
      const brought = { ...thingLists(mapped), cycle: (mapped.cycles ?? []).slice(d.cycles?.length ?? 0), text: ws.texts.map((t) => (t.text != null ? texts[read.indexOf(t)] : textsLost[unread.indexOf(t)])) };
      const withSlides = ops.addSlides(mapped, drawn.slides ?? [], thingOpened((id) => id, brought));
      // (and each frame its members' room, as an edit leaves it: a file saved with frames sized by hand, or before molecules were drawn as they are now, is fitted as it opens)
      const settled = framesFitted(heldSettled(withSlides, undefined, extentIn(withSlides)), undefined, extentIn(withSlides));
      // (a molecule its sets hold off the page is in no talk: its steps go, as an edit's settling has them)
      const all = slideStepsSettled(picturesOfEntries(settled), withSlides);
      return ws.ofEarlierForm && ws.workflow ? { ...all, steps: keysOfEarlierForm(all, byOf, ws.electronsTaken, ws.pairsTaken, ws.readBefore) } : all;
    };
    if (start) doc.reset(opened(doc.getState()), "open workspace");
    else doc.edit("open workspace", opened);
    if (ws.ofEarlierForm && ws.workflow) takenAsOpened(doc);
    get().forgetInteraction();
    // each molecule in 3D turned, and showing the frame, as it was saved -
    // numbered from the first, in order, as replaceModel left them to be
    const turns3d: EditorState["turns3d"] = {};
    const frames3d: EditorState["frames3d"] = {};
    const lists3d: EditorState["lists3d"] = {};
    // (and each stack showing the one it showed, as its stack is numbered now -
    // a stack of drawings, the record marked: utils/stacks)
    const recordsShown = recordsShownOf(drawn.atoms);
    const stacksShown: EditorState["stacksShown"] = {};
    // (and each large result set's view the molecule it showed: workflow/heldView)
    const heldShown: EditorState["heldShown"] = {};
    for (const b of doc.getState().sets ?? []) if (b.collection && b.shown != null) heldShown[b.id] = b.shown;
    const opened3d = doc.getState().molecules3d ?? [];
    (drawn.molecules3d ?? []).forEach((m, i) => {
      const stack = opened3d[i]?.stack;
      if (m.shown && stack) stacksShown[stack.id] = i + 1;
      if (m.turn) turns3d[i + 1] = m.turn;
      if (m.frame) frames3d[i + 1] = m.frame;
      // (a list open as it was saved, its row chosen and its surface's value)
      if (m.list) lists3d[i + 1] = { list: m.list.id, row: m.list.row, pointed: null, ...(m.list.iso != null ? { iso: m.list.iso } : {}) };
    });
    // (and its column showing the text or the PDF it showed, or closed)
    const pdfShown = ws.pdfShown != null ? ws.pdfShown + 1 : null;
    // (what its file held that could not be read: said on every save - and, opened as the document, its file kept beside the first saved over it; opened into one, never its file to keep)
    const leftOnOpen = start ? (ws.leftOut ? { left: ws.leftOut, kept: false } : null) : ws.leftOut ? { left: leftTogether(get().leftOnOpen?.left, ws.leftOut), kept: true } : get().leftOnOpen;
    // (another page, as one opened at the start is: store/index)
    set((prev: EditorState) => ({ ...prev, pageKey: crypto.randomUUID(), turns3d, frames3d, lists3d, stacksShown, heldShown, recordsShown, model: shownModel(prev.fullModel, recordsShown), textShown: shown ?? texts[0]?.id ?? textsLost[0]?.id ?? null, pdfShown, textsOpen: shown != null || pdfShown != null, leftOnOpen }));
  },

  /** A file opened over what the canvas holds: one step, arrow and all. */
  replaceModel: (next: Model, scheme?: ImportedScheme) => {
    const before = doc.getState();
    const turnsWere = get().turns3d;
    doc.edit("open structure", (d) =>
      ops.withImportedScheme(ops.replaceModel(d, next), scheme),
    );
    get().forgetInteraction();
    const recordsShown = recordsShownOf(next.atoms);
    const turns3d = shownTurns(scheme, 1, {});
    // (another page: its atoms may have the ids of those it replaced)
    set((prev: EditorState) => ({ ...prev, turns3d, recordsShown, model: shownModel(prev.fullModel, recordsShown), pageKey: crypto.randomUUID() }));
    // (an undo puts back how the molecules it replaced were turned - by hand or as they were first seen - and a redo
    //  how its own are: the turns go with the step, as a turn as one body's do)
    journalTurns(doc, before, turnsWere, turns3d);
  },

  forgetInteraction: () => {
    // Interaction state does not survive a new structure - nor how the
    // molecules in 3D were turned, which the new ones' ids would take on.
    set((prev: EditorState) => ({
      ...prev,
      sel: { atoms: new Set(), bonds: new Set() },
      sel3d: new Set<number>(),
      selFlow: { sets: new Set<number>(), steps: new Set<number>() },
      chosen3d: null,
      hoveredSet: null,
      hoveredExit: null,
      chosenSet: null,
      // (sets read as tables: of the old document's sets)
      setsRead: [],
      setTableShown: null,
      stepListShown: false,
      hoveredStep: null,
      hoveredWire: null,
      openStep: null,
      choosingAtoms: null,
      wireDrag: null,
      wireRefused: null,
      workflowMenu: null,
      chipOver: null,
      turns3d: {},
      frames3d: {},
      lowerFound3d: {},
      following3d: {},
      inHand3d: [],
      hovered3d: null,
      hoveredMeasure3d: null,
      measureEdit3d: null,
      copied3d: null,
      hovered: { atomId: null, bondId: null },
      labelEdit: { active: false, atomId: null, value: "" },
      moveDrag: {
        active: false,
        atomId: null,
        pointer: null,
        mode: "snap",
        preview: null,
      },
      extend: { active: false, atomId: null, pointer: null, mode: "snap" },
      fitNonce: prev.fitNonce + 1,
    }));
  },

  putChair: (at: { x: number; y: number }) => {
    // (the chair just put down, unchanged, and Quick Add opened on it - within two bonds of its ring's middle: turned to its other form, the
    //  view from the other side, as one step; again, back. Opened anywhere else, another chair is put down there)
    const was = chairPuts.get(get().model);
    if (was && Math.hypot(at.x - was.at.x, at.y - was.at.y) <= CHAIR_TURN_REACH * was.length) {
      const form: 0 | 1 = was.form === 1 ? 0 : 1;
      const d = chairDrawing({ at: was.at, form, firstId: 1, firstBondId: 1, length: was.length });
      const moves = was.ids.map((id, k) => ({ id, x: d.atoms[k].x, y: d.atoms[k].y, z: d.atoms[k].z }));
      doc.edit("show the chair's other view", (dd) => ops.placeAtoms(dd, moves));
      chairPuts.set(get().model, { ...was, form });
      return;
    }
    const drawing = chairDrawing({ at, firstId: 1, firstBondId: 1 });
    const before = new Set(get().model.atoms.map((a) => a.id));
    get().pasteModel(centredAt(drawing, at), "add chair");
    const added = get().model.atoms.filter((a) => !before.has(a.id));
    if (added.length !== 6) return;
    // (each new atom matched to the drawing's atom of the same place, by the shift the paste gave them all)
    const middle = { x: added.reduce((sum, a) => sum + a.x, 0) / 6, y: added.reduce((sum, a) => sum + a.y, 0) / 6 };
    const shift = { x: middle.x - at.x, y: middle.y - at.y };
    const ids = drawing.atoms.map((p) => added.reduce((best, a) => (Math.hypot(a.x - p.x - shift.x, a.y - p.y - shift.y) < Math.hypot(best.x - p.x - shift.x, best.y - p.y - shift.y) ? a : best)).id);
    if (new Set(ids).size !== 6) return;
    chairPuts.set(get().model, { ids, at: middle, form: FIRST_FORM, length: drawing.scale });
  },

  drawAsChair: (made: { atoms: Atom[]; bonds: Bond[] }) => {
    // (the guard: the chair read as the compound the flat drawing was, or nothing done - Meno's fault, said)
    const was = get().model;
    if (!sameStereo(was, withChair(was, made))) return CHAIR_CHANGED;
    // (an arrow with an end on the ring or what moved with it laid again for the chair, as a Clean-up lays it: utils/relations)
    doc.edit("draw as chair", (d) => {
      const model = withChair(d.model, made);
      const relations = ops.laidAgainWhereMoved(d.relations, d.model, model);
      return { ...d, model, ...(relations ? { relations } : {}) };
    });
    return null;
  },

  giveFlatBack: (made: { atoms: Atom[]; bonds: Bond[] }) => {
    // (as a chair is drawn: an arrow with an end on what moved laid again for the drawing given back, one step)
    doc.edit("draw flat", (d) => {
      const model = withChair(d.model, made);
      const relations = ops.laidAgainWhereMoved(d.relations, d.model, model);
      return { ...d, model, ...(relations ? { relations } : {}) };
    });
  },

  putHaworth: (at: { x: number; y: number }) => {
    // (the ring just put down, unchanged, and Quick Add opened on it - as the chair's, within two of its bonds of its middle: the other size in
    //  its place - a ring of five for one of six, and back - as one step. Opened anywhere else, another ring is put down there)
    const put = haworthPuts.get(get().model);
    const was = put && Math.hypot(at.x - put.at.x, at.y - put.at.y) <= CHAIR_TURN_REACH * HAWORTH_SCALE * NOMINAL_BOND_LENGTH ? put : undefined;
    const size: 5 | 6 = was ? (was.size === 6 ? 5 : 6) : 6;
    const middle = was ? was.at : at;
    const drawing = haworthDrawing({ at: middle, size, firstId: 1, firstBondId: 1 });
    const before = new Set(get().model.atoms.map((a) => a.id));
    if (was)
      doc.edit(size === 5 ? "make five-membered ring" : "make six-membered ring", (d) => {
        // (a slide's steps on the ring: on the one put in its place, its atoms the last of the page)
        const next = ops.appendModel(ops.deleteParts(d, was.ids, []), drawing);
        return putInPlace(next, () => [{ was: byItsAtoms(was.ids), now: byItsAtoms(next.model.atoms.slice(-size).map((a) => a.id)) }]);
      });
    else get().pasteModel(centredAt(drawing, at), "add Haworth ring");
    const added = get().model.atoms.filter((a) => !before.has(a.id));
    if (added.length !== size) return;
    // (each new atom matched to the drawing's of the same place, by the shift it was put down with)
    const mid = { x: added.reduce((sum, a) => sum + a.x, 0) / size, y: added.reduce((sum, a) => sum + a.y, 0) / size };
    const dm = { x: drawing.atoms.reduce((sum, a) => sum + a.x, 0) / size, y: drawing.atoms.reduce((sum, a) => sum + a.y, 0) / size };
    const shift = { x: mid.x - dm.x, y: mid.y - dm.y };
    const ids = drawing.atoms.map((p) => added.reduce((best, a) => (Math.hypot(a.x - p.x - shift.x, a.y - p.y - shift.y) < Math.hypot(best.x - p.x - shift.x, best.y - p.y - shift.y) ? a : best)).id);
    haworthPuts.set(get().model, { ids, at: { x: middle.x + shift.x, y: middle.y + shift.y }, size });
  },

  pasteModel: (asked: Drawn, step?: string, gesture?: string) => {
    // (of a part of the page put down as it was taken - a copy dragged - nothing of an atom map that did not go whole with it: utils/mapsCopied)
    // (from a workspace in another style: as this one's has it)
    const next = drawnInStyle(withoutMapsLeft(asked), get().docStyle);
    const carried = next.molecules3d ?? [];
    const flow = next.flow ?? NO_PARTS;
    // (pictures pasted only where they are held: a copy carries them by what they are known by)
    const pictures = (next.pictures ?? []).filter((p) => pictureBytes(p.sha256));
    const words = next.captions ?? [];
    // (numbers in them tied to compounds of this page that did not come along: tied still)
    const numbersLeft = next.numbersLeft?.page === get().pageKey ? next.numbersLeft.of : null;
    const here = doc.getState();
    const tiedStill = (all: NonNullable<Drawn["captions"]>) => (numbersLeft ? tiedAgain(all, numbersLeft, here) : all);
    // (PDFs by their SHA-256, as Meno's cache holds them; texts' sheets whole)
    const pdfs = next.pdfs ?? [];
    const sheets = (next.sheets ?? []).filter((t) => t.at);
    // (slides last in the talk's order, as they were among themselves; shapes over those there are)
    const slides = next.slides ?? [];
    const shapes = next.shapes ?? [];
    // (writing by hand, each piece whole, over that there is)
    const inks = next.inks ?? [];
    // (arrows and "+" signs: a reaction's, or alone - one pointing at something)
    const arrows = next.arrows ?? [];
    const pluses = next.pluses ?? [];
    // (catalytic cycles, with what lies on them pasted with them)
    const cycles = next.cycles ?? [];
    // (orbitals free on the page: with no atom of theirs, among the relations pasted)
    const orbitals = freeOrbitals(next.relations ?? []);
    if (!orbitals.length && !next.atoms.length && !carried.length && !flow.sets.length && !flow.steps.length && !pictures.length && !words.length && !pdfs.length && !sheets.length && !slides.length && !shapes.length && !inks.length && !arrows.length && !pluses.length && !cycles.length) return;
    const startCycle = doc.getState().nextCycleId ?? 1;
    const startRelation = doc.getState().nextRelationId ?? 1;
    const startArrow = doc.getState().nextArrowId;
    const startPlus = doc.getState().nextPlusId ?? 1;
    const startSlide = doc.getState().nextSlideId ?? 1;
    const startInk = doc.getState().nextInkId ?? 1;
    const startShape = doc.getState().nextShapeId ?? 1;
    const startPdf = doc.getState().nextPdfId ?? 1;
    let sheetIds: number[] = [];
    const start = doc.getState().nextId;
    const startCaption = doc.getState().nextCaptionId ?? 1;
    const start3d = doc.getState().nextMolecule3dId ?? 1;
    const startPicture = doc.getState().nextPictureId ?? 1;
    // (the pasted atoms' new numbers, as they are put down)
    let idOf: ReadonlyMap<number, number> = new Map();
    const onPasted = placedAgain({
      picture: (next.pictures ?? []).flatMap((p, i) => (pictures.includes(p) ? [i] : [])),
      text: (next.sheets ?? []).flatMap((t, i) => (sheets.includes(t) ? [i] : [])),
    });
    // (a slide cut from this page and not on it now: its steps are on what is there still, too)
    const apart = next.apart;
    const last = slidesCut.get(doc);
    const back = apart && last?.taken === apart.taken && doc.getState().slidesCut === apart.taken ? last : null;
    // (there still, or again: the slide it was taken from, or the one it was pasted as)
    const there = (s: { id: number }) => (back || apart?.page === get().pageKey) && get().slides.some((x) => hasSteps(x) && (x.id === s.id || x.id === back?.slides.get(s.id)?.now));
    const cutHere = slides.map((s) => (there(s) ? null : (back?.slides.get(s.id) ?? null)));
    const stands = standsOn(doc.getState());
    const left = (t: Thing) => back!.left(t, stands);
    // (its steps left without what they showed, on neither the page nor what is pasted: said - but of a copy of a slide that is there, which has them)
    const without = slides.reduce((n, s, i) => {
      if (there(s)) return n;
      const was = cutHere[i];
      const has = (t: Thing) => {
        const at = back!.on(t);
        return !!(at && onPasted(at)) || stands(left(t));
      };
      return n + (was ? stepsWithout(was.slide, has) : (apart?.slides.find((x) => x.slide === s.id)?.steps ?? 0));
    }, 0);
    let pastedFlow: { sets: number[]; steps: number[] } = { sets: [], steps: [] };
    // (marked as coming into view before the drawing is put down, in the same render as it: one drawn whole first has its letters set at that size, a frame or
    //  more behind - and not a copy in hand, which is drawn where the pointer has it)
    if (gesture == null) set((prev: EditorState) => ({ ...prev, appeared: appearedNow(prev.appeared, start, next.atoms.length, performance.now()) }));
    // (put down as a drag begins - a copy dragged: the drag's own step, one undo for both, and Escape takes both back - dropMoveAtoms)
    const pasted = doc.edit(step ?? (gesture != null ? gestureLabel(gesture) : "paste"), (d) => {
      const drawing = ops.modelAppended(d, next);
      idOf = drawing.to.atoms;
      const atomOf = (id: number) => idOf.get(id);
      // (what is pasted with the drawing tied to the pasted drawing: a molecule in 3D, a cycle - its gaps set by hand kept for what they
      //  were of - and words that belong to a structure; to one not pasted, free. A workflow's parts numbered on from its counter, wired as they were)
      const wordsOf = new Map(words.map((w, k) => [w.id, startCaption + k]));
      const tie = <M extends Pick<Molecule3D, "drawnFrom" | "drawnAs">>(m: M): M => relinked(m, next, drawing.doc.model, atomOf);
      const molecules3d = carried.map(tie);
      // (a mapped arrow's map of the pasted reaction, not of the one copied: utils/drawnLink)
      const solids = molecules3d.map((m, i) => ({ ...m, id: start3d + i }));
      const mapHere = (map: ArrowAtomMap) => {
        const here = mapRelinked(map, next, drawing.doc.model, atomOf);
        return here && pairsHeld(here, solids, drawing.doc.model);
      };
      const mapped = arrows.map(({ atomMap, ...a }) => {
        const map = atomMap && mapHere(atomMap);
        return map ? { ...a, atomMap: map } : a;
      });
      const between = (next.structureMaps ?? []).flatMap((m) => mapHere(m.map) ?? []);
      const tied = {
        ...next,
        molecules3d,
        ...(arrows.length ? { arrows: mapped } : {}),
        ...(cycles.length ? { cycles: cycles.map((c) => endsRenamed(c, atomOf, (id) => wordsOf.get(id))) } : {}),
        // (and brackets round atoms pasted with them, round the pasted ones)
        ...(shapes.some((s) => s.around) ? { shapes: shapes.map((s) => aroundRenumbered(s, atomOf)) } : {}),
        ...(numbersLeft || words.some((w) => w.of || namesAtoms(w)) ? { captions: tiedStill(words.map((w) => tieRenumbered(w, atomOf, (k) => (k < carried.length ? k : undefined)))) } : {}),
      };
      // (the drawing put down already, its free orbitals with it: here, what else lies on the page)
      const put = next.atoms.length || carried.length || words.length || shapes.length || arrows.length || pluses.length || cycles.length ? ops.withImportedScheme(drawing.doc, ops.schemeOf(tied)) : drawing.doc;
      const model = between.length ? ops.addStructureMaps(put, between).doc : put;
      const withPictures = pictures.reduce((doc2, { id: _, ...p }) => ops.addPicture(doc2, p), model);
      const withPdfs = pdfs.reduce((doc2, { id: _, reading: _r, ...p }) => ops.addPdf(doc2, p), withPictures);
      const withInks = inks.reduce((doc2, { id: _, ...k }) => ops.addInk(doc2, k), withPdfs);
      const { doc: withSheets, ids: sheetsAdded } = ops.addSheets(withInks, sheets.map(({ id: _, ...t }) => t));
      sheetIds = sheetsAdded;
      // (the slides last, their steps on what was pasted with them - of its pictures and sheets, those that were)
      const opened = thingBack(thingOpened((id) => idOf.get(id), thingLists(withSheets, d)));
      const drawn = slides.length
        ? ops.addSlides(withSheets, slides.map((s, i) => (cutHere[i] ? { ...slideCut(cutHere[i]!.slide, back!.on, onPasted, left), x: s.x, y: s.y, w: s.w, h: s.h } : slideReplaced(s, onPasted))), opened)
        : withSheets;
      if (!flow.sets.length && !flow.steps.length) return drawn;
      // (the records a set's structures carried, by their atoms' ids as pasted)
      const added = appendParts(drawn, runsRelinked(namesRenumbered(carriedRenumbered(flow, atomOf), atomOf, d.model), tie, (p) => !!pictureBytes(p.sha256)));
      pastedFlow = added;
      return added.doc;
    }, gesture != null ? gestureStep(`move-atoms:${gesture}`) : undefined);
    if (!pasted) return;
    cutHere.forEach((was, i) => was && (was.now = startSlide + i));
    if (without) sayOfWorkspace({ id: "slide-steps-lost", ...stepsNotPastedSaid(without) }, undefined, doc);
    // (a label cut from one of its two bonds - CHOH, NMe - said, as it is where that bond is deleted: chem/keptAsWords)
    const cut = next.atoms.length ? cutShort(doc.getState().model, idOf.values()) : null;
    if (cut) sayWords(doc, cut.atom, cut.as, wordsSaid(cut.label, cut.as));
    // (a stack of drawings pasted showing the record it showed: utils/stacks)
    const recordsShown = { ...get().recordsShown, ...recordsShownAdded(next.atoms, doc.getState().model, (id) => idOf.get(id)) };
    const model = shownModel(get().fullModel, recordsShown);
    // the molecules in 3D pasted, numbered from there on in order: selected
    // with the rest, turned and showing the frame they were copied in
    const ids = carried.map((_, i) => start3d + i);
    const turns3d = { ...get().turns3d };
    const frames3d = { ...get().frames3d };
    carried.forEach((m, i) => {
      if (m.turn) turns3d[ids[i]] = m.turn;
      if (m.frame != null) frames3d[ids[i]] = m.frame;
    });
    // (a stack of them pasted showing the one it showed: utils/stacks)
    const showing = new Set(ids.filter((_, i) => carried[i].shown));
    const stacksShown = { ...get().stacksShown, ...Object.fromEntries((doc.getState().molecules3d ?? []).flatMap((m) => (m.stack && showing.has(m.id) ? [[m.stack.id, m.id]] : []))) };
    set((prev: EditorState) => ({
      ...prev,
      recordsShown,
      stacksShown,
      model,
      sel: added(start, model),
      sel3d: new Set(ids),
      selPictures: new Set(pictures.map((_, i) => startPicture + i)),
      selPdfs: new Set(pdfs.map((_, i) => startPdf + i)),
      selSlides: new Set(slides.map((_, i) => startSlide + i)),
      selShapes: new Set(shapes.map((_, i) => startShape + i)),
      selInks: new Set(inks.map((_, i) => startInk + i)),
      selCycles: new Set(cycles.map((_, i) => startCycle + i)),
      ...(orbitals.length ? { selPushes: new Set(freeOrbitals(prev.relations).flatMap((r) => (r.id >= startRelation ? [r.id] : []))) } : {}),
      // (the arrows and "+" signs pasted selected for themselves too: those among the atoms are carried with them, once)
      selArrows: new Set(arrows.map((_, i) => startArrow + i)),
      selPluses: new Set(pluses.map((_, i) => startPlus + i)),
      selTexts: new Set(sheetIds),
      // (the words pasted selected too: alone, they are all that is)
      selCaptions: new Set(words.map((_, i) => startCaption + i)),
      selFlow: { sets: new Set(pastedFlow.sets), steps: new Set(pastedFlow.steps) },
      // (no conversation is pasted: one selected lets go, what is pasted alone selected - a copy dragged carries the copy, not the card)
      selConversations: new Set<number>(),
      chosen3d: null,
      turns3d,
      frames3d,
      selAnchor: null,
      hovered: { atomId: null, bondId: null },
    }));
  },

  placeRead: (next: Model, scheme?: ImportedScheme) => {
    const start = doc.getState().nextId;
    // (come into view, as every structure put down does - marked first: utils/appear)
    set((prev: EditorState) => ({ ...prev, appeared: appearedNow(prev.appeared, start, next.atoms.length, performance.now()) }));
    // (their PDF's numbers under them, each its compound's - in the same step)
    const numbered = (d: WorkspaceDocument, had: number) => paperNumbered(d, (scheme?.numbers ?? []).flatMap(({ at, ...paper }) => (d.model.atoms[had + at] ? [{ ...paper, atom: d.model.atoms[had + at].id }] : [])));
    return !!doc.edit("read structure", (d) => numbered(ops.withImportedScheme(ops.appendModel(d, next), scheme), d.model.atoms.length));
  },

  putRead: (next: Model, scheme?: ImportedScheme) => {
    const start = doc.getState().nextId;
    const startCaption = doc.getState().nextCaptionId ?? 1;
    if (!get().placeRead(next, scheme)) return;
    // (selected, as what is pasted is, to be moved or put right straight on - a scheme's words with it, its compounds' numbers among them)
    const endCaption = doc.getState().nextCaptionId ?? 1;
    // (and shown: the view moved to take it in, where it is not seen whole - docs/WORKSPACE.md, *Putting things down*)
    const box = withWordsAdded(addedBox(start, get().model), get(), startCaption);
    set((prev: EditorState) => ({
      ...prev,
      ...(box ? { showRequest: { box, n: (prev.showRequest?.n ?? 0) + 1 } } : {}),
      sel: added(start, prev.model),
      selCaptions: new Set(Array.from({ length: endCaption - startCaption }, (_, i) => startCaption + i)),
      sel3d: new Set(),
      selPictures: new Set(),
      selAnchor: null,
      hovered: { atomId: null, bondId: null },
    }));
  },

  setFigureLit: (atom: number | null) => set((prev: EditorState) => (prev.figureLit === atom ? prev : { ...prev, figureLit: atom })),

  appendModel: (next: Model, scheme?: ImportedScheme, at?: { x: number; y: number }) => {
    const start = doc.getState().nextId;
    const startCaption = doc.getState().nextCaptionId ?? 1;
    // (onto an empty page, it is opened - in the middle of the view, `at` where its middle was put: `fitAsOpened`; onto one with something on it, shown where it went)
    const empty = ops.nothingOnPage(doc.getState());
    const start3d = doc.getState().nextMolecule3dId ?? 1;
    const before3d = doc.getState();
    // (marked as coming into view first, in the same render as the structure: utils/appear)
    if (next.atoms.length) set((prev: EditorState) => ({ ...prev, appeared: appearedNow(prev.appeared, start, next.atoms.length, performance.now()) }));
    let ids: ReadonlyMap<number, number> = new Map();
    const edited = doc.edit("add structure", (d) => {
      const { doc: put, to } = ops.modelAppended(d, next);
      ids = to.atoms;
      return ops.withImportedScheme(put, scheme);
    });
    // (a redo puts back how those it added were first seen: their turns go with the step)
    if (edited) journalTurns(doc, before3d, {}, shownTurns(scheme, start3d, {}));
    // (a stack of drawings it brings showing its first record: utils/stacks)
    const recordsShown = edited ? { ...get().recordsShown, ...recordsShownAdded(next.atoms, doc.getState().model, (id) => ids.get(id)) } : get().recordsShown;
    const model = shownModel(get().fullModel, recordsShown);
    set((prev: EditorState) => ({
      ...prev,
      recordsShown,
      model,
      // (each molecule in 3D added showing the frame its file says)
      ...(edited ? { turns3d: shownTurns(scheme, start3d, prev.turns3d), frames3d: shownFrames(scheme, start3d, prev.frames3d), lists3d: shownLists(scheme, start3d, prev.lists3d) } : {}),
      // (selected, as a paste is)
      // (as it is shown: of a stack of drawings it brings, the record shown - utils/stacks)
      ...(edited && next.atoms.length ? { sel: added(start, model), selAnchor: null } : {}),
      hovered: { atomId: null, bondId: null },
      ...(() => {
        const box = edited ? withWordsAdded(addedBox(start, model), get(), startCaption) : null;
        return empty ? {} : box ? { showRequest: { box, n: (prev.showRequest?.n ?? 0) + 1 } } : { fitNonce: prev.fitNonce + 1 };
      })(),
    }));
    if (empty) get().fitAsOpened(at);
    if (edited) notePut(doc, before3d, get());
  },

  asOneStep: (label: string, put: () => void) => {
    const depth = doc.history().undoDepth;
    const before = doc.getState();
    const turnsWere = get().turns3d;
    put();
    // (none or one step made: as it is)
    if (doc.history().undoDepth <= depth + 1) return;
    const after = doc.getState();
    // (what the chemist sees as the puts left it - what is selected, the record a stack shows, the text or PDF the column shows)
    const seen = get();
    const view = {
      sel: seen.sel,
      selAnchor: seen.selAnchor,
      sel3d: seen.sel3d,
      selPictures: seen.selPictures,
      selPdfs: seen.selPdfs,
      selTexts: seen.selTexts,
      recordsShown: seen.recordsShown,
      textShown: seen.textShown,
      textsOpen: seen.textsOpen,
      pdfShown: seen.pdfShown,
      textFlight: seen.textFlight,
      showRequest: seen.showRequest,
      fitNonce: seen.fitNonce,
    };
    // (the steps the puts made, taken back as if never made, and made again as one: the molecules they brought the same, seen as they were)
    doc.takeBackTo(depth, before);
    doc.edit(label, () => after);
    set((prev: EditorState) => ({ ...prev, ...view, model: shownModel(prev.fullModel, view.recordsShown) }));
    journalTurns(doc, before, turnsWere, get().turns3d);
    // (the view asked for with the last of them: with the one step now)
    if (lastPut(doc)?.after === after) notePut(doc, before, get());
  },

  addArrow: (
    x: number,
    y: number,
    angle: number = 0,
    length: number = NOMINAL_BOND_LENGTH * ARROW_LENGTH_BONDS,
  ) => {
    const id = doc.getState().nextArrowId;
    doc.edit("add arrow", (d) => ops.addArrow(d, x, y, angle, length));
    return id;
  },

  setHoveredPush: (id: number | null, grip?: "from" | "middle" | "to") => set({ hoveredPush: id, hoveredPushGrip: id == null ? null : (grip ?? null) }),

  setPushDraw: (draw: EditorState["pushDraw"]) => set({ pushDraw: draw }),

  addPush: (from: Ref, to: Ref, half: boolean) => {
    const id = doc.getState().nextRelationId ?? 1;
    doc.edit("add electron arrow", (d) => ops.addPush(d, from, to, half));
    return id;
  },

  updatePush: (id: number, patch: Parameters<EditorState["updatePush"]>[1], gesture?: string) => {
    doc.edit("change electron arrow", (d) => ops.updatePush(d, id, patch), gesture ? gestureStep(`push:${id}:${gesture}`) : undefined);
  },

  dropPushChange: (id: number, gesture: string) => {
    doc.drop(`push:${id}:${gesture}`);
  },

  addLink: (from: Ref, to: Ref) => {
    const id = doc.getState().nextRelationId ?? 1;
    doc.edit("add arrow between atoms", (d) => ops.addLink(d, from, to));
    return id;
  },

  updateLink: (id: number, patch: Parameters<EditorState["updateLink"]>[1], gesture?: string) => {
    doc.edit("change arrow between atoms", (d) => ops.updateLink(d, id, patch), gesture ? gestureStep(`push:${id}:${gesture}`) : undefined);
  },

  addOrbitals: (form: Parameters<EditorState["addOrbitals"]>[0], on: readonly Ref[]) => {
    const first = doc.getState().nextRelationId ?? 1;
    doc.edit("add orbital", (d) => ops.addOrbitals(d, form, on));
    return (doc.getState().relations ?? []).flatMap((r) => (r.kind === "orbital" && r.id >= first ? [r.id] : []));
  },

  putOrbital: (form: Parameters<EditorState["putOrbital"]>[0], to: Parameters<EditorState["putOrbital"]>[1]) => {
    const id = doc.getState().nextRelationId ?? 1;
    return doc.edit("add orbital", (d) => ops.putOrbital(d, form, to)) ? id : null;
  },

  placeOrbital: (id: number, to: Parameters<EditorState["placeOrbital"]>[1], gesture: string, was: Parameters<EditorState["placeOrbital"]>[3]) => {
    doc.edit("move orbital", (d) => ops.placeOrbital(d, id, to, was), gestureStep(`orbitals:${gesture}`));
  },

  updateOrbitals: (ids: readonly number[], patch: Parameters<EditorState["updateOrbitals"]>[1], gesture?: string) => {
    doc.edit("change orbital", (d) => ops.updateOrbitals(d, ids, patch), gesture ? gestureStep(`orbitals:${gesture}`) : undefined);
  },

  dropOrbitalChange: (gesture: string) => {
    doc.drop(`orbitals:${gesture}`);
  },

  removePush: (id: number, ...more: number[]) => {
    const kind = doc.getState().relations?.find((r) => r.id === id)?.kind;
    if (doc.edit(kind === "orbital" ? "delete orbital" : kind === "link" ? "delete arrow between atoms" : "delete electron arrow", (d) => more.reduce((x, m) => ops.removePush(x, m), ops.removePush(d, id))))
      set((prev: EditorState) => (prev.hoveredPush === id ? { ...prev, hoveredPush: null, hoveredPushGrip: null } : prev));
  },

  addArrowBetween: (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const id = doc.getState().nextArrowId;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    doc.edit("add arrow", (d) => ops.addArrow(d, (from.x + to.x) / 2, (from.y + to.y) / 2, angle, length));
    return id;
  },

  setArrowForm: (ids: readonly number[], patch: ArrowFormPatch, gesture?: string) => {
    doc.edit("change arrow", (d) => ops.setArrowForm(d, ids, patch), gesture ? { coalesceKey: `arrow-form:${gesture}` } : undefined);
  },

  addArrowHead: (id: number) => {
    doc.edit("add arrow head", (d) => ops.addArrowHead(d, id));
  },

  removeArrowHead: (id: number, head: number) => {
    doc.edit("remove arrow head", (d) => ops.removeArrowHead(d, id, head));
  },

  updateArrow: (id: number, patch: Partial<Arrow>, gesture?: string, wordsBy?: ReadonlyMap<number, number | null>, held?: ops.ArrowHeld) => {
    doc.edit("move arrow", (d) => ops.updateArrow(d, id, patch, wordsBy, held), gesture ? gestureStep(`arrow:${id}:${gesture}`) : { coalesceKey: `arrow:${id}:` });
  },

  moveArrowAlone: (id: number, at: { x: number; y: number }, links: ReadonlyMap<number, number | null>, gesture: string) => {
    doc.edit("move arrow", (d) => ops.arrowMovedAlone(d, id, at, links), gestureStep(`arrow:${id}:${gesture}`));
  },

  addPlus: (x: number, y: number) => {
    const id = doc.getState().nextPlusId ?? 1;
    doc.edit("add plus", (d) => ops.addPlus(d, x, y));
    return id;
  },

  removeArrow: (id: number) => {
    doc.edit("delete arrow", (d) => ops.removeArrow(d, id));
  },

  movePlus: (id: number, x: number, y: number, gesture?: string) => {
    doc.edit("move plus", (d) => ops.movePlus(d, id, x, y), gesture ? gestureStep(`plus:${id}:${gesture}`) : { coalesceKey: `plus:${id}:` });
  },

  removePlus: (id: number) => {
    doc.edit("delete plus", (d) => ops.removePlus(d, id));
  },

  deleteDrawn: (part: Drawn, molecules3d: number[] = [], copied?: CopyTaken) => {
    // (the slides cut, their steps as they were: on what is left here too, once pasted back - each thing by its place in the copy, on
    //  the page the copy was taken from: what was changed or deleted since does not move the others up)
    const cut = get().slides.filter((s) => hasSteps(s) && part.slides?.some((x) => x.id === s.id));
    const on = cut.length && copied?.part.apart ? placesIn(copied.part, copied.ids3d, copied.page) : null;
    const taken = copied?.part.apart?.taken;
    const named = on && leftNamed(doc.getState().model);
    // (which cut it was, in the document: undone, its slides are not cut)
    const noted = (d: WorkspaceDocument): WorkspaceDocument => (on ? { ...d, slidesCut: taken } : d);
    // (a workflow's parts cut with it, their steps' jobs forgotten: utils/drawnDeleted)
    const { steps, left } = flowCut(get(), part);
    const going = get().steps.filter((s) => steps.includes(s.id));
    // (a label it leaves with fewer bonds than it takes - CHOH, its neighbour cut - said, as where that is deleted)
    if (!editBonds(doc, "cut", (d) => noted(wordsNotCutFreed(drawnDeleted(d, part, molecules3d, runningSteps(get())), d)), "cut")) return left.length;
    if (on) slidesCut.set(doc, { taken: taken!, on, left: named!, slides: new Map(cut.map((slide) => [slide.id, { slide, now: slide.id }])) });
    forgetDeleted(set);
    for (const s of going) get().forgetStepJobs(s);
    return left.length;
  },

  expandAbbreviation: (id: number) => {
    // (one after another, they are one run of drawing out)
    const run = doc.history().undoLabel === "expand abbreviation" ? (doc.getState().expanded ?? []) : [];
    // (drawn out at true size, and shown as large as its structure: utils/trueSize)
    doc.edit("expand abbreviation", (d) => {
      // (at a chain's end it goes on in the chain's zigzag, as one typed there does)
      const out = editAtTrueSize(d, (t) => ops.expandAbbreviation(t, id, undefined, undefined, undefined, true), id);
      return out === d ? d : { ...out, expanded: [...run, ...(out.expanded ?? [])] };
    });
  },

  drawBranchesOut: (ids: readonly number[]) => {
    const { model, docStyle } = get();
    // (none but a label with letters of its own: the page is not gone through for an element typed)
    if (!ids.some((id) => carriedPastH(model.atoms.find((a) => a.id === id)?.el ?? ""))) return null;
    const over = rowsOverBondsIn(model, ids, editorLayoutOptions(styleOf(docStyle)));
    let first: number | null = null;
    if (over.length)
      doc.edit("expand abbreviation", (d) =>
        over.reduce((all, id) => {
          const next = editAtTrueSize(all, (t) => {
            const out = ops.branchDrawnOut(t, id);
            if (id === ids[0]) first = out.branch;
            return out.doc;
          }, id);
          return next === all ? all : { ...next, expanded: [...(all === d ? [] : (all.expanded ?? [])), ...(next.expanded ?? [])] };
        }, d),
      );
    return first;
  },

  contractToAbbreviation: (ids: ReadonlySet<number>, label: string) => {
    if (doc.edit("show as abbreviation", (d) => editAtTrueSize(d, (t) => ops.contractToAbbreviation(t, ids, label), [...ids][0]))) forgetDeleted(set);
  },

  setArrowLook: (id: number, look: ArrowLook, coalesceKey?: string) => {
    doc.edit("change arrow style", (d) => ops.setArrowLook(d, id, look), { coalesceKey });
  },
});

/**
 * The frames shown, with each molecule in 3D a file brings showing the one
 * its file says - an optimisation's last - those molecules numbered from
 * `first`, in order.
 */
let journalled = 0;
/**
 * A step that adds molecules in 3D and turns them, noted with their turns
 * (turnJournal): an undo across it puts back `was` - every molecule's turn
 * as it stood, and none for one that had none - and a redo `now`. The turns
 * are the view's, outside the document; without this, an undo of a file
 * opened over the canvas brought back the molecules it replaced turned as
 * the file's own were, not as they had been.
 */
function journalTurns(doc: DocumentStore<WorkspaceDocument>, before: WorkspaceDocument, was: EditorState["turns3d"], now: EditorState["turns3d"]): void {
  const after = doc.getState();
  if (after === before) return;
  const ids = new Set([...Object.keys(was), ...Object.keys(now)].map(Number));
  const turnsBefore = Object.fromEntries([...ids].map((id) => [id, was[id]]));
  const turnsAfter = Object.fromEntries([...ids].map((id) => [id, now[id]]));
  noteTurns(doc, `opened-${++journalled}`, before, after, turnsBefore, turnsAfter);
}

/**
 * Each molecule in 3D added from a file, first seen along its principal
 * axes in the frame it is first shown at (utils/firstTurn, the rule *Reset
 * turn* gives back): its coordinates as the file has
 * them, the view turned - a linear molecule side-on, a planar one face-on;
 * one tied to a drawing as the drawing lies. Numbered as `shownFrames`
 * numbers them.
 */
function shownTurns(scheme: ImportedScheme | undefined, first: number, shown: EditorState["turns3d"]): EditorState["turns3d"] {
  const out = { ...shown };
  (scheme?.molecules3d ?? []).forEach((m, i) => {
    const turn = firstTurn(m);
    if (turn) out[first + i] = turn;
  });
  return out;
}

function shownFrames(scheme: ImportedScheme | undefined, first: number, shown: EditorState["frames3d"]): EditorState["frames3d"] {
  const out = { ...shown };
  (scheme?.molecules3d ?? []).forEach((m, i) => {
    if (m.frame) out[first + i] = m.frame;
  });
  return out;
}

/**
 * Each molecule in 3D added from a file, with a list its reader asked to be
 * shown as it comes (lib/calc/results `shown`) - a cube file's grids -
 * opened under it, that row chosen; numbered as `shownFrames` numbers them.
 */
function shownLists(scheme: ImportedScheme | undefined, first: number, open: EditorState["lists3d"]): EditorState["lists3d"] {
  const out = { ...open };
  (scheme?.molecules3d ?? []).forEach((m, i) => {
    const list = m.calc?.results?.find((r) => r.on === "list" && r.shown != null);
    if (list?.on === "list" && list.shown != null) out[first + i] = { list: resultKey(list), row: list.shown, pointed: null };
  });
  return out;
}

/**
 * A bond's change as the history names it: what the bond was made - single,
 * double, triple or quadruple; wedged, hashed or plain - or, where it was made none of
 * them (a double bond's line moved, a wedge turned round), a change of it.
 */
export function bondChangeLabel(bond: Pick<Bond, "order" | "stereo" | "quadruple"> | undefined, patch: Partial<Pick<Bond, "order" | "stereo" | "quadruple">>): string {
  const wasQuadruple = !!bond && isQuadruple(bond);
  if (patch.order != null && isQuadruple({ order: patch.order, quadruple: patch.quadruple }) && !wasQuadruple) return "make bond quadruple";
  if (patch.order != null && (patch.order !== bond?.order || (wasQuadruple && !patch.quadruple))) return `make bond ${({ 1: "single", 2: "double", 3: "triple" } as const)[patch.order]}`;
  const stereo = patch.stereo ?? bond?.stereo ?? "none";
  if (stereo !== (bond?.stereo ?? "none")) {
    if (stereo === "up") return "make bond wedged";
    if (stereo === "down") return "make bond hashed";
    if (stereo === "none") return "make bond plain";
  }
  return "change bond";
}
