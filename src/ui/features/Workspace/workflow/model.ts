/**
 * A workflow's parts as the document holds them (docs/WORKFLOWS.md): sets,
 * steps and wires, numbered from one counter - each change an edit to the
 * document, so that undo takes it back and Save keeps it.
 */
import type { ChartValue } from "../../../../lib/chart";
import type { DiagramValue } from "../../../../lib/energyDiagram";
import type { NumberValue, Table } from "../../../../lib/table";
import type { WorkspaceDocument } from "../document";
import type { DrawnModel, DrawnRecord, Member, Model, RanOn, StepRan, StepRunKept, Turn3D, WireEnd, WorkflowSet, WorkflowStep } from "../store/types";
import type { OptionValues } from "../../../../lib/options";
import type { Bound } from "../../../../lib/boundOptions";
import { inside, lyingTogether, membersOf, middleOfAtoms, placesOf, readingOrder, setMembers, memberRecord, recordOn, structureMember, type Frame } from "./entries";
import { CHART_PX, NAME_DOWN, PX, SET_PAD, SET_TOP, TABLE_PX, tableBodyPx } from "./look";
import { canWire, inputKey, ranOn, resultOf, sameEnd, wireRefusal, wiresInto } from "./flow";
import { cardHighOf, exitsOf, inputPlace, ONE_INPUT, rightInputs, type StepKind } from "./kinds";
import { gapPast } from "./exitNames";
import { byOf, inputsFor } from "./doers";
import { CARD_H, CARD_W, GAP, BETWEEN, PORT_DOWN, portDown } from "./look";
import { frameAt, placeBelow, placeCard, placeNearest, selfOfWire } from "./place";
import { structuresTogether } from "../chem/saltsDrawn";
import { unseenSets } from "./onPage";

const idOf = (doc: WorkspaceDocument) => doc.nextWorkflowId ?? 1;

/** A frame with its corners in order: x0 left of x1, y0 below y1. */
export const framed = (f: Frame): Frame => ({ x0: Math.min(f.x0, f.x1), y0: Math.min(f.y0, f.y1), x1: Math.max(f.x0, f.x1), y1: Math.max(f.y0, f.y1) });

/** `doc` with a set round `frame`, holding what lies inside it, in the order it lies; it is numbered `nextWorkflowId`. Made by a step, it says so; named, it has the name. */
export function addSet(doc: WorkspaceDocument, frame: Frame, made?: WorkflowSet["made"], name?: string): WorkspaceDocument {
  const id = idOf(doc);
  const f = framed(frame);
  const set: WorkflowSet = { id, ...f, ...(made ? { made } : {}), ...(name ? { name } : {}), members: membersOf(lyingWithIds(doc, f, id)) };
  return { ...doc, nextWorkflowId: id + 1, sets: [...(doc.sets ?? []), set] };
}

/**
 * `doc` with a set holding `table` - read from a file, a text on the page -
 * put down with its middle at `at`, as large as its first rows take, named
 * `name`: a chemist's set, holding nothing else.
 */
/** How large a set holding a table is put down, on the page, at the most: its first rows, and what it is. */
export const TABLE_SET = { w: TABLE_PX.w * PX + 2 * SET_PAD, h: SET_TOP + TABLE_PX.h * PX + SET_PAD };

/** How large a set holding `table` is made: as wide as a table's set, and as tall as its body draws (look `tableBodyPx`) under its name - no taller, nothing under its last line. */
export function tableSetSize(table: Pick<Table, "rows">): { w: number; h: number } {
  return { w: TABLE_SET.w, h: 2 * NAME_DOWN + tableBodyPx(table.rows.length) * PX + SET_PAD };
}

export function addTableSet(doc: WorkspaceDocument, at: { x: number; y: number }, table: Table, name?: string): WorkspaceDocument {
  const { w, h } = tableSetSize(table);
  const id = idOf(doc);
  const set: WorkflowSet = { id, x0: at.x - w / 2, x1: at.x + w / 2, y0: at.y - h / 2, y1: at.y + h / 2, ...(name ? { name } : {}), members: [], table };
  return { ...doc, nextWorkflowId: id + 1, sets: [...(doc.sets ?? []), set] };
}

/** A set's members, as given: a step's result set holding what the step made, in its order - on the page, so no collection of its own; and how many of them did not read, where some did not (`WorkflowSet.unread`). */
export function holdMembers(doc: WorkspaceDocument, id: number, members: Member[], unread?: number): WorkspaceDocument {
  return withSet(doc, id, ({ collection: _c, drawnCollection: _d, unread: _u, heldIds: _h, turned: _t, turnSaid: _s, ...b }) => ({ ...b, members, ...(unread ? { unread } : {}) }));
}

/** `doc` with set `id` keeping how the molecules in 3D it was laid out for were turned then (`WorkflowSet.turned`): `turns` by the place of each in `ids`, none where none is said. */
export function holdTurned(doc: WorkspaceDocument, id: number, ids: readonly number[], turns: readonly (Turn3D | undefined)[] | undefined): WorkspaceDocument {
  const turned = Object.fromEntries(ids.flatMap((m, i) => (turns?.[i] ? [[m, turns[i]]] : []))) as Record<number, Turn3D>;
  return withSet(doc, id, ({ turned: _t, ...b }) => (Object.keys(turned).length ? { ...b, turned } : b));
}

/** `doc`, step `step` just run, with its sets keeping how what came in says each molecule is turned that is turned by hand and stays so (`WorkflowSet.turnSaid`): `said` by the turn it was put down with. */
export function holdTurnSaid(doc: WorkspaceDocument, step: number, said: ((turn: Turn3D) => Turn3D | undefined) | undefined): WorkspaceDocument {
  if (!said) return doc;
  for (const b of (doc.sets ?? []).filter((x) => x.made?.step === step && x.turned)) {
    const turnSaid = Object.fromEntries(Object.entries(b.turned!).flatMap(([m, turn]) => (said(turn) ? [[m, said(turn)!]] : []))) as Record<number, Turn3D>;
    if (Object.keys(turnSaid).length) doc = withSet(doc, b.id, (x) => ({ ...x, turnSaid }));
  }
  return doc;
}

