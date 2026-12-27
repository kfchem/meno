/**
 * The 2D editor's document: what a workspace tab actually contains, and what
 * undo, redo and (later) saving act on. Everything here is pure - the store
 * calls these through `document.edit()` so each gesture becomes one step.
 *
 * What is deliberately *not* here: hover, drag previews, the camera, the label
 * edit buffer, fit requests. Those belong to the view (see store/).
 */
import { numbersWith, type AtomNumberKind, type AtomNumbersShown } from "./utils/atomNumbers";
import { groupsHolding, kindToShow, numbersSettled, type NumberGroup } from "./utils/drawnNumbers";
import { createDocument, type DocumentStore } from "../../../lib/doc";
import { bondChem, chemistry, setAtLabel, setValenceOrder, takenByLine, type AtomChem, type SgroupMark } from "../../../lib/chem/molecule";
import { heldAsItLies, placedAbbreviation, placedStructure, standingBeside } from "../../../lib/chem/abbreviationPlace";
import type { Layout2D } from "../../../lib/layout/engine";
import { isMetal } from "../../../lib/layout/perceive";
import { openAtLabel } from "../../../lib/chem/openAtLabel";
import { abbreviationStructure } from "../../../lib/chem/abbreviations";
import { elementBeside, ligandTyped } from "../../../lib/chem/labelOnBonds";
import type { GroupStructure } from "../../../lib/chem/ligands";
import { isElementSymbol } from "../../../lib/roles/molblock";
import { pairKept } from "../../../lib/chem/perception/lentBond";
import { chainRuns, chainsChanged, type ChainsChange } from "../../../lib/chem/biopolymer";
import { takesLabelPair } from "../../../lib/chem/molWriter";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { DEFAULT_STYLE_CHOICE, styleOf, type DrawingStyle, type StyleChoice } from "../../../lib/chem/style";
import { groupTurn, turnsHeld } from "./utils/expandPlace";
import { chainBefore, onInZigzag } from "./utils/zigzag";
import { onAnAtom, waysOut } from "./utils/ringBySize";
import { arrangementAs, arrangementMarked, arrangementSaid } from "./utils/arrangement";
import { labelsMarked } from "./chem/arrangementsMarked";
import { atomAs } from "./utils/atomAs";
import { doubtsOf, labelMarksKept } from "./utils/labelMarks";
import { besideInLine, H_KEPT, hKeptMark, inLineMark, onAnotherMark, UNWEDGED, unwedgedMark } from "./utils/layoutMarks";
import { bondAs, readMarks } from "./utils/readMarks";
import { mayBecome } from "./utils/dropMerge";
import { magnificationWithin } from "./utils/magnified";
import { formingKey, isForming } from "./utils/molecule3d";
import { magnifiedTo, oneMagnificationEach, structuresOf } from "../../../lib/chem/magnified2d";
import { DEFAULT_WORKSPACE_3D, type Workspace3D } from "../../../lib/chem/workspaceStyle3d";
import { branchable, pathLength, pointAlong, type ArrowForm, type ArrowLook } from "../../../lib/chem/reactionArrow";
import { arrowPoints, betweenStructures, reactionMeant } from "../../../lib/chem/reactionScheme";
import { arrowLines, headAdded, headLines, headRemoved, headRoom, headsOf, laid, straightened, wordsHead, wordsLines } from "../../../lib/chem/arrowBranches";
import { headSides, mapAtoms, mapMarks, mapShows, mapStanding } from "./chem/atomMap";
import { schemeWalks, type MapNumbers } from "./chem/schemeNumbers";
import { molecules3dOf, numbers3d, pageMaps, pageSchemes, sameMap, schemeOfMap, sideMolecules, type MapKey, type PageMap, type PageMapAt, type StructureMap } from "./chem/structureMaps";
import { freshJoined, joinedStructures, joinsSettled, separatedStructures } from "./utils/joinedParts";
import { besideOn, renumbered, type NamedBeside } from "./utils/renumbered";
import type { Numbers } from "../../../utils/renumbered";
import { alkenesKept, etaHeld, valencesKept } from "./chem/eta";
import { wedgesHeld } from "./chem/drawing";
import { bondWordsHeld } from "./chem/bondWord";
import { heldBesideKept, heldMoved, heldSaying, heldWaysKept, inLineSettled, openWhereInLine, saySame } from "./chem/heldGroup";
import { labelsOutward, linkersKept } from "./chem/labelOutward";
import { pickedSidesTurned } from "./chem/pickedSides";
import { crossingsHeld, gapsLaid, movingNow, orderedCrossing, withMarks, type LaidGaps } from "./chem/crossings";
import { labelSidesKept } from "./utils/labelSide";
import { newOnTop } from "./utils/newOnTop";
import { flatKeptLetGo } from "./utils/flatMemory";
import { carriedByArms } from "./utils/arrowArms";
import { arrowsAsLaid, wordsAsLaid } from "./utils/arrowWords";
import { laidByItself, standsWritten, withWordsLaidAgain, withWordsStanding } from "./utils/wordsStand";
import { editorLayoutOptions } from "./layoutOptions";
import { byItsAtoms, nextStepId, putInPlace, slideOpened, slideStepsSettled, withoutDrawing } from "./presenting/slideSteps";
import { talkOf } from "./presenting/printFrames";
import { columnsSettled } from "./presenting/columnFrame";
import type { Arrow, ArrowAtomMap, ArrowFormPatch, Atom, Bond, Caption, CaptionBranch, CarriedList, Drawn, Look3D, MarkAt, Model, Molecule3D, PdfItem, PictureItem, PictureToAdd, Plus, Relation, RingFills, CaptionPatch, Ink, InkLook, Shape, ShapePatch, Slide, SlideNaming, TextOf, Thing, Wire, WorkflowSet, WorkflowStep, WorkspaceText, LostText, Turn3D, PaperNumber } from "./store/types";
import { sha256Hex } from "../../../lib/binary/sha256";
import { circlesOf, ringsRenumbered, ringThere } from "./utils/rings";
import { freshRecordsId, freshStackId, settledRecords, unmarked } from "./utils/stacks";
import { byItself, movedAsOne, separated, superposedAnew, superposedOn, superpositionsSettled, toldApartBy } from "./utils/superposition3d";
import type { Superposition } from "../../../lib/chem/superpose";
import { ARROW_CLEAR, inArrowReach, onArrowMiddle, wordsSet, type WordsMark } from "../../../lib/chem/captions";
import { labelSetOf, type LabelWeight } from "../../../lib/chem/layout2d";
import { isBox, isFilled, moved as shapeMoved } from "../../../lib/chem/shapes";
import { GAP_MOST, sameBranch, type Cycle, type CycleBranch } from "../../../lib/chem/cycle";
import type { InkStroke } from "../../../lib/chem/ink";
import type { LabelSide } from "../../../lib/layout/names";
import { ICON_NAME_WIDTH, pdfRoom, POINT, scaleOf } from "../../../lib/pdf/layout";
import { withTheirHydrogens } from "./utils/selection";
import { withDoubleHydrogens } from "./configuration/doubleHydrogens";
import { sheetOf, sheetRoom } from "./utils/textSheets";
import { mentionsSettled } from "./utils/mentions";
import { tiedCaptionsSettled } from "./utils/tiedCaptions";
import { bracketsSettled, unitRound } from "./utils/bracketsRound";
import { holdsUnit, isRepeated, unitsOnto, withoutUnits } from "../../../lib/chem/repeatCount";
import { PICTURE_MEDIA, printedSize } from "../../../lib/picture/image";
import { readerLine, sameAtoms, type Found, type Unread } from "../../../lib/calc/read";
import { readResults } from "../../../lib/calc/results";
import { inMenosForm, type CalcInfo } from "../../../lib/calc/output";
import { newTextName } from "./utils/texts";
import { membersSettled, repeatsSettled } from "./workflow/model";
import { framesFitted } from "./workflow/fitFrames";
import { heldSettled } from "./workflow/held";
import { resultsInPlace } from "./workflow/inPlace";
import type { RunWith } from "./workflow/run";
import type { Conversation } from "./conversation/types";
import { updateConversation } from "./conversation/ops";
import { straightenedGroup } from "./projections/extend";
import { centresChangedShown, centresMadeShown, centresMovedShown } from "./projections/shownByPlace";
import { orbitalsDocSettled, placeFreeOrbitals } from "./utils/orbitals";
import { samePage } from "./utils/samePage";
import { sameRef } from "../../../lib/chem/reference";
import { freeOrbitals } from "../../../lib/chem/relation";
import { laidAgainWhereMoved, linksRead, relationsAdded, relationsOn, relationsOpened, writtenHsSettled } from "./utils/relations";
import * as ownMath from "../../../lib/ownMath";

export type WorkspaceDocument = {
  model: Model;
  arrows: Arrow[];
  /** The "+" signs of a reaction scheme. */
  pluses: Plus[];
  /** The relations on the page - its electron-pushing arrows - each end a reference to the drawing (utils/relations). */
  relations?: readonly Relation[];
  nextRelationId?: number;
  /** Words on the page: a reaction's reagents and conditions, or anything else. */
  captions?: Caption[];
  nextCaptionId?: number;
  /** A workflow on the page (docs/WORKFLOWS.md): its sets, steps and wires, numbered from one counter. */
  sets?: WorkflowSet[];
  steps?: WorkflowStep[];
  wires?: Wire[];
  nextWorkflowId?: number;
  /** Legacy global aromatic circles toggle. */
  aromaticEnabled: boolean;
  /** Per-ring aromatic circle flags, keyed by ring key. */
  aromaticRings: Record<string, boolean>;
  /** The rings filled with a colour, by ring key (`RingFills`). */
  ringFills?: RingFills;
  /** Ids are handed out from one counter shared by atoms and bonds. */
  nextId: number;
  nextArrowId: number;
  nextPlusId: number;
  /** Molecules in 3D standing on the page, beside what is drawn. */
  molecules3d?: Molecule3D[];
  nextMolecule3dId?: number;
  /**
   * The workspace's drawing style, its one: every structure on it is drawn
   * in it. Fixed as the workspace is made - Settings' then, which is for
   * new workspaces only - and changed from its canvas (docs/WORKSPACE.md,
   * *Drawing style*). Saving to a MOL or SD file keeps the structure only.
   */
  /**
   * Which page this is, where it was opened from a file: a new one each time,
   * kept through its edits and its changes of style - so that the view
   * follows a change of style on one page (components/FollowStyle), not the
   * going over to another. Never saved.
   */
  pageId?: number;
  /**
   * Which taking of its slides last cut any from it (`Drawn.apart`), so that they have their steps again where they are pasted: its
   * things have the names they had then, as long as that cut is not undone, and no file's drawing has come in the page's place.
   */
  slidesCut?: string;
  style: StyleChoice;
  /**
   * Its styles in 3D, as its drawing style: its primary and its secondary,
   * each whole, and its light - fixed as it is made, Settings' then, and
   * changed from its canvas (lib/chem/workspaceStyle3d; docs/WORKSPACE.md,
   * *Styles in 3D*).
   */
  style3d: Workspace3D;
  /**
   * The atoms *Expand abbreviation* drew out last, which the Clean-up
   * straight after it leaves drawn out (chem/cleanUp). Not saved.
   */
  expanded?: number[];
  /** The texts it holds, read and edited in the column beside the canvas. */
  texts?: WorkspaceText[];
  /** The texts its file was to hold that could not be read, shown in the column as what they are (store/types `LostText`); their ids the texts'. */
  textsLost?: LostText[];
  nextTextId?: number;
  /** The PDFs on the page (docs/PDF.md). */
  pdfs?: PdfItem[];
  nextPdfId?: number;
  /** The pictures on the page (docs/PDF.md, *A picture*). */
  pictures?: PictureItem[];
  nextPictureId?: number;
  /** The slides on the page, in the order a talk shows them (docs/PRESENTING.md). */
  slides?: Slide[];
  nextSlideId?: number;
  /** The shapes on the page, from the back (docs/PRESENTING.md, *Shapes*). */
  shapes?: Shape[];
  nextShapeId?: number;
  /** Writing by hand on the page, each piece of it in the order written (docs/PRESENTING.md, *Handwriting*). */
  inks?: Ink[];
  nextInkId?: number;
  /** Catalytic cycles on the page (lib/chem/cycle; docs/EDITOR-2D.md, *Catalytic cycles*). */
  cycles?: Cycle[];
  /** Atom maps between structures on the page, not on an arrow (chem/structureMaps), numbered from `nextStructureMapId`. */
  structureMaps?: StructureMap[];
  nextStructureMapId?: number;
  nextCycleId?: number;
  /** Conversations on the page, each in its frame (conversation/types; docs/CONVERSATIONS.md). */
  conversations?: Conversation[];
  nextConversationId?: number;
};

/** What `isBlankDocument` looks at: every kind of thing a page holds. */
export type PageHeld = Pick<
  WorkspaceDocument,
  "model" | "arrows" | "pluses" | "captions" | "molecules3d" | "texts" | "textsLost" | "pdfs" | "pictures" | "slides" | "shapes" | "inks" | "cycles" | "conversations" | "sets" | "steps" | "relations"
>;

/**
 * What becomes of each kind of thing on the page as a file's drawing takes the place of the page's (`replaceModel`): what is drawn, and
 * what is made of it, goes; what was put beside it - its texts, PDFs, pictures, handwriting, slides and conversations - stays. A kind the
 * page comes to hold is said here too, or this does not compile.
 */
export const AS_REPLACED = {
  model: "goes",
  arrows: "goes",
  pluses: "goes",
  captions: "goes",
  relations: "goes",
  cycles: "goes",
  shapes: "goes",
  molecules3d: "goes",
  sets: "goes",
  steps: "goes",
  texts: "stays",
  textsLost: "stays",
  pdfs: "stays",
  pictures: "stays",
  inks: "stays",
  slides: "stays",
  conversations: "stays",
} as const satisfies Record<keyof PageHeld, "goes" | "stays">;

/** Whether it holds nothing: no structure, arrow, "+" sign or words drawn, no molecule in 3D, no text, no conversation, no workflow. */
export function isBlankDocument(doc: PageHeld): boolean {
  return (
    !doc.model.atoms.length &&
    !doc.arrows.length &&
    !doc.pluses.length &&
    !doc.captions?.length &&
    !doc.molecules3d?.length &&
    !doc.texts?.length &&
    !doc.textsLost?.length &&
    !doc.pdfs?.length &&
    !doc.pictures?.length &&
    !doc.slides?.length &&
    !doc.shapes?.length &&
    !doc.inks?.length &&
    !doc.cycles?.length &&
    // (its relations are its structures' - but an orbital free on the page)
    !doc.relations?.length &&
    !doc.conversations?.length &&
    !doc.sets?.length &&
    !doc.steps?.length
  );
}

/** An empty workspace in `style` - by default Meno's own, for a document that is only worked on, never shown. */
let pages = 0;
/** A page's id, new (`pageId`). */
export const newPageId = (): number => ++pages;

export function emptyWorkspaceDocument(style: StyleChoice = DEFAULT_STYLE_CHOICE, style3d: Workspace3D = DEFAULT_WORKSPACE_3D): WorkspaceDocument {
  return {
    style,
    style3d,
    model: { atoms: [], bonds: [] },
    arrows: [],
    pluses: [],
    aromaticEnabled: false,
    aromaticRings: {},
    nextId: 1,
    nextArrowId: 1,
    nextPlusId: 1,
    molecules3d: [],
    nextMolecule3dId: 1,
  };
}

/**
 * Builds a document for a workspace tab, in `style` and `style3d` -
 * Settings' as it is made, given by whoever makes it (views/registry):
 * this module reads no settings. The tab's data may carry a file to import (`payload`), which
 * the view parses and applies, so the document starts empty here - or
 * files opened as text (`texts`), which it starts holding. `extentIn`:
 * how far a molecule in 3D reaches on the page in a document's styles in
 * 3D, with Settings' - what a set held off the page needs to be laid out
 * on it again (workflow/held); none, its molecules stay held.
 */
/**
 * The documents of canvases opened for PDFs from outside Meno (`data.readFilled`, App): their first PDF is read in the column, which
 * fills the workspace (store `columnFilled`) - what the canvas shows as it opens, not part of its document.
 */
const opensFilled = new WeakSet<object>();

/** Whether `doc` was made for a PDF opened from outside Meno, to show it filling the workspace. */
export const opensReadingFilled = (doc: object): boolean => opensFilled.has(doc);

export function createWorkspaceDocument(
  data?: unknown,
  style: StyleChoice = DEFAULT_STYLE_CHOICE,
  style3d: Workspace3D = DEFAULT_WORKSPACE_3D,
  extentIn?: (doc: WorkspaceDocument) => RunWith["extentOf"],
): DocumentStore<WorkspaceDocument> {
  const opened = (data as { texts?: unknown } | null | undefined)?.texts;
  const texts = (Array.isArray(opened) ? (opened as Partial<WorkspaceText>[]) : []).flatMap((t) =>
    typeof t?.name === "string" && typeof t.text === "string"
      ? [{ name: t.name, text: t.text, ...(typeof t.path === "string" ? { path: t.path } : {}), ...(t.markdown === true ? { markdown: true as const } : {}) }]
      : [],
  );
  // (PDFs opened on a canvas of their own: in a row from the middle of the page - and pictures likewise)
  const held = (data as { pdfs?: unknown } | null | undefined)?.pdfs;
  let doc = addTexts(emptyWorkspaceDocument(style, style3d), texts).doc;
  for (const p of pdfsInRow(Array.isArray(held) ? held : [], { x: 0, y: 0 })) doc = addPdf(doc, p);
  // (a canvas made for a PDF opened from outside: the first is read in the column - where the document starts, as its pages are)
  const readFilled = !!(data as { readFilled?: unknown } | null | undefined)?.readFilled && !!doc.pdfs?.length;
  if (readFilled) doc = { ...doc, pdfs: doc.pdfs!.map((p, i) => (i ? p : { ...p, reading: { at: p.page, zoom: 1 } })) };
  const pictures = (data as { pictures?: unknown } | null | undefined)?.pictures;
  for (const p of picturesInRow(Array.isArray(pictures) ? (pictures as PictureToAdd[]) : [], { x: 0, y: 0 })) doc = addPicture(doc, p);
  // (each edit's sets fitted to their members, as
  // part of it - and its stacks of drawings kept whole: utils/stacks; its
  // result sets held off the page or laid out on it as it wires them,
  // workflow/held, in the same step)
  // (its history held to about 100 MB: what a step costs is the atoms and
  // bonds it copies - the lists a drawing's edit makes anew, not those it
  // shares with the step before; the maintainer, 2026-10-13)
  const made = createDocument<WorkspaceDocument>(doc, {
    alike: samePage,
    settle: (edited, before) => {
      // (each bond out of a group under its label by the atom it left by, as the label's bonds come and go: chem/heldGroup)
      // (and the marks of double bonds a move left in line there, as the drawing now is)
      const model = inLineSettled(before?.model, before ? heldWaysKept(before.model, edited.model) : edited.model);
      const next = model === edited.model ? edited : { ...edited, model };
      const extentOf = extentIn?.(next);
      // (and what the edit put on the page over what it lies on: utils/newOnTop)
      const held = newOnTop(heldSettled(next, before, extentOf), before, extentOf && ((m) => extentOf(m)));
      // (members as the edit leaves them, then each frame its members' room - where none is being dragged: workflow/fitFrames)
      // (structures laid on each other, standing as one, as the edit leaves them: utils/superposition3d - before their frames are looked at, which go by where they stand)
      // (and each orbital pointing as its atom's bonds now have it: utils/orbitals)
      const members = repeatsSettled(membersSettled(withOneMagnification(orbitalsDocSettled(superpositionsHeld(held, before), before), before), before));
      // (and words that belong to a structure where it now is: utils/tiedCaptions)
      // (and each label side set by hand that can no longer be drawn let go, as the edit leaves it - not while a move goes on: at its end)
      // (and an arrow between atoms on an H written in a label gone with that H: utils/relations)
      // (and the atom numbers shown, one kind in each group, written as the edit leaves the drawing: utils/drawnNumbers)
      const drawn = writtenHsSettled(joinsDocSettled(withRecordsSettled(labelSidesSettled(members, before), before)), before);
      // (and compounds' numbers in words, tied to them, as those compounds are numbered now: utils/mentions)
      // (and brackets round what they are round, where the edit leaves it: utils/bracketsRound)
      const settled = bracketsSettled(mentionsSettled(tiedCaptionsSettled(framesFitted(numbersSettled(mapsSettled(drawn, before), before), before, extentOf), before), before), before);
      // (and each slide's steps on what is still there, last: those on what a step gave, run again, on what it now gives - workflow/inPlace -
      //  and what the edit and its settling took away leaves them - presenting/slideSteps)
      // (and each column as high as what the edit leaves in it: presenting/columnFrame)
      return columnsSettled(slideStepsSettled(resultsInPlace(settled, before), before), before);
    },
    cost: stepCost,
    // (its counter of ids not taken back by undo or redo: an id an undone step was given is never given again - docs/REFERENCES.md, *Ids*)
    onward: { of: (d) => d.nextId, to: (d, nextId) => ({ ...d, nextId }) },
  });
  if (readFilled) opensFilled.add(made);
  return made;
}

/**
 * `doc` with each label side set by hand that its edit left undrawable let go (utils/labelSide `labelSidesKept`) - its label retyped
 * to one that cannot take it, its H gone, a bond now on that side - in that edit's own step. Not while a move goes on (chem/crossings
 * `movingNow`): the drawing draws such a side as its bonds give it meanwhile, and the move's end lets it go.
 */
export function labelSidesSettled(doc: WorkspaceDocument, before?: WorkspaceDocument): WorkspaceDocument {
  if ((before && doc.model === before.model) || movingNow() || !doc.model.atoms.some((a) => a.labelSide)) return doc;
  const model = labelSidesKept(doc.model, editorLayoutOptions(styleOf(doc.style)));
  return model === doc.model ? doc : { ...doc, model };
}

/** What keeping a workspace's state in its history costs beyond the one before it: the atom and bond lists it does not share with it. */
export function stepCost(state: WorkspaceDocument, before: WorkspaceDocument | undefined): number {
  const { atoms, bonds } = state.model;
  return (atoms !== before?.model.atoms ? atoms.length : 0) + (bonds !== before?.model.bonds ? bonds.length : 0);
}

/**
 * `doc` with each structure of its drawing shown at one magnification, as
 * an edit leaves it (lib/chem/magnified2d `oneMagnificationEach`): two
 * structures joined, atoms added to one, take the one most of its atoms
 * say. As it was where its drawing did not change.
 */
export function withOneMagnification(doc: WorkspaceDocument, before?: WorkspaceDocument): WorkspaceDocument {
  if (before && doc.model === before.model) return doc;
  if (!doc.model.atoms.some((a) => a.magnified != null)) return doc;
  const atoms = oneMagnificationEach(doc.model.atoms, doc.model.bonds);
  return atoms === doc.model.atoms ? doc : { ...doc, model: { ...doc.model, atoms: atoms as Atom[] } };
}

/**
 * Structures in 2D shown `k` times as large as they are (docs/WORKSPACE.md,
 * *Magnified display*): each structure holding one of the atoms `ids`,
 * about its own centre - held where it is shown, its atoms so many times as
 * far apart, each saying so. At 1, at their true size again.
 */
export function setMagnified2d(doc: WorkspaceDocument, ids: readonly number[], k: number): WorkspaceDocument {
  const to = magnificationWithin(k);
  const atoms = magnifiedTo(doc.model.atoms, doc.model.bonds, new Set(ids), to);
  return atoms.every((a, i) => a === doc.model.atoms[i]) ? doc : { ...doc, model: { ...doc.model, atoms } };
}

/**
 * `doc` with the label of each atom of `ids` set to run to `side` - left (HO, MeO), right (OH, OMe), or its H above or below its
 * symbol - or, `side` null, given back to Meno to decide (store/types `Atom.labelSide`).
 */
export function setLabelSides(doc: WorkspaceDocument, ids: Iterable<number>, side: LabelSide | null): WorkspaceDocument {
  const these = new Set(ids);
  let changed = false;
  const atoms = doc.model.atoms.map((a) => {
    if (!these.has(a.id) || (a.labelSide ?? null) === side) return a;
    changed = true;
    const { labelSide: _was, ...rest } = a;
    return side ? { ...rest, labelSide: side } : rest;
  });
  return changed ? { ...doc, model: { ...doc.model, atoms } } : doc;
}

/** `doc` with the labels of the atoms `ids` set bold - or, `weight` null, regular again: a look alone (store/types `Atom.weight`; docs/EDITOR-2D.md, *Label weight*). */
export function setLabelWeight(doc: WorkspaceDocument, ids: Iterable<number>, weight: LabelWeight | null): WorkspaceDocument {
  const these = new Set(ids);
  let changed = false;
  const atoms = doc.model.atoms.map((a) => {
    if (!these.has(a.id) || (a.weight ?? null) === weight) return a;
    changed = true;
    const { weight: _was, ...rest } = a;
    return weight ? { ...rest, weight } : rest;
  });
  return changed ? { ...doc, model: { ...doc.model, atoms } } : doc;
}

/** `doc` with the atoms `ids` that were read from a figure said to have been checked against it, or not (FigureSpot `checked`). */
export function setFigureChecked(doc: WorkspaceDocument, ids: readonly number[], checked: boolean): WorkspaceDocument {
  const these = new Set(ids);
  let changed = false;
  const atoms = doc.model.atoms.map((a) => {
    if (!these.has(a.id) || !a.seen || !!a.seen.checked === checked) return a;
    changed = true;
    const { checked: _was, ...seen } = a.seen;
    return { ...a, seen: checked ? { ...seen, checked: true as const } : seen };
  });
  return changed ? { ...doc, model: { ...doc.model, atoms } } : doc;
}

/** `doc` with the labels among `ids` that an earlier Meno's file left in doubt (utils/labelMarks) said to have been checked: their marks gone. */
export function setLabelsChecked(doc: WorkspaceDocument, ids: readonly number[]): WorkspaceDocument {
  const these = new Set(ids);
  if (!doc.model.atoms.some((a) => these.has(a.id) && doubtsOf(a).length)) return doc;
  const atoms = doc.model.atoms.map((a) => {
    if (!these.has(a.id) || !doubtsOf(a).length) return a;
    const { unsure: _said, ...rest } = a;
    return rest;
  });
  return { ...doc, model: { ...doc.model, atoms } };
}

/** `doc` with its stacks of drawings kept whole as an edit leaves them (utils/stacks `settledRecords`). */
export function withRecordsSettled(doc: WorkspaceDocument, before?: WorkspaceDocument): WorkspaceDocument {
  if (before && doc.model === before.model) return doc;
  // (a haptic bond held to its ring, its star at the ring's centre: chem/eta;
  // and each wedge held narrow at the atom it was: chem/drawing)
  // (and which bond is in front where two cross kept whole: chem/crossings;
  // and what a file said of a bond let go with the bond it was: chem/bondWord)
  const model = bondWordsHeld(crossingsHeld(wedgesHeld(etaHeld(settledRecords(doc.model, before?.model), before?.model), before?.model), before?.model), before?.model);
  return model === doc.model ? doc : { ...doc, model };
}

/**
 * A part's haptic bonds kept to the ring they bind: where a bond's
 * endpoints are not all atoms of the part, the bond binds no ring and keeps
 * none (a plain bond to its star). Left as they were, endpoints named atoms
 * gone, drawn from nowhere, and a set round the complex took a frame of
 * NaN (a document fuzzer, 2026-10-13). An edit to the
 * drawing takes such a bond away with its star instead (chem/eta `etaHeld`).
 */
export function endpointsHeld(model: Model): Model {
  if (!model.bonds.some((b) => b.endpoints?.length)) return model;
  const there = new Set(model.atoms.map((a) => a.id));
  let changed = false;
  const bonds = model.bonds.map((b) => {
    if (!b.endpoints?.length || b.endpoints.every((e) => there.has(e))) return b;
    changed = true;
    const { endpoints: _gone, attach: _attach, ...rest } = b;
    return rest as Bond;
  });
  return changed ? { ...model, bonds } : model;
}

/**
 * Metal `metal` bound to `ring` through all its atoms: one bond from the
 * metal to a star at the ring's centre, its endpoints the ring's atoms, as
 * the CTfile's multi-centre bond is (ATTACH=ALL; chem/eta). Nothing, where
 * an atom is missing or the metal is one of them.
 */
