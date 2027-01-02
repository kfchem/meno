/**
 * How a workflow's parts are joined (docs/WORKFLOWS.md, *Wires*): what
 * each port gives, what may be wired to what, what comes into a step, and
 * what state a step is in.
 */
import { amendedState, amendsOf } from "../../../../lib/doc/document";
import type { PairsTaken } from "../../../../lib/fileForms";
import type { WorkspaceDocument } from "../document";
import type { DrawnModel, DrawnRecord, Member, Model, Molecule3D, RanAnew, RanOn, StepRan, Wire, WireEnd, WorkflowSet, WorkflowStep } from "../store/types";
import { compoundHash, compoundHashUntied } from "./compoundOf";
import { recordsWithRoles } from "./schemeRoles";
import { partOf } from "../chem/structuresIn";
import { readAnew } from "../chem/readSince";
import { LANDING, THIS_PASS } from "./repeat";
import { anewOf, compoundLetter, conformersOfOne, drawnHash, drawnKey, entryOfSet, framesOf, hash, holdsMolecules, holdsOf, ofThis, plainAmong, readingOrder, recordKey, setEntries, setMembers, setMolecules, type SetEntry } from "./entries";
import type { Property, ReadAnew } from "../../../../lib/entry";
import type { OptionValues } from "../../../../lib/options";
import type { HeldAnew } from "../utils/valuesReadAnew";
import { moleculesAsTable, WHAT_COLUMN, type ConstitutionOf, type Table } from "../../../../lib/table";
import { levelOf } from "../../../../lib/calc/output";
import { orderSaid } from "../../../../lib/chem/perception/graph";
import { comeTogether, exitOf, ONE_INPUT, readsAsTable, RESTRAINTS_INPUT, severalInputs, takenBy, takesNothing, type SetHolds, type SetKind, type ValueKind, isSetKind } from "./kinds";
import { beyondReach, byOf, doerStamp, inputsFor, optionsFor, presetsStamp, setName, stepValues, takesBy, takesNothingBy, windowMenos } from "./doers";
import { motionsKey } from "../utils/motions";
import { holdsCompounds, rowCheck } from "../utils/rowCheck";
import { answersStamp, ASK, SEVERAL, type RowIn } from "./asked";
import { CARRIER, UNSAID } from "./checkOptions";
import { entryDrawn, entryRow, type EntryIn } from "./entryRows";

export type Flow = Pick<WorkspaceDocument, "model" | "molecules3d" | "sets" | "steps" | "wires" | "pictures"> & Partial<Pick<WorkspaceDocument, "arrows" | "pluses">>;

export const stepOf = (doc: Flow, id: number): WorkflowStep | undefined => doc.steps?.find((s) => s.id === id);
export const findSet = (doc: Flow, id: number): WorkflowSet | undefined => doc.sets?.find((b) => b.id === id);

/** The wires into a step, into every one of its inputs. */
export const allWiresInto = (doc: Flow, step: number): Wire[] => (doc.wires ?? []).filter((w) => w.to.step === step);

/**
 * The wires into one of a step's inputs - where none is named, its first
 * (of a step not there, the one the first wire found goes into): never its
 * *Restraints* input, beside its first - in the order their sets lie on the page: top
 * to bottom, then left to right, by each frame's top left corner, as a
 * set's members are ordered (entries `readingOrder`); a step's exit by the
 * set it made. The order they were wired in is seen nowhere, and orders
 * nothing (docs/WORKFLOWS.md, *Several wires into one input*).
 */
export function wiresInto(doc: Flow, step: number, port?: string): Wire[] {
  const all = allWiresInto(doc, step);
  const s = port == null ? stepOf(doc, step) : undefined;
  const at = port ?? (s ? inputsFor(s.kind, byOf(s))[0]?.id : undefined) ?? all[0]?.to.port;
  const into = all.filter((w) => w.to.port === at);
  if (into.length < 2) return into;
  const corner = new Map(into.map((w) => [w.id, ((b) => (b ? { x: b.x0, y: b.y1 } : null))(findSet(doc, w.from.set))]));
  return [...into].sort((p, q) => {
    const [a, b] = [corner.get(p.id), corner.get(q.id)];
    // (a wire from no set there: last)
    return (a && b ? readingOrder(a, b) : a ? -1 : b ? 1 : 0) || p.id - q.id;
  });
}

/** The wire into a step's input wired in last - the one a press on its port picks up, of several - none where none is. */
export const newestWire = (doc: Pick<Flow, "wires">, step: number, port: string): Wire | undefined =>
  (doc.wires ?? []).reduce<Wire | undefined>((last, w) => (w.to.step === step && w.to.port === port && !(last && last.id > w.id) ? w : last), undefined);

/**
 * Whether a set holds no entries now - none on the page, none held off it; a table or a number is not empty - and is not a step's exit
 * that has not run, which will hold what its step gives. An exit whose step ended at once this time, nothing having come in (run
 * `ranEmpty`), has run: it holds nothing, of no kind - no kind is written on it, and it is never taken for the kind it would give.
 */
export function emptyNow(doc: Flow, set: WorkflowSet): boolean {
  if (set.table || set.number != null) return false;
  if (set.made && !set.made.holds && stepOf(doc, set.made.step)?.ran?.ok !== true) return false;
  const m = setMembers(doc, set);
  return !m.structures.length && !m.molecules.length && !set.collection?.length && !set.drawnCollection?.length;
}

/** The exit of a set of a PDF's compounds that gives the rows to check (`WireEnd`), and the name its port goes by on the page. */
export const TO_CHECK = "check" as const;
export const TO_CHECK_NAME = "To check";

/**
 * Whether a set gives from two ports - its own, and *To check*: a
 * chemist's set of a PDF's compounds (utils/rowCheck `holdsCompounds`), as
 * a step gives from an exit for each way its entries go. A step's exits
 * are each one already.
 */
export const setsAside = (set: WorkflowSet): boolean => !set.made && holdsCompounds(set);

/**
 * What a wire from `end` gives of the set `set`: its members (entries
 * `setMembers`) - of a set of a PDF's compounds (`setsAside`), from its own
 * port only the rows that need no check, and from *To check* only those
 * that do, by the rule its table's sign goes by (utils/rowCheck
 * `rowCheck`), each in the set's order. A row answered - edited, a
 * conversation's change kept, or said checked against the figure - goes
 * from the one to the other at once, as the sign goes. From *To check* of
 * any other set: nothing.
 */
export function wiredMembers(doc: Flow, end: WireEnd, set: WorkflowSet): ReturnType<typeof setMembers> {
  const check = end.exit === TO_CHECK;
  if (!setsAside(set)) return check ? { structures: [], records: [], molecules: [], pictures: [] } : setMembers(doc, set);
  const all = setMembers(doc, set);
  const keep = all.structures.map((ids, k) => (rowCheck(doc.model, ids, all.records[k]?.sources ?? []) != null) === check);
  return {
    structures: all.structures.filter((_, k) => keep[k]),
    records: all.records.filter((_, k) => keep[k]),
    // (anything else put in the set - a molecule in 3D - goes with what needs no check)
    molecules: check ? [] : all.molecules,
    pictures: check ? [] : all.pictures,
  };
}

/**
 * Whether what a wire from `end` gives holds no entries now (`emptyNow`): of
 * a set of a PDF's compounds, the rows its port gives (`wiredMembers`) -
 * *To check* with every row answered is empty, as is its own port with
 * every row to check.
 */
export function emptyAt(doc: Flow, end: WireEnd): boolean {
  const set = findSet(doc, end.set);
  if (!set) return false;
  if (!end.exit && !setsAside(set)) return emptyNow(doc, set);
  const m = wiredMembers(doc, end, set);
  return !m.structures.length && !m.molecules.length;
}

/** Whether two wires start at one port: the same set, and the same exit of it. */
export const sameEnd = (a: WireEnd, b: WireEnd): boolean => a.set === b.set && (a.exit ?? null) === (b.exit ?? null);

