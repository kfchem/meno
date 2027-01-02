import { create, type StoreApi, type UseBoundStore } from "zustand";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from "react";
import type { Conversation } from "../conversation/types";
import { selectable } from "../conversation/selected";
import type { Trial } from "../conversation/turn";
import type { View3D } from "../conversation/tools";
import { tried } from "../../../tried";
import type { DocumentStore } from "../../../../lib/doc";
import { createWorkspaceDocument, opensReadingFilled, type MarkOf, type WorkspaceDocument } from "../document";
import { extentIn } from "../style3dOf";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { DEFAULT_WORKSPACE_3D, workspace3dOf } from "../../../../lib/chem/workspaceStyle3d";
import type { Arrow, Caption, Cycle, EditorState, Growing3D, Relation, PdfItem, PictureItem, RingFills, SelFlow, Shape, Ink, Slide, Wire, WireEnd, WorkflowSet, WorkflowStep, WorkspaceText, LostText } from "./types";
import type { StructureMap } from "../chem/structureMaps";
import { createModelSlice } from "./slices/modelSlice";
import { createSelectionSlice } from "./slices/selectionSlice";
import { oneSelection, type SelectionHeld } from "./oneSelection";
import { superposedAsOne } from "./superposedAsOne";
import { markOfKey } from "../utils/markPlaces";
import { numberThere } from "../utils/numbersLit";
import { drawingHeld, selectionFollowed } from "../utils/selection";
import { createHoverSlice } from "./slices/hoverSlice";
import { createInteractionSlice, ended as noStroke, noMoveDrag } from "./slices/interactionSlice";
import { createUiSlice } from "./slices/uiSlice";
import { createMolecules3dSlice, heldOf } from "./slices/molecules3dSlice";
import { onceColumnThere } from "./columnOpened";
import { createTextsSlice } from "./slices/textsSlice";
import { createCaptionsSlice } from "./slices/captionsSlice";
import { createPdfsSlice } from "./slices/pdfsSlice";
import { createPicturesSlice } from "./slices/picturesSlice";
import { createWorkflowSlice } from "./slices/workflowSlice";
import { createSlidesSlice } from "./slices/slidesSlice";
import { createShapesSlice } from "./slices/shapesSlice";
import { createCyclesSlice } from "./slices/cyclesSlice";
import { createConversationsSlice } from "./slices/conversationsSlice";
import { createInksSlice } from "./slices/inksSlice";
import { createRecordsSlice } from "./slices/recordsSlice";
import { shownModel } from "../utils/stacks";
import { bracketsBrought, bracketsLeft } from "../utils/bracketsOnWay";
import { NONE_BROUGHT, arrowsLeft, bringingNow, broughtWith, captionsLeft, leftNow, plusesLeft, relationsLeft, returnedNow, ringsLeft } from "../utils/appear";
import { pdfPageHeld } from "../utils/pdfPage";
import { withGrowth, withLooks, type Look } from "../utils/molecule3d";
import { turnsAcross } from "./turnJournal";
import { framesAcross } from "./frameJournal";
import { COLUMN_WIDTH, columnOf, shownPdf, shownText } from "../utils/texts";
import { readAsTable } from "../workflow/entries";
import { isFilling } from "../utils/compoundFills";
import { talkOf } from "../presenting/printFrames";
import { stepsLost, stepsLostSaid } from "../presenting/slideSteps";
import { sayOfWorkspace } from "../../../notices";
import { standsOn, usePage } from "../../../page";
import { usePageUse } from "../pageParts";
import { drawnFrom } from "../parts/asked";
import { putToUse } from "./lookedAt";

// Re-export types for backward compatibility
export * from "./types";

export type EditorStore = UseBoundStore<StoreApi<EditorState>>;

/**
 * The part of the store that mirrors the document. Components keep reading
 * `model`, `arrows` and the aromatic flags from the store, while the document
 * is what actually holds them - which is how undo and redo reach the canvas.
 */
function mirrorOf(doc: WorkspaceDocument, recordsShown: Readonly<Record<number, number>>, talkLooks: Readonly<Record<number, Look>> = NO_LOOKS, growing: Readonly<Record<number, Growing3D>> = NO_GROWING) {
  return {
    // (of each stack of drawings, the record it shows: the canvas works on
    // that, the whole kept beside it for what keeps the document - utils/stacks)
    model: shownModel(doc.model, recordsShown),
    fullModel: doc.model,
    arrows: doc.arrows,
    pluses: doc.pluses ?? [],
    relations: doc.relations ?? NO_RELATIONS,
    structureMaps: doc.structureMaps ?? NO_STRUCTURE_MAPS,
    aromaticEnabled: doc.aromaticEnabled,
    aromaticRings: doc.aromaticRings,
    ringFills: doc.ringFills ?? NO_FILLS,
    nextId: doc.nextId,
    nextArrowId: doc.nextArrowId,
    nextPlusId: doc.nextPlusId ?? 1,
    captions: doc.captions ?? NO_CAPTIONS,
    nextCaptionId: doc.nextCaptionId ?? 1,
    // (each in the look a talk switched it to, while it is given)
    // (and with what a search going on has brought so far: the view's, until it ends)
    molecules3d: withGrowth(withLooks(doc.molecules3d ?? [], talkLooks), growing),
    sets: doc.sets ?? NO_SETS,
    steps: doc.steps ?? NO_STEPS,
    wires: doc.wires ?? NO_WIRES,
    docStyle: doc.style,
    // (a document made before workspaces carried them: Meno's own)
    docStyle3d: doc.style3d ?? DEFAULT_WORKSPACE_3D,
    pageId: doc.pageId,
    texts: doc.texts ?? NO_TEXTS,
    textsLost: doc.textsLost ?? NO_LOST_TEXTS,
    pdfs: doc.pdfs ?? NO_PDFS,
    pictures: doc.pictures ?? NO_PICTURES,
    slides: doc.slides ?? NO_SLIDES,
    shapes: doc.shapes ?? NO_SHAPES,
    inks: doc.inks ?? NO_INKS,
    cycles: doc.cycles ?? NO_CYCLES,
    conversations: doc.conversations ?? NO_CONVERSATIONS,
  };
}

