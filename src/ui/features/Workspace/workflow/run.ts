/**
 * A step run (docs/WORKFLOWS.md, *Running*), where Meno does it: first any
 * step before it that has not run or has changed, then it, on what comes
 * in - what it gave coming in as a result set to the right of it, or in
 * the one it made before, in place of what that held. One edit: an undo
 * takes the run's results away.
 */
import { byItself } from "../utils/superposition3d";
import { addMolecules3d, appendModel, moveMolecules3d, removeMolecules3d, removePictures, withoutAtoms, type WorkspaceDocument } from "../document";
import type { DrawnModel, DrawnRecord, ExitKept, Member, Model, Molecule3D, SeriesCore, StepRan, StepRunKept, Turn3D, WorkflowSet, WorkflowStep } from "../store/types";
import { boxOf } from "../chem/make3d";
import { levelOf } from "../../../../lib/calc/output";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { turnAfter, turnOver } from "../utils/align3d";
import { firstTurn } from "../utils/firstTurn";
import { energiesFrom, lowestKept } from "../utils/lowest";
import { movedBy, numberedApart } from "../utils/renumbered";
import { copiesOf } from "./copies";
import { countsAlike } from "./forms";
import { calcProperties, compoundLetter, drawnEntries, entryOfSet, holdsOf, numberShown, setMembers, setMolecules, setEntries, frameXyz, framesOf, keptOf, keptAlike, imaginaryOf, marksOf, unlikeMade, structureMember, recordNumber, drawingKey, placedRecord, structureIdAt, LARGE_SET, plainAmong, keptKnown, type DrawnEntry, type Frame, type SetEntry } from "./entries";
import { chipWide, hasChip } from "./selectionSet";
export { chipWide };
import { isHeld } from "./onPage";
import { allWiresInto, emptyAt, findSet, givesOf, inputKey, inputOf, landing, moleculesSeen, repeatHolding, resultOf, setsAside, sourcesInto, stateOf, stepOf, stepsBefore, tableInto, tableWired, type Flow, tablesJoined, wiresInto } from "./flow";
import { chartOfTable, chartSaid, type ChartValue } from "../../../../lib/chart";
import { diagramOf, diagramSaid, levelNamer, propertiesTyped, type DiagramValue, type RowCompound } from "../../../../lib/energyDiagram";
import { ONE_EXIT, comeTogether, exitsOf, inputsOf, kindInfo, modeRead, laterPortsNeed, MENO_DOES, ONE_INPUT, readsAsTable, RESTRAINTS_INPUT, severalInputs, takenBy, restHolds, type Holds3D, type SetHolds, type SetKind, type StepKind, type StepPort, type ValueKind } from "./kinds";
import { LANDING } from "./repeat";
import { MENO_ONLY, VALUE_KINDS } from "../../../../lib/plugins/steps";
import { byOf, doerName, inputsFor, MENO, stepValues, takesBy, takesNothingBy } from "./doers";
import { pluginById } from "../../../../lib/calc/catalog";
import { chipRows, HELD_LEAST_W, heldFrame } from "./heldView";
import { BETWEEN, SET_PAD, SET_TOP, CHIP, drawnShown, LEAST_W, PX, ROW_MOST, SUMMARY_PX } from "./look";
import { clearOf, columnWidth, frameAt, placeAgain, placeBelow, placeFor, roomMadeFor } from "./place";

export { frameAt, placeFor } from "./place";
export { LEAST_W, ROW_MOST } from "./look";
import { keptNames, takeFrames, type Which } from "./takeFrames";
import { DRAWN_AND_3D, notResults, PAIRED, pushTo, runMeno, runMenoDrawn, runMenoPair, type CalcLevel, type Outcome, type Outcome3D } from "./meno";
import { answeredOnes, answersRan, asks, askedKept, MAPS, SEVERAL, type LeftAsked } from "./asked";
import { CARRIER, UNSAID } from "./checkStructures";
import type { OptionValues } from "../../../../lib/options";
import { beside3dSaid, clear3dNamed } from "./beside3d";
import { ontoStructures } from "./ontoStructures";
import { measuredSet, modeOnAtomsSet, torsionsSet } from "./structureSteps";
import { addSet, CHART_SET, heldPut, holdChart, holdNumber, NUMBER_SET, holdCollection, holdTable, TABLE_SET, holdMembers, holdNothing, holdRest, holdTurned, moveSet, resizeSet, markMade, setRan, setForExit, withStepRuns } from "./model";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { countIn, drawnModel, heldByExit, keptByExit, resultsByExit, runHolds } from "./runGave";
import { placePictures } from "./renderStep";
import { recordsWithRoles } from "./schemeRoles";
import { notFinishedRows, structuresAsTable, structuresTableSeen } from "./structuresTable";
import { diagramNeeds } from "./diagramOptions";
import type { ConstitutionOf, NumberValue, Table } from "../../../../lib/table";
import { addedSet, numberOf } from "./addStep";

/**
 * What a run needs of the canvas: how far a molecule in 3D reaches on the
 * page about its middle - left, right, down and up - in any of its frames,
 * turned by `turn`, where it is; who does a step; and the time.
 */
export type RunWith = {
  extentOf: (m: Omit<Molecule3D, "id">, turn?: Turn3D) => Frame;
  byOf: (step: WorkflowStep) => string;
  now: number;
  /** How a step's results will be turned, where the caller knows (the store, by the views of what came in): their room in the set is made for them so turned. */
  turnsOf?: (doc: WorkspaceDocument, id: number, kind: StepKind, results: RunResults) => readonly (Turn3D | undefined)[] | undefined;
};

/** What each kind of set is called, where a step says what it takes. */
const SET_NAMES: Record<ValueKind, string> = { structures: "structures drawn", molecules: "molecules in 3D", conformers: "conformer sets", table: "a table", number: "a number" };

/** `doc` with the step `id` run - and first the steps before it that need it. */
export function runStep(doc: WorkspaceDocument, id: number, w: RunWith, depth = 0): WorkspaceDocument {
  const step = stepOf(doc, id);
  if (!step || depth > 200) return doc;
  // what comes in, made first where it has not been, or is out of date -
  // or where any step before it, however far back, is: what that gives
  // anew comes down to it
  const stale = (sid: number) => {
    const s = stepOf(doc, sid);
    return !!s && stateOf(doc, s, w.byOf(s)) !== "done";
  };
  // (into each of its inputs, where it has several)
  for (const wire of allWiresInto(doc, id)) {
    const before = findSet(doc, wire.from.set)?.made?.step;
    const prior = before != null ? stepOf(doc, before) : undefined;
    // (a Repeat's This pass is what the Repeat put there for this pass: never run from a step inside it - store `runRepeat`)
    if (prior && prior.kind !== "repeat" && [prior.id, ...stepsBefore(doc, prior.id)].some(stale)) doc = runStep(doc, prior.id, w, depth + 1);
  }

  const by = w.byOf(step);
  const input = inputOf(doc, id);
  const key = inputKey(doc, step, by);
  const as = { kind: step.kind, ...(step.options ? { options: step.options } : {}) };
  const fail = (said: string) => setRan(keepRun(doc, step, false), id, { at: w.now, ok: false, said, input: key, ...as });
  const why = whyNot(doc, step, by);
  if (why) return fail(why);
  // (a branch that gave nothing this time: ended at once, its exits empty, saying what came in empty)
  const none = emptyIn(doc, step, by);
  if (none) return ranEmpty(doc, id, none, key, w);
  if (by !== "meno" || !MENO_DOES.includes(step.kind)) return fail("Nothing added does this step");
  // (a Repeat runs its steps pass by pass - the store's `runRepeat` - never as one step of its own here)
  if (step.kind === "repeat") return fail("A Repeat runs pass by pass, with its steps: run it from the page");
  // (its options' values: its own, else Settings' for its kind, else each option's default - doers `stepValues`)
  const values = stepValues(step);
  // (a chart: a table's columns, one against the other)
  if (step.kind === "chart") return chartRun(doc, step, w, key);
  // (an energy diagram: molecules' energies as levels, joined as a table says)
  if (step.kind === "energy-diagram") return diagramRun(doc, step, w, key);
  // (two inputs, each a set's entries: Merge, Re-bond, Compare bonding - whyNot has seen each comes in, as each takes)
  if (PAIRED.includes(step.kind)) {
    const [p, q] = inputsOf(step.kind).map((port) => inputOf(doc, id, port.id)!);
    const entriesOf = (x: typeof p) => ({ entries: setEntries(x.molecules, x.holds as Holds3D), holds: x.holds as Holds3D });
    // (a question inside a Repeat would be asked anew in every pass)
    const asking = asks(step.kind, values);
    if (asking && repeatHolding(doc, id) != null) return fail(asksNotInRepeat(elseThanAsk(step.kind, values)));
    const out = runMenoPair(step.kind, entriesOf(p), entriesOf(q), values, asking ? { answers: step.answers } : undefined);
    return withAsked(doc, id, key, (input) => ranAs(doc, id, out, input, w), out.ok ? out.left : undefined);
  }
  // (torsion restraints: of what comes into Molecules - against what comes into Reference, where it is wired)
  if (step.kind === "torsion-restraints") {
    const [p, q] = ["molecules", "reference"].map((port) => inputOf(doc, id, port));
    if (!p) return fail("Nothing comes into Molecules");
    const of = (x: NonNullable<typeof p>) => setEntries(x.molecules, x.holds as Holds3D);
    const asking = asks(step.kind, values);
    if (asking && repeatHolding(doc, id) != null) return fail(asksNotInRepeat(elseThanAsk(step.kind, values)));
    const out = torsionsSet(of(p), q ? of(q) : null, p.holds as Holds3D, values, step.bound, asking ? { answers: step.answers } : undefined);
    return withAsked(doc, id, key, (input) => ranAs(doc, id, out, input, w), out.ok ? out.left : undefined);
  }
  // (structures drawn, each with what the 3D set wired in holds made of it, by its lasting id: workflow/ontoStructures)
  if (step.kind === "onto-structures") {
    const [into, results] = [inputOf(doc, id, "structures"), inputOf(doc, id, "results")];
    if (!into || !results) return fail(!into ? "Nothing comes into Structures" : "Nothing comes into 3D results");
    const o = values;
    return ranAs(doc, id, ontoStructures(inputEntries(doc.model, into), setEntries(results.molecules, results.holds as Holds3D), Number(o.temperature)), key, w);
  }
  // (a number from its options alone: nothing comes in)
  if (step.kind === "number") {
    const n = numberOf(values);
    if ("why" in n) return fail(n.why);
    return setRan(placeNumber(keepRun(doc, step), step, n), id, { at: w.now, ok: true, said: numberShown(n), input: key, ...as });
  }
  // (a sum on each entry of what comes into Molecules - and the number into Number, where one is wired)
  if (step.kind === "add") {
    const into = inputOf(doc, id, "in");
    if (!into) return fail("Nothing comes into Molecules");
    const numberSet = wiresInto(doc, id, "number")[0]?.from;
    const number = numberSet ? findSet(doc, numberSet.set)?.number : undefined;
    if (numberSet && !number) return fail("Number holds no number yet");
    const o = values;
    return ranAs(doc, id, addedSet(setEntries(into.molecules, into.holds as Holds3D), into.holds as Holds3D, o, number), key, w);
  }
  if (!input) return fail("Nothing comes into it");
  // (frames of molecules with frames: read from the molecules themselves - a set takes a path as its last frame alone)
  if (step.kind === "take-frames") {
    const o = values;
    return ranAs(doc, id, takeFrames(input.molecules, (o.which as Which) ?? "highest", Number(o.either), keptNames(String(o.keep ?? ""))), key, w);
  }
  // (Mode on atoms: its atoms typed, or from the table wired into Atoms)
  if (step.kind === "mode-on-atoms") {
    const o = values;
    const r = modeRead(o);
    if ("why" in r) return ranAs(doc, id, { ok: false, said: r.why }, key, w);
    const entries = setEntries(input.molecules, input.holds as Holds3D);
    const outcome = modeOnAtomsSet(entries, input.holds as Holds3D, { ...r, table: r.atoms ? undefined : tableInto(doc, id, "atoms"), which: o.which === "every" ? "every" : "made", rows: String(o.rows ?? "") });
    return ranAs(doc, id, r.atoms && wiresInto(doc, id, "atoms").length && outcome.ok ? { ...outcome, said: `${outcome.said} \u00b7 the table wired into Atoms not read: atoms typed` } : outcome, key, w);
  }
  // (Measure's atoms from a table wired into Atoms, where its card says so - and, typed, a table wired in said not read, never passed over unsaid;
  //  what comes in is molecules: it takes nothing else)
  if (step.kind === "measure") {
    const o = values;
    const entries = setEntries(input.molecules, input.holds as Holds3D);
    if (o.from === "table") return ranAs(doc, id, measuredSet(entries, input.holds as Holds3D, "", { table: tableInto(doc, id, "atoms"), rows: String(o.rows ?? "") }), key, w);
    const typed = measuredSet(entries, input.holds as Holds3D, String(o.measurements ?? ""));
    const unread = wiresInto(doc, id, "atoms").length && typed.ok ? { ...typed, said: `${typed.said} \u00b7 the table wired into Atoms not read: atoms typed` } : typed;
    return ranAs(doc, id, unread, key, w);
  }
  // (Duplicates on a set of structures drawn and molecules in 3D together: one comparison is not the other's - refused, never split unsaid)
  if (step.kind === "duplicates" && input.holds === "structures" && input.molecules.length) return ranAs(doc, id, { ok: false, said: DRAWN_AND_3D }, key, w);
  const outcome =
    input.holds === "structures"
      ? runMenoDrawn(step.kind, inputEntries(doc.model, input), values, doc.style)
      : runMeno(step.kind, setEntries(input.molecules, input.holds), input.holds, values, energiesBy(input.molecules), energyLevels(input.molecules));
  return ranAs(doc, id, outcome, key, w);
}