/** `holdTurned` for a set laid out again as it stands: what came in said of each as its step ran (`WorkflowSet.turnSaid`) kept, for those turned by hand since. */
export function holdTurnedAgain(doc: WorkspaceDocument, id: number, ids: readonly number[], turns: readonly (Turn3D | undefined)[]): WorkspaceDocument {
  const was = doc.sets?.find((b) => b.id === id);
  const turnSaid = Object.fromEntries(ids.map((m) => [m, was?.turnSaid?.[m] ?? was?.turned?.[m] ?? [0, 0, 0, 1]]).filter(([, t], i) => String(t) !== String(turns[i] ?? [0, 0, 0, 1]))) as Record<number, Turn3D>;
  return withSet(holdTurned(doc, id, ids, turns), id, ({ turnSaid: _s, ...b }) => (b.made && Object.keys(turnSaid).length ? { ...b, turnSaid } : b));
}

/**
 * `doc` with set `id` holding, besides the structures drawn on the page
 * among its members, `rest` - those after them in the step's order that it
 * does not show (look `DRAWN_ON_PAGE`) - off the page, in the set itself
 * (`WorkflowSet.drawnCollection`).
 */
export function holdRest(doc: WorkspaceDocument, id: number, rest: readonly DrawnModel[]): WorkspaceDocument {
  return rest.length ? withSet(doc, id, (b) => ({ ...b, drawnCollection: [...rest] })) : doc;
}

/**
 * A step's result set holding what the step made itself, in its order - its
 * molecules in 3D (`WorkflowSet.collection`) or its structures drawn
 * (`WorkflowSet.drawnCollection`): none of the page's among its members.
 */
export function holdCollection(
  doc: WorkspaceDocument,
  id: number,
  held: { collection: NonNullable<WorkflowSet["collection"]> } | { drawnCollection: NonNullable<WorkflowSet["drawnCollection"]> },
  unread?: number,
): WorkspaceDocument {
  return withSet(doc, id, ({ unread: _u, collection: _c, drawnCollection: _d, heldIds: _h, turned: _t, turnSaid: _s, ...b }) => ({ ...b, members: [], ...held, ...(unread ? { unread } : {}) }));
}

/** How large a set holding a chart is made, on the page: its axes, labels and points. */
export const CHART_SET = { w: CHART_PX.w * PX + 2 * SET_PAD, h: SET_TOP + CHART_PX.h * PX + SET_PAD };

/** How large a set holding a number is made, on the page: its title and its value, on one line, as an empty set's is. */
export const NUMBER_SET = { w: 220 * PX + 2 * SET_PAD, h: SET_TOP };

/** A step's result set holding a number it gave (`WorkflowSet.number`): nothing on the page among its members. */
export function holdNumber(doc: WorkspaceDocument, id: number, number: NumberValue): WorkspaceDocument {
  return withSet(doc, id, ({ collection: _c, unread: _u, chart: _h, table: _t, ...b }) => ({ ...b, members: [], number }));
}

/** A step's result set holding nothing: no members, and no chart, table, number or molecules held in it - as a step that had nothing to work on leaves it (run `ranEmpty`). */
export function holdNothing(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  return withSet(doc, id, ({ collection: _c, drawnCollection: _d, unread: _u, chart: _h, table: _t, number: _n, turned: _w, turnSaid: _s, ...b }) => ({ ...b, members: [] }));
}

/** A step's result set holding a chart it made (`WorkflowSet.chart`): nothing on the page among its members, and no molecules of its own. */
export function holdChart(doc: WorkspaceDocument, id: number, chart: ChartValue | DiagramValue): WorkspaceDocument {
  return withSet(doc, id, ({ collection: _c, unread: _u, ...b }) => ({ ...b, members: [], chart }));
}

/** A step's result set holding a table it made (`WorkflowSet.table`; an Atom map's bond changes): nothing on the page among its members, and no molecules of its own. */
export function holdTable(doc: WorkspaceDocument, id: number, table: Table): WorkspaceDocument {
  return withSet(doc, id, ({ collection: _c, unread: _u, ...b }) => ({ ...b, members: [], table }));
}

/** A result set of structures drawn with the atoms its step put on the page (`WorkflowSet.put`) - none, where it put none. */
export function heldPut(doc: WorkspaceDocument, id: number, atoms: readonly number[]): WorkspaceDocument {
  return withSet(doc, id, ({ put: _was, ...b }) => (atoms.length ? { ...b, put: [...atoms] } : b));
}

/** A step's result set kept in the workspace's file, or not (*Don't keep in the file*): a chemist's set is always kept. */
/** A step's jobs' raw outputs kept in the workspace's file, or not (*Don't keep raw outputs*, workflow/keptJobs). */
export function keepRawOutputs(doc: WorkspaceDocument, id: number, keep: boolean): WorkspaceDocument {
  return {
    ...doc,
    steps: (doc.steps ?? []).map((s) => {
      if (s.id !== id) return s;
      const { keepRaw: _, ...rest } = s;
      return keep ? rest : { ...rest, keepRaw: false as const };
    }),
  };
}

export function keepSet(doc: WorkspaceDocument, id: number, keep: boolean): WorkspaceDocument {
  const set = doc.sets?.find((b) => b.id === id);
  if (!set?.made || (set.keep !== false) === keep) return doc;
  const { keep: _was, ...rest } = set;
  return { ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? (keep ? rest : { ...rest, keep: false as const }) : b)) };
}

/**
 * `doc` with a step's result set opened to be seen on the page, or closed
 * again (`WorkflowSet.opened`, workflow/held): its exit wired on, it is laid
 * out as it opens and held as it closes, as the edit settles. A set no step
 * made, as it was.
 */
export function openedSet(doc: WorkspaceDocument, id: number, open: boolean): WorkspaceDocument {
  const set = doc.sets?.find((b) => b.id === id);
  if (!set?.made || !!set.opened === open) return doc;
  const { opened: _was, ...rest } = set;
  return { ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? (open ? { ...rest, opened: true as const } : rest) : b)) };
}

/** A chemist's set named anew - a step's set is named for what made it - its name taken away where the new one is empty. */
export function renameSet(doc: WorkspaceDocument, id: number, name: string): WorkspaceDocument {
  const set = doc.sets?.find((b) => b.id === id);
  if (!set || set.made || (set.name ?? "") === name.trim()) return doc;
  const { name: _was, ...rest } = set;
  const next = name.trim() ? { ...rest, name: name.trim() } : rest;
  return { ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? next : b)) };
}

