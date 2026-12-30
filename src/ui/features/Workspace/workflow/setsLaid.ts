/** Sets laid on the page, and which of a step's runs still stand (docs/WORKFLOWS.md): what the page asks without running anything (./run). */
import { addMolecules3d, appendModel, moveMolecules3d, type WorkspaceDocument } from "../document";
import type { DrawnModel, DrawnRecord, Member, Model, Molecule3D, StepRan, StepRunKept, Turn3D, WorkflowSet, WorkflowStep } from "../store/types";
import { boxOf } from "../chem/blocks3d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { movedBy, numberedApart } from "../utils/renumbered";
import { drawnEntries, setMembers, structureMember, recordNumber, placedRecord, structureIdAt, type DrawnEntry, type Frame } from "./entries";
import { chipWide, hasChip } from "./selectionSet";
import { isHeld } from "./onPage";
import { findSet, resultOf, stateOf, stepOf, type Flow } from "./flow";
import { exitsOf } from "./kinds";
import { stepValues } from "./doers";
import { BETWEEN, SET_PAD, SET_TOP, CHIP, drawnShown, LEAST_W, PX, ROW_MOST } from "./look";
import { clearOf, columnWidth, frameAt, placeAgain, placeBelow } from "./place";
import { answeredOnes, answersRan, asks } from "./asked";
import { addSet, heldPut, holdMembers, holdRest, holdTurnedAgain, moveSet, resizeSet } from "./model";
import { countIn, heldByExit, keptByExit, resultsByExit, runHolds } from "./runGave";
import { recordsWithRoles } from "./schemeRoles";
import type { RunWith, RunResults, PassesOver } from "./run";

/** Whether a step has been answered since its last run asked, or answered otherwise than that ran on, and nothing else of what it runs on has changed: run again, it takes up those answers, and those alone. */
export function answeredSince(doc: Flow, step: WorkflowStep, by: string): boolean {
  if (!step.ran?.ok) return false;
  const then = answersRan(step.answers, step.ran);
  return answeredOnes(step).some(({ question: { key }, answer }) => then?.[key]?.choice !== answer.choice) && asks(step.kind, stepValues(step, by)) && stateOf(doc, { ...step, answers: then }, by) === "done";
}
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
/** What a step's result sets hold now, every one of its exits', as a run kept keeps it (runGave `heldByExit`); none, where they hold nothing it made. */
export const resultsNow = (doc: WorkspaceDocument, step: WorkflowStep, was?: PassesOver): RunResults | undefined => resultsByExit(step.kind, heldByExit(doc, step, was));
/** Whether a run did anything there is to keep: one refused before it began did not. */
export const didAnything = (ran: StepRan | undefined): ran is StepRan => !!ran && (ran.ok || ran.took != null);
/** Whether what a step's sets hold is none of what it last did: it did nothing (`didAnything`), or brought nothing in. */
export const gaveNone = (ran: StepRan | undefined): boolean => !didAnything(ran) || !!ran.nothing;
/** The one of a step's earlier runs whose results its sets hold still, where what it last did gave none (`gaveNone`): the last before it that brought anything in, whatever ran and was stopped between. */
export const standing = (step: Pick<WorkflowStep, "runs">): StepRunKept | undefined => step.runs?.find((r) => !r.nothing);
/** What a step last did (`ran`) as an earlier run is kept: its kind and options then, and what its result sets hold now - none, where it brought nothing in. */
export function lastRun(doc: WorkspaceDocument, step: WorkflowStep, ran: StepRan, was?: PassesOver): StepRunKept {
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
export function changedSince(doc: WorkspaceDocument, step: WorkflowStep, was?: PassesOver): StepRunKept | undefined {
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
/** The earlier runs a step drops as it runs again (`keepRun`): those it does not keep - none, where what it last did is not kept in their place; and never the one whose results its sets hold still (`standing`). */
export function dropsOnRun(step: WorkflowStep): StepRunKept[] {
  if (!didAnything(step.ran)) return [];
  const stands = step.ran.nothing ? standing(step) : undefined;
  return (step.runs ?? []).filter((r) => !r.keep && r !== stands);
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
/** A structure's lasting id, of its own, by its place at a step's exit and its drawing (entries `structureIdAt`). */
export const placeIds = (step: number, exit: string) => (i: number) => (drawing: string) => structureIdAt(`step ${step} ${exit}`, i, drawing);
/**
 * Structures drawn as a set lays them out on the page: each about the
 * middle of its box, with room for its number under it where its step
 * numbered it; as many as take no more of the page than `DRAWN_ON_PAGE`
 * allows (`made`), in their order, and the rest, held in the set.
 */
export function drawnRooms(given: readonly DrawnModel[]): { made: DrawnModel[]; middles: { x: number; y: number }[]; rooms: (Frame & { chip: number })[]; rest: DrawnModel[] } {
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
export function drawnPut(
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
    doc = holdTurnedAgain(resizeSet(doc, set.id, frameOf(lay)), set.id, ms.map((m) => m.id), ms.map((m) => turnOf(m.id)));
    const step = doc.steps?.find((s) => s.id === set.made!.step);
    if (step) doc = keepExitsUnder(doc, step);
  }
  return doc;
}