/** The sets, steps and wires selected, kept to those the document still has. */
function flowHeld(sel: SelFlow, sets: readonly WorkflowSet[], steps: readonly WorkflowStep[], wires: readonly { id: number }[]): SelFlow {
  if (!sel.sets.size && !sel.steps.size && !sel.wires?.size) return sel;
  const setIds = new Set(sets.map((b) => b.id));
  const stepIds = new Set(steps.map((s) => s.id));
  const wireIds = new Set(wires.map((w) => w.id));
  if ([...sel.sets].every((id) => setIds.has(id)) && [...sel.steps].every((id) => stepIds.has(id)) && [...(sel.wires ?? [])].every((id) => wireIds.has(id))) return sel;
  return { sets: new Set([...sel.sets].filter((id) => setIds.has(id))), steps: new Set([...sel.steps].filter((id) => stepIds.has(id))), wires: new Set([...(sel.wires ?? [])].filter((id) => wireIds.has(id))) };
}

/** A drawing as its marks are looked for in it. */
type Marked = { atoms: readonly { id: number; sgroups?: readonly { id: number }[] }[]; bonds: readonly { id: number }[] };

/** Whether what a mark is of - an atom, a bond, a repeat unit in brackets - is still in the drawing. */
function markThere(of: MarkOf, model: Marked): boolean {
  if ("unit" in of) return model.atoms.some((a) => a.sgroups?.some((g) => g.id === of.unit));
  return "bond" in of ? model.bonds.some((b) => b.id === of.bond) : model.atoms.some((a) => a.id === of.atom);
}

/** The marks selected, kept to those whose atom, bond or unit the drawing still has (utils/markPlaces `markOfKey`). */
function marksHeld(sel: Set<string>, model: Marked): Set<string> {
  if (!sel.size) return sel;
  const there = (key: string) => {
    const of = markOfKey(key);
    return !!of && markThere(of, model);
  };
  return [...sel].every(there) ? sel : new Set([...sel].filter(there));
}

const NO_TEXTS: WorkspaceText[] = [];
const NO_LOST_TEXTS: LostText[] = [];
const NO_PDFS: PdfItem[] = [];
const NO_PICTURES: PictureItem[] = [];
const NO_SLIDES: Slide[] = [];
const NO_SHAPES: Shape[] = [];
const NO_INKS: Ink[] = [];
const NO_CYCLES: Cycle[] = [];
const NO_CONVERSATIONS: Conversation[] = [];

/** The pictures selected, kept to those the document still has. */
function picturesHeld(sel: Set<number>, pictures: readonly { id: number }[]): Set<number> {
  if (!sel.size) return sel;
  const ids = new Set(pictures.map((p) => p.id));
  return [...sel].every((id) => ids.has(id)) ? sel : new Set([...sel].filter((id) => ids.has(id)));
}

/** What is selected, kind by kind, kept to what is still on the page; the atoms and bonds, and the molecules in 3D, are kept apart. */
function selectedHeld(prev: SelectionHeld, now: ReturnType<typeof mirrorOf>) {
  return {
    selFlow: flowHeld(prev.selFlow, now.sets, now.steps, now.wires),
    // (the arrows on the atoms and the marks selected, kept to those still there)
    selPushes: picturesHeld(prev.selPushes, now.relations),
    selMarks: marksHeld(prev.selMarks, now.model),
    selPictures: picturesHeld(prev.selPictures, now.pictures),
    selPdfs: picturesHeld(prev.selPdfs, now.pdfs),
    // (a page selected kept while its PDF lies spread with it - gathered, made an icon or taken away, let go)
    selPdfPage: pdfPageHeld(prev.selPdfPage, now.pdfs),
    selCaptions: picturesHeld(prev.selCaptions, now.captions ?? []),
    selSlides: picturesHeld(prev.selSlides, now.slides),
    selShapes: picturesHeld(prev.selShapes, now.shapes),
    selCycles: picturesHeld(prev.selCycles, now.cycles),
    // (conversations selected kept to those still on the page with a card: one made of the whole page has none)
    selConversations: picturesHeld(prev.selConversations, now.conversations.filter(selectable)),
    selArrows: picturesHeld(prev.selArrows, now.arrows),
    selPluses: picturesHeld(prev.selPluses, now.pluses ?? []),
    selInks: picturesHeld(prev.selInks, now.inks),
    // (sheets selected kept to those still on the page)
    selTexts: picturesHeld(prev.selTexts, (now.texts ?? []).filter((t) => t.at)),
  };
}