/** The property each entry that comes into an input of several wires carries: the set it came from, by name (`inputOf`). */
export const CAME_FROM = "came from";

/**
 * The sets wired into one of a step's inputs (`wiresInto`), in order, each
 * with the name it goes by on the page (doers `setName`) - from a set's *To
 * check*, that port's name, as a step's later exits go by theirs.
 */
export function sourcesInto(doc: Flow, step: number, port?: string): { wire: Wire; set: WorkflowSet; name: string }[] {
  return wiresInto(doc, step, port).flatMap((wire) => {
    const set = findSet(doc, wire.from.set);
    return set ? [{ wire, set, name: wire.from.exit === TO_CHECK ? TO_CHECK_NAME : setName(set, doc.steps ?? []) }] : [];
  });
}

/** The set a step's exit made - its first exit where none is named - which stands whether or not it has run. */
export const resultOf = (doc: Flow, step: number, exit?: string): WorkflowSet | undefined =>
  doc.sets?.find((b) => b.made?.step === step && (exit == null ? b.made.exit === exitOf(stepOf(doc, step)?.kind ?? "optimise", "").id : b.made.exit === exit));

/** The sets a step's exits made, in the kind's order. */
export const resultsOf = (doc: Flow, step: number): WorkflowSet[] => (doc.sets ?? []).filter((b) => b.made?.step === step);

/** What a port gives: a set, the kind of set it holds; a step, what it made - or, not run, what it will make of what comes into it. Null where that is not known yet. */
export function givesOf(doc: Flow, end: WireEnd, seen: ReadonlySet<number> = new Set()): SetHolds | null {
  const given = findSet(doc, end.set);
  if (!given) return null;
  // (a chemist's set: what lies in it; a step's exit, run: what it made)
  if (!given.made) return holdsOf(doc, given);
  if (given.made.holds) return given.made.holds;
  // (not run yet: what that exit will give of what comes into its step)
  const step = stepOf(doc, given.made.step);
  if (!step || seen.has(step.id)) return null;
  const g = exitOf(step.kind, given.made.exit).gives;
  if (g !== "same") return g;
  const into = wiresInto(doc, step.id)[0];
  return into ? givesOf(doc, into.from, new Set([...seen, step.id])) : null;
}

/**
 * Whether a *Conformers* step searches molecules in 3D: what comes into it, as soon as anything does, is that and no structure drawn. It
 * runs them as jobs, each asked once (store/slices/stepRuns), so that its card asks nothing of rounds (lib/chem/conformersSought
 * `askedOnce`). Nothing wired in, or a set that holds nothing yet: not known, so not.
 */
export function searchesSolids(doc: Flow, step: Pick<WorkflowStep, "id" | "kind">): boolean {
  if (step.kind !== "conformers") return false;
  const into = wiresInto(doc, step.id);
  return (
    into.length > 0 &&
    into.every(({ from }) => {
      const set = findSet(doc, from.set);
      const gives = givesOf(doc, from);
      return !!set && (gives === "molecules" || gives === "conformers") && (!!set.made || holdsMolecules(doc, set));
    })
  );
}

/**
 * Whether a wire lands inside a Repeat's frame - into its *Again* or *Done* (workflow/repeat `LANDING`): what its steps give, read by it
 * as a pass ends, never a way back in the flow. The steps before a Repeat are those before its *In* alone, and such a wire makes no loop.
 */
export const landing = (doc: Flow, w: Wire): boolean => (LANDING as readonly string[]).includes(w.to.port) && stepOf(doc, w.to.step)?.kind === "repeat";

/** The wires into a step that lead back in the flow: all of them, but those landing inside a Repeat (`landing`). */
const wiresBack = (doc: Flow, step: number): Wire[] => allWiresInto(doc, step).filter((w) => !landing(doc, w));

/** The steps before a step, nearest first, as its wires lead back. */
export function stepsBefore(doc: Flow, step: number): number[] {
  const out: number[] = [];
  const todo = wiresBack(doc, step).map((w) => w.from);
  for (let guard = 0; todo.length && guard < 1000; guard++) {
    const at = todo.shift()!;
    const made = findSet(doc, at.set)?.made?.step;
    if (made == null || out.includes(made) || made === step) continue;
    out.push(made);
    todo.push(...wiresBack(doc, made).map((w) => w.from));
  }
  return out;
}

/** The Repeat whose frame holds step `step`, by id; none where none does. */
export const repeatHolding = (doc: Flow, step: number): number | undefined => (doc.steps ?? []).find((s) => s.kind === "repeat" && s.holds?.includes(step))?.id;

/** The Repeat a set lies inside, as its wires go: one a step inside gives, or a Repeat's *This pass*; none for one outside - a chemist's, a Repeat's *Out*. */
function repeatOfSet(doc: Flow, set: WorkflowSet): number | undefined {
  const maker = set.made ? stepOf(doc, set.made.step) : undefined;
  if (!maker) return undefined;
  if (maker.kind === "repeat") return set.made!.exit === THIS_PASS ? maker.id : repeatHolding(doc, maker.id);
  return repeatHolding(doc, maker.id);
}

/**
 * Why a wire may not cross a Repeat's frame as it would (workflow/repeat): what comes in goes by *In*, its steps take from *This pass*
 * and from one another, and what leaves goes by *Again* or *Done*, then *Out* - none where it may. A Repeat is held by none.
 */
function repeatWireRefusal(doc: Flow, set: WorkflowSet, to: WorkflowStep, port: string): string | null {
  const inside = repeatOfSet(doc, set);
  if (to.kind === "repeat") {
    if ((LANDING as readonly string[]).includes(port)) return inside === to.id ? null : "Only what the steps inside it give goes to Again or Done";
    return inside === to.id ? "It is inside this Repeat: wire it to Again to go round once more" : inside != null ? "It is inside another Repeat: what leaves it goes by Done and Out" : null;
  }
  const holder = repeatHolding(doc, to.id);
  // (a step inside takes its entries from This pass or a step inside; a later input of it - a Reference, Restraints - may take a set from
  //  outside, read the same in every pass; never one of another Repeat's)
  const first = inputsFor(to.kind, byOf(to))[0]?.id ?? ONE_INPUT;
  if (holder != null && inside !== holder && (port === first || inside != null)) return "This step is inside a Repeat: wire it into the Repeat's In, and This pass to this step";
  // (a reference inside a Repeat is the same in every pass: one from inside it would change between passes, and the rows of earlier
  //  passes were made against another: docs/WORKFLOWS.md, *Repeat*)
  if (holder != null && inside === holder && to.kind === "torsion-restraints" && port === "reference") return "A reference inside a Repeat is the same in every pass: wire it from outside the Repeat";
  if (inside != null && inside !== holder) return "It is inside a Repeat: what leaves it goes by Done, then Out";
  return null;
}

/**
 * Why a Repeat cannot run as its wires stand: one of them crosses its frame otherwise than by its ports - a card dragged in or out
 * of the frame with its wires on it, which a wire made now would not be (`repeatWireRefusal`); none where none does.
 */
export function repeatCrossing(doc: Flow, repeat: number): string | null {
  const r = stepOf(doc, repeat);
  if (!r || r.kind !== "repeat") return null;
  const held = new Set(r.holds ?? []);
  for (const w of doc.wires ?? []) {
    const set = findSet(doc, w.from.set);
    const to = stepOf(doc, w.to.step);
    if (!set || !to) continue;
    const maker = set.made?.step;
    if (!held.has(w.to.step) && !(maker != null && held.has(maker)) && w.to.step !== repeat) continue;
    const why = repeatWireRefusal(doc, set, to, w.to.port);
    if (why) return `A wire crosses its frame's edge, a card moved in or out with its wires on: ${why}`;
  }
  return null;
}