export function bindRing(doc: WorkspaceDocument, metal: number, ring: readonly number[]): WorkspaceDocument {
  const at = new Map(doc.model.atoms.map((a) => [a.id, a]));
  if (!at.has(metal) || ring.length < 2 || ring.includes(metal) || !ring.every((id) => at.has(id))) return doc;
  const star = doc.nextId;
  const x = ring.reduce((s, id) => s + at.get(id)!.x, 0) / ring.length;
  const y = ring.reduce((s, id) => s + at.get(id)!.y, 0) / ring.length;
  const bond: Bond = { id: star + 1, a: metal, b: star, order: 1, coordination: true, endpoints: [...ring], attach: "all", stereo: "none" };
  return {
    ...doc,
    nextId: star + 2,
    model: { atoms: [...doc.model.atoms, { id: star, x, y, r: 0.9, el: "*" }], bonds: [...doc.model.bonds, bond] },
  };
}

/** A row of PDFs put down clear of those already on the page: moved along to the right, a place at a time, until none of them, nor their names, lies over another. */
export function clearOfPdfs<T extends Omit<PdfItem, "id">>(row: T[], others: readonly Omit<PdfItem, "id">[]): T[] {
  const room = (p: Omit<PdfItem, "id">) => pdfRoom(p);
  const taken = others.map(room);
  const step = ICON_NAME_WIDTH * scaleOf(row[0] ?? {}) + NOMINAL_BOND_LENGTH;
  for (let n = 0; n < 200; n++) {
    const moved = row.map((p) => ({ ...p, x: p.x + n * step }));
    if (!moved.some((p) => taken.some((t) => overlaps(room(p), t)))) return moved;
  }
  return row;
}

const overlaps = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** PDFs held, as they go on the page, laid at `point` (the workspace's, lib/pdf/layout `pointFor`): the first's top page in the middle of `at`, the others to its right, a little apart. */
export function pdfsInRow(held: readonly unknown[], at: { x: number; y: number }, point = POINT): Omit<PdfItem, "id">[] {
  const out: Omit<PdfItem, "id">[] = [];
  let x = at.x;
  for (const h of held as Partial<PdfItem>[]) {
    const pages = Array.isArray(h?.pages) ? h.pages.filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v > 0)) : [];
    if (typeof h?.name !== "string" || typeof h.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(h.sha256) || !pages.length) continue;
    // (each an icon at first, room for its name beside the next)
    const w = (ICON_NAME_WIDTH * point) / POINT;
    if (out.length) x += w / 2;
    out.push({ name: h.name, sha256: h.sha256, pages, x, y: at.y, page: 0, icon: true, ...(point !== POINT ? { point } : {}) });
    x += w / 2 + NOMINAL_BOND_LENGTH;
  }
  return out;
}

// --- atoms and bonds -------------------------------------------------------

export function addAtom(
  doc: WorkspaceDocument,
  x: number,
  y: number,
  el = "C",
  r = 0.9,
): WorkspaceDocument {
  const atom: Atom = { id: doc.nextId, x, y, r, el };
  return {
    ...doc,
    nextId: doc.nextId + 1,
    model: { atoms: [...doc.model.atoms, atom], bonds: doc.model.bonds },
  };
}

export function addBond(
  doc: WorkspaceDocument,
  a: number,
  b: number,
  order: Bond["order"] = 1,
): WorkspaceDocument {
  const bond: Bond = {
    id: doc.nextId,
    a,
    b,
    order,
    stereo: "none",
  };
  return {
    ...doc,
    nextId: doc.nextId + 1,
    // (on a drawing with depth, the stereocentres it makes are shown by their places: projections/shownByPlace)
    model: centresMadeShown({ atoms: order === 1 ? ligandsKept(doc.model, a, b) : doc.model.atoms, bonds: [...doc.model.bonds, bond] }, doc.model, a, b),
  };
}

/** The atoms of `m` as a single bond between `a` and `b` has them: an NH3 or an OH2 typed alone, and bonded to a metal now, is that ligand, all its H kept. */
function ligandsKept(m: Model, a: number, b: number): Atom[] {
  const [p, q] = [a, b].map((id) => m.atoms.find((x) => x.id === id));
  if (!p || !q) return m.atoms;
  const kept = ([[p, q], [q, p]] as const).flatMap(([x, to]) => {
    const label = x.typed && !m.bonds.some((o) => o.a === x.id || o.b === x.id) ? ligandTyped(x, to) : null;
    return label ? [[x.id, label] as const] : [];
  })[0];
  if (!kept) return m.atoms;
  return m.atoms.map((x) => {
    if (x.id !== kept[0]) return x;
    const { typed: _was, ...rest } = x;
    return { ...rest, el: kept[1] };
  });
}

export function hasBond(doc: WorkspaceDocument, a: number, b: number): boolean {
  return doc.model.bonds.some(
    (bond) =>
      (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a),
  );
}

/** Bonds two existing atoms, unless they are the same atom or already bonded. */
export function connectAtoms(
  doc: WorkspaceDocument,
  a: number,
  b: number,
  order: Bond["order"] = 1,
): WorkspaceDocument {
  if (a === b || hasBond(doc, a, b)) return doc;
  return addBond(doc, a, b, order);
}

/** One step for the whole "extend a bond" gesture: new atom plus its bond. */
export function addAtomBonded(
  doc: WorkspaceDocument,
  baseId: number,
  x: number,
  y: number,
  el = "C",
  order: Bond["order"] = 1,
): WorkspaceDocument {
  const withAtom = addAtom(doc, x, y, el);
  return addBond(withAtom, baseId, withAtom.nextId - 1, order);
}

/** One step for drawing a fresh bond in empty space. */
export function addBondedPair(
  doc: WorkspaceDocument,
  first: { x: number; y: number; el?: string },
  second: { x: number; y: number; el?: string },
  order: Bond["order"] = 1,
): WorkspaceDocument {
  const withFirst = addAtom(doc, first.x, first.y, first.el ?? "C");
  const firstId = withFirst.nextId - 1;
  const withSecond = addAtom(withFirst, second.x, second.y, second.el ?? "C");
  return addBond(withSecond, firstId, withSecond.nextId - 1, order);
}

export function moveAtom(
  doc: WorkspaceDocument,
  id: number,
  x: number,
  y: number,
  along: readonly { id: number; x: number; y: number }[] = [],
): WorkspaceDocument {
  const atom = doc.model.atoms.find((a) => a.id === id);
  if (!atom || (atom.x === x && atom.y === y)) return doc;
  // (with the H's drawn at a double bond it is an end of: configuration/doubleHydrogens; and `along`, the rest of a projection's group)
  const to = new Map(withDoubleHydrogens(doc.model, [{ id, x, y }, ...along]).map((m) => [m.id, m]));
  const next = doc.model.atoms.map((a) => (to.has(a.id) ? { ...a, x: to.get(a.id)!.x, y: to.get(a.id)!.y } : a));
  // (a group of a cage led to a place that says something, or away to where nothing is said: projections/shownByPlace)
  // (and a piece of a chain, C(O)O, between the atoms it was between: chem/labelOutward)
  const placed = linkersKept(doc.model, { atoms: next, bonds: doc.model.bonds });
  return heldAsMoved(doc, { ...doc, model: centresMovedShown({ atoms: placed, bonds: doc.model.bonds }, new Set([id]), doc.model) });
}

/**
 * `after` - `before` with atoms moved - with the groups its labels hold saying what they said: nothing on the page shows how they lie
 * (chem/heldGroup `heldMoved`). `before` itself where one could not say it.
 */
export function heldAsMoved(before: WorkspaceDocument, after: WorkspaceDocument): WorkspaceDocument {
  const model = heldMoved(before.model, after.model);
  return !model ? before : model === after.model ? after : { ...after, model };
}

/** Atoms moved to their places, the groups their labels hold as `heldAsMoved` has them, and `marks` with them: none of it where the atoms cannot go there. */
export function movedWith(doc: WorkspaceDocument, moves: Parameters<typeof placeAtoms>[1], marks: MarkPlaces | undefined): WorkspaceDocument {
  const placed = placeAtoms(doc, moves);
  const held = heldAsMoved(doc, placed);
  return held === doc && placed !== doc ? doc : placeMarks(held, marks);
}

/** The groups the labels at some atoms hold as they were drawn (`Atom.abbrev`), by the atom's id, put in place of those they held. */
export function withHeldGroups(doc: WorkspaceDocument, groups: ReadonlyMap<number, NonNullable<AtomChem["abbrev"]>>): WorkspaceDocument {
  if (!groups.size) return doc;
  return { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (groups.has(a.id) ? { ...a, abbrev: groups.get(a.id)! } : a)) } };
}

/**
 * Atoms put where they are to go, together - a selection moved, turned or
 * turned over - and, where given, a depth changed, a bond's wedge made
 * hashes or the other way round, and the side of a double bond's second line
 * exchanged; everything else about them kept.
 */
export function placeAtoms(
  doc: WorkspaceDocument,
  moves: readonly { id: number; x: number; y: number; z?: number; reads?: LabelSide | null }[],
  stereo: readonly (Pick<Bond, "id"> & Partial<Pick<Bond, "stereo" | "narrow" | "display" | "behind" | "behindLaid" | "doubleMode">> & { close?: boolean })[] = [],
): WorkspaceDocument {
  const to = new Map(moves.map((m) => [m.id, m]));
  let changed = false;
  const atoms = doc.model.atoms.map((a) => {
    const m = to.get(a.id);
    // (which way its label reads, where the move says - null: as its bonds decide (Atom `reads`))
    if (!m || (m.x === a.x && m.y === a.y && (m.z === undefined || m.z === a.z) && (m.reads === undefined || (m.reads ?? undefined) === a.reads))) return a;
    changed = true;
    const { reads: _r, ...rest } = a;
    const reads = m.reads === undefined ? a.reads : (m.reads ?? undefined);
    return { ...rest, x: m.x, y: m.y, ...(m.z !== undefined ? { z: m.z } : {}), ...(reads ? { reads } : {}) };
  });
  const flip = new Map(stereo.map((b) => [b.id, b]));
  const bonds = doc.model.bonds.map((b) => {
    const p = flip.get(b.id);
    if (!p) return b;
    let out = b;
    if (p.stereo !== undefined && p.stereo !== b.stereo) out = { ...out, stereo: p.stereo };
    // (where it is narrow, and a line of hashes made a wedge, its look taken away: a turn over keeping what it states, chem/drawing
    //  `wedgesExchanged`)
    if ("narrow" in p && p.narrow !== b.narrow) {
      const { narrow: _n, ...rest } = out;
      out = p.narrow === undefined ? rest : { ...rest, narrow: p.narrow };
    }
    if ("display" in p && p.display !== b.display) {
      const { display: _d, ...rest } = out;
      out = p.display === undefined ? rest : { ...rest, display: p.display };
    }
    // (its line close to its label, or not: a group's bond inside a Haworth ring's picture - projections/haworthLabels)
    if (p.close !== undefined && p.close !== !!b.close) {
      const { close: _c, ...rest } = out;
      out = p.close ? { ...rest, close: true } : rest;
    }
    // (the side picked for its second line, its other side where a turn over laid its neighbours there: chem/pickedSides)
    if (p.doubleMode !== undefined && p.doubleMode !== b.doubleMode) out = { ...out, doubleMode: p.doubleMode };
    // (which bonds it passes behind, where a turn over exchanged them: chem/crossings)
    out = withMarks(out, { behind: p.behind, behindLaid: p.behindLaid });
    if (out !== b) changed = true;
    return out;
  });
  // (a piece of a chain, C(O)O, between the atoms it was between: chem/labelOutward)
  return changed ? { ...doc, model: { atoms: linkersKept(doc.model, { atoms, bonds }), bonds } } : doc;
}

/**
 * A stroke drawn out of atom `baseId`, in one edit: a bond to each of its
 * nodes in turn - a new carbon where a node has no atom, or the atom already
 * there (`atomId`), or one this stroke added before (`pathIndex`). A bond
 * that is already there is not drawn twice.
 */
export function addStroke(
  doc: WorkspaceDocument,
  baseId: number,
  nodes: readonly {
    x: number;
    y: number;
    atomId?: number;
    pathIndex?: number;
    from?: number;
  }[],
): WorkspaceDocument {
  if (!doc.model.atoms.some((a) => a.id === baseId)) return doc;
  let d = doc;
  const ids: number[] = [];
  // (a path index of -1 is the stroke's own start)
  const idOf = (i: number) => (i === -1 ? baseId : ids[i]);
  let from = baseId;
  for (const node of nodes) {
    if (node.from != null && idOf(node.from) != null) from = idOf(node.from);
    let to: number;
    if (node.atomId != null) to = node.atomId;
    else if (node.pathIndex != null && idOf(node.pathIndex) != null)
      to = idOf(node.pathIndex);
    else {
      d = addAtom(d, node.x, node.y);
      to = d.nextId - 1;
    }
    ids.push(to);
    d = connectAtoms(d, from, to);
    from = to;
  }
  return d;
}

/** A stroke that starts on empty space: a new atom at `start`, and the stroke from it, as one edit. */
export function addStrokeAt(
  doc: WorkspaceDocument,
  start: { x: number; y: number },
  nodes: Parameters<typeof addStroke>[2],
): WorkspaceDocument {
  if (!nodes.length) return doc;
  const d = addAtom(doc, start.x, start.y);
  return addStroke(d, d.nextId - 1, nodes);
}

/**
 * What makes a carbon more than the meeting of its bonds: what is said of it by itself. Not what a whole structure is given at once - a
 * colour, a highlight, its numbers shown, an atom map: kept for those, each methyl of a coloured or mapped structure would stay behind as CH4.
 */
const CARBON_SAYS = ["charge", "radical", "isotope", "invRet", "exactChange", "shown", "typed"] as const satisfies readonly (keyof Atom)[];
export const bareCarbon = (a: Atom): boolean => a.el === "C" && a.valence == null && a.hCount == null && CARBON_SAYS.every((k) => !a[k]);

/**
 * Atoms and bonds taken out, in one edit: an atom goes with its bonds, and a
 * bare carbon those left with no bonds at all goes too - it is only there
 * as the meeting of its bonds, and on its own would be drawn as CH4. An
 * atom with a label, an O or an N, stays where it was, and so does a carbon
 * that says anything of its own (`CARBON_SAYS`): a charge, a mass number,
 * its H's written out - not a colour or a map number. The H's drawn at a stereocentre
 * taken out, and those on a wedge from an atom taken out, go with it
 * (utils/selection `withTheirHydrogens`).
 */
export function deleteParts(
  doc: WorkspaceDocument,
  atomIds: Iterable<number>,
  bondIds: Iterable<number>,
): WorkspaceDocument {
  const model = modelWithout(doc.model, atomIds, bondIds);
  return model === doc.model ? doc : relationsOn({ ...doc, model }, doc);
}

/** A drawing without the atoms and bonds given, as `deleteParts` takes them out; itself where none of them is in it. */
export function modelWithout(model: Model, atomIds: Iterable<number>, bondIds: Iterable<number>): Model {
  const { atoms, bonds } = model;
  // (the H's at a stereocentre deleted say its configuration, and go with it, as an H on a wedge does)
  const atomsGone = new Set(withTheirHydrogens(model, { atoms: new Set(atomIds), bonds: new Set() }).atoms);
  const bondsGone = new Set(bondIds);
  for (const b of bonds) {
    if (atomsGone.has(b.a) || atomsGone.has(b.b)) bondsGone.add(b.id);
  }
  const left = bonds.filter((b) => !bondsGone.has(b.id));
  const stillBonded = new Set(left.flatMap((b) => [b.a, b.b]));
  // (each bond's ends by id, not looked for among every atom: everything
  // selected in a drawing of 28 000 atoms took 10.5 s that way)
  const byId = new Map(atoms.map((a) => [a.id, a]));
  for (const b of bonds) {
    if (!bondsGone.has(b.id)) continue;
    for (const end of [b.a, b.b]) {
      const atom = byId.get(end);
      if (atom && !stillBonded.has(end) && bareCarbon(atom)) atomsGone.add(end);
    }
  }
  const kept = atoms.filter((a) => !atomsGone.has(a.id));
  return kept.length === atoms.length && left.length === bonds.length ? model : { atoms: kept, bonds: left };
}

/**
 * `doc` without these atoms and the bonds to them - and nothing else: an
 * atom of another left without a bond stays, as a step's results taken away
 * leave what the chemist drew (workflow/run `emptied`). The electron-pushing
 * arrows on them go with them.
 */
export function withoutAtoms(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  const atoms = doc.model.atoms.filter((a) => !gone.has(a.id));
  if (atoms.length === doc.model.atoms.length) return doc;
  return relationsOn({ ...doc, model: { atoms, bonds: doc.model.bonds.filter((b) => !gone.has(b.a) && !gone.has(b.b)) } }, doc);
}

/**
 * A structure as it is to be, given whole (a conversation's `rewrite`, conversation/rewrite): its atoms and bonds - those it keeps by
 * their ids, the rest new, numbered on from the page's next - and `was`, its atoms before; `nextId`, the page's next id after it.
 */
export type StructureEdit = { was: number[]; atoms: Atom[]; bonds: Bond[]; nextId: number };

/**
 * `doc` with the structure of the atoms `edit.was` made `edit`'s atoms and bonds, where it stood among the page's - one step: each atom
 * and bond it keeps by its id, the rest new; an atom of it left out gone, and each relation an end of which went with it (`relationsOn`).
 * Its words and number, its record and its set settle as after any edit; and a slide's steps on it, where no atom of it is kept, are
 * on what it was made - each of its structures. `doc` itself where nothing differs.
 */
export function structureRewritten(doc: WorkspaceDocument, edit: StructureEdit): WorkspaceDocument {
  const was = new Set(edit.was);
  const { atoms, bonds } = doc.model;
  const ofIt = (b: Bond) => was.has(b.a) || was.has(b.b);
  // (where the structure stood among the page's atoms and bonds: at its first, after as many of the others as stood before it)
  const firstAtom = atoms.findIndex((a) => was.has(a.id));
  const firstBond = bonds.findIndex(ofIt);
  const keptAtoms = atoms.filter((a) => !was.has(a.id));
  const keptBonds = bonds.filter((b) => !ofIt(b));
  const ai = firstAtom < 0 ? keptAtoms.length : atoms.slice(0, firstAtom).filter((a) => !was.has(a.id)).length;
  const bi = firstBond < 0 ? keptBonds.length : bonds.slice(0, firstBond).filter((b) => !ofIt(b)).length;
  const nextAtoms = [...keptAtoms.slice(0, ai), ...edit.atoms, ...keptAtoms.slice(ai)];
  const nextBonds = [...keptBonds.slice(0, bi), ...edit.bonds, ...keptBonds.slice(bi)];
  const same = nextAtoms.length === atoms.length && nextBonds.length === bonds.length && nextAtoms.every((a, i) => a === atoms[i]) && nextBonds.every((b, i) => b === bonds[i]);
  if (same) return doc;
  const made = relationsOn({ ...doc, model: { atoms: nextAtoms, bonds: nextBonds }, nextId: Math.max(doc.nextId, edit.nextId) }, doc);
  // (an atom of it kept, it is the same structure still: its steps settle as after any edit)
  return edit.atoms.some((a) => was.has(a.id)) ? made : putInPlace(made, () => [{ was: byItsAtoms(edit.was), now: byItsAtoms(edit.atoms.map((a) => a.id)) }]);
}

/** How near (in bonds) a place laid out lies to where the atom is, to be the same place: a layout turned and set back about its middle comes back to its own places within rounding, some 1e-15 bonds. */
const SAME_PLACE = 1e-9;

/**
 * How near (in bonds) every place of a structure lies to where its atoms are, for the structure to be drawn so already: what a file's
 * four decimals take off a cleaned-up drawing is a third of it, and none of it can be seen. By the whole structure:
 * where one of its atoms lies further off, every atom is laid out exactly, none left a little off beside the others.
 */
const SAME_DRAWING = 1e-4;

/** Whether `p`, a place laid out, is within `off` bonds of where the atom `a` is drawn, its depth too. */
function placedThere(a: Atom, p: { x: number; y: number; z?: number }, off: number): boolean {
  const near = (u: number, v: number) => Math.abs(u - v) <= off * NOMINAL_BOND_LENGTH;
  return near(a.x, p.x) && near(a.y, p.y) && (a.z == null || p.z == null ? a.z == null && p.z == null : near(a.z, p.z));
}

/** The atoms of the structures of `model` that `to`, each atom's place laid out, would draw as they are drawn (`SAME_DRAWING`). */
function drawnSoAlready(model: Model, to: ReadonlyMap<number, { x: number; y: number; z?: number }>): Set<number> {
  const there = (a: Atom) => {
    const p = to.get(a.id);
    return !p || placedThere(a, p, SAME_DRAWING);
  };
  return new Set(structuresOf(model.atoms, model.bonds).flatMap((ids) => (ids.every((i) => there(model.atoms[i])) ? ids.map((i) => model.atoms[i].id) : [])));
}

/** Whether two marks (Atom `unsure`) are one: the same said, of the same. */
const sameMark = (p: Atom["unsure"], q: Atom["unsure"]): boolean => p === q || (!!p && !!q && p.as === q.as && p.said.join("\n") === q.said.join("\n"));

/**
 * A new layout for some of the structure, as edits: where each atom goes
 * (and its depth, where it is drawn in perspective; none, where it is not),
 * the wedges changed, and the H atoms drawn to carry a wedge - added, or
 * taken away with their bonds where no longer drawn.
 */
export type Relayout = {
  /**
   * Each atom moved: where to; its depth and whether it is a centre in space; whether its metal's arrangement is not given; and, a centre
   * of a projection laid flat whose group its reading could not place (lib/chem/perception/projection/depth), why its configuration is
   * not given; and, its label on an upright bond, which way it reads (Atom `reads`; none: as its bonds decide); and, where the layout
   * could not draw it right (docs/LAYOUT-2D.md, *When the layout cannot draw it right*), that it lies on another atom or on a bond
   * (`onAnother`), or that its wedges said no configuration and were taken off, why (`unwedged`) - each marked so (utils/layoutMarks);
   * and, an H drawn though *Hydrogens* *None* asked for none, nothing else stating its centre (`hydrogenKept`), marked so too.
   */
  atoms: {
    id: number;
    x: number;
    y: number;
    z?: number;
    stereoCentre?: boolean;
    arrangementOpen?: boolean;
    configurationOpen?: string;
    reads?: LabelSide;
    onAnother?: true;
    unwedged?: string;
    hydrogenKept?: true;
  }[];
  bonds: (Pick<Bond, "id" | "stereo" | "narrow"> & { display?: Bond["display"] })[];
  /** H atoms to add, each bonded to `on`, the bond wedged as given. */
  added?: {
    x: number;
    y: number;
    on: number;
    stereo: NonNullable<Bond["stereo"]>;
    /** The atom its wedge is narrow at: `on`, or none for the H. */
    narrow?: number;
    /** It lies on another atom or on a bond: marked so (utils/layoutMarks). */
    onAnother?: true;
    /** It is drawn though *Hydrogens* *None* asked for none: marked so (utils/layoutMarks `hKeptMark`). */
    hydrogenKept?: true;
  }[];
  /** Atoms to take away, with their bonds. */
  removed?: number[];
  /**
   * Rings and chains bound to a metal atom by atom, each made one bond from
   * the metal to a new star at (`x`, `y`), its endpoints `atoms`, for the
   * bonds `bonds` (chem/eta), what an arrow or an orbital had on one of
   * those now on it.
   */
  eta?: { metal: number; atoms: number[]; bonds: number[]; x: number; y: number; z?: number }[];
  /** Which bond passes behind where two of the bonds laid out cross, from the configuration (chem/crossings `gapsLaid`); none given, those there stay. */
  gaps?: LaidGaps;
};

/**
 * A new layout for some of the structure - a clean-up - in one edit: atoms
 * moved, wedges changed, H atoms added and taken away where the new layout
 * needs them. Nothing that would not change is touched: an atom laid out
 * where it is stays exactly there, and where that is all, and each mark the
 * layout leaves is there already, the document is the one given - no edit,
 * and no undo step.
 */