/** `held`, of the PDF `held.id`: null once that PDF is gone. */
const ofPdfThere = <T extends { id: number }>(held: T | null, pdfs: readonly { id: number }[]): T | null => (held && pdfs.some((p) => p.id === held.id) ? held : null);

/** What is asked about before it is deleted, kept to what is still on the page: gone, it is asked about no more, and what comes by its id is another thing. */
function askHeld(ask: EditorState["askDelete"], now: ReturnType<typeof mirrorOf>): EditorState["askDelete"] {
  if (!ask) return null;
  const { sets, steps } = flowHeld({ sets: new Set(ask.sets), steps: new Set(ask.steps) }, now.sets, now.steps, now.wires);
  if (!sets.size && !steps.size) return null;
  const was = ask.selected;
  return {
    sets: [...sets],
    steps: [...steps],
    ...(was ? { selected: { ...was, ...selectedHeld(was, now), sel: drawingHeld(was.sel, now.model), sel3d: picturesHeld(was.sel3d, now.molecules3d ?? []) } } : {}),
  };
}
const NO_CAPTIONS: Caption[] = [];
const NO_RELATIONS: readonly Relation[] = [];
const NO_STRUCTURE_MAPS: StructureMap[] = [];
const NO_FILLS: RingFills = {};
const NO_SETS: WorkflowSet[] = [];
const NO_STEPS: WorkflowStep[] = [];
const NO_WIRES: Wire[] = [];
const NO_RECORDS: Record<number, number> = {};
const NO_LOOKS: Readonly<Record<number, Look>> = {};
const NO_GROWING: Readonly<Record<number, Growing3D>> = {};

/** The searches going on whose molecules are still there as they began (`growing3d`): the rest let go - a molecule taken away, made again, or its atoms edited - the same object where none is. */
function growingHeld(growing: Readonly<Record<number, Growing3D>>, molecules: readonly { id: number; atoms: unknown; frames?: unknown }[]): Readonly<Record<number, Growing3D>> {
  const ids = Object.keys(growing).map(Number);
  if (!ids.length) return growing;
  const byId = new Map(molecules.map((m) => [m.id, m]));
  const kept = ids.filter((id) => byId.get(id)?.atoms === growing[id].base.atoms && byId.get(id)?.frames === growing[id].base.frames);
  return kept.length === ids.length ? growing : kept.length ? Object.fromEntries(kept.map((id) => [id, growing[id]])) : NO_GROWING;
}

/**
 * Mirrors the document into the store and keeps doing so. Returns the
 * unsubscribe, so a canvas that goes away stops listening - and one that comes
 * back (React StrictMode remounts it in dev) subscribes again and catches up
 * on whatever changed meanwhile.
 */
/**
 * What is under the pointer, kept while it is still on the page. An undo or
 * a redo can take away what the pointer rests on, and as the pointer has not
 * moved nothing else says so: its light would stay where it was, and a key
 * - a letter, Delete - act on what is gone.
 */
/** Whether the set a wire comes out of is still in the workflow. */
function wireEndThere(end: WireEnd, sets: readonly { id: number }[]): boolean {
  return sets.some((b) => b.id === end.set);
}