function withSet(doc: WorkspaceDocument, id: number, change: (b: WorkflowSet) => WorkflowSet): WorkspaceDocument {
  const sets = doc.sets ?? [];
  const i = sets.findIndex((b) => b.id === id);
  if (i < 0) return doc;
  const next = change(sets[i]);
  return next === sets[i] ? doc : { ...doc, sets: sets.map((b, k) => (k === i ? next : b)) };
}

/** A set's frame, sized anew. */
export function resizeSet(doc: WorkspaceDocument, id: number, frame: Frame): WorkspaceDocument {
  const f = framed(frame);
  return withSet(doc, id, (b) => (b.x0 === f.x0 && b.y0 === f.y0 && b.x1 === f.x1 && b.y1 === f.y1 ? b : { ...b, ...f }));
}

/** A set's frame fitted to `frame`, its sides sized out by hand as `sized` says (none: none). */
export function fitSet(doc: WorkspaceDocument, id: number, frame: Frame, sized: WorkflowSet["sized"]): WorkspaceDocument {
  const out = resizeSet(doc, id, frame);
  return withSet(out, id, (b) => {
    if (!sized && !b.sized) return b;
    if (sized && b.sized && (["x0", "x1", "y0", "y1"] as const).every((k) => b.sized![k] === sized[k])) return b;
    const { sized: _was, ...rest } = b;
    return sized ? { ...rest, sized } : rest;
  });
}

/**
 * A set moved by (dx, dy), with all it holds: the structures drawn, the molecules in 3D and the pictures inside it - or several sets at
 * once, what two of them hold moved once.
 */
export function moveSet(doc: WorkspaceDocument, id: number | readonly number[], dx: number, dy: number): WorkspaceDocument {
  const ids = new Set(typeof id === "number" ? [id] : id);
  const sets = (doc.sets ?? []).filter((b) => ids.has(b.id));
  if (!sets.length || (dx === 0 && dy === 0)) return doc;
  const held = sets.map((b) => setMembers(doc, b));
  const atoms = new Set(held.flatMap((h) => h.structures.flat()));
  const moved = new Set(held.flatMap((h) => h.molecules));
  const shown = new Set(held.flatMap((h) => h.pictures));
  return {
    ...doc,
    sets: doc.sets!.map((b) => (ids.has(b.id) ? { ...b, x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy } : b)),
    model: atoms.size ? { ...doc.model, atoms: doc.model.atoms.map((a) => (atoms.has(a.id) ? { ...a, x: a.x + dx, y: a.y + dy } : a)) } : doc.model,
    molecules3d: moved.size ? (doc.molecules3d ?? []).map((m) => (moved.has(m.id) ? { ...m, at: { ...m.at, x: m.at.x + dx, y: m.at.y + dy } } : m)) : doc.molecules3d,
    pictures: shown.size ? (doc.pictures ?? []).map((p) => (shown.has(p.id) ? { ...p, x: p.x + dx, y: p.y + dy } : p)) : doc.pictures,
  };
}

/** `doc` without a set - and the wires from it: what it held stays where it is. */
export function removeSet(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const sets = (doc.sets ?? []).filter((b) => b.id !== id);
  if (sets.length === (doc.sets ?? []).length) return doc;
  return { ...doc, sets, wires: (doc.wires ?? []).filter((w) => !("set" in w.from && w.from.set === id)) };
}

/** `doc` with a step of `kind`, done by `by` - Meno, or a plugin - whose card's top left is at (x, y); it is numbered `nextWorkflowId`. `outside`: its exits' sets out of every conversation's frame (`withExits`). */
export function addStep(doc: WorkspaceDocument, kind: StepKind, x: number, y: number, options?: OptionValues, by?: string, outside = false): WorkspaceDocument {
  const id = idOf(doc);
  // (a Repeat put down alone: an empty frame of room for a few steps, its card at its top left - steps dragged in join it)
  const frame = kind === "repeat" ? { frame: { w: REPEAT_EMPTY.w, h: REPEAT_EMPTY.h } } : {};
  const step: WorkflowStep = { id, kind, x, y, ...(by ? { by } : {}), ...(options && Object.keys(options).length ? { options } : {}), ...frame };
  return withExits({ ...doc, nextWorkflowId: id + 1, steps: [...(doc.steps ?? []), step] }, id, outside);
}

/**
 * `doc` with a step of `kind` added from a set - a wire drawn out of it,
 * `from`, let go on empty space at (x, y), the step chosen there - and
 * wired from it into the first of its inputs that takes what it gives
 * (`connect`), in one edit: its card where the wire was let go - the input
 * it is wired into at that point, (x, y) being where the first input would
 * lie - or at the nearest place clear of what is there (place `placeNearest`),
 * from a step's exit or a set the chemist made alike. Where none of its
 * inputs takes it, unwired, where it was let go (place `placeCard`).
 */
export function addStepFrom(doc: WorkspaceDocument, kind: StepKind, from: WireEnd, x: number, y: number, options?: OptionValues, by?: string, outside = false): WorkspaceDocument {
  const id = idOf(doc);
  // (the input it would be wired into, by the step alone - its exits are placed by where it goes)
  const bare: WorkspaceDocument = { ...doc, nextWorkflowId: id + 1, steps: [...(doc.steps ?? []), { id, kind, x, y, ...(by ? { by } : {}) }] };
  const port = connect(bare, from, id).wires?.find((w) => w.to.step === id)?.to.port;
  // (the wire ends where it was let go: the card as far down as its input is below the first)
  const input = inputPlace(kind, port);
  const at = port ? placeNearest(doc, input.right ? x - CARD_W : x, y + portDown(input.k) - PORT_DOWN, selfOfWire(doc, from)) : placeCard(doc, x, y, { x, y });
  const added = addStep(doc, kind, at.x, at.y, options, by, outside);
  return port ? connect(added, from, id, port) : added;
}

/**
 * `doc` with a set for each of a step's exits it has none for: every exit is
 * a result set of its own, made with the step and empty until it runs, so
 * that what a step will give can be wired on before it has run
 * (docs/WORKFLOWS-FOUNDATION.md, *Steps, ports and exits*). Each stands to
 * the right of the card, the first level with its top and a second under
 * it, half as high - or lower, where something is there already: clear of
 * the page's sets, cards, structures, molecules and wires (place
 * `placeBelow`). Of a card in a conversation's frame they stand in it with
 * the card - or, `outside`, the person having put the card there, out of
 * every such frame: what a step gives goes into one by the person's
 * own drag alone (docs/CONVERSATIONS.md, *The frame is its scope*).
 */