export function relayout(doc: WorkspaceDocument, change: Relayout): WorkspaceDocument {
  const to = new Map(change.atoms.map((a) => [a.id, a]));
  const gone = new Set(change.removed ?? []);
  const unbonded = new Set((change.eta ?? []).flatMap((e) => e.bonds));
  let changed = gone.size > 0 || (change.added?.length ?? 0) > 0 || (change.eta?.length ?? 0) > 0;
  const drawnSo = drawnSoAlready(doc.model, to);
  // (marks put by hand, put back where the drawing puts them: they were put for the drawing as it was)
  const atoms = doc.model.atoms.flatMap((a): Atom[] => {
    if (gone.has(a.id)) return [];
    const p = to.get(a.id);
    if (!p) return [a];
    if ((drawnSo.has(a.id) || placedThere(a, p, SAME_PLACE)) && p.stereoCentre === a.stereoCentre && !a.chargeAt && !a.stereoAt && p.reads === a.reads) return [a];
    changed = true;
    const { z: _z, stereoCentre: _c, chargeAt: _q, stereoAt: _s, reads: _r, ...rest } = a;
    return [
      {
        ...rest,
        x: p.x,
        y: p.y,
        ...(p.z != null ? { z: p.z } : {}),
        ...(p.stereoCentre != null ? { stereoCentre: p.stereoCentre } : {}),
        ...(p.reads ? { reads: p.reads } : {}),
      },
    ];
  });
  const patch = new Map(change.bonds.map((b) => [b.id, b]));
  const bonds = doc.model.bonds.flatMap((b): Bond[] => {
    if (gone.has(b.a) || gone.has(b.b) || unbonded.has(b.id)) return [];
    const p = patch.get(b.id);
    const display = p && "display" in p ? p.display : b.display;
    const laid = to.has(b.a) && to.has(b.b);
    // (its mark put by hand, and its line kept close to a Haworth ring's label: put for the drawing as it was)
    if (laid && (b.stereoAt || b.close) && (!p || (p.stereo === b.stereo && p.narrow === b.narrow && display === b.display))) {
      changed = true;
      const { stereoAt: _at, close: _c, ...kept } = b;
      return [kept];
    }
    if (!p || (p.stereo === b.stereo && p.narrow === b.narrow && display === b.display)) return [b];
    changed = true;
    const { display: _display, stereoAt: _at, narrow: _narrow, close: _close, ...rest } = b;
    // (up, down and wavy on a single bond only: a double or triple bond keeps its own)
    const wedge = p.stereo === "up" || p.stereo === "down" || p.stereo === "wavy";
    const stereo = wedge && b.order !== 1 ? b.stereo : p.stereo;
    const narrow = stereo === p.stereo ? p.narrow : b.narrow;
    return [{ ...rest, stereo, ...(narrow != null ? { narrow } : {}), ...(display ? { display } : {}) }];
  });
  // (a double bond's second line on the side the chemist picked, kept beside the neighbours it was beside where the new layout
  //  lies the other way round about the bond: docs/LAYOUT-2D.md, *A double bond's second line*)
  const turned = pickedSidesTurned(doc.model, atoms, bonds, to);
  if (turned.size) {
    changed = true;
    bonds.forEach((b, i) => {
      if (turned.has(b.id)) bonds[i] = { ...b, doubleMode: b.doubleMode === "left" ? "right" : "left" };
    });
  }
  // (a flat drawing kept for *Draw flat* to give back let go where this lays its chair flat: the drawing now is this one - utils/flatMemory)
  const flatLetGo = flatKeptLetGo(doc.model.atoms, atoms, bonds);
  if (flatLetGo) {
    atoms.splice(0, atoms.length, ...flatLetGo.atoms);
    bonds.splice(0, bonds.length, ...flatLetGo.bonds);
  }
  // (a gap in the bond behind where two of them cross in the new layout, as the configuration has it - but where the chemist has said: chem/crossings)
  if (change.gaps) {
    const laid = gapsLaid(bonds, change.gaps);
    if (laid !== bonds) {
      changed = true;
      bonds.splice(0, bonds.length, ...laid);
    }
  }
  if (changed) {
    // (the groups labels hold as they were drawn say what they said: chem/heldGroup)
    const said = heldSaying(doc.model, { atoms, bonds });
    if (said.atoms !== atoms) {
      atoms.splice(0, atoms.length, ...said.atoms);
      bonds.splice(0, bonds.length, ...said.bonds);
    }
    // (and a label written for a bond on its right, put on the other side of it, is written from its bond: chem/labelOutward)
    const outward = labelsOutward(doc.model, { atoms, bonds });
    if (outward !== atoms) atoms.splice(0, atoms.length, ...outward);
  }
  // (a square-planar centre laid out with no arrangement given: marked "which donors are next to each other is not given", while
  // its neighbours lie round it as they do now - docs/LAYOUT-2D.md, *A metal with four bonds*)
  for (const [i, a] of atoms.entries()) {
    if (!to.get(a.id)?.arrangementOpen) continue;
    atoms[i] = { ...a, unsure: { said: [arrangementSaid(a.el)], as: arrangementAs(a, atoms, bonds) } };
  }
  // (a centre of a chair laid flat whose group was drawn where its reading could not place it: left open, and marked
  // so, why with it, until it is changed - nothing silent)
  for (const [i, a] of atoms.entries()) {
    const why = to.get(a.id)?.configurationOpen;
    if (why) atoms[i] = { ...a, unsure: { said: [`No configuration given: ${why}.`], as: atomAs(a, bonds) } };
  }
  let nextId = doc.nextId;
  const addedOnAnother = new Set<number>();
  const addedKept = new Set<number>();
  for (const h of change.added ?? []) {
    const id = nextId++;
    atoms.push({ id, x: h.x, y: h.y, r: 0.9, el: "H" });
    bonds.push({ id: nextId++, a: h.on, b: id, order: 1, stereo: h.stereo, ...(h.narrow != null ? { narrow: h.narrow } : {}) });
    if (h.onAnother) addedOnAnother.add(id);
    if (h.hydrogenKept) addedKept.add(id);
  }
  // (where the layout could not draw it right - an atom laid on another or on a bond, a centre whose wedges said nothing taken off them -
  //  each so marked until it is changed, as a part read from a figure is: utils/layoutMarks)
  for (const [i, a] of atoms.entries()) {
    const p = to.get(a.id);
    if (p?.unwedged) atoms[i] = { ...a, unsure: unwedgedMark(a, bonds, p.unwedged) };
    else if (p?.onAnother || addedOnAnother.has(a.id)) atoms[i] = { ...a, unsure: onAnotherMark(a, bonds) };
    // (an H drawn though none was asked, so marked; one laid out again and drawn now as the rules draw it, its mark let go)
    else if (p?.hydrogenKept || addedKept.has(a.id)) atoms[i] = { ...a, unsure: hKeptMark(a, bonds) };
    else if (p && a.unsure?.as.startsWith(H_KEPT)) {
      const { unsure: _kept, ...rest } = a;
      atoms[i] = rest;
    }
  }
  // (what a label was marked to be checked for is no more known in the new drawing: its mark stays, with any of these)
  atoms.splice(0, atoms.length, ...labelMarksKept(doc.model, { atoms, bonds }));
  const toRing = new Map<number, number>();
  for (const e of change.eta ?? []) {
    const star = nextId++;
    atoms.push({ id: star, x: e.x, y: e.y, r: 0.9, el: "*", ...(e.z != null ? { z: e.z } : {}) });
    const bond = nextId++;
    bonds.push({ id: bond, a: e.metal, b: star, order: 1, coordination: true, endpoints: [...e.atoms], attach: "all", stereo: "none" });
    for (const was of e.bonds) toRing.set(was, bond);
  }
  // (a valence a file states there counts the bonds as they were drawn - ferrocene's iron ten, each CH of its rings five: it goes down with
  //  them, so that the metal and every atom it binds has the H it had, none more made of the bonds fewer)
  const fewer = new Map<number, number>();
  for (const e of change.eta ?? []) fewer.set(e.metal, (fewer.get(e.metal) ?? 0) - 1);
  const elements = new Map(fewer.size ? atoms.map((a) => [a.id, a.el]) : []);
  for (const b of fewer.size ? doc.model.bonds : [])
    if (unbonded.has(b.id)) for (const id of [b.a, b.b]) fewer.set(id, (fewer.get(id) ?? 0) + setValenceOrder(b, elements.get(id)));
  for (const [i, a] of atoms.entries()) {
    const lost = fewer.get(a.id);
    if (a.valence == null || !lost) continue;
    const bonded = bonds.reduce((n, b) => n + (b.a === a.id || b.b === a.id ? setValenceOrder(b, a.el) : 0), 0);
    // (stated lower than the bonds drawn, it left no H: nor does it now)
    atoms[i] = { ...a, valence: Math.max(Math.floor(bonded), a.valence - lost) };
  }
  // (last, its valence none of those just lowered: an atom that would gain an H by its line to the metal going, a pyrrolyl's N or a
  //  phosphole's P, states the valence it has: chem/eta)
  if (change.eta?.length) {
    const kept = valencesKept(doc.model, doc.model.bonds.filter((b) => !unbonded.has(b.id)), change.eta);
    if (kept.size) for (const [i, a] of atoms.entries()) if (kept.has(a.id)) atoms[i] = { ...a, valence: kept.get(a.id)! };
  }
  // (nor does a C=C on a metal by two plain lines become an alkene, or an alkyne's complex, by where its groups are put: chem/eta)
  const alkenes = alkenesKept(doc.model, { atoms, bonds });
  if (alkenes.size) for (const [i, a] of atoms.entries()) if (alkenes.has(a.id)) atoms[i] = { ...a, valence: alkenes.get(a.id)! };
  // (a mark of what was hard to read that stood: it stands on its part laid out anew, whatever wedge is drawn there now - the structure is
  //  the one that was read. So does Clean-up's own of a centre whose wedges it took off before, which is given none since; its others,
  //  each of the drawing as it was laid out, are put above)
  if ([...doc.model.atoms, ...doc.model.bonds].some((x) => x.unsure)) {
    const stood = readMarks(doc.model);
    const own = (a: Atom) => (a.unsure!.as.startsWith(UNWEDGED) ? UNWEDGED : "");
    const asRead = new Map(doc.model.atoms.flatMap((a) => (stood.atoms.has(a.id) && a.unsure!.as === own(a) + atomAs(a, doc.model.bonds) ? [[a.id, a.unsure!] as const] : [])));
    for (const [i, a] of atoms.entries()) if (a.unsure && a.unsure === asRead.get(a.id)) atoms[i] = { ...a, unsure: { ...a.unsure, as: own(a) + atomAs(a, bonds) } };
    // (one within the mark of a line a move left its bond in: within it still - utils/layoutMarks `inLineMark`)
    for (const [i, b] of bonds.entries()) {
      if (!b.unsure || !stood.bonds.has(b.id)) continue;
      const mark = { ...b.unsure, as: bondAs(b) };
      bonds[i] = { ...b, unsure: besideInLine(b.unsure) === b.unsure ? mark : inLineMark(mark) };
    }
  }
  if (!changed && atoms.every((a, i) => sameMark(a.unsure, doc.model.atoms[i].unsure))) return doc;
  // (an arrow with an end on what moved laid again for the new drawing: its bend and side let go, as marks are put back)
  // (one on a bond from a metal to an atom of a ring now bound by one bond: on that one)
  const laidAgain = laidAgainWhereMoved(doc.relations, doc.model, { atoms });
  const onRing = (e: Relation["ends"][number]) => ("bond" in e && toRing.has(e.bond) ? { bond: toRing.get(e.bond)! } : e);
  // (one between two bonds from a metal to one ring, now one bond: from that one to the gap where the bond it went to was, the metal and
  //  the ring's atom, so that it still says from where to where)
  const drawnBonds = new Map(toRing.size ? doc.model.bonds.map((b) => [b.id, b]) : []);
  const endsOnRing = (ends: Relation["ends"]): Relation["ends"] => {
    const [from, to] = ends.map(onRing);
    const was = ends[1] && "bond" in ends[1] ? drawnBonds.get(ends[1].bond) : undefined;
    return was && sameRef(from, to) && !sameRef(ends[0], ends[1]) ? [from, { gap: [was.a, was.b] }] : ends.map(onRing);
  };
  const relations = toRing.size ? laidAgain?.map((r) => (r.ends.some((e) => onRing(e) !== e) ? { ...r, ends: endsOnRing(r.ends) } : r)) : laidAgain;
  return relationsOn({ ...doc, nextId, model: { atoms, bonds }, ...(relations ? { relations } : {}) }, doc);
}

/** An atom that stands for itself alone: an element's (its H with it), or a label for a group of one atom (Me). */
function oneAtom(a: Atom): boolean {
  return isElementSymbol(a.el) || (a.abbrev ?? abbreviationStructure(a.el))?.atoms.length === 1;
}

/** What an atom drawn in the place of `a` keeps of its look: its label bold (*Label weight*), as a group is drawn out of a label or written as one. */
const asBold = (a: Pick<Atom, "weight">): Pick<Atom, "weight"> => (a.weight ? { weight: a.weight } : {});

/**
 * An abbreviation drawn out as the atoms it stands for - as the file gave
 * them, turned to where its bond goes now, or the dictionary's, laid out
 * on from that bond - the labelled atom become the one it is attached by,
 * its bonds out leaving from the atoms they did. One undo step. Given a
 * `group`, that group is drawn out in its place, laid out as the
 * dictionary's are: what Enumerate joins each R group by
 * (workflow/enumerate), one function for both. Set down clear of the
 * labels as `style` draws them: the page's own, unless given (a structure
 * placed, drawn out in the style it is placed in - chem/cleanUp). A centre
 * whose arrangement the label does not say (SF4Cl's S) is marked "not
 * given" (chem/arrangementsMarked `labelsMarked`), and a double bond into
 * the label that could have an E and a Z is marked open, as the label
 * showed neither (lib/chem/openAtLabel) - but where the group lies as it
 * was drawn (`abbrev`), and the label not in line with that bond. Its
 * atoms and bonds take the label's colour and highlight, its atoms its
 * weight (`asBold`), and the atom it
 * is attached by its number shown; all of them stay a part of the
 * structure the label was a part of. `alone`: the layout of a label
 * bonded to nothing, made already (lib/chem/abbreviationPlace
 * `aloneInput`). `onward`: on the end atom of a chain, the group goes on
 * in the chain's zigzag, whichever way that is (utils/zigzag), as one
 * typed there and one drawn out by the label's menu do; one held as it was
 * drawn lies as it was drawn.
 */
export function expandAbbreviation(doc: WorkspaceDocument, id: number, group?: GroupStructure, style: DrawingStyle = styleOf(doc.style), alone?: Layout2D, onward = false): WorkspaceDocument {
  const atoms = doc.model.atoms;
  const a = atoms.find((x) => x.id === id);
  if (!a) return doc;
  const touching = doc.model.bonds.filter((b) => b.a === id || b.b === id);
  const all = standingBeside(doc.model)(id);
  const now = all[0] ?? null;
  const out = now && atoms.find((x) => x.id === now.id)!;
  // (laid out away from all the atom's bonds together - out of a ring, from a ring's atom, in the widest opening between its bonds - not on
  // along the first alone; bonded to nothing, as the molecule it makes alone: lib/chem/abbreviationPlace `placedStructure`)
  const inward = all.length === 1 ? now : all;
  // (bonded to one atom that is bonded to nothing else - one atom itself, not a label for more - laid out as the molecule's end: a
  // tert-butyl on tert-butanol's O, four ends, the upright cross Clean-up draws, not a group's trident)
  const end = all.length === 1 && out && !doc.model.bonds.some((b) => b !== touching[0] && (b.a === out.id || b.b === out.id)) && oneAtom(out);
  const laidOut = group ? placedStructure(group, inward, NOMINAL_BOND_LENGTH, !end, all.length ? undefined : alone) : a.abbrev ? null : placedAbbreviation(a, inward, NOMINAL_BOND_LENGTH, !end, all.length ? undefined : alone);
  // (one held as it was drawn, as it lies now: turned with its bond out)
  const s = !laidOut ? a.abbrev && heldAsItLies(a.abbrev, now) : onward && all.length === 1 && out ? onInZigzag(laidOut, { x: a.x - out.x, y: a.y - out.y }, chainBefore(doc.model, out, id)) : laidOut;
  if (!s || !s.atoms.length) return doc;
  const head = s.attach[0] ?? 0;
  let nextId = doc.nextId;
  const ids = s.atoms.map((_, k) => (k === head ? id : nextId++));
  const laid = s.atoms.map((p) => ({ x: a.x + p.x, y: a.y + p.y }));
  // (set down in free space - clear of the drawing's atoms, bonds and labels, out of the label's own ring - turned, or mirrored, only where
  // it is not as it was laid out: utils/expandPlace)
  const free = (() => {
    if (s.attach.length > 1 || s.haptic?.length) return laid;
    const group = laid.filter((_, k) => k !== head);
    if (!group.length) return laid;
    const mid = group.reduce((p, q) => ({ x: p.x + q.x / group.length, y: p.y + q.y / group.length }), { x: 0, y: 0 });
    const mirrorable = !s.bonds.some((b) => b.stereo && b.stereo !== "none") && !s.atoms.some((x) => x.stereoCentre);
    // (a centre at the atom it is attached by, shown with the bond out where it is: turned no farther than its wedges say the same)
    const atHead = s.atoms[head].stereoCentre || s.bonds.some((b) => b.narrow === head && (b.stereo === "up" || b.stereo === "down"));
    const own = s.bonds.flatMap((b) => (b.a1 === head || b.a2 === head ? [laid[b.a1 === head ? b.a2 : b.a1]] : [])).map((p) => ({ x: p.x - laid[head].x, y: p.y - laid[head].y }));
    const held = atHead && now && all.length === 1 ? turnsHeld(now, own) : undefined;
    const t = groupTurn(doc.model, id, laid[head], group, s.bonds.map((b) => [laid[b.a1], laid[b.a2]] as [{ x: number; y: number }, { x: number; y: number }]), { x: mid.x - laid[head].x, y: mid.y - laid[head].y }, style, mirrorable, held);
    if (!t.turn && !t.mirror) return laid;
    const h = laid[head];
    const ax = (() => {
      const l = ownMath.hypot(mid.x - h.x, mid.y - h.y) || 1;
      return { x: (mid.x - h.x) / l, y: (mid.y - h.y) / l };
    })();
    return laid.map((p) => {
      let x = p.x - h.x;
      let y = p.y - h.y;
      if (t.mirror) {
        const along = x * ax.x + y * ax.y;
        x = 2 * along * ax.x - x;
        y = 2 * along * ax.y - y;
      }
      return { x: h.x + x * ownMath.cos(t.turn) - y * ownMath.sin(t.turn), y: h.y + x * ownMath.sin(t.turn) + y * ownMath.cos(t.turn) };
    });
  })();
  const look = group ? {} : { ...(a.color ? { color: a.color } : {}), ...(a.highlight ? { highlight: a.highlight } : {}) };
  const atomOf = (k: number, placed: typeof laid): Atom => {
    const { x: _x, y: _y, z, stereoCentre, arrangementOpen: _open, ...chem } = s.atoms[k];
    return {
      id: ids[k],
      x: placed[k].x,
      y: placed[k].y,
      r: a.r,
      el: chem.el,
      // (a charge set at the label is its first atom's)
      ...(k === head && !group ? setAtLabel(a, !a.abbrev && all.length > 0) : {}),
      ...chemistry(chem),
      // (in the repeat units its label is in, whichever atom of the group it is: lib/chem/repeatCount)
      ...unitsOnto(chem.sgroups, a.sgroups),
      // (in perspective, as Clean-up draws a cage)
      ...(z != null ? { z } : {}),
      ...(stereoCentre != null ? { stereoCentre } : {}),
      ...look,
      ...(group ? {} : asBold(a)),
      ...(k === head && !group && a.numberShown ? { numberShown: a.numberShown } : {}),
      ...(!group && a.joined != null ? { joined: a.joined } : {}),
    };
  };
  const atomsAt = (placed: typeof laid) => [...atoms.map((x) => (x.id === id ? atomOf(head, placed) : takes.has(x.id) ? takenByLine(x, takes.get(x.id)!) : x)), ...s.atoms.flatMap((_, k) => (k !== head ? [atomOf(k, placed)] : []))];
  const order = new Map(touching.map((b, k) => [b.id, k]));
  // (the atoms beside it that take the pair it lends, each with the bond as it was drawn: their hydrogens as they were said on it)
  const takes = new Map<number, Bond>();
  const nextBonds = doc.model.bonds.map((b) => {
    const k = order.get(b.id);
    if (k == null) return b;
    const at = s.attach[k] ?? head;
    const to = ids[at];
    const moved = { ...(b.a === id ? { ...b, a: to } : { ...b, b: to }), ...(b.narrow === id ? { narrow: to } : {}) };
    const pi = s.haptic?.find((h) => h.star === at);
    if (pi) return { ...moved, endpoints: pi.atoms.map((e) => ids[e]), attach: "all" as const, coordination: true };
    const other = atoms.find((x) => x.id === (b.a === id ? b.b : b.a));
    if (!coordinatesDrawnOut(s, k, moved, other)) return moved;
    if (other) takes.set(other.id, b);
    return { ...moved, coordination: true };
  });
  // (a ligand of several C=C, cod, on the one bond it is drawn with: bound by each, as a file and its SMILES have it)
  if (touching.length === 1 && isMetal(elementBeside(all[0]) ?? ""))
    for (const at of s.attach.slice(1)) {
      const pi = s.haptic?.find((h) => h.star === at);
      if (pi) nextBonds.push({ id: nextId++, a: out!.id, b: ids[at], order: 1, stereo: "none", endpoints: pi.atoms.map((e) => ids[e]), attach: "all", coordination: true, ...look });
    }
  for (const b of s.bonds) {
    nextBonds.push({
      id: nextId++,
      a: ids[b.a1],
      b: ids[b.a2],
      order: b.order,
      stereo: b.stereo ?? "none",
      ...(b.narrow != null ? { narrow: ids[b.narrow] } : {}),
      ...(b.display ? { display: b.display } : {}),
      ...bondChem(b),
      ...(b.endpoints ? { endpoints: b.endpoints.map((e) => ids[e]) } : {}),
      ...look,
    });
  }
  // (one held as it was drawn left as it lies where, turned or mirrored, it would say another configuration
  //  - with the groups held by the labels beside it, left as they lie: chem/heldGroup)
  const at = (placed: typeof laid): Model => heldBesideKept(doc.model, { atoms: atomsAt(placed), bonds: nextBonds }, id);
  const asItLies = a.abbrev && !group && free !== laid ? at(laid) : null;
  const turned = at(free);
  const drawn = asItLies && !saySame(asItLies, turned, id) ? asItLies : turned;
  const opened = a.abbrev && !group ? openWhereInLine(drawn, new Set(ids)) : touching.length > 1 ? drawn : openAtLabel(drawn, touching.map((b) => b.id));
  const untold = new Set(ids.filter((_, k) => (!a.abbrev || group ? !s.arranged?.includes(k) : a.abbrev.atoms[k].arrangementOpen)));
  return { ...doc, nextId, model: labelsMarked(opened, untold), expanded: ids };
}

/**
 * Whether a label's bond `b`, its `k`-th, is a coordination bond once its group `s` is drawn out: to a pi system's star, a haptic bond, to
 * all its atoms; and of a donor that lends its pair to an atom that takes one (`other`), drawn as it was. Any other is the bond as drawn.
 */
export function coordinatesDrawnOut(s: Pick<GroupStructure, "attach" | "haptic" | "lends">, k: number, b: Pick<Bond, "dative">, other: Pick<Atom, "el" | "abbrev"> | undefined): boolean {
  const at = s.attach[k] ?? s.attach[0] ?? 0;
  return !!s.haptic?.some((h) => h.star === at) || (!!s.lends?.[k] && !b.dative && takesLabelPair(other));
}

/** A label drawn out by a Clean-up before it judges it (chem/cleanUp `drawnAfresh`): the label's atom, and the first id its atoms and bonds took. */
export type LabelDrawnOut = { at: number; from: number };

/**
 * Labels drawn out as a Clean-up drew them out to judge them (chem/cleanUp `drawnAfresh`): each as *Expand abbreviation* draws it out
 * (`expandAbbreviation`), its new atoms and bonds taking ids on from `from` - the ids they took there, so that what was laid out is
 * what is on the page, atom for atom. Where they lie is the layout's to say. No group is marked just drawn out (`expanded`): the
 * chemist drew none out.
 */
export function drawnOutAsJudged(doc: WorkspaceDocument, labels: readonly LabelDrawnOut[]): WorkspaceDocument {
  let out = doc;
  for (const l of labels) {
    const { expanded: _was, ...plain } = out;
    const from: WorkspaceDocument = { ...plain, nextId: l.from };
    const next = expandAbbreviation(from, l.at);
    if (next === from || !next.expanded) continue;
    const { expanded: _drawnOut, ...rest } = next;
    out = { ...rest, nextId: Math.max(out.nextId, next.nextId) };
  }
  if (out === doc) return doc;
  return doc.expanded ? { ...out, expanded: doc.expanded } : out;
}

/** The name of the step to undo a group typed in Quick Add's field makes, joined to an atom (`joinGroup`) or put down on its own. */
export const GROUP_STEP = "draw group";

/**
 * A group joined to the atom `atomId` by a new single bond and drawn out
 * as its atoms and bonds - typed in Quick Add's field with that atom
 * selected (utils/quickAddSmiles `putDownGroup`): the atom it is attached
 * by a bond out of `atomId` where there is room (utils/ringBySize
 * `bondOutOf`), the rest laid out on from that bond as an abbreviation
 * drawn out is (`expandAbbreviation`, one function for both), a chain
 * going on in its zigzag at either end of it. Where an atom
 * of it would lie on one drawn, and so read as bonded to it, that bond is
 * turned, as a ring's is (utils/ringBySize `waysOut`), the first way that
 * lays none so. The drawing as it was where there is no such atom.
 */
export function joinGroup(doc: WorkspaceDocument, atomId: number, group: GroupStructure): WorkspaceDocument {
  const from = doc.model.atoms.find((a) => a.id === atomId);
  const out = waysOut(doc.model, atomId);
  const head = group.atoms[group.attach[0] ?? 0];
  if (!from || !out || !head) return doc;
  const id = doc.nextId;
  const going = (way: number) => {
    const atom: Atom = { id, x: from.x + out.side * ownMath.cos(way), y: from.y + out.side * ownMath.sin(way), r: from.r, el: head.el };
    const bond: Bond = { id: id + 1, a: atomId, b: id, order: 1, stereo: "none" };
    return expandAbbreviation({ ...doc, nextId: id + 2, model: { ...doc.model, atoms: [...doc.model.atoms, atom], bonds: [...doc.model.bonds, bond] } }, id, group, undefined, undefined, true);
  };
  const clear = (d: WorkspaceDocument) => !onAnAtom(doc.model.atoms, d.model.atoms.filter((a) => a.id >= id), out.side);
  const first = going(out.ways[0]);
  let laid = clear(first) ? first : null;
  for (let k = 1; !laid && k < out.ways.length; k++) {
    const next = going(out.ways[k]);
    if (clear(next)) laid = next;
  }
  // (no abbreviation was drawn out: what Clean-up leaves drawn out after one stays as it was - store `justExpanded`)
  const { expanded: _drawnOut, ...joined } = laid ?? first;
  // (on a drawing with depth it stands where there is room, at no place: projections/shownByPlace)
  const model = centresMadeShown(joined.model, doc.model, atomId, id, false);
  return { ...joined, model, ...(doc.expanded ? { expanded: doc.expanded } : {}) };
}

/** Atoms to show as one, labelled `label` where the atom `at` is (chem/cleanUp). */
export type WrittenAsLabel = { atoms: readonly number[]; at: number; label: string };

/**
 * A Clean-up as it goes on the page, one edit (store `relayout`): the labels it drew out to judge them (`drawnOut`), the groups it
 * writes by their names (`labels`), and the layout of the drawing with both made (`change`). One record, each of the three always
 * given: a group written by name may hold atoms a label was drawn out as, so that the layout put on the page without them would lose
 * the rest of what the label stood for. What passes a Clean-up on passes on the record.
 */
export type LaidAnew = { change: Relayout; labels: readonly WrittenAsLabel[]; drawnOut: readonly LabelDrawnOut[] };

/**
 * Groups written by their labels, as Clean-up writes them: each group's
 * atoms - with one bond to the rest of the drawing, from `at`, or none, a
 * whole ion written as its formula - shown as the one atom `at`, labelled,
 * standing for the group as the label does (drawn out again as the
 * dictionary draws it). A group that is not so attached is left as it is.
 * A double bond into a label carries no mark of an open E or Z: a label
 * shows neither (lib/chem/openAtLabel). A label takes the colour, the
 * highlight and the number shown of the atom it stands at: Clean-up writes
 * a group of one look only. It stays a part of the structure the atom was
 * a part of (`Atom.joined`). Words that name the structure by an atom of
 * the group name it by the label's.
 */
export function writtenAsLabels(doc: WorkspaceDocument, groups: readonly WrittenAsLabel[]): WorkspaceDocument {
  let captions = doc.captions;
  // (gone through once for all the groups, however many: each group looks at its own atoms and the bonds on them, never at the whole page)
  const atoms = new Map(doc.model.atoms.map((a) => [a.id, a]));
  const bonds = new Map(doc.model.bonds.map((b) => [b.id, b]));
  const on = new Map<number, number[]>();
  for (const b of groups.length ? doc.model.bonds : [])
    for (const id of new Set([b.a, b.b, ...(b.endpoints ?? [])])) {
      const there = on.get(id);
      if (there) there.push(b.id);
      else on.set(id, [b.id]);
    }
  let written = false;
  for (const g of groups) {
    const ids = new Set(g.atoms);
    const its = [...new Set(g.atoms.flatMap((id) => on.get(id) ?? []))].flatMap((id) => bonds.get(id) ?? []);
    const crossing = its.filter((b) => ids.has(b.a) !== ids.has(b.b) || b.endpoints?.some((e) => ids.has(e) !== ids.has(b.a)));
    const here = atoms.get(g.at);
    if (crossing.length > 1 || (crossing.length === 1 && ![crossing[0].a, crossing[0].b].includes(g.at)) || !here) continue;
    written = true;
    // (a group named as an element is - Ts, Ac, Pr - holds the group: not the element)
    const outside = crossing.length ? (crossing[0].a === g.at ? crossing[0].b : crossing[0].a) : null;
    const there = outside == null ? undefined : atoms.get(outside);
    const toward = there ? { x: there.x - here.x, y: there.y - here.y } : null;
    const held = isElementSymbol(g.label) ? placedAbbreviation(g.label, toward, NOMINAL_BOND_LENGTH) : null;
    for (const id of ids) if (id !== g.at) atoms.delete(id);
    atoms.set(g.at, { id: here.id, x: here.x, y: here.y, r: here.r, el: g.label, ...(here.color ? { color: here.color } : {}), ...(here.highlight ? { highlight: here.highlight } : {}), ...asBold(here), ...(here.numberShown ? { numberShown: here.numberShown } : {}), ...(here.joined != null ? { joined: here.joined } : {}), ...(held ? { abbrev: { ...held, ...(toward ? { toward } : {}) } } : {}) });
    for (const b of its) {
      if (ids.has(b.a) && ids.has(b.b)) bonds.delete(b.id);
      else if (ids.size > 1 && b.order === 2 && b.stereo === "either" && ids.has(b.a) !== ids.has(b.b)) bonds.set(b.id, { ...b, stereo: "none" as const });
    }
    if (captions?.some((c) => c.of && "atom" in c.of && c.of.atom !== g.at && ids.has(c.of.atom)))
      captions = captions.map((c) => (c.of && "atom" in c.of && ids.has(c.of.atom) ? { ...c, of: { atom: g.at } } : c));
  }
  if (!written) return doc;
  const model = { atoms: doc.model.atoms.flatMap((a) => atoms.get(a.id) ?? []), bonds: doc.model.bonds.flatMap((b) => bonds.get(b.id) ?? []) };
  return relationsOn({ ...doc, model, ...(captions ? { captions } : {}) }, doc);
}

/**
 * The atoms `ids` - a group with one bond to the rest of the drawing - shown
 * as one atom labelled `label` where the group is attached, holding them as
 * its abbreviation does (`abbrev`), so that *Expand abbreviation* draws them
 * out again as they were. Unchanged where the atoms are not such a group.
 */
export function contractToAbbreviation(
  doc: WorkspaceDocument,
  ids: ReadonlySet<number>,
  label: string,
): WorkspaceDocument {
  const inside = doc.model.atoms.filter((a) => ids.has(a.id));
  const crossing = doc.model.bonds.filter((b) => ids.has(b.a) !== ids.has(b.b));
  // (nor a group holding one of its own: its atom's group would be lost, and a Pr held as propyl come back praseodymium - expanded
  //  first, as the selection's check asks: chem/abbreviationFromSelection)
  if (!inside.length || crossing.length !== 1 || inside.some((a) => a.abbrev)) return doc;
  // (nor one with a repeat unit in it, whose count a label does not say; the units the whole group is in, its label is in)
  if (holdsUnit(inside)) return doc;
  const units = inside[0].sgroups?.filter(isRepeated) ?? [];
  const out = crossing[0];
  const attachId = ids.has(out.a) ? out.a : out.b;
  const att = inside.find((a) => a.id === attachId)!;
  const other = doc.model.atoms.find((a) => a.id === (attachId === out.a ? out.b : out.a))!;
  const index = new Map(inside.map((a, i) => [a.id, i]));
  const inner = doc.model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
  const abbrev = {
    atoms: inside.map((a) => {
      const { abbrev: _abbrev, ...chem } = chemistry(withoutUnits(a));
      const open = arrangementMarked(a, doc.model.atoms, doc.model.bonds);
      return { el: a.el, ...chem, x: a.x - att.x, y: a.y - att.y, ...(open ? { arrangementOpen: true as const } : {}) };
    }),
    bonds: inner.map((b) => ({
      a1: index.get(b.a)!,
      a2: index.get(b.b)!,
      order: b.order,
      ...(b.stereo && b.stereo !== "none" ? { stereo: b.stereo } : {}),
      ...(b.narrow != null && index.has(b.narrow) ? { narrow: index.get(b.narrow)! } : {}),
      ...bondChem(b),
      // (a haptic bond's ends by index, as an abbreviation keeps them)
      ...(b.endpoints ? { endpoints: b.endpoints.map((e) => index.get(e)!).filter((e) => e != null) } : {}),
    })),
    attach: [index.get(attachId)!],
    toward: { x: other.x - att.x, y: other.y - att.y },
  };
  const atoms = doc.model.atoms
    .filter((a) => !ids.has(a.id) || a.id === attachId)
    .map((a) => (a.id === attachId ? { id: a.id, x: a.x, y: a.y, r: a.r, el: label, ...asBold(a), ...(units.length ? { sgroups: units } : {}), abbrev } : a));
  const bonds = doc.model.bonds.filter((b) => !(ids.has(b.a) && ids.has(b.b)));
  return relationsOn({ ...doc, model: { atoms, bonds } }, doc);
}