function hoversHeld(prev: EditorState, now: ReturnType<typeof mirrorOf>, travelled: boolean) {
  // (gone back or forward to - an undo, a redo - what was under the pointer
  // may have moved from under it: the pointer has not, and a key - Delete,
  // a letter - acted on an atom across the page. What has changed is let
  // go, to be lit again as the pointer next moves.)
  const changed = <T extends { id: number }>(id: number, before: readonly T[], there: readonly T[]) =>
    travelled && before.find((x) => x.id === id) !== there.find((x) => x.id === id);
  const kept = <T extends { id: number }>(id: number | null, there: readonly T[], before: readonly T[] = there) =>
    id != null && (!there.some((x) => x.id === id) || changed(id, before, there)) ? null : id;
  const { atoms, bonds } = now.model;
  const placeOf = (list: readonly { id: number; x: number; y: number }[], id: number) => list.find((a) => a.id === id);
  const moved = (id: number) => {
    const [p, q] = [placeOf(prev.model.atoms, id), placeOf(atoms, id)];
    return travelled && (!p || !q || p.x !== q.x || p.y !== q.y);
  };
  const hb = prev.hovered.bondId != null ? bonds.find((b) => b.id === prev.hovered.bondId) : undefined;
  const atom = prev.hovered.atomId != null && (!atoms.some((a) => a.id === prev.hovered.atomId) || moved(prev.hovered.atomId));
  const bond = prev.hovered.bondId != null && (!hb || moved(hb.a) || moved(hb.b));
  const molecule = (id: number) => now.molecules3d.find((m) => m.id === id);
  const overArrow = kept(prev.hoveredArrow, now.arrows, prev.arrows);
  const overWords = kept(prev.hoveredCaption, now.captions, prev.captions);
  const branchesOf = (list: readonly Arrow[], id: number) => list.find((a) => a.id === id)?.branches?.length ?? 0;
  const { hovered3d: m3d, hoveredAtom3d: a3d, hoveredMeasure3d: q3d, hoveredMark: mark } = prev;
  return {
    hovered: atom || bond ? { atomId: atom ? null : prev.hovered.atomId, bondId: bond ? null : prev.hovered.bondId } : prev.hovered,
    hoveredPush: kept(prev.hoveredPush, now.relations, prev.relations),
    hoveredArrow: overArrow,
    // (of one with as many heads as it had)
    hoveredHead: overArrow != null && branchesOf(now.arrows, overArrow) === branchesOf(prev.arrows, overArrow) ? prev.hoveredHead : null,
    clickedHead: prev.clickedHead && branchesOf(now.arrows, prev.clickedHead.arrow) === branchesOf(prev.arrows, prev.clickedHead.arrow) ? prev.clickedHead : null,
    hoveredPlus: kept(prev.hoveredPlus, now.pluses, prev.pluses),
    hoveredCaption: overWords,
    // (while its words read as they did, its letters in the same places)
    hoveredNumber: overWords != null && prev.hoveredNumber?.caption === overWords ? numberThere(prev.hoveredNumber, now.captions) : null,
    hoveredPdf: kept(prev.hoveredPdf, now.pdfs, prev.pdfs),
    hoveredPicture: kept(prev.hoveredPicture, now.pictures, prev.pictures),
    hoveredSet: kept(prev.hoveredSet, now.sets),
    hoveredExit: kept(prev.hoveredExit, now.sets),
    hoveredStep: kept(prev.hoveredStep, now.steps),
    hoveredWire: kept(prev.hoveredWire, now.wires),
    hovered3d: m3d && !molecule(m3d.id) ? null : m3d,
    hoveredAtom3d: a3d && !((molecule(a3d.id)?.atoms.length ?? 0) > a3d.atom) ? null : a3d,
    hoveredMeasure3d: q3d && !molecule(q3d.id)?.measures?.some((x) => x.id === q3d.measure) ? null : q3d,
    hoveredMark: mark && !markThere(mark, now.model) ? null : mark,
  };
}

/**
 * The copy a value set on a result made, as the document now is: undone -
 * taken away by the undo of the step that made it - or put back by its
 * redo, and so made again; none once it, or the one it was made from, has
 * gone some other way.
 */
export function copiedHeld(c: EditorState["copied3d"], molecules: readonly { id: number }[], history: { redoDepth: number; redoLabel?: string }): EditorState["copied3d"] {
  if (!c) return c;
  if (!molecules.some((m) => m.id === c.from)) return null;
  const there = molecules.some((m) => m.id === c.copy);
  if (!there) return c.undone != null ? c : history.redoDepth > 0 && /^set /.test(history.redoLabel ?? "") ? { ...c, undone: performance.now() } : null;
  return c.undone != null ? { from: c.from, copy: c.copy, at: performance.now() } : c;
}

