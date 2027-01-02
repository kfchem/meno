/**
 * A page given to be looked at (docs/ARCHITECTURE.md, *The parts of the page*): what it was given stays as it is, and what the visitor
 * does there is their own for the visit - what is selected, the view, a molecule's turn, its frame and its other look, what is measured.
 *
 * Held back in one place, at the store's calls: each that is not named here as leaving what was given alone does nothing on such a page,
 * quietly. A call nobody has thought of is so held back, as an entry of a list that says nothing counts as changing. Under it the
 * document itself refuses an edit that would change what was given (`givenKept`, lib/doc/document `keepGiven`).
 */
import type { DocumentStore } from "../../../../lib/doc/document";
import type { WorkspaceDocument } from "../document";
import type { EditorStore } from "./index";
import type { EditorState } from "./types";

type Call = { [K in keyof EditorState]-?: NonNullable<EditorState[K]> extends (...given: never[]) => unknown ? K : never }[keyof EditorState];

/** The calls that leave what was given as it is. */
const KEPT = [
  // selected
  "selectTexts", "toggleTextSel", "toggleFlowSel", "selectWires", "selectFlow", "setChosen3d", "selectMolecules3d", "toggleMolecule3dSel",
  "chooseAtom3d", "chooseAtoms3d", "chooseBond3d", "selectPushes", "togglePushSel", "selectPdfs", "togglePdfSel", "selectPdfPage", "setPdfSel",
  "setPdfBox", "selectPictures", "togglePictureSel", "selectSlides", "toggleSlideSel", "selectThings", "selectOnSlide", "selectConversations",
  "selectCycles", "toggleCycleSel", "selectArrows", "selectPluses", "toggleArrowSel", "togglePlusSel", "selectShapes", "toggleShapeSel",
  "selectInks", "toggleInkSel", "selectCaptions", "selectMarks", "toggleMarkSel", "letSelGo", "setSel", "clickSelectAtom", "clickSelectBond",
  "toggleAtomSel", "toggleBondSel", "selectPathTo", "selectStructure", "selectAll", "clearSel", "selectAlone", "holdSelect", "selectMarkAlone",
  "selectAlone3d", "setBoxSelect",
  // under the pointer, and a press
  "setLitPdf", "setHoveredText", "setPressed3d", "setHoveredMeasure3d", "setHovered3d", "setHoveredAtom3d", "setFigureLit", "setHoveredPush",
  "setHoveredNumber", "setHoveredPdf", "setHoveredPicture", "setHoveredSlide", "setHoveredConversation", "setHoveredCycle", "setHoveredShape",
  "setHoveredInk", "setHoveredCaption", "setHoveredMark", "exitPortHovered", "setHoveredFromId", "clearHovered", "setHoveredArrow",
  "setHoveredPlus", "clearAtomHover", "clearBondHover", "setPressHold", "longPressDone", "notePress", "takeBackPress", "suppressDoubleClick",
  "triggerHoverPulse", "pulseAtom", "beginPanHold", "endPanHold", "letGo", "endGestures", "cancelExtend", "cancelLabelEdit",
  "forgetInteraction", "findAtomNear",
  // the view, the column, a talk
  "setCover", "setShownMarks", "setColumnWidth", "setColumnFilled", "setPdfColumnWidth", "readSetTable", "showSetTable", "stopReadingSetTable",
  "showPdf", "showText", "readPdf", "readText", "setPdfReading", "stopReadingPdf", "stopReadingText", "readConversation", "stopReadingConversation", "closeTexts", "endTextFlight", "endPdfFlight", "setPdfFlash", "setPdfFind", "setTextFind", "captionShown",
  "setWorkflowView", "requestShow", "requestPan", "requestPanBack", "requestFit", "keepFit", "fitAsOpened", "viewWithStep", "beginAutoFitSuspend", "endAutoFitSuspend",
  "showStepList", "showStepFiles", "setSlideSeen", "present", "presentAt", "presentOn", "presentBack", "presentCome", "endPresenting", "writeTalkStroke",
  "eraseTalkStrokes", "switchTalkLook3d", "endTalkLooks",
  // molecules in 3D looked at: turned, their frames, stacks and results gone through, their other look, measured
  "setTurn3d", "settleTurn3d", "keepTurns3d", "resetTurn3d", "risen3d", "setFrame3d", "keepFrames3d", "watchFrames", "followLowest3d",
  "showInStack", "showHeld", "showRecord", "setOverlay3d", "openList3d", "chooseRow3d", "pointRow3d", "closeList3d", "setLook3d",
  "switchLook3d", "measureChosen3d", "measure3d", "removeMeasure3d",
  // copied, exported, undone
  "askPdfMenu", "askExport", "writing", "holdUndo", "justExpanded", "askPerson",
  // what the page is given, taken in, and what a reader learns of it by itself
  "openModel", "openWorkspace", "markLeftOnOpen", "markLeftKept", "markOpenedOver", "learnMolecule3d", "joinReadings", "setPdfPages",
  // worked out ahead, nothing written
  "relayoutAhead",
] as const satisfies readonly Call[];