/** Whether a wire may go from `from` into the step `to` (`wireRefusal`: none). */
export function canWire(doc: Flow, from: WireEnd, to: number, port: string = ONE_INPUT): boolean {
  return wireRefusal(doc, from, to, port) == null;
}

/** A kind of set, as a step's card says what it takes and what came. */
const SET_WORDS: Record<ValueKind, string> = { structures: "structures drawn", molecules: "molecules in 3D", conformers: "a conformer set", table: "a table", number: "a number" };

/**
 * Why a wire may not go from `from` into the step `to`, in plain words;
 * none where it may: the step - done by whom it is - takes what it gives,
 * or what that is is not known yet; and no loop is made.
 */
export function wireRefusal(doc: Flow, from: WireEnd, to: number, port: string = ONE_INPUT): string | null {
  const step = stepOf(doc, to);
  const set = findSet(doc, from.set);
  if (!step || !set) return "It is not there";
  // (a step that takes nothing in has nothing to wire to)
  if (takesNothingBy(step.kind, byOf(step))) return "It takes nothing in";
  if (set.made?.step === to && !(step.kind === "repeat" && (LANDING as readonly string[]).includes(port))) return "It is what this step gives";
  // (a Repeat's frame crossed only by its own ports: workflow/repeat)
  const crossing = repeatWireRefusal(doc, set, step, port);
  if (crossing) return crossing;
  // (nothing it gives may come back round to it - but what lands inside a Repeat, which it reads as a pass ends)
  const madeBy = set.made?.step;
  const lands = step.kind === "repeat" && (LANDING as readonly string[]).includes(port);
  if (!lands && madeBy != null && [madeBy, ...stepsBefore(doc, madeBy)].includes(to)) return "It comes from this step: a wire back would make a loop";
  const holds = givesOf(doc, from);
  // (pictures - a Render step's - and charts no step takes)
  if (holds === "pictures" || holds === "chart") return holds === "chart" ? "A chart goes into no step" : "Pictures go into no step";
  if (holds == null) return null;
  // (a set mixing conformer sets with other molecules, which no step takes as its entries: which are the others - one read as a table takes it, each molecule as it is)
  const mixed = holds === "molecules" && !set.made && !readsAsTable(step.kind, port) ? plainAmong(setMolecules(doc, set)) : null;
  if (mixed) return mixed;
  // (the input it goes to takes what it gives; a kind that takes one holds to what the doer takes of it)
  const inputs = inputsFor(step.kind, byOf(step));
  // (its first, where it takes nothing else but restraints, as its doer takes it too)
  const into = inputs.find((p) => p.id === port) ?? inputs[0];
  const several = severalInputs(inputs) || into !== inputs[0];
  const takes = into.takes.filter((k) => several || takesBy(step.kind, byOf(step), k));
  // (restraints: a table of them, never molecules seen as one)
  if (into.id === RESTRAINTS_INPUT.id && holds !== "table") return "It takes a table of restraints, not molecules";
  // (molecules or conformer sets into a port that takes a table, seen as one: kinds `takenBy`)
  if (!takenBy(takes, holds)) {
    const wants = takes.length ? takes.map((k) => SET_WORDS[k]).join(" or ") : "nothing that is given";
    return `It takes ${wants}, not ${SET_WORDS[holds]}`;
  }
  // (Merge: its other input's kind, where it is known - two sets of one kind made one)
  if (step.kind === "merge" && (port === "first" || port === "second")) {
    const other = inputs.find((p) => p.id === (port === "first" ? "second" : "first"))!;
    const there = wiresInto(doc, to, other.id)
      .map((w) => givesOf(doc, w.from))
      .find((g): g is ValueKind => g != null && g !== holds && g in SET_WORDS);
    if (there) return `It gives ${SET_WORDS[holds]}, and ${other.name} ${SET_WORDS[there]}: Merge makes one set of two of one kind`;
  }
  // (several wires into one input: what they give one kind, as one set's entries are - molecules and conformer sets together where it
  //  reads them as a table - and a number, one alone; an empty set adds nothing, of no kind)
  const others = wiresInto(doc, to, port).filter((w) => !sameEnd(w.from, from) && !emptyAt(doc, w.from));
  if (!others.length || emptyAt(doc, from)) return null;
  if (holds === "number") return "It takes one number: one is wired into it already";
  const there = others.map((w) => givesOf(doc, w.from)).find((g): g is ValueKind => g != null && !comeTogether(step.kind, port, g, holds) && g in SET_WORDS);
  return there ? `It gives ${SET_WORDS[holds]}, and what is wired into it already ${SET_WORDS[there]}: an input takes one kind` : null;
}

/**
 * What comes into a step: the kind of set, and its molecules in 3D and
 * structures drawn - each with its record, where it has one - in order:
 * those on the page by their atoms' ids, then those a result set holds
 * off the page, after them (`held`: more than it shows, look
 * `DRAWN_ON_PAGE`). Null where nothing does - or what would has not been
 * made yet, or is pictures, which no step takes.
 *
 * Several wires into the input: each set's, one after another in the order
 * they lie on the page (`wiresInto`), each in its own order - those on the
 * page of every set before those held off it, as of one set - nothing taken
 * out twice (Duplicates does that); and each entry named by the set it came
 * from (`CAME_FROM`), for a Filter or a Join to go by. The kind is the
 * first set's: one of another kind the step does not run on (run `whyNot`).
 */
export function inputOf(
  doc: Flow,
  step: number,
  port?: string,
): { holds: SetKind; molecules: Molecule3D[]; structures: number[][]; records: (DrawnRecord | undefined)[]; held?: readonly DrawnModel[] } | null {
  const sources = sourcesInto(doc, step, port);
  if (!sources.length) return null;
  const holds = holdsOf(doc, sources[0].set);
  // (a table, a number, a chart - no entries to give a step that works on them)
  if (!isSetKind(holds)) return null;
  if (sources.length === 1) {
    const { set, wire } = sources[0];
    const { structures, records } = wiredMembers(doc, wire.from, set);
    // (a drawn reaction in its frame: each structure's role and reaction, worked out as it is drawn now)
    return { holds, molecules: wiredMolecules(doc, wire.from, set), structures, records: recordsWithRoles(doc, set, structures, records), ...(set.drawnCollection && !wire.from.exit ? { held: set.drawnCollection } : {}) };
  }
  const molecules: Molecule3D[] = [];
  const structures: number[][] = [];
  const records: (DrawnRecord | undefined)[] = [];
  const held: DrawnModel[] = [];
  for (const { set, name, wire } of sources) {
    const came = cameFrom(name);
    const members = wiredMembers(doc, wire.from, set);
    molecules.push(...wiredMolecules(doc, wire.from, set).map((m) => moleculeFrom(m, name)));
    structures.push(...members.structures);
    records.push(...recordsWithRoles(doc, set, members.structures, members.records).map((r) => ({ ...r, properties: { ...r?.properties, [CAME_FROM]: came } })));
    if (!wire.from.exit) held.push(...(set.drawnCollection ?? []).map((m) => ({ ...m, record: { ...m.record, properties: { ...m.record?.properties, [CAME_FROM]: came } } })));
  }
  return { holds, molecules, structures, records, ...(held.length ? { held } : {}) };
}

/** The molecules in 3D a wire from `end` gives of `set` (entries `setMolecules`): none from a set's *To check*, which gives rows drawn alone. */
const wiredMolecules = (doc: Flow, end: WireEnd, set: WorkflowSet): Molecule3D[] => (end.exit === TO_CHECK ? [] : setMolecules(doc, set));

/** The rows of a molecule in 3D, each frame's, worked out once for each molecule: a molecule changed is a new one. */
const rowsOf3d = new WeakMap<Molecule3D, RowIn[]>();
function rowsIn3d(m: Molecule3D): RowIn[] {
  let rows = rowsOf3d.get(m);
  if (!rows) {
    rows = setEntries([m], "molecules").map((e) => {
      let drawn: DrawnModel | undefined;
      return { id: entryRow(e), drawn: () => (drawn ??= entryDrawn(e)) };
    });
    rowsOf3d.set(m, rows);
  }
  return rows;
}