export function connectStoreToDocument(
  store: EditorStore,
  doc: DocumentStore<WorkspaceDocument>,
): () => void {
  let was = doc.getState();
  const follow = selectionFollowed();
  const sync = () => {
    // (steps of slides an edit left without what they showed, as nothing stands for it: said once, as nothing on the page shows it - presenting/slideSteps `putInPlace`)
    const lost = doc.lastChange() === "edit" ? stepsLost(doc.getState(), was) : 0;
    store.setState((prev) => {
      const now = doc.getState();
      // (a search going on whose molecule is gone - an undo took it away, it was made again - let go: its search ends)
      const growing = growingHeld(prev.growing3d, now.molecules3d ?? []);
      const mirrored = { ...mirrorOf(now, prev.recordsShown, prev.talkLooks, growing), growing3d: growing };
      // (a turn of several as one body undone or redone: their turns too)
      const turns = turnsAcross(doc, was, now);
      // (a step that changed the frame shown with it - frames taken as conformers, molecules joined - undone or redone: the frames too)
      const frames = framesAcross(doc, was, now);
      was = now;
      // (a structure taken off the page - by a deletion, a cut, an undo, a conversation - leaves eased: kept, as it was, for the drawing to shrink; not where a file is opened)
      const change = doc.lastChange();
      // (and one an undo or a redo brought back comes into view, as a put-down does; so does what an edit brings by itself - a step's results, a PDF's compounds)
      const through = change === "travel" || (change !== "reset" && bringingNow());
      const at = performance.now();
      const left = change === "edit" || through ? leftNow(prev.leaving, prev.model, mirrored.model, at, prev.appeared, prev.sel, through) : prev.leaving;
      const ringed = ringsLeft(left, prev.leaving, { circles: prev.aromaticRings, fills: prev.ringFills }, { circles: mirrored.aromaticRings, fills: mirrored.ringFills });
      const related = left === prev.leaving ? left : relationsLeft(ringed, prev.leaving, prev.relations, mirrored.relations, () => new Map(prev.model.bonds.map((b) => [b.id, b])));
      const bracketed = bracketsLeft(related, prev.leaving, prev, mirrored.shapes);
      const leaving = captionsLeft(plusesLeft(arrowsLeft(bracketed, prev.leaving, prev.arrows, mirrored.arrows), prev.leaving, prev.pluses, mirrored.pluses), prev.leaving, prev.captions, mirrored.captions);
      const appeared = through ? returnedNow(prev.appeared, prev.model, mirrored.model, at) : prev.appeared;
      // (what came with a structure, coming into view as it does; nothing of a file opened)
      const brought = change === "reset" ? NONE_BROUGHT : bracketsBrought(broughtWith(prev.brought, prev, mirrored), prev, mirrored);
      // (the slides a talk is given from, by their place in it: print frames not among them)
      const talkSlides = talkOf(mirrored.slides).length;
      const held = {
        leaving,
        ...(change === "reset" ? { pageKey: crypto.randomUUID() } : {}),
        ...(appeared !== prev.appeared ? { appeared } : {}),
        ...(brought !== prev.brought ? { brought } : {}),
        ...heldOf(prev, mirrored.molecules3d, mirrored.sets),
        // (a structure selected whole is so still, with what an edit, an undo or a redo - the person's or a conversation's - draws on it; not where a file is opened)
        sel: follow(prev.model, prev.sel, mirrored.model, change === "edit" || change === "travel"),
        selAnchor: prev.selAnchor != null && !mirrored.model.atoms.some((a) => a.id === prev.selAnchor) ? null : prev.selAnchor,
        ...hoversHeld(prev, mirrored, doc.travelled()),
        // (a bond or a chain being drawn out of an atom, or an atom being dragged, that an undo
        // took away: let go - drawn on, it was a bond from nowhere, its new atom a lone CH4)
        extend: prev.extend.active && prev.extend.atomId != null && !mirrored.model.atoms.some((a) => a.id === prev.extend.atomId) ? noStroke : prev.extend,
        moveDrag:
          prev.moveDrag.active &&
          (!mirrored.model.atoms.some((a) => a.id === prev.moveDrag.atomId) ||
            (prev.moveDrag.bond != null && !mirrored.model.bonds.some((b) => b.id === prev.moveDrag.bond!.id)))
            ? noMoveDrag
            : prev.moveDrag,
        ...selectedHeld(prev, mirrored),
        // (words or a box selected in a PDF, and what was picked in it: gone with the PDF, whichever way it goes - an undo brings the PDF back with nothing selected in it)
        pdfSel: ofPdfThere(prev.pdfSel, mirrored.pdfs),
        pdfBox: ofPdfThere(prev.pdfBox, mirrored.pdfs),
        pdfStructures: ofPdfThere(prev.pdfStructures, mirrored.pdfs),
        // (what is asked about before it is deleted: of that, what is still there - and none of a file opened in its place)
        askDelete: change === "reset" ? null : askHeld(prev.askDelete, mirrored),
        // (a step's options card, or a set chosen, an undo took away: shut - a redo
        // brought the card back, and a step pasted into the id it freed opened with it)
        openStep: prev.openStep != null && !mirrored.steps.some((x) => x.id === prev.openStep) ? null : prev.openStep,
        chosenSet: prev.chosenSet != null && !mirrored.sets.some((x) => x.id === prev.chosenSet) ? null : prev.chosenSet,
        // (Quick Add opened by a wire from a set or a step an undo took away: shut, its calculations being for nothing)
        quickAdd: prev.quickAdd?.wire && !wireEndThere(prev.quickAdd.wire, mirrored.sets) ? null : prev.quickAdd,
        hoveredCycle: prev.hoveredCycle != null && !mirrored.cycles.some((c) => c.id === prev.hoveredCycle) ? null : prev.hoveredCycle,
        hoveredConversation: prev.hoveredConversation != null && !mirrored.conversations.some((c) => c.id === prev.hoveredConversation) ? null : prev.hoveredConversation,
        conversationShown: prev.conversationShown != null && !mirrored.conversations.some((c) => c.id === prev.conversationShown) ? null : prev.conversationShown,
        hoveredInk: prev.hoveredInk != null && !mirrored.inks.some((k) => k.id === prev.hoveredInk) ? null : prev.hoveredInk,
        copied3d: copiedHeld(prev.copied3d, mirrored.molecules3d, doc.history()),
        hoveredShape: prev.hoveredShape != null && !mirrored.shapes.some((s) => s.id === prev.hoveredShape) ? null : prev.hoveredShape,
        hoveredSlide: prev.hoveredSlide != null && !mirrored.slides.some((s) => s.id === prev.hoveredSlide) ? null : prev.hoveredSlide,
        // (a talk given from slides an undo took away: ended; from fewer, at the last there is)
        presenting: !prev.presenting || !talkSlides ? null : prev.presenting.at < talkSlides ? prev.presenting : { at: talkSlides - 1 },
        // (the sheet under the pointer, if it still is on the page)
        hoveredText: prev.hoveredText != null && !(mirrored.texts ?? []).some((t) => t.id === prev.hoveredText && t.at) ? null : prev.hoveredText,
      };
      if (turns) {
        const turns3d = { ...(held.turns3d ?? prev.turns3d) };
        for (const [id, t] of Object.entries(turns)) {
          if (t) turns3d[Number(id)] = t;
          else delete turns3d[Number(id)];
        }
        held.turns3d = turns3d;
      }
      if (frames) {
        const frames3d = { ...(held.frames3d ?? prev.frames3d) };
        for (const [id, f] of Object.entries(frames)) {
          if (f) frames3d[Number(id)] = f;
          else delete frames3d[Number(id)];
        }
        held.frames3d = frames3d;
      }
      // (the text or the PDF its column shows, as they come and go: utils/texts)
      // (one that could not be read among them, shown as what it is: TextColumn)
      const texts = shownText(columnOf(prev.texts, prev.textsLost), columnOf(mirrored.texts, mirrored.textsLost), prev.textShown);
      const pdf = shownPdf(prev.pdfs, mirrored.pdfs, prev.pdfShown, texts);
      // (and the sets read as tables, of those still there holding their own - one shown giving way to a text or a PDF come)
      const page = { ...prev, ...mirrored };
      // (a PDF's compounds filling kept, empty while its first pages are read: utils/compoundFills)
      const stillRead = prev.setsRead.filter((id) => (mirrored.sets ?? []).some((b) => b.id === id && (readAsTable(page, b) || isFilling(doc, id))));
      const setsRead = stillRead.length === prev.setsRead.length ? prev.setsRead : stillRead;
      const setTableShown =
        texts.open || pdf.open || prev.setTableShown == null ? null : setsRead.includes(prev.setTableShown) ? prev.setTableShown : (setsRead[setsRead.length - 1] ?? null);
      // (a conversation read there, while it is on the page: the column stays open on it - a text or a PDF come gives way to it no more than a table)
      const talk = held.conversationShown ?? null;
      // (and the list of the slides' steps, until a text or a PDF comes: a slide taken away leaves it open)
      const stepListShown = prev.stepListShown && !texts.open && !pdf.open;
      const textsOpen = (texts.shown != null || pdf.shown != null || setTableShown != null || talk != null || stepListShown) && (texts.open ?? pdf.open ?? prev.textsOpen);
      // (the last of what it shows shut, the column shuts, and no longer fills the workspace: what is read next opens beside the canvas)
      return { ...prev, ...mirrored, ...held, textShown: texts.shown, pdfShown: pdf.shown, setsRead, setTableShown, stepListShown, textsOpen, columnFilled: prev.columnFilled && textsOpen };
    });
    if (lost) sayOfWorkspace({ id: "slide-steps-lost", ...stepsLostSaid(lost) }, undefined, doc);
  };
  sync();
  return doc.subscribe(sync);
}