/** What a step inside a Repeat says that is set to ask (workflow/asked): `else_`, what to choose. */
export const asksNotInRepeat = (else_: string): string => `Inside a Repeat it cannot ask: choose ${else_}`;
/** That for a step with several options by which it asks, for each that does. */
export const elseThanAsk = (kind: StepKind, values: OptionValues): string => [...(asks(kind, values, SEVERAL) || asks(kind, values, UNSAID) ? ["Set aside"] : []), ...(asks(kind, values, CARRIER) ? ["Keep as drawn"] : []), ...(asks(kind, values, MAPS) ? ["First map or Every map"] : [])].join(", and ");

/** A step's run put in (`ran`, on the key it is given), with what it left waiting and its answers settled by the questions it met (workflow/asked `askedKept`); without `left`, a step that asked nothing, the run alone. */
export function withAsked(x: WorkspaceDocument, id: number, key: string, ran: (input: string) => WorkspaceDocument, left?: LeftAsked, by = "meno"): WorkspaceDocument {
  const was = stepOf(x, id);
  if (!left || !was) return ran(key);
  const kept = askedKept(ran(key), id, left);
  // (an answer dropped as this run ends is no change of what it ran on: its key is of the answers it leaves)
  const now = stepOf(kept, id)!;
  // (a question it left waiting answered while it ran, or one it had the answer of answered otherwise: not what it ran on, and so the step has changed)
  const on = (answers: WorkflowStep["answers"]) => inputKey(x, { ...was, answers: answersRan(answers, left) }, by);
  if (on(was.answers) !== key) return kept;
  const { on: _on, ...ranNow } = now.ran!;
  return setRan(kept, id, { ...ranNow, input: on(now.answers) });
}

/** Whether a step has been answered since its last run asked, or answered otherwise than that ran on, and nothing else of what it runs on has changed: run again, it takes up those answers, and those alone. */
export function answeredSince(doc: Flow, step: WorkflowStep, by: string): boolean {
  if (!step.ran?.ok) return false;
  const then = answersRan(step.answers, step.ran);
  return answeredOnes(step).some(({ question: { key }, answer }) => then?.[key]?.choice !== answer.choice) && asks(step.kind, stepValues(step, by)) && stateOf(doc, { ...step, answers: then }, by) === "done";
}

/**
 * `doc` with Meno's step `id` run, its outcome worked out already - in
 * turns, while the page went on (store `runMenoInTurns`) - on what came in
 * as `key` says: its results put in, or why not said. As it was where the
 * step has gone meanwhile; changed since, where what comes in has.
 */
export function ranAs(doc: WorkspaceDocument, id: number, outcome: Outcome, key: string, w: RunWith): WorkspaceDocument {
  const step = stepOf(doc, id);
  if (!step) return doc;
  const as = { kind: step.kind, ...(step.options ? { options: step.options } : {}) };
  if (!outcome.ok) return setRan(keepRun(doc, step, false), id, { at: w.now, ok: false, said: outcome.said, input: key, ...as });
  // (its room made for each molecule as it will be turned - as what it came from is, where it passed through: the caller's `turnsOf`)
  const turns = w.turnsOf?.(doc, id, step.kind, resultsOf(outcome, step.kind));
  const named = clear3dNamed(step, inputOf(doc, id)?.molecules ?? []);
  return setRan(withResults(keepRun(doc, step), step, outcome, w, turns), id, { at: w.now, ok: true, said: withWiresSaid(doc, step, outcome.said), ...(named ? { named } : {}), input: key, ...as });
}

/**
 * What a step that ran says, and of each of its inputs that several wires
 * come into and a set wired in gave nothing this time, how many (docs/WORKFLOWS.md,
 * *Several wires into one input*): "2 wires, 1 empty" - an empty set adds
 * nothing, and is never passed over unsaid. And of an input that structures
 * drawn come into, each molecule in 3D that came with them (./beside3d).
 */
export function withWiresSaid(doc: WorkspaceDocument, step: WorkflowStep, said: string): string {
  const ports = inputsFor(step.kind, byOf(step));
  const notes = ports.flatMap((port) => {
    const at = ports.length > 1 ? port.id : undefined;
    const sources = sourcesInto(doc, step.id, at);
    const input = sources.length ? inputOf(doc, step.id, at) : null;
    const beside = input?.holds === "structures" ? beside3dSaid(step, input.molecules) : null;
    const empty = sources.length < 2 ? 0 : sources.filter(({ wire }) => emptyAt(doc, wire.from)).length;
    return [...(empty ? [`${sources.length} wires, ${empty} empty`] : []), ...(beside ? [beside] : [])].map((note) => (at ? `${port.name}: ${note}` : note));
  });
  return notes.length ? `${said} \u00b7 ${notes.join(" \u00b7 ")}` : said;
}


/** Names in words: "Molecules", "Molecules and Reference", "First, Second and Third". */
const namesSaid = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * Where a step ends at once, nothing done, its exits empty (docs/WORKFLOWS.md,
 * *An empty set*): an input that holds entries is wired with a set a step
 * before it gave empty this time, having run ok - a branch that gave
 * nothing, such as a last round of restraints that held none. A Repeat is
 * asked of what comes into it alone, not of what the steps inside gave
 * back to it last time. What it says:
 * "Nothing came in"; of a step of several inputs, into which: "Nothing came
 * into Reference". None - the step runs, or fails, as ever - where no input
 * is so; where an empty one is a set no step gave, or one whose step has
 * not run ok; for Merge with the other input not empty, which takes
 * that one's entries (`runMenoPair`); and for *Pass the side with fewer*,
 * which says itself what passes of a side nothing came into, and fails
 * where nothing passes at all (structureSteps `fewerSideSet`).
 */
export function emptyIn(doc: WorkspaceDocument, step: WorkflowStep, by: string): string | null {
  const ports = inputsFor(step.kind, by);
  if (!ports.length) return null;
  const empty: string[] = [];
  let full = 0;
  const several = severalInputs(ports);
  for (const port of ports) {
    // (restraints, a table: no entries of their own to give)
    if (port.id === RESTRAINTS_INPUT.id) continue;
    // (what a Repeat's own frame gives back to it: what its last run left there, and nothing it begins with)
    if (step.kind === "repeat" && LANDING.some((id) => id === port.id)) continue;
    const at = ports.length > 1 ? port.id : undefined;
    const sources = sourcesInto(doc, step.id, at);
    const input = sources.length ? inputOf(doc, step.id, at) : null;
    // (not wired, or a table or a number: no entries of its own to give)
    if (!input) continue;
    if (input.molecules.length || input.structures.length || input.held?.length) {
      full++;
      continue;
    }
    // (every set wired in empty: each a step's, run ok this time - or a PDF's compounds' port, every row of it gone the other way)
    if (sources.some(({ set }) => (set.made ? stepOf(doc, set.made.step)?.ran?.ok !== true : !setsAside(set)))) return null;
    empty.push(port.name);
  }
  if (!empty.length || (step.kind === "merge" && full) || step.kind === "fewer-side") return null;
  return several ? `Nothing came into ${namesSaid(empty)}` : "Nothing came in";
}

/**
 * `doc` with step `id` ended at once on an empty input (`emptyIn`), saying
 * `said`: done, what it last did kept among its runs, and every one of its
 * exits' sets emptied of what an earlier run put in it - its molecules in
 * 3D, the atoms it put on the page, its pictures, and a chart, table,
 * number or molecules held in it - so that none stands under a step that
 * says nothing came in.
 */
export function ranEmpty(doc: WorkspaceDocument, id: number, said: string, key: string, w: RunWith): WorkspaceDocument {
  const step = stepOf(doc, id);
  if (!step) return doc;
  doc = keepRun(doc, step);
  for (const exit of exitsOf(step.kind)) {
    const set = resultOf(doc, id, exit.id);
    if (!set) continue;
    doc = removePictures(emptied(doc, set), setMembers(doc, set).pictures);
    doc = holdNothing(doc, set.id);
  }
  return setRan(doc, id, { at: w.now, ok: true, said, input: key, kind: step.kind, ...(step.options ? { options: step.options } : {}) });
}

/** The option a step of a page saved before restraints were wired in held its molecules' atoms fixed by ("Hold its restraints"). */
const HOLD_WAS = "hold";

/**
 * Why a step cannot run as things are, whoever does it: the step before it
 * failed this time; nothing comes into it; what does is not what it takes;
 * nothing added does it; what it comes to needs of its options (an Energy
 * diagram's reference: diagramOptions `diagramNeeds`). None, where it can.
 */
/** Whether what a set holds flows along a wire into a step - a set's kind, a table, a number - and not a chart or pictures, which none takes. */
const isValueKind = (h: SetHolds): h is ValueKind => (VALUE_KINDS as readonly string[]).includes(h);

/**
 * Why what several wires bring into one input - `port`, of a step of
 * several; its one, where none is named - is not one input's: sets of
 * different kinds, which one set's entries never are (molecules in 3D and
 * conformer sets come in together where it reads them as a table:
 * kinds `comeTogether`), or more than one number. None where it is, or
 * one wire or none comes in.
 */
function severalWhyNot(doc: WorkspaceDocument, step: number, kind: StepKind, port?: StepPort): string | null {
  // (an empty set adds nothing, of no kind)
  const sources = sourcesInto(doc, step, port?.id);
  if (sources.length < 2) return null;
  const gives = sources.map(({ wire }) => (emptyAt(doc, wire.from) ? null : givesOf(doc, wire.from)));
  if (gives.includes("number")) return `${port ? port.name : "It"} takes one number: ${sources.length} are wired into it`;
  const k = gives.findIndex((g) => g != null);
  const j = gives.findIndex((g) => g != null && !comeTogether(kind, port?.id ?? ONE_INPUT, g, gives[k]!));
  if (j < 0) return null;
  const [a, b] = [gives[k]!, gives[j]!];
  const words = (g: SetHolds) => (isValueKind(g) ? SET_NAMES[g] : g);
  return `${sources[k].name} holds ${words(a)} and ${sources[j].name} ${words(b)}: one input takes one kind`;
}