export function withExits(doc: WorkspaceDocument, stepId: number, outside = false): WorkspaceDocument {
  const step = doc.steps?.find((s) => s.id === stepId);
  if (!step) return doc;
  let next = doc;
  let top = step.y;
  // (beside a card with inputs under its exits, past their names and a lane for each port's wires: exitNames `gapPast`)
  const gap = rightInputs(step.kind) ? gapPast(step.kind) : GAP;
  for (const exit of exitsOf(step.kind)) {
    const high = exit.of ? CARD_H / 2 : CARD_H;
    const was = resultOf(next, step.id, exit.id);
    // (holding nothing yet: what lies under a new frame is not what its step made - made first, then placed as itself, its line
    //  from its own exit's port: place `lineFrom`)
    if (!was) {
      const setId = next.nextWorkflowId ?? 1;
      next = holdMembers(addSet(next, frameAt(step.x + CARD_W + gap, top, CARD_W, high), { step: step.id, exit: exit.id }), setId, []);
      const frame = placeBelow(next, step.x + CARD_W + gap, top, CARD_W, high, { step: step.id, set: setId, outside, within: { x: step.x + CARD_W / 2, y: step.y - cardHighOf(step.kind) / 2 } });
      next = resizeSet(next, setId, frame);
      top = frame.y0 - BETWEEN;
    } else top = was.y0 - BETWEEN;
  }
  return next;
}

function withStep(doc: WorkspaceDocument, id: number, change: (s: WorkflowStep) => WorkflowStep): WorkspaceDocument {
  const steps = doc.steps ?? [];
  const i = steps.findIndex((s) => s.id === id);
  if (i < 0) return doc;
  const next = change(steps[i]);
  return next === steps[i] ? doc : { ...doc, steps: steps.map((s, k) => (k === i ? next : s)) };
}

export function moveStep(doc: WorkspaceDocument, id: number, x: number, y: number): WorkspaceDocument {
  const was = doc.steps?.find((s) => s.id === id);
  // (a Repeat moved with the steps it holds, by as much: its frame round them as it was)
  if (was?.kind === "repeat" && was.holds?.length && (was.x !== x || was.y !== y)) {
    const [dx, dy] = [x - was.x, y - was.y];
    const held = new Set(was.holds);
    let d: WorkspaceDocument = { ...doc, steps: doc.steps!.map((s) => (s.id === id ? { ...s, x, y } : held.has(s.id) ? { ...s, x: s.x + dx, y: s.y + dy } : s)) };
    // (and the sets those steps give, with what they hold: inside its frame as they were - found in review)
    for (const b of doc.sets ?? []) if (b.made && held.has(b.made.step)) d = moveSet(d, b.id, dx, dy);
    return d;
  }
  return withStep(doc, id, (s) => (s.x === x && s.y === y ? s : { ...s, x, y }));
}

/** A step's options changed - or its kind, to another who does it fills, with the options it takes for that one. */
export function updateStep(doc: WorkspaceDocument, id: number, patch: { options?: OptionValues; kind?: StepKind; bound?: Bound }): WorkspaceDocument {
  return withStep(doc, id, (s) => {
    const next: WorkflowStep = { ...s, ...(patch.kind ? { kind: patch.kind } : {}), ...(patch.options ? { options: patch.options } : {}) };
    // (the options taken from a property: as given - none left, none kept)
    if (patch.bound) {
      if (Object.keys(patch.bound).length) next.bound = patch.bound;
      else delete next.bound;
    }
    return JSON.stringify(next) === JSON.stringify(s) ? s : next;
  });
}

/** What a step did when it ran, kept with it. */
export function setRan(doc: WorkspaceDocument, id: number, ran: NonNullable<WorkflowStep["ran"]>): WorkspaceDocument {
  return withStep(doc, id, (s) => ({ ...s, ran: withDrawn(doc, s, ran) }));
}

/**
 * A run with what its structures drawn were (`StepRan.on`): as it says - an earlier run shown again - else as they come in now, where that
 * is what it ran on. One redrawn while it ran is known as the run began (`withRanOn`). None with a run that failed: how a structure is
 * drawn may be why.
 */
function withDrawn(doc: WorkspaceDocument, step: WorkflowStep, { on: own, ...ran }: StepRan): StepRan {
  const by = byOf(step);
  const on = !ran.ok ? undefined : (own ?? (inputKey(doc, step, by) === ran.input ? ranOn(doc, step, by) : undefined));
  return on ? { ...ran, on } : ran;
}

/** What a step's structures drawn were as a run of it began, on what `key` says, not before `at`: put with that run, their identities known since. */
export function withRanOn(doc: WorkspaceDocument, id: number, key: string, at: number, on: RanOn): WorkspaceDocument {
  return withStep(doc, id, (s) => (s.ran?.ok && s.ran.input === key && s.ran.at >= at && JSON.stringify(s.ran.on) !== JSON.stringify(on) ? { ...s, ran: { ...s.ran, on } } : s));
}

/** A step's earlier runs, newest first - none, where it keeps none. */
export function withStepRuns(doc: WorkspaceDocument, id: number, runs: StepRunKept[]): WorkspaceDocument {
  return withStep(doc, id, (s) => {
    if (runs.length) return { ...s, runs };
    if (!s.runs) return s;
    const { runs: _r, ...rest } = s;
    return rest;
  });
}

/** A step's run while its jobs wait or run - or, ended, none: the step as it was otherwise. */
export function setRunning(doc: WorkspaceDocument, id: number, running: WorkflowStep["running"]): WorkspaceDocument {
  return withStep(doc, id, (s) => {
    if (running) return { ...s, running };
    if (!s.running) return s;
    const { running: _r, ...rest } = s;
    return rest;
  });
}

/** The steps running in `now` that `then` - what an undo or a redo would come to - has not: an undo that takes them away asks first, as deleting them does. */
export function runningGone(now: WorkspaceDocument, then: WorkspaceDocument | undefined): WorkflowStep[] {
  if (!then) return [];
  return (now.steps ?? []).filter((s) => s.running && !(then.steps ?? []).some((x) => x.id === s.id));
}

