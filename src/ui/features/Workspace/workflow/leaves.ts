/**
 * What of a workflow leaves the page as it is cut or deleted, and what
 * does not without a word (docs/WORKFLOWS.md, *What a cut and a Delete
 * take*): one rule for the cut, the Delete key, a card's and a set's own
 * menu, a selection of many things, and a conversation's delete.
 *
 * - A step that is running is never cut: its results would come to
 *   nothing. Deleted, it is asked about first - its jobs are stopped. A
 *   Repeat going round runs, and so do the steps it holds (`runningSteps`).
 * - A step with a run the chemist keeps (*Earlier runs*) is cut like any
 *   other: a copy carries its runs. Deleted, it is asked about first - a
 *   run kept is never dropped unasked.
 * - A set that holds its molecules in 3D itself, on no page, is never cut:
 *   a copy does not carry them. Deleted, it is asked about first, as is one
 *   holding structures drawn it does not show, which a copy does carry.
 * - A Delete asks before anything goes: told no, the page is as it was; told
 *   yes, all of it goes, in one step of the history. A cut takes the rest.
 */
import type { WorkspaceDocument } from "../document";
import type { EditorState, StepRan, StepRunKept, WorkflowSet, WorkflowStep } from "../store/types";
import { holdsOwn } from "./entries";

/** A page's sets and steps, and the passes its Repeats are going through, where the page's own state is asked. */
type Flow = Pick<WorkspaceDocument, "sets" | "steps"> & Partial<Pick<EditorState, "repeatPasses">>;
/** Sets and steps of a page, by id. */
export type FlowIds = { sets: number[]; steps: number[] };

/** The runs of a step the chemist keeps: what it last did, and earlier ones. */
export const runsKept = (s: Pick<WorkflowStep, "ran" | "runs">): (StepRan | StepRunKept)[] => [...(s.ran ? [s.ran] : []), ...(s.runs ?? [])].filter((r) => r.keep);

/**
 * Whether *Stop* is a step's to give: its jobs run or are being asked for (`stepsReadying`), Meno works at it, it is a Repeat going round -
 * or its turn in the pass of the Repeat that holds it is still to come, where Stop is the Repeat's.
 */
export function canStop({ steps = [], repeatPasses = {}, menoWorking = {}, stepsReadying = {} }: Pick<Flow, "steps" | "repeatPasses"> & Partial<Pick<EditorState, "menoWorking" | "stepsReadying">>, id: number): boolean {
  const step = steps.find((s) => s.id === id);
  return !!step && !!(step.running || menoWorking[id] || stepsReadying[id] || repeatPasses[id] || steps.some((s) => s.holds?.includes(id) && repeatPasses[s.id]?.left?.includes(id)));
}

/** The steps that run, by id: those whose jobs run, and a Repeat going round (`repeatPasses`) with the steps it holds, between two of their runs too. */
export function runningSteps({ steps = [], repeatPasses = {} }: Pick<Flow, "steps" | "repeatPasses">): ReadonlySet<number> {
  return new Set(steps.flatMap((s) => (s.running || repeatPasses[s.id] ? [s.id, ...(s.holds ?? [])] : [])));
}

/** What of `given` leaves the page at once (`goes`), and what does not (`stays`): left where it is by a cut, asked about by a Delete. */
export function flowLeaves(flow: Flow, given: { sets: Iterable<number>; steps: Iterable<number> }, by: "cut" | "delete", running = runningSteps(flow)): { goes: FlowIds; stays: FlowIds } {
  const [setIds, stepIds] = [new Set(given.sets), new Set(given.steps)];
  const cut = by === "cut";
  const steps = (flow.steps ?? []).filter((s) => stepIds.has(s.id));
  const sets = (flow.sets ?? []).filter((b) => setIds.has(b.id));
  const stepStays = (s: WorkflowStep) => running.has(s.id) || (!cut && runsKept(s).length > 0);
  const setStays = (b: WorkflowSet) => (cut ? !!b.collection?.length : holdsOwn(b));
  const ids = (xs: readonly { id: number }[]) => xs.map((x) => x.id);
  return {
    goes: { sets: ids(sets.filter((b) => !setStays(b))), steps: ids(steps.filter((s) => !stepStays(s))) },
    stays: { sets: ids(sets.filter(setStays)), steps: ids(steps.filter(stepStays)) },
  };
}