/** What comes into a step, in the order it runs on it (run `inputEntries`): the structures drawn, or each entry in 3D, each drawn only where it is asked for. */
export function cameIn(doc: Flow, step: number): RowIn[] {
  const input = inputOf(doc, step);
  if (!input) return [];
  if (input.holds !== "structures") return input.molecules.flatMap(rowsIn3d);
  const row = (record: DrawnRecord | undefined) => (record ? { record, ...(record.id ? { id: record.id } : {}) } : {});
  return [
    ...input.structures.map((ids, i): RowIn => ({ ids, drawn: () => partOf(doc.model, new Set(ids)), ...row(input.records[i]) })),
    ...(input.held ?? []).map(({ record, ...drawn }): RowIn => ({ drawn: () => drawn, ...row(record) })),
  ];
}

/** Each entry in 3D that comes into a step, by what it is known by (workflow/entryRows `entryRow`), as its set names it: by the step's first input, and by all its others. */
export function entriesIn(doc: Flow, step: number): [mine: Map<string, EntryIn>, others: Map<string, EntryIn>] {
  const s = stepOf(doc, step);
  const [first, ...rest] = s ? inputsFor(s.kind, byOf(s)) : [];
  const by = (ports: readonly { id: string }[]) => {
    const out = new Map<string, EntryIn>();
    for (const { id } of ports) {
      const input = inputOf(doc, step, id);
      if (!input || input.holds === "structures") continue;
      const all = setEntries(input.molecules, input.holds);
      input.molecules.flatMap(rowsIn3d).forEach((r, i) => {
        if (all[i] && !out.has(r.id!)) out.set(r.id!, { entry: all[i], name: `${compoundLetter(all[i].compound)} #${all[i].number}`, drawn: r.drawn as EntryIn["drawn"] });
      });
    }
    return out;
  };
  return [by(first ? [first] : []), by(rest)];
}

/** An entry's `CAME_FROM`: the name of the set it came from, a label that rides any change to it. */
const cameFrom = (name: string): Property => ({ value: name, unit: "none", label: true, status: "computed" });

/**
 * A molecule in 3D, each of its frames named by the set it came from
 * (`CAME_FROM`): made once for each molecule and name - a molecule changed
 * is a new one - so that what keys a step on it (`inputKey`) is not worked
 * out anew on every edit.
 */
const named = new WeakMap<Molecule3D, Map<string, Molecule3D>>();
function moleculeFrom(m: Molecule3D, name: string): Molecule3D {
  let by = named.get(m);
  if (!by) named.set(m, (by = new Map()));
  let out = by.get(name);
  if (!out) {
    const n = framesOf(m);
    // (its own properties where they are one to a frame, as entries read them: entries `setEntries`)
    const own = m.properties?.length === n ? m.properties : undefined;
    out = { ...m, properties: Array.from({ length: n }, (_, f) => ({ ...own?.[f], [CAME_FROM]: cameFrom(name) })) };
    by.set(name, out);
  }
  return out;
}

/**
 * The table a set holds that comes into a step - read from a file, or a
 * step's: none where what comes in holds none. Several wires in: their
 * tables one after another, in the order they lie on the page (`wiresInto`),
 * as one (`tablesJoined`).
 */
export function tableWired(doc: Flow, step: number, port?: string): Table | null {
  const tables = sourcesInto(doc, step, port).flatMap(({ set }) => (set.table ? [set.table] : []));
  return tables.length ? tablesJoined(tables) : null;
}

/** Tables one after another, as one: the first's columns, then each column a later one adds by name; a row with no cell in a column, empty there - and what did not read, row by row, where it now stands. */
export function tablesJoined(tables: readonly Table[]): Table {
  if (tables.length === 1) return tables[0];
  const columns: Table["columns"] = [];
  const at = new Map<string, number>();
  for (const t of tables)
    for (const c of t.columns) {
      if (at.has(c.name)) continue;
      at.set(c.name, columns.length);
      columns.push(c);
    }
  const out: Table = { columns, rows: [], unread: [], left: [] };
  for (const t of tables) {
    const before = out.rows.length;
    const places = t.columns.map((c) => at.get(c.name)!);
    for (const r of t.rows) {
      const row: Table["rows"][number] = columns.map(() => null);
      places.forEach((k, i) => (row[k] = r[i] ?? null));
      out.rows.push(row);
    }
    out.unread.push(...t.unread.map((u) => ({ ...u, row: u.row + before })));
    out.left.push(...t.left.filter((l) => !out.left.some((x) => x.column === l.column)));
  }
  return out;
}

/**
 * What comes into a step as a table (lib/table, docs/WORKFLOWS.md
 * *Tables*): the table a set holds; or molecules in 3D seen as one, an
 * entry a row (`moleculesAsTable`) - named for the molecule and frame it is
 * ("molecule:3#2"), its molecule's name where it has one, and its energy
 * with the program and level that worked it out, where the molecule's
 * calculation says them. None where nothing comes in, or what does is
 * structures drawn, pictures or a chart.
 */
export function tableInto(doc: Flow, step: number, port?: string): Table | null {
  return tableWired(doc, step, port) ?? moleculesSeen(doc, step, port)?.table ?? null;
}

/**
 * Molecules in 3D that come into a step seen as a table (`tableInto`), and
 * the entries its rows are, in the same order - what each row stands on: a
 * failed or unconverged conformer, one whose marks did not read, its
 * imaginary frequencies. None where what comes in is a table, structures
 * drawn, or nothing.
 */
export function moleculesSeen(doc: Flow, step: number, port?: string, constitutionOf?: ConstitutionOf): { table: Table; entries: SetEntry[] } | null {
  if (tableWired(doc, step, port)) return null;
  const input = inputOf(doc, step, port);
  if (!input || input.holds === "structures") return null;
  const by = new Map(input.molecules.map((m) => [m.id, m.calc && (m.calc.program || levelOf(m.calc)) ? { ...(m.calc.program ? { program: m.calc.program } : {}), ...(levelOf(m.calc) ? { method: levelOf(m.calc) } : {}) } : undefined]));
  // (each molecule as it is - a conformer set's frames its conformers, another's each an entry of its own - in a set that mixes them too)
  // (and each row says which: a conformer of its set, a frame of a molecule of several - a scan's, a path's - or a molecule)
  let compounds = 0;
  const what: string[] = [];
  const entries = input.molecules.flatMap((m) => {
    const conformers = conformersOfOne(m);
    const es = setEntries([m], conformers ? "conformers" : "molecules").map((e) => ({ ...e, compound: compounds + e.compound }));
    compounds += new Set(es.map((e) => e.compound)).size;
    es.forEach((e, k) => what.push(conformers ? `conformer ${e.number} of ${es.length}` : es.length > 1 ? `frame ${(e.frame ?? k) + 1} of ${es.length}` : "molecule"));
    return es;
  });
  const seen = moleculesAsTable(
    entries.map((e: SetEntry) => {
      // (its name - its record's title, where its file gives one - a property of it, as every entry's: workflow/entries `nameOf`)
      const entry = entryOfSet(e, `molecule:${e.from}#${e.frame ?? 0}`);
      const energy = entry.properties.energy;
      const how = e.from != null ? by.get(e.from) : undefined;
      return energy && how ? { ...entry, properties: { ...entry.properties, energy: { ...energy, by: how } } } : entry;
    }),
    constitutionOf,
  );
  // (said after the row's id)
  return { table: { ...seen, columns: [seen.columns[0], { name: WHAT_COLUMN, kind: "text" }, ...seen.columns.slice(1)], rows: seen.rows.map((r, i) => [r[0], what[i], ...r.slice(1)]) }, entries };
}