export function whyNot(doc: WorkspaceDocument, step: WorkflowStep, by: string): string | null {
  // (not on what a step before it gave on an earlier run: it failed this time - before any of its inputs; a Repeat's own steps inside,
  //  whose sets land on its Again and Done, are none before it: it runs them, and a failure of theirs mended runs again - flow `landing`;
  //  nor is the Repeat round it, which is what runs it)
  const holder = repeatHolding(doc, step.id);
  const failed = allWiresInto(doc, step.id).some((wire) => {
    if (landing(doc, wire)) return false;
    const before = findSet(doc, wire.from.set)?.made?.step;
    return before != null && before !== holder && stepOf(doc, before)?.ran?.ok === false;
  });
  if (failed) return "The step before it failed";
  // (a step that takes nothing in needs only someone to do it)
  if (takesNothingBy(step.kind, by)) return by ? null : "Nothing added does this step";
  // (a kind of several inputs: its first, which it cannot run without; the others, where wired, it takes as they are)
  const ports = inputsFor(step.kind, by);
  // (its first named where it takes another besides restraints)
  const first = severalInputs(ports) ? ports[0] : undefined;
  // (several wires into one input: sets of one kind, and one number alone)
  for (const port of ports) {
    const several = severalWhyNot(doc, step.id, step.kind, ports.length > 1 ? port : undefined);
    if (several) return several;
  }
  const input = inputOf(doc, step.id, first?.id);
  // (a table wired in - a set's, or molecules seen as one: no entries of its own to give)
  const holds = input?.holds ?? (tableWired(doc, step.id, first?.id) ? "table" : null);
  if (!holds) return first ? `Nothing comes into ${first.name}` : "Nothing comes into it";
  // (a set that came to mix conformer sets with other molecules after it was wired)
  const mixed =
    input?.holds === "molecules" && !readsAsTable(step.kind, first?.id ?? ONE_INPUT)
      ? sourcesInto(doc, step.id, first?.id).reduce<string | null>((why, { set }) => why ?? (set.made ? null : plainAmong(setMolecules(doc, set))), null)
      : null;
  if (mixed) return mixed;
  // (restraints wired into a step given structures drawn: they are held on molecules in 3D, each by its ID - none drawn has one)
  if (holds === "structures" && wiresInto(doc, step.id, RESTRAINTS_INPUT.id).length) return "Restraints are held on molecules in 3D: make the structures 3D first, then wire them in";
  if (first && !takenBy(first.takes, holds)) return `${first.name} takes ${first.takes.map((s) => SET_NAMES[s]).join(" or ")}`;
  if (!first && !takesBy(step.kind, by, holds)) return `Takes ${kindInfo(step.kind).takes.filter((s) => takesBy(step.kind, by, s)).map((s) => SET_NAMES[s]).join(" or ")}`;
  if (!by) return "Nothing added does this step";
  // (a plugin Meno knows of that fills no such kind - a step a workspace kept from before it stopped doing it: said so, before it is asked
  //  anything - and where the kind is Meno's own, what to do: add it again, as Meno's)
  const plugin = by !== MENO.id ? pluginById(by) : undefined;
  if (plugin && MENO_ONLY.includes(step.kind)) return `${kindInfo(step.kind).name} is Meno's own step: add it again`;
  if (plugin && !plugin.steps.some((d) => d.kind === step.kind)) return `${doerName(plugin)} does not do ${kindInfo(step.kind).name}`;
  // (a step of a page saved when it gave a set at an exit its kind no longer has - Torsion restraints' Trans already: said, never run
  //  with that set left standing as if it were still given)
  const gone = (doc.sets ?? []).find((b) => b.made?.step === step.id && !exitsOf(step.kind).some((x) => x.id === b.made!.exit));
  if (gone) return `It was saved giving a set it no longer gives${gone.name ? ` (${gone.name})` : ""}: delete that set${step.kind === "torsion-restraints" ? " - Compare torsions and a Filter split what is trans already" : ""}`;
  // (a step of a page saved when it held what its molecules carried, asked on its card: no longer so - what it holds is wired in, and
  //  it is never run now holding nothing unsaid)
  if (step.options?.[HOLD_WAS] === "fixed" && !wiresInto(doc, step.id, RESTRAINTS_INPUT.id).length)
    return ports.some((p) => p.id === RESTRAINTS_INPUT.id)
      ? "It was saved holding its atoms fixed (Hold its restraints): wire a Restraints table of them into Restraints"
      : `It was saved holding its atoms fixed (Hold its restraints), which ${kindInfo(step.kind).name} no longer does`;
  // (its later inputs: each it cannot run without wired, an optional one where wanted - two that go together, both or neither -
  //  and each wired one taking what comes into it; Merge's second of the kind its first is)
  const missing = laterPortsNeed(ports, (port) => wiresInto(doc, step.id, port).length > 0);
  if (missing) return missing;
  // (a wired one - optional or not - giving what it takes, by what its set gives, run or not yet: a wire that gives nothing it can use
  //  is never passed as if it were not there, nor as if it gave something)
  // (Merge's two of one kind: an empty set adds nothing, of no kind - a branch that gave nothing this time, as the way not taken after
  //  *Pass the side with fewer* is, is never set against the other as a kind: docs/WORKFLOWS.md, *An empty set*)
  const firstEmpty = step.kind === "merge" && sourcesInto(doc, step.id, first?.id).every(({ wire }) => emptyAt(doc, wire.from));
  for (const port of ports.slice(1)) {
    for (const wire of wiresInto(doc, step.id, port.id)) {
      const gives = givesOf(doc, wire.from);
      if (!gives) return `Nothing comes into ${port.name}`;
      if (!isValueKind(gives) || !takenBy(port.takes, gives)) return `${port.name} takes ${port.takes.map((s) => SET_NAMES[s]).join(" or ")}`;
      if (port.id === RESTRAINTS_INPUT.id && gives !== "table") return "Restraints takes a table of restraints, not molecules";
      if (step.kind === "merge" && gives !== holds && !firstEmpty && !emptyAt(doc, wire.from))
        return `${ports[0].name} holds ${SET_NAMES[holds]} and ${port.name} ${SET_NAMES[gives]}: Merge makes one set of two of one kind`;
    }
  }
  if (step.kind === "energy-diagram") return diagramNeeds(doc, step) ?? null;
  return null;
}

/**
 * `doc` with a Chart step run (docs/WORKFLOWS.md, *Charts*): what comes in
 * seen as a table (flow `tableInto`), the columns its options name - or its
 * first two of numbers - one against the other (lib/chart `chartOfTable`),
 * in its result set: made to the right of it, or the one it made before.
 * Why not, where it cannot be.
 */
function chartRun(doc: WorkspaceDocument, step: WorkflowStep, w: RunWith, key: string): WorkspaceDocument {
  const as = { kind: step.kind, ...(step.options ? { options: step.options } : {}) };
  const said = (ok: boolean, text: string) => ({ at: w.now, ok, said: text, input: key, ...as });
  // (structures drawn come in: seen as a table, a row each (structuresTable) - a point stands on its record's values as results: a row
  //  failed, or edited since its values were given, refuses the chart, each named, as molecules' do; one set aside is finished, and charted -
  //  several sets wired in, one after another, each's rows checked as it shows them)
  const wired = sourcesInto(doc, step.id).map(({ set }) => set);
  const drawnSets = !tableWired(doc, step.id) && wired.length && holdsOf(doc, wired[0]) === "structures" ? wired : [];
  const drawnTables = drawnSets.map((set) => setStructuresTable(doc, set));
  // (those it shows on the page first, then those it holds off it: these said to be, where named)
  const notFinished = drawnSets.reduce<string | null>((why, set, k) => why ?? notFinishedRows(drawnTables[k], setMembers(doc, set).structures.length), null);
  const drawn = drawnTables.length ? tablesJoined(drawnTables) : null;
  if (notFinished) return setRan(keepRun(doc, step), step.id, said(false, notFinished));
  const table = drawn ?? tableInto(doc, step.id);
  if (!table) return setRan(keepRun(doc, step), step.id, said(false, "Nothing comes into it"));
  // (molecules come in: a point stands on its entry's values as results - one that failed, by any kind, or whose marks did
  //  not read refuses the chart, each named, as an Energy diagram's levels do: never plotted as if it were one)
  const seen = moleculesSeen(doc, step.id);
  const bad = seen && notResults(seen.entries, (k) => compoundLetter(seen.entries[k].compound));
  if (bad) return setRan(keepRun(doc, step), step.id, said(false, bad));
  const o = step.options ?? {};
  const chart = chartOfTable(table, typeof o.x === "string" && o.x.trim() ? o.x.trim() : undefined, typeof o.y === "string" && o.y.trim() ? o.y.trim() : undefined);
  if ("why" in chart) return setRan(keepRun(doc, step), step.id, said(false, chart.why));
  // (and what of the set wired in did not read from its step's files - never charted round unsaid)
  const unread = wired.reduce((n, set) => n + (set.unread ?? 0), 0);
  const noun = wired.length && holdsOf(doc, wired[0]) === "structures" ? ["structure", "structures"] : ["molecule", "molecules"];
  const notRead = unread ? ` \u00b7 ${unread} ${unread === 1 ? `${noun[0]} could` : `${noun[1]} could`} not be read and ${unread === 1 ? "is" : "are"} not charted` : "";
  return setRan(placeChart(keepRun(doc, step), step, chart), step.id, said(true, withWiresSaid(doc, step, `${chartSaid(chart)}${notRead}`)));
}

/**
 * `doc` with an Energy diagram step run (docs/WORKFLOWS.md, *Energy
 * diagrams*): the molecules that come into its *Levels* seen as a table
 * (flow `tableInto`), each name a level at its lowest, relative to the one
 * its options name - joined as the table into *Connects* says,
 * or each to the next (lib/energyDiagram `diagramOf`) - in its result set.
 * Why not, where it cannot be.
 */
function diagramRun(doc: WorkspaceDocument, step: WorkflowStep, w: RunWith, key: string): WorkspaceDocument {
  const as = { kind: step.kind, ...(step.options ? { options: step.options } : {}) };
  const said = (ok: boolean, text: string) => ({ at: w.now, ok, said: text, input: key, ...as });
  const seen = moleculesSeen(doc, step.id, "levels");
  if (!seen) return setRan(keepRun(doc, step), step.id, said(false, "Nothing comes into Levels"));
  const levels = seen.table;
  // (a level stands on its entries' energies as results: one that failed, did not converge or whose marks did not read refuses it - never the lowest of the rest, which may not be its lowest)
  const o = step.options ?? {};
  const levelOf = levelNamer(levels, propertiesTyped(typeof o.levelsBy === "string" ? o.levelsBy : ""));
  const bad = notResults(seen.entries, (k) => levelOf(levels.rows[k]) || "A level");
  if (bad) return setRan(keepRun(doc, step), step.id, said(false, bad));
  const joined = wiresInto(doc, step.id, "connects").length > 0;
  const connects = joined ? tableWired(doc, step.id, "connects") : null;
  if (joined && !connects) return setRan(keepRun(doc, step), step.id, said(false, "Connects holds no table"));
  const text = (v: unknown) => (typeof v === "string" ? v : undefined);
  const d = diagramOf(
    levels,
    {
      ...(text(o.quantity) ? { quantity: text(o.quantity) } : {}),
      ...(text(o.reference) ? { reference: text(o.reference) } : {}),
      ...(text(o.levels) ? { levels: text(o.levels) } : {}),
      ...(text(o.levelsBy) ? { levelsBy: text(o.levelsBy) } : {}),
      ...(text(o.joinedBy) ? { joinedBy: text(o.joinedBy) } : {}),
      ...(text(o.conformers) ? { conformers: text(o.conformers) } : {}),
    },
    connects ?? undefined,
    rowCompounds(levels, seen.entries),
  );
  if ("why" in d) return setRan(keepRun(doc, step), step.id, said(false, d.why));
  // (each level with the imaginary frequencies of the entry it stands at: said, not judged)
  // (and each thin line, its own entry's: a saddle point's other conformers may differ in their count)
  const withFrequencies = {
    ...d,
    levels: d.levels.map((l) => ({
      ...l,
      lowest: { ...l.lowest, imaginary: imaginaryOf(seen.entries[l.lowest.row]) },
      ...(l.others ? { others: l.others.map((x) => ({ ...x, imaginary: imaginaryOf(seen.entries[x.row]) })) } : {}),
    })),
  };
  return setRan(placeChart(keepRun(doc, step), step, withFrequencies), step.id, said(true, withWiresSaid(doc, step, diagramSaid(d))));
}

/**
 * What each row of molecules seen as a table is, as an energy diagram's
 * level sums it (lib/energyDiagram `RowCompound`): its compound - its
 * constitution (the table's), and the charge and spin in use, given or as
 * its atoms say them (`entryOfSet`) - its atoms' elements, and its charge.
 */
function rowCompounds(table: Table, entries: readonly SetEntry[]): RowCompound[] {
  const at = table.columns.findIndex((c) => c.name === "constitution");
  return entries.map((e, k) => {
    const species = entryOfSet(e, String(k)).species;
    const charge = species?.charge ?? e.atoms.reduce((n, a) => n + (a.charge ?? 0), 0);
    return {
      key: `${String(table.rows[k][at])}|${charge}|${species?.multiplicity ?? ""}`,
      elements: e.atoms.map((a) => a.el),
      charge,
      ...(species ? { multiplicity: species.multiplicity } : {}),
    };
  });
}

/**
 * `doc` with an exit's set holding a value its step gave - a chart, a table,
 * a number (`hold`) - as large as such a set is made (`size`): the set that
 * exit made before, emptied of what it held, where it was, or one made now,
 * beside the step.
 */