/**
 * The group a label names, laid out to hang where the atom `id` hangs - its
 * bond out turned toward the atom it is bound to - as the atom's own
 * (`abbrev`): what a group named as an element is holds, so that it is the
 * group and not the element (Ac, Pr, Ts, Fm, At).
 */
export function groupHeldAt(doc: WorkspaceDocument, id: number, label: string): AtomChem["abbrev"] {
  const a = doc.model.atoms.find((x) => x.id === id);
  const touching = doc.model.bonds.filter((b) => b.a === id || b.b === id);
  const out = a && touching[0] ? doc.model.atoms.find((x) => x.id === (touching[0].a === id ? touching[0].b : touching[0].a)) : undefined;
  const toward = a && out ? { x: out.x - a.x, y: out.y - a.y } : null;
  const s = placedAbbreviation(label, toward, NOMINAL_BOND_LENGTH);
  return s ? { ...s, ...(toward ? { toward } : {}) } : undefined;
}

/**
 * An atom's chemistry set anew - its element or label, charge, radical and
 * isotope, each left off where it has none - leaving where it is alone.
 */
export function setAtomChemistry(
  doc: WorkspaceDocument,
  id: number,
  chem: AtomChem,
  /** What was typed, where the label it was read as is not it (`Atom.typed`). */
  typed?: string,
): WorkspaceDocument {
  const atoms = doc.model.atoms;
  const index = atoms.findIndex((a) => a.id === id);
  if (index < 0) return doc;
  const was = atoms[index];
  // (all of what it is: what is given is the atom it is made - a new label
  // leaves no abbreviation, list or Rgroup of the old one behind)
  const same =
    was.el === chem.el &&
    JSON.stringify(chemistry(was)) === JSON.stringify(chemistry(chem)) &&
    was.typed === typed;
  if (same) return doc;
  const {
    charge: _q,
    radical: _r,
    isotope: _i,
    rgroups: _g,
    list: _l,
    valence: _v,
    hCount: _h,
    abbrev: _a,
    shown: _s,
    chargeAt,
    typed: _t,
    ...rest
  } = was;
  const next = atoms.slice();
  // (a charge put by hand stays where it was put while there is a charge - or a radical's dots - to put)
  const marked = (chem.charge ?? 0) !== 0 || !!chem.radical;
  next[index] = { ...rest, el: chem.el, ...chemistry(chem), ...(marked && chargeAt ? { chargeAt } : {}), ...(typed != null ? { typed } : {}) };
  const model = { atoms: next, bonds: doc.model.bonds };
  // (another element or group on a drawing with depth can make a centre, open: projections/shownByPlace)
  const other = was.el !== chem.el || was.isotope !== chem.isotope || was.abbrev !== chem.abbrev;
  return { ...doc, model: other ? centresChangedShown(model, doc.model, id) : model };
}

/**
 * `doc` with bond `bondId` said to be in front of bond `otherId`, or behind it, where the two cross - said again where it holds, no gap there
 * (chem/crossings `orderedCrossing`): a look, the bond behind drawn with a gap.
 */
export function orderCrossing(doc: WorkspaceDocument, bondId: number, otherId: number, how: "front" | "behind"): WorkspaceDocument {
  const model = orderedCrossing(doc.model, bondId, otherId, how);
  return model === doc.model ? doc : { ...doc, model };
}

/**
 * `now`, bond `was` drawn another way, lending on the pair it lent (lib/chem/perception/lentBond `pairKept`), and the atoms of the drawing
 * then: as they are, but where a pair is kept by the charges of its two ends (an arrow to an oxygen made a wedge).
 */
function pairOnwards(atoms: Atom[], was: Bond, now: Bond): Atom[] {
  const ends = [was.a, was.b].map((id) => atoms.find((a) => a.id === id));
  const kept = pairKept({ ...was, a: 0, b: 1 }, { ...now, a: 0, b: 1 }, ends.map((a) => ({ el: a?.el ?? "" })));
  if (!kept) return atoms;
  if (kept.as !== "charged") {
    const [a, b] = kept.a === 0 ? [was.a, was.b] : [was.b, was.a];
    Object.assign(now, { a, b }, kept.as === "dative" ? { dative: true } : { coordination: true });
    return atoms;
  }
  const [donor, taker] = ends;
  if ((donor?.charge ?? 0) > 0 && (taker?.charge ?? 0) < 0) return atoms;
  // (a valence either states counts the bond now, and counted none for the arrow: molecule.setValenceOrder)
  const by = new Map([[was.a, 1], [was.b, -1]]);
  return atoms.map((a) => {
    const more = by.get(a.id);
    if (!more) return a;
    const { charge: had = 0, ...rest } = a;
    return { ...rest, ...(had + more ? { charge: had + more } : {}), ...(a.valence != null ? { valence: a.valence + 1 } : {}) };
  });
}

export function updateBond(
  doc: WorkspaceDocument,
  id: number,
  patch: Partial<Bond>,
): WorkspaceDocument {
  const bonds = doc.model.bonds;
  const index = bonds.findIndex((b) => b.id === id);
  if (index < 0) return doc;
  const bond = bonds[index];
  const merged = { ...bond, ...patch };
  const unchanged = (Object.keys(patch) as (keyof Bond)[]).every(
    (key) => bond[key] === merged[key],
  );
  if (unchanged) return doc;
  let atoms = doc.model.atoms;
  // A bond whose order or stereo is changed is the bond it is made: what
  // a file said it was besides - a query, a hydrogen or a coordination
  // bond, a double bond of either configuration - goes with the change; but
  // not the pair it lends, drawn a wedge or plain again (lentBond `pairKept`).
  if ("order" in patch || "stereo" in patch) {
    for (const key of ["query", "hydrogen", "coordination"] as const) {
      if (!(key in patch)) delete merged[key];
    }
    if (!("coordination" in patch)) atoms = pairOnwards(atoms, bond, merged);
    // (and that it was a quadruple bond, with its order: made a triple again, it is one)
    if ("order" in patch && !patch.quadruple) delete merged.quadruple;
    if (merged.order !== 2 && merged.stereo === "either") merged.stereo = "none";
    // (a wedge, hashes or a wavy line say something of a single bond's end
    // alone: a double or triple bond made one, or given one, carries none -
    // the API put them there, and a file or Clean-up then read a wedge on
    // a multiple bond)
    if (merged.order !== 1 && (merged.stereo === "up" || merged.stereo === "down" || merged.stereo === "wavy")) merged.stereo = "none";
  }
  const next = bonds.slice();
  next[index] = merged;
  // (a projection's group made linear by this order - a nitrile, an alkyne on a ring atom of the tool's - drawn straight on: projections/extend)
  if ("order" in patch && merged.order !== bond.order && merged.order >= 2) {
    for (const end of [merged.a, merged.b]) {
      const moved = straightenedGroup({ atoms, bonds: next }, end);
      if (moved) atoms = atoms.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)! } : a));
    }
  }
  const model = { atoms, bonds: next };
  // (a double bond out of a drawing with depth made single: the centre it makes has its group between its two places - projections/shownByPlace)
  return { ...doc, model: merged.order === 1 && bond.order > 1 ? centresMadeShown(model, doc.model, bond.a, bond.b, false) : model };
}

/**
 * Drops the dragged atom onto another one: the bonds that pointed at it are
 * rewired to the target. Only where no bond is lost by it (`mayBecome`): an
 * atom it is bonded to, or shares a neighbour with, is left as it is.
 */
export function replaceDraggedAtomWith(
  doc: WorkspaceDocument,
  movingId: number,
  targetId: number,
): WorkspaceDocument {
  if (!mayBecome(doc.model, movingId, targetId)) return doc;
  const bonds = doc.model.bonds.map((b) =>
    b.a !== movingId && b.b !== movingId
      ? b
      : // (a wedge narrow at the atom dragged, narrow at the one it was dropped on)
        { ...(b.a === movingId ? { ...b, a: targetId } : { ...b, b: targetId }), ...(b.narrow === movingId ? { narrow: targetId } : {}) },
  );
  const atoms = doc.model.atoms.filter((a) => a.id !== movingId);
  // (its electron-pushing arrows with it: an end on the atom dragged now on
  // the one it was dropped on, and those on a bond that collapsed, or come
  // to point at where they leave, gone - as a delete leaves them)
  const merged = relationsOn({ ...doc, model: { atoms, bonds } }, doc, new Map([[movingId, targetId]]));
  // (and the fill and the circle of each ring it was in: the ring's still, the atom dropped on in its place)
  const nowOf = (id: number) => (id === movingId ? targetId : id);
  return { ...merged, aromaticRings: ringsRenumbered(doc.aromaticRings, nowOf), ...(doc.ringFills ? { ringFills: ringsRenumbered(doc.ringFills, nowOf) } : {}) };
}

// --- whole-model operations ------------------------------------------------

/**
 * Replaces the content, e.g. opening a file: one undo step for the import. Its counter of ids goes on from past every id the drawing
 * has - its atoms', their Sgroups' and its bonds' - and past `counted`, the counter a workspace's file kept: an id given before it was
 * saved and since taken away is not given again (docs/REFERENCES.md, *Ids*).
 */
export function replaceModel(
  doc: WorkspaceDocument,
  given: Model & NamedBeside,
  counted = 1,
): WorkspaceDocument {
  // (the arrows between atoms a MOL or SD file wrote as data on its atoms: arrows again - utils/relations `linksRead`)
  const next = linksRead(given);
  const maxId = idsOf(next).reduce((most, id) => Math.max(most, id || 0), 0);
  // (nor has a slide cut from it steps on what comes)
  const { slidesCut: _, ...page } = withoutDrawing(doc);
  return {
    // (the page's slides stay, without the steps of what the file takes the place of: its atoms and arrows may have the same ids)
    ...page,
    ...Object.fromEntries(Object.entries(AS_REPLACED).flatMap(([kind, how]) => (how === "goes" ? [[kind, []]] : []))),
    // (which record each stack of drawings shows is the view's, not the document's)
    // (a structure of several parts whose number holds one piece only - read so from a file - is that piece alone: utils/joinedParts)
    model: joinsSettled({ atoms: unmarked(next.atoms), bonds: next.bonds.slice() }),
    nextArrowId: 1,
    nextPlusId: 1,
    ...relationsOpened(next.relations, next),
    nextCaptionId: 1,
    nextCycleId: 1,
    nextShapeId: 1,
    nextMolecule3dId: 1,
    structureMaps: [],
    nextStructureMapId: 1,
    wires: [],
    nextWorkflowId: 1,
    aromaticEnabled: false,
    aromaticRings: { ...(next.aromaticRings ?? {}) },
    ringFills: { ...(next.ringFills ?? {}) },
    nextId: Math.max(1, maxId + 1, counted),
  };
}

/** Every id a drawing's atoms, their Sgroups (each once, however many atoms share it) and its bonds are known by. */
function idsOf(m: Model): number[] {
  const groups = new Set(m.atoms.flatMap((a) => (a.sgroups ?? []).map((g) => g.id)));
  return [...m.atoms.map((a) => a.id), ...groups, ...m.bonds.map((b) => b.id)];
}

/** Whether none of `next`'s ids is one of `model`'s already, and none twice in it: it may be added on them. */
function ownIdsFree(model: Model, next: Model): boolean {
  const used = new Set(idsOf(model));
  const mine = idsOf(next);
  return new Set(mine).size === mine.length && mine.every((id) => !used.has(id));
}

/**
 * Adds another structure alongside the current one, renumbering its ids -
 * or, `keep`, on its own ids where none of them is the document's already
 * (a structure held off the page laid out again, workflow/held: what was
 * worked out from it names its atoms by them), renumbered where any is.
 */
export function appendModel(doc: WorkspaceDocument, given: Model & NamedBeside, keep = false): WorkspaceDocument {
  return modelAppended(doc, given, keep).doc;
}

/**
 * `appendModel`, with the new number of each atom, bond and group by its
 * old one - for whatever else comes with the structure and names them (a
 * paste's words, molecules in 3D, cycles and records): never counted on
 * from the document's next number, as an atom may be left out (a haptic
 * bond's star that came without its ring: utils/renumbered).
 */
export function modelAppended(doc: WorkspaceDocument, given: Model & NamedBeside, keep = false): { doc: WorkspaceDocument; to: Numbers } {
  // (an orbital free on the page comes with no atom: utils/orbitals)
  if (given.atoms.length === 0 && given.bonds.length === 0 && !freeOrbitals(given.relations ?? []).length) return { doc, to: { atoms: new Map(), bonds: new Map(), groups: new Map() } };
  // (the arrows between atoms a MOL or SD file wrote as data on its atoms: arrows again - utils/relations `linksRead`)
  const next = linksRead(given);
  const own = keep && ownIdsFree(doc.model, next);
  // (on ids past the document's, with everything in it that names one of its atoms or bonds; a stack of drawings it brings and a
  //  structure of several parts numbered after the document's own, joining nothing here - utils/renumbered)
  const first = { id: doc.nextId, joined: freshJoined(doc.model.atoms), stack: freshRecordsId(doc.model.atoms) };
  const { model: added, to, next: after } = renumbered(next, first, own);
  // (its rings' fills and circles with it, by its atoms' new ids)
  const { ringFills: fills, aromaticRings: named } = besideOn(next, to);
  // (not on a page whose every aromatic ring has a circle, `aromaticEnabled`: they have theirs there, and one ring named would take it off all the others)
  const everyRing = doc.aromaticEnabled && !Object.values(doc.aromaticRings).some(Boolean);
  const circles = everyRing ? undefined : named;
  return {
    doc: {
      ...doc,
      nextId: after.id,
      model: { atoms: [...doc.model.atoms, ...added.atoms], bonds: [...doc.model.bonds, ...added.bonds] },
      // (its electron-pushing arrows and arrows between atoms with it, on its atoms' and bonds' new ids)
      ...relationsAdded(doc, next.relations, to),
      ...(fills ? { ringFills: { ...(doc.ringFills ?? {}), ...fills } } : {}),
      ...(circles ? { aromaticRings: { ...doc.aromaticRings, ...circles } } : {}),
    },
    to,
  };
}

// --- arrows and pluses ----------------------------------------------------

/**
 * The arrows and "+" signs a file or a paste brings with it, where they lie
 * once placed: given ids of the document's own as they are added.
 */
export type ImportedScheme = {
  arrows?: Omit<Arrow, "id">[];
  pluses?: Omit<Plus, "id">[];
  /** Shapes, from the back. */
  shapes?: Omit<Shape, "id">[];
  /** Catalytic cycles. */
  cycles?: Omit<Cycle, "id">[];
  /** Words, each over or under an arrow it brings by its place among them (`arrowAt`), where it is - or belonging to a structure: an atom by its id here, a molecule in 3D by its place among those it brings - or the words of an arrow of a cycle it brings, that cycle by its place among them. */
  captions?: (Omit<Caption, "id" | "arrow"> & { arrowAt?: number })[];
  /** The numbers a PDF gives the structures put down from it, each by an atom's place among those that come with it (utils/compoundNumbers `paperNumbered`). */
  numbers?: (PaperNumber & { at: number })[];
  /** Molecules in 3D a file brings, where they are to stand - and, where it says, the frame each shows (an optimisation's last). */
  molecules3d?: (Omit<Molecule3D, "id"> & { frame?: number; list?: CarriedList; shown?: true })[];
};

/** The arrows and pluses drawn with a part - a paste, a document's record - as a scheme to add. */
export function schemeOf(part: Drawn): ImportedScheme {
  return {
    arrows: (part.arrows ?? []).map(({ id: _id, ...a }) => a),
    pluses: (part.pluses ?? []).map(({ id: _id, ...p }) => p),
    shapes: (part.shapes ?? []).map(({ id: _id, ...s }) => s),
    cycles: (part.cycles ?? []).map(({ id: _id, ...c }) => c),
    captions: (part.captions ?? []).map(({ id: _id, arrow, ...c }) => {
      const at = arrow == null ? -1 : (part.arrows ?? []).findIndex((a) => a.id === arrow);
      // (the words of a cycle's arrow, that cycle by its place among those brought - of one not brought, free)
      const { branch, ...rest } = c;
      const cy = branch ? (part.cycles ?? []).findIndex((x) => x.id === branch.cycle) : -1;
      return { ...rest, ...(at >= 0 ? { arrowAt: at } : {}), ...(branch && cy >= 0 ? { branch: { ...branch, cycle: cy } } : {}) };
    }),
    // (how one was turned, and its frame, are the view's: not the document's)
    molecules3d: (part.molecules3d ?? []).map(({ turn: _turn, frame: _frame, list: _list, ...m }) => m),
  };
}

/** `doc` with the scheme's arrows and pluses added, if it brought any. */
export function withImportedScheme(
  doc: WorkspaceDocument,
  scheme?: ImportedScheme,
): WorkspaceDocument {
  let next = doc;
  // (the words over an arrow it brings are over that arrow, as it is numbered here)
  const firstArrow = doc.nextArrowId;
  for (const { x, y, angle, length, ...rest } of scheme?.arrows ?? []) next = addArrow(next, x, y, angle, length, rest);
  for (const p of scheme?.pluses ?? []) next = addPlus(next, p.x, p.y);
  for (const sh of scheme?.shapes ?? []) next = addShape(next, sh);
  // (and the words of a cycle's arrow it brings are of that arrow, its cycle as it is numbered here)
  const firstCycle = next.nextCycleId ?? 1;
  for (const cy of scheme?.cycles ?? []) next = addCycle(next, cy);
  // (and words that belong to a molecule in 3D it brings, by its place among them, to that molecule as it is numbered here)
  const first3d = doc.nextMolecule3dId ?? 1;
  const brought = scheme?.molecules3d?.length ?? 0;
  for (const { arrowAt, of, branch, ...c } of scheme?.captions ?? []) {
    const owner = of && "molecule" in of ? (of.molecule < brought ? { molecule: first3d + of.molecule } : undefined) : of;
    const by = branch && branch.cycle < (scheme?.cycles?.length ?? 0) ? { ...branch, cycle: firstCycle + branch.cycle } : undefined;
    next = addCaption(next, { ...c, ...(arrowAt != null ? { arrow: firstArrow + arrowAt } : owner ? { of: owner } : by ? { branch: by } : {}) });
  }
  // (the frame each shows is the canvas's to keep, not the document's; a
  // stack it brings, numbered after the document's own - utils/stacks)
  // (a stack of one - one pasted out of its stack - is that molecule alone)
  const counts = new Map<number, number>();
  for (const m of scheme?.molecules3d ?? []) if (m.stack) counts.set(m.stack.id, (counts.get(m.stack.id) ?? 0) + 1);
  const stacks = new Map<number, number>();
  // (and a superposition it brings, numbered after the page's own likewise - a structure of one, brought alone, by itself: utils/superposition3d)
  for (const { frame: _frame, list: _list, shown: _shown, stack, ...m } of superposedAnew(scheme?.molecules3d ?? [], next.molecules3d ?? [])) {
    if (stack && (counts.get(stack.id) ?? 0) > 1 && !stacks.has(stack.id)) stacks.set(stack.id, freshStackId(next.molecules3d ?? []));
    const id = stack ? stacks.get(stack.id) : undefined;
    next = withMolecules3d(next, [stack && id != null ? { ...m, stack: { ...stack, id } } : m]);
  }
  return next;
}

// --- molecules in 3D ---------------------------------------------------------

export function addMolecule3d(doc: WorkspaceDocument, m: Omit<Molecule3D, "id">): WorkspaceDocument {
  return addMolecules3d(doc, [m]);
}

/** Molecules in 3D added at once, each given the next id in turn: the page's molecules copied once, however many. What is made of a structure of a superposition - a copy of it with an angle set, what a step makes of it - is no structure of that superposition. */
export function addMolecules3d(doc: WorkspaceDocument, ms: readonly Omit<Molecule3D, "id">[]): WorkspaceDocument {
  return withMolecules3d(doc, ms.map(byItself));
}

function withMolecules3d(doc: WorkspaceDocument, ms: readonly Omit<Molecule3D, "id">[]): WorkspaceDocument {
  if (!ms.length) return doc;
  const first = doc.nextMolecule3dId ?? 1;
  return { ...doc, molecules3d: [...(doc.molecules3d ?? []), ...ms.map((m, i) => ({ ...m, id: first + i }))], nextMolecule3dId: first + ms.length };
}

/**
 * What readers chosen to read an output as well found in it (lib/calc/
 * readings), joined to each molecule read from that output - by its
 * SHA-256 - that has not got it yet: each reader's results, kept as its
 * own, where the atoms it read are the molecule's, in the same order; what
 * belongs to frames only where it read as many; and a reader that could not
 * read it, said. The document as it was where there is nothing to join.
 */
/**
 * What a reader read of one job of a file that holds several: the job of
 * that number, where it read the file job by job; where it read the file as
 * one, that - its end - for the last job, and nothing for the others.
 * Where the molecule is no job of several, what it read.
 */
export function readingOfJob(found: Found, job: CalcInfo["job"]): Found | null {
  if (!job) return found;
  const jobs = Array.isArray(found.output.jobs) && found.output.jobs.length > 1 ? found.output.jobs : null;
  if (!jobs) return job.number === job.of ? found : null;
  const own = jobs.find((j) => j.job?.number === job.number);
  return own ? { ...found, output: own } : null;
}

export function withReadings(doc: WorkspaceDocument, bySource: Readonly<Record<string, readonly (Found | Unread)[]>>): WorkspaceDocument {
  let changed = false;
  const molecules3d = (doc.molecules3d ?? []).map((m) => {
    const readings = m.calc?.source ? bySource[m.calc.source.sha256] : undefined;
    if (!m.calc || !readings?.length) return m;
    let calc = m.calc;
    for (const found of readings) {
      // (a reader as a molecule keeps it: its id, then its version)
      const has = calc.readers.some((x) => x === found.from || x.startsWith(`${found.from} `)) || calc.unread?.some((u) => u.from === found.from);
      if (has) continue;
      // (of a file of several jobs, what the reader read of this molecule's job)
      const r = "why" in found ? found : readingOfJob(found, m.calc.job);
      if (!r) continue;
      const atoms = m.atoms.map((a) => a.el);
      if ("why" in r || !sameAtoms(r.output.atoms, atoms)) {
        const why = "why" in r ? r.why : "it read other atoms";
        calc = { ...calc, unread: [...(calc.unread ?? []), { from: r.from, why }] };
      } else {
        const frames = 1 + (m.frames?.length ?? 0);
        const read = (r.output.frames ?? []).filter((f) => Array.isArray(f) && f.length === 3 * atoms.length).length;
        const results = inMenosForm(readResults(r.output.results, atoms.length, read === frames ? frames : 0, r.from), r.output);
        calc = { ...calc, readers: [...calc.readers, readerLine(r)], results: [...(calc.results ?? []), ...results] };
      }
    }
    if (calc === m.calc) return m;
    changed = true;
    return { ...m, calc };
  });
  return changed ? { ...doc, molecules3d } : doc;
}

/** A molecule in 3D tied to a drawing atom by atom (`drawnFrom`), the drawing as it is now (`drawnAs`). */
export function linkMolecule3d(doc: WorkspaceDocument, id: number, drawnFrom: (number | null)[], drawnAs: string): WorkspaceDocument {
  return {
    ...doc,
    molecules3d: (doc.molecules3d ?? []).map((m) => (m.id === id ? { ...m, drawnFrom, drawnAs } : m)),
  };
}

export function moveMolecule3d(doc: WorkspaceDocument, id: number, at: { x: number; y: number; z?: number }): WorkspaceDocument {
  return moveMolecules3d(doc, [{ id, at }]);
}

/**
 * Molecules in 3D moved: each to where `moves` says - and as high above the
 * page as it says, or as high as it was.
 */
export function moveMolecules3d(
  doc: WorkspaceDocument,
  moves: { id: number; at: { x: number; y: number; z?: number } }[],
): WorkspaceDocument {
  // (one of a superposition moved, all of it with it: utils/superposition3d)
  const to = new Map(movedAsOne(doc.molecules3d ?? [], new Map(moves.map((m) => [m.id, m.at]))));
  // (one of a stack moved, the rest of it with it: they stand in one place - utils/stacks)
  const all = doc.molecules3d ?? [];
  const by = new Map<number, { dx: number; dy: number }>();
  for (const m of all) {
    const at = to.get(m.id);
    if (at && m.stack && !m.stack.spread && !by.has(m.stack.id)) by.set(m.stack.id, { dx: at.x - m.at.x, dy: at.y - m.at.y });
  }
  for (const m of all) {
    const d = m.stack && !m.stack.spread && !to.has(m.id) ? by.get(m.stack.id) : undefined;
    if (d) to.set(m.id, { x: m.at.x + d.dx, y: m.at.y + d.dy });
  }
  return {
    ...doc,
    molecules3d: all.map((m) => {
      const at = to.get(m.id);
      if (!at) return m;
      const z = at.z ?? m.at.z;
      return { ...m, at: { x: at.x, y: at.y, ...(z != null ? { z } : {}) } };
    }),
  };
}

/** Molecules joined as one, `made` of them: the first of them in the page's order made it, where it stands, and the rest gone, a slide's steps on them on that one - nothing where fewer than two are there. */
export function joinMolecules3d(doc: WorkspaceDocument, ids: readonly number[], made: (ms: Molecule3D[]) => Molecule3D): WorkspaceDocument {
  const want = new Set(ids);
  const ms = (doc.molecules3d ?? []).filter((m) => want.has(m.id));
  if (ms.length < 2) return doc;
  const one = made(ms);
  const rest = ms.slice(1).map((m) => m.id);
  const joined = removeMolecules3d(withMolecule3d(doc, ms[0].id, () => ({ ...one, id: ms[0].id })), rest);
  return putInPlace(joined, () => [{ was: rest.map((id) => ({ thing: "molecule", id })), now: [{ thing: "molecule", id: ms[0].id }] }]);
}

export function removeMolecule3d(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  return removeMolecules3d(doc, [id]);
}

export function removeMolecules3d(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  const kept = (doc.molecules3d ?? []).filter((m) => !gone.has(m.id));
  if (kept.length === (doc.molecules3d ?? []).length) return doc;
  return { ...doc, molecules3d: stacksLeft(kept) };
}

/** Molecules, a stack left with one of them being that molecule alone. */
function stacksLeft(kept: readonly Molecule3D[]): Molecule3D[] {
  const left = new Map<number, number>();
  for (const m of kept) if (m.stack) left.set(m.stack.id, (left.get(m.stack.id) ?? 0) + 1);
  return kept.map((m) => {
    if (!m.stack || (left.get(m.stack.id) ?? 0) > 1) return m;
    const { stack: _alone, ...rest } = m;
    return rest;
  });
}

/** `doc` with its molecules in 3D made others; itself where they are as they were. */
const withThese3d = (doc: WorkspaceDocument, molecules: readonly Molecule3D[]): WorkspaceDocument =>
  molecules === doc.molecules3d ? doc : { ...doc, molecules3d: molecules as Molecule3D[] };