/**
 * A copy of `doc`'s page that a conversation's change is tried on before it is made (conversation/turn `Trial`): the document forked -
 * made as it was, its present state, none of its history - and a store of its own over it, whose calls are the page's own calls, its molecules in 3D shown as `view` shows them.
 * Nothing done to it reaches `doc`, its history or its store; what the calls would say - a notice - goes unshown, and what only the model
 * would read of it is not worked out, while it is tried (../../../tried); its store's only tie to the copy is let go of once tried. The calls set no timer and add no listener.
 */
function trialOf(doc: DocumentStore<WorkspaceDocument>, view: View3D): Trial {
  const copy = doc.fork();
  const store = createEditorStore(copy);
  const done = connectStoreToDocument(store, copy);
  // (its molecules in 3D shown as the page shows them - turned, at the frame shown - for what is worked out from them: a value set in the frame shown)
  store.setState({ turns3d: view.turns3d, frames3d: view.frames3d });
  return { page: copy.getState, calls: store.getState(), run: tried, done };
}

/**
 * What the column shows as the canvas is made: known with the store, before the page is first drawn. Found only as the store is joined
 * to its document (`connectStoreToDocument`), which is after that, a PDF came to a column not there yet: the canvas was seen, and the
 * column slid in over it.
 */
function columnAsMade(doc: DocumentStore<WorkspaceDocument>): Pick<EditorState, "textShown" | "pdfShown" | "textsOpen"> {
  const { texts, pdfs = [] } = doc.getState();
  const textShown = (texts ?? []).filter((t) => t.reading !== false).slice(-1)[0]?.id ?? null;
  return { textShown, pdfShown: shownPdf(pdfs, pdfs, null, { shown: textShown }).shown, textsOpen: textShown != null || opensReadingFilled(doc) };
}