/** The molecule in 3D on the page, and its frame, a row of molecules seen as a table is of (`tableInto`): none where it names none, or that molecule is not on the page. */
export function entryOnPage(doc: Pick<Flow, "molecules3d">, entry: string | undefined): { molecule: number; frame: number } | null {
  const m = entry != null ? /^molecule:(\d+)#(\d+)$/.exec(entry) : null;
  if (!m) return null;
  const molecule = Number(m[1]);
  return (doc.molecules3d ?? []).some((x) => x.id === molecule) ? { molecule, frame: Number(m[2]) } : null;
}

/** A table's columns and rows as text, for a step's key: worked out once for each table - a table changed is a new one. */
const tableTexts = new WeakMap<Table, string>();
function tableText(t: Table): string {
  let text = tableTexts.get(t);
  if (text == null) tableTexts.set(t, (text = JSON.stringify([t.columns, t.rows])));
  return text;
}

/**
 * What a molecule in 3D adds to a step's key, as text: worked out once for
 * each molecule - a molecule changed is a new one - since every step's key
 * is asked on every edit, and a trajectory's frames are many. What Meno
 * measures of its frames is no part of it: that copies of one conformer may
 * be in it (`mayHoldCopies`), in how many ways each lies on itself
 * (`symmetryNumbers`) - the same frames have the same answers, whenever they
 * come.
 */
const keyed = new WeakMap<Molecule3D, readonly string[]>();
function keyTexts(m: Molecule3D): readonly string[] {
  let texts = keyed.get(m);
  if (!texts) {
    texts = [
      // (an atom's charge, radical and isotope too: a step run on the neutral molecule has not run on its anion)
      m.atoms.map((a) => `${a.el}${a.charge ? `(${a.charge})` : ""}${a.radical ? `[${a.radical}]` : ""}${a.isotope ? `{${a.isotope}}` : ""}${a.x.toFixed(5)},${a.y.toFixed(5)},${a.z.toFixed(5)}`).join(";"),
      `${m.bonds.map((b) => `${b.a1}-${b.a2}:${orderSaid(b)}`).join(";")}|${(m.frames ?? []).map((f) => f.map((v) => v.toFixed(5)).join(",")).join(";")}`,
      `${(m.energies ?? []).join(",")}|${(m.numbers ?? []).join(",")}|${(m.shares ?? []).join(",")}|${(m.degeneracies ?? []).join(",")}${m.partOf ? "|part" : ""}${m.partsAlone ? "|alone" : ""}`,
      // (its vibrations' displacements by a short sum of them: they are large, and this text is kept for each molecule an undo goes back to)
      JSON.stringify(m.properties ?? null, (k, v: unknown) => (k === "modes" && Array.isArray(v) ? motionsKey(v as number[][]) : v)),
    ];
    keyed.set(m, texts);
  }
  return texts;
}

/**
 * `doc`'s steps, opened from a file of an earlier form: the key of what each ran on, or is running on, as this Meno makes it, where that is
 * what comes into it still. Such a file's keys say nothing of which face of a ring a metal is on (entries `drawnKey`). Nor did a run keep
 * what its structures drawn were (`StepRan.on`): where what comes in is what it ran on, they are what comes in now, and are kept, so
 * that it is done still where they are only drawn another way, as Clean up draws them. None kept with a run that failed (model `setRan`).
 * `readBefore`: version 0.1.37 or one before it wrote the file: a run that was handed a structure this Meno reads otherwise, or a value of
 * one, says which (`StepRan.anew`), and has changed (`stateOf`); it gives those its sets hold off the page.
 * `electrons`: the atoms of the page whose unpaired electron was taken off as the file was read, which its keys were made with; `pairs`: its
 * bonds made pairs lent to a metal then, which were plain in them.
 */
export function keysOfEarlierForm(doc: Flow, by: (step: WorkflowStep) => string, electrons: readonly number[] = [], pairs?: PairsTaken, readBefore?: HeldAnew): Flow["steps"] {
  // (its keys were made with nothing said of its values)
  const page = readBefore ? valuesUnsaid(doc) : doc;
  const then = electrons.length || pairs ? asFiled(page, new Set(electrons), pairs) : page;
  // (those held off the page by their atoms, which no list of what comes in makes anew: a set with one left out as it was read tells none)
  const held = new Map((doc.sets ?? []).flatMap((s) => (readBefore?.get(s.id)?.length === s.drawnCollection?.length ? (s.drawnCollection ?? []).flatMap((m, i) => (readBefore?.get(s.id)?.[i] ? [[m.atoms, readBefore.get(s.id)![i]!] as const] : [])) : [])));
  return doc.steps?.map((step) => {
    const { ran, running } = step;
    if (!ran && !running) return step;
    const [was, now] = [inputKey(then, step, by(step), false), inputKey(page, step, by(step))];
    const anew = readBefore ? ranAnew(doc, then, step, by(step), held) : [];
    if (anew.length) return withAnew(step, anew, [was, now]);
    const on = ran?.ok && !ran.on && (ran.input === was || ran.input === now) ? ranOn(doc, step, by(step)) : undefined;
    if (was === now && !on) return step;
    return { ...step, ...(ran && (on || ran.input === was) ? { ran: { ...ran, input: now, ...(on ? { on } : {}) } } : {}), ...(running?.input === was ? { running: { ...running, input: now } } : {}) };
  });
}

/** `doc` with nothing said of how the structures its values were worked out of are read (lib/entry `Property.anew`); `doc` itself where nothing is. */
function valuesUnsaid(doc: Flow): Flow {
  let any = false;
  const unsaid = <T extends { record?: DrawnRecord }>(of: T): T => {
    if (!of.record?.properties || !anewOf(of.record)) return of;
    any = true;
    return { ...of, record: { ...of.record, properties: Object.fromEntries(Object.entries(of.record.properties).map(([name, { anew: _anew, ...p }]) => [name, p])) } };
  };
  const sets = doc.sets?.map((s) => ({
    ...s,
    ...(s.members ? { members: s.members.map((m) => ("structure" in m ? unsaid(m) : m)) } : {}),
    ...(s.drawnCollection ? { drawnCollection: s.drawnCollection.map(unsaid) } : {}),
  }));
  return any ? { ...doc, sets } : doc;
}

/** The steps of Meno's own that are of a structure's hydrogens and bonds, as a plugin's are: the rest compare structures, or pass them on. */
const READS_DRAWN: ReadonlySet<WorkflowStep["kind"]> = new Set(["check-structures", "stereoisomers"]);

/** Which of the structures that come into a step it had read otherwise than they are now - `then`, the page as its file had it - or have a value of such a reading on them, by their places among them. */
function ranAnew(doc: Flow, then: Flow, step: WorkflowStep, by: string, heldAnew: ReadonlyMap<Model["atoms"], ReadAnew>): RanAnew[] {
  const reads = by !== "meno" || READS_DRAWN.has(step.kind);
  const ports = inputsFor(step.kind, by);
  const inputs = (ports.length > 1 ? ports.map((p) => inputOf(doc, step.id, p.id)) : [inputOf(doc, step.id)]).flatMap((x) => x ?? []);
  const came = inputs.flatMap(({ structures, records, held = [] }) => [
    ...structures.map((ids, i) => ({ record: records[i], read: () => readAnew(partOf(doc.model, new Set(ids)), partOf(then.model, new Set(ids))) })),
    ...held.map((m) => ({ record: m.record, read: () => heldAnew.get(m.atoms) })),
  ]);
  return came.flatMap(({ record, read }, i) => {
    const anew = (reads ? read() : null) ?? anewOf(record);
    return anew ? [{ structure: i + 1, ...anew }] : [];
  });
}

/** `step` with each of its runs that is of what comes into it still - its key one of `keys` - and did what it was asked said to be of structures read otherwise now. */
function withAnew(step: WorkflowStep, anew: RanAnew[], keys: readonly string[]): WorkflowStep {
  const said = <R extends StepRan>(ran: R): R => (ran.ok && keys.includes(ran.input) ? { ...ran, anew } : ran);
  return { ...step, ...(step.ran ? { ran: said(step.ran) } : {}), ...(step.runs ? { runs: step.runs.map(said) } : {}) };
}