/** The structures laid on each other as an edit leaves them (utils/superposition3d `superpositionsSettled`). */
const superpositionsHeld = (doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument =>
  doc.molecules3d ? withThese3d(doc, superpositionsSettled(doc.molecules3d, before.molecules3d ?? [])) : doc;

/** Molecules laid on `stays`, each as `laid` says, by id: one superposition (utils/superposition3d `superposedOn`); `frames`, the frame each shows, and `turn`, how the one that stays is turned. */
export function superposeMolecules3d(doc: WorkspaceDocument, stays: number, laid: ReadonlyMap<number, Superposition>, frames: Readonly<Record<number, number>> = {}, turn?: Turn3D): WorkspaceDocument {
  const now = superposedOn(doc.molecules3d ?? [], stays, laid, frames, turn);
  return now === doc.molecules3d ? doc : withThese3d(doc, stacksLeft(now));
}

/** A superposition undone, each of its structures standing by itself where `places` says, by id. */
export function separateSuperposed(doc: WorkspaceDocument, id: number, places: ReadonlyMap<number, { x: number; y: number }>): WorkspaceDocument {
  return withThese3d(doc, separated(doc.molecules3d ?? [], id, places));
}

/** A superposition's structures told apart by strength (`pale`), or by colour. */
export function tellSuperposedApart(doc: WorkspaceDocument, id: number, pale: boolean): WorkspaceDocument {
  return withThese3d(doc, toldApartBy(doc.molecules3d ?? [], id, pale));
}

/** A stack's molecules laid out as a grid: each where `places` says, by id, all of them shown (utils/stacks). */
export function spreadStack(doc: WorkspaceDocument, stack: number, places: ReadonlyMap<number, { x: number; y: number }>): WorkspaceDocument {
  return {
    ...doc,
    molecules3d: (doc.molecules3d ?? []).map((m) => {
      if (m.stack?.id !== stack) return m;
      const at = places.get(m.id) ?? m.at;
      return { ...m, at: { x: at.x, y: at.y, ...(m.at.z != null ? { z: m.at.z } : {}) }, stack: { id: stack, spread: true } };
    }),
  };
}

/** A stack's molecules, laid out as a grid, stacked again: all of them at `at`. */
export function gatherStack(doc: WorkspaceDocument, stack: number, at: { x: number; y: number }): WorkspaceDocument {
  return {
    ...doc,
    molecules3d: (doc.molecules3d ?? []).map((m) => {
      if (m.stack?.id !== stack) return m;
      const { z: _z, ...was } = m.at;
      return { ...m, at: { ...was, x: at.x, y: at.y }, stack: { id: stack } };
    }),
  };
}

/** A stack of drawings laid out as a grid: each record moved as `moves` says, by record, and every one shown. */
export function spreadRecords(doc: WorkspaceDocument, stack: number, moves: ReadonlyMap<number, { dx: number; dy: number }>): WorkspaceDocument {
  return recordsMoved(doc, stack, moves, true);
}

/** A stack of drawings, laid out as a grid, stacked again: each record moved as `moves` says, by record. */
export function gatherRecords(doc: WorkspaceDocument, stack: number, moves: ReadonlyMap<number, { dx: number; dy: number }>): WorkspaceDocument {
  return recordsMoved(doc, stack, moves, false);
}

function recordsMoved(doc: WorkspaceDocument, stack: number, moves: ReadonlyMap<number, { dx: number; dy: number }>, spread: boolean): WorkspaceDocument {
  let changed = false;
  const atoms = doc.model.atoms.map((a) => {
    if (a.stack?.id !== stack) return a;
    changed = true;
    const m = moves.get(a.stack.record) ?? { dx: 0, dy: 0 };
    const { spread: _spread, ...kept } = a.stack;
    return { ...a, x: a.x + m.dx, y: a.y + m.dy, stack: spread ? { ...kept, spread: true as const } : kept };
  });
  return changed ? { ...doc, model: { atoms, bonds: doc.model.bonds } } : doc;
}

function withMolecule3d(doc: WorkspaceDocument, id: number, change: (m: Molecule3D) => Molecule3D): WorkspaceDocument {
  const all = doc.molecules3d ?? [];
  const i = all.findIndex((m) => m.id === id);
  if (i < 0) return doc;
  const next = change(all[i]);
  return next === all[i] ? doc : { ...doc, molecules3d: all.map((m, k) => (k === i ? next : m)) };
}

/** A molecule in 3D as `change` makes it: what is found or given of it (its bond orders, its hydrogens: utils/completeness). */
export function changeMolecule3d(doc: WorkspaceDocument, id: number, change: (m: Molecule3D) => Molecule3D): WorkspaceDocument {
  return withMolecule3d(doc, id, change);
}

/**
 * Molecules in 3D shown `k` times as large as they are (docs/WORKSPACE.md,
 * *Magnified display*), each about its own place - at 1, at their true size
 * again. Kept within its bounds (utils/magnified).
 */
export function setMagnified3d(doc: WorkspaceDocument, ids: readonly number[], k: number): WorkspaceDocument {
  const to = magnificationWithin(k);
  const one = to === 1;
  return ids.reduce(
    (d, id) =>
      withMolecule3d(d, id, (m) => {
        if ((m.magnified ?? 1) === (one ? 1 : to)) return m;
        const { magnified: _was, ...rest } = m;
        return one ? rest : { ...rest, magnified: to };
      }),
    doc,
  );
}

/** Molecules in 3D drawn in the 3D style's primary look, or its secondary. */
export function setLook3d(doc: WorkspaceDocument, ids: readonly number[], look: Look3D): WorkspaceDocument {
  return ids.reduce(
    (d, id) =>
      withMolecule3d(d, id, (m) => {
        if ((m.look ?? "primary") === look) return m;
        const { look: _was, ...rest } = m;
        return look === "primary" ? rest : { ...rest, look };
      }),
    doc,
  );
}

/**
 * What is seen of PDB entries' chains (docs/WORKSPACE.md, *Ribbons*), as the
 * chemist chooses (`change`), each in the look it is drawn in - whether that
 * look draws ribbons of itself, `ribbons` says; its other look, and a
 * molecule with no chain to draw, as they were.
 */
export function setChainsDrawn(doc: WorkspaceDocument, ids: readonly number[], change: ChainsChange, ribbons: (look: Look3D) => boolean): WorkspaceDocument {
  return ids.reduce(
    (d, id) =>
      withMolecule3d(d, id, (m) => {
        if (!m.biopolymer || !chainRuns(m.biopolymer, m.atoms).length) return m;
        const look = m.look ?? "primary";
        const { chainsDrawn: was, ...rest } = m;
        const next = chainsChanged(m.biopolymer, m.atoms, ribbons(look), was?.[look], change);
        if (JSON.stringify(next) === JSON.stringify(was?.[look])) return m;
        const { [look]: _this, ...other } = was ?? {};
        const all = next ? { ...other, [look]: next } : other;
        return Object.keys(all).length ? { ...rest, chainsDrawn: all } : rest;
      }),
    doc,
  );
}

/**
 * A measurement of two, three or four of a molecule's atoms, by index -
 * none, where they are not, or the same atoms are measured already.
 */
export function addMeasure3d(doc: WorkspaceDocument, id: number, atoms: number[]): WorkspaceDocument {
  return withMolecule3d(doc, id, (m) => {
    const fits = atoms.length >= 2 && atoms.length <= 4 && new Set(atoms).size === atoms.length;
    if (!fits || atoms.some((a) => !Number.isInteger(a) || a < 0 || a >= m.atoms.length)) return m;
    const key = (xs: number[]) => (xs[0] <= xs[xs.length - 1] ? xs : [...xs].reverse()).join(",");
    const measures = m.measures ?? [];
    if (measures.some((x) => key(x.atoms) === key(atoms))) return m;
    const next = measures.reduce((n, x) => Math.max(n, x.id + 1), 1);
    return { ...m, measures: [...measures, { id: next, atoms: [...atoms] }] };
  });
}

/**
 * Two of a molecule's atoms, by index, marked as joined by a forming bond -
 * or, not `on`, no longer (`Molecule3D.forming`): its bonds, and all else of
 * it, as they were.
 */
export function setForming3d(doc: WorkspaceDocument, id: number, atoms: readonly [number, number], on: boolean): WorkspaceDocument {
  return withMolecule3d(doc, id, (m) => {
    const [a, b] = atoms[0] < atoms[1] ? atoms : [atoms[1], atoms[0]];
    if (a === b || [a, b].some((i) => !Number.isInteger(i) || i < 0 || i >= m.atoms.length) || isForming(m, a, b) === on) return m;
    if (on) return { ...m, forming: [...(m.forming ?? []), [a, b]] };
    const { forming, ...rest } = m;
    const left = forming!.filter(([p, q]) => formingKey(p, q) !== formingKey(a, b));
    return left.length ? { ...rest, forming: left } : rest;
  });
}

/** The stereocentres and double bonds a molecule in 3D shows the labels of: those asked for on it, or - none asked for - those its drawing left open. */
export function stereoShownOf(m: Pick<Molecule3D, "stereo">): { atoms: number[]; bonds: number[] } | null {
  return m.stereo?.shown ?? m.stereo?.chosen ?? null;
}

/**
 * Which R and S, E and Z are shown (docs/EDITOR-2D.md, *R and S*), set for
 * the drawing's atoms and bonds given, by id, and the molecules in 3D's, by
 * index - shown, or not. A molecule in 3D given with no atoms and no bonds
 * is given all of its stereocentres and double bonds. A drawing and the
 * molecule in 3D made from it each keep their own.
 */
export function setStereoShown(
  doc: WorkspaceDocument,
  of: { atoms?: readonly number[]; bonds?: readonly number[]; molecules?: readonly { id: number; atoms?: readonly number[]; bonds?: readonly number[] }[] },
  show: boolean,
): WorkspaceDocument {
  const atoms = new Set(of.atoms ?? []);
  const bonds = new Set(of.bonds ?? []);
  const flagged = <T extends { id: number; stereoShown?: true }>(x: T, given: Set<number>): T => {
    if (!given.has(x.id) || !!x.stereoShown === show) return x;
    if (show) return { ...x, stereoShown: true as const };
    const { stereoShown: _s, ...rest } = x;
    return rest as T;
  };
  let out = doc;
  if (atoms.size || bonds.size) {
    const model = { ...doc.model, atoms: doc.model.atoms.map((a) => flagged(a, atoms)), bonds: doc.model.bonds.map((b) => flagged(b, bonds)) };
    if (model.atoms.some((a, i) => a !== doc.model.atoms[i]) || model.bonds.some((b, i) => b !== doc.model.bonds[i])) out = { ...out, model };
  }
  for (const g of of.molecules ?? []) {
    out = withMolecule3d(out, g.id, (m) => {
      const st = m.stereo;
      if (!st) return m;
      const all = !g.atoms?.length && !g.bonds?.length;
      const ga = all ? Object.keys(st.atoms).map(Number) : (g.atoms ?? []).filter((i) => i in st.atoms);
      const gb = all ? Object.keys(st.bonds).map(Number) : (g.bonds ?? []).filter((i) => i in st.bonds);
      const was = stereoShownOf(m) ?? { atoms: [], bonds: [] };
      const next = (now: number[], given: number[]) => (show ? [...new Set([...now, ...given])].sort((x, y) => x - y) : now.filter((i) => !given.includes(i)));
      const shown = { atoms: next(was.atoms, ga), bonds: next(was.bonds, gb) };
      if (st.shown && shown.atoms.join() === st.shown.atoms.join() && shown.bonds.join() === st.shown.bonds.join()) return m;
      return { ...m, stereo: { ...st, shown } };
    });
  }
  return out;
}

/**
 * Atom numbers (docs/WORKSPACE.md, *Atom numbers*) shown on the molecules
 * in 3D given, by id - on the atoms given, by index, or all of a molecule's,
 * given none - and on the drawn atoms given, by id, or hidden from them; of
 * the kind each shows, or, where it shows none yet, the kind its group shows,
 * else its atoms' order (utils/drawnNumbers `kindToShow`).
 */
export function setAtomNumbers(doc: WorkspaceDocument, of: readonly { id: number; atoms?: readonly number[] }[], show: boolean, drawn: readonly number[] = []): WorkspaceDocument {
  const groups = show ? groupsHolding(doc, drawn, of.map((g) => g.id)) : [];
  const kindFor = (has: (g: NumberGroup) => boolean) => kindToShow(doc, groups.find(has));
  let out = doc;
  for (const g of of) {
    const kind = show ? kindFor((x) => x.molecules.includes(g.id)) : undefined;
    out = withMolecule3d(out, g.id, (m) => {
      const next = numbersWith(m, g.atoms?.length ? g.atoms : null, show, kind);
      if (JSON.stringify(next ?? null) === JSON.stringify(m.atomNumbers ?? null)) return m;
      if (next) return { ...m, atomNumbers: next };
      const { atomNumbers: _n, ...rest } = m;
      return rest;
    });
  }
  if (!drawn.length) return out;
  const ids = new Set(drawn);
  const kinds = new Map<number, AtomNumberKind>();
  if (show) for (const g of groups) if (g.atoms.some((id) => ids.has(id))) for (const id of g.atoms) kinds.set(id, kindToShow(doc, g));
  let changed = false;
  const atoms = out.model.atoms.map((a) => {
    if (!ids.has(a.id) || (show ? !!a.numberShown : !a.numberShown)) return a;
    changed = true;
    const { numberShown: _k, numberText: _t, ...rest } = a;
    return show ? { ...rest, numberShown: kinds.get(a.id) ?? "order" } : rest;
  });
  return changed ? { ...out, model: { ...out.model, atoms } } : out;
}

/**
 * The kind of number shown (*Numbers*: *Atom order*, *Atom map*, *Locants*) set on every group holding the molecules in 3D and the
 * drawn atoms given, by id (utils/drawnNumbers `numberGroups`): each of their members that shows numbers - drawings and molecules
 * alike - shows that kind, on the atoms it shows them on.
 */
export function setAtomNumberKind(doc: WorkspaceDocument, molecules: readonly number[], kind: AtomNumberKind, drawn: readonly number[] = []): WorkspaceDocument {
  const groups = groupsHolding(doc, drawn, molecules);
  const inGroups = new Set(groups.flatMap((g) => g.molecules));
  const atomsIn = new Set(groups.flatMap((g) => g.atoms));
  let out = doc;
  for (const id of inGroups) out = withMolecule3d(out, id, (m) => (m.atomNumbers && m.atomNumbers.kind !== kind ? { ...m, atomNumbers: { ...m.atomNumbers, kind } } : m));
  let changed = false;
  const atoms = out.model.atoms.map((a) => {
    if (!atomsIn.has(a.id) || !a.numberShown || a.numberShown === kind) return a;
    changed = true;
    return { ...a, numberShown: kind };
  });
  return changed ? { ...out, model: { ...out.model, atoms } } : out;
}

/**
 * P16-Q1: what a molecule in 3D shows once a map first numbers it - as the
 * map is made or shown again, or the molecule made after it - given what it
 * showed: the map's numbers at once, on every atom, its hydrogens too. The
 * one place this is decided. To turn them only on molecules already showing
 * numbers, return `shown ? { ...shown, kind: "map" } : undefined`.
 */
export function numbersOnceMapped(_shown: AtomNumbersShown | undefined): AtomNumbersShown | undefined {
  return { kind: "map" };
}

/**
 * What atom maps show, written from the maps themselves onto the drawing
 * and onto their molecules in 3D together, in the step that sets them -
 * an arrow's map (`setAtomMap`) and those between structures
 * (`setStructureMaps`) alike, so that the two never part: every map on the
 * page as it now is, numbered in its scheme (chem/schemeNumbers: the maps
 * that hold the same drawn atoms numbered once along them all); `before`,
 * those they take the place of, whose marks come off what they were on.
 * Only maps shown, of the drawing as it is, show anything.
 * - On the drawing (chem/atomMap `mapMarks`): each heavy atom's map number
 *   (`Atom.map`; shown beside it where its structure shows *Atom map*:
 *   utils/drawnNumbers), and the reacting centres of the bonds a map makes,
 *   breaks or changes in order.
 * - On the sides' molecules in 3D (chem/structureMaps `numbers3d`): every
 *   atom's number, its hydrogens' too, frame by frame; shown as their
 *   atom-map numbers where a map first numbers them (`numbersOnceMapped`),
 *   as they were where it numbered them already, and hidden with them where
 *   they are taken off.
 *
 * `among`, the maps whose drawn atoms are the only ones an edit can have
 * changed the numbers of (`mapsTogether`): the others are left as they show.
 */
function mapsWritten(doc: WorkspaceDocument, before: readonly PageMap[], among?: ReadonlySet<ArrowAtomMap>): Pick<WorkspaceDocument, "model" | "molecules3d"> {
  const schemes = pageSchemes(doc);
  const maps = schemes.maps.flatMap((m, k) => {
    if (among && !among.has(m.map)) return [];
    const n = schemes.of[k];
    return [n ? { ...m, numbers: n } : m];
  });
  const inside = new Set<number>([...before, ...maps].flatMap((m) => [...mapAtoms(m.map)]));
  const numbers = new Map<number, number>();
  const centres = new Map<number, number>();
  for (const { map, numbers: n } of maps as (PageMap & { numbers?: MapNumbers })[]) {
    if (!map.shown || !n) continue;
    const marks = mapMarks(map, doc.model, n);
    for (const [id, v] of marks.numbers) numbers.set(id, v);
    for (const [id, c] of marks.centres) centres.set(id, c);
  }
  const atoms = doc.model.atoms.map((a) => {
    if (!inside.has(a.id)) return a;
    const n = numbers.get(a.id);
    if (n === a.map) return a;
    const { map: _m, ...rest } = a;
    return n ? { ...rest, map: n } : rest;
  });
  const bonds = doc.model.bonds.map((b) => {
    if (!inside.has(b.a) || !inside.has(b.b)) return b;
    const c = centres.get(b.id);
    if (c === b.reactingCentre) return b;
    const { reactingCentre: _c, ...rest } = b;
    return c ? { ...rest, reactingCentre: c } : rest;
  });
  const model = atoms.some((a, i) => a !== doc.model.atoms[i]) || bonds.some((b, i) => b !== doc.model.bonds[i]) ? { ...doc.model, atoms, bonds } : doc.model;
  // (on the sides' molecules in 3D: every atom's number, shown as its map number - and off those the maps before showed them on)
  const molecules = doc.molecules3d;
  if (!molecules) return { model };
  // (a map that does not stand numbers nothing: given no scheme's numbers, numbers3d leaves its molecules bare)
  const now = numbers3d(maps, molecules, doc.model);
  const touched = new Set([...molecules3dOf(before, molecules, doc.model), ...now.touched]);
  if (!touched.size) return { model, molecules3d: molecules };
  const molecules3d = molecules.map((m) => {
    if (!touched.has(m.id)) return m;
    const n = now.numbers.get(m.id);
    const atoms3d = m.atoms.map((a, i) => {
      const k = n?.first[i] ?? 0;
      if (k === (a.map ?? 0)) return a;
      const { map: _m, ...rest } = a;
      return k ? { ...rest, map: k } : rest;
    });
    // (numbered before this: by a map before, or by this one as it was - shown as they were, hidden by hand or not)
    const had = m.atoms.some((a) => (a.map ?? 0) > 0) || !!m.mapFrames?.some((f) => f?.some((k) => k > 0));
    const { atomNumbers: shownBefore, mapFrames: _f, ...rest } = m;
    const atomNumbers = n ? (had ? shownBefore : numbersOnceMapped(shownBefore)) : shownBefore?.kind === "map" ? undefined : shownBefore;
    // (each frame after the first numbered as its own: chem/structureMaps `framesNumbered`)
    const next: Molecule3D = {
      ...rest,
      atoms: atoms3d.some((a, i) => a !== m.atoms[i]) ? atoms3d : m.atoms,
      ...(atomNumbers ? { atomNumbers } : {}),
      ...(n?.rest.length ? { mapFrames: n.rest } : {}),
    };
    // (a molecule its maps leave as it was: the same, so that nothing is taken to have changed)
    const same = next.atoms === m.atoms && JSON.stringify([next.atomNumbers, next.mapFrames]) === JSON.stringify([m.atomNumbers, m.mapFrames]);
    return same ? m : next;
  });
  return { model, molecules3d: molecules3d.some((m, i) => m !== molecules[i]) ? molecules3d : molecules };
}

/** Of a page's maps, those of `of` and every other that holds a drawn atom with one of them, one with another: no number of theirs is on another map's atoms. */
function mapsTogether(maps: readonly PageMap[], of: (map: PageMap, k: number) => boolean): Set<ArrowAtomMap> {
  const holders = new Map<number, number[]>();
  maps.forEach(({ map }, k) => {
    for (const id of mapAtoms(map)) holders.set(id, [...(holders.get(id) ?? []), k]);
  });
  const out = new Set(maps.flatMap((m, k) => (of(m, k) ? [k] : [])));
  // (a set gone through while it grows goes on to what is added)
  for (const k of out) for (const id of mapAtoms(maps[k].map)) for (const l of holders.get(id)!) out.add(l);
  return new Set([...out].map((k) => maps[k].map));
}

/**
 * An arrow given its reaction's atom map (chem/atomMap) - or, null, its map
 * taken away - with what the maps show put on the drawing and on their
 * molecules in 3D, or taken off them (`mapsWritten`): where a map is
 * shown, and of the drawing as it is, each heavy atom's map number - its
 * scheme's - and the reacting centres of the bonds it makes, breaks or
 * changes in order on the drawing, and every atom's number - its
 * hydrogens' too - on the molecules in 3D of its reactants and products.
 * The atoms and molecules of the map before lose the numbers and centres
 * they had; one step.
 */
export function setAtomMap(doc: WorkspaceDocument, arrowId: number, map: ArrowAtomMap | null): WorkspaceDocument {
  const arrow = doc.arrows.find((a) => a.id === arrowId);
  if (!arrow) return doc;
  const arrows = doc.arrows.map((a) => {
    if (a.id !== arrowId) return a;
    const { atomMap: _a, ...rest } = a;
    return map ? { ...rest, atomMap: map } : rest;
  });
  const next = { ...doc, arrows };
  return { ...next, ...mapsWritten(next, pageMaps(doc)) };
}

/**
 * The page's maps between structures (chem/structureMaps) set to `maps`,
 * with what they show put on the drawing and on their molecules in 3D, and
 * taken off what the maps before showed it on, as an arrow's map puts it
 * (`setAtomMap`, `mapsWritten`). Only ready maps shown show anything; one
 * step.
 */
export function setStructureMaps(doc: WorkspaceDocument, maps: readonly StructureMap[]): WorkspaceDocument {
  const { structureMaps: _s, ...restDoc } = doc;
  const next: WorkspaceDocument = { ...restDoc, ...(maps.length ? { structureMaps: [...maps] } : {}) };
  return { ...next, ...mapsWritten(next, pageMaps(doc)) };
}

/**
 * The maps of the schemes `of` is in (chem/schemeNumbers): every map that stands and holds a drawn atom with one of them, one with
 * another, along the scheme. A map that does not stand is its own.
 */
export function schemeMaps(doc: WorkspaceDocument, of: readonly MapKey[]): MapKey[] {
  const schemes = pageSchemes(doc);
  const out: MapKey[] = [];
  const add = (key: MapKey) => {
    if (!out.some((k) => sameMap(k, key))) out.push(key);
  };
  for (const key of of) {
    const found = schemeOfMap(schemes, key);
    if (found) found.keys.forEach(add);
    else if (schemes.maps.some((m) => sameMap(m.key, key))) add(key);
  }
  return out;
}

/**
 * Every map of the schemes `of` is in (`schemeMaps`) changed - `change` told whether it is one of `of` - and what they all show written
 * once more (`mapsWritten`): a scheme shown or hidden, renumbered or given another map as one, in one step. `doc` as it was where no map
 * changes.
 */
export function schemeMapsChanged(doc: WorkspaceDocument, of: readonly MapKey[], change: (map: ArrowAtomMap, named: boolean) => ArrowAtomMap): WorkspaceDocument {
  const keys = schemeMaps(doc, of);
  const named = (key: MapKey) => of.some((k) => sameMap(k, key));
  const held = (key: MapKey) => keys.some((k) => sameMap(k, key));
  let changed = false;
  const changedMap = (key: MapKey, map: ArrowAtomMap) => {
    if (!held(key)) return map;
    const next = change(map, named(key));
    if (next !== map) changed = true;
    return next;
  };
  const arrows = doc.arrows.map((a) => {
    if (!a.atomMap) return a;
    const map = changedMap({ arrow: a.id }, a.atomMap);
    return map === a.atomMap ? a : { ...a, atomMap: map };
  });
  const structureMaps = doc.structureMaps?.map((m) => {
    const map = changedMap({ structureMap: m.id }, m.map);
    return map === m.map ? m : { ...m, map };
  });
  if (!changed) return doc;
  const next = { ...doc, arrows, ...(structureMaps ? { structureMaps } : {}) };
  return { ...next, ...mapsWritten(next, pageMaps(doc)) };
}

/** A map made shown with the whole scheme it joins (chem/schemeNumbers): its scheme's maps hidden shown with it, in the same step. */
export function schemeShownWith(doc: WorkspaceDocument, key: MapKey): WorkspaceDocument {
  return schemeMapsChanged(doc, [key], (map) => (map.shown ? map : { ...map, shown: true }));
}

/** `doc` with maps between structures added - in the place of those `replacing`, by id - each numbered on from `nextStructureMapId`, and of the catalytic cycle it was made on (`cycles`, by its place), where it was: their ids, in order. */
export function addStructureMaps(doc: WorkspaceDocument, made: readonly StructureMap["map"][], replacing: readonly number[] = [], cycles: readonly (number | undefined)[] = []): { doc: WorkspaceDocument; ids: number[] } {
  let id = doc.nextStructureMapId ?? 1;
  const added = made.map((map, i) => ({ id: id++, map, ...(cycles[i] != null ? { cycle: cycles[i] } : {}) }));
  const kept = (doc.structureMaps ?? []).filter((m) => !replacing.includes(m.id));
  return { doc: { ...setStructureMaps(doc, [...kept, ...added]), nextStructureMapId: id }, ids: added.map((m) => m.id) };
}

/**
 * Whether a map's side has a molecule in 3D now that it had not before, or one whose frames are not as they were: its atoms elsewhere,
 * or other conformers - not the numbers a map put on its atoms, which are written from the maps and are no new geometry to number.
 */
function molecules3dTurned(maps: readonly PageMap[], next: WorkspaceDocument, before: WorkspaceDocument): boolean {
  const was = new Map((before.molecules3d ?? []).map((m) => [m.id, m]));
  const placed = (p: Molecule3D["atoms"], q: Molecule3D["atoms"]) => p === q || (p.length === q.length && p.every((a, i) => a.el === q[i].el && a.x === q[i].x && a.y === q[i].y && a.z === q[i].z));
  const others = (next.molecules3d ?? []).filter((m) => {
    const old = was.get(m.id);
    return old !== m && (!old || old.frames !== m.frames || !placed(old.atoms, m.atoms));
  });
  return others.length > 0 && maps.some(({ map }) => [map.reactant, map.product].some((side) => sideMolecules(side, others, next.model).size > 0));
}

/** A structure of several parts kept to two pieces or more after an edit: a number left on one piece - the others deleted - taken off (utils/joinedParts). */
function joinsDocSettled(next: WorkspaceDocument): WorkspaceDocument {
  const model = joinsSettled(next.model);
  return model === next.model ? next : { ...next, model };
}

/** The structures holding `ids` made one structure of several parts (utils/joinedParts): nothing moves. */
export function joinStructures(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const model = joinedStructures(doc.model, ids);
  return model === doc.model ? doc : { ...doc, model };
}

/** The structures of several parts holding `ids` taken apart, each piece its own structure again. */
export function separateStructures(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const model = separatedStructures(doc.model, ids);
  return model === doc.model ? doc : { ...doc, model };
}

/**
 * Atom maps kept true to the drawing after an edit (fail closed): a map -
 * between structures, or an arrow's - whose drawing the edit changed shows
 * nothing more, its numbers and reacting centres taken off the drawing and
 * its molecules in 3D in the same step; undo of the edit gives them back. Its
 * menu then says it is of the structure before, and offers it made again.
 * And a map's molecule in 3D made, made again or given other conformers -
 * *3D structure* on a mapped structure - is numbered by it in the same step.
 */
function mapsSettled(next: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument {
  const maps = pageMaps(next);
  if (!maps.length || (next.model === before.model && next.molecules3d === before.molecules3d && next.arrows === before.arrows)) return next;
  // (a side's molecule in 3D made again or given other conformers: each of its frames numbered onto the map's own geometry,
  //  chem/structureMaps - a page map's and an arrow's alike)
  const remade = next.molecules3d !== before.molecules3d && molecules3dTurned(maps, next, before);
  const turned = (m: PageMap) => mapStanding({ ...m, atomMap: m.map }, next.model) !== mapStanding({ ...m, atomMap: m.map }, before.model);
  if (remade || (next.model !== before.model && maps.some(turned))) return { ...next, ...mapsWritten(next, maps) };
  if (maps.length < 2 || (next.model === before.model && next.arrows === before.arrows)) return next;
  // (a scheme whose order the page's reading order decides, its maps moved into another: numbered again, chem/schemeNumbers - it alone,
  //  its numbers its own. A map deleted took its numbers with it, `withoutArrowsOf`)
  const was = schemesRead(before, new Set(maps.map((m) => keyRead(m.key))));
  const now = schemesRead(next);
  const moved = new Set([...[...now].filter(([walk]) => !was.has(walk)), ...[...was].filter(([walk]) => !now.has(walk))].flatMap(([, keys]) => keys));
  if (!moved.size) return next;
  const together = mapsTogether(maps, (_m, k) => moved.has(keyRead(maps[k].key)));
  return { ...next, ...mapsWritten(next, maps.filter((m) => together.has(m.map)), together) };
}

const keyRead = (key: MapKey) => ("arrow" in key ? `arrow ${key.arrow}` : `map ${key.structureMap}`);

/** The page's schemes as their maps are walked (chem/schemeNumbers), each in words - which maps, in which order; of those `among`, where given - with its maps. */
function schemesRead(doc: WorkspaceDocument, among?: ReadonlySet<string>): Map<string, string[]> {
  const standing = pageMaps(doc).filter((m) => mapShows(mapStanding({ ...m, atomMap: m.map }, doc.model)));
  const walks = schemeWalks(standing).map((walk) => walk.map((k) => keyRead(standing[k].key)).filter((key) => !among || among.has(key)));
  return new Map(walks.map((keys) => [keys.join(", "), keys]));
}

/**
 * A workspace as it opens, what its maps show written on its drawing and on
 * its molecules in 3D as every edit's settling writes it (`mapsSettled`):
 * every map written once more, each scheme's numbered along it. A file
 * saved before an arrow's map numbered its molecules in 3D gets their
 * numbers here; one saved since is left as it was - the same numbers, shown
 * or hidden as they were - where its maps' schemes number them alike. One
 * saved before a scheme was numbered along its maps opens with one
 * numbering along them.
 */
export function mapsSettledAsOpened(doc: WorkspaceDocument): WorkspaceDocument {
  const maps = pageMaps(doc);
  const out = maps.length ? { ...doc, ...mapsWritten(doc, maps) } : doc;
  // (and its atom numbers written as they show: utils/drawnNumbers, as after every edit)
  return numbersSettled(out, null);
}

/** A measurement's atoms put in another order - the same measurement, the same value: which side setting it moves. */
export function orderMeasure3d(doc: WorkspaceDocument, id: number, measure: number, atoms: number[]): WorkspaceDocument {
  return withMolecule3d(doc, id, (m) => {
    const x = (m.measures ?? []).find((k) => k.id === measure);
    // (the same atoms, either way along: the same measurement)
    const same = !!x && (x.atoms.join() === atoms.join() || x.atoms.join() === [...atoms].reverse().join());
    if (!x || !same || x.atoms.join() === atoms.join()) return m;
    return { ...m, measures: m.measures!.map((k) => (k.id === measure ? { ...k, atoms: [...atoms] } : k)) };
  });
}

/**
 * A molecule in 3D's atoms put in new places in one of its frames - its
 * shape edited (utils/edit3d) - and its stereo labels as they now are.
 */
export function setPlaces3d(doc: WorkspaceDocument, id: number, frame: number, xyz: readonly number[], stereo?: Molecule3D["stereo"]): WorkspaceDocument {
  return withMolecule3d(doc, id, (m) => {
    if (xyz.length !== 3 * m.atoms.length) return m;
    const next =
      frame <= 0 || !m.frames?.[frame - 1]
        ? { ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })) }
        : { ...m, frames: m.frames.map((f, k) => (k === frame - 1 ? [...xyz] : f)) };
    return stereo ? { ...next, stereo } : next;
  });
}