export function createEditorStore(
  doc: DocumentStore<WorkspaceDocument>,
): EditorStore {
  // (one selection on the page, whatever changes it: ./oneSelection; and structures laid on each other standing as one: ./superposedAsOne)
  // (and what opens the column done once it is there: ./columnOpened)
  const store: EditorStore = create<EditorState>()(superposedAsOne(oneSelection((set, get) => onceColumnThere({
    // Document state, mirrored. Never written directly: the slices edit the
    // document and the subscription below brings the change back here.
    ...mirrorOf(doc.getState(), NO_RECORDS),
    // (a canvas opened for a text shows it, and one made for a document opened from outside Meno, that one: read in the column, which fills the workspace)
    ...columnAsMade(doc),
    cover: 0,
    shownMarks: null,
    columnWidth: COLUMN_WIDTH,
    columnFilled: opensReadingFilled(doc),
    pdfColumnWidth: null,
    setsRead: [],
    setTableShown: null,
    litPdf: null,
    pdfFlight: null,
    pdfSel: null,
    pdfFind: null,
    textFind: null,
    menuAsk: null,
    exportAsk: null,
    pdfFlash: null,
    pdfWords: null,
    pdfBox: null,
    pdfStructureLit: null,
    pdfLens: null,
    pdfStructures: null,
    pdfStructureFlight: null,
    configurationNotes: [],
    hoveredText: null,
    selTexts: new Set<number>(),
    selPdfs: new Set<number>(),
    selPdfPage: null,
    textFlight: null,
    textToWrite: null,
    pdfPicture: null,

    // Ephemeral view state: hover, gestures, camera requests, edit buffers.
    sel: { atoms: new Set<number>(), bonds: new Set<number>() },
    selAnchor: null,
    boxSelect: { active: false, kind: "box", points: [] },
    hovered: { atomId: null, bondId: null },
    hovered3d: null,
    hoveredAtom3d: null,
    figureLit: null,
    turns3d: {},
    rising3d: {},
    overlay3d: {},
    overlayByShare3d: {},
    lists3d: {},
    frames3d: {},
    lowerFound3d: {},
    following3d: {},
    inHand3d: [],
    stacksShown: {},
    stacksWhole: null,
    heldShown: {},
    recordsShown: NO_RECORDS,
    talkLooks: NO_LOOKS,
    growing3d: NO_GROWING,
    recordSwaps: {},
    sel3d: new Set<number>(),
    selFlow: { sets: new Set<number>(), steps: new Set<number>(), wires: new Set<number>() },
    selPushes: new Set<number>(),
    selMarks: new Set<string>(),
    chosen3d: null,
    pressed3d: null,
    hoveredMeasure3d: null,
    measureEdit3d: null,
    copied3d: null,
    hoveredArrow: null,
    hoveredHead: null,
    clickedHead: null,
    hoveredPush: null,
    hoveredPushGrip: null,
    pushDraw: null,
    hoveredPlus: null,
    hoveredCaption: null,
    hoveredNumber: null,
    writtenNumbers: [],
    offeredNumbers: [],
    hoveredPdf: null,
    hoveredPicture: null,
    picturesLaid: new Set<number>(),
    renderFrames: [],
    selPictures: new Set<number>(),
    selCaptions: new Set<number>(),
    selSlides: new Set<number>(),
    hoveredSlide: null,
    selShapes: new Set<number>(),
    selCycles: new Set<number>(),
    hoveredCycle: null,
    selConversations: new Set<number>(),
    hoveredConversation: null,
    conversationShown: null,
    stepListShown: false,
    slideSeen: null,
    morphFrom: null,
    talking: {},
    asked: null,
    selArrows: new Set<number>(),
    selPluses: new Set<number>(),
    hoveredShape: null,
    shapeDraft: null,
    bracketTyping: null,
    selLetGo: null,
    orbitalDraft: null,
    tableDraft: null,
    selInks: new Set<number>(),
    hoveredInk: null,
    inkMode: null,
    inkDraft: null,
    talkInk: [],
    arrowDraft: null,
    presenting: null,
    pageKey: crypto.randomUUID(),
    guides: null,
    setGuides: (guides: EditorState["guides"]) => set({ guides }),
    hoveredMark: null,
    captionEdit: null,
    captionLeft: null,
    wordsWriting: null,
    quickAdd: null,
    hoveredSet: null,
    hoveredExit: null,
    chosenSet: null,
    hoveredStep: null,
    hoveredWire: null,
    openStep: null,
    choosingAtoms: null,
    wireDrag: null,
    wireRefused: null,
    workflowMenu: null,
    chipOver: null,
    askDelete: null,
    askUndo: null,
    hoverPulse: { id: null, nonce: 0, until: 0 },
    atomPulse: { id: null, nonce: 0 },
    pressHold: null,
    fitNonce: 0,
    fitKept: null,
    fitByHand: null,
    openedFit: null,
    appeared: {},
    brought: NONE_BROUGHT,
    leaving: [],
    showRequest: null,
    panRequest: null,
    autoFitSuspended: false,
    labelEdit: { active: false, atomId: null, value: "" },
    labelLeft: null,
    labelKept: null,
    labelEnd: null,
    clickShade: null,
    clickBond: null,
    moveDrag: {
      active: false,
      atomId: null,
      pointer: null,
      mode: "snap",
      preview: null,
    },
    extend: { active: false, atomId: null, pointer: null, mode: "snap" },
    panHold: { active: false, pointerId: null },
    suppressDblClickUntil: 0,
    savedPath: null,
    jobsSaved: new Map(),
    leftOnOpen: null,
    openedName: null,

    ...createModelSlice(doc, set, get),
    ...createSelectionSlice(set),
    ...createHoverSlice(set),
    ...createUiSlice(doc, set, get),
    ...createInteractionSlice(set, get),
    ...createMolecules3dSlice(doc, set, get),
    ...createTextsSlice(doc, set, get),
    ...createCaptionsSlice(doc, set),
    ...createPdfsSlice(doc, set, get),
    ...createPicturesSlice(doc, set),
    ...createWorkflowSlice(doc, set, get, () => store),
    ...createSlidesSlice(doc, set, get, () => store),
    ...createShapesSlice(doc, set),
    ...createCyclesSlice(doc, set),
    ...createConversationsSlice(doc, set, get, trialOf),
    ...createInksSlice(doc, set),
    ...createRecordsSlice(doc, set, get),
  }, () => store))));

  return store;
}

