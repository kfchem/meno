import { type JobState, computerCores, computerResources, finished, jobDigest, jobFiles, jobFolder, jobOf, limitsOf, listJobs, overLimits, processesOf, programStamp, readJobFile, readJobLog, removeJob, runningOf, startJob, stopJob, stopJobAlone, STOPPED_ALONE, threadsOf, type Job } from "../../../../../lib/jobs";
import { NOT_STATED_WHY } from "../../../../../lib/chem/ligandsNotStated";
import { REPEATS_WHY } from "../../../../../lib/chem/repeatCount";
import type { StoreApi } from "zustand";
import { readIn, showFolderOf } from "../../../../../lib/io/chosen";
import type { DocumentStore } from "../../../../../lib/doc";
import { anyKindById, neededWhy, pluginById, stepFiles, stoppedOf, type PythonPlugin } from "../../../../../lib/calc/catalog";
import type { CalcSource, ReaderOutput } from "../../../../../lib/calc/output";
import { readOutput } from "../../../../../lib/calc/read";
import { heldOutput, rememberOutput } from "../../../../../lib/calc/asks";
import { addedNow, pluginClient } from "../../../../../lib/calc/workers";
import { jobFileBack, keptLogOf, recordOf, showFilesSaid } from "../../workflow/keptJobs";
import { valuesOf, type OptionValues } from "../../../../../lib/options";
import { lookFor, programKey, tooOld, useInstalled } from "../../../../../lib/plugins/installed";
import { jobKey, reusable } from "../../../../../lib/jobKeys";
import { stopWorker } from "../../../../../lib/plugins/process";
import { searchFree } from "../../../../../lib/plugins/searchFree";
import { chemAtHand, chemWorker, filledByMeno, pluginWorker, rolePlugin } from "../../../../../lib/roles/worker";
import type { By, Property, Restraint } from "../../../../../lib/entry";
import { madeDrawn, smilesMadeDrawn, stereoOpenOf } from "../../chem/fromSmiles";
import { withoutStereoOpen, stereoOpenSaid, type StereoOpen } from "../../chem/openSaid";
import { styleOf } from "../../../../../lib/chem/style";
import { useAppSettings } from "../../../../../lib/settings/appSettings";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import { CONFORMERS_MS, drawnBlocksOf, moleculeOf, searchedFor, stereoRows, writtenFrom, heldTo, notKeptRows } from "../../chem/make3d";
import { bareAtomsOf, bareNames, blocksOf, leftWhy, notStatedWhy, blockOf } from "../../chem/blocks3d";
import { FaceNotMade, facesMade } from "../../chem/facesMade";
import { stereoAsked } from "../../chem/asked3d";
import { anyOpen, isomersToMake, openStereo, withChosen, withOwnCip } from "../../chem/openStereo";
import { axesSent, blocksRead, leavesOpen } from "../../chem/menoIsomers";
import { partsOf, partsSideBySide } from "../../chem/partsApart";
import { MENO_COUNTS, sameStereoisomer, stereoisomersAnswer } from "../../workflow/stereoisomers";
import { answerRespelt, answerTo, ASIDE, asks, asksHydrogens, LEAVE, nothingAsked, questionMet, questionOf, questionOn, SEVERAL, type LeftAsked, type Open } from "../../workflow/asked";
import { hydrogensAsked, hydrogensGiven, type HydrogensNow } from "../../workflow/hydrogensAsked";
import { isSkeleton } from "../../utils/completeness";
import { entryRow, isomerOpen } from "../../workflow/entryRows";
import { EXAMINE_MS } from "../../../../../lib/chem/stereoOpen";
import { holdsGraphOf3d, keptMade, madeChecks, madeChecksOf, metalHolds, metalHoldsOf } from "../../../../../lib/chem/metalHolds";
import { COORDINATION_BOND } from "../../../../../lib/chem/molecule";
import { boundGroups } from "../../../../../lib/boundOptions";
import { absentSaid, byOf, doerName, installedFor, MENO, olderSaid, optionsFor, programsFor, renderPresets, stepValues, takesNothingBy } from "../../workflow/doers";
import { roundsNeed } from "../../workflow/stepNeeds";
import { heldBy, heldRows, type HeldRows } from "../../workflow/heldRows";
import { byUff, byUffSaid, minimiseAskedOf, minimisedOf } from "../../workflow/minimised";
import { minimiseEach } from "../../../../../lib/calc/minimisers";
import { pageThreadsOf } from "../../../../../lib/cores";
import { HOLDS_RESTRAINTS } from "../../../../../lib/plugins/steps";
import { partOf } from "../../chem/structuresIn";
import { drawnHashesAsked, entryOfSet, compoundLetter, numberingOf, frameXyz, framesOf, recordNumber, setEntries, type DrawnEntry, type SetEntry, setMolecules } from "../../workflow/entries";
import { madeFrom, noFieldWhy, notDescribedWhy, structureLineage, TAKEN_AT_THE_EDIT, skeletonEntries, skeletonsRefused, spinUnsaidWhy, whenDrawnKnown } from "../../workflow/entriesMade";
import { convergedOf } from "../../workflow/converged";
import { heldWhy } from "../../workflow/convergedSaid";
import { runTook } from "../../workflow/runTime";
import { entryMark } from "../../workflow/sameEntry";
import { skeletonWhy } from "../../../../../lib/chem/skeleton";
import { conformersSought, conformersSoughtOf, roundsAsked, soughtNumber, soughtRefusalOf } from "../../../../../lib/chem/conformersSought";
import type { Conformers } from "../../../../../lib/roles/client";
import { inRounds, roundsSaid } from "../../chem/conformerRounds";
import { roundsJudge } from "../../chem/roundsJudge";
import { allToRun, allWiresInto, findSet, heldByRepeats, inputKey, inputOf, redrawnUnknown, repeatCrossing, repeatHolding, resultOf, stepOf, stepsAfter, stepsBefore, type Flow } from "../../workflow/flow";
import { REPEAT_IN, REPEAT_OUT, repeatRead, THIS_PASS } from "../../workflow/repeat";
import { lastPass, passEntries, ranOut, startsFrom } from "../../workflow/repeatRun";
import { kindInfo, optionsOf, takesNothing, type Holds3D, type SetKind, type StepKind, isSetKind } from "../../workflow/kinds";
import { failuresLine, folded, stoppedSaid, type Failure, type FailureKind } from "../../workflow/failures";
import { drawnTaken } from "../../workflow/drawnTaken";
import { holdTurnSaid, setRan as putRan, setRunning } from "../../workflow/model";
import { nameKept } from "../../workflow/doerKept";
import { withDoer } from "../../workflow/doneBy";
import { asideOf, asideSaid, bondsSaidOn, stoppedAt, conformersWorked, splitByFailures, doneSaid, PAIRED, drawnSaid, asAnswered, readDrawnAnswers, readValues, valuesSaid, workedOut, type DrawnAnswer, type DrawnMade, type DrawnValue, type ValuesAnswer, isFailure, entryFiles, notFound, pluginEntry, programEntries, readCollected, readGenerated, notReadSaid, seedsSaid, unreadWhy, readKept, readNote, type Prepared, workedOf, notReadNamed, passesAsLone, passedAsLone, passedSaid, notAsAsked, solvationAsked, fixedAtoms, exactRows, type CarriedRows, refusalOf, type Refusal, type ToRead, type ToSurfaces } from "../../workflow/programs";
import { readPrepared } from "../../workflow/programPrepared";
import { clock, readRefused, NAMED_KEPT } from "../../workflow/programsKept";
import { cubeGrid } from "../../../../../lib/calc/cube";
import { resultKey, resultsOn } from "../../../../../lib/calc/results";
import { firstFrame } from "../../utils/firstTurn";
import { comingIntoView } from "../../utils/appear";
import { drawnKept, exitHeld, moleculesKept } from "../../workflow/runGave";
import { asksNotInRepeat, elseThanAsk, withAsked, emptyIn, energiesBy, energyLevels, fillExit, keepRun, keptOf, keptRun, laidOver, LAID_OVER, asItStood, seenAs, viewKeptOrFirst, ranAs, ranEmpty, resultsOf, runStep as runMenoStep, showRun, whyNot, withResults, type RunResults, type RunWith, type Worked } from "../../workflow/run";
import { inputEntries } from "../../workflow/setsLaid";
import { beside3dSaid } from "../../workflow/beside3d";
import { toMeasure } from "../../workflow/copies";
import { formsGiven } from "../../workflow/forms";
import { copiesMeasuredFirst } from "../../workflow/copiesWatch";
import { DRAWN_AND_3D, runDuplicatesDrawnInTurns, runMenoInTurns } from "../../workflow/meno";
import { compoundKeysAsked, isomerUnknown } from "../../workflow/compoundKeys";
import { ENUMERATE_STOPPED, enumerateStopped, runMenoDrawnOff } from "../../workflow/enumerateOff";
import { atomMapPlan, atomMapSet, moleculeOfEntry, rebondKeysAsked, rebondKeysKnown, ASK_WORKING_AFTER_MS, withSaid, type EntriesMapped } from "../../workflow/structureSteps";
import { SET_ASIDE } from "../../workflow/setAside";
import { CHECKS, untoldSaid, type Checked, electronsAnswered, electronsOpen } from "../../workflow/checkStructures";
import { CARRIER, UNSAID } from "../../workflow/checkOptions";
import { runsInOrder } from "../../workflow/runOrder";
import { CARRIER_ASIDE, CARRIER_KIND, CARRIER_TOO_MANY, carrierOpen, carrierPlaced, type CarrierOpen } from "../../workflow/carriersAsked";
import { chosenBy, PAIR } from "../../workflow/answers";
import { checkedOff } from "../../workflow/checkOff";
import { mapOntoOff } from "../../chem/mapProducts";
import { valenceFlagged } from "../../workflow/enumerateChecks";
import { perceiveStereo } from "../../workflow/configurations";
import { askerFor } from "../../workflow/configurationsAsker";
import type { AskedAnswer, DrawnModel, DrawnRecord, EditorState, JobSeen, Model, WorkspaceText, Molecule3D, StepJob, StepRan, StepRunning, Turn3D, WorkflowStep } from "../types";
import { askOf, CANVAS_LOOK, finishEntry, looksOffered } from "../../render/renderOptions";
import { handOff, stepRefused, withPresets } from "../../render/presets";
import { progressOf, SCENE } from "../../render/renderer";
import { notFetched } from "../../parts/asked";
import { need, part } from "../../parts/registry";
import { noRuns } from "./runs";
import { style3dOf } from "../../style3dOf";
import { holdPicture } from "../../../../../lib/picture/held";
import { entryCarried, picturesSaid, placePictures, renderEntries, type Rendered } from "../../workflow/renderStep";
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";

type SetState = StoreApi<EditorState>["setState"];
type GetState = StoreApi<EditorState>["getState"];

/** What a job's runner says of a folder holding what a job was to run but no record of how it ran (jobs.rs `NO_RECORD`). */
const NO_RECORD = "it has no record of how it ran";

/** How long before its run a job may have been asked for and be the run's own: the moments a run takes to ready its jobs. */
const STARTED_BEFORE_MS = 60_000;

/** What a run stopped says of itself, whichever way its step works: not run well, and nothing brought in - its step's sets left as they were. A Repeat's alone keeps what its passes gave. */
const STOPPED = { ok: false, stopped: true, nothing: true } as const;

/** How long Meno waits for a stopped job to end before its files are taken away - one started for a step gone since. */
const STOP_WAIT_MS = 15_000;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** What a step says that is asked to work, or give, as only Meno's own steps can on structures drawn. */
const ON_DRAWN = "Not on structures drawn: only Meno's own steps take or give them";

/**
 * Running a workflow's steps (docs/WORKFLOWS.md, *Running*): Meno's own,
 * at once; a plugin's in its worker, asked; a plugin's program as jobs
 * (lib/jobs) - prepared by the plugin, run apart from Meno, looked at
 * until they end, and read back by the plugin - their results coming in
 * as one edit. A run under way is kept in the document with no step of its
 * own (`running`, amended in): undo does not take a run back, and the
 * workspace saved keeps it, so that one opened again picks its jobs up.
 */
/** Structures by their places among `of`: "structure 3", "structures 1, 2 and 4". */
const structuresAt = (places: readonly number[]) =>
  places.length === 1 ? `structure ${places[0]}` : `structures ${places.slice(0, -1).join(", ")} and ${places[places.length - 1]}`;

/** What a molecule in 3D with metals is held to while its conformers are made, as Meno sends it (lib/chem/metalHolds), or none. */
function entryHolds(e: Pick<SetEntry, "atoms" | "bonds">) {
  const g = holdsGraphOf3d(e.atoms, e.bonds, COORDINATION_BOND);
  return metalHolds(g.atoms, g.bonds);
}

/** What the conformers a search made of a molecule in 3D are checked by before any is kept (lib/chem/metalHolds `madeChecks`). */
function entryChecks(e: Pick<SetEntry, "atoms" | "bonds">) {
  const g = holdsGraphOf3d(e.atoms, e.bonds, COORDINATION_BOND);
  return madeChecks(g.atoms, g.bonds, metalHolds(g.atoms, g.bonds));
}

/** An entry of a set as a step done at once gives it its plugin (docs/PLUGINS.md, `run`): with its compound, its count as it stands and, of a conformer set, how many equal forms of it there are (`formsGiven`). */
const ofItsSet = (e: SetEntry, forms?: number) => ({ ...pluginEntry(e), compound: e.compound, ...(e.degeneracy != null ? { degeneracy: e.degeneracy } : {}), ...(forms != null ? { forms } : {}) });

/** The restraints wired into step `id`'s Restraints input, each entry's own, as its plugin holds them (workflow/heldRows); none where none are wired in, or its kind holds none. */
function restraintsWired(d: Flow, id: number, kind: StepKind, plugin: PythonPlugin, entries: readonly SetEntry[]): HeldRows | { why: string } | null {
  if (!HOLDS_RESTRAINTS.includes(kind)) return null;
  return heldRows(d, id, entries, heldBy(kind, plugin.steps.find((s) => s.kind === kind)?.restraints), doerName(plugin));
}

/** The rows held for entry `k` of those wired in: none where none are wired in, or it is refused. */
function rowsWired(wired: HeldRows | { why: string } | null, k: number): Restraint[] | undefined {
  const mine = wired && !("why" in wired) ? wired.each[k] : undefined;
  return mine && "rows" in mine ? mine.rows : undefined;
}

/**
 * The options a plugin is given, with its program asked to hold atoms fixed
 * where restraints are wired in and it says it holds them - as a plugin
 * that holds only atoms fixed is asked (`hold`: "fixed", docs/PLUGINS.md).
 */
function holdAsked(options: OptionValues, plugin: PythonPlugin | undefined, kind: StepKind, wired: HeldRows | { why: string } | null): OptionValues {
  if (!wired || "why" in wired || !plugin?.steps.find((s) => s.kind === kind)?.restraints?.includes("fixed")) return options;
  return { ...options, hold: "fixed" };
}

/** The structures that could not be made in 3D, by their places among `of`: "structure 3 of 4 could not be made in 3D". */
export function notMade(places: readonly number[], of: number): string {
  return `${structuresAt(places)} of ${of} could not be made in 3D`;
}

/**
 * The structures not made in 3D because their drawing leaves a stereocentre
 * or a double bond open that could go more than one way, by their places
 * among `of`: a conformer search never chooses a configuration the drawing
 * does not give. Said as each one's record says it (`openWhy`): what to put
 * before Conformers, the same for one or several.
 */
export function stereoOpen(places: readonly number[], of: number): string {
  return `${structuresAt(places)} of ${of} ${places.length === 1 ? "leaves" : "leave"} stereo open: put Stereoisomers before Conformers`;
}

/** What a conformer search of molecules in 3D, run as jobs, says where it was asked for as many as each molecule needs: one round, the molecule's own count, as its options say before it (lib/chem/conformersSought `askedOnce`) - rounds are asked of structures drawn (chem/conformerRounds). */
export const ONE_ROUND_AS_JOBS = "one round each, its own count";

/** What a step run as jobs adds to what it says of its search: `ONE_ROUND_AS_JOBS` where it is a search that takes a number of tries (`tries`) and draws (`draws`), asked for as many as each molecule needs in rounds; none else. */
export const oneRoundAsJobs = (tries: boolean, draws: boolean, options: OptionValues): string | undefined => (tries && draws && roundsAsked(options, () => null) ? ONE_ROUND_AS_JOBS : undefined);

/** Why a structure drawn was not made in 3D, as its record in the Failed exit says it: its stereo left open - so many centres, double bonds and axes, counted once each (`stereoOpenOf`) - to be given it first. */
export function openWhy(open: StereoOpen | undefined): string {
  return `${stereoOpenSaid(open) ?? "its stereo not specified"}: put Stereoisomers before Conformers`;
}
/** Why a structure drawn was not made in 3D: one atom alone, or what could not be made. */
export const BARE_WHY = "one atom alone has no 3D structure";
export const NOT_MADE_WHY = "could not be made in 3D";
/** Why a step on structures drawn sets aside one with a metal whose ligands are not stated: it has no formula, so no mass or other value from one (lib/chem/ligandsNotStated). */
export const NOT_STATED_COMPOSITION_WHY = `no formula: ${NOT_STATED_WHY}`;
/** What a step answers for a structure whose composition is not stated - its ligands, or how often a repeat unit comes (chem/make3d `notStatedWhy`): `said`, what it did not work out, and why. */
const notStatedAnswer =
  (said: string) =>
  ({ why, state }: { why: string; state: string }) => ({ aside: `${said}: ${why}`, kind: state });
/** Why *Check structures* sets aside one with a metal whose ligands are not stated: there is nothing whole to count (lib/chem/ligandsNotStated). */
export const NOT_STATED_CHECK_WHY = `not checked: ${NOT_STATED_WHY}`;

/**
 * What a step on structures drawn answers for each of `drawn`: those whose composition is not stated - a metal's ligands, a repeat
 * unit's count (chem/make3d `notStatedWhy`) - never asked about - each answered `aside`, told why - and the rest asked of `ask` together, in their order (none asked where none is left).
 * Where `ask` says why it could not answer, that.
 */
export async function notStatedAside<A>(drawn: readonly Model[], ask: (asked: Model[]) => Promise<A[] | string>, aside: (why: { why: string; state: string }) => A): Promise<A[] | string> {
  const unstated = drawn.map((m) => notStatedWhy(m));
  const asked = drawn.filter((_, i) => !unstated[i]);
  const said = asked.length ? await ask(asked) : [];
  if (typeof said === "string") return said;
  let k = 0;
  return drawn.map((_, i) => (unstated[i] ? aside(unstated[i]!) : said[k++]));
}

/** Why a structure drawn with a metal whose ligands are not stated was not made in 3D (lib/chem/ligandsNotStated). */
export const NOT_STATED_3D_WHY = `no 3D structure: ${NOT_STATED_WHY}`;

/** The structures not made in 3D because each is a lone atom or ion alone, by their places among `of`: Na+, Cl-, a lone metal. */
export function bareLeft(places: readonly number[], of: number): string {
  return `${structuresAt(places)} of ${of} left out: one atom alone has no 3D structure`;
}

/** The structures not made in 3D because the composition of each is not stated (chem/make3d `notStatedWhy`), by their places among `of`, and the one why of them all. */
export function notStatedLeft(places: readonly number[], of: number, why: string = NOT_STATED_WHY): string {
  return `${structuresAt(places)} of ${of} left out: ${places.length === 1 ? why : (WHY_OF_SEVERAL.get(why) ?? why)}`;
}
const WHY_OF_SEVERAL: ReadonlyMap<string, string> = new Map([
  [NOT_STATED_WHY, "their ligands are not stated"],
  [REPEATS_WHY.count, "how many times their repeat units come is not stated"],
]);

/** A structure made in 3D without some of its parts, by its place: its lone ions named, any other part counted - only its first is made. */
export function partsLeft(place: number, bare: string | undefined, others: number): string {
  const what = [...(bare ? [bare] : []), ...(others ? [`${others} other part${others === 1 ? "" : "s"}`] : [])].join(" and ");
  return `${structuresAt([place])}: its ${what} left out`;
}

/** The structures made in 3D with their stereo free, by their places among `of`: open, and no stereoisomer of them holds in 3D. */
export function stereoFree(places: readonly number[], of: number): string {
  return `${structuresAt(places)} of ${of} made with ${places.length === 1 ? "its" : "their"} stereo free: no stereoisomer of ${places.length === 1 ? "it" : "them"} holds in 3D`;
}

/** How many structures drawn come into a step (flow `inputOf`): on the page, and held in its result set after them. */
const drawnIn = (input: { structures: readonly unknown[]; held?: readonly unknown[] }) => input.structures.length + (input.held?.length ?? 0);

/** A molecule in 3D without its link to a drawing (`drawnFrom`, `drawnAs`): made from a structure held off the page, whose atoms' ids are no drawing's. */
function unlinked<M extends { drawnFrom?: unknown; drawnAs?: unknown }>({ drawnFrom: _f, drawnAs: _a, ...m }: M): Omit<M, "drawnFrom" | "drawnAs"> {
  return m;
}