/** `doc` with an unpaired electron marked on each atom of `electrons` and the bonds of `pairs` plain ones, the record of a structure with one of them of it as it is so. */
function asFiled(doc: Flow, electrons: ReadonlySet<number>, pairs: PairsTaken = { bonds: [], donors: [] }): Flow {
  const [plain, donors] = [new Set(pairs.bonds), new Map(pairs.donors)];
  const model = {
    ...doc.model,
    atoms: doc.model.atoms.map((a) => (electrons.has(a.id) || donors.has(a.id) ? { ...a, ...donors.get(a.id), ...(electrons.has(a.id) ? { radical: "doublet" as const } : {}) } : a)),
    bonds: plain.size ? doc.model.bonds.map((b) => (plain.has(b.id) ? { ...b, coordination: undefined } : b)) : doc.model.bonds,
  };
  const atoms = new Set([...electrons, ...doc.model.bonds.flatMap((b) => (plain.has(b.id) ? [b.a, b.b] : []))]);
  const member = (m: Member): Member =>
    "structure" in m && m.record?.of && m.structure.some((id) => atoms.has(id)) && ofThis(m.record.of, drawnHash(doc.model, m.structure), doc.model, m.structure) ? { ...m, record: { ...m.record, of: drawnHash(model, m.structure) ?? m.record.of } } : m;
  return { ...doc, model, sets: doc.sets?.map((s) => (s.members ? { ...s, members: s.members.map(member) } : s)) };
}

/**
 * Whether a run keeps every option its key was made of (store `stepRuns`): one that says who did it, and one whose jobs were read. One in a
 * file of before may keep the step's own values alone, and which others there were nothing here says.
 */
const keepsAll = (ran: StepRan): boolean => !!(ran.doer || ran.jobs?.length);

/**
 * The options of a step whose plugin cannot be had here, as far as its run tells: those the run had, with the step's own over them. One of
 * its own that a run which keeps them all does not have is one its plugin no longer takes, and no part of a key.
 */
function valuesAsRan({ options: own = {}, ran }: WorkflowStep): OptionValues {
  const had = ran?.options ?? {};
  return { ...had, ...(ran && keepsAll(ran) ? Object.fromEntries(Object.entries(own).filter(([o]) => o in had)) : own) };
}

/**
 * Whether the key of a step's run can be made here to be compared: not where its plugin cannot be had and the key is of what is not known
 * then - the options its run does not keep (`keepsAll`), and the version of the plugin, of a step made from it alone or from seeds.
 */
const keyTells = (step: WorkflowStep, by: string, ran: StepRan): boolean => !beyondReach(by) || (keepsAll(ran) && !takesNothing(step.kind));

/**
 * A key for what a step would run on: what comes into it, its options, and who does it - so that its card can say it has changed since its
 * run. `faces` false: as Meno made it before it read a ring's faces (`keysOfEarlierForm`). `apart`: the key of all but the structures
 * drawn, which are put there instead (`ranOn`), with what no key says: the map numbers of the molecules in 3D.
 */
export function inputKey(doc: Flow, step: WorkflowStep, by: string, faces = true, apart?: Apart): string {
  const values = beyondReach(by) ? valuesAsRan(step) : stepValues(step, by);
  // (and, a Render's, the plugins its look and studio are of, by version)
  const looks = beyondReach(by) ? (step.ran?.doer?.looks ?? []).map((l) => `|${l}`).join("") : presetsStamp(step.kind, by, values);
  // (and the options taken from a property, each by the property's name: what each entry takes is in its properties, keyed below)
  // (nor where several match on a property, or electrons in no bond may be paired or not, or a file does not place an H, done with as they are unless it is to ask: a run made before that could be chosen is one of the same)
  const said = Object.fromEntries(Object.entries(values).filter(([o, v]) => v === ASK || (o !== SEVERAL && o !== UNSAID && o !== CARRIER)));
  // (the window for new conformers said as none where it is only the one Meno starts from, as when it had none: why, and what it costs, at doers `windowMenos`)
  if (windowMenos(step, by, values)) said.within = Number.NaN;
  const options = JSON.stringify(said) + looks + (step.bound && Object.keys(step.bound).length ? `|bound${JSON.stringify(Object.entries(step.bound).sort())}` : "") + answersStamp(step, values);
  // (a step that takes nothing in runs on its options alone, and who does it)
  // (and what of its plugin the results hang on: its version, the files it was set up with - another prior is another run)
  // (one with something wired into it does take it in, whether or not its plugin is here to say so)
  if (takesNothingBy(step.kind, by) && !(beyondReach(by) && allWiresInto(doc, step.id).length)) return hash(`${step.kind}|${by}|${doerStamp(by)}|${options}`).toString(36);
  // (a Restraints input with nothing wired into it: no input of its - a step that never had one keeps its key)
  // (a Repeat's Again and Done its own passes fill, never what it was run on: its key is what comes into In - a run of it never
  //  reads as changed by what it made)
  const ports = inputsFor(step.kind, by).filter((p) => (p.id !== RESTRAINTS_INPUT.id || wiresInto(doc, step.id, p.id).length > 0) && !(step.kind === "repeat" && (LANDING as readonly string[]).includes(p.id)));
  // (a kind of several inputs: each one's own, in turn - none where its first has nothing coming in; the names its molecules go by too, which an energy diagram's levels are)
  if (ports.length > 1) {
    const keys = ports.map((p) => portKey(doc, step.id, p.id, true, "", faces, apart));
    if (keys[0] == null) return "";
    return hash(keys.map((k) => k ?? "-").join("|"), hash(`${step.kind}|${by}|${options}`)).toString(36);
  }
  // (made from seeds by a plugin's model or database - a kind that takes nothing in otherwise: what of its plugin the results hang on too)
  return portKey(doc, step.id, undefined, false, `${step.kind}|${by}|${takesNothing(step.kind) ? `${doerStamp(by)}|` : ""}${options}`, faces, apart) ?? "";
}

/** What of a step's input is told apart from its key (`inputKey`), in the order it comes in: each structure drawn, by its atoms, and each molecule in 3D's map numbers (`numbersSaid`). */
type Apart = { drawn: number[][]; numbers: string[] };

/** A key for what comes into one of a step's inputs - a table's columns and rows, molecules' atoms, places and energies, structures as drawn - and `named`, the names its molecules go by; none where nothing does. */
function portKey(doc: Flow, step: number, port: string | undefined, named: boolean, prefix = "", faces = true, apart?: Apart): string | null {
  // (a table: its columns and rows, as they are)
  const table = tableWired(doc, step, port);
  if (table) return hash(tableText(table), hash(`table|${prefix}`)).toString(36);
  const input = inputOf(doc, step, port);
  if (!input) return null;
  let h = hash(`${input.holds}|${prefix}`);
  for (const m of input.molecules) {
    for (const text of keyTexts(m)) h = hash(text, h);
    apart?.numbers.push(numbersSaid(m));
    if (named) h = hash(`${m.title ?? ""}|${m.name ?? ""}`, h);
  }
  input.structures.forEach((s, i) => {
    // (and its record: the same structure with another value from the step before has not been run on)
    const record = input.records[i];
    if (apart) {
      apart.drawn.push(s);
      // (without the lasting id of one the chemist drew, made of its drawing: entries `memberRecord`)
      const { id, ...said } = record ?? {};
      h = hash(`drawn|${recordKey(said.of && id ? { ...said, id } : said)}`, h);
      return;
    }
    h = hash(drawnKey(doc.model, s, faces), h);
    if (record) h = hash(recordKey(record), h);
  });
  // (and each a large result set holds, with its record)
  for (const m of input.held ?? []) {
    h = hash(drawnKey(m, m.atoms.map((a) => a.id), faces), h);
    if (m.record) h = hash(recordKey(m.record), h);
  }
  return h.toString(36);
}