function placeValue(doc: WorkspaceDocument, step: WorkflowStep, exit: string, holds: "chart" | "table" | "number", size: { w: number; h: number }, hold: (doc: WorkspaceDocument, id: number) => WorkspaceDocument): WorkspaceDocument {
  const madeBy = { step: step.id, exit, holds };
  const was = resultOf(doc, step.id, exit);
  // (what it held before - a frame of a step not run yet holds nothing - gone)
  if (was) doc = removeMolecules3d(doc, setMembers(doc, was).molecules);
  // (held off the page - its exit wired on: workflow/held - its frame as it was, drawn nowhere)
  if (was && isHeld(doc, was)) return hold(markMade(doc, was.id, madeBy), was.id);
  // (frames not run yet in the way of it, grown, where it was: pushed down just clear - workflow/place `roomMadeFor`)
  if (was) doc = roomMadeFor(doc, step, was, size.w, size.h);
  const frame = was ? placeAgain(doc, step, was, size.w, size.h) : placeFor(doc, step, exit, size.w, size.h);
  if (was) return hold(markMade(resizeSet(doc, was.id, frame), was.id, madeBy), was.id);
  const id = doc.nextWorkflowId ?? 1;
  return hold(markMade(addSet(doc, frame, madeBy), id, madeBy), id);
}

/** `doc` with a number a step gave in an exit's set, saying it is this step's (`By.step`). */
const placeNumber = (doc: WorkspaceDocument, step: WorkflowStep, number: NumberValue, exit = ONE_EXIT) =>
  placeValue(doc, step, exit, "number", NUMBER_SET, (d, id) => holdNumber(d, id, { ...number, by: { ...number.by, step: String(step.id) } }));
const placeChart = (doc: WorkspaceDocument, step: WorkflowStep, chart: ChartValue | DiagramValue, exit = ONE_EXIT) => placeValue(doc, step, exit, "chart", CHART_SET, (d, id) => holdChart(d, id, chart));
const placeTable = (doc: WorkspaceDocument, step: WorkflowStep, table: Table, exit: string) => placeValue(doc, step, exit, "table", TABLE_SET, (d, id) => holdTable(d, id, table));

/**
 * What the energies of molecules in 3D are, where a calculation worked them
 * out: its program and level (lib/calc `levelOf`), as the first that says them -
 * "RDKit · ETKDG v3, MMFF94", "xtb · GFN2-xTB · gas phase". None, where none says.
 */
export function energiesBy(molecules: readonly Pick<Molecule3D, "calc" | "energies">[]): string | undefined {
  const c = molecules.find((m) => m.energies?.length && (m.calc?.program || m.calc?.method))?.calc;
  if (!c) return undefined;
  return [c.program, levelOf(c)].filter(Boolean).join(" \u00b7 ");
}

/** Each molecule's energies' program and level, by its id, where its calculation said either: how Duplicates tells energies of two levels apart across molecules. */
export function energyLevels(molecules: readonly Pick<Molecule3D, "id" | "calc">[]): Map<number, CalcLevel> {
  return new Map(
    molecules.flatMap((m) => {
      const c = m.calc;
      return c && (c.program || levelOf(c)) ? [[m.id, { program: c.program, method: c.method, basis: c.basis, solvation: c.solvation }] as const] : [];
    }),
  );
}

/** What a run gave, exit by exit: the molecules its first exit holds, those its second holds - what it set aside - and what kind of set they make; with how many of each did not read from a file. */
export type RunResults = NonNullable<StepRunKept["results"]>;

/** The structures drawn that come into a step (flow `inputOf`), as its entries, in order: those on the page as they are drawn now, then those a result set holds off the page, as it holds them - each with its record. */
export function inputEntries(model: Model, input: { structures: readonly (readonly number[])[]; records?: readonly (DrawnRecord | undefined)[]; held?: readonly DrawnModel[] }): DrawnEntry[] {
  const shown = drawnEntries(model, input.structures, input.records);
  return [...shown, ...(input.held ?? []).map(({ record, ...drawn }, k) => ({ place: shown.length + k, drawn, ...(record ? { record } : {}) }))];
}

/** Every structure drawn a set holds, as a step after it takes them (`inputEntries`): those on the page, then those it holds off it. */
export function setStructures(doc: Pick<WorkspaceDocument, "model" | "molecules3d" | "pictures"> & Partial<Pick<WorkspaceDocument, "arrows" | "pluses">>, set: WorkflowSet): DrawnEntry[] {
  const { structures, records } = set.members ? setMembers(doc, set) : { structures: [], records: [] };
  return inputEntries(doc.model, { structures, records: recordsWithRoles(doc, set, structures, records), ...(set.drawnCollection ? { held: set.drawnCollection } : {}) });
}

/** A set of structures drawn as a table (structuresTable): every structure it holds (`setStructures`), each row's id the set's and its place. */
export function setStructuresTable(doc: Pick<WorkspaceDocument, "model" | "molecules3d" | "pictures"> & Partial<Pick<WorkspaceDocument, "arrows" | "pluses">>, set: WorkflowSet, constitutionOf?: ConstitutionOf): Table {
  return tableOf(setStructures(doc, set), set, constitutionOf);
}
const tableOf = (entries: readonly DrawnEntry[], set: WorkflowSet, constitutionOf?: ConstitutionOf): Table => structuresAsTable(entries, (k) => `structure:${set.id}#${k}`, constitutionOf);

/** A set's table as the column shows it (structuresTable `structuresTableSeen`): a structure's state told where a step gave the set, or the record says one. */
export function setStructuresSeen(doc: Parameters<typeof setStructures>[0], set: WorkflowSet, constitutionOf?: ConstitutionOf): Table {
  const entries = setStructures(doc, set);
  return structuresTableSeen(tableOf(entries, set, constitutionOf), (k) => !!set.made || entries[k].record?.status != null);
}

/** What a step's result sets hold now, every one of its exits', as a run kept keeps it (runGave `heldByExit`); none, where they hold nothing it made. */
export const resultsNow = (doc: WorkspaceDocument, step: WorkflowStep, was?: PassesOver): RunResults | undefined => resultsByExit(step.kind, heldByExit(doc, step, was));

/** What some of a step's exits held before its run wrote over them - a Repeat's *This pass*, which each pass fills anew - by exit. */
type PassesOver = Readonly<Record<string, ExitKept | undefined>>;

/**
 * `doc` with what a step last did kept among its earlier runs, its results
 * with it - as a new run is about to take its place (docs/WORKFLOWS.md,
 * *Earlier runs*): the run before this one is kept in full, and so is every
 * run the chemist keeps (`keep`); the others are dropped (`dropsOnRun`),
 * as the step's menu said before it ran - but only where the new run
 * starts (`starts`): one refused before it began drops nothing, what the
 * step last did kept with the rest. One that did nothing is not kept
 * itself, and then none is dropped - but what the chemist changed in the
 * results since the run that gave them is (`changedSince`). Nor is one that
 * brought nothing in (`nothing`) kept with what stands in the sets: the run
 * that gave that (`standing`) stays beside it, with what was changed since.
 * `was`: what exits the run has written over already held before it.
 */
export function keepRun(doc: WorkspaceDocument, step: WorkflowStep, starts = true, was?: PassesOver): WorkspaceDocument {
  const last = didAnything(step.ran) ? [lastRun(doc, step, step.ran, was)] : [];
  const changed = starts && gaveNone(step.ran) ? changedSince(doc, step, was) : undefined;
  if (!last.length && !changed) return doc;
  const drops = new Set(starts ? dropsOnRun(step) : []);
  return withStepRuns(doc, step.id, [...last, ...(changed ? [changed] : []), ...(step.runs ?? []).filter((r) => !drops.has(r))]);
}

/** Whether a run did anything there is to keep: one refused before it began did not. */
const didAnything = (ran: StepRan | undefined): ran is StepRan => !!ran && (ran.ok || ran.took != null);

/** Whether what a step's sets hold is none of what it last did: it did nothing (`didAnything`), or brought nothing in. */
const gaveNone = (ran: StepRan | undefined): boolean => !didAnything(ran) || !!ran.nothing;

/** The one of a step's earlier runs whose results its sets hold still, where what it last did gave none (`gaveNone`): the last before it that brought anything in, whatever ran and was stopped between. */
export const standing = (step: Pick<WorkflowStep, "runs">): StepRunKept | undefined => step.runs?.find((r) => !r.nothing);

/** What a step last did (`ran`) as an earlier run is kept: its kind and options then, and what its result sets hold now - none, where it brought nothing in. */
function lastRun(doc: WorkspaceDocument, step: WorkflowStep, ran: StepRan, was?: PassesOver): StepRunKept {
  // (its sets hold what the run gave: by the exits of the kind it ran as, the step made another kind since)
  const kind = ran.kind ?? step.kind;
  const results = ran.nothing ? undefined : resultsNow(doc, { ...step, kind }, was);
  return { ...ran, kind, ...((ran.options ?? step.options) ? { options: ran.options ?? step.options } : {}), ...(results ? { results } : {}) };
}

/** What a run's line says besides, where the chemist changed what it gave before another took its place. */
const CHANGED = " \u00b7 changed since";

/**
 * What a step's result sets hold that none of its runs does, as a run of its
 * own - where what it last did gave none (`gaveNone`), or it was pasted and has not run
 * (docs/WORKFLOWS.md, *Copying*): its sets hold what the first of its runs that brought anything in
 * gave (`standing`), and what the chemist changed there is on the page alone. That run
 * again, saying so, with what the sets hold now - and, of an exit whose set
 * was pasted holding nothing, what it gave then. None where nothing would be
 * lost with the sets.
 */
function changedSince(doc: WorkspaceDocument, step: WorkflowStep, was?: PassesOver): StepRunKept | undefined {
  const of = standing(step);
  // (by the exits of the kind that run was of, as `lastRun`)
  const kind = of?.kind ?? step.kind;
  const now = heldByExit(doc, { ...step, kind }, was);
  if (!of || !now.some(([, k]) => countIn(k)) || step.runs!.some((r) => runHolds(r, kind, now))) return undefined;
  const held = new Map(now);
  const had = new Map(keptByExit(kind, of.results));
  const results = resultsByExit(kind, exitsOf(kind).flatMap(({ id }) => {
    // (a set opened from a file that did not keep it holds what that run gave, and shows none of it)
    const kept = (resultOf(doc, step.id, id)?.notKept ? had.get(id) : undefined) ?? held.get(id) ?? had.get(id);
    return kept ? [[id, kept] as const] : [];
  }));
  // (a run whose results its file did not have: they may be what it gave, and nothing says they were changed)
  return { ...of, said: !of.results || of.said.endsWith(CHANGED) ? of.said : `${of.said}${CHANGED}`, ...(results ? { results } : {}) };
}

/**
 * A step's runs as a copy of it carries them (docs/WORKFLOWS.md, *Copying*): what it last did, with what that gave - and what was changed
 * in what stands in its sets, where that is none of it (`changedSince`) - first among those it keeps from before: every one of them,
 * whether the chemist keeps it or not. A copy of a step has not run, and can show each again. `was`: what exits a run under way has
 * written over held before it - a Repeat copied as it goes round.
 */
export const runsCarried = (doc: WorkspaceDocument, step: WorkflowStep, was?: PassesOver): StepRunKept[] => [
  ...(didAnything(step.ran) ? [lastRun(doc, step, step.ran, was)] : []),
  ...[gaveNone(step.ran) ? changedSince(doc, step, was) : undefined].flatMap((r) => r ?? []),
  ...(step.runs ?? []),
];

/** `doc` with a step's run kept, or no longer (`keep`): what it last did at -1, an earlier run by its place among them. */
export function keptRun(doc: WorkspaceDocument, id: number, index: number, keep: boolean): WorkspaceDocument {
  const step = stepOf(doc, id);
  const set = <R extends { keep?: true }>({ keep: _k, ...r }: R) => (keep ? { ...r, keep: true as const } : r);
  if (!step) return doc;
  if (index < 0) return step.ran ? setRan(doc, id, set(step.ran)) : doc;
  const runs = step.runs ?? [];
  return index < runs.length ? withStepRuns(doc, id, runs.map((r, i) => (i === index ? (set(r) as StepRunKept) : r))) : doc;
}

/** The earlier runs a step drops as it runs again (`keepRun`): those it does not keep - none, where what it last did is not kept in their place; and never the one whose results its sets hold still (`standing`). */
export function dropsOnRun(step: WorkflowStep): StepRunKept[] {
  if (!didAnything(step.ran)) return [];
  const stands = step.ran.nothing ? standing(step) : undefined;
  return (step.runs ?? []).filter((r) => !r.keep && r !== stands);
}

/**
 * `doc` with an earlier run of a step shown again: its results in the
 * step's result set and it as what the step last did - and what the step
 * showed till then kept among its runs in its place, with what the chemist
 * changed in it: of a step pasted, too, which has not run, and of one
 * whose last run brought nothing in (`changedSince`). A run that brought
 * nothing in has nothing to put there: what stands stays, and its card says
 * whose it is (earlierRuns `resultsFrom`). Nor has one whose results its file
 * did not have - a chart's, saved before a run kept one: shown the same way,
 * so that its words are not taken for those of what stands.
 */