/**
 * Each document's store, kept with the document: a canvas made again after
 * something failed - itself, its tab or the window (docs/ARCHITECTURE.md,
 * *When a part fails*) - takes up where it was, with the molecules in 3D
 * turned as they were, the column as it was and Save writing where it wrote.
 */
const storesOf = new WeakMap<DocumentStore<WorkspaceDocument>, EditorStore>();

/** The store a document is drawn from: made the first time it is asked for, the same one from then on. */
export function storeOf(doc: DocumentStore<WorkspaceDocument>): EditorStore {
  let store = storesOf.get(doc);
  if (!store) {
    store = createEditorStore(doc);
    storesOf.set(doc, store);
    docsOf.set(store, doc);
    drawnFrom(store, doc);
  }
  return store;
}

const docsOf = new WeakMap<EditorStore, DocumentStore<WorkspaceDocument>>();
/** The document a store was made for (`storeOf`): none for a store made otherwise. */
export const documentOf = (store: EditorStore): DocumentStore<WorkspaceDocument> | undefined => docsOf.get(store);

/** The store a document is drawn from, where one has been made: none for a document never drawn. */
export const madeStoreOf = (doc: DocumentStore<WorkspaceDocument>): EditorStore | undefined => storesOf.get(doc);

/** The stores that have taken what their canvas was opened with (hooks/useStructureEvents). */
const openedStores = new WeakSet<EditorStore>();

/**
 * Whether what a canvas was opened with - a file, a workspace - is still to
 * be taken into its store: true the first time it is asked, and never
 * again, however often the canvas is made; taken twice, the file would
 * stand in for everything done since.
 */
export function takeOpening(store: EditorStore): boolean {
  if (openedStores.has(store)) return false;
  openedStores.add(store);
  return true;
}

/** What a canvas was opened with, being taken into its store: settled once it is in, or has failed (hooks/useStructureEvents). */
const openings = new WeakMap<EditorStore, Promise<unknown>>();
export const holdOpening = (store: EditorStore, taking: Promise<unknown>): void => void openings.set(store, taking);
export const openingOf = (store: EditorStore): Promise<unknown> | undefined => openings.get(store);

const EditorStoreContext = createContext<EditorStore | null>(null);

export function EditorProvider({
  tabId,
  document,
  children,
}: {
  tabId: string;
  /**
   * The tab's document. Canvases outside the tab shell - the workflow
   * editor's sketch node - get one of their own, so they keep working.
   */
  document?: DocumentStore<WorkspaceDocument>;
  children: ReactNode;
}) {
  const doc = useMemo(
    () => document ?? createWorkspaceDocument(undefined, useAppSettings.getState().drawingStyle, workspace3dOf(useAppSettings.getState().style3d), extentIn),
    // A different tab identity means a different canvas, so a canvas without a
    // document of its own gets a fresh one rather than keeping the old tab's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [document, tabId],
  );
  // One store per document (`storeOf`), not per tabId: an id is not bound to
  // be unique (a canvas embedded in another view may share one with
  // another), and a provider made again for the same document - its canvas
  // reloaded after it failed - finds the store as it was.
  // The document and its store know the page they stand on (ui/page), for
  // what acts for them outside React.
  const page = usePage();
  const store = useMemo(() => {
    const made = storeOf(doc);
    standsOn(doc, page);
    standsOn(made, page);
    return made;
  }, [doc, page]);
  // (edited, or looked at: said to the store and the document before anything reaches them - ./lookedAt)
  const use = usePageUse();
  useLayoutEffect(() => putToUse(store, doc, use), [store, doc, use]);
  useEffect(() => connectStoreToDocument(store, doc), [store, doc]);
  return (
    <EditorStoreContext.Provider value={store}>
      {children}
    </EditorStoreContext.Provider>
  );
}

export function useEditorStore(): EditorStore {
  const store = useContext(EditorStoreContext);
  if (!store)
    throw new Error("useEditorStore must be used within EditorProvider");
  return store;
}

/** The store of the workspace drawn in, where there is one: none for a molecule drawn alone - Settings' 3D preview and its style cards. */
export function useEditorStoreIfAny(): EditorStore | null {
  return useContext(EditorStoreContext);
}

export function useEditor<T = EditorState>(
  selector?: (s: EditorState) => T,
): T {
  const store = useEditorStore();
  // NOTE: this is a bound store hook; call it directly
  // When no selector is provided, return the entire state
  return (store as unknown as (sel?: (s: EditorState) => T) => T)(
    selector ?? ((s: EditorState) => s as unknown as T),
  );
}