/**
 * `doc` without a step and the wires into it. A set its exits made that
 * holds something - molecules on the page, or a large set's own
 * (`collection`) - stays, with what it holds: a set like any the chemist
 * drew (of conformers, where its molecules' frames are a conformer search's:
 * entries `holdsOf`), and the wires out of it with it; one that holds
 * nothing - its step never ran, or gave nothing there - goes with the step,
 * and the wires out of it: an empty frame the chemist never drew is not
 * left behind. A set that stays and was kept out of the workspace's file
 * (*Don't keep in the file*) is kept in it in full from then on: the step
 * that could make its molecules again is gone, and a chemist's set is
 * always kept.
 */
export function removeStep(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const steps = (doc.steps ?? []).filter((s) => s.id !== id);
  if (steps.length === (doc.steps ?? []).length) return doc;
  const empty = new Set((doc.sets ?? []).filter((b) => b.made?.step === id && !b.members?.length && !b.collection?.length && !b.drawnCollection?.length && !b.unread).map((b) => b.id));
  return {
    ...doc,
    steps,
    wires: (doc.wires ?? []).filter((w) => w.to.step !== id && !empty.has(w.from.set)),
    // (a set it made, kept, a chemist's - and kept in the file in full, its *Don't keep in the file* gone with the step that could make it again, and the atoms it put on the page the chemist's, no run to take them away)
    sets: (doc.sets ?? []).filter((b) => !empty.has(b.id)).map((b) => (b.made?.step === id ? (({ made: _m, keep: _k, put: _p, ...rest }) => rest)(b) : b)),
  };
}

/**
 * `doc` with a wire from `from` into the step `to`, beside any it has there
 * already - several wires into one input give it what each set holds, in
 * the order they lie on the page (flow `inputOf`) - where it may go there
 * (flow `canWire`). The same port wired in again changes nothing - a set
 * of a PDF's compounds' own port and its *To check* are two (flow
 * `wiredMembers`); one wire takes another's place only as the chemist
 * takes that one out.
 */
export function connect(doc: WorkspaceDocument, from: WireEnd, to: number, into?: string): WorkspaceDocument {
  // (no input named: the first of the step's that takes what comes)
  const step = doc.steps?.find((s) => s.id === to);
  const inputs = step ? inputsFor(step.kind, byOf(step)) : undefined;
  if (inputs && !inputs.length) return doc;
  const port = into ?? (inputs ? (inputs.find((p) => canWire(doc, from, to, p.id))?.id ?? inputs[0].id) : ONE_INPUT);
  if (!canWire(doc, from, to, port)) return doc;
  if (wiresInto(doc, to, port).some((w) => sameEnd(w.from, from))) return doc;
  const id = idOf(doc);
  return { ...doc, nextWorkflowId: id + 1, wires: [...(doc.wires ?? []), { id, from: { set: from.set, ...(from.exit ? { exit: from.exit } : {}) }, to: { step: to, port } }] };
}

export function removeWire(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const wires = (doc.wires ?? []).filter((w) => w.id !== id);
  return wires.length === (doc.wires ?? []).length ? doc : { ...doc, wires };
}

/** A Repeat's frame put down alone: room for three cards across and two down, beside its own. */
export const REPEAT_EMPTY = { w: 4 * CARD_W + 5 * GAP, h: 3 * CARD_H + 4 * GAP };

/**
 * `doc` with a Repeat made round steps `ids` (*Repeat these steps*): its card above them, its frame round them all, and each wire
 * that crossed their edge routed through it in the same edit - a wire into one's first input from outside goes to *In*, and *This pass*
 * to that step; one from a set of theirs to a step outside lands on *Done*, and *Out* goes to that step. A later input - a Reference -
 * keeps its wire from outside, read the same every pass. Where what comes in is more than one set, or none of the steps is left, nothing.
 */
export function repeatAround(doc: WorkspaceDocument, ids: readonly number[]): WorkspaceDocument {
  const made = repeatMade(doc, ids);
  return made && "doc" in made ? made.doc : doc;
}

/**
 * `repeatAround`'s Repeat, or why it is not made, in words: what comes into the steps is more than one set, or a set *In* does not take
 * (structures drawn: a Repeat runs on molecules in 3D) - never made with the wire that crossed its edge lost. None where there is
 * nothing to make it round: no step, or one a Repeat holds already.
 */