export function showRun(
  doc: WorkspaceDocument,
  id: number,
  index: number,
  w: Pick<RunWith, "extentOf">,
  lay?: (results: RunResults, kind: StepKind) => (Turn3D | undefined)[] | undefined,
): WorkspaceDocument {
  const step = stepOf(doc, id);
  const shown = step?.runs?.[index];
  if (!step || !shown) return doc;
  const { results, ...ran } = shown;
  const others = step.runs!.filter((_, i) => i !== index);
  const changed = !step.ran || step.ran.nothing ? changedSince(doc, step) : undefined;
  doc = withStepRuns(doc, id, [...(step.ran ? [lastRun(doc, step, step.ran)] : []), ...(changed ? [changed] : []), ...others]);
  if (results) doc = placeResults(doc, stepOf(doc, id)!, results, w, lay?.(results, ran.kind ?? step.kind));
  return setRan(doc, id, results || ran.nothing || !didAnything(ran) ? ran : { ...ran, nothing: true });
}

/** A frame `w` wide and `h` tall, its top left at (x, y). */

/**
 * How wide a result set of many molecules is laid out against how tall:
 * about a window's, 3 : 2, so that fitted to the view it reads as a grid -
 * not as a column one molecule wide.
 */
export const SET_ASPECT = 3 / 2;

/** How wide a result set's rows go: `ROW_MOST`, or - for many molecules - as wide as their room, laid out `SET_ASPECT` wide to tall, takes. */
export function rowMost(rooms: readonly (Frame & { chip: number })[]): number {
  let area = 0;
  for (const r of rooms) area += (r.x1 - r.x0 + BETWEEN) * (r.y1 - r.y0 + r.chip + BETWEEN);
  return Math.max(ROW_MOST, Math.sqrt(area * SET_ASPECT));
}
/** The room a numbered structure's number takes under it (Workflow2D `numbered`): half a bond, and a line of 16 px. */
export const NUMBER_ROOM = NOMINAL_BOND_LENGTH / 2 + 16 * PX;

/** How many of a large result set's molecules are measured to size its frame (`heldFrame`): a run of thousands is not measured through, each. */
export const HELD_SIZED = 500;

/** A large result set's structures drawn: a frame as wide and as tall as the count it says takes. */
export const SUMMARY_W = SUMMARY_PX.w * PX + 2 * SET_PAD;
export const SUMMARY_H = SET_TOP + SUMMARY_PX.h * PX + SET_PAD;

/**
 * What a step gave as an entry, where a program worked it out: besides its
 * geometry and energy, the path that led to it - an optimisation's
 * geometries before it, each with its energy - and what the calculation
 * says of it (lib/calc).
 */
export type Worked = SetEntry & {
  path?: number[][];
  pathEnergies?: number[];
  /** The path's frames after it, where it is a point the path goes on past - the highest a path search refined - and their energies: its entry is then that point, not the path's last. */
  after?: number[][];
  afterEnergies?: number[];
  /**
   * A reaction path one of whose sides stopped before its end, in its program's words: kept whole, its ends where it stopped, for the
   * steps after it - their ends' optimisation and the bonding checks - to decide what they are (as ConfoTS does). Said on the step's line.
   */
  stopped?: string;
  /** Its share of its compound, where the program that found it worked one out (a conformer search's populations). */
  share?: number;
};

/** What a molecule made in 3D for a step keeps besides its atoms, bonds and places (entries `keptOf`). */
export { keptOf };

/**
 * What a step of `kind` gave, as its exits' sets are to hold it: its
 * molecules in 3D, those it set aside - made into the kind of set its
 * second exit holds (Choose one's, the conformers not chosen, a conformer
 * set still) - and what kind of set the first make.
 */
export function resultsOf(outcome: Extract<Outcome, { ok: true }>, kind: StepKind): RunResults {
  // (structures drawn, each as the step gave it: what it set aside too, in its second exit's set)
  if (outcome.holds === "structures") return { molecules: [], rest: [], holds: "structures", drawn: { made: outcome.kept.map(drawnModel), rest: outcome.aside.map(drawnModel), ...(outcome.core ? { core: outcome.core } : {}) } };
  // (what it set aside is molecules as what it kept is: its second exit's set holds them, in plain view)
  // (of molecules in 3D, molecules in 3D: no kind's second exit gives structures drawn of them)
  const asideHolds = (restHolds(kind, outcome.holds) ?? outcome.holds) as Holds3D;
  const rest = outcome.aside.length ? moleculesOf({ ...outcome, holds: asideHolds, kept: outcome.aside, shares: undefined }) : [];
  // (structures drawn it could not make in 3D - Conformers' - in its aside exit's set as they came: there to be followed, and wired on)
  const asideDrawn = "asideDrawn" in outcome && outcome.asideDrawn?.length ? { drawn: { made: [], rest: outcome.asideDrawn.map(drawnModel) } } : {};
  return { molecules: moleculesOf(outcome, kind === "conformers"), rest, holds: outcome.holds, ...asideDrawn, ...(outcome.tables ? { more: Object.fromEntries(Object.entries(outcome.tables).map(([exit, table]) => [exit, { holds: "table" as const, table }])) } : {}) };
}

/** `doc` with what a step gave as the entries of its result set: made to the right of it, or the one it made before, emptied of what it held - each molecule given room as `turns` turns it. */
export function withResults(
  doc: WorkspaceDocument,
  step: WorkflowStep,
  outcome: Extract<Outcome, { ok: true }>,
  w: Pick<RunWith, "extentOf">,
  turns?: readonly (Turn3D | undefined)[],
): WorkspaceDocument {
  return placeResults(doc, step, resultsOf(outcome, step.kind), w, turns);
}

/** The kinds of step whose results are what came in, worked out: each laid over what it was worked out from as it is put down (`laidOver`). */
export const LAID_OVER: readonly StepKind[] = ["optimise", "minimise", "energy", "frequencies", "nci"];

/**
 * How each molecule a step gave is first turned, where it is what came in
 * worked out (docs/WORKFLOWS.md, *Results*): as what it was worked out from
 * lies - its geometry as it is shown, its last frame, laid best over that of
 * the entry of the same atoms nearest to it (Horn's quaternion,
 * utils/align3d), and turned as that entry's molecule is (`turnOf`). A
 * program may give a molecule turned and moved - Gaussian, in its standard
 * orientation - and it is seen as it went. Unset, where no entry has its
 * atoms.
 */
export function laidOver(
  molecules: readonly Pick<Molecule3D, "atoms" | "frames">[],
  entries: readonly SetEntry[],
  turnOf: (e: SetEntry) => Turn3D | undefined,
): (Turn3D | undefined)[] {
  return molecules.map((m) => {
    const xyz = frameXyz(m, framesOf(m) - 1);
    let best: SetEntry | undefined;
    let least = Infinity;
    for (const e of entries) {
      if (e.atoms.length !== m.atoms.length || e.atoms.some((a, i) => a.el !== m.atoms[i].el)) continue;
      const d = rmsd(xyz, e.xyz);
      if (d < least) {
        least = d;
        best = e;
      }
    }
    if (!best) return undefined;
    const fit = turnOver(xyz, best.xyz);
    const turn = turnOf(best);
    return turn ? turnAfter(turn, fit) : fit;
  });
}

/**
 * How a molecule a step gave is first seen where nothing it came from says how - one a step made, or moved with no entry
 * of its atoms to lay it over (docs/WORKFLOWS.md, *Results*): by the one rule for every molecule in 3D, the one *Reset
 * turn* gives back (utils/firstTurn): one tied to a drawing as its drawing lies, any other along its principal axes in
 * the frame it is first shown at. Only the view is turned; its coordinates are as the step gave them.
 */
export const firstSeen = (m: Parameters<typeof firstTurn>[0]): Turn3D | undefined => firstTurn(m);

/** How a molecule a step gives again is turned on the page, turned by hand or not, and unturned too (`asItStood`). */
type Stood = { turn: Turn3D | undefined };

/**
 * Of each of the `molecules` step `id` gives, the one its sets on the page hold already with its atoms where they are, as that is turned
 * now (`turnOf`) - none where it is new, or its geometry another: a molecule nothing that came in says the turn of keeps the one it has
 * as its step runs again (docs/WORKFLOWS.md, *Results*).
 */
export function asItStood(
  doc: Pick<WorkspaceDocument, "molecules3d" | "sets">,
  id: number,
  molecules: readonly Pick<Molecule3D, "atoms" | "frames">[],
  turnOf: (molecule: number) => Turn3D | undefined,
): (Stood | undefined)[] {
  const onPage = new Map((doc.molecules3d ?? []).map((m) => [m.id, m]));
  const there = (doc.sets ?? []).flatMap((set) =>
    set.made?.step !== id ? [] : (set.members ?? []).flatMap((x) => ("molecule" in x && onPage.has(x.molecule) ? [onPage.get(x.molecule)!] : [])),
  );
  if (!there.length) return [];
  const were = there.map((m) => ({ atoms: m.atoms, xyz: frameXyz(m, framesOf(m) - 1) }));
  return keptFrom(molecules, were).map((k) => (k < 0 ? undefined : { turn: turnOf(there[k].id) }));
}

/** Each of `molecules` turned as `turns` says (`laidOver`, `viewKept`), and where that says nothing, as it stands on the page (`asItStood`), or, new there, as it is first seen (`firstSeen`). */
export const seenAs = (molecules: readonly Parameters<typeof firstTurn>[0][], turns?: readonly (Turn3D | undefined)[], stood?: readonly (Stood | undefined)[]): (Turn3D | undefined)[] =>
  molecules.map((m, i) => turns?.[i] ?? (stood?.[i] ? stood[i].turn : firstSeen(m)));

/** How near, in angstroms, a result's atoms are to an entry's to be where they were: a step that passed it through, not one that moved it. */
const KEPT_AT = 1e-6;

/**
 * How each molecule a step gave is first turned, where the step passed it
 * through - a Filter's, a Tag's, a Rank's, a Repeat's *Out* - its atoms
 * where they were (docs/WORKFLOWS.md, *Results*): as the molecule it came
 * from is turned, so that what the chemist saw face-on one card before is
 * face-on in the next. Unset where no entry has its atoms where they are -
 * a molecule a step moved, or made: seen as it is first seen.
 */
export function viewKept(
  molecules: readonly Pick<Molecule3D, "atoms" | "frames">[],
  entries: readonly SetEntry[],
  turnOf: (e: SetEntry) => Turn3D | undefined,
): (Turn3D | undefined)[] {
  return keptFrom(molecules, entries).map((k) => (k < 0 ? undefined : turnOf(entries[k])));
}

/** `viewKept`, and each molecule no entry has the atoms of - one a step moved or made - as it stands on the page (`asItStood`), else as it is first seen (`firstSeen`); one passed through seen as its source is, turned or not. */
export function viewKeptOrFirst(
  molecules: readonly Parameters<typeof firstTurn>[0][],
  entries: readonly SetEntry[],
  turnOf: (e: SetEntry) => Turn3D | undefined,
  stood?: readonly (Stood | undefined)[],
): (Turn3D | undefined)[] {
  return keptFrom(molecules, entries).map((k, i) => (k >= 0 ? turnOf(entries[k]) : stood?.[i] ? stood[i].turn : firstSeen(molecules[i])));
}

/** Of each molecule, the place of the entry it was passed through from, its atoms where they were - -1, none (`viewKept`). */
function keptFrom(molecules: readonly Pick<Molecule3D, "atoms" | "frames">[], entries: readonly Pick<SetEntry, "atoms" | "xyz">[]): number[] {
  // (each entry taken once, in order: copies of one molecule, its atoms where the other's are, each turned as its own was - found in review)
  const taken = new Set<number>();
  // (one whose atoms a step put in another order - Atom map, As conformers - has them where they were too: told by the middle of them,
  //  the same whatever their order, and then atom by atom)
  const middles = new Map<ArrayLike<number>, number[]>();
  const middle = (at: ArrayLike<number>) => {
    const known = middles.get(at);
    if (known) return known;
    const sum = [0, 0, 0];
    for (let j = 0; j < at.length; j++) sum[j % 3] += (3 * at[j]) / at.length;
    middles.set(at, sum);
    return sum;
  };
  const reordered = (e: Pick<SetEntry, "atoms" | "xyz">, m: Pick<Molecule3D, "atoms">, xyz: ArrayLike<number>) => {
    if (e.atoms.length !== m.atoms.length || middle(e.xyz).some((v, j) => Math.abs(v - middle(xyz)[j]) > KEPT_AT)) return false;
    const left = new Set(e.atoms.keys());
    return m.atoms.every((a, j) => {
      const same = [...left].find((i) => e.atoms[i].el === a.el && [0, 1, 2].every((d) => Math.abs(e.xyz[3 * i + d] - xyz[3 * j + d]) <= KEPT_AT));
      return same != null && left.delete(same);
    });
  };
  return molecules.map((m) => {
    const xyz = frameXyz(m, framesOf(m) - 1);
    const asItIs = entries.findIndex((e, i) => !taken.has(i) && e.atoms.length === m.atoms.length && e.atoms.every((a, j) => a.el === m.atoms[j].el) && e.xyz.every((v, j) => Math.abs(v - xyz[j]) <= KEPT_AT));
    const k = asItIs >= 0 ? asItIs : entries.findIndex((e, i) => !taken.has(i) && reordered(e, m, xyz));
    if (k >= 0) taken.add(k);
    return k;
  });
}