export function removeMeasure3d(doc: WorkspaceDocument, id: number, measure: number): WorkspaceDocument {
  return withMolecule3d(doc, id, (m) => {
    const measures = (m.measures ?? []).filter((x) => x.id !== measure);
    return measures.length === (m.measures ?? []).length ? m : { ...m, measures };
  });
}

export function addArrow(
  doc: WorkspaceDocument,
  x: number,
  y: number,
  angle: number,
  length: number,
  /** What else it is: its look, form and colour, as a file or a copy brings them. */
  rest: Omit<Arrow, "id" | "x" | "y" | "angle" | "length"> = {},
): WorkspaceDocument {
  const arrow: Arrow = { ...rest, id: doc.nextArrowId, x, y, angle, length };
  return {
    ...doc,
    nextArrowId: doc.nextArrowId + 1,
    arrows: [...doc.arrows, arrow],
  };
}

/**
 * The arrow `id` moved to `at` by itself, its words left where they stand (the maintainer, 2026-11-09: an arrow and its words move
 * apart, each on its own; both move when both are selected) - and its words, by id, over it (`links`, the arrow's id) or over none
 * (null): let go of it while it is moved, and over it again where it is put within their reach. It goes as long as it is drawn, and
 * they stand as they lie: its place changes and nothing else (utils/wordsStand).
 */
export function arrowMovedAlone(doc: WorkspaceDocument, id: number, at: { x: number; y: number }, links: ReadonlyMap<number, number | null>): WorkspaceDocument {
  const index = doc.arrows.findIndex((a) => a.id === id);
  if (index < 0) return doc;
  const words = new Set(links.keys());
  const opts = editorLayoutOptions(styleOf(doc.style));
  const from = withWordsStanding(doc, words, opts);
  const arrows = from.arrows.slice();
  arrows[index] = { ...arrows[index], x: at.x, y: at.y };
  const captions = from.captions?.map((c) => {
    if (!links.has(c.id) || (links.get(c.id) === id ? id : undefined) === c.arrow) return c;
    const { arrow: _arrow, ...rest } = c;
    return links.get(c.id) === id ? { ...rest, arrow: id } : rest;
  });
  return withWordsLaidAgain({ ...from, arrows, ...(captions ? { captions } : {}) }, words, opts);
}

/** An arrow as it was taken hold of, and the words by it as they then stood. */
export type ArrowHeld = { arrow: Arrow; words: readonly { id: number; x: number; y: number }[] };

export function updateArrow(
  doc: WorkspaceDocument,
  id: number,
  patch: Partial<Arrow>,
  /** Which of its heads each of its words goes by, by id (null, the shaft's): as they were by where they stood when it was taken hold of - else by where they stand (lib/chem/arrowBranches `wordsHead`). */
  wordsBy?: ReadonlyMap<number, number | null>,
  /** One that turns, or comes to, as it was taken hold of, and its words as they stood: they go from there, so that however it is dragged they are where one move there takes them - and where they were, as it is brought back. */
  held?: ArrowHeld,
): WorkspaceDocument {
  const index = doc.arrows.findIndex((a) => a.id === id);
  if (index < 0) return doc;
  const next = doc.arrows.slice();
  const was = next[index];
  next[index] = { ...was, ...patch };
  // (made longer, turned or bent: the words that stand over its middle by themselves are laid by it again)
  if (doc.captions?.some((c) => c.arrow === id && c.stands) && (["length", "angle", "corners", "branches"] as const).some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(was[k])))
    doc = { ...doc, captions: doc.captions.map((c) => (c.arrow === id && c.stands && wordsLines(was).some((l) => onArrowMiddle(c, l)) ? laidByItself(c) : c)) };
  // (with several heads, the words by each of its lines go where the middle of that line goes: those by the others stay)
  if (headsOf(was) > 1 && headsOf(was) === headsOf(next[index])) return withWordsByHeads({ ...doc, arrows: next }, was, next[index], wordsBy);
  // (the words over it, or under it, go where its middle goes - or, where it turns or turned, its line)
  if (held && [held.arrow, was, next[index]].some((a) => a.corners?.length)) {
    const stood = new Map(held.words.map((c) => [c.id, c]));
    const captions = doc.captions?.map((c) => {
      const h = c.arrow === id ? stood.get(c.id) : undefined;
      return h && (h.x !== c.x || h.y !== c.y) ? { ...c, x: h.x, y: h.y } : c;
    });
    return withWordsAlong({ ...doc, arrows: next, ...(captions ? { captions } : {}) }, [[held.arrow, next[index]]]);
  }
  if (was.corners?.length || next[index].corners?.length) return withWordsAlong({ ...doc, arrows: next }, [[was, next[index]]]);
  return withCaptionsBy({ ...doc, arrows: next }, new Map([[id, { x: next[index].x - was.x, y: next[index].y - was.y }]]));
}

/** `doc` with the words by an arrow with several heads, changed from `was` to `now`, each going where the middle of the line it is by goes (`wordsBy`, else the nearest to it). */
function withWordsByHeads(doc: WorkspaceDocument, was: Arrow, now: Arrow, wordsBy?: ReadonlyMap<number, number | null>): WorkspaceDocument {
  const middles = (a: Arrow) => new Map(headLines(a).map(({ head, line }) => [head, line]));
  const [from, to] = [middles(was), middles(now)];
  let changed = false;
  const captions = (doc.captions ?? []).map((c) => {
    if (c.arrow !== now.id) return c;
    const head = wordsBy?.has(c.id) ? wordsBy.get(c.id)! : wordsHead(was, c);
    const [p, q] = [from.get(head), to.get(head)];
    if (!p || !q || (p.x === q.x && p.y === q.y)) return c;
    changed = true;
    return { ...c, x: c.x + q.x - p.x, y: c.y + q.y - p.y };
  });
  return changed ? { ...doc, captions } : doc;
}

/**
 * `doc` with one more head on the arrow `id`, on a branch of its line (lib/chem/arrowBranches `headAdded`), on the side with room for
 * it: a reaction's arrow with a head at its point (`branchable`), among its words as they are laid. A structure of no reaction yet may
 * stand past where it goes: what it is for. Nothing else moves, its words neither.
 */
export function addArrowHead(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const made = doc.arrows.find((a) => a.id === id);
  if (!made || !branchable(made) || headsOf(made) >= HEADS_MOST) return doc;
  const opts = editorLayoutOptions(styleOf(doc.style));
  const set = labelSetOf(opts);
  const words = wordsAsLaid(doc, opts).flatMap((c) => {
    const { halfW, halfH } = wordsSet(c, opts, set);
    return [-1, 0, 1].flatMap((i) => [-1, 1].map((j) => ({ x: c.x + i * halfW, y: c.y + j * halfH })));
  });
  const { atoms } = doc.model;
  const lines = arrowsAsLaid(doc, opts).filter((a) => a.id !== id).flatMap((a) => [arrowLines(a).line, ...arrowLines(a).branches]);
  const others = [...words, ...lines.flatMap((l) => [0, 0.25, 0.5, 0.75, 1].map((s) => pointAlong(l, s * pathLength(l)).at))];
  // (what stands at an arrow's tail or past a head of it: this one's, or another's - but for what only stands by its product, no "+" between
  // them, which the new head may be for)
  const sides = doc.arrows.filter(betweenStructures).map((a) => headSides(doc.model, a, doc.pluses, doc.arrows, doc.cycles));
  const loose = new Set(sides.flatMap((s) => s.heads.flatMap((h) => h.loose)).flat());
  const ofReactions = new Set(sides.flatMap((s) => [...s.reactants, ...s.heads.flatMap((h) => h.products)]).flat().filter((atom) => !loose.has(atom)));
  return withArrowLaid(doc, id, headAdded(made, headRoom(made, [...atoms, ...others], [...atoms.filter((a) => ofReactions.has(a.id)), ...others], NOMINAL_BOND_LENGTH)));
}

/** The most heads an arrow is given. */
export const HEADS_MOST = 12;

/**
 * `doc` with one head of the arrow `id` taken away (lib/chem/arrowBranches `headRemoved`: 0, the one at its own point; k, branch k's) and
 * all else of it where it is; `doc` itself where it has no other. Its words stay where they stand: over it still, where another of its
 * lines is within their reach, else over none.
 */
export function removeArrowHead(doc: WorkspaceDocument, id: number, head: number): WorkspaceDocument {
  const made = doc.arrows.find((a) => a.id === id);
  if (!made || headsOf(made) < 2 || head < 0 || head >= headsOf(made)) return doc;
  const words = new Map((doc.captions ?? []).filter((c) => c.arrow === id).map((c) => [c.id, id]));
  return withWordsOverIfNear(withArrowLaid(doc, id, headRemoved(made, head)), words, doc);
}

/** `doc` with the arrow `id` lying as `place` says, and nothing else moved: what a map made of it shows on the drawing taken off or put back, where it comes to have several heads, or one. */
function withArrowLaid(doc: WorkspaceDocument, id: number, place: Parameters<typeof laid>[1]): WorkspaceDocument {
  const arrows = doc.arrows.map((a) => (a.id === id ? laid(a, place) : a));
  return withMapsMeant({ ...doc, arrows }, doc.arrows);
}

/** `doc`, its arrows changed from `was`, each in its place: of an arrow with a map that came to mean no reaction to map, or came to mean one again, what its map shows on the drawing taken off, or put back. */
function withMapsMeant(doc: WorkspaceDocument, was: readonly Arrow[]): WorkspaceDocument {
  let out = doc;
  doc.arrows.forEach((next, i) => {
    if (next.atomMap && (reactionMeant(next) === true) !== (reactionMeant(was[i]) === true)) out = setAtomMap(out, next.id, next.atomMap);
  });
  return out;
}

/**
 * Where words stand by an arrow's line through `points`, its tail first: how
 * far along the line the point they are by is - the point it passes level
 * with them, measured along its tail-to-point chord, the nearest where it
 * passes more than once; its end, where they lie past it - and how far
 * from that point they are, along the chord and across it.
 */
function wordsAnchor(points: readonly { x: number; y: number }[], p: { x: number; y: number }): { s: number; along: number; across: number } {
  const o = points[0];
  const end = points[points.length - 1];
  const l = ownMath.hypot(end.x - o.x, end.y - o.y) || 1;
  const u = { x: (end.x - o.x) / l, y: (end.y - o.y) / l };
  const chord = (q: { x: number; y: number }) => ({ x: (q.x - o.x) * u.x + (q.y - o.y) * u.y, y: -(q.x - o.x) * u.y + (q.y - o.y) * u.x });
  const at = chord(p);
  const cs = points.map(chord);
  let best: { s: number; along: number; across: number } | null = null;
  let gone = 0;
  for (let i = 1; i < cs.length; i++) {
    const a = cs[i - 1];
    const b = cs[i];
    const len = ownMath.hypot(b.x - a.x, b.y - a.y);
    if (Math.abs(b.x - a.x) > 1e-12 && (at.x - a.x) * (at.x - b.x) <= 0) {
      const t = (at.x - a.x) / (b.x - a.x);
      const across = at.y - (a.y + (b.y - a.y) * t);
      if (!best || Math.abs(across) < Math.abs(best.across)) best = { s: gone + len * t, along: 0, across };
    }
    gone += len;
  }
  if (best) return best;
  // (past an end: by that end)
  const first = cs[0];
  const last = cs[cs.length - 1];
  const tail = ownMath.hypot(at.x - first.x, at.y - first.y) <= ownMath.hypot(at.x - last.x, at.y - last.y);
  const e = tail ? first : last;
  return { s: tail ? 0 : gone, along: at.x - e.x, across: at.y - e.y };
}

/**
 * `doc` with the words by each arrow changed from `was` to `now` going with
 * the arm of it they stand by, clear of it as they were (utils/arrowArms
 * `carriedByArms`); those by none, or by one a corner now parts, with the
 * point of its line they are by - as far along it, as a share of it - and
 * as far from it, along its chord and across it: words over a stretch stay
 * over it as a corner is made, moved or taken away, or the arrow grows or
 * turns.
 */
function withWordsAlong(doc: WorkspaceDocument, changed: readonly (readonly [Arrow, Arrow])[]): WorkspaceDocument {
  const by = new Map(changed.map(([was, now]) => [now.id, { was: arrowPoints(was), now: arrowPoints(now) }]));
  if (!doc.captions?.some((c) => c.arrow != null && by.has(c.arrow))) return doc;
  const opts = editorLayoutOptions(styleOf(doc.style));
  const set = labelSetOf(opts);
  const byArm = new Map<number, { x: number; y: number } | null>();
  for (const [id, { was, now }] of by) {
    if (was.length < 3 && now.length < 3) continue;
    const own = doc.captions.filter((c) => c.arrow === id);
    const words = own.map((c) => {
      const { halfW, halfH } = wordsSet(c, opts, set, { x: 0, y: 0 });
      return { x: c.x, y: c.y, halfW, halfH };
    });
    carriedByArms(was, now, words, ARROW_CLEAR * opts.fontPx).forEach((p, i) => byArm.set(own[i].id, p));
  }
  return {
    ...doc,
    captions: doc.captions.map((c) => {
      const line = c.arrow != null ? by.get(c.arrow) : undefined;
      if (!line) return c;
      const p = byArm.get(c.id);
      if (p) return Math.abs(p.x - c.x) > 1e-12 || Math.abs(p.y - c.y) > 1e-12 ? { ...c, x: p.x, y: p.y } : c;
      const was = pathLength(line.was);
      const k = wordsAnchor(line.was, c);
      const at = pointAlong(line.now, was > 0 ? (k.s / was) * pathLength(line.now) : 0).at;
      const o = line.now[0];
      const end = line.now[line.now.length - 1];
      const l = ownMath.hypot(end.x - o.x, end.y - o.y) || 1;
      const u = { x: (end.x - o.x) / l, y: (end.y - o.y) / l };
      const x = at.x + u.x * k.along - u.y * k.across;
      const y = at.y + u.y * k.along + u.x * k.across;
      return Math.abs(x - c.x) > 1e-12 || Math.abs(y - c.y) > 1e-12 ? { ...c, x, y } : c;
    }),
  };
}

/**
 * `doc` with the arrows `ids` given what `patch` says - a kind, heads, an
 * equilibrium's full heads and which of its lines is the longer, dashes, a
 * weight, corners, a colour - each set as it says, or (null, "even",
 * "regular", 1 head, false) taken away. An arrow with several heads by
 * branches keeps its kind and its heads: no other kind has branches.
 * Straightened, its branches run straight too.
 */
export function setArrowForm(doc: WorkspaceDocument, ids: readonly number[], patch: ArrowFormPatch): WorkspaceDocument {
  const want = new Set(ids);
  let changed = false;
  const arrows = doc.arrows.map((a) => {
    if (!want.has(a.id)) return a;
    const next: Arrow = { ...a };
    const put = <K extends keyof Arrow>(k: K, v: Arrow[K] | undefined) => {
      if (v === undefined) delete next[k];
      else next[k] = v;
    };
    const branched = headsOf(a) > 1;
    if (patch.kind !== undefined && !branched) put("kind", patch.kind ?? undefined);
    if (patch.heads !== undefined && !branched) put("heads", patch.heads === 2 ? 2 : undefined);
    if (patch.full !== undefined) put("full", patch.full ? true : undefined);
    if (patch.longer !== undefined) put("longer", patch.longer === "even" ? undefined : patch.longer);
    if (patch.dash !== undefined) put("dash", patch.dash ? true : undefined);
    if (patch.weight !== undefined) put("weight", patch.weight === "regular" ? undefined : patch.weight);
    if (patch.corners === null && branched) {
      const { corners, branches } = straightened(a);
      put("corners", corners);
      put("branches", branches);
    } else if (patch.corners !== undefined) put("corners", patch.corners?.length ? patch.corners : undefined);
    if (patch.color !== undefined) put("color", patch.color ?? undefined);
    changed ||= JSON.stringify(next) !== JSON.stringify(a);
    return next;
  });
  if (!changed) return doc;
  // (straightened, or given corners: the words by it go with its line)
  const bent = arrows.flatMap((next, i) => (JSON.stringify([next.corners, next.branches]) !== JSON.stringify([doc.arrows[i].corners, doc.arrows[i].branches]) ? [[doc.arrows[i], next] as const] : []));
  let out = withWordsAlong({ ...doc, arrows }, bent.filter(([was]) => headsOf(was) === 1));
  for (const [was, now] of bent) if (headsOf(was) > 1) out = withWordsByHeads(out, was, now);
  return withMapsMeant(out, doc.arrows);
}

/** `doc` with the arrow setting `look` for itself, in place of what it set. */
export function setArrowLook(
  doc: WorkspaceDocument,
  id: number,
  look: ArrowLook,
): WorkspaceDocument {
  const index = doc.arrows.findIndex((a) => a.id === id);
  if (index < 0) return doc;
  const next = doc.arrows.slice();
  const { look: _was, ...arrow } = next[index];
  next[index] = Object.keys(look).length ? { ...arrow, look } : arrow;
  return { ...doc, arrows: next };
}

export function removeArrow(
  doc: WorkspaceDocument,
  id: number,
): WorkspaceDocument {
  const arrows = doc.arrows.filter((a) => a.id !== id);
  return arrows.length === doc.arrows.length ? doc : withoutArrowsOf({ ...doc, arrows }, doc, new Set([id]));
}

// --- electron-pushing arrows: utils/relations -----------------------------

export { addLink, addPush, laidAgainWhereMoved, removePush, turnPushesOver, updateLink, updatePush } from "./utils/relations";
export { addOrbitals, placeOrbital, putOrbital, turnOrbitalsOver, updateOrbitals } from "./utils/orbitals";

export function addPlus(doc: WorkspaceDocument, x: number, y: number): WorkspaceDocument {
  const pluses = doc.pluses ?? [];
  const nextPlusId = doc.nextPlusId ?? 1;
  return { ...doc, nextPlusId: nextPlusId + 1, pluses: [...pluses, { id: nextPlusId, x, y }] };
}

export function movePlus(doc: WorkspaceDocument, id: number, x: number, y: number): WorkspaceDocument {
  const pluses = doc.pluses ?? [];
  const index = pluses.findIndex((p) => p.id === id);
  if (index < 0) return doc;
  const next = pluses.slice();
  next[index] = { ...next[index], x, y };
  return { ...doc, pluses: next };
}

export function removePlus(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const pluses = (doc.pluses ?? []).filter((p) => p.id !== id);
  return pluses.length === (doc.pluses ?? []).length ? doc : { ...doc, pluses };
}

/** Where arrows, pluses and words go, by id - and pictures, and how they are turned; texts' sheets, by their top left; PDFs, by where they lie. */
export type MarkPlaces = {
  pictures?: { id: number; x: number; y: number; turn?: number }[];
  pdfs?: { id: number; x: number; y: number }[];
  /** A page of a PDF spread moved alone, selected (docs/PDF.md, *Pages placed one by one*): where its middle now is, in a place of its own. */
  pdfPages?: { id: number; page: number; x: number; y: number }[];
  texts?: { id: number; x: number; y: number }[];
  /** Arrows moved with the rest: where each one's middle now is - and, carried round or turned over with it, which way it points, its corners and its branches. */
  arrows?: ({ id: number; x: number; y: number; angle?: number } & Pick<ArrowForm, "corners" | "branches">)[];
  pluses?: { id: number; x: number; y: number }[];
  captions?: { id: number; x: number; y: number }[];
  /** Molecules in 3D moved with the rest: where each now stands. */
  molecules3d?: { id: number; at: { x: number; y: number; z?: number } }[];
  /** A workflow's sets and steps moved with the rest: where each set's frame, and each step's card, now stands. */
  sets?: { id: number; x0: number; y0: number; x1: number; y1: number }[];
  steps?: { id: number; x: number; y: number }[];
  /** Slides moved with the rest: where each one's middle now is. */
  /** (`h`: how high a column was where its place was taken, its height going with what is in it: it is put with its top edge where that has it) */
  slides?: { id: number; x: number; y: number; h?: number }[];
  /** Writing by hand moved or carried round with the rest: each piece's strokes where they now are. */
  inks?: { id: number; strokes: InkStroke[] }[];
  /** Catalytic cycles moved, sized, carried round or turned over with the rest: where each one's middle now is, and its radius, the way it goes and its arrows in and out. */
  cycles?: { id: number; x: number; y: number; r?: number; ccw?: true; branches?: CycleBranch[]; ends?: Record<string, number> }[];
  /** Shapes moved or carried round with the rest: where each now lies. */
  shapes?: { id: number; x0: number; y0: number; x1: number; y1: number }[];
  /** Orbitals free on the page moved, carried round or turned over with the rest: where each one's middle now is, and, where they are said, the way it points and its phases (utils/orbitals `placeFreeOrbitals`). */
  orbitals?: { id: number; x: number; y: number; way?: number; swapped?: boolean }[];
  /**
   * Conversations moved with the rest, by their cards: where each one's frame now lies - its card with it, what lies inside left
   * where it is, as its tab drags it (conversation/selected).
   */
  conversations?: { id: number; x0: number; y0: number; x1: number; y1: number }[];
  /** Charges and R, S, E and Z put by hand, turned with the rest: where each now stands from what it is of (`withMarksAt`). */
  markAts?: MarksAt;
  /**
   * Words over the arrows moved that do not go with them, each with the arrow it was over as the move began (utils/selectionScheme
   * `wordsLeft`): they stay where they stand, over that arrow still only where it is put within their reach. Named, a gesture's every
   * frame weighs them from the same start, so that words let go of as the arrow went by are over it again where it comes back.
   */
  wordsLeft?: readonly { id: number; arrow: number }[];
};

/** Where marks put by hand stand from what they are of - each atom's charge and R or S, each bond's E or Z - none, put back. */
export type MarksAt = { atoms: { id: number; chargeAt?: MarkAt; stereoAt?: MarkAt; labelSide?: LabelSide }[]; bonds: { id: number; stereoAt?: MarkAt }[] };

/** `doc` with the arrows, pluses, molecules in 3D, sets and steps `places` names where it says. */
export function placeMarks(doc: WorkspaceDocument, places?: MarkPlaces): WorkspaceDocument {
  if (places?.markAts) return placeMarks(withMarksAt(doc, places.markAts), { ...places, markAts: undefined });
  if (places?.molecules3d?.length) return placeMarks(moveMolecules3d(doc, places.molecules3d), { ...places, molecules3d: [] });
  if (places?.pdfs?.length) {
    const at = new Map(places.pdfs.map((p) => [p.id, p]));
    const placed = { ...doc, pdfs: (doc.pdfs ?? []).map((p) => (at.has(p.id) ? { ...p, x: at.get(p.id)!.x, y: at.get(p.id)!.y } : p)) };
    return placeMarks(placed, { ...places, pdfs: [] });
  }
  if (places?.pdfPages?.length) {
    const placed = places.pdfPages.reduce((d, q) => placePdfPage(d, q.id, q.page, q.x, q.y), doc);
    return placeMarks(placed, { ...places, pdfPages: [] });
  }
  if (places?.inks?.length) {
    const at = new Map(places.inks.map((p) => [p.id, p.strokes]));
    const placed = { ...doc, inks: (doc.inks ?? []).map((k) => (at.has(k.id) ? { ...k, strokes: at.get(k.id)! } : k)) };
    return placeMarks(placed, { ...places, inks: [] });
  }
  if (places?.cycles?.length) {
    const at = new Map(places.cycles.map((p) => [p.id, p]));
    const put = (c: Cycle): Cycle => {
      const p = at.get(c.id)!;
      // (the way it goes and its arrows, where they are said: a turn-over turns them)
      const { ccw: _w, ends: _e, ...rest } = c;
      const ccw = "branches" in p || "ccw" in p ? p.ccw : c.ccw;
      const ends = "ends" in p ? p.ends : c.ends;
      return { ...rest, x: p.x, y: p.y, r: p.r ?? c.r, ...(ccw ? { ccw } : {}), ...("branches" in p ? { branches: p.branches } : {}), ...(ends ? { ends } : {}) };
    };
    const placed = { ...doc, cycles: (doc.cycles ?? []).map((c) => (at.has(c.id) ? put(c) : c)) };
    return placeMarks(placed, { ...places, cycles: [] });
  }
  if (places?.shapes?.length) {
    const at = new Map(places.shapes.map((p) => [p.id, p]));
    const placed = {
      ...doc,
      shapes: (doc.shapes ?? []).map((sh) => {
        const q = at.get(sh.id);
        return q ? { ...sh, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 } : sh;
      }),
    };
    return placeMarks(placed, { ...places, shapes: [] });
  }
  if (places?.orbitals?.length) return placeMarks(placeFreeOrbitals(doc, places.orbitals), { ...places, orbitals: [] });
  if (places?.slides?.length) {
    const at = new Map(places.slides.map((p) => [p.id, p]));
    const placed = { ...doc, slides: (doc.slides ?? []).map((s) => (at.has(s.id) ? { ...s, x: at.get(s.id)!.x, y: at.get(s.id)!.y + ((at.get(s.id)!.h ?? s.h) - s.h) / 2 } : s)) };
    return placeMarks(placed, { ...places, slides: [] });
  }
  if (places?.texts?.length) {
    const at = new Map(places.texts.map((t) => [t.id, t]));
    const placed = { ...doc, texts: (doc.texts ?? []).map((t) => (at.has(t.id) && t.at ? { ...t, at: { x: at.get(t.id)!.x, y: at.get(t.id)!.y } } : t)) };
    return placeMarks(placed, { ...places, texts: [] });
  }
  if (places?.pictures?.length) {
    const at = new Map(places.pictures.map((p) => [p.id, p]));
    const placed = {
      ...doc,
      pictures: (doc.pictures ?? []).map((p) => {
        const q = at.get(p.id);
        if (!q) return p;
        const { turn: _, ...kept } = p;
        return { ...kept, x: q.x, y: q.y, ...turnOf(q.turn !== undefined ? q.turn : p.turn) };
      }),
    };
    return placeMarks(placed, { ...places, pictures: [] });
  }
  if (places?.conversations?.length) {
    // (each frame put as its tab's drag puts it: conversation/ops `updateConversation`)
    const placed = places.conversations.reduce((d, c) => updateConversation(d, c.id, { frame: { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 } }), doc);
    return placeMarks(placed, { ...places, conversations: [] });
  }
  if (places?.sets?.length || places?.steps?.length) {
    const setAt = new Map((places.sets ?? []).map((b) => [b.id, b]));
    const stepAt = new Map((places.steps ?? []).map((s) => [s.id, s]));
    const placed = {
      ...doc,
      ...(doc.sets ? { sets: doc.sets.map((b) => (setAt.has(b.id) ? { ...b, ...setAt.get(b.id)!, id: b.id } : b)) } : {}),
      ...(doc.steps ? { steps: doc.steps.map((s) => (stepAt.has(s.id) ? { ...s, x: stepAt.get(s.id)!.x, y: stepAt.get(s.id)!.y } : s)) } : {}),
    };
    return placeMarks(placed, { ...places, sets: [], steps: [] });
  }
  if (!places?.arrows?.length && !places?.pluses?.length && !places?.captions?.length) return doc;
  const arrowAt = new Map((places.arrows ?? []).map((p) => [p.id, p]));
  const plusAt = new Map((places.pluses ?? []).map((p) => [p.id, p]));
  const captionAt = new Map((places.captions ?? []).map((p) => [p.id, p]));
  const at = <T extends { id: number; x: number; y: number }>(t: T, m: Map<number, { x: number; y: number }>): T => {
    const p = m.get(t.id);
    return p ? { ...t, x: p.x, y: p.y } : t;
  };
  // (words over an arrow moved, and not moved themselves, stay where they stand - an arrow and its words are two things (the
  //  maintainer, 2026-12-10) - over it still only where it is put within their reach: as one moved alone leaves them, components/Arrows2D)
  const left = new Map((places.wordsLeft ?? []).map((w) => [w.id, w.arrow]));
  // (and an arrow and words that go without each other look as they did: utils/wordsStand)
  const parted = new Set((doc.captions ?? []).filter((c) => c.arrow != null && arrowAt.has(c.arrow) !== captionAt.has(c.id)).map((c) => c.id));
  const opts = editorLayoutOptions(styleOf(doc.style));
  doc = withWordsStanding(doc, parted, opts);
  for (const c of doc.captions ?? []) if (c.arrow != null && arrowAt.has(c.arrow) && !captionAt.has(c.id) && !left.has(c.id)) left.set(c.id, c.arrow);
  for (const id of captionAt.keys()) left.delete(id);
  const moved = {
    ...doc,
    arrows: doc.arrows.map((a) => {
      const p = arrowAt.get(a.id);
      return p ? { ...a, x: p.x, y: p.y, ...(p.angle != null ? { angle: p.angle } : {}), ...(p.corners ? { corners: p.corners.map((c) => ({ ...c })) } : {}), ...(p.branches ? { branches: p.branches } : {}) } : a;
    }),
    pluses: (doc.pluses ?? []).map((p) => at(p, plusAt)),
    ...(doc.captions ? { captions: doc.captions.map((c) => at(c, captionAt)) } : {}),
  };
  return withWordsLaidAgain(withWordsOverIfNear(moved, left), new Set([...parted, ...left.keys()]), opts);
}