export function createStepRuns(doc: DocumentStore<WorkspaceDocument>, set: SetState, get: GetState, w: Pick<RunWith, "extentOf">) {
  /** An edit that brings a step's results, or takes them away: each structure drawn comes into view, or leaves, eased (utils/appear). */
  const edit: typeof doc.edit = (...a) => comingIntoView(() => doc.edit(...a));
  /** What each step's run began as, by step: when, and every option its key was made of, the defaults it had then among them. */
  const ranWith = new Map<number, { at: number; options: OptionValues }>();
  /** The key of a plugin's step as its run begins, at `at` (flow `inputKey`): the options it is made of kept for the run to hold, however it ends. */
  const keyAt = (at: number, d: WorkspaceDocument, step: WorkflowStep, by: string): string => {
    // (of one whose plugin is not here nothing says them: its own values stay with the run)
    if (pluginById(by)) ranWith.set(step.id, { at, options: stepValues(step, by) });
    return inputKey(d, step, by);
  };
  /** A run put with its step as it ends, with every option it ran with - one read from its jobs has them from those -, who did it and how it was set, as its card says it (workflow/doneBy). */
  const setRan = (x: WorkspaceDocument, id: number, ran: StepRan): WorkspaceDocument => {
    const was = ranWith.get(id);
    return putRan(x, id, withDoer(x, id, was?.at === ran.at && !ran.jobs?.length ? { ...ran, options: was.options } : ran));
  };
  /** Those waiting for a step's jobs to end: kept once it has none. */
  const waiters = new Map<number, (() => void)[]>();
  /** Steps whose results are being read back. */
  const finishing = new Set<number>();
  /**
   * What came into each step's run as it started, by step, for the run that
   * started then: what its jobs are on, and what it ends on - whatever comes
   * in since (an undo of its wire, a molecule moved out of its set), as
   * WORKFLOWS.md, *Undo*, has it. A workspace opened again has none: its run
   * ends on what comes in then, where that is still what came in.
   */
  const taken = new Map<number, { at: number; entries: SetEntry[]; holds: SetKind }>();
  /** What has been read of each job's log: how far, and its last line. */
  const logs = new Map<string, { from: number; line: string; tail?: string; progress?: { done: number; total: number } }>();
  // (the jobs whose folders were taken away with their step, deleted: no log or files of theirs to show, should it come back)
  const forgotten = new Set<string>();
  /** The texts that show a job's log, by the job. */
  const shown = new Map<string, number>();
  // (each log text's latest asking for a job to show, counted: one read late is let go)
  const logAsked = new Map<number, number>();
  let looking = false;

  const ended = (id: number) =>
    new Promise<void>((resolve) => {
      if (!stepOf(doc.getState(), id)?.running) return resolve();
      waiters.set(id, [...(waiters.get(id) ?? []), resolve]);
    });
  const keep = () => {
    for (const [id, all] of waiters) {
      if (stepOf(doc.getState(), id)?.running) continue;
      waiters.delete(id);
      all.forEach((f) => f());
    }
  };



  /** A step that could not run, said so - with what it was to run as. */
  const fail = (id: number, said: string, at: number, input: string, was?: Parameters<typeof keepRun>[3], left?: LeftAsked, by?: string) =>
    edit("run step", (d) => {
      const step = stepOf(d, id);
      // (a run that could not start: nothing it did, so nothing dropped for it - what it asks before it can, kept with it)
      return step ? withAsked(d, id, input, (key) => setRan(keepRun(d, step, false, was), id, { at, ok: false, said, input: key, kind: step.kind, ...(step.options ? { options: step.options } : {}) }), left, by) : d;
    });

  /**
   * A Repeat, pass by pass (docs/WORKFLOWS.md, *Repeat*; workflow/repeat, workflow/repeatRun): each pass, what comes into it - In's
   * entries, then what landed on Again - put in *This pass*, each with its pass, its count of times round and its variable's value;
   * then the steps it holds run, each after those inside it takes from; then what landed on Done added to *Out*, and what landed on
   * Again started from as *Each pass starts* says, for the next. It ends with its last pass - as many as it makes, or none gone round
   * again - or with Stop, the steps running finishing first and no next pass started: a pass whose every step ran well all the same
   * counts as any does, and one broken off between two gives nothing; what was still going round when the passes ran out, or were
   * stopped, leaves by *Out*, marked so, and its line says how many.
   */
  async function runRepeat(id: number, at: number): Promise<void> {
    // (nobody is there to be given it: its page gone before it began)
    if (pageGone) return;
    const d0 = doc.getState();
    const step = stepOf(d0, id)!;
    const key = inputKey(d0, step, "meno");
    const r = repeatRead(stepValues(step));
    if ("why" in r) return void fail(id, r.why, at, key);
    // (a wire across its frame's edge - a card dragged in or out with its wires on: said, never run past)
    const crossed = repeatCrossing(d0, id);
    if (crossed) return void fail(id, crossed, at, key);
    const wired = (port: string) => allWiresInto(doc.getState(), id).filter((x) => x.to.port === port);
    if (!wired("again").length && !wired("done").length) return void fail(id, "Nothing is wired to Again or Done: wire what the steps inside give to them", at, key);
    if (r.repeat === "until" && !wired("again").length) return void fail(id, "Nothing is wired to Again: wire what is to go round once more, or repeat a number of times", at, key);
    const input = inputOf(d0, id, REPEAT_IN);
    if (!input || !input.molecules.length) return void fail(id, "Nothing comes into In", at, key);
    const holds = input.holds as Holds3D;
    // (its steps, each after those inside it that it takes from: by how many of them come before it)
    const inside = step.holds ?? [];
    const depth = (s: number) => stepsBefore(d0, s).filter((b) => inside.includes(b)).length;
    const inner = [...inside].sort((a, b) => depth(a) - depth(b) || a - b);
    const plain = (m: Molecule3D): Omit<Molecule3D, "id" | "at"> => {
      const { id: _i, at: _a, ...rest } = m;
      return rest;
    };
    /** What lands on one of its inputs inside, now: each set wired to it, its molecules. */
    const landed = (port: string) => wired(port).flatMap((x) => {
      const set = findSet(doc.getState(), x.from.set);
      return set ? setMolecules(doc.getState(), set).map(plain) : [];
    });
    const cameIn = input.molecules.map(plain);
    let current = cameIn;
    let again: Omit<Molecule3D, "id" | "at">[] = [];
    const out: Omit<Molecule3D, "id" | "at">[] = [];
    let pass = 0;
    let ranOutCount = 0;
    let broken: string | null = null;
    // (a step inside stopped by hand: it goes no further, and has not failed)
    let halted = false;
    // (whether every step inside ran well in the pass under way: it is whole then, stopped meanwhile or not)
    let whole = false;
    menoStops.delete(id);
    /** Whether it is to make no more passes: stopped, or its page gone (`leaveSteps`). */
    const over = () => pageGone || menoStops.has(id);
    // (what *This pass* held before the passes write over it: what the run before this one is kept with - and what a copy of it carries meanwhile)
    const passWas = { [THIS_PASS]: exitHeld(d0, resultOf(d0, id, THIS_PASS)) };
    for (pass = 1; ; pass++) {
      const { go, spent } = passEntries(current, r, pass);
      out.push(...spent.map(ranOut));
      ranOutCount += spent.length;
      // (every entry spent at the top of a pass: those already in Out - none of them still going round, found in review)
      if (!go.length) {
        again = [];
        break;
      }
      // (the pass under way, said on its card, its tab and Out - Stop pressed meanwhile kept - and the steps inside waiting for their turn in it)
      set((prev) => ({ ...prev, repeatPasses: { ...prev.repeatPasses, [id]: { pass, was: passWas, left: inner, ...(r.repeat !== "until" ? { of: r.passes } : {}), ...(prev.repeatPasses[id]?.stopping ? { stopping: true as const } : {}) } } }));
      comingIntoView(() => doc.amend((x) => (stepOf(x, id) ? fillExit(x, stepOf(x, id)!, THIS_PASS, go, holds, undefined, w) : x), { unsaved: true }));
      let toRun = inner.length;
      for (const s of inner) {
        if (over() || !stepOf(doc.getState(), s)) break;
        await runOnce(s);
        set((prev) => (prev.repeatPasses[id] ? { ...prev, repeatPasses: { ...prev.repeatPasses, [id]: { ...prev.repeatPasses[id], left: prev.repeatPasses[id].left?.filter((x) => x !== s) } } } : prev));
        // (a step inside that failed ends the passes, and the Repeat says which and why - never read as a pass run well: found in review)
        const ran = stepOf(doc.getState(), s)?.ran;
        if (ran?.stopped && !over()) {
          halted = true;
          break;
        }
        if (ran && !ran.ok && !over()) {
          broken = `${kindInfo(stepOf(doc.getState(), s)!.kind).name} failed in pass ${pass}: ${ran.said}`;
          break;
        }
        if (ran?.ok) toRun -= 1;
      }
      whole = toRun === 0;
      if (broken || halted || (over() && !whole)) break;
      out.push(...landed("done"));
      again = landed("again");
      if (over() || lastPass(r, pass, again.length)) break;
      current = startsFrom(again, r.starts, cameIn);
    }
    const stopped = over() || halted;
    menoStops.delete(id);
    set((prev) => {
      const { [id]: _done, ...rest } = prev.repeatPasses;
      return { ...prev, repeatPasses: rest };
    });
    if (broken) return void fail(id, broken, at, key, passWas);
    // (still going round as its passes ran out - or as it was stopped: left by Out, marked so)
    const left = r.repeat === "until" && !again.length ? [] : again;
    out.push(...left.map(ranOut));
    ranOutCount += left.length;
    const passes = `${pass} ${pass === 1 ? "pass" : "passes"}`;
    // (stopped before its passes gave anything: nothing comes in, as of any step stopped - what the run before gave stays in Out, its card saying whose it is)
    const nothing = stopped && !out.length;
    const ends = whole ? `Stopped after ${passes}` : `Stopped in pass ${pass}`;
    if (nothing) {
      return void edit("run step", (x) => {
        const s = stepOf(x, id);
        return s ? setRan(keepRun(x, s, true, passWas), id, { at, ...STOPPED, said: ends, input: key, took: Date.now() - at, kind: s.kind, ...(s.options ? { options: s.options } : {}) }) : x;
      });
    }
    const said = [stopped ? ends : passes, `${out.length - ranOutCount} done`, ...(ranOutCount ? [`${ranOutCount} still going round, out by Out`] : [])].join(" \u00b7 ");
    // (what leaves by Out seen as what came into In, where it passed through unmoved: its room made for it so turned, then turned - as
    //  any step's results are, workflow/run `viewKept`)
    const turns3d = get().turns3d;
    const outTurns = viewKeptOrFirst(out, setEntries(input.molecules, holds), (e) => (e.from != null ? turns3d[e.from] : undefined), stoodOf(doc.getState(), id, out));
    const before = new Set((doc.getState().molecules3d ?? []).map((m) => m.id));
    edit("add results", (x) => {
      const s = stepOf(x, id);
      if (!s) return x;
      return setRan(fillExit(keepRun(x, s, true, passWas), s, REPEAT_OUT, out, holds, undefined, w, outTurns), id, { at, ok: !stopped, said, input: key, took: Date.now() - at, kind: s.kind, ...(stopped ? { stopped: true } : {}), ...(s.options ? { options: s.options } : {}) });
    });
    turnNew(before);
  }

  /** One step run: Meno's at once; a plugin's in its worker, or as jobs. */
  async function runOne(id: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id);
    if (!step) return;
    const by = byOf(step);
    const at = Date.now();
    const key = keyAt(at, d, step, by);
    const why = whyNot(d, step, by);
    if (why) return void fail(id, why, at, key);
    // (a branch that gave nothing this time: ended at once, its exits empty - no job, no worker asked)
    const none = emptyIn(d, step, by);
    if (none)
      return void edit("run step", (x) => {
        const put = ranEmpty(x, id, none, key, { ...w, byOf, now: at });
        const ran = by === "meno" ? undefined : stepOf(put, id)?.ran;
        return ran ? setRan(put, id, ran) : put;
      });
    // (which stereoisomer each entry is, where the kind needs it known: asked first, every entry its own)
    const kind = kindInfo(step.kind);
    const input3d = by === "meno" ? inputOf(d, id) : null;
    if (input3d && input3d.holds !== "structures") {
      const stereo = kind.perceives === "configurations" && (kind.perceivesWith?.(stepValues(step)) ?? true);
      // (each entry's constitution's key - a large structure's takes several frames - asked off the drawing thread first: workflow/meno `compoundKey`)
      const keys = step.kind === "as-conformers";
      const { molecules, holds } = input3d;
      const asked = async (_known: (n: number) => void, left: AbortSignal) => {
        if (keys) await compoundKeysAsked(setEntries(molecules, holds), left);
        if (stereo) await perceiveStereo(setEntries(molecules, holds), askerFor());
      };
      if ((stereo || keys) && !(await askedFirst(id, at, 0, asked))) return;
    }
    // (a step that weighs conformers: whether copies of one are among them, and in how many ways each lies on itself, where that is not
    //  known yet, measured first off the page's thread - workflow/copies `copiesThere` and workflow/forms `withSymmetry` then know it)
    const weighed = by !== "meno" ? null : step.kind === "populations" || step.kind === "ensemble" ? input3d : step.kind === "onto-structures" ? inputOf(d, id, "results") : null;
    const unmeasured = weighed?.molecules.filter(toMeasure) ?? [];
    if (unmeasured.length && !(await askedFirst(id, at, 0, (_known, left) => copiesMeasuredFirst(unmeasured, left)))) return;
    if (by === "meno" && step.kind === "repeat") return runRepeat(id, at);
    if (by === "meno" && (step.kind === "duplicates" || (step.kind === "as-conformers" && inputOf(doc.getState(), id)?.holds !== "structures"))) return menoInTurns(id, at);
    if (by === "meno" && step.kind === "atom-map") return menoAtomMap(id, at);
    if (by === "meno" && step.kind === "enumerate") return enumerateChecked(id, at);
    if (by === "meno" && step.kind === "check-structures") return checkDrawn(id, at);
    if (by === "meno" && step.kind === "stereoisomers") return stereoDrawn(id, at);
    if (by === "meno" && step.kind === "rebond") return rebondOff(id, at);
    if (by === "meno" && step.kind === "minimise") return minimiseHere(id, at);
    if (by === "meno") {
      const before = new Set((doc.getState().molecules3d ?? []).map((m) => m.id));
      edit("run step", (x) => runMenoStep(x, id, { ...w, byOf, now: at, turnsOf: turnsKept, turnSaid }));
      return void turnNew(before);
    }
    const plugin = pluginById(by);
    if (!plugin) return void fail(id, by ? absentSaid(by, nameKept(doc.getState().steps, by)) : "Nothing added does this step", at, key);
    // (a plugin stopped - one it uses not added, or not of a version it works with - runs nothing, saying why)
    const stopped = stoppedOf(plugin, addedNow());
    if (stopped) return void fail(id, `${plugin.name} is stopped. ${stopped}.`, at, key);
    // (options taken from a property, entry by entry: by a step run as jobs, or in its plugin's worker, a call for each group of
    // values - one that takes its options once for all of what comes in says so, never runs on the step's own values instead)
    const bindsHere = !(takesNothing(step.kind) || step.kind === "render" || (step.kind === "conformers" && inputOf(d, id)?.holds === "structures") || onDrawnAtOnce(step.kind, inputOf(d, id)?.holds));
    if (step.bound && Object.keys(step.bound).length && !bindsHere) return void fail(id, `${kindInfo(step.kind).name} here takes its options as given on its card, not from a property: give each its own value`, at, key);
    if (takesNothing(step.kind)) return runGenerate(id, plugin, at);
    if (step.kind === "conformers" && inputOf(d, id)?.holds === "structures") return searchDrawn(id, plugin, at);
    if (step.kind === "render") return readied(id, at, (r) => renderEach(id, plugin, at, r));
    // (a plugin's step that gives structures drawn of structures drawn: at once, in its worker)
    if (onDrawnAtOnce(step.kind, inputOf(d, id)?.holds)) return runDrawnAtOnce(id, plugin, at);
    if (programsFor(step.kind, by).length) return readied(id, at, (r) => runJobs(id, plugin, at, r));
    // (one that works values out of each entry in 3D and gives every entry back with them: Descriptors')
    if (kindInfo(step.kind).givesValues) return runValuesAtOnce(id, plugin, at);
    return runAtOnce(id, plugin, at);
  }

  /**
   * *Check structures*, Meno's own reading of each structure drawn
   * (workflow/checkStructures): its parts, too many bonds, its electrons -
   * each kept as drawn or set aside, saying why, never one changed. It asks
   * no plugin. Many are worked out off the drawing thread, a few in turns
   * that let the page go on (workflow/checkOff), its card saying how many it
   * has been through; stopped, nothing is put in.
   */
  async function checkDrawn(id: number, at: number): Promise<void> {
    // (working already: Run pressed again meanwhile starts nothing)
    if (get().menoWorking[id]) return;
    menoStops.delete(id);
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = inputKey(d, step, "meno");
    const input = inputOf(d, id)!;
    if (input.holds !== "structures") return void fail(id, ON_DRAWN, at, key);
    const entries = inputEntries(d.model, input);
    if (!entries.length) return void fail(id, "Nothing came in", at, key);
    const own = stepValues(step);
    const keep = new Set(CHECKS.filter((k) => own[k] === "keep"));
    const asking = asks(step.kind, own);
    // (a question inside a Repeat would be asked anew in every pass)
    if (asking && repeatHolding(d, id) != null) return void fail(id, asksNotInRepeat(elseThanAsk(step.kind, own)), at, key);
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total: entries.length, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    const how = { onDone: (done: number) => working({ done }), stopped: () => menoStops.has(id) };
    let answers: Checked[] | null;
    // (those with an H their file does not place, by their places: which atom may carry it)
    const carriers = new Map<number, CarrierOpen | "too many">();
    working({ done: 0 });
    try {
      // (a structure whose composition is not stated is not read: set aside, and said why - chem/make3d `notStatedWhy`)
      const said = await notStatedAside<Checked>(
        entries.map((e) => e.drawn),
        async (asked) => (await checkedOff(asked, keep, how, id)) ?? "",
        notStatedAnswer("not checked"),
      );
      // (stopped between two: no answers)
      answers = typeof said === "string" ? null : said;
      if (answers && asks(step.kind, own, CARRIER)) {
        for (const [i, e] of entries.entries()) {
          const open = await carrierOpen(e.drawn);
          if (open) carriers.set(i, open);
        }
      }
    } catch (e) {
      return void fail(id, message(e), at, key);
    } finally {
      menoStops.delete(id);
      working(null);
    }
    const still = stepOf(doc.getState(), id);
    if (!still) return;
    if (!answers) {
      const took = Date.now() - at;
      const as = { kind: still.kind, ...(step.options ? { options: step.options } : {}) };
      return void edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as }));
    }
    // (whether electrons in no bond are paired, and which atom carries an H the file does not place: as answered, or left waiting, in none of its exits, the rest going on - workflow/asked)
    const left = nothingAsked();
    let waits = 0;
    const by = new Map<number, string>();
    const placed = new Map<number, DrawnEntry>();
    // (an answer to what is open in one of them, or none, and it waits)
    const answerOf = (i: number, open: Open): AskedAnswer | null => {
      const q = questionOf(entries[i], open);
      const given = answerTo(step.answers, q);
      questionMet(left, q, given);
      if (given) return given;
      waits++;
      return null;
    };
    const each = answers.map((was, i): Checked | null => {
      let a = was;
      const open = asks(step.kind, own, UNSAID) ? electronsOpen(a, entries[i].drawn) : null;
      if (open) {
        const given = answerOf(i, open);
        if (!given) return null;
        if (given.choice === PAIR) by.set(i, `paired, ${chosenBy(given)}`);
        a = electronsAnswered(a, given);
      }
      // (one set aside for anything else is not asked about)
      const carrier = "as" in a ? carriers.get(i) : undefined;
      if (!carrier) return a;
      if (carrier === "too many") return { aside: CARRIER_TOO_MANY, kind: CARRIER_KIND };
      const given = answerOf(i, carrier.open);
      if (!given) return null;
      if (given.choice === ASIDE) return { aside: CARRIER_ASIDE, kind: CARRIER_KIND };
      placed.set(i, carrierPlaced(entries[i], carrier.drawn.get(given.choice)!, given));
      return a;
    });
    const told = each.flatMap((a) => a ?? []);
    // (a record without the status it came in with: what this step says of it is its own)
    const carried = (e: DrawnEntry) => {
      const { status: _status, ...rest } = e.record ?? {};
      return Object.keys(rest).length ? rest : undefined;
    };
    // (one kept because the person said its electrons are paired: on its record, for a Filter to go by)
    const kept = entries.flatMap((came, i) => {
      if (!each[i] || !("as" in each[i])) return [];
      const e = placed.get(i) ?? came;
      const chosen = by.get(i);
      const record = carried(e);
      return [{ ...e, record: chosen ? { ...record, properties: { ...record?.properties, electrons_chosen: { value: chosen, unit: "none" as const, label: true as const, status: "computed" as const } } } : record }];
    });
    const aside = entries.flatMap((e, i) => {
      const a = each[i];
      return a && "aside" in a ? [{ ...e, record: { ...carried(e), status: { aside: a.aside } } }] : [];
    });
    const said = [drawnSaid(told, waits), untoldSaid(told)].filter(Boolean).join(" \u00b7 ");
    edit("run step", (x) => withAsked(x, id, key, (input) => ranAs(x, id, { ok: true, holds: "structures", kept, aside, said }, input, { ...w, byOf, now: at }), asking ? left : undefined));
  }

  /**
   * *Stereoisomers*, Meno's (workflow/stereoisomers): each structure drawn
   * counted by Meno, one at a time, off the page's thread - kept as drawn, made into
   * its stereoisomers, or set aside, saying why - or, where it asks, left
   * waiting for the chemist's answer with its question, in none of its exits,
   * the rest going on (workflow/asked); one answered already carried out as
   * answered. Its card says how many it has been through; stopped, it stops counting, and nothing is put in. No
   * plugin is asked, and none is needed; but where the chemist chose one to find stereoisomers (Settings), each is
   * asked of that one, and Meno counts none - with it not at hand without setting it up, nothing is done, saying so.
   */
  async function stereoDrawn(id: number, at: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = inputKey(d, step, "meno");
    const input = inputOf(d, id)!;
    if (input.holds !== "structures") return void fail(id, ON_DRAWN, at, key);
    const entries = inputEntries(d.model, input);
    if (!entries.length) return void fail(id, "Nothing came in", at, key);
    const own = stepValues(step);
    // (a question inside a Repeat would be asked anew in every pass)
    if (asks(step.kind, own) && repeatHolding(d, id) != null) return void fail(id, asksNotInRepeat("Every stereoisomer or Set aside"), at, key);
    const chosen = filledByMeno("stereoisomers") ? undefined : rolePlugin("stereoisomers");
    if (chosen && !(await chemAtHand("stereoisomers"))) return void fail(id, `${chosen.name}, chosen in Settings to find stereoisomers, is not set up`, at, key);
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total: entries.length, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    const answers: (DrawnAnswer | null)[] = [];
    const left = nothingAsked();
    let stopped = false;
    working({ done: 0 });
    try {
      const chem = chosen ? await chemWorker("stereoisomers") : null;
      for (const [k, e] of entries.entries()) {
        if ((stopped = menoStops.has(id))) break;
        const blocks = drawnBlocksOf(e.drawn, e.drawn.atoms.map((a) => a.id));
        const a = await stereoisomersAnswer(blocks.map((b) => b.molblock), own, chem);
        if (!("ask" in a)) answers.push(a);
        else {
          // (its atoms by their places in the structure drawn, which the blocks may have in another order)
          const places = new Map(e.drawn.atoms.map((x, i) => [x.id, i]));
          const at = blocks.flatMap((b) => b.atoms.map((x) => places.get(x) ?? -1));
          const known = (i: number) => (at[i] ?? -1) >= 0;
          const q = questionOf(e, { ...a.ask, atoms: a.ask.atoms.filter(known).map((i) => at[i]), bonds: a.ask.bonds.filter((b) => b.every(known)).map(([p, r]) => [at[p], at[r]]) });
          // (answered on an earlier run, its stereoisomers' SMILES written otherwise then: the same one, still answered)
          const given = answerTo(step.answers, q) ?? answerRespelt(step, q, sameStereoisomer);
          const done = given ? asAnswered(a, given.choice, given.by) : null;
          // (one structure that came in twice, from two sets: one question, its answer both rows')
          questionMet(left, q, done ? given : undefined);
          answers.push(done);
        }
        working({ done: k + 1 });
      }
    } catch (e) {
      if (!(stopped = menoStops.has(id))) return void fail(id, message(e), at, key);
    } finally {
      menoStops.delete(id);
      working(null);
    }
    const still = stepOf(doc.getState(), id);
    if (!still) return;
    // (stopped: nothing put in, and the step says so, as Meno's say it)
    if (stopped) {
      const took = Date.now() - at;
      const as = { kind: still.kind, ...(step.options ? { options: step.options } : {}) };
      return void edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as }));
    }
    // (those that wait: in none of its exits)
    const said = entries.flatMap((e, i) => (answers[i] ? [{ e, a: answers[i] }] : []));
    // (one that does not ask meets no question: the answers it has are left as they are, for when it asks again)
    return putDrawn(id, at, key, "stereoisomers", said.map((x) => x.e), said.map((x) => x.a), chosen ?? MENO_COUNTS, asks(step.kind, own) ? left : undefined);
  }

  /**
   * Enumerate, its template and each of its options checked first by Meno's
   * rule on too many bonds (workflow/enumerateChecks): anything flagged
   * stops it, in the rule's words; else it runs as Meno's own steps do, in
   * one edit, saying whether its valence was checked - never claiming a
   * check not made.
   */
  async function enumerateChecked(id: number, at: number): Promise<void> {
    // (said to be running at once - its valence checked, its products made in their worker - so that Stop is seen to be
    //  offered from the first moment: a clock until its products are counted, `leftOpen`'s count after)
    set((prev) => ({ ...prev, menoWorking: { ...prev.menoWorking, [id]: { since: at, total: 0, done: 0 } } }));
    try {
      await enumerateMade(id, at);
    } finally {
      set((prev) => {
        const rest = { ...prev.menoWorking };
        delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    }
  }

  async function enumerateMade(id: number, at: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = inputKey(d, step, "meno");
    const input = inputOf(d, id)!;
    if (input.holds !== "structures") return void fail(id, ON_DRAWN, at, key);
    // (what came in when it was asked to run: checked and run on that, as Meno's steps in turns are)
    const entries = inputEntries(d.model, input);
    const own = stepValues(step);
    const way = own.way === "substituents" ? "substituents" : "rgroups";
    const lists = String((way === "substituents" ? own.groups : own.lists) ?? "");
    // (Meno's rule on too many bonds, on the template and each option: no plugin asked)
    const flagged = entries.length === 1 ? valenceFlagged(entries[0].drawn, lists, way) : null;
    if (flagged?.length) return void fail(id, flagged.join(" \u00b7 "), at, key);
    const checked = flagged ? "Valence checked" : "Valence not checked: more than one structure came in";
    const now = doc.getState();
    if (!stepOf(now, id)) return;
    // (made from the lists as they were checked: typed on meanwhile, they are what the card then says has changed)
    // (its products made off the drawing thread - laid out and told apart, a long list takes seconds: workflow/enumerateOff)
    // (a Stop ends this run's work in the worker - `enumerateStopped` - rather than waiting for products it would throw away; another step's run goes on)
    menoKills.set(id, () => enumerateStopped(id));
    let made: Awaited<ReturnType<typeof runMenoDrawnOff>> | null = null;
    try {
      made = await runMenoDrawnOff("enumerate", entries, own, now.style, [checked], id);
    } catch (e) {
      if (!(e instanceof Error) || e.message !== ENUMERATE_STOPPED) throw e;
    } finally {
      menoKills.delete(id);
    }
    // (stopped while they were made: nothing put in, and said so as below; the step taken away: nothing at all)
    const stopped = menoStops.has(id) || !made;
    menoStops.delete(id);
    const open = stopped || !made ? null : made.ok ? await leftOpen(id, at, made.kept) : "";
    // (stopped while its products were made or asked about: nothing put in, and the step says so, as Meno's say it)
    if (open == null || !made) {
      menoStops.delete(id);
      const still = stepOf(doc.getState(), id);
      if (!still) return;
      const took = Date.now() - at;
      const as = { kind: still.kind, ...(step.options ? { options: step.options } : {}) };
      return void edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as }));
    }
    const outcome = made.ok ? { ...made, said: `${made.said} \u00b7 ${open}` } : made;
    edit("run step", (x) => ranAs(x, id, outcome, key, { ...w, byOf, now: at }));
  }

  /**
   * Of Enumerate's products, those with a stereocentre or double bond whose
   * configuration is not given - a group that makes one its definition
   * does not set (a sec-butyl, as written) - read by Meno itself (its
   * candidates: chem/menoIsomers), counted and named by number. Made all the
   * same: such a product is a real structure, its configuration open. Worked
   * a few at a time, letting the page go on between (`LEFT_OPEN_TURN`); its
   * card says how many it has been through; stopped, it stops reading, and
   * says none (null).
   */
  async function leftOpen(id: number, at: number, kept: readonly DrawnEntry[]): Promise<string | null> {
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total: kept.length, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    const open: number[] = [];
    // (those that could not be written or read: never counted as having none open)
    const unasked: number[] = [];
    working({ done: 0 });
    try {
      for (const [k, e] of kept.entries()) {
        if (menoStops.has(id)) return null;
        // (an entry is one structure, so one block - or a salt's ions, one each: workflow/hydrogenBondEntries.test)
        const blocks = blocksOf(e.drawn, e.drawn.atoms.map((a) => a.id)).map((b) => b.molblock);
        const read = blocks.length ? blocksRead(blocks) : null;
        if (read) {
          if (await leavesOpen(blocks, read)) open.push(recordNumber(e.record) ?? k + 1);
        } else unasked.push(recordNumber(e.record) ?? k + 1);
        if (k % LEFT_OPEN_TURN === LEFT_OPEN_TURN - 1) {
          working({ done: k + 1 });
          await new Promise<void>((go) => setTimeout(go, 0));
        }
      }
    } finally {
      working(null);
    }
    if (menoStops.has(id)) return null;
    const listed = (ns: number[]) => (ns.length > 12 ? `${ns.slice(0, 12).join(", ")} and ${ns.length - 12} more` : ns.join(", "));
    const notAsked = unasked.length ? ` \u00b7 ${unasked.length} not looked at, as ${unasked.length === 1 ? "it" : "they"} could not be read: ${listed(unasked)}` : "";
    if (!open.length) return `No configuration left open${unasked.length ? " in those looked at" : ""}${notAsked}`;
    return `${open.length} with a configuration left open: ${listed(open)}${notAsked}`;
  }

  /** How many of Enumerate's products Meno reads for configurations left open before letting the page go on (`leftOpen`). */
  const LEFT_OPEN_TURN = 10;
  /** Meno's steps working in turns asked to stop: given up at their next turn. */
  const menoStops = new Set<number>();
  /** How to stop at once a step worked in a plugin's worker as Meno's are (a conformer search on structures drawn): its worker stopped. */
  const menoKills = new Map<number, () => void>();
  /** Whether its page is gone, its tab closed (`leaveSteps`): it never comes back to this store. */
  let pageGone = false;
  /** Meno's steps waiting on what they ask before they run, shown working or not yet (`askedFirst`): Run pressed again meanwhile starts nothing. */
  const waiting = new Set<number>();

  /**
   * Meno's Duplicates and As conformers, worked out in turns that let the
   * page go on - a window that freezes for the seconds thousands of
   * conformers take is none - its card saying how many entries it has been through,
   * and its results put in at the end as one edit, as Meno's other steps'.
   */
  async function menoInTurns(id: number, at: number): Promise<void> {
    // (working already: Run pressed again meanwhile starts nothing)
    if (get().menoWorking[id]) return;
    menoStops.delete(id);
    const d = doc.getState();
    const step = stepOf(d, id);
    // (asked meanwhile which stereoisomer each entry is: the step deleted since, or what came into it gone)
    if (!step) return;
    const key = inputKey(d, step, "meno");
    const why = whyNot(d, step, "meno");
    if (why) return void fail(id, why, at, key);
    const none = emptyIn(d, step, "meno");
    if (none) return void edit("run step", (x) => ranEmpty(x, id, none, key, { ...w, byOf, now: at }));
    const input = inputOf(d, id)!;
    // (structures drawn and molecules in 3D together: one comparison is not the other's - refused, never split unsaid)
    if (input.holds === "structures" && input.molecules.length) return void fail(id, DRAWN_AND_3D, at, key);
    const drawn = input.holds === "structures" ? inputEntries(d.model, input) : null;
    const holds = input.holds === "structures" ? "molecules" : input.holds;
    const entries = drawn ? [] : setEntries(input.molecules, holds);
    const total = drawn ? drawn.length : entries.length;
    // (an entry whose stereoisomer is not known: asked about, the rest going on - not where none is known, nor inside a
    //  Repeat, whose passes would each ask anew: refused whole, as said there)
    const unknown = step.kind === "as-conformers" && repeatHolding(d, id) == null ? entries.flatMap((e) => (isomerUnknown(e) != null ? [{ e, q: questionOn(entryRow(e), isomerOpen(e, isomerUnknown(e)!)) }] : [])) : [];
    const given = unknown.map(({ q }) => answerTo(step.answers, q)?.choice);
    const left = nothingAsked();
    unknown.forEach(({ q }, i) => questionMet(left, q, given[i] == null ? undefined : { choice: given[i] }));
    const goesOn = unknown.length > 0 && (unknown.length < entries.length || given.every((c) => c != null));
    const past = goesOn ? new Set(unknown.map(({ e }) => e)) : undefined;
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    working({ done: 0 });
    let outcome;
    try {
      const how = { onDone: (done: number) => working({ done }), stopped: () => menoStops.has(id) };
      // (structures drawn: by their identity, Meno's own; molecules in 3D: by their shapes)
      outcome = drawn ? await runDuplicatesDrawnInTurns(drawn, stepValues(step), how) : await runMenoInTurns(step.kind, entries, holds, stepValues(step), energiesBy(input.molecules), how, energyLevels(input.molecules), past);
    } finally {
      working(null);
      menoStops.delete(id);
    }
    const now = doc.getState();
    const still = stepOf(now, id);
    // (deleted meanwhile: nothing to put in)
    if (!still) return;
    const took = Date.now() - at;
    const as = { kind: still.kind, ...(still.options ? { options: still.options } : {}) };
    if (!outcome) return void edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as }));
    // (what came in changed meanwhile - an edit, an undo, its set deleted: its results are of what came in when it started, put in all the same, and the step says it has changed)
    // (how long Duplicates took said first, as a program's step says it: it may take seconds)
    let said = outcome.ok && still.kind === "duplicates" ? { ...outcome, said: `${clock(took)} \u00b7 ${outcome.said}` } : outcome;
    if (past && said.ok && said.holds !== "structures") {
      const aside = unknown.flatMap(({ e }, i) => (given[i] === ASIDE ? [e] : []));
      const counted = ([[given.filter((c) => c == null).length, "to answer"], [aside.length, "set aside"], [given.filter((c) => c === LEAVE).length, "left out"]] as const).flatMap(([n, how]) => (n ? [`${n} ${how}`] : []));
      said = { ...said, aside, said: [said.said, ...counted].join(" \u00b7 ") };
    }
    const before = new Set((doc.getState().molecules3d ?? []).map((m) => m.id));
    edit("run step", (x) => withAsked(x, id, key, (input) => ranAs(x, id, said, input, { ...w, byOf, now: at, turnsOf: turnsKept, turnSaid }), past && said.ok ? left : undefined));
    turnNew(before);
  }

  /**
   * Meno's Atom map, its entries mapped in a worker (chem/mapProducts) -
   * each can take seconds, which the page does not wait on - those of each
   * reference in turn, its card saying how many are done, and stopped with
   * the step; its results put in at the end as one edit, as Meno's other
   * steps'.
   */
  async function menoAtomMap(id: number, at: number): Promise<void> {
    if (get().menoWorking[id]) return;
    menoStops.delete(id);
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = inputKey(d, step, "meno");
    const [m, r] = [inputOf(d, id, "molecules")!, inputOf(d, id, "reference")!];
    const entries = setEntries(m.molecules, m.holds as Holds3D);
    const references = setEntries(r.molecules, r.holds as Holds3D);
    const v = stepValues(step);
    // (a question inside a Repeat would be asked anew in every pass)
    if (asks(step.kind, v) && repeatHolding(d, id) != null) return void fail(id, asksNotInRepeat(elseThanAsk(step.kind, v)), at, key);
    const asking = asks(step.kind, v) ? { answers: step.answers } : undefined;
    const plan = atomMapPlan(entries, references, v, asking);
    if ("refused" in plan) return void fail(id, plan.refused, at, key);
    const total = plan.groups.reduce((n, g) => n + g.sides.length, 0);
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    working({ done: 0 });
    const mapped: EntriesMapped[] = [];
    let stopped = false;
    try {
      // (each reference's entries in turn, the count done going on across them)
      let before = 0;
      for (const g of plan.groups) {
        const job = mapOntoOff(
          g.reference.map((i) => moleculeOfEntry(references[i])),
          g.sides.map((side) => side.map((i) => moleculeOfEntry(entries[i]))),
          { bonds: v.bonds === "same" ? "same" : "change", every: v.maps === "every" || v.maps === "ask" },
          (done) => working({ done: before + done }),
        );
        menoKills.set(id, job.stop);
        mapped.push(await job.result);
        before += g.sides.length;
        if (menoStops.has(id)) break;
      }
    } catch (e) {
      stopped = true;
      if (!menoStops.has(id)) return void fail(id, `The mapping stopped: ${e instanceof Error ? e.message : String(e)}`, at, key);
    } finally {
      working(null);
      menoKills.delete(id);
    }
    const still = stepOf(doc.getState(), id);
    if (!still) return;
    const took = Date.now() - at;
    const as = { kind: still.kind, ...(still.options ? { options: still.options } : {}) };
    if (stopped || menoStops.has(id) || mapped.length < plan.groups.length) {
      menoStops.delete(id);
      return void edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as }));
    }
    // (no time said: Meno's own steps say none)
    const outcome = atomMapSet(entries, references, m.holds as Holds3D, v, mapped, asking);
    edit("run step", (x) => withAsked(x, id, key, (input) => ranAs(x, id, outcome, input, { ...w, byOf, now: at }), outcome.ok ? outcome.left : undefined));
  }

  /**
   * What a step of Meno's asks before it runs (`ask`): a plugin which stereoisomer each entry is, a worker the keys of large
   * structures. Shown working - how many are known of how many (`total`), where it counts them - only once that has taken
   * `ASK_WORKING_AFTER_MS`, so that a short wait flashes nothing. Stopped meanwhile (`menoKills`), the wait ends at once: it is
   * said stopped, nothing is made, the keys not known yet are no longer worked out (`left`), and an answer that lands later all the
   * same is only kept for the next run. Whether the step goes on: not where it was stopped or deleted, nor where it waits already,
   * Run pressed again.
   */
  async function askedFirst(id: number, at: number, total: number, ask: (known: (n: number) => void, left: AbortSignal) => Promise<void>): Promise<boolean> {
    if (get().menoWorking[id] || waiting.has(id)) return false;
    const d = doc.getState();
    const key = inputKey(d, stepOf(d, id)!, "meno");
    menoStops.delete(id);
    let done = 0;
    let shown = false;
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    const later = setTimeout(() => {
      shown = true;
      working({ done });
    }, ASK_WORKING_AFTER_MS);
    // (a key landing after a Stop shows nothing)
    let asking = true;
    let stop: () => void = () => {};
    const left = new AbortController();
    const stopped = new Promise<"stopped">((end) => (stop = () => (end("stopped"), left.abort())));
    waiting.add(id);
    menoKills.set(id, stop);
    let ended: "stopped" | void;
    try {
      ended = await Promise.race([
        ask((n) => {
          done = n;
          if (asking && shown) working({ done });
        }, left.signal),
        stopped,
      ]);
    } finally {
      asking = false;
      clearTimeout(later);
      waiting.delete(id);
      menoKills.delete(id);
      menoStops.delete(id);
      if (shown) working(null);
    }
    const still = stepOf(doc.getState(), id);
    if (!still) return false;
    if (ended !== "stopped") return true;
    const took = Date.now() - at;
    edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, kind: still.kind, ...(still.options ? { options: still.options } : {}) }));
    return false;
  }

  /**
   * *Re-bond* (workflow/structureSteps `rebondedSet`): each bonding entry's structure as its key - which a large one, a metal with
   * its phosphines, takes long to work out - asked off the drawing thread first (`rebondKeysAsked`, `askedFirst`); then run as any
   * Meno step is, one edit, reading them. Known already, or small enough to work out here, it runs at once.
   */
  async function rebondOff(id: number, at: number): Promise<void> {
    if (get().menoWorking[id] || waiting.has(id)) return;
    const bonding = inputOf(doc.getState(), id, "bonding");
    const entries = bonding ? setEntries(bonding.molecules, bonding.holds as Holds3D) : [];
    if (!rebondKeysKnown(entries) && !(await askedFirst(id, at, entries.length, (known, left) => rebondKeysAsked(entries, known, left)))) return;
    const before = new Set((doc.getState().molecules3d ?? []).map((m) => m.id));
    edit("run step", (x) => runMenoStep(x, id, { ...w, byOf, now: at, turnsOf: turnsKept, turnSaid }));
    turnNew(before);
  }

  /**
   * The kind of set a program's results make, for what came in (Render's
   * pictures are laid by `finishRender`): molecules in 3D, or a conformer
   * set. None, where that would be structures drawn - which only Meno's own
   * steps give, so a program's step that would is refused.
   */
  const givesFor = (kind: Parameters<typeof kindInfo>[0], holds: SetKind): Holds3D | null => {
    const g = kindInfo(kind).gives;
    const made = isSetKind(g) ? g : holds;
    return made === "structures" ? null : made;
  };

  /**
   * Whether a step of `kind` works on structures drawn at once in its
   * plugin's worker: structures drawn come into it and it gives structures
   * drawn of them, which no 3D set can be made of (`givesFor`).
   */
  const onDrawnAtOnce = (kind: StepKind, holds: SetKind | undefined) => holds === "structures" && !givesFor(kind, holds);

  /** The results of a step put in, as one edit - what it set aside in its second exit's set - and what it did kept with it; a molecule that is an optimisation's path shown at its end. `own`: the entry each came from, of those it made and those it set aside, where that is known. */
  function bringIn(id: number, worked: Worked[], holds: Holds3D, ran: StepRan, aside: SetEntry[] = [], asideDrawn: DrawnEntry[] = [], left?: LeftAsked, by?: string, own?: readonly (SetEntry | undefined)[]) {
    const d = doc.getState();
    const put = (x: WorkspaceDocument, give: (kept: WorkspaceDocument) => WorkspaceDocument, nothing?: true) =>
      withAsked(x, id, ran.input, (input) => setRan(give(keepRun(x, stepOf(x, id)!)), id, { ...ran, input, ...(nothing ? { nothing } : {}) }), left, by);
    const step = stepOf(d, id);
    if (!step) return;
    const before = new Set((d.molecules3d ?? []).map((m) => m.id));
    // (what it did before kept among its runs)
    // (nothing it gave and nothing set aside: its run alone - those that failed out of its Failed exit even where none was done,
    //  for a run again to start from)
    if (!worked.length && !aside.length && !asideDrawn.length) return void edit("run step", (x) => put(x, (kept) => kept, true));
    const outcome = { ok: true as const, holds, kept: worked, aside, said: ran.said, ...(asideDrawn.length ? { asideDrawn } : {}) };
    const results = resultsOf(outcome, ran.kind ?? step.kind);
    const turns = turnsFor(d, id, ran.kind ?? step.kind, results, own);
    // (the structures it draws, their identities known first - off the drawing thread, workflow/entriesMade `whenDrawnKnown` - so
    //  that putting them down works none out)
    whenDrawnKnown(recorded(results), () => {
      edit("add results", (x) => put(x, (kept) => holdTurnSaid(withResults(kept, step, outcome, w, turns), id, turnSaid)));
      atTheirEnds(before);
      turnNew(before);
      listsShown(before);
    });
  }

  /** The drawings a step's results give that carry a record (workflow/entries `placedRecord`): what is to be known before they are put down. */
  function recorded(results: ReturnType<typeof resultsOf>): DrawnModel[] {
    return drawnKept(results).filter((m) => m.record);
  }

  /** Molecules new on the page with a list to be opened at once - NCI's surfaces - shown with it open, its row chosen. */
  function listsShown(before: ReadonlySet<number>) {
    const open: EditorState["lists3d"] = {};
    for (const m of doc.getState().molecules3d ?? []) {
      if (before.has(m.id)) continue;
      const list = resultsOn(m.calc?.results, "list").find((r) => r.shown != null);
      if (list?.shown != null) open[m.id] = { list: resultKey(list), row: list.shown, pointed: null };
    }
    if (Object.keys(open).length) set((prev) => ({ ...prev, lists3d: { ...prev.lists3d, ...open } }));
  }

  /** Molecules new on the page that are an optimisation's path, shown at their ends; and those of one entry frame - a path search's point refined, among its images - at it: what the step gave, as a set takes it. */
  function atTheirEnds(before: ReadonlySet<number>) {
    for (const m of doc.getState().molecules3d ?? []) {
      if (before.has(m.id) || !m.frames?.length) continue;
      // (the frame it is first shown at, as it is first seen at: utils/firstTurn, the one place that decides it)
      const f = firstFrame(m);
      if (f) get().setFrame3d(m.id, f);
    }
  }

  /**
   * How a step's results are first turned: where they are what came in worked out, each laid over what it was worked out from, turned as
   * that is (workflow/run `laidOver`); where the step passed them through, its atoms where they were, turned as the molecule each came from
   * is (`viewKept`) - one a step moved or made seen as it is first seen, along its principal axes (workflow/run `seenAs`), and, given
   * again just so, as it stands on the page, turned by hand maybe (`asItStood`).
   */
  function turnsFor(d: WorkspaceDocument, id: number, kind: StepKind, results: RunResults, own?: readonly (SetEntry | undefined)[]): (Turn3D | undefined)[] | undefined {
    // (every one its exits give - those it made, those it set aside: the turns of all, in the order they are put down)
    const all = moleculesKept(results);
    const input = inputOf(d, id);
    // (conformers a step found are seen as they are first seen; those it worked out, laid over what came in, as any entry is)
    if (!input || input.holds === "structures" || (results.holds === "conformers" && !LAID_OVER.includes(kind))) return seenAs(all, undefined, stoodOf(d, id, all));
    const turns = get().turns3d;
    const entries = setEntries(input.molecules, input.holds);
    const turnOf = (e: SetEntry) => (e.from != null ? turns[e.from] : undefined);
    const stood = stoodOf(d, id, all);
    return LAID_OVER.includes(kind) ? seenAs(all, laidOver(all, entries, turnOf, own), stood, turnsSaid) : viewKeptOrFirst(all, entries, turnOf, stood, turnsSaid);
  }

  /**
   * How the results of a step of Meno's own are first turned: each the step passed through, its atoms where they were in what came in (as
   * `d` has it), as the molecule it came from is (workflow/run `viewKept`) - face-on one card before, face-on in the next - and any other
   * as it stands on the page, given again just so (`asItStood`), else as it is first seen.
   */
  function turnsKept(d: WorkspaceDocument, id: number, _kind: StepKind, results: RunResults): (Turn3D | undefined)[] | undefined {
    const input = inputOf(d, id);
    const all = moleculesKept(results);
    const stood = stoodOf(d, id, all);
    if (!input || input.holds === "structures") return stood.some(Boolean) ? stood.map((s) => s?.turn) : undefined;
    const turns = get().turns3d;
    return viewKeptOrFirst(all, setEntries(input.molecules, input.holds), (e) => (e.from != null ? turns[e.from] : undefined), stood, turnsSaid);
  }

  /** What came in says of each molecule whose turn by hand a run kept, by that turn (workflow/run `followed`). */
  const turnsSaid = new WeakMap<Turn3D, Turn3D>();
  function turnSaid(turn: Turn3D) {
    return turnsSaid.get(turn);
  }

  /** Of each of `all` step `id` gives, how it is turned on the page where it stands there already (workflow/run `asItStood`). */
  function stoodOf(d: WorkspaceDocument, id: number, all: Parameters<typeof asItStood>[2]) {
    const turns = get().turns3d;
    return asItStood(d, id, all, (m) => turns[m]);
  }

  /** Molecules new on the page - none of `before` - turned as the set each was put down in was laid out for them (`WorkflowSet.turned`): what is seen is what its frame was made round. */
  function turnNew(before: ReadonlySet<number>) {
    const { molecules3d, sets } = doc.getState();
    const made = new Set((molecules3d ?? []).flatMap((m) => (before.has(m.id) ? [] : [m.id])));
    for (const set of sets ?? []) for (const [id, turn] of Object.entries(set.turned ?? {})) if (made.has(Number(id))) get().setTurn3d(Number(id), turn);
  }

  /**
   * Steps run (docs/WORKFLOWS.md, *Starting and stopping*): each, and first
   * those before it that have not run or have changed, in the order their
   * wires give - those that do not wait on one another at once (*Several at
   * once*); a step after one that failed, not. Kept when all have ended.
   */
  /**
   * The runs this window has begun, by step: so that a step asked to run
   * again while its run starts - Run pressed twice, Run all after Run -
   * waits for that run, never starting its jobs twice (its `running` is
   * set only once they have started).
   */
  const begun = new Map<number, Promise<void>>();
  const runOnce = (id: number): Promise<void> => {
    let going = begun.get(id);
    if (!going) {
      const put = drawnTaken(doc, id);
      going = runOne(id).finally(() => begun.delete(id));
      begun.set(id, going);
      void going.then(put, put);
    }
    return going;
  };

  /** `go`, once it is known of each step whether it has changed: at once, but where a structure was redrawn and its identity is still being worked out - a step is never run again for want of it. */
  async function onceKnown(go: () => Promise<void>): Promise<void> {
    const d = doc.getState();
    const unknown = (d.steps ?? []).flatMap((s) => redrawnUnknown(d, s, byOf(s)));
    if (unknown.length) await drawnHashesAsked(d.model, unknown).catch(() => {});
    return go();
  }

  const runSteps = runsInOrder({ page: () => doc.getState(), begun, ended, runOnce, amend: (f) => doc.amend(f), going: (run, on) => set((prev) => ({ ...prev, runsGoing: on ? [...prev.runsGoing, run] : prev.runsGoing.filter((r) => r !== run) })) });

  /**
   * A conformer search on structures drawn, in the plugin's worker - as *3D
   * structures* on the canvas makes them (its `conformers`), with the
   * step's own options: the first stereoisomer of each structure, its
   * conformers lowest energy first, a compound each (docs/WORKFLOWS.md,
   * *Kinds of step*).
   */
  async function searchDrawn(id: number, plugin: PythonPlugin, at: number): Promise<void> {
    // (working already: Run pressed again meanwhile starts nothing)
    if (get().menoWorking[id]) return;
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const input = inputOf(d, id);
    if (!input) return void fail(id, "Nothing comes into it", at, key);
    // (working, as Meno's steps are said to be - how many structures it has been through - and stopped as they are: its worker stopped, started afresh when next asked)
    menoStops.delete(id);
    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total: drawnIn(input), ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    working({ done: 0 });
    menoKills.set(id, () => void stopWorker(plugin.id, `${plugin.name} was stopped with the step it worked for`));
    try {
      await searchEach(id, plugin, at, key, input, step, working);
    } finally {
      working(null);
      menoStops.delete(id);
      menoKills.delete(id);
    }
  }

  async function searchEach(
    id: number,
    plugin: PythonPlugin,
    at: number,
    key: string,
    input: NonNullable<ReturnType<typeof inputOf>>,
    step: WorkflowStep,
    working: (patch: { done: number }) => void,
  ): Promise<void> {
    const d = doc.getState();
    const options = stepValues(step, plugin.id);
    const worked: Worked[] = [];
    let compounds = 0;
    // (those that could not be made, by their places among the structures: the others made all the same)
    const failed: number[] = [];
    // (those whose drawing leaves a stereocentre or a double bond open that could go more than one way, by their places: not made, a configuration never chosen for them)
    const open: number[] = [];
    // (those left open where no stereoisomer holds in 3D - a strained cage's: made as the embedding places them, and said so)
    const free: number[] = [];
    // (those that are a lone atom or ion alone, by their places: one atom alone has no 3D structure - left out, and said so)
    const bareOnly: number[] = [];
    // (those whose composition is not stated, by why, each its places: no 3D structure - left out, and said so)
    const unstatedOnly = new Map<string, number[]>();
    // (those made without some of their parts - a salt's counter-ion, which has no 3D structure; any part past the first: said, each by its place)
    const partly: string[] = [];
    // (each structure drawn not made, as it came, with why: in the step's Failed exit, to be followed and wired on - into Stereoisomers, one left open)
    const notMadeDrawn: DrawnEntry[] = [];
    // (asked for as many as each needs, in rounds, with no window to end them by: refused at once, in its card's words - nothing asked
    //  of the plugin, no structure set aside for it)
    const need = roundsNeed(step.kind, plugin.roleDraws.includes("conformers"), options);
    if (need) return void fail(id, need, at, key);
    try {
      let chem = await pluginWorker(plugin);
      // (what each leaves open, and which stereoisomer is made: Meno's - or, chosen in Settings to find them, that plugin's: chem/asked3d)
      const stereo = stereoAsked();
      // (each structure drawn: on the page, by its atoms; then those held in its result set off the page, as it holds them)
      const sources = [
        ...input.structures.map((atoms, i) => ({ model: d.model, atoms, off: false, record: input.records[i] })),
        ...(input.held ?? []).map((m) => ({ model: m as Model, atoms: m.atoms.map((a) => a.id), off: true, record: m.record })),
      ];
      for (const [place, { model, atoms, off, record }] of sources.entries()) {
        if (menoStops.has(id)) break;
        working({ done: place });
        const blocks = blocksOf(model, atoms);
        const bare = bareAtomsOf(model, atoms);
        // (one structure, one block: workflow/hydrogenBondEntries.test)
        const block = blocks[0];
                // (failed - no result to stand on: a table says so, a chart refuses it, "state = finished" leaves it - what it was set aside for before kept beside why)
        const asideAs = (why: string) => {
          const { status, ...kept } = record ?? {};
          const earlier = status && typeof status === "object" ? ("aside" in status ? status.aside : status.failed) : undefined;
          notMadeDrawn.push({ place, drawn: partOf(model, new Set(atoms)), record: { ...kept, status: { failed: earlier ? `${why} (earlier: ${earlier})` : why } } });
        };
        if (!block) {
          const why = bare.map(leftWhy).find((w) => w);
          if (why) unstatedOnly.set(why, [...(unstatedOnly.get(why) ?? []), place + 1]);
          else if (bare.length) bareOnly.push(place + 1);
          else failed.push(place + 1);
          asideAs(why ? `no 3D structure: ${why}` : bare.length ? BARE_WHY : NOT_MADE_WHY);
          continue;
        }
        let made;
        try {
          // (a step cannot ask, as the canvas's 3D structure does, which stereoisomer is meant: one whose drawing leaves any open that could go
          //  more than one way in 3D is not made - an allene's axis always could, its stereoisomers not counted; a bridgehead whose rings allow
          //  it one way only is no choice, and is made so)
          const which = await isomersToMake(stereo, block.molblock, undefined, "one", CONFORMERS_MS);
          const left = which.open.left;
          if (anyOpen(left) && (which.count > 1 || left.cumulenes.length > 0)) {
            open.push(place + 1);
            asideAs(openWhy(stereoOpenOf(left)));
            continue;
          }
          if (anyOpen(left) && which.free) free.push(place + 1);
          // (as long as the canvas allows the same question: the plugin, the molecule and how many are sought are the same - the step's
          //  own number, or as many as the molecule needs: lib/chem/conformersSought)
          // (none worked out where the core refuses its bonds marked aromatic outside a ring: set aside in the core's words - no count of
          //  rotors on H nobody wrote: lib/chem/conformersSought `soughtRefusal`)
          const soughtWhy = soughtRefusalOf(block.molblock);
          if (soughtWhy) throw new Error(soughtWhy);
          const tries = soughtNumber(options, () => conformersSoughtOf(block.molblock));
          // (as many as the molecule needs, in rounds, where the plugin's search takes draws: until a round brings no conformer new within
          //  the step's window - chem/conformerRounds; a workflow's search has no time it must end in)
          const rounds = plugin.roleDraws.includes("conformers") ? roundsAsked(options, () => conformersSoughtOf(block.molblock)) : null;
          // (its window not given: refused before any was asked, above)
          if (rounds && "needs" in rounds) throw new Error(rounds.needs);
          // (a metal's holds, Meno's - and which of what was made stand: lib/chem/metalHolds)
          const holds = metalHoldsOf(block.molblock);
          // (the axes the drawing states, the only ones the plugin holds - chem/menoIsomers `axesSent`)
          const axes = axesSent(which.open.read);
          // (of each answer, those with the metal on the face of a ring the drawing has it on - chem/facesMade)
          const faces = facesMade(block.part);
          // (and those that are the stereoisomer drawn: what was set aside, and what none of them kept, said as the canvas says it - chem/make3d)
          const held = heldTo(block.part, which.isomers[0]);
          const ask = async (count: number | null, draw?: number) => {
            const [c] = (await chem.request("conformers", { ...searchedFor(block.molblock, which.isomers), ...axes, ...(count != null ? { count } : {}), ...(draw != null ? { draw } : {}), ...(holds ? { holds } : {}), options: { ...options, threads: threadsOf(useAppSettings.getState().calculations) } }, CONFORMERS_MS)).isomers;
            return c && held.kept(faces.kept(c, which.isomers[0]));
          };
          let got = rounds ? undefined : await ask(tries);
          if (rounds) {
            const round = async (n: number, draw: number) => {
              const c = await ask(n, draw);
              if (!c) throw new Error("the search gave nothing for a round");
              return c as Conformers;
            };
            const { made: all, run } = await inRounds(round, { ...rounds, draws: true }, (first) => roundsJudge(first, rounds.window));
            got = { ...held.among(all), how: [...(all.how ?? []), { label: "Rounds", text: roundsSaid(run, rounds) }] };
          }
          if (got) faces.found(got);
          // (what is said of its stereo: the half of its groups made, and what is said of the structure - chem/groupHalves)
          made = got && partsSideBySide(keptMade(withChosen(withOwnCip({ ...got, how: [...(got.how ?? []), ...stereoRows(which, 0), ...notKeptRows(got, block.part, which.isomers[0]), ...held.rows()] }), which.open), madeChecksOf(block.molblock, holds)), partsOf(got.atoms, got.bonds, holds?.eta));
        } catch (e) {
          if (menoStops.has(id)) break;
          // (said by its place, in words: what the plugin's library says of it is none of the chemist's to read)
          failed.push(place + 1);
          asideAs(e instanceof FaceNotMade ? `${NOT_MADE_WHY}: ${e.message}` : NOT_MADE_WHY);
          // (its worker may have gone with it - held past its time, or stopped: the next is asked of the one running now, started afresh where need be)
          chem = await pluginWorker(plugin);
          continue;
        }
        // (none made of it, said so too)
        if (!made) {
          failed.push(place + 1);
          asideAs(NOT_MADE_WHY);
          continue;
        }
        // (what a plugin says of its conformers' symmetry is never read: Meno's own is found by the step that needs it)
        made = { ...made, symmetryNumbers: undefined };
        // (one made from a structure on no page is linked to no drawing: its atoms' ids are its own, not the page's)
        const m = off ? unlinked(moleculeOf(made, block)) : moleculeOf(made, block);
        // (what worked out their energies, for the steps that rank them: the plugin, and its force field)
        const calc = { readers: [], program: plugin.name, ...(made.field ? { method: made.field } : {}) };
        // (each conformer with them, and with what the molecule keeps: the conformers of one compound are made alike - entries `unlikeMade`)
        const keep = keptOf(m);
        // (what was worked out of the structure drawn - a model's values, its descriptors, its SMILES - is of each of its
        //  conformers too, the same structure: carried on with them, for a Filter or a table to read)
        const properties = record?.properties && Object.keys(record.properties).length ? record.properties : undefined;
        // (and what it was made of, by id: the structure drawn itself, by its lasting id - the lineage of each of its conformers, that structure in 3D)
        const madeOf = record?.id ? [structureLineage(record.id)] : undefined;
        for (let f = 0; f < framesOf(m); f++) {
          worked.push({
            compound: compounds,
            number: f + 1,
            atoms: m.atoms,
            bonds: m.bonds,
            xyz: frameXyz(m, f),
            ...(m.energies?.[f] != null && Number.isFinite(m.energies[f]) ? { energy: m.energies[f] } : {}),
            ...(properties ? { properties } : {}),
            ...(madeOf ? { madeOf: [...madeOf] } : {}),
            calc,
            keep,
          });
        }
        compounds++;
        if (bare.length || blocks.length > 1) partly.push(partsLeft(place + 1, bare.length ? bareNames(bare) : undefined, blocks.length - 1));
      }
    } catch (e) {
      if (!menoStops.has(id)) return void fail(id, message(e), at, key);
    }
    // (stopped: nothing put in, and the step says so, as Meno's say it)
    if (menoStops.has(id)) {
      const still = stepOf(doc.getState(), id);
      if (!still) return;
      const took = Date.now() - at;
      const as = { kind: still.kind, ...(still.options ? { options: still.options } : {}) };
      return void edit("stop step", (x) => setRan(keepRun(x, still), id, { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as }));
    }
    const of = drawnIn(input);
    // (each not made said: those that could not be, and those whose stereo is left open)
    const unmade = [...(failed.length ? [notMade(failed, of)] : []), ...(open.length ? [stereoOpen(open, of)] : []), ...(bareOnly.length ? [bareLeft(bareOnly, of)] : []), ...[...unstatedOnly].map(([why, places]) => notStatedLeft(places, of, why))];
    // (made, but said: their stereo not held - only those that were made)
    const freed = free.filter((p) => !failed.includes(p));
    // (none made, and none to set aside: nothing came that could be - else those not made, in the Failed exit, each saying why)
    if (!worked.length && !notMadeDrawn.length) return void fail(id, "No structure drawn could be made in 3D", at, key);
    const took = Date.now() - at;
    // (and the molecules in 3D of a set that holds both, which it does not take)
    const beside = beside3dSaid(step, input?.molecules ?? []);
    const left = [...unmade, ...(freed.length ? [stereoFree(freed, of)] : []), ...partly, ...(beside ? [beside] : [])].map((u) => ` \u00b7 ${u}`).join("");
    bringIn(id, worked, "conformers", {
      at,
      ok: true,
      said: `${clock(took)} \u00b7 ${worked.length} conformer${worked.length === 1 ? "" : "s"}${compounds > 1 ? ` of ${compounds} compounds` : ""}${left}`,
      input: key,
      took,
      kind: step.kind,
      ...(step.options ? { options: step.options } : {}),
    }, [], notMadeDrawn);
  }

  /**
   * A step a plugin does at once on structures drawn (`run`, docs/PLUGINS.md,
   * *Steps on structures drawn*): each structure given as its MOL blocks,
   * one for each of its parts, and what the plugin says of each taken in,
   * in their order - kept as drawn, with its record; made anew, each of its
   * drawings read and laid out as a SMILES's are (chem/fromSmiles
   * `drawingOf`), each with the record of the one it was made of; or set
   * aside, its record saying why. Nothing taken in part.
   */
  /**
   * How long a step on structures drawn may take at once (ms), by how many came in: a request's own two minutes,
   * or half a minute for each where that is longer - as long as Meno's own *Stereoisomers* gives one by default
   * (lib/chem/stereoOpen `EXAMINE_MS`), the slowest of them - but never more than ten minutes. It is what is left,
   * for a worker gone quiet, and fails the whole run.
   */
  const DRAWN_EACH_MS = EXAMINE_MS;
  const DRAWN_MOST_MS = 10 * 60_000;
  const drawnMs = (n: number) => Math.min(DRAWN_MOST_MS, Math.max(2 * 60_000, n * DRAWN_EACH_MS));

  async function runDrawnAtOnce(id: number, plugin: PythonPlugin, at: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const input = inputOf(d, id)!;
    // (those on the page, or those a large result set holds off it)
    const entries = inputEntries(d.model, input);
    if (!entries.length) return void fail(id, "Nothing came in", at, key);
    const options: OptionValues = stepValues(step, plugin.id);
    let answers;
    try {
      const client = await pluginClient(plugin);
      // (each as its entry draws it: on the page, then held - inputEntries)
      // (a structure whose composition is not stated has none to give the plugin: set aside, and said why - chem/make3d
      //  `notStatedWhy`; the plugin is asked about the rest)
      const said = await notStatedAside(
        entries.map((e) => e.drawn),
        async (asked) => {
          const given = asked.map((drawn) => ({ molblocks: drawnBlocksOf(drawn, drawn.atoms.map((a) => a.id)).map((b) => b.molblock) }));
          return readDrawnAnswers(await client.run(step.kind, given, options, "structures", drawnMs(given.length)), asked.length);
        },
        notStatedAnswer("no formula"),
      );
      if (typeof said === "string") return void fail(id, said, at, key);
      answers = said;
    } catch (e) {
      return void fail(id, message(e), at, key);
    }
    return putDrawn(id, at, key, step.kind, entries, answers, plugin);
  }

  /**
   * What a step on structures drawn made of each, put in as its results: each kept as drawn - with what the step
   * worked out of it - made into others (drawn as Meno draws a SMILES's, each with which of how many it is), or set
   * aside saying why. `maker`: the plugin that worked them out or made them.
   * `left`: the questions it left waiting, kept with the run, and every one
   * it met, by which its answers are settled (workflow/asked).
   */
  async function putDrawn(
    id: number,
    at: number,
    key: string,
    kind: StepKind,
    entries: readonly DrawnEntry[],
    answers: DrawnAnswer[],
    maker: Pick<PythonPlugin, "id" | "version" | "uses">,
    left?: LeftAsked,
  ): Promise<void> {
    const plugin = maker;
    const step = { kind };
    const made: DrawnEntry[][] = [];
    try {
      const style = styleOf(get().docStyle);
      for (const [i, a] of answers.entries()) {
        if (!("made" in a)) {
          made.push([]);
          continue;
        }
        // (each made one drawn as Meno draws a SMILES's - one that cannot be, its structure set aside whole, saying so)
        try {
          // (each laid out from the configuration it was made with, where the plugin sends it - and Meno's own stereoisomers of a
          //  drawing on that drawing, wherever each can be stated there: chem/isomersOnDrawing)
          const models = await madeDrawn(a, style, step.kind === "stereoisomers" && maker.id === MENO_COUNTS.id ? writtenFrom(entries[i].drawn) : undefined);
          // (one of Meno's that its engine could not lay out has the places of the structure it was made of: where those show another
          //  configuration than its own, that is no drawing of it)
          if (maker.id === MENO.id && models.some((m) => m.asCame && m.notShown)) throw new Error("not drawn as it is");
          made.push(models.map((drawn) => ({ place: 0, drawn: withoutStereoOpen(drawn) })));
        } catch {
          made.push([]);
          answers[i] = { aside: "what it was made into could not be drawn", kind: "drawing" };
        }
      }
    } catch (e) {
      return void fail(id, message(e), at, key);
    }
    // (a record without the status it came in with: what this step says of it is its own)
    const carried = (e: DrawnEntry) => {
      const { status: _status, ...rest } = e.record ?? {};
      return Object.keys(rest).length ? rest : undefined;
    };
    // (one made anew - a stereoisomer of it - is another structure: none of the values worked out of the one it was made
    //  of as its own, which were not of it, but what that came from; which of how many it is, and its own SMILES; and
    //  each value of the one it was made from, as that one's - named so, `made_from.nll`, by what worked it out then -
    //  never as its own, which stay to be worked out. That one's own made from another: what it carried of that one
    //  carried as it is, one level - of the structure it was made from still, at a remove - its own values over
    //  them, and which of how many it was left out)
    const madeRecord = (e: DrawnEntry, k: number, a: DrawnMade): DrawnRecord => {
      const by: By = { plugin: plugin.id, version: plugin.version, ...(program ? { program } : {}), method: `${kindInfo(step.kind).name}: ${a.chosen?.of ?? a.made.length} made of one` };
      const said = (value: string): Property => ({ value, unit: "none", status: "computed", by });
      const parents = madeFrom(e.record);
      return {
        ...(e.record?.from?.length ? { from: e.record.from } : {}),
        properties: {
          made: said(a.chosen ? `${a.chosen.at + 1} of ${a.chosen.of}` : `${k + 1} of ${a.made.length}`),
          // (its configuration the person's to say, not worked out: on its record, for a Filter to go by)
          ...(a.chosen ? { configuration_chosen: { value: a.chosen.by ? "chosen in a conversation, kept by you" : "chosen by you", unit: "none" as const, label: true as const, status: "computed" as const } } : {}),
          ...(a.smiles ? { smiles: said(a.smiles[k]) } : {}),
          // (what the step worked out of each it made: a C=N whose E/Z it left alone, say, and why)
          ...Object.fromEntries(Object.entries(a.properties ?? {}).map(([name, p]) => [name, valueOf(p)])),
          ...Object.fromEntries(parents),
        },
      };
    };
    // (each value as a record's property: worked out by the plugin, its version and the program it runs, and how - programs `workedOut`)
    const program = plugin.uses?.[0] ? `${plugin.uses[0].name} ${plugin.uses[0].version}` : undefined;
    const valueOf = (p: DrawnValue): Property => workedOut(p, plugin);
    const kept: DrawnEntry[] = [];
    const aside: DrawnEntry[] = [];
    answers.forEach((a, i) => {
      const e = entries[i];
      // (kept as drawn - with what the step worked out of it, where it did, on its record beside what it had. Kept,
      //  it is not what an earlier step set aside, whatever it came in saying; and given values worked out of it as it
      //  now is - at least one - its record says those it had before an edit were taken away, not that these are of it)
      if ("as" in a) {
        const { stale, ...rest } = carried(e) ?? {};
        const record: DrawnRecord =
          a.properties && Object.keys(a.properties).length
            ? {
                ...rest,
                properties: { ...rest.properties, ...Object.fromEntries(Object.entries(a.properties).map(([name, p]) => [name, valueOf(p)])) },
                ...(stale ? { stale: TAKEN_AT_THE_EDIT } : {}),
              }
            : { ...rest, ...(stale ? { stale } : {}) };
        kept.push({ ...e, record: Object.keys(record).length ? record : undefined });
      }
      else if ("made" in a) made[i].forEach((m, k) => kept.push({ place: kept.length, drawn: m.drawn, record: madeRecord(e, k, a) }));
      else aside.push({ ...e, record: { ...carried(e), status: { aside: a.aside } } });
    });
    edit("run step", (x) => {
      const as = (input: string) => ranAs(x, id, { ok: true, holds: "structures", kept, aside, said: drawnSaid(answers, left?.asked.length) }, input, { ...w, byOf, now: at });
      return withAsked(x, id, key, as, left);
    });
  }

  /**
   * How long a step that makes structures from nothing may take at once (ms): a model sampling, on a computer busy
   * with other work. A wall-clock limit only ever fails the whole run: what one asking makes is the same however
   * long it took.
   */
  const GENERATE_MS = 10 * 60_000;

  /**
   * A step that takes nothing in, a plugin's at once (`run`, with no entries: Generate's - docs/PLUGINS.md,
   * *Generate*): what the model made, each SMILES read as one pasted is (by Meno's own reader, and laid out by
   * its engine: chem/fromSmiles `smilesMadeDrawn`) - its stereo as written, what it leaves open counted and kept on its
   * record (`stereo_open`), never chosen - each a structure drawn of its own, its record holding the SMILES as
   * given and the model's own values, named, and what made them. A SMILES that cannot be read is counted as not
   * read, never dropped unsaid.
   */
  async function runGenerate(id: number, plugin: PythonPlugin, at: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const options: OptionValues = stepValues(step, plugin.id);
    // (made from seeds, where its plugin says so: the structures wired in, each given as its blocks - those a large
    //  result set holds off the page too)
    const seeded = !takesNothingBy(step.kind, plugin.id);
    const input = seeded ? inputOf(d, id) : null;
    const seeds = input && input.holds === "structures" ? inputEntries(d.model, input) : [];
    if (seeded && !seeds.length) return void fail(id, "No seed came in", at, key);
    let read;
    try {
      const client = await pluginClient(plugin);
      const given = seeds.map((e) => ({ molblocks: drawnBlocksOf(e.drawn, e.drawn.atoms.map((a) => a.id)).map((b) => b.molblock) }));
      read = readGenerated(await client.run(step.kind, given, options, "structures", GENERATE_MS), given.length);
    } catch (e) {
      return void fail(id, message(e), at, key);
    }
    if (typeof read === "string") return void fail(id, read, at, key);
    // (made from seeds: each seed told - how many it made, or why it was not read - or none of the run taken)
    if (seeded && !read.seeds) return void fail(id, "Its seeds are not told one by one", at, key);
    // (each seed it made none of, or could not read, named from its tally - never left to what it said, cut short -
    //  the first few on the line, every one where the line is pointed at)
    const seedLine = read.seeds ? seedsSaid(read.seeds) : "";
    const named = read.seeds && seedsSaid(read.seeds, Infinity) !== seedLine ? seedsSaid(read.seeds, Infinity) : "";
    if (!read.made.length) return void (fail(id, [read.said, ...(seedLine ? [seedLine] : [])].join(" \u00b7 "), at, key), nameAll(id, named));
    // (what made them: the plugin, its version - and the program, the model and how, as the plugin says)
    const by: By = { ...read.by, plugin: plugin.id, version: plugin.version, ...(read.by.program ? { program: [read.by.program, read.by.version].filter(Boolean).join(" ") } : {}) };
    const computed = (value: number | string | boolean, of: By): Property => ({ value, unit: "none", status: "computed", by: of });
    const style = styleOf(get().docStyle);
    const kept: DrawnEntry[] = [];
    // (each not read, with why - the first few named on the step's line)
    const notRead: { smiles: string; why: string }[] = [];
    let open = 0;
    let unexamined = 0;
    try {
      for (const g of read.made) {
        // (read by Meno's own reader and laid out by its engine, as a SMILES pasted is - a name after it, past a space, its own)
        let drawn: Model;
        try {
          drawn = withoutStereoOpen(await smilesMadeDrawn(g.smiles, style));
        } catch (e) {
          notRead.push({ smiles: g.smiles, why: unreadWhy(message(e)) });
          continue;
        }
        // (only whether stereo is left open, and where, by Meno's own reading: no plugin asked, none of its stereoisomers tried in 3D, which Stereoisomers and Conformers do -
        //  a structure it cannot be asked of is kept, its stereo said not examined, and the run goes on)
        let unset: number | null = null;
        try {
          const { left } = await openStereo(null, [blockOf(drawn).molblock]);
          unset = left.atoms.length + left.bonds.length;
        } catch {
          unexamined++;
        }
        if (unset) open++;
        const properties: Record<string, Property> = {
          smiles: computed(g.smiles, by),
          ...Object.fromEntries(Object.entries(g.properties).map(([name, p]) => [name, { value: p.value, unit: p.unit, status: "computed" as const, by }])),
          ...(unset ? { stereo_open: { value: unset, unit: "none" as const, status: "computed" as const } } : {}),
        };
        // (made from a seed: what that one was made from, and its values as that one's - never as this one's own)
        const seed = g.seed != null ? seeds[g.seed]?.record : undefined;
        const record: DrawnRecord = {
          ...(seed?.from?.length ? { from: seed.from } : {}),
          properties: { ...properties, ...Object.fromEntries(madeFrom(seed)) },
        };
        kept.push({ place: kept.length, drawn, record });
      }
    } catch (e) {
      return void fail(id, message(e), at, key);
    }
    // (each SMILES not read, as given and why, where the line is pointed at - with any seed it does not name)
    const namedAll = [named, notRead.length ? notReadNamed(notRead, NAMED_KEPT - (named ? named.length + 1 : 0)) : ""].filter(Boolean).join("\n");
    if (!kept.length) return void (fail(id, [read.said, ...(seedLine ? [seedLine] : []), "none could be read", ...(notRead.length ? [notReadSaid(notRead)] : [])].join(" \u00b7 "), at, key), nameAll(id, namedAll));
    const said = [
      read.said,
      ...(seedLine ? [seedLine] : []),
      `${kept.length} made`,
      ...(open ? [`${open} with stereo left open`] : []),
      ...(unexamined ? [`${unexamined} with stereo not examined`] : []),
      ...(notRead.length ? [notReadSaid(notRead)] : []),
    ].join(" \u00b7 ");
    edit("run step", (x) => ranAs(x, id, { ok: true, holds: "structures", kept, aside: [], said }, key, { ...w, byOf, now: at }));
    nameAll(id, namedAll);
  }

  /** Every seed a step's line counts but does not name, and every SMILES it could not read (`StepRan.named`), kept with its run: shown where the line is pointed at. */
  function nameAll(id: number, named: string): void {
    if (!named) return;
    doc.amend((x) => ({ ...x, steps: (x.steps ?? []).map((s) => (s.id === id && s.ran ? { ...s, ran: { ...s.ran, named } } : s)) }), { unsaved: true });
  }

  /** A step a plugin does at once on the entries that came in (`run`): those it keeps, the rest set aside. */
  async function runAtOnce(id: number, plugin: PythonPlugin, at: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const input = inputOf(d, id)!;
    if (input.holds === "structures") return void fail(id, ON_DRAWN, at, key);
    const gives = givesFor(step.kind, input.holds);
    if (!gives) return void fail(id, ON_DRAWN, at, key);
    const came = setEntries(input.molecules, input.holds);
    if (!came.length) return void fail(id, "Nothing came in", at, key);
    // (each without its hydrogens that can take them in one way only given them, and said; how any other is protonated asked, the
    //  rest gone on with: workflow/hydrogensAsked)
    const { entries: given, added }: ReturnType<typeof hydrogensGiven> = asksHydrogens(step.kind) ? hydrogensGiven(came, input.molecules) : { entries: came };
    const asking = asksHydrogens(step.kind) && repeatHolding(d, id) == null;
    const { entries, refused: aside, waits, left }: HydrogensNow = asking ? hydrogensAsked(given, input.molecules, { answers: step.answers }) : { entries: given, refused: [] };
    const toAnswer = waits ? `${waits} to answer` : "";
    if (!entries.length) return void bringIn(id, [], gives, { at, ok: true, said: toAnswer, input: key, kind: step.kind, ...(step.options ? { options: step.options } : {}) }, [], [], left, plugin.id);
    // (skeletons, their hydrogens not there, refused before anything is sent: lib/chem/skeleton)
    const setAside = new Map(aside.map((r) => [r.entry, r.why]));
    const refused = skeletonsRefused(step.kind, entries.filter((_, i) => !setAside.has(i)));
    if (refused) return void fail(id, refused, at, key, undefined, left, plugin.id);
    const options: OptionValues = stepValues(step, plugin.id);
    // (options its entries take from a property: a call for each group of values, each judging its own - one that cannot take
    //  them out of Failed, saying why: lib/boundOptions)
    const grouped = boundGroups(optionsFor(step.kind, plugin.id), options, step.bound, (i) => entryOfSet(entries[i], String(i)).properties, entries.flatMap((_, i) => (setAside.has(i) ? [] : [i])));
    // (every one refused: why the first was, and how many more - as a step run as jobs says it)
    const byAnswer = aside.filter((r) => r.aside);
    const refusedAll = [...aside.filter((r) => !r.aside), ...grouped.refused];
    // (all of them set aside by the chemist's answers: done, nothing failed)
    if (!grouped.groups.length && !refusedAll.length && byAnswer.length) return void bringIn(id, [], gives, { at, ok: true, said: [...asideSaid(byAnswer.length), ...(toAnswer ? [toAnswer] : [])].join(" \u00b7 "), input: key, kind: step.kind, ...asideOf(byAnswer.length, byAnswer.length), ...(step.options ? { options: step.options } : {}) }, byAnswer.map((r) => withSaid(entries[r.entry], SET_ASIDE, r.why)), [], left, plugin.id);
    if (!grouped.groups.length) return void fail(id, refusedAll.length > 1 ? `${refusedAll[0].why}; and ${refusedAll.length - 1} more cannot be worked out` : (refusedAll[0]?.why ?? "Nothing came in"), at, key, undefined, left, plugin.id);
    const keep = new Set<number>();
    // (how many forms of each there are, beside all of its compound that came in: ../../workflow/forms)
    const forms = input.holds === "conformers" ? formsGiven(entries) : undefined;
    try {
      const client = await pluginClient(plugin);
      for (const g of grouped.groups) {
        const given = g.entries.map((i) => ({ e: entries[i], i })).map(({ e, i }) => ({ ...ofItsSet(e, forms?.[i]), ...(e.energy != null ? { energy: e.energy } : {}) }));
        const kept = readKept(await client.run(step.kind, given, g.values, input.holds), g.entries.length);
        if (typeof kept === "string") return void fail(id, kept, at, key);
        for (const k of kept) keep.add(g.entries[k]);
      }
    } catch (e) {
      return void fail(id, message(e), at, key);
    }
    const cannot = new Map(refusedAll.map((r) => [r.entry, r.why]));
    const answered = new Map(byAnswer.map((r) => [r.entry, r.why]));
    const took = Date.now() - at;
    const calls = grouped.groups.length > 1 ? ` \u00b7 ${grouped.groups.length} calls, one for each value taken from a property` : "";
    bringIn(
      id,
      entries.filter((_, i) => keep.has(i)),
      gives,
      { at, ok: true, said: [`${keep.size} of ${entries.length} kept${calls}`, ...(added ? [added] : []), ...asideSaid(byAnswer.length), ...(toAnswer ? [toAnswer] : [])].join(" \u00b7 "), input: key, took, kind: step.kind, ...asideOf(byAnswer.length, entries.length - keep.size), ...(step.options ? { options: step.options } : {}) },
      entries.flatMap((e, i) => (keep.has(i) ? [] : answered.has(i) ? [withSaid(e, SET_ASIDE, answered.get(i)!)] : cannot.has(i) ? [{ ...e, failed: { kind: "refused" as const, why: cannot.get(i)! } }] : [e])),
      [],
      left,
      plugin.id,
    );
  }

  /**
   * A step a plugin does at once that works values out of each entry in 3D
   * (`run`, docs/PLUGINS.md, *Values worked out of each entry*; kinds
   * `givesValues`): every entry given back as it came, with the values its
   * plugin worked out of it among its properties - each `computed` by that
   * plugin, its version, the program it runs and how; one its plugin set
   * aside, one whose bond orders or hydrogens are not known, and one that
   * cannot be made ready for it, out of the step's second exit saying why on
   * itself - one entry never stops the rest. Nothing taken in part: an answer
   * that is not one for each entry sent is taken as none.
   */
  async function runValuesAtOnce(id: number, plugin: PythonPlugin, at: number): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const input = inputOf(d, id)!;
    if (input.holds === "structures") return void fail(id, ON_DRAWN, at, key);
    const gives = givesFor(step.kind, input.holds);
    if (!gives) return void fail(id, ON_DRAWN, at, key);
    // (each without its hydrogens that can take them in one way only given them, and said: workflow/hydrogensAsked)
    const { entries, added } = hydrogensGiven(setEntries(input.molecules, input.holds), input.molecules);
    if (!entries.length) return void fail(id, "Nothing came in", at, key);
    const options: OptionValues = stepValues(step, plugin.id);
    // (those that are not known whole - their bond orders, their hydrogens: set aside by name before anything is sent, never
    //  counted as the molecules they are not (entriesMade `notDescribedWhy`) - and any that cannot be made ready for its plugin, by
    //  what went wrong with it: each alone, the rest sent. `counted`, what the step's line counts it by)
    const named = (e: SetEntry) => `${compoundLetter(e.compound)} #${e.number}`;
    const whyOf = new Map(input.molecules.map((m) => [m.id, { why: notDescribedWhy(m), bare: isSkeleton(m) }]));
    const notSent = new Map<number, { why: string; counted: string }>();
    const sendIdx: number[] = [];
    const given: ReturnType<typeof ofItsSet>[] = [];
    const forms = input.holds === "conformers" ? formsGiven(entries) : undefined;
    for (const [i, e] of entries.entries()) {
      const of = whyOf.get(e.from!);
      // (one given its hydrogens has its bonds' orders known besides: nothing else is said against it)
      const why = of?.bare && !e.skeleton ? null : of?.why;
      if (why) {
        notSent.set(i, { why, counted: why });
        continue;
      }
      try {
        given.push(ofItsSet(e, forms?.[i]));
        sendIdx.push(i);
      } catch (x) {
        notSent.set(i, { why: message(x), counted: "it could not be made ready" });
      }
    }
    if (!sendIdx.length) {
      const [[first, { why }]] = [...notSent];
      return void fail(id, `${named(entries[first])}: ${why}${notSent.size > 1 ? `; and ${notSent.size - 1} more` : ""}`, at, key);
    }
    let answers: ValuesAnswer[];
    try {
      const client = await pluginClient(plugin);
      // (as long as a step on structures drawn is given, by how many came in)
      const got = readValues(await client.run(step.kind, given, options, input.holds, drawnMs(given.length)), given.length, olderSaid(plugin));
      if (typeof got === "string") return void fail(id, got, at, key);
      answers = got;
    } catch (e) {
      return void fail(id, message(e), at, key);
    }
    const said = new Map(sendIdx.map((i, k) => [i, answers[k]]));
    const kept: Worked[] = [];
    const aside: SetEntry[] = [];
    const kinds = new Map<string, number>();
    for (const [i, e] of entries.entries()) {
      const a = said.get(i);
      // (not sent: why, on itself)
      if (!a) {
        const { why, counted } = notSent.get(i)!;
        aside.push(withSaid(e, SET_ASIDE, why));
        kinds.set(counted, (kinds.get(counted) ?? 0) + 1);
        continue;
      }
      if ("aside" in a) {
        aside.push(withSaid(e, SET_ASIDE, a.aside));
        kinds.set(a.kind, (kinds.get(a.kind) ?? 0) + 1);
        continue;
      }
      // (its values among the properties it came with: one of the same name worked out anew is this step's)
      kept.push({ ...e, properties: { ...e.properties, ...Object.fromEntries(Object.entries(a.properties).map(([name, p]) => [name, workedOut(p, plugin)])) } });
    }
    const took = Date.now() - at;
    bringIn(id, kept, gives, { at, ok: true, said: [valuesSaid(kinds, kept.length, entries.length), ...(added ? [added] : [])].join(" \u00b7 "), input: key, took, kind: step.kind, ...(step.options ? { options: step.options } : {}) }, aside);
  }

  /**
   * *Minimise with restraints* done by Meno itself (workflow/minimised): what comes in taken as a plugin's step of the kind takes it, with
   * the same refused before anything is begun - then each entry minimised in workers of Meno's own, as many at once as the cores Settings
   * gives a job, or, where it gives no number, all but one of those there are (lib/cores `pageThreadsOf`), the results brought in together in the order the entries came. Stopped, those at work are ended and
   * nothing is brought in. Its card says how many are done, as Meno's steps do.
   */
  async function minimiseHere(id: number, at: number): Promise<void> {
    // (working already: Run pressed again meanwhile starts nothing)
    if (get().menoWorking[id]) return;
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const { kind } = step;
    const key = keyAt(at, d, step, MENO.id);
    const options = stepValues(step, MENO.id);
    const as = { kind, ...(step.options ? { options: step.options } : {}) };
    if (asks(kind, options, SEVERAL) && repeatHolding(d, id) != null) return void fail(id, asksNotInRepeat("Set aside"), at, key);
    const taking = programEntries(d, id, kind, options, step.answers);
    if (taking && "why" in taking) return void fail(id, taking.why, at, key);
    const { entries = [], left, waits = 0, holds = "molecules" as const, added, refused = [] } = taking ?? {};
    if (!entries.length) return void (waits ? bringIn(id, [], holds, { at, ok: true, said: `${waits} to answer`, input: key, ...as }, [], [], left, MENO.id) : fail(id, "Nothing came in", at, key));
    const gives = givesFor(kind, holds);
    if (!gives) return void fail(id, ON_DRAWN, at, key);
    const wired = heldRows(d, id, entries, heldBy(kind, undefined), MENO.name);
    if (wired && "why" in wired) return void fail(id, wired.why, at, key);
    // (refused before anything is begun, each with why; the chemist's answers may have set some aside)
    const skeletons = new Set(skeletonEntries(kind, entries));
    if (skeletons.size === entries.length) return void fail(id, skeletonWhy(entries.length), at, key, undefined, left, MENO.id);
    const before = new Map<number, Refusal>(refused.map((r) => [r.entry, refusalOf(r)]));
    const molecules = new Map((d.molecules3d ?? []).map((m) => [m.id, m]));
    entries.forEach((e, entry) => {
      const mine = wired?.each[entry];
      const why = (mine && "why" in mine ? mine.why : null) ?? spinUnsaidWhy(kind, e) ?? (skeletons.has(entry) ? skeletonWhy() : null) ?? noFieldWhy(e.from == null ? undefined : molecules.get(e.from));
      if (why && !before.has(entry)) before.set(entry, refusalOf({ entry, why }));
    });
    // (options its entries take from a property, each its own: lib/boundOptions)
    const bound = boundGroups(optionsFor(kind, MENO.id), options, step.bound, (i) => entryOfSet(entries[i], String(i)).properties, entries.flatMap((_, i) => (before.has(i) ? [] : [i])));
    for (const r of bound.refused) before.set(r.entry, refusalOf(r));
    const valuesFor = new Map(bound.groups.flatMap((g) => g.entries.map((i) => [i, g.values] as const)));
    const sent = entries.flatMap((_, i) => (before.has(i) ? [] : [i]));

    const working = (patch: { done: number } | null) =>
      set((prev) => {
        const rest = { ...prev.menoWorking };
        if (patch) rest[id] = { since: at, total: sent.length, ...patch };
        else delete rest[id];
        return { ...prev, menoWorking: rest };
      });
    const leaving = new AbortController();
    menoStops.delete(id);
    menoKills.set(id, () => leaving.abort());
    working({ done: 0 });
    const inRepeat = repeatHolding(d, id) != null;
    const madeOf = new Map<number, Worked | Failure>();
    const cameFrom = new Map<SetEntry, SetEntry>();
    const otherField = new Set<number>();
    let stopped = false;
    let saidAt = at;
    try {
      const asked = sent.map((i) => minimiseAskedOf(entries[i], rowsWired(wired, i) ?? [], valuesFor.get(i)!));
      const atOnce = pageThreadsOf(useAppSettings.getState().calculations);
      const said = await minimiseEach(asked, {
        atOnce,
        signal: leaving.signal,
        // (hundreds done one after another: not a change of the page for each)
        done: (done) => {
          if (Date.now() - saidAt < ASKED_EVERY_MS) return;
          saidAt = Date.now();
          working({ done });
        },
      });
      sent.forEach((i, k) => {
        const rows = rowsWired(wired, i);
        const made = minimisedOf(entries[i], said[k], rows, inRepeat && rows?.length ? { rows, numbering: numberingOf(entries[i]) } : !!rows?.length);
        madeOf.set(i, isFailure(made) ? made : bondsSaidOn(kind, entries[i], made, rows ?? []));
        if (byUff(said[k]) && !isFailure(made) && !made.failed) otherField.add(i);
      });
      // (what hundreds made is worked out, and then put on the page: the page's thread not held for both at once)
      await new Promise((go) => setTimeout(go, 0));
      stopped = leaving.signal.aborted;
    } catch (e) {
      if (!leaving.signal.aborted) return void fail(id, message(e), at, key);
      stopped = true;
    } finally {
      menoStops.delete(id);
      menoKills.delete(id);
      working(null);
    }
    const took = Date.now() - at;
    if (gone(id)) return;
    if (stopped) return void bringIn(id, [], "molecules", { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: key, took, ...as });

    const worked: Worked[] = [];
    const failedOnes: Worked[] = [];
    const failures: Failure[] = [];
    let aside = 0;
    entries.forEach((e, i) => {
      const not = before.get(i);
      if (not?.aside) {
        aside++;
        failedOnes.push(withSaid(e, SET_ASIDE, not.why));
        return;
      }
      const made = not ? { kind: not.kind, why: not.why } : madeOf.get(i)!;
      if (isFailure(made)) {
        failures.push({ kind: made.kind, why: made.why });
        const failed = { ...e, failed: { kind: made.kind, why: made.why } };
        cameFrom.set(failed, e);
        failedOnes.push(failed);
        return;
      }
      cameFrom.set(made, e);
      (made.failed ? failedOnes : worked).push(made);
      if (made.failed) failures.push(made.failed);
    });
    const total = entries.length;
    const ok = worked.length > 0 || !failures.length;
    const restarted = entries.filter((e) => e.failed).length;
    const line =
      !ok && total === 1
        ? [folded(failures[0].why)]
        : [
            ...(worked.length ? [doneSaid(worked, total, took)] : []),
            ...byUffSaid(otherField.size, total),
            ...failuresLine(failures, total, !ok),
            ...asideSaid(aside),
            ...(waits ? [`${waits} to answer`] : []),
            ...(restarted ? [`${restarted === total ? (total === 1 ? "started" : "each started") : `${restarted} started`} from a failed run's geometry`] : []),
          ];
    const split = splitByFailures(kind, gives, worked, failedOnes);
    const all = [...line, ...(ok ? (wired?.said ?? []) : []), ...(added ? [added] : [])].join(" \u00b7 ");
    bringIn(id, split.worked, gives, { at, ok, said: all, input: key, took, ...asideOf(aside, failedOnes.length), ...as }, split.failed, [], left, MENO.id, [...split.worked, ...split.failed].map((x) => cameFrom.get(x)));
  }

  /** What a step tells of its jobs as it readies them (`readied`): how many there are to be, and each asked for; whether it was stopped, what it waits on given up as it is (`unless`: thrown); and that all are asked for. */
  type Readying = { of: (total: number) => void; asked: (job: string) => void; halted: () => boolean; unless: <T>(waited: Promise<T>) => Promise<T>; over: () => void };

  /** How often a step whose jobs are being asked for says how many are, in ms: hundreds asked for one after another, not a change of the page for each. */
  const ASKED_EVERY_MS = 250;

  /**
   * A step's jobs readied and asked for, one after another - of hundreds, for many seconds: said to wait from the first moment
   * (`stepsReadying`), those that run already counted, and stopped as any step is, at once.
   */
  async function readied(id: number, at: number, go: (r: Readying) => Promise<void>): Promise<void> {
    menoStops.delete(id);
    const jobs: string[] = [];
    let total = 0;
    let saidAt = 0;
    let done = false;
    const say = () => {
      saidAt = Date.now();
      set((prev) => ({ ...prev, stepsReadying: { ...prev.stepsReadying, [id]: { since: at, total, jobs: [...jobs] } } }));
    };
    let halt: () => void = () => {};
    const stop = new Promise<never>((_, no) => (halt = () => no(new Error("Stopped"))));
    stop.catch(() => {});
    const over = () => {
      if (done) return;
      done = true;
      menoKills.delete(id);
      set((prev) => {
        const { [id]: _asked, ...rest } = prev.stepsReadying;
        return { ...prev, stepsReadying: rest };
      });
    };
    menoKills.set(id, () => {
      menoStops.add(id);
      halt();
    });
    say();
    try {
      await go({
        of: (n) => {
          total = n;
          say();
        },
        asked: (job) => {
          jobs.push(job);
          if (Date.now() - saidAt >= ASKED_EVERY_MS) say();
        },
        halted: () => menoStops.has(id),
        unless: (waited) => Promise.race([waited, stop]),
        over,
      });
    } finally {
      over();
    }
  }

  /** A step stopped while its jobs were being asked for: those that were, stopped, and it says so as one stopped as it runs. */
  function haltedReadying(id: number, jobs: readonly StepJob[], at: number, input: string, options: OptionValues) {
    menoStops.delete(id);
    taken.delete(id);
    for (const j of jobs) if (!j.reused) void stopJob(j.id).catch(() => {});
    const step = stepOf(doc.getState(), id);
    if (!step) return;
    const took = Date.now() - at;
    bringIn(id, [], "molecules", { at, ...STOPPED, said: `Stopped after ${clock(took)}`, input, took, ...(jobs.length ? { jobs: jobs.map((j) => j.id) } : {}), kind: step.kind, options });
  }

  /** A step a plugin's program does: prepared by the plugin, a job for each entry, started - and waited for. */
  async function runJobs(id: number, plugin: PythonPlugin, at: number, ready: Readying): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const input = inputOf(d, id)!;
    const options: OptionValues = stepValues(step, plugin.id);
    // (what it takes: what came in - or, a kind of two inputs, each start paired with an end, those that cannot be worked out refused with why)
    // (a question inside a Repeat would be asked anew in every pass)
    if (asks(step.kind, options, SEVERAL) && repeatHolding(d, id) != null) return void fail(id, asksNotInRepeat("Set aside"), at, key);
    const taking = programEntries(d, id, step.kind, options, step.answers);
    if (taking && "why" in taking) return void fail(id, taking.why, at, key);
    const entries = taking?.entries ?? [];
    const [left, waits] = [taking?.left, taking?.waits ?? 0];
    // (all of them wait for an answer: nothing to run yet, and nothing failed)
    if (!entries.length && waits) return void bringIn(id, [], taking!.holds, { at, ok: true, said: `${waits} to answer`, input: key, kind: step.kind, ...(step.options ? { options: step.options } : {}) }, [], [], left, plugin.id);
    if (!entries.length) return void fail(id, "Nothing came in", at, key);
    // (the restraints wired in, each entry its own rows - workflow/heldRows - as its plugin says its program holds them)
    const wired = restraintsWired(d, id, step.kind, plugin, entries);
    if (wired && "why" in wired) return void fail(id, wired.why, at, key);
    // (refused besides, before anything is sent: an entry whose restraints wired in cannot be held as they are - none made for
    //  it, made in another numbering, of a kind its program does not hold - never left unheld unsaid; frequencies of an
    //  entry optimised with atoms held, at no stationary point; and O2, whose multiplicity nobody gave)
    const unpaired: { entry: number; why: string; aside?: true }[] = [
      ...(taking?.refused ?? []),
      ...entries.flatMap((e, entry) => {
        const mine = wired?.each[entry];
        const why = (mine && "why" in mine ? mine.why : null) ?? (step.kind === "frequencies" ? heldWhy(convergedOf(e)) : null) ?? spinUnsaidWhy(step.kind, e);
        return why && !(taking?.refused ?? []).some((u) => u.entry === entry) ? [{ entry, why }] : [];
      }),
    ];
    // (options its entries take from a property: one that cannot take them refused before anything is sent, saying why - its
    //  property missing, of another unit: lib/boundOptions)
    const bindOptions = optionsFor(step.kind, plugin.id);
    const propertiesOf = (i: number) => entryOfSet(entries[i], String(i)).properties;
    unpaired.push(...boundGroups(bindOptions, options, step.bound, propertiesOf, entries.flatMap((_, i) => (unpaired.some((u) => u.entry === i) ? [] : [i]))).refused);
    // (skeletons, their hydrogens not there, refused before anything is sent - each to the Failed exit, the rest run:
    //  lib/chem/skeleton. All of them skeletons, the step itself refused)
    const skeletons = skeletonEntries(step.kind, entries).filter((i) => !unpaired.some((u) => u.entry === i));
    if (skeletons.length === entries.length) return void fail(id, skeletonWhy(entries.length), at, key, undefined, left, plugin.id);
    // (a lone atom its program takes none of - as its manifest says - passed through as it came, never sent: workflow/programs `passedAsLone`)
    const noLoneAtom = plugin.steps.find((s) => s.kind === step.kind)?.noLoneAtom;
    const lone = entries.flatMap((e, i) => (passesAsLone(step.kind, noLoneAtom, e) && !skeletons.includes(i) && !unpaired.some((u) => u.entry === i) ? [i] : []));
    const sendIdx = entries.flatMap((_, i) => (skeletons.includes(i) || lone.includes(i) || unpaired.some((u) => u.entry === i) ? [] : [i]));
    if (!sendIdx.length && !lone.length) {
      const cannot = [...unpaired.filter((u) => !u.aside).map((u) => u.why), ...skeletons.map(() => skeletonWhy())];
      // (every one that could be sent set aside by the chemist's answers: done, nothing failed)
      if (!cannot.length)
        return void bringIn(id, [], givesFor(step.kind, taking!.holds) ?? taking!.holds, { at, ok: true, said: [...asideSaid(unpaired.length), ...(waits ? [`${waits} to answer`] : [])].join(" \u00b7 "), input: key, kind: step.kind, ...asideOf(unpaired.length, unpaired.length), ...(step.options ? { options: step.options } : {}) }, unpaired.map((u) => withSaid(entries[u.entry], SET_ASIDE, u.why)), [], left, plugin.id);
      // (every one refused: nothing to send - why the first was, and how many)
      return void fail(id, cannot.length > 1 ? `${cannot[0]}; and ${cannot.length - 1} more cannot be worked out` : cannot[0], at, key, undefined, left, plugin.id);
    }
    const asked = left ? { asks: { asked: left.asked, waits, answered: left.answered, met: [...left.met], ...(step.answers ? { answers: step.answers } : {}) } } : {};
    taken.set(id, { at, entries, holds: taking?.holds ?? (input.holds as Holds3D) });
    // (lone atoms alone - besides those refused: no job, nothing asked of its plugin - brought in at once)
    if (!sendIdx.length) {
      const refusedHere = [...skeletons.map((entry): Refusal => ({ entry, kind: "refused", why: skeletonWhy() })), ...unpaired.map(refusalOf)];
      doc.amend((x) => setRunning(x, id, { at, input: key, options, jobs: [], kind: step.kind, passed: lone, ...(taking?.added ? { added: taking.added } : {}), ...asked, ...(refusedHere.length ? { refused: refusedHere } : {}) }), { unsaved: true });
      return void (await finishStep(id));
    }
    // (the cores each job takes, as Settings says - unset, those jobs may use shared among its jobs, one for each entry
    //  sent, as most steps make them - a program running as processes, one to each physical core: never two on one)
    const { cores: settled } = runningOf(useAppSettings.getState().calculations, undefined, sendIdx.length);
    const asProcesses = installedFor(step.kind, plugin.id).some((d) => d.parallel === "processes");
    const cores = asProcesses ? processesOf(settled, (await computerResources().catch(() => null)) ?? { cores: settled }) : settled;
    // (a program installed separately: where it is, looked for again - and found, or said not to be)
    const paths = new Map<string, string>();
    for (const decl of installedFor(step.kind, plugin.id)) {
      const where = await lookFor(plugin.id, decl.name);
      if (!where) return void fail(id, tooOld(plugin.id, decl.name) ?? notFound(decl.label), at, key);
      paths.set(decl.name, where);
    }
    // (the files its kind of step takes besides, where an entry's molecule was read from one: a wavefunction, say)
    // (another plugin's kind it uses only while that plugin is added, of a version it works with)
    const kinds = stepFiles(plugin, step.kind, addedNow());
    const sourcesOf = (id: number | undefined) => {
      const calc = input.molecules.find((m) => m.id === id)?.calc;
      return [calc?.source, calc?.wavefunction];
    };
    const sending = sendIdx.map((i) => entries[i]);
    ready.of(sending.length);
    const given = await Promise.all(sending.map((e) => entryFiles(e, sourcesOf(e.from), kinds, heldOutput)));
    let prepared: (Prepared & { options?: OptionValues })[] | string;
    // (what its worker says it runs: the program's version where none installed separately says its own)
    let said = "";
    let refused: Refusal[] = [];
    let note: string | undefined;
    try {
      const client = await ready.unless(pluginClient(plugin));
      // (a conformer search that takes how many to try: told, for each molecule, the step's own number or as many as it needs - lib/chem/conformersSought)
      const tries = step.kind === "conformers" && plugin.roleTries.includes("conformers");
      const triesOf = (e: SetEntry, values: OptionValues) => soughtNumber(values, () => conformersSought(e.atoms, e.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order }))));
      // (and a molecule with metals its holds: lib/chem/metalHolds)
      const holdsOf = (e: SetEntry) => {
        const holds = entryHolds(e);
        return holds ? { holds } : {};
      };
      // (a prepare for each group of values its entries take from a property - one, where none is taken: lib/boundOptions - each
      //  job keeping its group's options where there are several, for its results to be read with)
      const groups = boundGroups(bindOptions, options, step.bound, propertiesOf, sendIdx).groups;
      const place = new Map(sendIdx.map((e, k) => [e, k]));
      const made: (Prepared & { options?: OptionValues })[] = [];
      let first: unknown = null;
      let failedWhy: string | null = null;
      for (const g of groups) {
        const ks = g.entries.map((e) => place.get(e)!);
        const sent = ks.map((k) => ({ ...pluginEntry(sending[k], rowsWired(wired, sendIdx[k])), ...(given[k].length ? { files: given[k] } : {}), ...(tries ? { count: triesOf(sending[k], g.values), ...searchFree(plugin), ...holdsOf(sending[k]) } : {}) }));
        const raw = await ready.unless(client.prepare(step.kind, sent, holdAsked(g.values, plugin, step.kind, wired), cores, Object.fromEntries(paths)));
        first ??= raw;
        const p = readPrepared(raw, sent.length);
        if (typeof p === "string") {
          failedWhy = p;
          break;
        }
        made.push(...p.map((j) => ({ ...j, entries: j.entries.map((x) => ks[x]), ...(groups.length > 1 ? { options: g.values } : {}) })));
        refused.push(...readRefused(raw, sent.length).map((r) => ({ ...r, entry: ks[r.entry] })));
      }
      prepared = failedWhy ?? made;
      // (asked for as many as each molecule needs, where the search takes draws: of molecules in 3D, run as jobs, one round - said)
      const once = oneRoundAsJobs(tries, plugin.roleDraws.includes("conformers"), options);
      const calls = groups.length > 1 ? `${groups.length} calls, one for each value taken from a property` : "";
      note = [readNote(first), once, calls, ...(wired?.said ?? [])].filter(Boolean).join(" \u00b7 ") || undefined;
      said = client.version ?? "";
    } catch (e) {
      if (ready.halted()) return haltedReadying(id, [], at, key, options);
      return void fail(id, message(e), at, key);
    }
    if (typeof prepared === "string") return void fail(id, prepared, at, key);
    ready.of(prepared.length);
    // (what the plugin was given, by its places among all that came in; and the skeletons refused beside)
    prepared = prepared.map((p) => ({ ...p, entries: p.entries.map((k) => sendIdx[k]) }));
    refused = [
      ...refused.map((r) => ({ ...r, entry: sendIdx[r.entry] })),
      ...skeletons.map((entry): Refusal => ({ entry, kind: "refused", why: skeletonWhy() })),
      ...unpaired.map(refusalOf),
    ];
    // (each program installed separately as it is now, for its jobs' keys - one replaced gives other keys, though it
    //  says the same version or none: one that cannot be told, and no job is taken up again)
    let stamps: string[] | null = [];
    for (const where of paths.values()) {
      const stamp = await programStamp(where).catch(() => null);
      if (stamp == null) {
        stamps = null;
        break;
      }
      stamps.push(stamp);
    }
    // (the jobs this workspace ran before, and how each stands now: one whose key ran to the end is not run again)
    const states = new Map((await listJobs().catch((): Job[] => [])).map((j) => [j.id, j.state]));
    // (jobs asking for more memory than Settings lets jobs use - though no more than the computer has, or they are
    //  refused - run with nothing else that declares memory beside them: said, on the step's line)
    const over = overLimits(prepared, limitsOf(useAppSettings.getState().calculations, await computerResources().catch(() => ({ cores: computerCores(), memory: 0 }))));
    // (a program of another plugin its jobs need, for methods its own program runs with it: of one its manifest says it uses,
    //  that plugin added and of a version it works with - or no job starts, said, naming it; one used only for some of its work
    //  stops the plugin for nothing else)
    for (const n of [...new Set(prepared.flatMap((p) => p.needs ?? []))]) {
      const why = neededWhy(plugin, n, addedNow());
      if (why) return void fail(id, `${why}.`, at, key);
    }
    const jobs: StepJob[] = [];
    try {
      for (const p of prepared) {
        if (gone(id) || ready.halted()) break;
        const path = paths.get(p.program);
        const ask = {
          plugin: plugin.id,
          program: p.program,
          args: p.args,
          files: p.files,
          ...(p.stdin ? { stdin: p.stdin } : {}),
          ...(p.then ? { then: p.then } : {}),
          // (the cores Settings gives it - or fewer, where its plugin says it takes fewer: a program that runs as processes with no MPI, one)
          cores: p.cores ? Math.min(p.cores, cores) : cores,
          ...(p.memory ? { memory: p.memory } : {}),
          // (its folder named from its first entry's name, or its compound's letter, and its step's kind)
          label: `${entries[p.entries[0]]?.name ?? compoundLetter(entries[p.entries[0]]?.compound ?? 0)} ${kindInfo(step.kind).name}`,
          ...(path ? { path } : {}),
          reads: p.reads,
          ...(p.needs ? { needs: p.needs } : {}),
        };
        const jobKeyed = await jobKey({
          plugin: plugin.id,
          pluginVersion: plugin.version,
          program: p.program,
          programVersion: useInstalled.getState().chosen[programKey(plugin.id, p.program)]?.version ?? said,
          // (and the version of each plugin whose program it needs: another xtb is another run)
          stamps: [...(stamps ?? []), ...(p.needs ?? []).map((n) => `${n} ${pluginById(n)?.version ?? ""}`)],
          args: p.args,
          ...(p.stdin ? { stdin: p.stdin } : {}),
          ...(p.then ? { then: p.then } : {}),
          files: p.files,
        });
        const again = stamps ? reusable([...(doc.getState().steps ?? [])], jobKeyed, (j) => states.get(j)) : null;
        jobs.push({
          id: again?.id ?? (await startJob({ ...ask, key: jobKeyed })),
          entries: p.entries,
          reads: p.reads,
          key: jobKeyed,
          ...(again ? { reused: true as const, gave: again.gave } : {}),
          ...(p.options ? { options: p.options } : {}),
        });
        ready.asked(jobs[jobs.length - 1].id);
      }
    } catch (e) {
      for (const j of jobs) void stopJob(j.id).catch(() => {});
      return void fail(id, `It could not be started: ${message(e)}`, at, key);
    }
    if (gone(id)) return forgetStarted(jobs);
    if (ready.halted()) return haltedReadying(id, jobs, at, key, options);
    doc.amend((x) => setRunning(x, id, { at, input: key, options, jobs, kind: step.kind, ...(over ? { over } : {}), ...(note ? { note } : {}), ...(taking?.paired ? { paired: taking.paired } : {}), ...(taking?.added ? { added: taking.added } : {}), ...(refused.length ? { refused } : {}), ...(lone.length ? { passed: lone } : {}), ...asked }), { unsaved: true });
    set((prev) => ({ ...prev, jobsSeen: { ...Object.fromEntries(jobs.map((j): [string, JobSeen] => [j.id, { state: j.reused ? "done" : "waiting", created: at }])), ...prev.jobsSeen } }));
    ready.over();
    void lookAtJobs();
    await ended(id);
  }

  /**
   * Whether a step is gone while its jobs are readied or started - deleted,
   * its adding undone - for which none is to be started, and those that
   * were are stopped and taken away (`forgetStarted`): none left running,
   * unseen, for no step. (Its `running` is set only once they have started.)
   */
  const gone = (id: number) => !stepOf(doc.getState(), id);

  /**
   * Jobs started for a step that has gone since: stopped, and their folders taken away once they have ended -
   * those this run started alone: a job taken up again is an earlier run's, or another step's, and stays.
   */
  const forgetStarted = (jobs: readonly StepJob[]) => {
    for (const j of jobs) {
      if (j.reused) continue;
      forgotten.add(j.id);
      void (async () => {
        await stopJob(j.id).catch(() => {});
        const until = Date.now() + STOP_WAIT_MS;
        while (Date.now() < until) {
          const r = await jobOf(j.id).catch(() => null);
          if (!r || finished(r.state)) break;
          await new Promise((go) => setTimeout(go, 500));
        }
        await removeJob(j.id).catch(() => {});
      })();
    }
  };

  /** A Render step's options split: Meno's own choices (the picture's size, shape and materials), and the plugin's. */
  const renderChoices = (kind: StepKind, options: OptionValues) => {
    // (Meno's own choices - and the studio, where plugins bring the renderer any - are not the plugin's options)
    const own = new Set([...(kindInfo(kind).own ?? []).map((o) => o.id), "studio"]);
    return { ask: askOf("picture", options), theirs: Object.fromEntries(Object.entries(options).filter(([k]) => !own.has(k))) as OptionValues };
  };

  /**
   * Render, as a step (docs/RENDER.md, *Render as a step*): each entry a
   * picture of its own - its scene written by Meno as the render command
   * writes one, a job of the plugin's for each - laid beside the step as
   * they end (`finishRender`).
   */
  async function renderEach(id: number, plugin: PythonPlugin, at: number, ready: Readying): Promise<void> {
    const d = doc.getState();
    const step = stepOf(d, id)!;
    const key = keyAt(at, d, step, plugin.id);
    const input = inputOf(d, id)!;
    const entries = renderEntries(d, id);
    if (!entries.length) return void fail(id, "Nothing came in", at, key);
    const options: OptionValues = stepValues(step, plugin.id);
    // (a look or studio set that no plugin added brings now is refused before anything runs: never the first in its place, unsaid)
    const { offered, offer } = renderPresets(plugin.id);
    const refused = stepRefused(step.options ?? {}, new Set(looksOffered([...(plugin.roleLooks.render ?? []), ...offer.looks]).map((l) => l.id)), new Set(offer.studios.map((x) => x.id)));
    if (refused) return void fail(id, refused, at, key);
    const { ask: plainAsk, theirs } = renderChoices(step.kind, options);
    // (the presets its look and studio are of handed the renderer, each plugin's options as it declares them)
    const presets = handOff(offered, offer, { look: String(options.look), studio: String(options.studio) }, Object.fromEntries(offered.map((o) => [o.from.id, valuesOf(o.presets.options)])));
    const ask = presets.length ? { ...plainAsk, presets } : plainAsk;
    const { cores } = runningOf(useAppSettings.getState().calculations);
    const paths = new Map<string, string>();
    for (const decl of installedFor(step.kind, plugin.id)) {
      const where = await lookFor(plugin.id, decl.name);
      if (!where) return void fail(id, tooOld(plugin.id, decl.name) ?? notFound(decl.label), at, key);
      paths.set(decl.name, where);
    }
    const style = style3dOf(get());
    const turns = get().turns3d;
    const jobs: StepJob[] = [];
    ready.of(entries.length);
    try {
      // (what writes the scenes: there from the start in the app, and waited for where it is fetched)
      const { renderScene } =
        part("renders") ??
        (await ready.unless(
          need("renders").catch(() => {
            throw new Error(notFetched("renders"));
          }),
        ));
      const client = await ready.unless(pluginClient(plugin));
      for (const [i, e] of entries.entries()) {
        if (gone(id) || ready.halted()) break;
        const source = input.molecules.find((m) => m.id === e.from);
        const rendered = renderScene([{ m: entryCarried(e, source, e.from != null ? turns[e.from] : undefined) }], style, ask);
        const entry = withPresets({ scene: SCENE, film: false, width: rendered.width, height: rendered.height, frames: rendered.frames, fps: rendered.fps, ...finishEntry(ask.finish) }, ask.presets, CANVAS_LOOK.id);
        const prepared = readPrepared(await client.prepare("render", [entry], theirs, cores), 1);
        if (typeof prepared === "string") throw new Error(prepared);
        const p = prepared[0];
        if (p.files.some((f) => f.name === SCENE)) throw new Error("It prepared a job Meno cannot run");
        const path = paths.get(p.program);
        const job = await startJob({
          plugin: plugin.id,
          program: p.program,
          args: p.args,
          files: [...p.files, { name: SCENE, text: rendered.gltf }],
          cores,
          ...(path ? { path } : {}),
          ...(presets.length ? { presets: presets.map((h) => h.from) } : {}),
          label: `${e.name ?? compoundLetter(e.compound)} Render`,
        });
        const { page } = rendered;
        jobs.push({ id: job, entries: [i], reads: [], size: [page.maxX - page.minX, page.maxY - page.minY] });
        ready.asked(job);
      }
    } catch (e) {
      if (ready.halted()) return haltedReadying(id, jobs, at, key, options);
      for (const j of jobs) void stopJob(j.id).catch(() => {});
      return void fail(id, `It could not be started: ${message(e)}`, at, key);
    }
    if (gone(id)) return forgetStarted(jobs);
    if (ready.halted()) return haltedReadying(id, jobs, at, key, options);
    taken.set(id, { at, entries, holds: input.holds });
    doc.amend((x) => setRunning(x, id, { at, input: key, options, jobs, kind: step.kind }), { unsaved: true });
    set((prev) => ({ ...prev, jobsSeen: { ...Object.fromEntries(jobs.map((j): [string, JobSeen] => [j.id, { state: "waiting", created: at }])), ...prev.jobsSeen } }));
    ready.over();
    void lookAtJobs();
    await ended(id);
  }

  /**
   * A Render step's jobs ended: the picture each made read, and - where
   * any was made - put in the step's result set, a set of pictures, in
   * place of those it held, with what it did, as one edit; why not, where
   * none was. Each keeps which of the entries that came in (`came`) it is of
   * (workflow/sameEntry).
   */
  async function finishRender(id: number, run: StepRunning, records: readonly (Job | null)[], by: string, plugin: PythonPlugin | undefined, came: readonly SetEntry[], ran: Omit<StepRan, "ok" | "said">) {
    const client = plugin ? await pluginClient(plugin).catch(() => null) : null;
    const { theirs } = renderChoices("render", run.options);
    const made: Rendered[] = [];
    const whys: string[] = [];
    const notes: string[] = [];
    for (const [k, j] of run.jobs.entries()) {
      const record = records[k];
      // (gone without finishing - the computer restarted, say - while others were done: said so, the others' pictures made)
      if (!record || record.state === "gone") {
        whys.push("It stopped without finishing");
        continue;
      }
      if (!client) {
        whys.push(absentSaid(by, nameKept(doc.getState().steps, by)));
        continue;
      }
      try {
        const said = (await client.collect("render", [{ scene: SCENE, film: false }], theirs, {}, await wholeLog(j.id), record.state)) as { why?: unknown; made?: unknown; note?: unknown };
        if (typeof said?.why === "string") {
          whys.push(said.why.trim().slice(0, 300) || "It did not say why");
          continue;
        }
        if (typeof said?.note === "string" && said.note.trim()) notes.push(said.note.trim().slice(0, 60));
        const m = Array.isArray(said?.made) ? (said.made[0] as { file?: unknown; media?: unknown } | undefined) : undefined;
        const file = typeof m?.file === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(m.file) ? m.file : null;
        if (!file || m?.media !== "image/png") {
          whys.push("It said it made nothing Meno can show");
          continue;
        }
        const name = `Render ${id}.${k + 1}.png`;
        const entry = came[j.entries[0]];
        // (held as it is: a render's PNG, no camera's turn to read)
        const held = await holdPicture(await readIn(await jobFolder(j.id), file));
        if (!held) {
          whys.push("What it made cannot be shown");
          continue;
        }
        // (as large as its molecules are drawn; where that was not kept, its pixels' shape, ten bonds wide)
        const size = j.size ?? [10 * NOMINAL_BOND_LENGTH, (10 * NOMINAL_BOND_LENGTH * held.height) / held.width];
        made.push({ picture: { name, sha256: held.sha256, media: held.media, px: [held.width, held.height], ...(entry ? { entry: entryMark(entry) } : {}) }, size });
      } catch (e) {
        whys.push(message(e));
      }
    }
    const total = run.jobs.length;
    const ok = !whys.length && made.length > 0;
    // (a word the plugin says of how it rendered - "Rendered on the processor", where it fell back from the graphics processor it was asked for)
    const note = notes[0] ? ` \u00b7 ${notes[0]}` : "";
    const said = ok ? `${clock(ran.took ?? 0)} \u00b7 ${picturesSaid(made.length, total)}${note}` : whys.length >= total ? whys[0] : `${whys.length} of ${total} failed \u00b7 ${whys[0]}`;
    const first = doc.getState().nextPictureId ?? 1;
    // (one edit: what it did before kept, its pictures - where it made any - in its set in place of those it held, and what it did)
    doc.edit("render picture", (x) => {
      if (!stepOf(x, id)) return x;
      const kept = keepRun(x, stepOf(x, id)!);
      const next = made.length ? placePictures(kept, stepOf(kept, id)!, made) : kept;
      return setRan(next, id, { ...ran, ok, said, ...(made.length ? {} : { nothing: true as const }) });
    });
    // (laid as the view is: a step's pictures come in its set, not where the chemist looks)
    if (made.length) set((prev) => ({ ...prev, picturesLaid: new Set([...prev.picturesLaid, ...made.map((_, i) => first + i)]) }));
  }

  /** A job's log, all of it - its folder gone, as the workspace's file holds it, where the step `step` kept it. */
  async function wholeLog(job: string, step?: WorkflowStep): Promise<string> {
    let text = "";
    for (let from = 0, k = 0; k < 4000; k++) {
      const read = await readJobLog(job, from).catch(() => null);
      if (!read || read.next === from) break;
      text += read.text;
      from = read.next;
    }
    if (!text && step && !step.running) text = (await keptLogOf(job, recordOf(step, job), get().savedPath ?? null)) ?? "";
    return text;
  }

  /** What a running job's log says last. */
  async function lastLine(job: string): Promise<{ line?: string; progress?: { done: number; total: number } }> {
    const was = logs.get(job) ?? { from: 0, line: "" };
    let { from, line, progress, tail = "" } = was;
    for (let k = 0; k < 40; k++) {
      const read = await readJobLog(job, from).catch(() => null);
      if (!read || read.next === from) break;
      // (how far it is, where its program says so - "progress 12/240" - kept apart from what it says besides;
      // read from whole lines only, a line read in part kept for the next: "1/240" is no "1/24")
      const text = tail + read.text;
      const cut = text.lastIndexOf("\n") + 1;
      const whole = text.slice(0, cut);
      // (a program that never ends its line keeps no more than a line's worth waiting)
      tail = text.slice(Math.max(cut, text.length - 256));
      progress = progressOf(whole) ?? progress;
      const lines = whole.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^progress \d+\/\d+$/.test(l));
      if (lines.length) line = lines[lines.length - 1];
      from = read.next;
    }
    logs.set(job, { from, line, tail, ...(progress ? { progress } : {}) });
    return { ...(line ? { line } : {}), ...(progress ? { progress } : {}) };
  }

  /**
   * A step's log text showing the `k`th of its jobs: that job's log, written
   * in it - no step to undo, as a log followed is - and followed while it
   * runs; the others followed no more in it.
   */
  async function showLogJob(text: number, jobs: string[], k: number) {
    // (the last asked for wins: one asked for before it, read after it, is let go)
    const asked = (logAsked.get(text) ?? 0) + 1;
    logAsked.set(text, asked);
    const of = (doc.getState().texts ?? []).find((x) => x.id === text)?.of;
    const all = await wholeLog(jobs[k], of && "step" in of ? stepOf(doc.getState(), of.step) : undefined);
    if (logAsked.get(text) !== asked) return;
    const t = (doc.getState().texts ?? []).find((x) => x.id === text);
    if (!t?.of || !("step" in t.of)) return;
    const step = t.of.step;
    // (a job under way: what it says is the run's, to be saved; one ended only looked at - another of its jobs chosen
    // in the chooser, say - leaves the workspace as saved, or as unsaved, as it was)
    const underWay = stepOf(doc.getState(), step)?.running?.jobs.some((j) => j.id === jobs[k]);
    doc.amend((x) => ops.setTextOf(ops.editText(x, text, all || "(Nothing yet)"), text, { step, ...(jobs.length > 1 ? { jobs, job: k } : {}) }), underWay ? { unsaved: true } : {});
    for (const [job, at] of [...shown]) if (at === text) shown.delete(job);
    // (followed only while its step runs it: the log of a job ended - or not known in this session, a workspace opened
    // again, its results cleared - is looked at, not followed, and its text never changes unasked, nor the workspace with it)
    const seen = get().jobsSeen[jobs[k]];
    if (underWay && (!seen || !finished(seen.state))) shown.set(jobs[k], text);
  }

  /**
   * A step's log, looked at for the first time, added to the workspace as what is learnt of it, not done to it
   * (`DocumentStore.amend`, as a log followed is written): no step to undo, and the workspace left as saved - or as
   * unsaved - as it was; kept with it at the next save made for any reason. In every state its history holds, under
   * one id none of them uses, so that an undo or a redo keeps it, its column still showing it. Its id.
   */
  function lookedAt(text: WorkspaceText): number {
    // (one step, one log: where a state holds the step's log already - one closed since, back by an undo - that one, brought up to date)
    const step = text.of && "step" in text.of ? text.of.step : null;
    const logOf = (x: WorkspaceDocument) => (step == null ? undefined : (x.texts ?? []).find((t) => !t.at && t.of && "step" in t.of && t.of.step === step));
    let held: number | null = null;
    let id = text.id;
    doc.amend((x) => {
      held ??= logOf(x)?.id ?? null;
      id = Math.max(id, x.nextTextId ?? 0, ...(x.texts ?? []).map((t) => t.id + 1));
      return x;
    });
    if (held != null) id = held;
    const kept = { ...text, id };
    doc.amend((x) => {
      const log = logOf(x);
      if (!log) return { ...x, texts: [...(x.texts ?? []), kept], nextTextId: Math.max(x.nextTextId ?? 0, id + 1) };
      if (log.text === kept.text && log.name === kept.name && JSON.stringify(log.of) === JSON.stringify(kept.of)) return x;
      return { ...x, texts: x.texts!.map((t) => (t === log ? { ...log, name: kept.name, text: kept.text, of: kept.of } : t)) };
    });
    return id;
  }

  /** The texts that show a job's log, followed: what it has said since, added - with no step to undo, and to be kept when the workspace is saved. */
  async function followShown() {
    for (const [job, text] of shown) {
      const t = (doc.getState().texts ?? []).find((x) => x.id === text);
      if (!t) {
        shown.delete(job);
        continue;
      }
      const seen = get().jobsSeen[job];
      const all = await wholeLog(job);
      // (nothing read - none written yet, or none there to read: what it shows stays)
      if (all && all !== t.text) doc.amend((x) => ops.editText(x, text, all), { unsaved: true });
      if (seen && finished(seen.state)) shown.delete(job);
    }
  }

  /** The results of a step whose jobs have all ended, read back by its plugin and brought in - or what stopped them, or why they failed, or what went wrong bringing them in. */
  async function finishStep(id: number): Promise<void> {
    if (finishing.has(id)) return;
    finishing.add(id);
    try {
      const d = doc.getState();
      const step = stepOf(d, id);
      const run = step?.running;
      if (!step || !run) return;
      const by = byOf(step);
      const plugin = pluginById(by);
      const records = await Promise.all(run.jobs.map((j) => jobOf(j.id).catch((): Job | null => null)));
      // (the jobs this run ran, from the first starting to the last ending - not those taken up again: workflow/runTime)
      const took = runTook(records, run.jobs, run.at, Date.now());
      const ids = run.jobs.map((j) => j.id);
      // (the kind and options it ran as: the step's may have changed since)
      const kind = run.kind ?? step.kind;
      // (and, of several jobs, how each ended: said of each in its log's chooser, the workspace reopened)
      const as = { kind, options: run.options, ...(ids.length > 1 ? { states: records.map((r): JobState => r?.state ?? "gone") } : {}) };
      const close = () => doc.amend((x) => setRunning(x, id, undefined), { unsaved: true });

      // stopped - or every one gone without saying how it ended: nothing comes in. (Some gone - the computer restarted,
      // say - and others done: those done come in, the others said failed, as WORKFLOWS.md, When Meno closes, has it.)
      // (a job's folder without its record - whatever is in it, nothing Meno can say ran - is no job gone: it is
      //  output Meno cannot account for, below; adopted, it is read as one done)
      const unrecorded = records.map((r) => r?.state === "gone" && r.why === NO_RECORD);
      const lost = records.map((r, k) => (!r || r.state === "gone") && !unrecorded[k]);
      if (records.some((r) => r?.state === "stopped") || (run.jobs.length > 0 && lost.every(Boolean) && !unrecorded.some(Boolean))) {
        bringIn(id, [], "molecules", { at: run.at, ...STOPPED, said: `Stopped after ${clock(took)}`, input: run.input, took, jobs: ids, ...as });
        return close();
      }
      // (what each job gave, as one digest - its log and every file it wrote: kept with the run, and one taken up again
      //  checked by it)
      const digests = await Promise.all(run.jobs.map((j, k) => (!records[k] || lost[k] ? null : jobDigest(j.id).catch(() => null))));
      // (outputs Meno cannot account for - a job whose key is not the one it was asked for with, one taken up again
      //  whose files changed since they were read, or one it took up that this run did not start nor took up again -
      //  stop the step, naming them: nothing comes in)
      const unaccounted = run.jobs.flatMap((j, k) => {
        const r = records[k];
        if (!r || lost[k] || run.adopted?.[j.id] != null) return [];
        if (unrecorded[k]) return [{ id: j.id, why: "its folder has no record of how it ran" }];
        if (j.key && r.key !== j.key) return [{ id: j.id, why: "its key is not the one it was asked for with" }];
        if (j.reused && j.gave && digests[k] !== j.gave) return [{ id: j.id, why: "its files have changed since they were read" }];
        if (!j.reused && r.created < run.at - STARTED_BEFORE_MS) return [{ id: j.id, why: "made before this run began" }];
        return [];
      });
      if (unaccounted.length) {
        const said = `Output Meno cannot account for: ${unaccounted.map((u) => `${u.id} (${u.why})`).join("; ")}`;
        bringIn(id, [], "molecules", { at: run.at, ok: false, said, input: run.input, took, jobs: ids, unaccounted: unaccounted.map((u) => u.id), held: run, ...as });
        return close();
      }
      // (Render's: pictures, beside the step - no set)
      if (kind === "render") {
        // (what came in when it started; opened again, what comes in now, where it is still that)
        const snap = taken.get(id)?.at === run.at ? taken.get(id)!.entries : null;
        taken.delete(id);
        const came = snap ?? (inputKey(d, { ...step, options: run.options }, by) === run.input ? renderEntries(d, id) : []);
        await finishRender(id, run, records, by, plugin, came, { at: run.at, input: run.input, took, jobs: ids, ...as });
        return close();
      }
      // (what came in when it started, as it was taken then; opened again, what comes in now, where it is still what came in - its options aside, which may change as it runs)
      const snap = taken.get(id)?.at === run.at ? taken.get(id) : undefined;
      taken.delete(id);
      const input = snap ? null : inputOf(d, id);
      // (and on the answers it ran on, whatever was answered since)
      const same = !snap && inputKey(d, { ...step, kind, options: run.options, ...(run.asks ? { answers: run.asks.answers } : {}) }, by) === run.input;
      // (taken now as the run took them: a kind of two inputs, its pairs - workflow/programs `programEntries`)
      const now = !snap && same ? programEntries(d, id, kind, optionsOf(optionsFor(kind, by), run.options), run.asks?.answers, !!run.asks, !!run.added) : null;
      const entries: SetEntry[] = snap ? snap.entries : now && !("why" in now) ? now.entries : [];
      const holds = snap?.holds ?? (now && !("why" in now) ? now.holds : input?.holds);
      const total = run.jobs.reduce((n, j) => n + j.entries.length, 0) + (run.refused?.length ?? 0) + (run.passed?.length ?? 0);
      const worked: Worked[] = [];
      // (each entry it could not do, with why - a job that failed fails each entry it was for - counted, and kept
      //  for its Failed exit as it came in; one that came in changed while it ran, counted alone)
      const failures: Failure[] = [];
      const failedOnes: Worked[] = [];
      // (those that stopped and left where they got to, out of Failed: something to go on with - Runs again)
      let reached = 0;
      const fails = (these: readonly (SetEntry | undefined)[], kind: FailureKind, why: string) => {
        for (const e of these) {
          failures.push({ kind, why });
          if (e) failedOnes.push({ ...e, failed: { kind, why } });
        }
      };
      // (what a job gave for an entry: what it made - or as far as it came, where that is not done - or why not)
      const gave = (e: SetEntry, made: Worked | Worked[] | Failure) => {
        if (isFailure(made)) return fails([e], made.kind, made.why);
        // (each saying on itself what of its bonding changed, whatever program made it)
        for (const w of Array.isArray(made) ? made : [made]) (w.failed ? failedOnes : worked).push(bondsSaidOn(kind, e, w, rowsOf(e) ?? []));
        if (!Array.isArray(made) && made.failed) failures.push(made.failed);
      };
      // (those its plugin would not prepare a job for: refused, each with why - the others run;
      //  - and one the chemist's answer set aside, out of the same exit, said so and no failure)
      let aside = 0;
      for (const r of run.refused ?? []) {
        if (!r.aside) {
          fails([entries[r.entry]], r.kind, r.why);
          continue;
        }
        aside++;
        if (entries[r.entry]) failedOnes.push(withSaid(entries[r.entry], SET_ASIDE, r.why));
      }
      // (none where it ran no job: lone atoms alone, passed through)
      const client = plugin && run.jobs.length ? await pluginClient(plugin).catch(() => null) : null;
      // (the solvation its options ask for, as its manifest says its program says one: what each job gave held to it,
      //  whatever program ran it - workflow/programs `notAsAsked`)
      const asked = solvationAsked(plugin?.steps.find((s) => s.kind === kind)?.solvation, optionsOf(optionsFor(kind, by), run.options));
      // (the restraints wired in that each entry's run held - its atoms held where they stood said on what it made, and checked)
      const wiredNow = plugin ? restraintsWired(d, id, kind, plugin, entries) : null;
      const rowsOf = (e: SetEntry) => rowsWired(wiredNow && !("why" in wiredNow) ? wiredNow : null, entries.indexOf(e));
      // (inside a Repeat, the rows each entry was held with carried on with it, in their numbering: its next pass holds them again)
      const inRepeat = repeatHolding(doc.getState(), id) != null;
      const restrainedOf = (e: SetEntry): boolean | CarriedRows => {
        const rows = rowsOf(e);
        return inRepeat && rows?.length ? { rows, numbering: numberingOf(e) } : !!rows;
      };
      const heldOf = (e: SetEntry) => fixedAtoms(rowsOf(e) ?? []);
      // (the lone atoms it passed through as they came, in their order among the jobs': each before the results of the first
      //  job whose first entry came after it - an ensemble's job gives its entries' results together, wherever they came)
      const passing = [...(run.passed ?? [])].sort((a, b) => a - b);
      let passed = 0;
      const passOn = (before: number) => {
        while (passing.length && passing[0] < before) {
          const e = entries[passing.shift()!];
          if (e) {
            worked.push(passedAsLone(kind, e));
            passed++;
          } else fails([undefined], "failed", "What came into it changed while it ran");
        }
      };
      // (where each job's results begin among those worked: those of a job adopted marked so, below)
      const begins: { from: number; adopted?: number }[] = [];
      for (const [k, j] of run.jobs.entries()) {
        passOn(Math.min(...j.entries));
        begins.push({ from: worked.length, ...(run.adopted?.[j.id] != null ? { adopted: run.adopted[j.id] } : {}) });
        const mine = j.entries.map((i) => entries[i]);
        if (lost[k]) {
          fails(mine, "stopped", "It stopped without finishing");
          continue;
        }
        const record = records[k]!;
        if (!client || !plugin) {
          fails(mine, "not-started", absentSaid(by, nameKept(doc.getState().steps, by)));
          continue;
        }
        if (mine.some((e) => !e)) {
          fails(mine.map(() => undefined), "failed", "What came into it changed while it ran");
          continue;
        }
        // (stopped alone - Stop this job - its step going on: each of its entries failed, stopped, as the chemist asked)
        if (record.state === "failed" && record.why === STOPPED_ALONE) {
          fails(mine, "stopped", "Stopped by you");
          continue;
        }
        // (failed before its program could say: its runner's own words - "orca could not be started", say)
        if (record.state === "failed" && record.why) {
          fails(mine, "not-started", record.why);
          continue;
        }
        const log = await wholeLog(j.id);
        const files: Record<string, string> = {};
        let unread: string | undefined;
        // (what it wrote, ended well or not: a program may say why it failed in its output - Gaussian does)
        if (record.state === "done" || record.state === "failed") {
          const there = new Set(await jobFiles(j.id).catch(() => []));
          for (const name of j.reads) {
            if (!there.has(name)) continue;
            try {
              files[name] = await readJobFile(j.id, name);
            } catch (e) {
              unread ??= message(e);
            }
          }
        }
        // (one there that could not be read - past the size Meno reads, say - said so, not taken for one written empty)
        if (unread) {
          fails(mine, "failed", unread);
          continue;
        }
        let said;
        try {
          // (a folder with no record, adopted: read as one that ran to its end - the chemist took what it holds)
          said = readCollected(await client.collect(kind, mine.map((e) => pluginEntry(e, rowsOf(e))), holdAsked(j.options ?? run.options, plugin, kind, wiredNow && !("why" in wiredNow) ? wiredNow : null), files, log, unrecorded[k] ? "done" : record.state), mine.length);
        } catch (e) {
          // (its plugin refused what it was given, or what came back)
          fails(mine, "refused", message(e));
          continue;
        }
        if ("why" in said) {
          // (a run that stopped: where its plugin says to, what it wrote read for the geometry it reached alone - its entry
          //  out of Failed there, its way there as frames from where it came in, no energy of it a result; one whose
          //  writing holds no geometry, as it came in)
          for (const [i, r] of (said.partial ?? []).entries()) {
            const text = "log" in r ? log : files[r.file];
            const read = text ? await readWithReaders(r, text) : null;
            const at = read && typeof read !== "string" ? stoppedAt(kind, mine[i], read.output, read.readers, read.source) : null;
            if (at) {
              gave(mine[i], { ...at, failed: { kind: said.kind ?? "failed", why: said.why } });
              reached++;
            }
            else fails([mine[i]], said.kind ?? "failed", said.why);
          }
          if (!said.partial) fails(mine, said.kind ?? "failed", said.why);
          continue;
        }
        // (an output for Meno's readers: read as one opened is, and kept as it is)
        if ("read" in said) {
          for (const [i, r] of said.read.entries()) {
            const text = "log" in r ? log : files[r.file];
            const read = text ? await readWithReaders(r, text) : `It wrote no ${r.name}`;
            if (typeof read === "string") {
              fails([mine[i]], "failed", read);
              continue;
            }
            const unlike = notAsAsked(asked, read.output.solvation);
            if (unlike) {
              fails([mine[i]], unlike.kind, unlike.why);
              continue;
            }
            const made =
              kind === "conformers" ? conformersWorked(mine[i], read.output, read.readers, read.source) : workedOf(kind, mine[i], read.output, read.readers, read.source, heldOf(mine[i]), restrainedOf(mine[i]), exactRows(rowsOf(mine[i]) ?? []));
            if (isFailure(made)) {
              fails([mine[i]], made.kind, made.why);
              continue;
            }
            // (the wavefunction it wrote besides, where it did: kept with what was read, for a step that takes one)
            const wrote = r.wavefunction && files[r.wavefunction.file];
            const kept = wrote ? await rememberOutput(r.wavefunction!.name, wrote, r.wavefunction!.kind) : undefined;
            const withIt = (w: Worked): Worked => (kept && w.calc ? { ...w, calc: { ...w.calc, wavefunction: kept } } : w);
            gave(mine[i], Array.isArray(made) ? made.map(withIt) : withIt(made));
          }
          continue;
        }
        // (its log kept with the workspace, as an output it was read from)
        const { kind: _kind, ...source } = await rememberOutput(`${kindInfo(kind).name} ${k + 1}.log`, log, "");
        // (surfaces in cube files, which Meno reads itself: the molecule as it went, with them)
        if ("surfaces" in said) {
          const there = new Set(await jobFiles(j.id).catch(() => []));
          for (const [i, s] of said.surfaces.entries()) {
            const out = await surfacesRead(j.id, mine[i], s, there);
            if (typeof out === "string") {
              fails([mine[i]], "failed", out);
              continue;
            }
            gave(mine[i], workedOf(kind, mine[i], out, [`${plugin.id} ${client.version || plugin.version}`], log ? source : undefined, heldOf(mine[i]), restrainedOf(mine[i]), exactRows(rowsOf(mine[i]) ?? [])));
          }
          continue;
        }
        for (const [i, out] of said.entries()) {
          // (that entry alone failed, saying why)
          if (isFailure(out)) {
            fails([mine[i]], out.kind, out.why);
            continue;
          }
          const unlike = notAsAsked(asked, out.solvation);
          if (unlike) {
            fails([mine[i]], unlike.kind, unlike.why);
            continue;
          }
          // (by the version its worker said it runs, as a reader's is kept)
          const readers = [`${plugin.id} ${client.version || plugin.version}`];
          // (a search Meno tells how many to try: which of what it made stand, Meno's checks - lib/chem/metalHolds)
          const checks = plugin.roleTries.includes("conformers") ? entryChecks(mine[i]) : undefined;
          gave(mine[i], kind === "conformers" ? conformersWorked(mine[i], out, readers, log ? source : undefined, checks) : workedOf(kind, mine[i], out, readers, log ? source : undefined, heldOf(mine[i]), restrainedOf(mine[i]), exactRows(rowsOf(mine[i]) ?? [])));
        }
      }
      passOn(Infinity);
      // (what a job adopted gave says so in its calculation, wherever that is shown: never taken for checked)
      begins.forEach((b, k) => {
        if (b.adopted == null) return;
        for (let w = b.from; w < (begins[k + 1]?.from ?? worked.length); w++) {
          const c = worked[w].calc;
          if (c) worked[w] = { ...worked[w], calc: { ...c, adopted: b.adopted } };
        }
      });
      // (done where anything was: those it could not do go out of its Failed exit, counted by why, and what follows
      //  runs on what was done - failed only where nothing was, saying why in the program's own words)
      // (done where anything was - or where a run that stopped left the geometry it reached, for a run again to start
      //  from: a step after it starts there, never running this one again first)
      const ok = worked.length > 0 || reached > 0;
      // (a search says how many conformers it found, of how many compounds: those it found any of, as its set counts them)
      const searched = total - failures.length - aside;
      const found =
        kind === "conformers"
          ? `${clock(took)} \u00b7 ${worked.length} conformer${worked.length === 1 ? "" : "s"}${searched > 1 ? ` of ${searched} compounds` : ""}`
          : doneSaid(worked, total, took);
      // (reaction paths one of whose sides stopped before its end: kept, their ends where they stopped - said, their warnings with it)
      const stopped = worked.filter((w) => w.stopped).length;
      const warned = worked.filter((w) => w.calc?.warnings?.length && !w.stopped).length;
      // (those it started from a failed run's geometry - Runs again: said, as its start was no result)
      const restarted = entries.filter((e) => e?.failed).length;
      // (a path search's pairs that carried how a pair was made already - an earlier path's: replaced by this one's, said, never silently)
      const carried = kind === "path-search" ? entries.filter((e) => e.properties?.[PAIRED]).length - failedOnes.filter((e) => e.properties?.[PAIRED]).length : 0;
      // (jobs whose key ran to the end before: not run again, what they gave taken up again - said, counted)
      const again = run.jobs.filter((j) => j.reused).length;
      const took_up = run.adopted ? Object.keys(run.adopted).length : 0;
      // (the lone atoms passed through as they came, said in what they are: "one atom: its only conformer")
      const passedLine = passedSaid(kind, passed);
      // (one that came in and failed: its why alone, on one line; what Settings kept off said after, as it was)
      const said = `${
        !ok && failures.length && total === 1
          ? folded(failures[0].why)
          : [...(ok ? [found] : []), ...(passedLine ? [passedLine] : []), ...failuresLine(failures, total, !ok), ...asideSaid(aside), ...(stopped ? [stoppedSaid(stopped)] : []), ...(warned ? [`${warned} with warnings`] : []), ...(restarted ? [`${restarted === total ? (total === 1 ? "started" : "each started") : `${restarted} started`} from a failed run's geometry`] : [])].join(" \u00b7 ")
      }${again ? ` \u00b7 ${again === run.jobs.length ? "Reused" : `${again} reused`}` : ""}${took_up ? ` \u00b7 ${took_up} adopted` : ""}${run.note && ok ? ` \u00b7 ${run.note}` : ""}${run.paired && ok ? ` \u00b7 ${run.paired}` : ""}${run.added ? ` \u00b7 ${run.added}` : ""}${carried > 0 ? ` \u00b7 the ${PAIRED} ${carried === 1 ? "a pair" : `${carried} pairs`} carried replaced` : ""}${run.over ? ` \u00b7 ${run.over}` : ""}${run.asks?.waits ? ` \u00b7 ${run.asks.waits} to answer` : ""}`;
      const keys = run.jobs.every((j) => j.key) ? { keys: run.jobs.map((j) => j.key!), gave: digests } : {};
      // (jobs adopted: taken as its result, with when - said, so that what came of them is never taken for checked)
      const adopted = run.adopted && Object.keys(run.adopted).length ? { adopted: run.adopted } : {};
      const gives = givesFor(kind, holds ?? "molecules");
      // (refused, and its run closed as any other)
      // (a compound some of whose conformers failed: what was done of it, and what failed, each a part of it)
      const split = gives ? splitByFailures(kind, gives, worked, failedOnes) : null;
      if (gives && split) bringIn(id, split.worked, gives, { at: run.at, ok, said, input: run.input, took, jobs: ids, ...keys, ...adopted, ...asideOf(aside, failedOnes.length), ...as }, split.failed, [], run.asks && { asked: run.asks.asked, answered: run.asks.answered ?? [], met: new Set(run.asks.met) }, by);
      else fail(id, ON_DRAWN, run.at, run.input);
      close();
    } catch (e) {
      // (whatever went wrong bringing its results in: said as how it ended, and its run closed - its jobs looked at no more, those waiting for it let go)
      const step = stepOf(doc.getState(), id);
      const run = step?.running;
      if (step && run) {
        // (where its results came in before it went wrong, they stay)
        if (step.ran?.at !== run.at) {
          const said = `Its results could not be brought in: ${message(e)}`;
          bringIn(id, [], "molecules", { at: run.at, ok: false, said, input: run.input, took: Date.now() - run.at, jobs: run.jobs.map((j) => j.id), kind: run.kind ?? step.kind, options: run.options });
        }
        doc.amend((x) => setRunning(x, id, undefined), { unsaved: true });
      }
    } finally {
      finishing.delete(id);
    }
  }

  /**
   * Surfaces a job wrote for an entry, read from its cube files by Meno's
   * own reader (lib/calc/cube): the entry's molecule as it went, with a list
   * of them - opened at once, its first shown - each its grid at the value
   * said, coloured by the other grid where it says so. Why not, where a file
   * is not there or not a cube.
   */
  async function surfacesRead(job: string, entry: SetEntry, s: ToSurfaces, there: ReadonlySet<string>): Promise<ReaderOutput | string> {
    const grid = async (file: string, iso?: number) => {
      if (!there.has(file)) throw new Error(`It wrote no ${file}`);
      const g = cubeGrid(file, await readJobFile(job, file), "grid:0");
      return iso != null ? { ...g, iso } : g;
    };
    try {
      const rows = [];
      for (const r of s.rows) {
        const surface = await grid(r.file, r.iso);
        const colour = r.colour ? { by: await grid(r.colour.file), from: r.colour.from, to: r.colour.to, ...(r.colour.label ? { label: r.colour.label } : {}) } : undefined;
        rows.push({ cells: [r.label], frame: 0, surface: colour ? { ...surface, signed: undefined } : surface, ...(colour ? { colour } : {}) });
      }
      return {
        schema: 1,
        atoms: entry.atoms.map((a) => a.el),
        frames: [[...entry.xyz]],
        results: [{ id: "surfaces", on: "list", group: s.name, label: s.name, columns: [{ label: "Surface" }], rows, shown: 0 }],
      };
    } catch (e) {
      return message(e);
    }
  }

  /** An output a job wrote, read by Meno's readers as one opened is (lib/calc/read) - every reader of its kind added, put together - and kept, by its kind, as what the molecules it gave were read from; why not, where nothing added reads it. */
  async function readWithReaders(r: ToRead, text: string): Promise<{ output: ReaderOutput; readers: string[]; source: CalcSource } | string> {
    const kind = anyKindById(r.kind);
    if (!kind) return `No plugin added reads ${r.name}`;
    const source = await rememberOutput(r.name, text, kind.id);
    try {
      const { output, readers } = await readOutput(r.name, text, kind, source.sha256);
      return { output, readers, source };
    } catch (e) {
      return message(e);
    }
  }

  /** The jobs of the steps that have any looked at: where each is; the logs shown, followed; the steps whose jobs have all ended, finished. */
  async function lookAtJobs(): Promise<void> {
    if (looking) return;
    looking = true;
    try {
      const runs = (doc.getState().steps ?? []).filter((s) => s.running);
      // (and those being asked for still, some of which may run already)
      const readying = Object.values(get().stepsReadying).flatMap((r) => r.jobs.map((id) => ({ id, at: r.since })));
      if (!runs.length && !readying.length) return;
      let all: Job[];
      try {
        all = await listJobs();
      } catch {
        return;
      }
      const byId = new Map(all.map((j) => [j.id, j]));
      const places = new Map(all.filter((j) => j.state === "waiting").sort((a, b) => a.created - b.created).map((j, i) => [j.id, i + 1]));
      const seen: Record<string, JobSeen> = {};
      for (const jobs of [readying, ...runs.map((s) => s.running!.jobs.map((j) => ({ id: j.id, at: s.running!.at })))]) {
        for (const j of jobs) {
          const job = byId.get(j.id);
          if (!job) {
            seen[j.id] = { state: "gone", created: j.at };
            continue;
          }
          const place = places.get(j.id) ?? 0;
          const { line, progress } = job.state === "running" ? await lastLine(j.id) : {};
          seen[j.id] = {
            state: job.state,
            created: job.created,
            ...(job.started != null ? { started: job.started } : {}),
            ...(job.ended != null ? { ended: job.ended } : {}),
            ...(place > 0 ? { place } : {}),
            ...(line ? { line } : {}),
            ...(progress ? { progress } : {}),
            ...(job.state === "running" && job.lastWritten != null ? { lastWritten: job.lastWritten } : {}),
          };
        }
      }
      set((prev) => ({ ...prev, jobsSeen: { ...prev.jobsSeen, ...seen } }));
      await followShown();
      for (const s of runs) if (s.running!.jobs.every((j) => finished(seen[j.id]?.state ?? "gone"))) await finishStep(s.id);
    } finally {
      looking = false;
      keep();
    }
  }

  return {
    ...noRuns(),
    runStep: (id: number) => onceKnown(() => runSteps([id])),
    runFrom: (id: number) => onceKnown(() => runSteps(heldByRepeats(doc.getState(), [id, ...stepsAfter(doc.getState(), id)]))),
    runAll: () => onceKnown(() => runSteps(allToRun(doc.getState()))),
    stopStep: (id: number) => {
      // (its turn in a Repeat's pass still to come: the Repeat's Stop, which begins no step after those running)
      const round = repeatHolding(doc.getState(), id);
      const own = stepOf(doc.getState(), id)?.running || get().menoWorking[id] || get().stepsReadying[id];
      if (round != null && !own && get().repeatPasses[round]?.left?.includes(id)) return get().stopStep(round);
      if (get().menoWorking[id]) menoStops.add(id);
      // (a Repeat: no next pass, its steps running finishing first - its tab says so at once)
      const pass = get().repeatPasses[id];
      if (pass) {
        menoStops.add(id);
        set((prev) => ({ ...prev, repeatPasses: { ...prev.repeatPasses, [id]: { ...pass, stopping: true } } }));
      }
      menoKills.get(id)?.();
      for (const j of stepOf(doc.getState(), id)?.running?.jobs ?? []) void stopJob(j.id).catch(() => {});
      void lookAtJobs();
    },
    /** One of a running step's jobs stopped alone (*Stop this job*): recorded failed, its entries said stopped - the step going on, bringing in what its other jobs gave. */
    stopJobAlone: (job: string) => {
      void stopJobAlone(job)
        .catch(() => {})
        .then(() => lookAtJobs());
    },
    /** The page gone, its tab closed: what Meno itself was working out for its steps is let go of, as by Stop - nobody is there to be given it - and a Repeat makes no pass after the one under way. The programs' jobs go on, or were stopped with it (ui/views/leaving). */
    leaveSteps: () => {
      pageGone = true;
      for (const id of Object.keys(get().menoWorking)) menoStops.add(Number(id));
      menoKills.forEach((kill) => kill());
    },
    stopAll: () => {
      for (const id of Object.keys(get().menoWorking)) menoStops.add(Number(id));
      for (const [id, pass] of Object.entries(get().repeatPasses)) {
        menoStops.add(Number(id));
        set((prev) => ({ ...prev, repeatPasses: { ...prev.repeatPasses, [id]: { ...pass, stopping: true } } }));
      }
      menoKills.forEach((kill) => kill());
      for (const s of doc.getState().steps ?? []) for (const j of s.running?.jobs ?? []) void stopJob(j.id).catch(() => {});
      void lookAtJobs();
    },
    keepRunOf: (id: number, index: number, keep: boolean) => {
      doc.edit(keep ? "keep run" : "stop keeping run", (x) => keptRun(x, id, index, keep));
    },
    showRun: (id: number, index: number) => {
      const shown = stepOf(doc.getState(), id)?.runs?.[index]?.results;
      whenDrawnKnown(shown ? recorded(shown) : [], () => {
        const was = new Set((doc.getState().molecules3d ?? []).map((m) => m.id));
        edit("show run", (x) => holdTurnSaid(showRun(x, id, index, w, (results, kind) => turnsFor(x, id, kind, results)), id, turnSaid));
        atTheirEnds(was);
        turnNew(was);
      });
    },
    showStepLog: async (id: number) => {
      const step = stepOf(doc.getState(), id);
      const jobs = step?.running?.jobs.map((j) => j.id) ?? step?.ran?.jobs ?? [];
      if (!step || !jobs.length) return;
      const name = kindInfo(step.kind).name;
      // (what the column shows as it is asked: a log come is shown by the store at once)
      const was = get();
      const showing = was.textsOpen && was.pdfShown == null ? was.textShown : null;
      // (one text for the step's log, whatever its jobs - several, a chooser of them in the column, the first shown: the maintainer, 2026-10-28)
      const several = jobs.length > 1;
      const open = (doc.getState().texts ?? []).find((t) => t.of && "step" in t.of && t.of.step === id && !t.at);
      let last: number;
      if (open) {
        last = open.id;
        // (a log of one of several jobs as it was named before - *Optimise log 1* - named as the step's log now)
        if (open.name !== `${name} log`) doc.amend((x) => ({ ...x, texts: (x.texts ?? []).map((t) => (t.id === open.id ? { ...t, name: `${name} log` } : t)) }));
        const of = open.of as { step: number; jobs?: string[]; job?: number };
        // (its jobs as they are now - run again since: the first shown; one job: its log as it is now)
        if (!several || JSON.stringify(of.jobs) !== JSON.stringify(jobs)) await showLogJob(open.id, jobs, 0);
      } else {
        const text = await wholeLog(jobs[0], step);
        const made = ops.addTexts(doc.getState(), [{ name: `${name} log`, text: text || "(Nothing yet)", of: { step: id, ...(several ? { jobs, job: 0 } : {}) } }]);
        if (made.last == null) return;
        last = made.doc !== doc.getState() ? lookedAt(made.doc.texts!.find((t) => t.id === made.last)!) : made.last;
        if (step.running) shown.set(jobs[0], last);
      }
      // (rising out of its step into the column, where the column is not showing it already)
      set({ textShown: last, textsOpen: true, pdfShown: null, setTableShown: null, conversationShown: null, stepListShown: false, ...(showing === last ? {} : { textFlight: { id: last, to: "column" as const, start: performance.now() } }) });
    },
    showStepLogJob: (text: number, k: number) => {
      const t = (doc.getState().texts ?? []).find((x) => x.id === text);
      const of = t?.of && "step" in t.of ? t.of : null;
      if (!of?.jobs || k < 0 || k >= of.jobs.length || k === (of.job ?? 0)) return Promise.resolve();
      return showLogJob(text, of.jobs, k);
    },
    showStepFiles: async (id: number) => {
      const step = stepOf(doc.getState(), id);
      const job = step?.running?.jobs[0]?.id ?? step?.ran?.jobs?.[0];
      if (!step || !job) return;
      const there = await jobFolder(job).catch(() => null);
      if (there) return void (await showFolderOf(there));
      // (its folder not on this computer - a workspace saved elsewhere: what the file kept of it written back out, and shown)
      const kept = recordOf(step, job);
      let work: string | null = null;
      // (each file not written back, and why: never one there already written over)
      const differs: string[] = [];
      const notHad: string[] = [...(kept?.left ?? []).map((l) => l.name)];
      for (const f of kept?.files ?? []) {
        const back = await jobFileBack(job, f, get().savedPath ?? null);
        if (!back) {
          notHad.push(f.name);
          continue;
        }
        work = back.work;
        if (back.differs) differs.push(f.name);
      }
      if (!work) throw new Error("Its files are not on this computer, and the workspace's file keeps none of them.");
      await showFolderOf(work);
      return showFilesSaid(differs, notHad);
    },
    lookAtJobs,
    /**
     * A job whose output Meno could not account for, adopted by the
     * chemist: taken as the step's result, recorded with when - its run
     * taken up again as it stood, every other job checked as before.
     */
    adoptJob: async (id: number, job: string) => {
      const step = stepOf(doc.getState(), id);
      const held = step?.ran?.held;
      if (!held || !step?.ran?.unaccounted?.includes(job)) return;
      doc.amend((x) => setRunning(x, id, { ...held, adopted: { ...(held.adopted ?? {}), [job]: Date.now() } }), { unsaved: true });
      await finishStep(id);
    },
    /** Whether a step's last run's jobs are kept still: not those taken away as the step went while they were being started. */
    jobsKept: (step: { ran?: StepRan }) => (step.ran?.jobs ?? []).some((j) => !forgotten.has(j)),
    /**
     * A step deleted: the jobs of its run stopped, and those waiting for its
     * run let go, as when it is stopped. No job's folder is taken away with
     * it: another step may have taken a job up again, and a copy of the
     * workspace saved elsewhere names the same jobs - their folders go when
     * finished jobs are cleared (Settings, *Calculations*, *Jobs*).
     */
    forgetJobs: (step: { id: number; running?: { jobs: StepJob[] }; ran?: StepRan; runs?: readonly StepRan[] }) => {
      // (not left to the next look at the jobs: where it was the only step running, there is none)
      const waiting = waiters.get(step.id) ?? [];
      waiters.delete(step.id);
      waiting.forEach((f) => f());
      for (const j of step.running?.jobs ?? []) if (!j.reused) void stopJob(j.id).catch(() => {});
      // (a Repeat going round: no next pass of what it held)
      if (get().repeatPasses[step.id]) menoStops.add(step.id);
    },
  };
}

export type StepRuns = ReturnType<typeof createStepRuns>;