/** What an exit held put back in its set: laid out with room for each molecule as it will be turned (`turns`). */
type Put = (doc: WorkspaceDocument, step: WorkflowStep, exit: string, kept: ExitKept, w: Pick<RunWith, "extentOf">, turns?: readonly (Turn3D | undefined)[]) => WorkspaceDocument;

const put3D: Put = (doc, step, exit, kept, w, turns) => ("molecules" in kept ? fillExit(doc, step, exit, kept.molecules, kept.holds, kept.unread, w, turns) : doc);
/** An exit's set as it stands, holding nothing any more of what `holds` says it holds. */
const putNothing = (doc: WorkspaceDocument, step: WorkflowStep, exit: string, holds: SetHolds): WorkspaceDocument => {
  const { doc: d, id } = setForExit(doc, step, exit);
  const set = findSet(d, id)!;
  return holdNothing(markMade(removePictures(emptied(d, set), setMembers(d, set).pictures), id, { step: step.id, exit, holds }), id);
};

/** How each kind of thing an exit gives is put in its set (runGave `READ` reads it back). */
const PUT: Record<SetHolds, Put> = {
  molecules: put3D,
  conformers: put3D,
  structures: (doc, step, exit, kept) => ("drawn" in kept ? fillDrawn(doc, step, exit, kept.drawn, kept.core, kept.unread) : doc),
  table: (doc, step, exit, kept) => ("table" in kept && kept.table ? placeTable(doc, step, kept.table, exit) : putNothing(doc, step, exit, "table")),
  number: (doc, step, exit, kept) => ("number" in kept && kept.number ? placeNumber(doc, step, kept.number, exit) : putNothing(doc, step, exit, "number")),
  chart: (doc, step, exit, kept) => ("chart" in kept && kept.chart ? placeChart(doc, step, kept.chart, exit) : putNothing(doc, step, exit, "chart")),
  pictures: (doc, step, exit, kept) =>
    "pictures" in kept && kept.pictures.length ? placePictures(doc, step, kept.pictures.map(({ w, h, ...picture }) => ({ picture, size: [w, h] as const }))) : putNothing(doc, step, exit, "pictures"),
};

/**
 * `doc` with a step's results - all that every one of its exits gave
 * (runGave `keptByExit`) - in its result sets: each made to the right of
 * the step, under the one before it, or the one its exit made before,
 * emptied of what it held. Each molecule is given room as it will be turned
 * (`turns`, in the order runGave `moleculesKept` gives them), where it is.
 */
export function placeResults(
  doc: WorkspaceDocument,
  step: WorkflowStep,
  results: RunResults,
  w: Pick<RunWith, "extentOf">,
  turns?: readonly (Turn3D | undefined)[],
): WorkspaceDocument {
  const exits = new Set(exitsOf(step.kind).map((e) => e.id));
  let at = 0;
  keptByExit(step.kind, results).forEach(([exit, kept], k) => {
    const n = "molecules" in kept ? kept.molecules.length : 0;
    if (exits.has(exit)) doc = PUT[kept.holds](doc, step, exit, kept, w, turns?.slice(at, at + n));
    at += n;
    // (the exits after its first kept under it, as it has grown)
    if (k === 0) doc = keepExitsUnder(doc, step);
  });
  // (and those after the one for what it set aside, under the others as they have grown)
  return results.more ? keepExitsUnder(doc, step) : doc;
}

/**
 * `doc` with a step's later exits' sets kept under its first, as they were
 * made (`withExits`): each moved down, with what it holds, where the one
 * above it has grown onto it - never up, nor sideways.
 */
export function keepExitsUnder(doc: WorkspaceDocument, step: Pick<WorkflowStep, "id" | "kind">): WorkspaceDocument {
  const exits = exitsOf(step.kind);
  // (a set held off the page lies nowhere: workflow/held - those under it kept under the one above it, or the first shown; an empty
  //  exit's for what its step sets aside, drawn nowhere too, kept under all the same: there it is laid out, once given anything)
  const shown = (id: string) => {
    const b = resultOf(doc, step.id, id);
    return b && !isHeld(doc, b) ? b : undefined;
  };
  let above = shown(exits[0].id);
  for (const [k, exit] of exits.slice(1).entries()) {
    const b = shown(exit.id);
    if (!b) continue;
    if (!above) {
      above = b;
      continue;
    }
    const reach = above.y0 - BETWEEN;
    // (under the one above where it reached over it - and lower still, where something else is there: clear of all, as any set -
    //  but the step's sets of exits after it, which go under it in turn)
    const under = b.y1 > reach && b.x0 < above.x1 + BETWEEN && b.x1 > above.x0 - BETWEEN;
    const after = new Set(exits.slice(k + 2).flatMap((e) => resultOf(doc, step.id, e.id)?.id ?? []));
    const self = { set: b.id, sets: after, molecules: new Set(setMembers(doc, b).molecules), step: step.id };
    if (under || !clearOf(doc, b, self)) {
      const to = placeBelow(doc, b.x0, Math.min(b.y1, reach), b.x1 - b.x0, b.y1 - b.y0, self);
      doc = moveSet(doc, b.id, to.x0 - b.x0, to.y1 - b.y1);
    }
    above = resultOf(doc, step.id, exit.id);
  }
  return doc;
}

/**
 * `doc` with an exit's set holding `made`, molecules in 3D: the set that
 * exit made - emptied of what its step put there - or one made now, sized
 * to what it holds and laid out as a run lays its results; more than are
 * laid out on the page, held in the set itself. With how many did not read
 * from a file (`unread`), where any.
 */
export function fillExit(
  doc: WorkspaceDocument,
  step: WorkflowStep,
  exit: string,
  made: readonly Omit<Molecule3D, "id" | "at">[],
  holds: SetKind,
  unread: number | undefined,
  w: Pick<RunWith, "extentOf">,
  turns?: readonly (Turn3D | undefined)[],
): WorkspaceDocument {
  // (more than are laid out on the page - or its exit wired on, held off the page whatever it holds: workflow/held - held in the set, its frame summing them up, or drawn nowhere - docs/WORKFLOWS-FOUNDATION.md, *What a set shows*)
  const was = resultOf(doc, step.id, exit);
  if (made.length > LARGE_SET || (was && isHeld(doc, was))) {
    // (its frame as large as the largest of them - of the first `HELD_SIZED`, as many as can be measured as a run is made - and their chips need: it shows one at a time)
    const sized = made.slice(0, HELD_SIZED).map((m, i) => roomOf(m, w.extentOf({ ...m, at: { x: 0, y: 0 } }, turns?.[i])));
    return filled(doc, step, { exit, holds, unread, collection: made.map(byItself), view: heldFrame(sized, chipRows(made), HELD_LEAST_W) }, [], () => ({ doc, members: [] }));
  }
  const rooms = made.map((m, i) => roomOf(m, w.extentOf({ ...m, at: { x: 0, y: 0 } }, turns?.[i])));
  return filled(doc, step, { exit, holds, unread }, rooms, (d, at) => {
    // (all put on the page at once: one at a time copied the page's molecules again for each)
    const there = new Set((d.molecules3d ?? []).map((m) => m.id));
    d = addMolecules3d(d, made.map((m, i) => ({ ...m, at: at[i] })));
    const ids = (d.molecules3d ?? []).filter((m) => !there.has(m.id)).map((m) => m.id);
    return { doc: d, members: ids.map((molecule) => ({ molecule })), turned: { ids, turns } };
  });
}

/**
 * `doc` with an exit's set holding the structures drawn `made`, each as it
 * was given: the set that exit made - emptied of what its step put there -
 * or one made now, sized to what it holds, each laid out as a run lays its
 * results (`laidOut`) by its atoms' box (chem/make3d `boxOf`), and put on
 * the page as it was drawn, moved whole. Each its own structure, its atoms
 * numbered afresh, as a paste is; and the set keeps which atoms they are
 * (`WorkflowSet.put`), for the next run to take away those alone. As many
 * as take no more of the page than `DRAWN_ON_PAGE` allows are put on it,
 * in the step's order; the rest are held in the set itself, after them,
 * off the page (`WorkflowSet.drawnCollection`). With how many did not read
 * from a file (`unread`), where any.
 */
function fillDrawn(doc: WorkspaceDocument, step: WorkflowStep, exit: string, gave: readonly DrawnModel[], core?: SeriesCore, unread?: number): WorkspaceDocument {
  // (each with its lasting id: the one the step carried on with it, else one of its own by its place at this exit - entries `structureIdAt`; checked
  //  to be of the same structure as it is put on the page, `placedRecord`)
  const idAt = placeIds(step.id, exit);
  const given = gave.map((m, i) => (m.record?.id ? m : { ...m, record: { ...m.record, id: idAt(i)(drawingKey(m, m.atoms.map((a) => a.id))) } }));
  // (its exit wired on: all held off the page, its frame drawn nowhere - workflow/held)
  const was = resultOf(doc, step.id, exit);
  if (was && isHeld(doc, was)) return filled(doc, step, { exit, holds: "structures", unread, ...(core ? { core } : {}), drawnCollection: [...given] }, [], () => ({ doc, members: [] }));
  const { made, middles, rooms, rest } = drawnRooms(given);
  const filledIn = filled(doc, step, { exit, holds: "structures", unread, ...(core ? { core } : {}) }, rooms, (d, at) => drawnPut(d, made, middles, at, false, idAt));
  const set = resultOf(filledIn, step.id, exit);
  return set ? holdRest(filledIn, set.id, rest) : filledIn;
}

/** A structure's lasting id, of its own, by its place at a step's exit and its drawing (entries `structureIdAt`). */
const placeIds = (step: number, exit: string) => (i: number) => (drawing: string) => structureIdAt(`step ${step} ${exit}`, i, drawing);

/**
 * Structures drawn as a set lays them out on the page: each about the
 * middle of its box, with room for its number under it where its step
 * numbered it; as many as take no more of the page than `DRAWN_ON_PAGE`
 * allows (`made`), in their order, and the rest, held in the set.
 */
function drawnRooms(given: readonly DrawnModel[]): { made: DrawnModel[]; middles: { x: number; y: number }[]; rooms: (Frame & { chip: number })[]; rest: DrawnModel[] } {
  const boxes = given.map(boxOf);
  const middles = boxes.map((b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }));
  // (a structure its step numbered given room for its number under it, as Workflow2D shows it: half a bond down, a line of 16 px)
  const all = boxes.map((b, i) => ({ x0: b.x0 - middles[i].x, x1: b.x1 - middles[i].x, y0: b.y0 - middles[i].y, y1: b.y1 - middles[i].y, chip: recordNumber(given[i].record) != null ? NUMBER_ROOM : 0 }));
  // (those the page shows, by the room they take; the rest held in the set)
  const shown = drawnShown(all);
  return { made: given.slice(0, shown), middles: middles.slice(0, shown), rooms: all.slice(0, shown), rest: given.slice(shown) };
}

/**
 * `doc` with structures drawn put on the page, each moved from its middle
 * to its place (`at`): as one model, their ids made apart first - two given
 * in one numbering, as a template's products are, would be one structure -
 * or, `keep`, each on its own ids where they are free (document
 * `appendModel`), as a set held off the page gives them back. Each a
 * member with its record, where it has one: of that structure, as it is
 * drawn now, its lasting id kept where it is of the same structure, else
 * one of its own by its place (`idAt`; entries `placedRecord`); and the
 * atoms put.
 */
function drawnPut(
  d: WorkspaceDocument,
  made: readonly DrawnModel[],
  middles: readonly { x: number; y: number }[],
  at: readonly { x: number; y: number }[],
  keep: boolean,
  idAt: (i: number) => (drawing: string) => string,
): { doc: WorkspaceDocument; members: Member[]; put: number[] } {
  const moved = made.map((m, i) => movedBy(m, at[i].x - middles[i].x, at[i].y - middles[i].y));
  const there = new Set(d.model.atoms.map((a) => a.id));
  // (all at once where they are numbered afresh - one at a time copied the page's drawing again for each)
  if (keep) for (const m of moved) d = appendModel(d, m, true);
  else d = appendModel(d, numberedApart(moved));
  // (each structure's atoms, as many as it brought)
  const added = d.model.atoms.filter((a) => !there.has(a.id)).map((a) => a.id);
  let from = 0;
  return {
    doc: d,
    members: made.map((m, k) => {
      const ids = added.slice(from, (from += m.atoms.length));
      return structureMember(ids, m.record && placedRecord(m.record, d.model, ids, idAt(k)));
    }),
    put: added,
  };
}