/** Whether any atom of a drawing carries a map number of its own: looked for once for each drawing. */
const mappedKept = new WeakMap<Model, boolean>();
function anyMapped(model: Model): boolean {
  let mapped = mappedKept.get(model);
  if (mapped == null) mappedKept.set(model, (mapped = model.atoms.some((a) => a.map)));
  return mapped;
}

/** The map numbers a structure's atoms carry, as text: none, empty. */
function mapsSaid(model: Model, ids: readonly number[]): string {
  if (!anyMapped(model)) return "";
  const of = new Set(ids);
  return model.atoms.flatMap((a) => (a.map && of.has(a.id) ? [`${a.id}:${a.map}`] : [])).join(",");
}

/**
 * The atom-map numbers a molecule in 3D's atoms carry, as text, empty where none does: worked out once for each. Its first frame's, which
 * are those a step reads - its results carry them on, and a file written for a program holds them (lib/chem/molWriter `writeMolfile3d`).
 */
const numbered = new WeakMap<Molecule3D, string>();
function numbersSaid(m: Molecule3D): string {
  let text = numbered.get(m);
  if (text == null) numbered.set(m, (text = m.atoms.some((a) => a.map) ? m.atoms.map((a) => a.map || "").join(",") : ""));
  return text;
}

/** The map numbers of the molecules in 3D that come into a step, as a run keeps them (`RanOn.maps`): "0" where none has any. */
const numbersMark = (numbers: readonly string[]): string => (numbers.some(Boolean) ? hash(numbers.join(";")).toString(36) : "0");

/** A structure's drawing as a run keeps it (`RanOn`): the key its step's is made of, and its map numbers. */
const drawingMark = (model: Model, ids: readonly number[]): string => hash(`${drawnKey(model, ids)}|${mapsSaid(model, ids)}`).toString(36);

/** A structure as a run keeps it (`RanOn`): its drawing, and which compound it is where that is known and says all of it. */
function structureMark(model: Model, ids: readonly number[]): string {
  const is = mapsSaid(model, ids) ? undefined : compoundHash(model, ids);
  return `${drawingMark(model, ids)}${is ? `:${is}` : ""}`;
}

/** The structures drawn on the page that come into a step, by all its inputs, in the order its key reads them. */
export function drawnInto(doc: Flow, step: WorkflowStep, by: string): number[][] {
  const apart: Apart = { drawn: [], numbers: [] };
  inputKey(doc, step, by, true, apart);
  return apart.drawn;
}

/** What the structures drawn that come into a step are, and the map numbers of the molecules in 3D, kept with its run (`StepRan.on`): none where neither do. */
export function ranOn(doc: Flow, step: WorkflowStep, by: string): RanOn | undefined {
  const { drawn, numbers }: Apart = { drawn: [], numbers: [] };
  const rest = inputKey(doc, step, by, true, { drawn, numbers });
  if (!drawn.length && !numbers.length) return undefined;
  return {
    rest,
    structures: drawn.map((ids) => structureMark(doc.model, ids)),
    ...(drawn.some((ids) => mapsSaid(doc.model, ids)) ? { mapped: true as const } : {}),
    ...(numbers.length ? { maps: numbersMark(numbers) } : {}),
  };
}

/**
 * Whether a step reads more of a drawing than which compound it is, so that one drawn another way is another to it:
 * - *Check structures*, which looks at how each is drawn;
 * - one that names atoms: by its options (Enumerate's positions), by the restraints wired in, or by what it asked and was answered;
 * - *3D results onto structures*, and one before it: it finds a structure's results by its lasting id, which its drawing makes
 *   (entries `memberRecord`), and those worked out before would no longer be found.
 */
function readsAsDrawn(doc: Flow, step: WorkflowStep, by: string): boolean {
  const byId = (kind: string | undefined) => kind === "onto-structures";
  if (step.kind === "check-structures" || byId(step.kind)) return true;
  if (step.ran?.asked?.length || Object.keys(step.answers ?? {}).length) return true;
  if (wiresInto(doc, step.id, RESTRAINTS_INPUT.id).length) return true;
  const values = stepValues(step, by);
  if (optionsFor(step.kind, by).some((o) => o.type === "atoms" && String(values[o.id] ?? "").trim())) return true;
  return stepsAfter(doc, step.id).some((id) => byId(stepOf(doc, id)?.kind));
}

/**
 * The structures that come into a step drawn otherwise than those its run kept (`RanOn`), each with the compound of the one it ran on:
 * none, where each is drawn as it was. Null where what comes in is known without them to be another - anything else of it differs, a map
 * number of a molecule in 3D among it, or the step reads how they are drawn - or the run kept none.
 * Where the run's key cannot be made here (`keyTells`), what the run kept is all there is to go by, and nothing is said to be another
 * without it: of one that failed, which keeps no structures, and of one that takes nothing in, unless something is wired into it that its
 * run would have kept.
 */
function redrawnInto(doc: Flow, step: WorkflowStep, by: string, ran: StepRan): [ids: number[], was: string][] | null {
  const on = ran.on;
  const tells = keyTells(step, by, ran);
  if (!on && tells) return null;
  const { drawn, numbers }: Apart = { drawn: [], numbers: [] };
  const rest = inputKey(doc, step, by, true, { drawn, numbers });
  if (!on) return !ran.ok || (takesNothing(step.kind) && !(ran.doer && drawn.length)) ? [] : null;
  // (nor is a molecule in 3D that came in told by anything but the key)
  if ((tells ? rest !== on.rest : on.maps != null || !on.structures.length) || drawn.length !== on.structures.length) return null;
  if (on.maps != null && on.maps !== numbersMark(numbers)) return null;
  const out: [number[], string][] = [];
  for (const [i, ids] of drawn.entries()) {
    const [drawing, was] = on.structures[i].split(":");
    if (drawing === drawingMark(doc.model, ids)) continue;
    if (!was || mapsSaid(doc.model, ids)) return null;
    out.push([ids, was]);
  }
  return out.length && readsAsDrawn(doc, step, by) ? null : out;
}

/** Those of a step's structures redrawn since its run whose identity is not known yet: whether it has changed hangs on them alone. */
export function redrawnUnknown(doc: Flow, step: WorkflowStep, by: string): number[][] {
  if (step.running || !step.ran || inputKey(doc, step, by) === step.ran.input) return [];
  return (redrawnInto(doc, step, by, step.ran) ?? []).flatMap(([ids]) => (compoundHash(doc.model, ids) === undefined ? [ids] : []));
}

/** The drawings some step's state waits on an identity of (`ranOnStill`), and whether `model` is one: its states are asked again once it lands. */
const waitedOn = new WeakSet<Model>();
export const identityWaited = (model: Model): boolean => waitedOn.has(model);

/** Whether a step is set as a run of it was, as far as the run tells: each option it holds a value of its own for, as that run had it. One the run does not have its plugin did not take, or a file of before did not keep. */
export const setAsRan = (step: Pick<WorkflowStep, "options">, { options: had = {} }: Pick<StepRan, "options">): boolean => Object.entries(step.options ?? {}).every(([o, v]) => !(o in had) || had[o] === v);

/**
 * Whether what comes into a step is still what its run ran on: by its key (`inputKey`) - or, that being another, by the structures drawn
 * its run kept, each the same compound (compoundOf `compoundHash`) however it is drawn now. Only one drawn otherwise has its identity worked
 * out, once, and until that is known it is not said to be the same. By those too where atoms carry map numbers, which the key does not say.
 */
function ranOnStill(doc: Flow, step: WorkflowStep, by: string, ran: StepRan): boolean {
  if (!keyTells(step, by, ran) && !setAsRan(step, ran)) return false;
  const mapped = ran.on && (ran.on.mapped || anyMapped(doc.model) || (ran.on.maps != null && (ran.on.maps !== "0" || !!doc.molecules3d?.some(numbersSaid))));
  if (inputKey(doc, step, by) === ran.input && !mapped) return true;
  return !!redrawnInto(doc, step, by, ran)?.every(([ids, was]) => {
    const now = compoundHash(doc.model, ids);
    if (now === undefined) waitedOn.add(doc.model);
    return now === was || (!!was && was === compoundHashUntied(doc.model, ids));
  });
}