type HeldBack = Exclude<Call, (typeof KEPT)[number]>;

const quiet = () => undefined;
const none = () => null;
const no = () => false;
const noIds = (): number[] => [];
/** The id of nothing on the page. */
const noId = () => -1;
const later = async () => null;
const done = async () => undefined;

/** What a call held back gives, where its caller is given something: what it gives when it has done nothing. (One missing fails the type check.) */
const GIVES: { [K in HeldBack as void extends ReturnType<EditorState[K]> ? never : K]: () => ReturnType<EditorState[K]> } = {
  drawBranchesOut: none, setMeasure3d: none, putOrbital: none, putPicture: none, addSlide: none, duplicateSlide: none, addConversation: none, addCycle: none, addShape: none, bracketUnit: none, writeStroke: none, writePdfStroke: none, putCompounds: none, connectAtoms: none, bondOut: none, placeProcedure: none, repeatSteps: none, drawAsChair: none,
  placeRead: no, addStepsForSelection: no, letGoTable: no, jobsKept: no, proposeRows: no, proposeAnswers: no, connect: no, setBondsKind: no, readFischer: no, bondKey: no, takeBackTurn: no, clickTakeBack: no, clickTakeBackBond: no, deleteNamed: no, rewriteStructure: no, writeLabel: no, keyAfterLabel: no,
  riseMolecules3d: noIds, addOrbitals: noIds, addPictures: noIds,
  addPush: noId, addLink: noId, addCaption: noId, addSet: noId, placeTable: noId, addStep: noId, putDownStep: noId, addAtom: noId, addBond: noId, addAtomBonded: noId, addArrow: noId, addArrowBetween: noId, addPlus: noId, deleteDrawn: noId,
  placeAsSet: quiet, placeChosen: quiet, placeDrawnAsSet: quiet,
  joinAsConformers: later, superpose3d: later,
  sendToConversation: done, runStep: done, runFrom: done, runAll: done, showStepLog: done, showStepLogJob: done, adoptJob: done, lookAtJobs: done,
  discardConversationChanges: () => "none", leaveRawOut: () => quiet,
};

const kept: ReadonlySet<string> = new Set(KEPT);

/** Per store looked at, its calls as they were. */
const were = new WeakMap<object, Partial<EditorState>>();

/** Whether the page a store or a document is of was given to be looked at. */
export const lookedAt = (of: object): boolean => were.has(of);

/** What is the visitor's own: of a molecule in 3D, what is measured on it and its other look; of a text and a PDF, whether it is open in the column, and where it is read. */
const VISITORS: Partial<Record<keyof WorkspaceDocument, readonly string[]>> = { molecules3d: ["measures", "look"], pdfs: ["reading"], texts: ["reading"] };

type Things = readonly Record<string, unknown>[] | undefined;

/** Whether the things of one kind `now` are those there were, the same but for `own`. */
function thingsKept(now: Things = [], was: Things = [], own: readonly string[] = []): boolean {
  return now === was || (now.length === was.length && now.every((a, i) => a === was[i] || [...new Set([...Object.keys(a), ...Object.keys(was[i])])].every((k) => own.includes(k) || a[k] === was[i][k])));
}

/** Whether `now` holds what `was` does, the same but for what is a visitor's own; the counter of ids is nobody's. Told by identity: an edit makes anew only what it changes. */
export function givenKept(now: WorkspaceDocument, was: WorkspaceDocument): boolean {
  return ([...new Set([...Object.keys(now), ...Object.keys(was)])] as (keyof WorkspaceDocument)[]).every(
    (k) => k === "nextId" || now[k] === was[k] || (!!VISITORS[k] && thingsKept(now[k] as Things, was[k] as Things, VISITORS[k])),
  );
}

/** Puts a page to be looked at, or to be edited again. A page always edited, as the app's is, is not touched. */
export function putToUse(store: EditorStore, doc: DocumentStore<WorkspaceDocument>, use: "edited" | "looked at"): void {
  const had = were.get(store);
  if (use === "looked at") {
    if (had) return;
    const state = store.getState();
    const back = Object.fromEntries(Object.entries(state).filter(([k, v]) => typeof v === "function" && !kept.has(k))) as Partial<EditorState>;
    were.set(store, back);
    were.set(doc, back);
    doc.keepGiven(givenKept);
    store.setState(Object.fromEntries(Object.keys(back).map((k) => [k, (GIVES as Record<string, () => unknown>)[k] ?? quiet])) as Partial<EditorState>);
  } else if (had) {
    were.delete(store);
    were.delete(doc);
    doc.keepGiven(null);
    store.setState(had);
  }
}