/**
 * The part of filling an exit's set that molecules in 3D and structures
 * drawn share: the set that exit made, emptied of what its step put there
 * (`emptied`) - or, given nothing, kept as it stands, saying so - or one
 * made now, as large as `rooms` laid out need (`laidOut`), its top left
 * where the old one's was; then `place` puts what it holds on the page,
 * each at its place, and the set holds those, in the step's order - and
 * the atoms its step put, where it put any. A `collection` or a
 * `drawnCollection` - more than are laid out on the page - is held in the
 * set itself, its frame summing it up. With how many did not read from a file (`unread`), where any.
 */
function filled(
  doc: WorkspaceDocument,
  step: WorkflowStep,
  of: { exit: string; holds: SetKind; unread?: number; collection?: NonNullable<WorkflowSet["collection"]>; drawnCollection?: NonNullable<WorkflowSet["drawnCollection"]>; core?: SeriesCore; view?: { width: number; height: number } },
  rooms: readonly (Frame & { chip: number })[],
  place: (doc: WorkspaceDocument, at: readonly { x: number; y: number }[]) => { doc: WorkspaceDocument; members: Member[]; put?: number[]; turned?: { ids: number[]; turns?: readonly (Turn3D | undefined)[] } },
): WorkspaceDocument {
  const was = resultOf(doc, step.id, of.exit);
  if (was) doc = emptied(doc, was);
  const madeBy = { step: step.id, exit: of.exit, holds: of.holds };
  if (of.collection || of.drawnCollection) {
    // (held off the page - its exit wired on: workflow/held - its frame as it was, drawn nowhere; else as large as its summary)
    const held = !!was && isHeld(doc, was);
    const { width, height } = of.view ?? { width: SUMMARY_W, height: SUMMARY_H };
    // (frames not run yet in the way of it, grown, where it was: pushed down just clear - workflow/place `roomMadeFor`)
    if (was && !held) doc = roomMadeFor(doc, step, was, width, height);
    const frame = was && !held ? placeAgain(doc, step, was, width, height) : was ? was : placeFor(doc, step, of.exit, width, height);
    const id = was ? was.id : (doc.nextWorkflowId ?? 1);
    doc = was ? markMade(held ? doc : resizeSet(doc, id, frame), id, madeBy) : markMade(addSet(doc, frame, madeBy), id, madeBy);
    return withCore(holdCollection(doc, id, of.collection ? { collection: of.collection } : { drawnCollection: of.drawnCollection! }, of.unread), id, of.core);
  }
  // (an exit that gave nothing keeps its frame as it stands, saying so)
  if (!rooms.length) {
    const where = setForExit(doc, step, of.exit);
    return holdMembers(markMade(where.doc, where.id, madeBy), where.id, [], of.unread);
  }
  // (in rows no wider than its step's column, where the next step's card is close: the set grows down, not over the steps after it)
  const room = columnWidth(doc, step) - 2 * SET_PAD;
  const lay = laidOut(rooms, LEAST_W, Math.max(...rooms.map((r) => r.x1 - r.x0), Math.min(rowMost(rooms), room)));
  // (frames not run yet in the way of it, grown, where it was: pushed down just clear - workflow/place `roomMadeFor`)
  if (was) doc = roomMadeFor(doc, step, was, lay.width, lay.height);
  const frame = was ? placeAgain(doc, step, was, lay.width, lay.height) : placeFor(doc, step, of.exit, lay.width, lay.height);
  const put = place(doc, lay.at.map((p) => ({ x: frame.x0 + p.x, y: frame.y1 + p.y })));
  doc = put.doc;
  const id = was ? was.id : (doc.nextWorkflowId ?? 1);
  doc = was ? markMade(resizeSet(doc, id, frame), id, madeBy) : markMade(addSet(doc, frame, madeBy), id, madeBy);
  doc = heldPut(holdMembers(doc, id, put.members, of.unread), id, put.put ?? []);
  // (how its molecules in 3D were turned as it was laid out for them: what its frame is fitted to from now on, workflow/fitFrames)
  if (put.turned) doc = holdTurned(doc, id, put.turned.ids, put.turned.turns);
  // (and the core its series shares, where it is one: none kept from a run before)
  return withCore(doc, id, of.core);
}

/**
 * `doc` with set `id`, held off the page until now (workflow/held), laid
 * out on it again as its step's run lays out what it gives (`filled`):
 * where its frame was, where that is clear - else where its step's results
 * go (`placeAgain`); a set made by none, below where it was. Its molecules
 * in 3D each on the id it had there (`WorkflowSet.heldIds`), so that what
 * names it finds it again - one still there, another set's too, taken up
 * as it is - only where their room can be worked out (`extentOf`); its
 * structures drawn on their own atoms' ids where those are free (document
 * `appendModel`), so that what was worked out from them is the same - as
 * many as a set lays out, the rest held still. As it was where it holds
 * nothing it lays out. Its step's other exits' sets are then kept under
 * its first, as a run keeps them (`keepExitsUnder`): where it was put, they
 * were no hindrance (`placeAgain`).
 */
export function laidOutAgain(doc: WorkspaceDocument, id: number, extentOf?: RunWith["extentOf"]): WorkspaceDocument {
  const out = layOutAgain(doc, id, extentOf);
  const set = out === doc ? undefined : findSet(out, id);
  const step = set?.made ? stepOf(out, set.made.step) : undefined;
  return step ? keepExitsUnder(out, step) : out;
}

/** `doc` with set `id` laid out on the page again, its step's other exits' sets as they stand (`laidOutAgain`). */
function layOutAgain(doc: WorkspaceDocument, id: number, extentOf?: RunWith["extentOf"]): WorkspaceDocument {
  const set = findSet(doc, id);
  if (!set) return doc;
  const step = set.made ? stepOf(doc, set.made.step) : undefined;
  // (in rows no wider than its step's column, where the next step's card is close - as `filled` lays them)
  const lay = (rooms: readonly (Frame & { chip: number })[]) => laidOut(rooms, LEAST_W, Math.max(...rooms.map((r) => r.x1 - r.x0), Math.min(rowMost(rooms), step ? columnWidth(doc, step) - 2 * SET_PAD : Infinity)));
  const where = (width: number, height: number): Frame => (step ? placeAgain(doc, step, set, width, height) : placeBelow(doc, set.x0, set.y1, width, height, { set: id }));
  if (set.collection?.length) {
    if (!extentOf) return doc;
    const made = set.collection;
    const l = lay(made.map((m) => roomOf(m, extentOf({ ...m, at: { x: 0, y: 0 } }))));
    const frame = where(l.width, l.height);
    const there = new Set((doc.molecules3d ?? []).map((m) => m.id));
    let next = doc.nextMolecule3dId ?? 1;
    const added: Molecule3D[] = [];
    const members: Member[] = made.map((m, k) => {
      const was = set.heldIds?.[k];
      // (still on the page - another set's too: taken up where it is)
      if (was != null && there.has(was)) return { molecule: was };
      const mid = was != null && was < next ? was : next++;
      added.push({ ...m, id: mid, at: { x: frame.x0 + l.at[k].x, y: frame.y1 + l.at[k].y } });
      return { molecule: mid };
    });
    const out: WorkspaceDocument = { ...doc, molecules3d: [...(doc.molecules3d ?? []), ...added], nextMolecule3dId: next };
    return resizeSet(holdMembers(out, id, members, set.unread), id, frame);
  }
  if (set.drawnCollection?.length) {
    const { made, middles, rooms, rest } = drawnRooms(set.drawnCollection);
    const l = lay(rooms);
    const frame = where(l.width, l.height);
    // (each on its own lasting id, kept where it is of the same structure: by its place at its step's exit, where it has one)
    const idAt = set.made ? placeIds(set.made.step, set.made.exit) : (i: number) => (drawing: string) => structureIdAt(`set ${id}`, i, drawing);
    const put = drawnPut(doc, made, middles, l.at.map((p) => ({ x: frame.x0 + p.x, y: frame.y1 + p.y })), true, idAt);
    const out = holdRest(heldPut(holdMembers(put.doc, id, put.members, set.unread), id, set.made ? put.put : []), id, rest);
    return resizeSet(out, id, frame);
  }
  return doc;
}

/**
 * `doc` without what a result set's step put in it, as the step runs again
 * - and nothing else: its molecules in 3D, which are all its step's (a
 * result set takes in nothing dropped into it: workflow/model
 * `membersSettled`); and the atoms of the structures drawn its step put on
 * the page (`WorkflowSet.put`), with their bonds. A structure the chemist
 * joined to one of them by a bond keeps its own atoms, and one dropped into
 * the frame is none of the set's.
 */
function emptied(doc: WorkspaceDocument, set: WorkflowSet): WorkspaceDocument {
  doc = removeMolecules3d(doc, setMembers(doc, set).molecules);
  return set.put?.length ? heldPut(withoutAtoms(doc, set.put), set.id, []) : doc;
}

/** `doc` with a result set holding the core its series shares (`WorkflowSet.core`) - or none. */
function withCore(doc: WorkspaceDocument, id: number, core: SeriesCore | undefined): WorkspaceDocument {
  return { ...doc, sets: (doc.sets ?? []).map((b) => (b.id !== id ? b : core ? { ...b, core } : (({ core: _was, ...rest }) => rest)(b))) };
}

/**
 * `doc` with molecules in 3D put on the page as a set of their own - laid
 * out as a run lays its results, named `name`, the set's middle at `at`, or where
 * `placed` moves it, told how large the set is (clear of what is there) -
 * as a chemist puts a set round them: structures read from coordinates in
 * a text (lib/io/coordinates), say.
 */
export function placeAsSet(
  doc: WorkspaceDocument,
  ms: readonly Omit<Molecule3D, "id" | "at">[],
  asked: { x: number; y: number },
  w: Pick<RunWith, "extentOf">,
  placed: (width: number, height: number) => { x: number; y: number } = () => asked,
  name?: string,
): WorkspaceDocument {
  if (!ms.length) return doc;
  const lay = laidOut(ms.map((m) => roomOf(m, w.extentOf({ ...m, at: { x: 0, y: 0 } }))));
  const at = placed(lay.width, lay.height);
  const frame = frameAt(at.x - lay.width / 2, at.y + lay.height / 2, lay.width, lay.height);
  doc = addMolecules3d(doc, ms.map((m, i) => ({ ...m, at: { x: frame.x0 + lay.at[i].x, y: frame.y1 + lay.at[i].y } })));
  return addSet(doc, frame, undefined, name);
}

/**
 * The room a molecule in a result set takes about its middle: as far as it
 * reaches (`e`), a quarter of a bond at least each way - and its frames
 * chip's below it, where it has one, as wide as the chip where that is
 * wider than the molecule (centred under it: "4 / 4 · 0.00 kcal/mol" is
 * wider than a water).
 */
export function roomOf(m: Pick<Molecule3D, "frames" | "calc" | "energies" | "shares" | "numbers" | "conformerSet"> & Partial<Pick<Molecule3D, "title" | "stack" | "partOf" | "degeneracies" | "countsFrom" | "symmetryNumbers">>, e: Frame): Frame & { chip: number } {
  const least = NOMINAL_BOND_LENGTH / 4;
  const half = chipWide(m) / 2;
  return { x0: Math.min(e.x0, -least, -half), x1: Math.max(e.x1, least, half), y0: Math.min(e.y0, -least), y1: Math.max(e.y1, least), chip: hasChip(m) ? CHIP : 0 };
}

/**
 * How a result set's molecules lie in it, each taking the room `rooms` says:
 * under its name, in rows, left to right, a row going no wider than
 * `most` (`rowMost`: of many, about a window's shape), and the whole in the middle of the set where the set is wider
 * - its inside at least `least` wide, so that its name reads whole. Each
 * molecule's place from the set's top left, and the set's width and height.
 */