/** The jobs a page's steps have waiting or running, by id (docs/WORKFLOWS.md, *When Meno closes*). */
export const jobsUnderWay = (doc: Pick<Flow, "steps">): string[] => (doc.steps ?? []).flatMap((s) => s.running?.jobs.map((j) => j.id) ?? []);

/** What the jobs a page's steps run change of it as they go on: the steps, and the texts their logs are shown in. */
const JOBS_CHANGE: ReadonlySet<string> = new Set(["steps", "texts"]);

/**
 * Whether what came of a page since it was saved, `saved` its state then and `now` its state now, is only how the jobs its file names
 * went on: that is had again as the file is opened, for it says they run. Not where anything was edited since, anything but its steps
 * and their logs is another - a conversation that said more, a PDF's compounds come -, or another job was begun, which the file does
 * not name. What is no change to be saved - a conversation scrolled - is none here either.
 */
export function onlyJobsSince(saved: WorkspaceDocument, now: WorkspaceDocument): boolean {
  const named = new Set(jobsUnderWay(saved));
  if (!named.size || amendedState(saved) !== now || !jobsUnderWay(now).every((j) => named.has(j))) return false;
  return (amendsOf(saved) as unknown as Record<string, unknown>[][]).every(([was, is]) => Object.keys({ ...was, ...is }).every((k) => JOBS_CHANGE.has(k) || Object.is(was[k], is[k])));
}

/** What a run's end changes of its step, and a job's log of the text it is shown in. */
const RUN_CHANGES: ReadonlySet<string> = new Set(["running", "ran", "runs"]);
const LOG_CHANGES: ReadonlySet<string> = new Set(["text"]);

/** Whether each of `now` is what stands in its place in `was`, but for the ones `may` be changed so, changed in nothing but `keys`. */
function sameBut<T extends object>(was: readonly T[] = [], now: readonly T[] = [], keys: ReadonlySet<string>, may: (was: T) => boolean): boolean {
  if (was.length !== now.length) return false;
  return now.every((x, i) => x === was[i] || (may(was[i]) && Object.keys({ ...was[i], ...x }).every((k) => keys.has(k) || Object.is(was[i][k as keyof T], x[k as keyof T]))));
}

/**
 * Whether what came of a page between `then` and `now` is only that the jobs it ran then were stopped, or went on till they were: the
 * steps they were of, and the logs shown. Not where anything else was drawn, moved, set or begun.
 */
export function onlyStoppedSince(then: WorkspaceDocument, now: WorkspaceDocument): boolean {
  const [was, is] = [then, now] as unknown as Record<string, unknown>[];
  const named = new Set(jobsUnderWay(then));
  return (
    Object.keys({ ...was, ...is }).every((k) => JOBS_CHANGE.has(k) || Object.is(was[k], is[k])) &&
    jobsUnderWay(now).every((j) => named.has(j)) &&
    sameBut(then.steps, now.steps, RUN_CHANGES, (s) => !!s.running) &&
    sameBut(then.texts, now.texts, LOG_CHANGES, (t) => !!t.of)
  );
}

/**
 * What a step's card says it is: nothing coming in; ready to run; its jobs
 * waiting or running; done, failed or stopped - or changed since, in what
 * comes in, its options or who does it, or in how Meno reads what came in.
 */
export type StepState = "no-input" | "ready" | "waiting" | "running" | "done" | "failed" | "stopped" | "changed";

export function stateOf(doc: Flow, step: WorkflowStep, by: string): StepState {
  // (its jobs under way: the card says which, as they were last looked at)
  if (step.running) return "running";
  // (a step that takes nothing in is ready as it is)
  const into = takesNothingBy(step.kind, by) || allWiresInto(doc, step.id).length > 0;
  if (!step.ran) return into ? "ready" : "no-input";
  // (what comes from a step not run yet, or run since, has changed)
  if (!into) return "changed";
  if (!ranOnStill(doc, step, by, step.ran)) return "changed";
  // (what came in is as it was, but an earlier version, which ran it, read some of it otherwise)
  if (step.ran.anew) return "changed";
  return step.ran.ok ? "done" : step.ran.stopped ? "stopped" : "failed";
}

/**
 * The steps to run to run `id`, in order: each before it that has not run,
 * has changed, failed, stopped or is running, and every step on a way from
 * one of those to `id` - done or not, it takes anew what they give - then
 * `id`. A step done that lies on no such way is not run, however near: a
 * step of two inputs runs the side not done, never the other. Each comes
 * after every one it takes from.
 */
export function chainTo(doc: Flow, id: number): number[] {
  const back = stepsBefore(doc, id).slice(0, 200);
  const before = new Set(back);
  const stale = back.filter((sid) => {
    const s = stepOf(doc, sid);
    return !!s && (s.running || stateOf(doc, s, byOf(s)) !== "done");
  });
  const runs = new Set(stale);
  for (const sid of stale) for (const after of stepsAfter(doc, sid)) if (before.has(after)) runs.add(after);
  // (the furthest first: by the longest way from each to `id`, longer than that of any step it gives to)
  const longest = new Map<number, number>([[id, 0]]);
  const wayFrom = (sid: number): number => {
    const known = longest.get(sid);
    if (known != null) return known;
    longest.set(sid, 0);
    const made = new Set((doc.sets ?? []).filter((b) => b.made?.step === sid).map((b) => b.id));
    const next = (doc.wires ?? []).filter((w) => made.has(w.from.set) && (w.to.step === id || before.has(w.to.step))).map((w) => w.to.step);
    const way = Math.max(0, ...next.map((n) => wayFrom(n) + 1));
    longest.set(sid, way);
    return way;
  };
  const order = back.filter((sid) => runs.has(sid));
  return [...order.sort((a, b) => wayFrom(b) - wayFrom(a) || back.indexOf(b) - back.indexOf(a)), id];
}

/** The steps after a step: those that take what it gives, and those after them. */
export function stepsAfter(doc: Flow, id: number): number[] {
  const out: number[] = [];
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length) {
    const at = queue.shift()!;
    // (every exit's set: what any of them gives comes down to the steps wired from it)
    const made = new Set((doc.sets ?? []).filter((b) => b.made?.step === at).map((b) => b.id));
    for (const wire of doc.wires ?? []) {
      if (made.has(wire.from.set) && !seen.has(wire.to.step)) {
        seen.add(wire.to.step);
        out.push(wire.to.step);
        queue.push(wire.to.step);
      }
    }
  }
  return out;
}

/** The steps a run of `targets` runs (store `runSteps`): each, and those before it it runs first (`chainTo`). */
export const stepsRun = (doc: Flow, targets: readonly number[]): number[] => [...new Set(targets.flatMap((t) => chainTo(doc, t)))];

/** What *Run all* runs: every step that is not done - not run, changed, failed or stopped - or is running, one with nothing coming in left as it is; and every step after one, which takes anew what it gives. */
export function allToRun(doc: Flow): number[] {
  const stale = (doc.steps ?? []).filter((s) => s.running || !["done", "no-input"].includes(stateOf(doc, s, byOf(s)))).map((s) => s.id);
  return heldByRepeats(doc, stale.flatMap((id) => [id, ...stepsAfter(doc, id)]));
}

/**
 * Steps to run, each a Repeat holds taken as that Repeat, once: the Repeat runs the steps it holds, pass by pass, and none of them is
 * run again on its own after it (found in review).
 */
export function heldByRepeats(doc: Flow, ids: readonly number[]): number[] {
  return [...new Set(ids.map((id) => repeatHolding(doc, id) ?? id))];
}