/**
 * `doc` with each of the words `left` names over the arrow it names where they stand within its reach as it now lies - along it, within
 * its length, and across it, within two and a half ems (lib/chem/captions `inArrowReach`) - else over none, standing as they lay on
 * the page `before`; nothing moved.
 */
function withWordsOverIfNear(doc: WorkspaceDocument, left: ReadonlyMap<number, number>, before?: WorkspaceDocument): WorkspaceDocument {
  if (!left.size || !doc.captions?.some((c) => left.has(c.id))) return doc;
  const opts = editorLayoutOptions(styleOf(doc.style));
  const set = labelSetOf(opts);
  const arrows = new Map(doc.arrows.map((a) => [a.id, a]));
  const stood = new Map((before ? withWordsStanding(before, new Set(left.keys()), opts).captions : [])?.map((c) => [c.id, c.stands]));
  let changed = false;
  const captions = doc.captions.map((c) => {
    if (!left.has(c.id)) return c;
    const a = arrows.get(left.get(c.id)!);
    const r = a ? wordsSet(c, opts, set) : null;
    const over = a && r && wordsLines(a).some((l) => inArrowReach(c, { w: r.halfW, h: r.halfH }, l, opts.fontPx)) ? a.id : undefined;
    if (over === c.arrow) return c;
    changed = true;
    const { arrow: _arrow, ...rest } = c;
    const stands = rest.stands ?? stood.get(c.id);
    return over != null ? { ...rest, arrow: over } : { ...rest, ...(stands ? { stands } : {}) };
  });
  return changed ? { ...doc, captions } : doc;
}

/** Something a hand can put a mark of: an atom's charge, an atom's R or S, a bond's E or Z - or the brackets of a repeat unit, by the unit's id, which stand on its bonds and are put nowhere else. */
export type MarkOf = { atom: number; kind: "charge" | "stereo" } | { bond: number } | { unit: number };

/** `doc` with a mark put where a hand put it - `at`, from what it is of - or (null) back where the drawing puts it: a repeat unit's brackets, which it draws nowhere without the unit, taken away. */
/** How far from what it is of a mark put by hand is read, in ems of the labels: farther, it is put back (utils/copyPaste); put, it goes no farther. */
export const MARK_REACH = 50;

export function putMark(doc: WorkspaceDocument, of: MarkOf, given: MarkAt | null): WorkspaceDocument {
  // (no farther than a mark is read back from a file or a copy - dragged
  // farther, it was put back on reopening, or on pasting)
  const far = given ? ownMath.hypot(given.x, given.y) : 0;
  const at = given && far >= MARK_REACH ? { x: (given.x * (MARK_REACH - 0.01)) / far, y: (given.y * (MARK_REACH - 0.01)) / far } : given;
  const same = (p?: MarkAt) => (p && at ? p.x === at.x && p.y === at.y : !p && !at);
  if ("unit" in of) return at ? doc : withoutUnit(doc, of.unit);
  if ("bond" in of) {
    const b = doc.model.bonds.find((x) => x.id === of.bond);
    if (!b || same(b.stereoAt)) return doc;
    return withMarksAt(doc, { atoms: [], bonds: [{ id: b.id, ...(at ? { stereoAt: at } : {}) }] });
  }
  const a = doc.model.atoms.find((x) => x.id === of.atom);
  const key = of.kind === "charge" ? "chargeAt" : "stereoAt";
  if (!a || same(a[key])) return doc;
  return withMarksAt(doc, { atoms: [{ id: a.id, chargeAt: a.chargeAt, stereoAt: a.stereoAt, [key]: at ?? undefined }], bonds: [] });
}

/** Brackets put round a repeat unit, the atoms `ids`, with n for its count (docs/EDITOR-2D.md, *Brackets round a repeat unit*) - none where those atoms have brackets of their own already. */
export function bracketUnit(doc: WorkspaceDocument, ids: ReadonlySet<number>): WorkspaceDocument {
  if (!doc.model.atoms.some((a) => ids.has(a.id)) || unitRound(doc.model, ids) != null) return doc;
  const mark: SgroupMark = { id: doc.nextId, type: "SRU", label: "n" };
  return { ...doc, nextId: doc.nextId + 1, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (ids.has(a.id) ? { ...a, sgroups: [...(a.sgroups ?? []), mark] } : a)) } };
}

/** `doc` with the unit `id`'s count written anew (nothing written, n), or its brackets round or square. */
export function updateUnit(doc: WorkspaceDocument, id: number, patch: { count?: string; round?: boolean }): WorkspaceDocument {
  return withUnits(doc, (g) => {
    if (g.id !== id) return g;
    const label = patch.count === undefined ? g.label : patch.count.trim() || "n";
    const { bracketStyle: was, ...rest } = g;
    const round = patch.round ?? was === "paren";
    if (label === g.label && round === (was === "paren")) return g;
    return { ...rest, ...(label != null ? { label } : {}), ...(round ? { bracketStyle: "paren" as const } : patch.round === undefined && was ? { bracketStyle: was } : {}) };
  });
}

/** `doc` with the unit `id`'s brackets taken away, its atoms as they are; one within it is within none. */
function withoutUnit(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  return withUnits(doc, (g) => {
    if (g.id === id) return null;
    if (g.parent !== id) return g;
    const { parent: _parent, ...rest } = g;
    return rest;
  });
}

/** `doc` with each group its atoms are marked with as `to` makes it: the same one, another, or none. */
function withUnits(doc: WorkspaceDocument, to: (g: SgroupMark) => SgroupMark | null): WorkspaceDocument {
  let changed = false;
  const atoms = doc.model.atoms.map((a) => {
    if (!a.sgroups?.length) return a;
    const next = a.sgroups.flatMap((g) => to(g) ?? []);
    if (next.length === a.sgroups.length && next.every((g, i) => g === a.sgroups![i])) return a;
    changed = true;
    const { sgroups: _was, ...rest } = a;
    return next.length ? { ...rest, sgroups: next } : rest;
  });
  return changed ? { ...doc, model: { ...doc.model, atoms } } : doc;
}

/** `doc` with the marks of the atoms and bonds `marks` names standing where it says - those it leaves unset put back. */
export function withMarksAt(doc: WorkspaceDocument, marks: MarksAt): WorkspaceDocument {
  const atomAt = new Map(marks.atoms.map((m) => [m.id, m]));
  const bondAt = new Map(marks.bonds.map((m) => [m.id, m]));
  let changed = false;
  const same = (p?: MarkAt, q?: MarkAt) => (p && q ? p.x === q.x && p.y === q.y : !p && !q);
  const atoms = doc.model.atoms.map((a) => {
    const m = atomAt.get(a.id);
    // (the side its label runs to, where it was set by hand: only where the marks say it - turned with the rest - else as it is)
    const side = m && "labelSide" in m ? m.labelSide : a.labelSide;
    if (!m || (same(a.chargeAt, m.chargeAt) && same(a.stereoAt, m.stereoAt) && side === a.labelSide)) return a;
    changed = true;
    const { chargeAt: _q, stereoAt: _s, labelSide: _l, ...rest } = a;
    return { ...rest, ...(m.chargeAt ? { chargeAt: m.chargeAt } : {}), ...(m.stereoAt ? { stereoAt: m.stereoAt } : {}), ...(side ? { labelSide: side } : {}) };
  });
  const bonds = doc.model.bonds.map((b) => {
    const m = bondAt.get(b.id);
    if (!m || same(b.stereoAt, m.stereoAt)) return b;
    changed = true;
    const { stereoAt: _s, ...rest } = b;
    return { ...rest, ...(m.stereoAt ? { stereoAt: m.stereoAt } : {}) };
  });
  return changed ? { ...doc, model: { atoms, bonds } } : doc;
}

/** `doc` without the atoms and bonds given, nor the arrows, pluses and words: what a cut takes. */
export function deleteDrawn(
  doc: WorkspaceDocument,
  atoms: Set<number>,
  bonds: Set<number>,
  arrows: Set<number>,
  pluses: Set<number>,
  captions: Set<number> = new Set(),
): WorkspaceDocument {
  const rest = atoms.size || bonds.size ? deleteParts(doc, atoms, bonds) : doc;
  const keptArrows = rest.arrows.filter((a) => !arrows.has(a.id));
  const keptPluses = (rest.pluses ?? []).filter((p) => !pluses.has(p.id));
  const keptCaptions = (rest.captions ?? []).filter((c) => !captions.has(c.id));
  if (
    keptArrows.length === rest.arrows.length &&
    keptPluses.length === (rest.pluses ?? []).length &&
    keptCaptions.length === (rest.captions ?? []).length
  ) {
    return rest;
  }
  return withoutArrowsOf({ ...rest, arrows: keptArrows, pluses: keptPluses, captions: keptCaptions }, doc, arrows);
}

// --- words ---------------------------------------------------------------------

/** `doc` with words added where `c` says; they are numbered `nextCaptionId`. */
export function addCaption(doc: WorkspaceDocument, c: Omit<Caption, "id">): WorkspaceDocument {
  const id = doc.nextCaptionId ?? 1;
  return { ...doc, nextCaptionId: id + 1, captions: [...(doc.captions ?? []), { ...c, id }] };
}

/** `doc` with the words `id` changed: written anew, moved, put over an arrow or (null) taken from it. */
export function updateCaption(
  doc: WorkspaceDocument,
  id: number,
  patch: CaptionPatch,
): WorkspaceDocument {
  const captions = doc.captions ?? [];
  const index = captions.findIndex((c) => c.id === id);
  if (index < 0) return doc;
  const { arrow, of, branch, width, align, size, font, lines, marks, number, ...rest } = patch;
  const was = captions[index];
  // (taken from their arrow: it as long as it is drawn, they as they lie - utils/wordsStand)
  if (arrow === null && was.arrow != null && !was.stands) return updateCaption(withWordsStanding(doc, new Set([id]), editorLayoutOptions(styleOf(doc.style))), id, patch);
  // (belonging to the structure it did, unless said - none, free; put over an arrow, free of it)
  const owner = of === undefined ? was.of : (of ?? undefined);
  // (over the arrow it was over, unless said; as wide as it was, unless said - none, as its words)
  const link = arrow === undefined ? was.arrow : (arrow ?? undefined);
  // (the words of the cycle's arrow they were, unless said - none, free)
  const by = branch === undefined ? was.branch : (branch ?? undefined);
  const wide = width === undefined ? was.width : width != null && width > 0 ? width : undefined;
  // (centred, unless said otherwise)
  const lie = align === undefined ? was.align : align === "center" ? undefined : align;
  // (its own size, unless said - none, the labels'; its letters marked as they were, unless said - none, plain)
  const sized = size === undefined ? was.size : size != null && size > 0 ? size : undefined;
  // (its own typeface and line spacing, unless said - none, the labels' and single)
  const face = font === undefined ? was.font : font || undefined;
  const spaced = lines === undefined ? was.lines : lines != null && lines > 0 && lines !== 1 ? lines : undefined;
  const marked = marks === undefined ? was.marks : marks.length ? marks : undefined;
  const { arrow: _was, of: _of, number: _number, branch: _by, width: _wide, align: _lie, size: _size, font: _font, lines: _lines, marks: _marks, stands: _stands, ...kept } = was;
  // (put over an arrow or by a cycle's, given a width or cells, they are laid by that - given a width where they are, about the middle
  //  they had; else they stand as they stood)
  const stands = !was.stands || arrow != null || branch || (width != null && width > 0) || rest.grid ? undefined : standsWritten(was.stands, was.text, rest.text ?? was.text);
  const middle = was.stands && !stands && link == null && wide != null && rest.x == null ? was.stands.parts : [];
  const off = (k: "x" | "y") => middle.reduce((sum, p) => sum + p[k] / middle.length, 0);
  const next: Caption = {
    ...kept,
    ...(middle.length ? { x: was.x + off("x"), y: was.y + off("y") } : {}),
    ...rest,
    ...(stands ? { stands } : {}),
    ...(link != null ? { arrow: link } : owner ? { of: owner } : by ? { branch: by } : {}),
    // (a compound's number while it belongs to a drawing's structure, unless said: free, words only)
    ...((number ?? was.number) && link == null && owner && "atom" in owner ? { number: true as const } : {}),
    ...(wide != null ? { width: wide } : {}),
    ...(lie ? { align: lie } : {}),
    ...(sized != null ? { size: sized } : {}),
    ...(face ? { font: face } : {}),
    ...(spaced != null ? { lines: spaced } : {}),
    ...(marked ? { marks: marked } : {}),
  };
  const sameMarks = JSON.stringify(next.marks ?? []) === JSON.stringify(was.marks ?? []);
  if (next.text === was.text && next.x === was.x && next.y === was.y && next.arrow === was.arrow && next.of === was.of && next.number === was.number && next.branch === was.branch && next.width === was.width && next.align === was.align && next.size === was.size && next.font === was.font && next.lines === was.lines && JSON.stringify(next.grid) === JSON.stringify(was.grid) && next.stands === was.stands && sameMarks) return doc;
  const out = captions.slice();
  out[index] = next;
  return { ...doc, captions: out };
}

// --- PDFs ------------------------------------------------------------------

/** `doc` with a PDF on the page. */
export function addPdf(doc: WorkspaceDocument, pdf: Omit<PdfItem, "id">): WorkspaceDocument {
  const id = doc.nextPdfId ?? 1;
  return { ...doc, pdfs: [...(doc.pdfs ?? []), { ...pdf, id }], nextPdfId: id + 1 };
}

/**
 * `doc` with every PDF of one file given the sizes of its pages: a PDF put down locked, its pages unknown, and opened with its
 * password. The page on top stays on top where it is still a page; pages laid out each in a place of its own (`placed`) go back in
 * rows, for those places were made for pages that were not these.
 */
export function setPdfPages(doc: WorkspaceDocument, sha256: string, pages: [number, number][]): WorkspaceDocument {
  if (!doc.pdfs?.some((p) => p.sha256 === sha256)) return doc;
  return {
    ...doc,
    pdfs: doc.pdfs.map((p) => {
      if (p.sha256 !== sha256) return p;
      const { placed: _placed, ...rest } = p;
      return { ...rest, pages, page: Math.min(p.page, Math.max(0, pages.length - 1)) };
    }),
  };
}

/** `doc` with a PDF moved, turned to another page, spread, its pages put back in their rows (`placed: null`), or made an icon - unchanged where it has no such PDF, or the page is none of its. */
export function updatePdf(
  doc: WorkspaceDocument,
  id: number,
  patch: Partial<Pick<PdfItem, "x" | "y" | "page" | "spread" | "icon">> & { reading?: PdfItem["reading"] | null; placed?: null },
): WorkspaceDocument {
  const pdf = doc.pdfs?.find((p) => p.id === id);
  if (!pdf) return doc;
  if (patch.page != null && (!Number.isInteger(patch.page) || patch.page < 0 || patch.page >= pdf.pages.length)) return doc;
  const { reading, placed, ...rest } = patch;
  const next: PdfItem = { ...pdf, ...rest };
  if (next.spread === false) delete next.spread;
  if (next.icon === false) delete next.icon;
  if (placed === null) {
    if (!pdf.placed) return doc;
    delete next.placed;
  }
  // (read no longer; or read from where it was, no further than its last page, neither far smaller nor far larger)
  if (reading === null) delete next.reading;
  else if (reading) next.reading = readingOf(reading, pdf.pages.length);
  return { ...doc, pdfs: doc.pdfs!.map((p) => (p.id === id ? next : p)) };
}

/**
 * `doc` with a page of a PDF put in a place of its own, its middle at
 * (x, y) on the page - kept from where the PDF lies, so that it goes with
 * it - on top of its other pages: unchanged where it has no such PDF or
 * page, or the page lies there already.
 */
export function placePdfPage(doc: WorkspaceDocument, id: number, page: number, x: number, y: number): WorkspaceDocument {
  const pdf = doc.pdfs?.find((p) => p.id === id);
  if (!pdf || !Number.isInteger(page) || page < 0 || page >= pdf.pages.length || !Number.isFinite(x) || !Number.isFinite(y)) return doc;
  const was = pdf.placed ?? [];
  const at = { page, x: x - pdf.x, y: y - pdf.y };
  const last = was[was.length - 1];
  if (last && last.page === page && last.x === at.x && last.y === at.y) return doc;
  const next: PdfItem = { ...pdf, placed: [...was.filter((q) => q.page !== page), at] };
  return { ...doc, pdfs: doc.pdfs!.map((p) => (p.id === id ? next : p)) };
}

/**
 * `doc` with a page of a PDF spread put back in its row, where Meno lays it,
 * from a place of its own (Delete on it selected - docs/PDF.md, *Pages placed
 * one by one*; nothing is taken away): unchanged where it lies there already,
 * or there is no such PDF or page.
 */
export function unplacePdfPage(doc: WorkspaceDocument, id: number, page: number): WorkspaceDocument {
  const pdf = doc.pdfs?.find((p) => p.id === id);
  if (!pdf?.placed?.some((q) => q.page === page)) return doc;
  const rest = pdf.placed.filter((q) => q.page !== page);
  const next: PdfItem = { ...pdf, placed: rest };
  if (!rest.length) delete next.placed;
  return { ...doc, pdfs: doc.pdfs!.map((p) => (p.id === id ? next : p)) };
}

/** `doc` without the PDFs `ids`. */
export function removePdfs(doc: WorkspaceDocument, ids: ReadonlySet<number>): WorkspaceDocument {
  if (!ids.size || !(doc.pdfs ?? []).some((p) => ids.has(p.id))) return doc;
  return { ...doc, pdfs: doc.pdfs!.filter((p) => !ids.has(p.id)) };
}

/** `doc` without a PDF. */
/** Where a PDF is read in the column, as far as it can be: its pages there, at a size between a quarter and eight times the column's width. */
export function readingOf(r: { at: number; zoom: number }, pages: number): NonNullable<PdfItem["reading"]> {
  const at = Number.isFinite(r.at) ? Math.min(Math.max(0, r.at), Math.max(0, pages - 1) + 0.999) : 0;
  const zoom = Number.isFinite(r.zoom) ? Math.min(8, Math.max(0.25, r.zoom)) : 1;
  return { at, zoom };
}

export function removePdf(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  if (!doc.pdfs?.some((p) => p.id === id)) return doc;
  return { ...doc, pdfs: doc.pdfs.filter((p) => p.id !== id) };
}

// --- pictures ------------------------------------------------------------------

/** A turn kept as it is - an angle, from -π to π - and none where it is none. */
function turnOf(turn: number | undefined): { turn?: number } {
  if (!turn) return {};
  const t = ownMath.atan2(ownMath.sin(turn), ownMath.cos(turn));
  return Math.abs(t) < 1e-9 ? {} : { turn: t };
}

/**
 * Pictures held, as they go on the page: each as it would be printed
 * (lib/picture/image `printedSize`), the first's middle at `at`, the others
 * to its right, a bond apart.
 */
export function picturesInRow(held: readonly PictureToAdd[], at: { x: number; y: number }, point = POINT): Omit<PictureItem, "id">[] {
  const out: Omit<PictureItem, "id">[] = [];
  let x = at.x;
  for (const h of held) {
    if (typeof h?.name !== "string" || typeof h.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(h.sha256)) continue;
    if (!PICTURE_MEDIA.includes(h.media) || !(h.width > 0) || !(h.height > 0)) continue;
    const size = printedSize(h);
    const w = size.w * point;
    if (out.length) x += w / 2;
    out.push({ name: h.name, sha256: h.sha256, media: h.media, px: [h.width, h.height], x, y: at.y, w, h: size.h * point, ...(h.from ? { from: h.from } : {}) });
    x += w / 2 + NOMINAL_BOND_LENGTH;
  }
  return out;
}

/** A row of pictures put down clear of what lies there - other pictures, PDFs and their names - moved along to the right until none lies over it. */
export function clearOfPictures<T extends Omit<PictureItem, "id">>(row: T[], doc: Pick<WorkspaceDocument, "pictures" | "pdfs">): T[] {
  if (!row.length) return row;
  const box = (p: Pick<PictureItem, "x" | "y" | "w" | "h" | "turn">) => {
    const c = Math.abs(ownMath.cos(p.turn ?? 0));
    const s = Math.abs(ownMath.sin(p.turn ?? 0));
    const hw = (p.w * c + p.h * s) / 2;
    const hh = (p.w * s + p.h * c) / 2;
    return { x0: p.x - hw, x1: p.x + hw, y0: p.y - hh, y1: p.y + hh };
  };
  const taken = [...(doc.pictures ?? []).map(box), ...(doc.pdfs ?? []).map(pdfRoom)];
  const step = Math.max(...row.map((p) => p.w)) / 2 + NOMINAL_BOND_LENGTH;
  for (let n = 0; n < 200; n++) {
    const moved = row.map((p) => ({ ...p, x: p.x + n * step }));
    if (!moved.some((p) => taken.some((t) => overlaps(box(p), t)))) return moved;
  }
  return row;
}

/** `doc` with a picture put on the page; it is numbered `nextPictureId`. */
export function addPicture(doc: WorkspaceDocument, picture: Omit<PictureItem, "id">): WorkspaceDocument {
  const id = doc.nextPictureId ?? 1;
  return { ...doc, pictures: [...(doc.pictures ?? []), { ...picture, id }], nextPictureId: id + 1 };
}

/** `doc` with the picture `id` moved, made larger or smaller - never to nothing - or turned. */
export function updatePicture(doc: WorkspaceDocument, id: number, patch: Partial<Pick<PictureItem, "x" | "y" | "w" | "h" | "turn">>): WorkspaceDocument {
  const was = doc.pictures?.find((p) => p.id === id);
  if (!was) return doc;
  const { turn, ...rest } = patch;
  const { turn: _, ...kept } = was;
  const next: PictureItem = { ...kept, ...rest, ...turnOf(turn !== undefined ? turn : was.turn) };
  if (!(next.w > 0) || !(next.h > 0) || ![next.x, next.y, next.w, next.h].every(Number.isFinite)) return doc;
  return { ...doc, pictures: doc.pictures!.map((p) => (p.id === id ? next : p)) };
}

/** `doc` without the pictures `ids`. */
export function removePictures(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  if (!doc.pictures?.some((p) => gone.has(p.id))) return doc;
  return { ...doc, pictures: doc.pictures.filter((p) => !gone.has(p.id)) };
}

/** `doc` with the words `ids` marked as `marksFor` says for each - their letters set otherwise - unchanged where nothing changes. */
export function markCaptions(doc: WorkspaceDocument, ids: Iterable<number>, marksFor: (c: Caption) => WordsMark[]): WorkspaceDocument {
  const take = new Set(ids);
  let changed = false;
  const captions = (doc.captions ?? []).map((c) => {
    if (!take.has(c.id)) return c;
    const marks = marksFor(c);
    if (JSON.stringify(marks) === JSON.stringify(c.marks ?? [])) return c;
    changed = true;
    const { marks: _was, ...kept } = c;
    return marks.length ? { ...kept, marks } : kept;
  });
  return changed ? { ...doc, captions } : doc;
}

// --- slides ----------------------------------------------------------------------

/** `doc` with a slide put on the page, last in the talk's order; it is numbered `nextSlideId`. */
export function addSlide(doc: WorkspaceDocument, slide: Omit<Slide, "id">): WorkspaceDocument {
  if (![slide.x, slide.y, slide.w, slide.h].every(Number.isFinite) || !(slide.w > 0) || !(slide.h > 0)) return doc;
  const id = doc.nextSlideId ?? 1;
  return { ...doc, slides: [...(doc.slides ?? []), { ...slide, id }], nextSlideId: id + 1 };
}

/** `doc` with the slides a file or a copy brings put on it, in their order, last in the talk's: their steps on what came with them, as `on` names it here, and those numbered on. */
export const addSlides = <T>(doc: WorkspaceDocument, slides: readonly SlideNaming<T>[], on: (t: T) => Thing | null): WorkspaceDocument =>
  slides.reduce((d, { id: _, ...s }) => addSlide(d, slideOpened(s, on, nextStepId(d.slides))), doc);

/**
 * `doc` with the slide `id` moved, made larger or smaller - never to nothing - or shown with the page about it, or not; a print
 * frame moved, or given another paper with the size that paper is (presenting/printFrames `withPaper`). A slide is never given a
 * paper here, nor a print frame shown with the page about it: what each is stays.
 */
export function updateSlide(doc: WorkspaceDocument, id: number, patch: Partial<Pick<Slide, "x" | "y" | "w" | "h" | "paper">> & { around?: boolean }): WorkspaceDocument {
  const was = doc.slides?.find((s) => s.id === id);
  if (!was) return doc;
  const { around, paper, ...place } = patch;
  const { around: _, paper: had, ...kept } = was;
  // (a print frame's size is its paper's: changed only with it)
  const next: Slide = had
    ? { ...kept, x: place.x ?? kept.x, y: place.y ?? kept.y, ...(paper ? { w: place.w ?? kept.w, h: place.h ?? kept.h } : {}), paper: paper ?? had }
    : { ...kept, ...place, ...((around ?? was.around) ? { around: true as const } : {}) };
  if (!(next.w > 0) || !(next.h > 0) || ![next.x, next.y, next.w, next.h].every(Number.isFinite)) return doc;
  return { ...doc, slides: doc.slides!.map((s) => (s.id === id ? next : s)) };
}