export function repeatMade(doc: WorkspaceDocument, ids: readonly number[]): { doc: WorkspaceDocument } | { why: string } | null {
  const inner = (doc.steps ?? []).filter((s) => ids.includes(s.id) && s.kind !== "repeat");
  if (!inner.length || (doc.steps ?? []).some((s) => s.kind === "repeat" && s.holds?.some((h) => ids.includes(h)))) return null;
  const held = new Set(inner.map((s) => s.id));
  const made = new Map((doc.sets ?? []).flatMap((b) => (b.made ? [[b.id, b.made.step] as const] : [])));
  const insideSet = (set: number) => held.has(made.get(set) ?? -1);
  const wires = doc.wires ?? [];
  const firstOf = (step: number) => {
    const s = doc.steps!.find((x) => x.id === step)!;
    return inputsFor(s.kind, byOf(s))[0]?.id ?? ONE_INPUT;
  };
  const comingIn = wires.filter((w) => held.has(w.to.step) && !insideSet(w.from.set) && w.to.port === firstOf(w.to.step));
  if (new Set(comingIn.map((w) => `${w.from.set}:${w.from.exit ?? ""}`)).size > 1) return { why: "More than one set comes into these steps: a Repeat takes one, by its In" };
  const goingOut = wires.filter((w) => !held.has(w.to.step) && insideSet(w.from.set));
  // (its card above theirs, at the frame's top left - never out to their left, where what comes in to them stands - and its frame
  //  round all of them, no wider than they are and a gap: the page's y runs up, a card's top its y, its foot below it)
  //  (the sets their exits give round with them: what they make is inside it, found in the GUI check)
  //  (those drawn on the page: one held off it - an exit of theirs nothing is wired from - takes no room, found in the GUI check)
  const unseen = unseenSets(doc);
  const theirs = (doc.sets ?? []).filter((b) => insideSet(b.id) && !unseen.has(b.id));
  const x0 = Math.min(...inner.map((s) => s.x)) - GAP;
  const top = Math.max(...inner.map((s) => s.y), ...theirs.map((b) => b.y1)) + 2 * GAP + cardHighOf("repeat");
  const x1 = Math.max(x0 + CARD_W + 2 * GAP, ...inner.map((s) => s.x + CARD_W + GAP), ...theirs.map((b) => b.x1 + GAP));
  const foot = Math.min(...inner.map((s) => s.y - cardHighOf(s.kind)), ...theirs.map((b) => b.y0)) - 2 * GAP;
  const id = idOf(doc);
  let d = addStep(doc, "repeat", x0, top, undefined, "meno");
  d = { ...d, steps: d.steps!.map((s) => (s.id === id ? { ...s, frame: { w: x1 - x0, h: Math.max(top - foot, cardHighOf("repeat") + 2 * GAP) }, holds: inner.map((x) => x.id) } : s)) };
  // (what comes in must go into its In: a set In does not take is said, never dropped)
  if (comingIn.length && !canWire(d, comingIn[0].from, id, "in")) {
    return { why: `What comes into these steps cannot go into a Repeat: ${wireRefusal(d, comingIn[0].from, id, "in") ?? "In does not take it"}` };
  }
  const exit = (e: string) => d.sets!.find((b) => b.made?.step === id && b.made.exit === e)!.id;
  // (its Out outside its frame, to the right of it, level with its card - never across its edge, found in the GUI check)
  const out = d.sets!.find((b) => b.id === exit("reached"))!;
  d = resizeSet(d, out.id, placeBelow(d, x1 + GAP, top, out.x1 - out.x0, out.y1 - out.y0, { set: out.id }));
  // (what crossed its edge taken away, then routed through it)
  for (const w of [...comingIn, ...goingOut]) d = removeWire(d, w.id);
  if (comingIn.length) d = connect(d, comingIn[0].from, id, "in");
  for (const w of comingIn) d = connect(d, { set: exit("out") }, w.to.step, w.to.port);
  for (const set of new Set(goingOut.map((w) => w.from.set))) d = connect(d, { set }, id, "done");
  for (const w of goingOut) d = connect(d, { set: exit("reached") }, w.to.step, w.to.port);
  return { doc: d };
}

/**
 * Each Repeat's steps as its frame now holds them (workflow/repeat): a step whose card's middle lies inside the frame - from the
 * Repeat's card's top left, `frame` wide and high - in reading order, no Repeat among them (one inside another is not made). Dragged
 * into the frame, a step joins it; dragged out, it leaves - as a set's members do.
 */
export function repeatsSettled(doc: WorkspaceDocument): WorkspaceDocument {
  const steps = doc.steps ?? [];
  if (!steps.some((s) => s.kind === "repeat" && s.frame)) return doc;
  let changed = false;
  // (each step held by one Repeat alone: of the frames round its card's middle, the smallest - the same size, the first made)
  const frames = steps.filter((r) => r.kind === "repeat" && r.frame);
  const holder = new Map<number, number>();
  for (const s of steps) {
    if (s.kind === "repeat") continue;
    // (its card's middle: the page's y runs up, so half its height below its top)
    const mx = s.x + CARD_W / 2;
    const my = s.y - cardHighOf(s.kind) / 2;
    const round = frames.filter((r) => mx > r.x && mx < r.x + r.frame!.w && my < r.y && my > r.y - r.frame!.h);
    round.sort((p, q) => p.frame!.w * p.frame!.h - q.frame!.w * q.frame!.h || p.id - q.id);
    if (round.length) holder.set(s.id, round[0].id);
  }
  const next = steps.map((r) => {
    if (r.kind !== "repeat" || !r.frame) return r;
    const inside = steps
      .filter((s) => holder.get(s.id) === r.id)
      // (in reading order: the highest first - the page's y runs up - then left to right)
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map((s) => s.id);
    if (JSON.stringify(inside) === JSON.stringify(r.holds ?? [])) return r;
    changed = true;
    const { holds: _was, ...rest } = r;
    return inside.length ? { ...rest, holds: inside } : rest;
  });
  return changed ? { ...doc, steps: next } : doc;
}

/**
 * `doc` after an edit, each set's members as the edit leaves them
 * (docs/WORKFLOWS-FOUNDATION.md, *Members are explicit*): the frame's
 * gesture is the edit.
 * - A member gone from the page is gone from the set; a structure member
 *   follows its atoms - drawn on, split, joined to another.
 * - What the edit took out of a frame - its middle inside the frame before
 *   and outside it now, moved or the frame resized - leaves the set.
 * - What the edit brought into a chemist's set - outside before (or not
 *   there at all) and inside now - joins it, at its place in reading order
 *   among the members - but not what the edit left where it was and only
 *   sized the frame over. A step's result set takes in nothing: what it
 *   holds is its step's.
 * - What stays inside or outside keeps its place, or its absence: moved
 *   within the frame, a member keeps its place in the order.
 * - An ion the edit put beside its counter-ion in a chemist's set - drawn
 *   there, brought in, or moved within it - is one member with it
 *   (chem/saltsDrawn); two an older set holds as two stay two until then.
 * A set with no members yet (one read from a file saved before sets kept
 * them) holds what lies inside its frame, once.
 */