export function laidOut(rooms: readonly (Frame & { chip: number })[], least = LEAST_W, most = rowMost(rooms)): { at: { x: number; y: number }[]; width: number; height: number } {
  const places: { x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  let wide = 0;
  rooms.forEach((size) => {
    const d = size.x1 - size.x0;
    if (x > 0 && x + d > most) {
      y -= rowH + BETWEEN;
      x = 0;
      rowH = 0;
    }
    places.push({ x: x - size.x0, y: y - size.y1 });
    x += d + BETWEEN;
    rowH = Math.max(rowH, size.y1 - size.y0 + size.chip);
    wide = Math.max(wide, x - BETWEEN);
  });
  const tall = -y + rowH;
  const inner = Math.max(wide, least);
  const middle = (inner - wide) / 2;
  return {
    at: places.map((p) => ({ x: SET_PAD + middle + p.x, y: -SET_TOP + p.y })),
    width: inner + 2 * SET_PAD,
    height: SET_TOP + tall + SET_PAD,
  };
}

/**
 * `doc` with each result set whose molecules lie over one another laid out
 * again (the maintainer, 2026-10-13): two over one another, as each is
 * drawn now (`extentOf`, in its look and turned as `turnOf` says) - a
 * bigger 3D look chosen, say. The frame is theirs as it is laid out, its
 * top left where it was, never narrower or shorter than it was; they lie in
 * it as a run lays them, in the order the run gave them - or, where the set
 * would then reach over something beside it (the next step's card), in
 * rows no wider than it was, the set growing downwards. A set whose
 * molecules lie clear of one another - turned by hand or not - a chemist's set and a set of
 * pictures are left as they are - and, where `only` says, a set holding none
 * of those molecules; a frame is its members' room whatever they are
 * (workflow/fitFrames), as the document settles.
 */
export function fitResultSets(
  doc: WorkspaceDocument,
  extentOf: RunWith["extentOf"],
  turnOf: (id: number) => Turn3D | undefined = () => undefined,
  only?: ReadonlySet<number>,
): WorkspaceDocument {
  const EPS = 1e-6;
  for (const set of doc.sets ?? []) {
    if (!set.made || set.made.holds === "pictures") continue;
    // (in the order the run gave them - not as they read now: a molecule grown big has its middle lower than its neighbour's)
    const member = new Set(setMembers(doc, set).molecules);
    const ms = (doc.molecules3d ?? []).filter((m) => member.has(m.id));
    if (!ms.length || (only && !ms.some((m) => only.has(m.id)))) continue;
    // (its reach about its middle, wherever it is: asked of the molecule itself, which a caller may remember it by)
    const rooms = ms.map((m) => roomOf(m, extentOf(m, turnOf(m.id))));
    // (each where it is: its reach, and its chip below it)
    const boxes = ms.map((m, i) => ({ x0: m.at.x + rooms[i].x0, x1: m.at.x + rooms[i].x1, y0: m.at.y + rooms[i].y0 - rooms[i].chip, y1: m.at.y + rooms[i].y1 }));
    const apart = boxes.every((a, i) => boxes.every((b, j) => j <= i || !(a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS)));
    if (apart) continue;
    const least = Math.max(LEAST_W, set.x1 - set.x0 - 2 * SET_PAD);
    const frameOf = (l: { width: number; height: number }) => frameAt(set.x0, set.y1, l.width, Math.max(l.height, set.y1 - set.y0));
    // (its step's other exits' sets are no hindrance: they move down with it)
    const siblings = new Set((doc.sets ?? []).filter((b) => b.made?.step === set.made!.step).map((b) => b.id));
    let lay = laidOut(rooms, least);
    if (!clearOf(doc, frameOf(lay), { set: set.id, molecules: member, sets: siblings, step: set.made.step })) lay = laidOut(rooms, least, Math.max(least, ...rooms.map((r) => r.x1 - r.x0)));
    doc = moveMolecules3d(doc, ms.map((m, i) => ({ id: m.id, at: { x: set.x0 + lay.at[i].x, y: set.y1 + lay.at[i].y } })));
    doc = holdTurned(resizeSet(doc, set.id, frameOf(lay)), set.id, ms.map((m) => m.id), ms.map((m) => turnOf(m.id)));
    const step = doc.steps?.find((s) => s.id === set.made!.step);
    if (step) doc = keepExitsUnder(doc, step);
  }
  return doc;
}


/**
 * What a step kept, as molecules in 3D: a conformer set's compounds, each a
 * molecule with its conformers as frames; a compound set's entries, each a
 * molecule of its own - an optimised one with the path that led to it as
 * its frames, ending at it, and what its calculation says.
 */
/**
 * The charge and spin an entry came in with from a calculation, where it
 * leaves a step that is not one (Meno's own: they say no calculation of
 * their own): kept as what the molecule knows of its calculation, so that
 * the next step is told them, not what its atoms say.
 */
export function speciesKept(e: SetEntry): Pick<Molecule3D, "calc"> | Record<string, never> {
  if (e.charge == null && e.multiplicity == null) return {};
  return { calc: { readers: [], ...(e.charge != null ? { charge: e.charge } : {}), ...(e.multiplicity != null ? { multiplicity: e.multiplicity } : {}) } };
}

/** The imaginary frequencies an entry was judged to have: its calculation's verdict - one a program step just made - else its own. */
const imaginaryOfEntry = (e: SetEntry): number[] | undefined => (e as Worked).calc?.imaginary ?? e.imaginary;

function moleculesOf(outcome: Extract<Outcome3D, { ok: true }>, search = false): Omit<Molecule3D, "id" | "at">[] {
  const atomsAt = (e: SetEntry, xyz: readonly number[] = e.xyz) => e.atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  // (the shares a step worked out - Meno's Populations - else those the program that found them gave)
  const share = new Map(outcome.kept.map((e, i) => [e, outcome.shares?.[i] ?? (e as Worked).share]));
  if (outcome.holds !== "conformers") {
    return (outcome.kept as Worked[]).map((e) => {
      const path = e.path?.length ? e.path : undefined;
      // (a path that goes on past it - a path search's, its point refined between its ends: frames after it, and it the molecule's entry)
      const after = path && e.after?.length ? e.after : [];
      const afterEnergies = after.length && e.afterEnergies?.length === after.length ? e.afterEnergies : after.length ? undefined : [];
      const energies = path
        ? e.pathEnergies?.length === path.length && e.energy != null && afterEnergies
          ? [...e.pathEnergies, e.energy, ...afterEnergies]
          : undefined
        : e.energy != null
          ? [e.energy]
          : undefined;
      const tail = after.map(() => ({}));
      return {
        atoms: atomsAt(e, path ? path[0] : e.xyz),
        bonds: e.bonds.map((b) => ({ ...b })),
        ...(path ? { frames: [...path.slice(1).map((f) => [...f]), [...e.xyz], ...after.map((f) => [...f])], ...(after.length ? { entryFrames: [path.length] } : { path: true as const }) } : {}),
        ...(energies ? { energies } : {}),
        ...(e.calc ? { calc: e.calc } : speciesKept(e)),
        ...(e.name ? { name: e.name } : {}),
        // (its properties, as its last frame's: none for a path's frames before it)
        ...(e.properties ? { properties: [...(path ?? []).map(() => ({})), e.properties, ...tail] } : {}),
        ...keptKnown(e),
        // (how many it stands for, and its mirror image's atoms where one was counted in - of its last geometry; a path's
        //  frames before it, one each, none)
        ...(e.degeneracy != null && e.degeneracy !== 1 ? { degeneracies: [...(path ?? []).map(() => 1), e.degeneracy, ...after.map(() => 1)] } : {}),
        ...(e.countsFrom ? { countsFrom: e.countsFrom } : {}),
        ...(e.mirror ? { mirrors: [...(path ?? []).map(() => null), [...e.mirror], ...after.map(() => null)] } : {}),
        ...(e.partOf ? { partOf: true as const } : {}),
        ...(e.partsAlone ? { partsAlone: true as const } : {}),
        ...(e.madeOf?.length ? { madeOf: [...e.madeOf] } : {}),
        // (why a program step could not do it, where one could not: its Failed exit's - and its other marks - of its
        //  last frame, a path's own frames before it none)
        ...marksOf([...(path ?? []).map(() => ({})), { failed: e.failed, imaginary: imaginaryOfEntry(e), marksUnread: e.marksUnread }, ...tail]),
        // (where a run ended converged at it: of its own frame alone - a path's frames before and after it, none)
        ...(e.converged ? { converged: [...(path ?? []).map(() => null), e.converged, ...after.map(() => null)] } : {}),
        ...e.keep,
      };
    });
  }
  const groups = new Map<number, SetEntry[]>();
  for (const e of outcome.kept) pushTo(groups, e.compound, e);
  return [...groups.values()].map((g) => {
    const first = g[0];
    const alike = unlikeMade(g) == null;
    const energies = alike && g.every((e) => e.energy != null) ? g.map((e) => e.energy!) : undefined;
    const shares = alike && g.every((e) => share.get(e) != null) ? g.map((e) => share.get(e)!) : undefined;
    // (each one's degeneracy, where all said one, by one count, and one is more than one: what a Boltzmann weight of the set counts in -
    //  and each one's own symmetry, where it is known already: ./forms)
    const degeneracies = countsAlike(g) && g.some((e) => e.degeneracy !== 1) ? g.map((e) => e.degeneracy!) : undefined;
    const countsFrom = first.countsFrom && g.every((e) => e.countsFrom === first.countsFrom) ? first.countsFrom : undefined;
    const symmetry = g.every((e) => e.symmetryNumber != null) ? g.map((e) => e.symmetryNumber!) : undefined;
    // (each conformer's properties, as it came, and what its own calculation read - its free energy, its vibrations - which
    //  the molecule's one calculation below cannot keep for each (entries `calcProperties`): an empty map where it had none)
    const carried = g.map((e) => ({ ...e.properties, ...calcProperties(e) }));
    const properties = carried.some((p) => Object.keys(p).length) ? carried : undefined;
    // (what the calculation was, where a program worked them out - each conformer's results its own, not the
    //  compound's - only where all were made alike, and of what they keep, what all keep alike: else no
    //  calculation, nor energies of different calculations in one list. Meno's As conformers refuses such a set
    //  first, saying why)
    const calc = alike ? (first as Worked).calc : undefined;
    // (a set of one: its calculation is its own, kept whole as a molecule's of one geometry is - its vibrations to be asked for - but with a way there, whose frames its results count)
    const own = g.length === 1 && !(first as Worked).path?.length;
    // (what they were made from, where all were made from the same: a compound's conformers, of one structure drawn)
    const madeOf = first.madeOf?.length && g.every((e) => JSON.stringify(e.madeOf ?? []) === JSON.stringify(first.madeOf)) ? first.madeOf : undefined;
    const named = g.some((e) => e.name !== first.name);
    const alikeKept: ReturnType<typeof keptAlike> = alike ? keptAlike(g) : {};
    // (the lowest its energies are told from, where it is a part of its compound's conformers or that is not one of these: utils/lowest)
    const zero = energies && lowestKept(g, energiesFrom({ calc, energies, made: alikeKept.made }));
    return {
      atoms: atomsAt(first),
      bonds: first.bonds.map((b) => ({ ...b })),
      ...(g.length > 1 ? { frames: g.slice(1).map((e) => [...e.xyz]) } : {}),
      ...(energies ? { energies } : {}),
      ...(zero ? { zero } : {}),
      numbers: g.map((e) => e.number),
      ...(shares ? { shares } : {}),
      ...(degeneracies ? { degeneracies } : {}),
      ...(countsFrom ? { countsFrom } : {}),
      ...(symmetry && !countsFrom ? { symmetryNumbers: symmetry } : {}),
      ...(properties ? { properties } : {}),
      ...(g.some((e) => e.mirror) ? { mirrors: g.map((e) => (e.mirror ? [...e.mirror] : null)) } : {}),
      // (what the calculation found of the first alone - its results, its imaginary frequencies - not the compound's; but a
      //  search's results, which programs conformersWorked keeps with the first, are of its run, the compound's: how it
      //  took conformers as one, as its program said - kept)
      ...(calc ? { calc: own ? calc : { ...calc, results: search ? calc.results : undefined, source: undefined, imaginary: undefined } } : speciesKept(first)),
      conformerSet: true,
      // (a part of a search's conformers where any of them was - As conformers grouping one with others too: its shares not shown unless a Populations step worked them out)
      ...(g.some((e) => e.partOf) ? { partOf: true as const } : {}),
      ...(g.some((e) => e.partsAlone) ? { partsAlone: true as const } : {}),
      ...copiesOf(g, g.length),
      // (each conformer by its own name, where they have different ones - the frames of an XYZ file, each by its comment line -: the first's is no other's)
      ...(named ? { frameNames: g.map((e) => e.name ?? "") } : {}),
      ...(first.name && (!named || g.every((e) => e.name)) ? { name: first.name } : {}),
      ...(madeOf ? { madeOf: [...madeOf] } : {}),
      ...keptKnown(first),
      // (each conformer's marks: why it failed, its imaginary frequencies as its calculation judged them, and whether its marks did not read)
      ...marksOf(g.map((e) => ({ failed: e.failed, imaginary: imaginaryOfEntry(e), marksUnread: e.marksUnread }))),
      // (where a run ended converged at each conformer: its own)
      ...(g.some((e) => e.converged) ? { converged: g.map((e) => e.converged ?? null) } : {}),
      ...alikeKept,
    };
  });
}