/** `doc` with a slide's notes these words; none, with no notes. A print frame is in no talk, and has none. */
export function noteSlide(doc: WorkspaceDocument, id: number, words: string): WorkspaceDocument {
  const was = doc.slides?.find((s) => s.id === id && !s.paper);
  if (!was || (was.notes ?? "") === words) return doc;
  const { notes: _, ...rest } = was;
  return { ...doc, slides: doc.slides!.map((s) => (s === was ? { ...rest, ...(words ? { notes: words } : {}) } : s)) };
}

/**
 * `doc` with the slide `id` at `to` in the talk's order, from 0 - the others moving up or down one. The print frames are not in
 * the talk: each keeps its place among the slides, and one is never put in the talk's order.
 */
export function orderSlide(doc: WorkspaceDocument, id: number, to: number): WorkspaceDocument {
  const slides = doc.slides ?? [];
  const talk = talkOf(slides);
  const from = talk.findIndex((s) => s.id === id);
  const at = Math.max(0, Math.min(talk.length - 1, Math.round(to)));
  if (from < 0 || at === from) return doc;
  const rest = talk.filter((s) => s.id !== id);
  const order = [...rest.slice(0, at), talk[from], ...rest.slice(at)];
  let k = 0;
  return { ...doc, slides: slides.map((s) => (s.paper ? s : order[k++])) };
}

/** `doc` without the slides `ids`. */
export function removeSlides(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  if (!doc.slides?.some((s) => gone.has(s.id))) return doc;
  return { ...doc, slides: doc.slides.filter((s) => !gone.has(s.id)) };
}

// --- shapes ----------------------------------------------------------------------

/** How far *Box around these* stands clear of what it is round: a third of a bond. */
export const SHAPE_PAD = NOMINAL_BOND_LENGTH / 3;

const finite = (...xs: number[]) => xs.every(Number.isFinite);

/** `doc` with a shape put on the page, over the others; it is numbered `nextShapeId`. A box with no room, or a line with no length, is not. */
export function addShape(doc: WorkspaceDocument, shape: Omit<Shape, "id">): WorkspaceDocument {
  const { x0, y0, x1, y1 } = shape;
  if (!finite(x0, y0, x1, y1) || (shape.radius != null && !finite(shape.radius))) return doc;
  if (isBox(shape.kind) ? !(x1 > x0 && y1 > y0) : x0 === x1 && y0 === y1) return doc;
  const id = doc.nextShapeId ?? 1;
  return { ...doc, shapes: [...(doc.shapes ?? []), { ...shape, id }], nextShapeId: id + 1 };
}

/** `s` as `patch` changes it: a line as wide as the bonds', plain and no colour of its own being what a shape has when it says nothing. */
function patched(s: Shape, patch: ShapePatch): Shape {
  const { width, dash, stroke, fill, round, word, ...place } = patch;
  const { width: w0, dash: d0, stroke: s0, fill: f0, round: n0, word: t0, ...rest } = s;
  const w = width === undefined ? w0 : width != null && width > 0 && Number.isFinite(width) ? width : undefined;
  const d = dash === undefined ? d0 : dash || undefined;
  const st = stroke === undefined ? s0 : (stroke ?? undefined);
  const f = !isFilled(s.kind) ? undefined : fill === undefined ? f0 : (fill ?? undefined);
  // (brackets: round ones or square, and what is written at their upper right - "", nothing)
  const n = s.kind === "brackets" && (round === undefined ? n0 : round);
  const t = s.kind !== "brackets" ? undefined : word === undefined ? t0 : (word?.trim() ?? undefined);
  // (square corners: no radius kept)
  const { radius: r0, ...kept } = { ...rest, ...place };
  const r = r0 != null && r0 > 0 && rest.kind === "rect" ? r0 : undefined;
  return { ...kept, ...(r ? { radius: r } : {}), ...(w ? { width: w } : {}), ...(d ? { dash: true as const } : {}), ...(st ? { stroke: st } : {}), ...(f ? { fill: f } : {}), ...(n ? { round: true as const } : {}), ...(t != null ? { word: t } : {}) };
}

const sameShape = (a: Shape, b: Shape) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `doc` with the shape `id` changed as `patch` says - never to a box with no
 * room, nor to a line with no length (as `addShape` and the reader refuse
 * one: a line's end dragged onto its other end was kept, then lost on
 * saving).
 */
export function updateShape(doc: WorkspaceDocument, id: number, patch: ShapePatch): WorkspaceDocument {
  const was = doc.shapes?.find((x) => x.id === id);
  if (!was) return doc;
  const next = patched(was, patch);
  const roomless = isBox(next.kind) ? !(next.x1 > next.x0 && next.y1 > next.y0) : next.x0 === next.x1 && next.y0 === next.y1;
  if (!finite(next.x0, next.y0, next.x1, next.y1) || roomless || sameShape(was, next)) return doc;
  return { ...doc, shapes: doc.shapes!.map((x) => (x.id === id ? next : x)) };
}

/** `doc` with the shapes `ids` changed alike as `patch` says - their look, not where they are. */
export function restyleShapes(doc: WorkspaceDocument, ids: Iterable<number>, patch: Pick<ShapePatch, "width" | "dash" | "stroke" | "fill" | "round">): WorkspaceDocument {
  const take = new Set(ids);
  let changed = false;
  const shapes = (doc.shapes ?? []).map((x) => {
    if (!take.has(x.id)) return x;
    const next = patched(x, patch);
    if (sameShape(x, next)) return x;
    changed = true;
    return next;
  });
  return changed ? { ...doc, shapes } : doc;
}

// --- writing by hand -----------------------------------------------------------

const sameLook = (a: InkLook, b: InkLook) => a.pen === b.pen && a.width === b.width && (a.color ?? null) === (b.color ?? null);

/** `doc` with a stroke written: on the piece `join` where that is in the same pen, else a piece of its own, numbered `nextInkId`. */
export function addInkStroke(doc: WorkspaceDocument, look: InkLook, stroke: InkStroke, join?: number | null): WorkspaceDocument {
  if (stroke.points.length < 3 || !stroke.points.every(Number.isFinite)) return doc;
  const piece = join != null ? doc.inks?.find((k) => k.id === join) : undefined;
  if (piece && sameLook(piece, look)) return { ...doc, inks: doc.inks!.map((k) => (k.id === piece.id ? { ...k, strokes: [...k.strokes, stroke] } : k)) };
  const id = doc.nextInkId ?? 1;
  return { ...doc, inks: [...(doc.inks ?? []), { id, pen: look.pen, width: look.width, ...(look.color ? { color: look.color } : {}), strokes: [stroke] }], nextInkId: id + 1 };
}

/** `doc` with a piece of writing added whole - pasted, say - numbered `nextInkId`. */
export function addInk(doc: WorkspaceDocument, piece: Omit<Ink, "id">): WorkspaceDocument {
  if (!piece.strokes.length) return doc;
  const id = doc.nextInkId ?? 1;
  return { ...doc, inks: [...(doc.inks ?? []), { ...piece, id }], nextInkId: id + 1 };
}

/** `doc` with a stroke written on page `page` of the PDF `pdf`: on its piece `join` (by place) where that is on the same page in the same pen, else a piece of its own. */
export function addPdfInkStroke(doc: WorkspaceDocument, pdf: number, page: number, look: InkLook, stroke: InkStroke, join?: number | null): WorkspaceDocument {
  const p = doc.pdfs?.find((x) => x.id === pdf);
  if (!p || page < 0 || page >= p.pages.length || stroke.points.length < 3 || !stroke.points.every(Number.isFinite)) return doc;
  const inks = p.inks ?? [];
  const piece = join != null ? inks[join] : undefined;
  const next =
    piece && piece.page === page && sameLook(piece, look)
      ? inks.map((k, i) => (i === join ? { ...k, strokes: [...k.strokes, stroke] } : k))
      : [...inks, { page, pen: look.pen, width: look.width, ...(look.color ? { color: look.color } : {}), strokes: [stroke] }];
  return { ...doc, pdfs: doc.pdfs!.map((x) => (x.id === pdf ? { ...x, inks: next } : x)) };
}

/** `doc` without the strokes `cuts` names on PDFs' pages - a piece left with none, gone. */
export function removePdfInkStrokes(doc: WorkspaceDocument, cuts: readonly { pdf: number; piece: number; index: number }[]): WorkspaceDocument {
  if (!cuts.length || !doc.pdfs?.length) return doc;
  let changed = false;
  const pdfs = doc.pdfs.map((p) => {
    const mine = cuts.filter((c) => c.pdf === p.id);
    if (!mine.length || !p.inks?.length) return p;
    const inks = p.inks.flatMap((k, i) => {
      const gone = new Set(mine.filter((c) => c.piece === i).map((c) => c.index));
      if (!gone.size) return [k];
      changed = true;
      const strokes = k.strokes.filter((_, j) => !gone.has(j));
      return strokes.length ? [{ ...k, strokes }] : [];
    });
    if (inks.length === p.inks.length && !changed) return p;
    const { inks: _was, ...rest } = p;
    return inks.length ? { ...rest, inks } : rest;
  });
  return changed ? { ...doc, pdfs } : doc;
}

/** `doc` without the strokes `cuts` names - a piece left with none, gone. */
export function removeInkStrokes(doc: WorkspaceDocument, cuts: readonly { id: number; index: number }[]): WorkspaceDocument {
  if (!cuts.length || !doc.inks?.length) return doc;
  const gone = new Map<number, Set<number>>();
  for (const c of cuts) gone.set(c.id, (gone.get(c.id) ?? new Set()).add(c.index));
  let changed = false;
  const inks = doc.inks.flatMap((k) => {
    const g = gone.get(k.id);
    if (!g) return [k];
    const strokes = k.strokes.filter((_, i) => !g.has(i));
    if (strokes.length === k.strokes.length) return [k];
    changed = true;
    return strokes.length ? [{ ...k, strokes }] : [];
  });
  return changed ? { ...doc, inks } : doc;
}

/** `doc` with the pieces `ids` in `color` - or, null, the pen's own. */
export function colourInks(doc: WorkspaceDocument, ids: Iterable<number>, color: string | null): WorkspaceDocument {
  const take = new Set(ids);
  let changed = false;
  const inks = (doc.inks ?? []).map((k) => {
    if (!take.has(k.id) || (k.color ?? null) === color) return k;
    changed = true;
    const { color: _was, ...rest } = k;
    return color ? { ...rest, color } : rest;
  });
  return changed ? { ...doc, inks } : doc;
}

/** `doc` without the pieces of writing `ids`. */
export function removeInks(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  if (!doc.inks?.some((k) => gone.has(k.id))) return doc;
  return { ...doc, inks: doc.inks.filter((k) => !gone.has(k.id)) };
}

// --- catalytic cycles --------------------------------------------------------

/** `doc` with a catalytic cycle put on the page; it is numbered `nextCycleId`. One with no radius is not. */
export function addCycle(doc: WorkspaceDocument, cycle: Omit<Cycle, "id">): WorkspaceDocument {
  if (!finite(cycle.x, cycle.y, cycle.r) || !(cycle.r > 0)) return doc;
  const id = doc.nextCycleId ?? 1;
  return { ...doc, cycles: [...(doc.cycles ?? []), { ...cycle, id }], nextCycleId: id + 1 };
}

/** A change to a cycle: which way it goes, its arrows coming in and going out, its colour (null: none of its own), its arrows' gap (null: Meno's) and the gaps set by hand at their ends (`endKey`; a null, that end's taken away). */
export type CyclePatch = { ccw?: boolean; branches?: CycleBranch[]; color?: string | null; gap?: number | null; ends?: Record<string, number | null> };

/** `doc` with the cycle `id` changed as `patch` says. */
export function updateCycle(doc: WorkspaceDocument, id: number, patch: CyclePatch): WorkspaceDocument {
  const at = (doc.cycles ?? []).findIndex((c) => c.id === id);
  if (at < 0) return doc;
  const { ccw: _w, branches: _b, color: _c, gap: _g, ends: _e, ...rest } = doc.cycles![at];
  const was = doc.cycles![at];
  const gap = patch.gap === undefined ? was.gap : patch.gap ?? undefined;
  const ends = { ...(was.ends ?? {}) };
  for (const [k, v] of Object.entries(patch.ends ?? {})) {
    if (v == null || !Number.isFinite(v)) delete ends[k];
    else ends[k] = Math.min(GAP_MOST, Math.max(0, v));
  }
  const ccw = patch.ccw === undefined ? was.ccw : patch.ccw || undefined;
  // (one arrow of each way at a place, at most: a second the same is not kept)
  const given = patch.branches?.filter((b, i, all) => all.findIndex((x) => sameBranch(x, b)) === i);
  const branches = given === undefined ? was.branches : given.length ? given : undefined;
  const color = patch.color === undefined ? was.color : patch.color ?? undefined;
  const next: Cycle = {
    ...rest,
    ...(ccw ? { ccw: true as const } : {}),
    ...(branches ? { branches } : {}),
    ...(color ? { color } : {}),
    ...(gap != null && Number.isFinite(gap) ? { gap: Math.min(GAP_MOST, Math.max(0, gap)) } : {}),
    ...(Object.keys(ends).length ? { ends } : {}),
  };
  return freedOfBranches({ ...doc, cycles: doc.cycles!.map((c, i) => (i === at ? next : c)) });
}

/** `doc` without the cycles `ids` - and without the atom maps made on their arrows, what those put on the structures taken off them, as a reaction arrow's go with it. */
export function removeCycles(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  if (!doc.cycles?.some((c) => gone.has(c.id))) return doc;
  const left = freedOfBranches({ ...doc, cycles: doc.cycles.filter((c) => !gone.has(c.id)) });
  const maps = left.structureMaps?.filter((m) => m.cycle == null || !gone.has(m.cycle));
  return maps && maps.length < left.structureMaps!.length ? setStructureMaps(left, maps) : left;
}

/** `doc` with the words of a cycle's arrow no longer there - taken away, or its cycle - free words where they stand. */
function freedOfBranches(doc: WorkspaceDocument): WorkspaceDocument {
  const there = (b: CaptionBranch) => !!doc.cycles?.some((c) => c.id === b.cycle && c.branches?.some((x) => sameBranch(x, b)));
  if (!doc.captions?.some((w) => w.branch && !there(w.branch))) return doc;
  return { ...doc, captions: doc.captions.map((w) => (w.branch && !there(w.branch) ? (({ branch: _b, ...free }) => free)(w) : w)) };
}

/** `doc` without the shapes `ids`. */
export function removeShapes(doc: WorkspaceDocument, ids: Iterable<number>): WorkspaceDocument {
  const gone = new Set(ids);
  if (!doc.shapes?.some((x) => gone.has(x.id))) return doc;
  return { ...doc, shapes: doc.shapes.filter((x) => !gone.has(x.id)) };
}

/** Where the shape `s` lies moved by `d`, as `MarkPlaces` says it. */
export function shapePlace(s: Shape, d: { x: number; y: number }): NonNullable<MarkPlaces["shapes"]>[number] {
  const m = shapeMoved(s, d);
  return { id: s.id, x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1 };
}

export function removeCaption(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const captions = (doc.captions ?? []).filter((c) => c.id !== id);
  return captions.length === (doc.captions ?? []).length ? doc : { ...doc, captions };
}

/** `doc` with the words over each arrow `by` names moved as far as it says, as their arrow went: drawn out by an end. */
function withCaptionsBy(doc: WorkspaceDocument, by: Map<number, { x: number; y: number }>): WorkspaceDocument {
  if (!doc.captions?.some((c) => c.arrow != null && by.has(c.arrow))) return doc;
  return {
    ...doc,
    captions: doc.captions.map((c) => {
      const d = c.arrow != null ? by.get(c.arrow) : undefined;
      return d && (d.x || d.y) ? { ...c, x: c.x + d.x, y: c.y + d.y } : c;
    }),
  };
}

/**
 * `next`, which holds the arrows `gone` no more, with what they left behind made good: the numbers and reacting centres their atom maps
 * showed (in `before`) taken off the drawing and its molecules in 3D, the maps that stay numbered in their schemes as they now are
 * (`mapsWritten`), and the words over them left where they are, as they stand, over nothing.
 */
function withoutArrowsOf(next: WorkspaceDocument, before: WorkspaceDocument, gone: ReadonlySet<number>): WorkspaceDocument {
  const held = pageMaps(before);
  const goes = (m: PageMapAt) => "arrow" in m.key && gone.has(m.key.arrow);
  const mapped = held.filter(goes);
  const doc = mapped.length ? { ...next, ...mapsWritten(next, mapped, mapsTogether(held, (_m, k) => goes(held[k]))) } : next;
  const left = new Map((doc.captions ?? []).flatMap((c) => (c.arrow != null && gone.has(c.arrow) ? [[c.id, c.arrow] as const] : [])));
  return withWordsLaidAgain(withWordsOverIfNear(doc, left, before), new Set(left.keys()), editorLayoutOptions(styleOf(doc.style)));
}

// --- colour ----------------------------------------------------------------

/**
 * `doc` with the atoms and bonds `parts` names given `color` - drawn in it
 * (`which` "color"), or highlighted in it - or (null) none; and its
 * electron-pushing arrows drawn in it.
 */
export function colourParts(
  doc: WorkspaceDocument,
  parts: { atoms: Iterable<number>; bonds: Iterable<number>; pushes?: Iterable<number> },
  which: "color" | "highlight",
  color: string | null,
): WorkspaceDocument {
  const atomIds = new Set(parts.atoms);
  const bondIds = new Set(parts.bonds);
  let changed = false;
  const paint = <T extends { id: number; color?: string; highlight?: string }>(x: T, named: ReadonlySet<number>): T => {
    if (!named.has(x.id) || (x[which] ?? null) === color) return x;
    changed = true;
    const { [which]: _was, ...rest } = x;
    return (color ? { ...rest, [which]: color } : rest) as T;
  };
  const atoms = doc.model.atoms.map((a) => paint(a, atomIds));
  const bonds = doc.model.bonds.map((b) => paint(b, bondIds));
  const pushIds = new Set(which === "color" ? (parts.pushes ?? []) : []);
  const relations = pushIds.size ? (doc.relations ?? []).map((r) => paint(r, pushIds)) : doc.relations;
  return changed ? { ...doc, model: { atoms, bonds }, ...(relations ? { relations } : {}) } : doc;
}

/** `doc` with the rings `keys` filled with `color`, or (null) not. */
export function fillRings(doc: WorkspaceDocument, keys: readonly string[], color: string | null): WorkspaceDocument {
  const was = doc.ringFills ?? {};
  const next = { ...was };
  // (a ring no longer drawn - undone away under an open colour card - is
  // given nothing: its fill was a step that changed nothing to be seen,
  // and came back on the next ring drawn with its atoms' ids)
  for (const k of keys.filter((key) => ringThere(doc.model, key))) {
    if (color) next[k] = color;
    else delete next[k];
  }
  return keys.every((k) => was[k] === next[k]) ? doc : { ...doc, ringFills: next };
}

// --- aromatic circles ------------------------------------------------------

export function setAromaticEnabled(
  doc: WorkspaceDocument,
  enabled: boolean,
): WorkspaceDocument {
  return doc.aromaticEnabled === enabled
    ? doc
    : { ...doc, aromaticEnabled: enabled };
}

/**
 * The workspace in drawing style `style`, set as it is - nothing on the page
 * converted: as a file saved without one is given Settings'. A change of
 * style from the canvas converts the page with it (./restyle
 * `restyledDocument`).
 */
export function setDocumentStyle(doc: WorkspaceDocument, style: StyleChoice): WorkspaceDocument {
  return doc.style === style ? doc : { ...doc, style };
}

/** The workspace in styles in 3D `style3d`, set as they are: its molecules drawn in them. */
export function setDocumentStyle3d(doc: WorkspaceDocument, style3d: Workspace3D): WorkspaceDocument {
  return doc.style3d === style3d ? doc : { ...doc, style3d };
}

export function setRingEnabled(
  doc: WorkspaceDocument,
  key: string,
  enabled: boolean,
): WorkspaceDocument {
  if (!!doc.aromaticRings[key] === enabled) return doc;
  return { ...doc, aromaticRings: { ...doc.aromaticRings, [key]: enabled } };
}

/**
 * Ring `key`'s circle drawn, or taken off where it has one, every other ring as it is: on a page that gave every aromatic ring a circle
 * (`aromaticEnabled`), each of the others has its own from here on.
 */
export function ringToggled(doc: WorkspaceDocument, key: string): WorkspaceDocument {
  const on = circlesOf(doc);
  return { ...doc, aromaticEnabled: false, aromaticRings: { ...doc.aromaticRings, ...on, [key]: !on[key] } };
}

// --- texts -------------------------------------------------------------------

/** A text as it is held: its lines ended "\n", however its file ended them - Windows writes "\r\n". */
const heldText = (text: string) => text.replace(/\r\n?/g, "\n");

/**
 * Texts added, each after those it holds, and the id of the last: one it
 * holds already - the same name and text - not added again, its id given;
 * one with no name, a new one, named (utils/texts `newTextName`). One that
 * could not be read whose words these are - the same SHA-256 - is had
 * again: it goes, the text come in its place in the column.
 */
export function addTexts(
  doc: WorkspaceDocument,
  texts: readonly Omit<WorkspaceText, "id">[],
): { doc: WorkspaceDocument; last: number | null } {
  const held = (doc.texts ?? []).slice();
  let next = doc.nextTextId ?? Math.max(0, ...held.map((t) => t.id)) + 1;
  let last: number | null = null;
  for (const t of texts) {
    const text = heldText(t.text);
    const same = held.find((h) => h.name === t.name && h.text === text);
    if (same) {
      last = same.id;
      continue;
    }
    held.push({ id: next, name: t.name || newTextName(held), text, ...(t.path ? { path: t.path } : {}), ...(t.markdown ? { markdown: true as const } : {}), ...(t.at ? { at: t.at } : {}), ...(t.point != null ? { point: t.point } : {}), ...(t.reading === false ? { reading: false as const } : {}), ...(t.icon ? { icon: true as const } : {}), ...(t.of ? { of: t.of } : {}) });
    last = next++;
  }
  if (held.length === (doc.texts ?? []).length) return { doc, last };
  const come = held.slice((doc.texts ?? []).length);
  const { left, had } = doc.textsLost?.length ? lostNotHad(doc.textsLost, come) : { left: doc.textsLost, had: [] };
  const out = { ...doc, texts: held, nextTextId: next, ...(left !== doc.textsLost ? { textsLost: left } : {}) };
  // (a slide's steps on one had again: on the text come, where it lies on the page - come to the column alone, no talk shows it)
  const lies = new Set(come.flatMap((t) => (t.at ? [t.id] : [])));
  return { doc: putInPlace(out, () => had.map(([was, now]) => ({ was: [{ thing: "text", id: was }], now: lies.has(now) ? [{ thing: "text", id: now }] : [] }))), last };
}

/** Of the texts that could not be read, those whose words none of `come` is, `left`: one it is, `had` again, gone - its id, and that of the text come. */
function lostNotHad(lost: readonly LostText[], come: readonly WorkspaceText[]): { left: LostText[]; had: [number, number][] } {
  const utf8 = new TextEncoder();
  // (as a file keeps a text: its words, as they are held, as UTF-8)
  const words = new Map(come.map((t) => [sha256Hex(utf8.encode(t.text)), t.id]));
  const left = lost.filter((t) => !words.has(t.sha256));
  return { left: left.length === lost.length ? (lost as LostText[]) : left, had: lost.flatMap((t) => (words.has(t.sha256) ? [[t.id, words.get(t.sha256)!] as [number, number]] : [])) };
}

/** A text that could not be read taken out. */
export function removeLostText(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  if (!(doc.textsLost ?? []).some((t) => t.id === id)) return doc;
  return { ...doc, textsLost: doc.textsLost!.filter((t) => t.id !== id) };
}

/** A text changed to `text`. */
export function editText(doc: WorkspaceDocument, id: number, typed: string): WorkspaceDocument {
  const text = heldText(typed);
  const at = (doc.texts ?? []).findIndex((t) => t.id === id);
  if (at < 0 || doc.texts![at].text === text) return doc;
  const texts = doc.texts!.slice();
  texts[at] = { ...texts[at], text };
  return { ...doc, texts };
}

/** A text taken out. */
export function removeText(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  if (!(doc.texts ?? []).some((t) => t.id === id)) return doc;
  return { ...doc, texts: doc.texts!.filter((t) => t.id !== id) };
}

/** A text's sheet made an icon, or shown full size again. */
export function setTextIcon(doc: WorkspaceDocument, id: number, icon: boolean): WorkspaceDocument {
  const at = (doc.texts ?? []).findIndex((t) => t.id === id);
  if (at < 0 || !doc.texts![at].at || !!doc.texts![at].icon === icon) return doc;
  const texts = doc.texts!.slice();
  const { icon: _, ...rest } = texts[at];
  texts[at] = icon ? { ...rest, icon: true } : rest;
  return { ...doc, texts };
}

/** What a text without a sheet is the text of, its body on the page: a step, or a molecule. */
export function setTextOf(doc: WorkspaceDocument, id: number, of: TextOf): WorkspaceDocument {
  const at = (doc.texts ?? []).findIndex((t) => t.id === id);
  if (at < 0 || doc.texts![at].at || JSON.stringify(doc.texts![at].of) === JSON.stringify(of)) return doc;
  const texts = doc.texts!.slice();
  texts[at] = { ...texts[at], of };
  return { ...doc, texts };
}

/**
 * Texts' sheets pasted: each a text of its own, even where the workspace
 * holds the same, its sheet where it says and as large as it says (`point`),
 * not read in the column - its id, as it is added, among `ids`.
 */
export function addSheets(doc: WorkspaceDocument, sheets: readonly Omit<WorkspaceText, "id">[]): { doc: WorkspaceDocument; ids: number[] } {
  const held = (doc.texts ?? []).slice();
  let next = doc.nextTextId ?? Math.max(0, ...held.map((t) => t.id)) + 1;
  const ids: number[] = [];
  for (const t of sheets) {
    if (!t.at) continue;
    held.push({ id: next, name: t.name || newTextName(held), text: heldText(t.text), ...(t.markdown ? { markdown: true as const } : {}), at: t.at, ...(t.point != null ? { point: t.point } : {}), reading: false, ...(t.icon ? { icon: true as const } : {}) });
    ids.push(next++);
  }
  return ids.length ? { doc: { ...doc, texts: held, nextTextId: next }, ids } : { doc, ids };
}

/** The texts `ids` taken out. */
export function removeTexts(doc: WorkspaceDocument, ids: ReadonlySet<number>): WorkspaceDocument {
  if (!ids.size || !(doc.texts ?? []).some((t) => ids.has(t.id))) return doc;
  return { ...doc, texts: doc.texts!.filter((t) => !ids.has(t.id)) };
}

/** A text read in the column, as a tab there - or not, its sheet on the page all of it. */
export function setTextReading(doc: WorkspaceDocument, id: number, reading: boolean): WorkspaceDocument {
  const at = (doc.texts ?? []).findIndex((t) => t.id === id);
  if (at < 0 || (doc.texts![at].reading !== false) === reading) return doc;
  const texts = doc.texts!.slice();
  const { reading: _, ...rest } = texts[at];
  texts[at] = reading ? rest : { ...rest, reading: false };
  return { ...doc, texts };
}

/**
 * Texts as they go on the page, each a sheet (utils/textSheets) made an
 * icon as a PDF is at first: the first's middle at `at`, the others to its
 * right, room for their names between them - all put down clear of what
 * lies there, pictures, PDFs and other sheets.
 */
export function textsInRow<T extends Omit<WorkspaceText, "id">>(texts: readonly T[], at: { x: number; y: number }, doc: Pick<WorkspaceDocument, "pictures" | "pdfs" | "texts">, point = POINT): (T & { at: { x: number; y: number }; icon: true; point?: number })[] {
  const step = (ICON_NAME_WIDTH * point) / POINT + NOMINAL_BOND_LENGTH;
  // (each by its top left, its middle where it goes; laid at `point`, the workspace's)
  const row = texts.map((t, i) => {
    const s = sheetOf(t.text, !!t.markdown, point);
    return { ...t, at: { x: at.x + i * step - s.w / 2, y: at.y + s.h / 2 }, icon: true as const, ...(point !== POINT ? { point } : {}) };
  });
  const taken = [
    ...(doc.pictures ?? []).map((p) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2 })),
    ...(doc.pdfs ?? []).map(pdfRoom),
    ...(doc.texts ?? []).flatMap((t) => sheetRoom(t) ?? []),
  ];
  for (let n = 0; n < 200; n++) {
    const moved = row.map((t) => ({ ...t, at: { x: t.at.x + n * step, y: t.at.y } }));
    if (!moved.some((t) => taken.some((b) => overlaps(sheetRoom(t)!, b)))) return moved;
  }
  return row;
}