export function membersSettled(doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument {
  if (!doc.sets?.length) return doc;
  const samePage = doc.model === before.model && doc.molecules3d === before.molecules3d && doc.pictures === before.pictures;
  if (samePage && doc.sets === before.sets) return doc;
  const now = placesOf(doc);
  const wasAtom = new Map(before.model.atoms.map((a) => [a.id, a]));
  const wasMiddle = (ids: readonly number[]) => {
    const at = ids.flatMap((id) => (wasAtom.has(id) ? [wasAtom.get(id)!] : []));
    return at.length ? { x: at.reduce((s, a) => s + a.x, 0) / at.length, y: at.reduce((s, a) => s + a.y, 0) / at.length } : null;
  };
  const was = placesOf(before);
  let changed = false;
  const sets = doc.sets.map((set) => {
    if (!set.members) {
      changed = true;
      return membersLying(doc, set);
    }
    const prior = before.sets?.find((b) => b.id === set.id);
    if (samePage && prior && prior.x0 === set.x0 && prior.x1 === set.x1 && prior.y0 === set.y0 && prior.y1 === set.y1 && prior.members === set.members) return set;
    // (each member as the page has it now: a structure as the structures that hold its atoms, in its place)
    const salted = prior && !set.made && !set.collection && !set.table && !set.number ? ionsMet(doc, before, prior, set, now.structures) : null;
    const held = setMembers(doc, salted ? { ...set, members: salted.members } : set);
    const byId = new Map(doc.model.atoms.map((a) => [a.id, a]));
    // (`stays`: still in the frame - a structure while any of its atoms is, so only one dragged wholly out leaves, its frame growing round
    //  one left half in (backlog 232); a molecule or a picture while its middle is)
    type Placed = { member: Member; at: { x: number; y: number }; wasIn: boolean; stays?: boolean };
    const atomAt = new Map(doc.model.atoms.map((a) => [a.id, a]));
    const nowAt = new Map(now.structures.map((s) => [s.ids[0], s]));
    const list: Placed[] = [
      ...held.structures.map((ids, i) => {
        const own = nowAt.get(ids[0])!;
        const at = own.ids.length === ids.length ? own.at : middleOfAtoms(byId, ids);
        // (with its record: a step's, which a structure keeps however it moves - and its lasting id, given where it has none)
        const stays = ids.some((id) => atomAt.has(id) && inside(set, atomAt.get(id)!));
        // (in before the edit by the same test: any of its atoms in the frame - so a drag that takes its middle out first, an atom still
        //  in, and then the rest, takes it out; found in the GUI run)
        const wasIn = !!prior && ids.some((id) => wasAtom.has(id) && inside(prior, wasAtom.get(id)!));
        return { member: structureMember(ids, memberRecord(held.records[i], doc.model, ids, set.id)), at, wasIn, stays };
      }),
      ...held.molecules.map((id) => {
        const w = was.molecules.get(id);
        return { member: { molecule: id } as Member, at: now.molecules.get(id)!, wasIn: !!(prior && w && inside(prior, w)) };
      }),
      ...held.pictures.map((id) => {
        const w = was.pictures.get(id);
        return { member: { picture: id } as Member, at: now.pictures.get(id)!, wasIn: !!(prior && w && inside(prior, w)) };
      }),
    ];
    // (members in the order the set had them: structures, molecules and pictures interleaved as listed)
    const rank = new Map<string, number>();
    set.members.forEach((m, k) => {
      if ("structure" in m) m.structure.forEach((id) => rank.set(`s${id}`, rank.get(`s${id}`) ?? k));
      else rank.set("molecule" in m ? `m${m.molecule}` : `p${m.picture}`, k);
    });
    const keyOf = (m: Member) => ("structure" in m ? Math.min(...m.structure.map((id) => rank.get(`s${id}`) ?? Infinity)) : (rank.get("molecule" in m ? `m${m.molecule}` : `p${m.picture}`) ?? Infinity));
    list.sort((p, q) => keyOf(p.member) - keyOf(q.member));
    // what the edit took out
    let kept = prior ? list.filter((p) => !(p.wasIn && !(p.stays ?? inside(set, p.at)))) : list;
    // what the edit brought into a chemist's set, each at its place in reading order - but one that holds its molecules itself (a large set its step left), or a table or a number, which takes in nothing: what it holds is its own
    if (!set.made && !set.collection && !set.table && !set.number && prior) {
      const isMember = new Set(kept.map((p) => ("structure" in p.member ? `s${p.member.structure[0]}` : "molecule" in p.member ? `m${p.member.molecule}` : `p${p.member.picture}`)));
      const heldAtoms = new Set(held.structures.flat());
      // (a frame sized by hand over a thing takes it not in: only what the edit moved, drew or put down joins - what it was sized over is
      //  eased out of it as the pointer is let go, as out of any frame that grows: workflow/fitFrames `pushedOut`)
      const sized = prior.x1 - prior.x0 !== set.x1 - set.x0 || prior.y1 - prior.y0 !== set.y1 - set.y0;
      const wasMolecule = sized ? new Map((before.molecules3d ?? []).map((m) => [m.id, m])) : null;
      const wasPicture = sized ? new Map((before.pictures ?? []).map((p) => [p.id, p])) : null;
      const untouched = (member: Member) =>
        "structure" in member ? member.structure.every((id) => wasAtom.get(id) === atomAt.get(id)) : "molecule" in member ? wasMolecule!.get(member.molecule) === doc.molecules3d?.find((m) => m.id === member.molecule) : wasPicture!.get(member.picture) === doc.pictures?.find((q) => q.id === member.picture);
      const add = (member: Member, at: { x: number; y: number }, w: { x: number; y: number } | null | undefined) => {
        if (!inside(set, at) || (w && inside(prior, w)) || (sized && untouched(member))) return;
        const k = kept.findIndex((p) => readingOrder(at, p.at) < 0);
        const entry = { member, at, wasIn: false };
        kept = k < 0 ? [...kept, entry] : [...kept.slice(0, k), entry, ...kept.slice(k)];
      };
      for (const s of salted?.fresh ?? now.structures) if (!s.ids.some((id) => heldAtoms.has(id))) add(structureMember(s.ids, memberRecord(undefined, doc.model, s.ids, set.id)), s.at, wasMiddle(s.ids));
      for (const [id, at] of now.molecules) if (!isMember.has(`m${id}`)) add({ molecule: id }, at, was.molecules.get(id));
      for (const [id, at] of now.pictures) if (!isMember.has(`p${id}`)) add({ picture: id }, at, was.pictures.get(id));
    }
    const members = kept.map((p) => p.member);
    if (sameMembers(members, set.members)) return set;
    changed = true;
    return { ...set, members };
  });
  return changed ? { ...doc, sets } : doc;
}

/** `doc` with each set that has no members yet - one read from a file saved before sets kept them - holding what lies inside its frame: read once, as the workspace opens. */
export function membersFound(doc: WorkspaceDocument): WorkspaceDocument {
  if (!doc.sets?.some((b) => !b.members)) return doc;
  return { ...doc, sets: doc.sets.map((b) => (b.members ? b : membersLying(doc, b))) };
}

/**
 * A set holding what lies inside its frame: each structure a copy carried a
 * record for (`WorkflowSet.carried`) - the same atoms - with that record,
 * of the structure as it is drawn now; each with a lasting id of its own (a
 * copy carries none: workflow/parts `partsOf`).
 */
function membersLying(doc: WorkspaceDocument, { carried, ...set }: WorkflowSet): WorkflowSet {
  const lying = lyingTogether(doc, set);
  // (the ions of a salt a copy carried as members of their own, as an older set has them: so here too)
  const apart = (ids: readonly number[]) => {
    const of = new Set(ids);
    return carried?.some((x) => x.structure.length < ids.length && x.structure.every((id) => of.has(id)));
  };
  const structures = lying.structures.some(apart) ? lying.structures.flatMap((ids) => (apart(ids) ? piecesAmong(doc, ids) : [ids])) : lying.structures;
  const found = { ...lying, structures };
  const records = found.structures.map((ids) => {
    const of = new Set(ids);
    const c = carried?.find((x) => x.structure.length === ids.length && x.structure.every((id) => of.has(id)));
    return memberRecord(c && (c.record.of ? recordOn(c.record, doc.model, ids) : c.record), doc.model, ids, set.id);
  });
  return { ...set, members: membersOf({ ...found, records }) };
}

/** The structures drawn that `ids` are the atoms of, each by itself (chem/pieces `structuresOf`). */
function piecesAmong(doc: WorkspaceDocument, ids: readonly number[]): number[][] {
  const of = new Set(ids);
  return placesOf(doc).structures.flatMap((s) => (of.has(s.ids[0]) ? [s.ids] : []));
}

/**
 * The members of a chemist's set, where an edit put ions of one salt beside one another in its frame - one drawn there, brought in, or
 * moved within it: the first member that holds one of them given them all, so that they are read as one; and the page's structures, with a
 * salt whose ions are all new to the set one of them (`fresh`). Null where it put none: ions that stood by one another before the edit
 * stay as the set has them.
 */
function ionsMet(doc: WorkspaceDocument, before: WorkspaceDocument, prior: WorkflowSet, set: WorkflowSet, pieces: ReturnType<typeof placesOf>["structures"]): { members: Member[]; fresh: ReturnType<typeof placesOf>["structures"] } | null {
  if (doc.model === before.model && prior.x0 === set.x0 && prior.x1 === set.x1 && prior.y0 === set.y0 && prior.y1 === set.y1) return null;
  const held = setMembers(doc, set).structures;
  const heldAtoms = new Set(held.flat());
  const come = pieces.filter((s) => inside(set, s.at) && !s.ids.some((id) => heldAtoms.has(id)));
  const all = [...held, ...come.map((s) => s.ids)];
  const was = new Map(before.model.atoms.map((a) => [a.id, a]));
  const is = new Map(doc.model.atoms.map((a) => [a.id, a]));
  // (no ion of the set's drawn, moved or changed, and none new to it: nothing looked at further)
  const changed = (ids: readonly number[]) => ids.some((id) => signed(is.get(id)!)) && ids.some((id) => was.get(id) !== is.get(id));
  if (!held.some(changed) && !come.some((s) => s.ids.some((id) => signed(is.get(id)!)))) return null;
  const { one } = structuresTogether(doc, all);
  if (!one.length) return null;
  // (those of one salt already as the page was, that the set holds apart)
  const asked = new Set(all.flat());
  const earlier = placesOf(before).structures.flatMap((s) => (s.ids.some((id) => asked.has(id)) ? [s.ids] : []));
  const saltsThen = structuresTogether(before, earlier).one.map((g) => new Set(g.flatMap((k) => earlier[k])));
  const isHeld = (k: number) => k < held.length;
  const met = one.filter((g) => !g.some(isHeld) || !saltsThen.some((then) => g.every((k) => all[k].some((id) => then.has(id)))));
  if (!met.length) return null;
  let members = set.members!;
  for (const g of met) {
    const ids = g.flatMap((k) => all[k]);
    const of = new Set(ids);
    const first = members.findIndex((m) => "structure" in m && m.structure.some((id) => of.has(id)));
    if (first < 0) continue;
    members = members.map((m, k) => (k === first && "structure" in m ? { ...m, structure: [...m.structure.filter((id) => of.has(id)), ...ids.filter((id) => !m.structure.includes(id)), ...m.structure.filter((id) => !of.has(id))] } : m));
  }
  const alone = met.filter((g) => !g.some(isHeld));
  const inSalt = new Map(alone.flatMap((g) => g.map((k) => [come[k - held.length], g] as const)));
  const fresh = pieces.flatMap((s) => {
    const g = inSalt.get(s);
    if (!g) return [s];
    const ids = g.flatMap((k) => all[k]);
    return come[g[0] - held.length] === s ? [{ ...s, ids, at: middleOfAtoms(is, ids) }] : [];
  });
  return { members, fresh };
}

/** Whether an atom, or a label, says a charge. */
const signed = (a: Pick<Model["atoms"][number], "charge" | "el">) => !!a.charge || /[+-]/.test(a.el);

/** What lies inside a frame as a set made there holds it (`lyingTogether`), each structure with a lasting id of its own in set `id` (`memberRecord`). */
function lyingWithIds(doc: WorkspaceDocument, frame: Frame, id: number): ReturnType<typeof lyingTogether> & { records: DrawnRecord[] } {
  const found = lyingTogether(doc, frame);
  return { ...found, records: found.structures.map((ids) => memberRecord(undefined, doc.model, ids, id)) };
}

/** Whether two lists of members are the same, in the same order. */
function sameMembers(a: readonly Member[], b: readonly Member[]): boolean {
  return a.length === b.length && a.every((m, k) => JSON.stringify(m) === JSON.stringify(b[k]));
}

/** What made a set, said of it: the step, which of its exits, and what it holds. */
export function markMade(doc: WorkspaceDocument, id: number, made: NonNullable<WorkflowSet["made"]>): WorkspaceDocument {
  return withSet(doc, id, (b) => ({ ...b, made }));
}

/** The set a step's exit made, or - where the exit has none, a step read from a file written before its kind had it - one made now. */
export function setForExit(doc: WorkspaceDocument, step: WorkflowStep, exit: string): { doc: WorkspaceDocument; id: number } {
  const next = withExits(doc, step.id);
  return { doc: next, id: resultOf(next, step.id, exit)!.id };
}
