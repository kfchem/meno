/**
 * The question asked before a step or a set is deleted that runs, or with
 * which goes what is not seen on the page - a run the chemist keeps, the
 * molecules a set holds itself (./leaves: which are asked about): what
 * goes, in the chemist's words.
 */
import { selectedOf } from "../store/slices/selectionSlice";
import type { EditorState, WorkflowStep } from "../store/types";
import { gaveOf, namesOf } from "./earlierRuns";
import { heldOwn, holdsOwn } from "./entries";
import { kindInfo } from "./kinds";
import { flowLeaves, runningSteps, runsKept, type FlowIds } from "./leaves";

/** The question's words. */
export type DeleteQuestion = { title: string; message: string; label: string };

const several = (n: number, one: string, many: string) => (n === 1 ? one : `${n.toLocaleString("en-US")} ${many}`);
const listed = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/** The most runs a question names one by one; the rest are counted. */
const NAMED = 5;

/** The runs that go with a step as it is deleted, each by when it was, what it gave and whether it is kept: "14:02 (120 molecules, kept)". What it last did is named where that is kept: what that gave stays on the page. */
function runsGoing(s: WorkflowStep, now: number): string[] {
  const all = [...(s.ran ? [s.ran] : []), ...(s.runs ?? [])];
  const names = namesOf(all.map((r) => r.at), now);
  const first = s.ran ? 1 : 0;
  return [
    ...(s.ran?.keep ? [`${names[0]} (kept)`] : []),
    ...(s.runs ?? []).map((r, i) => `${names[first + i]} (${gaveOf(r)}${r.keep ? ", kept" : ""})`),
  ];
}

/** The question asked before what a Delete does not take at once (`flowLeaves`) is deleted: what runs, or goes with it and is not seen on the page; `more`, with other things selected. None where nothing of it is there any more. */
export function deleteAsked(page: Parameters<typeof heldOwn>[0] & Parameters<typeof flowLeaves>[0], ask: FlowIds & { more?: boolean }, now = Date.now()): DeleteQuestion | null {
  const steps = (page.steps ?? []).filter((s) => ask.steps.includes(s.id));
  const sets = (page.sets ?? []).filter((b) => ask.sets.includes(b.id));
  if (!steps.length && !sets.length) return null;
  const going = runningSteps(page);
  const [running, keeping, holding] = [steps.filter((s) => going.has(s.id)), steps.filter((s) => runsKept(s).length), sets.filter(holdsOwn)];
  const rest = ask.more ? "Everything else selected is deleted too." : "";
  const undo = (one: boolean) => `Undo brings ${one && !rest ? "it" : "them"} back until the workspace is closed.`;
  const words = (...xs: string[]) => xs.filter(Boolean).join(" ");
  const stopped = (n: number) => {
    if (running.some((s) => s.running)) return n === 1 ? "its jobs are stopped, and their files go with it." : "their jobs are stopped, and their files go with them.";
    // (no job of its own: a Repeat going round, or a step it holds between two of its runs)
    return running.some((s) => page.repeatPasses?.[s.id]) ? "the Repeat's passes stop." : `the Repeat that holds ${n === 1 ? "it" : "them"} is going round.`;
  };
  if (!steps.length)
    return {
      title: sets.length === 1 ? `Delete the set and the ${heldOwn(page, sets[0]) ?? "molecules"} it holds?` : `Delete ${sets.length} sets and the molecules they hold?`,
      message: words(`They are on no page: they go with ${sets.length === 1 ? "the set" : "the sets"}.`, rest, undo(false)),
      label: sets.length === 1 ? "Delete set" : "Delete sets",
    };
  const label = holding.length ? "Delete" : steps.length === 1 ? "Delete step" : "Delete steps";
  // (none of it runs any more: it came to its end while it was asked)
  if (!running.length && !keeping.length && !holding.length) return { title: `Delete ${several(steps.length, "the step", "steps")}?`, message: words(rest, undo(steps.length === 1)), label };
  if (!keeping.length && !holding.length)
    return { title: steps.length === 1 ? "Delete a step that is running?" : `Delete ${steps.length} steps that are running?`, message: words(capital(stopped(steps.length)), rest), label };
  const kept = keeping.reduce((n, s) => n + runsKept(s).length, 0);
  const runs = keeping.flatMap((s) => runsGoing(s, now).map((r) => (steps.length > 1 ? `${kindInfo(s.kind).name} ${r}` : r)));
  const said = [
    ...(running.length ? [`${steps.length === 1 ? "It is" : running.length === 1 ? "One step is" : running.length === steps.length ? "They are" : `${running.length} steps are`} running: ${stopped(running.length)}`] : []),
    ...(runs.length ? [`${steps.length === 1 ? "Its" : "Their"} ${runs.length === 1 ? "run goes" : "runs go"} with ${steps.length === 1 ? "it" : "them"}: ${listed(runs.length > NAMED ? [...runs.slice(0, NAMED - 1), `${runs.length - NAMED + 1} more`] : runs)}.`] : []),
    ...holding.slice(0, 1).map((b) => (holding.length === 1 ? `The set holds ${heldOwn(page, b) ?? "molecules"} on no page, which go with it.` : `The ${holding.length} sets hold molecules on no page, which go with them.`)),
    rest,
    undo(runs.length === 1 && !holding.length),
  ];
  const things = [several(steps.length, "the step", "steps"), ...(holding.length ? [several(holding.length, "a set", "sets")] : []), ...(kept ? [kept === 1 ? "the run you keep" : `the ${kept} runs you keep`] : [])];
  return { title: `Delete ${listed(things)}?`, message: words(...said), label };
}

/** The question asked before an undo or a redo that takes away steps that were running as it was asked for (`askUndo`): of those still there, as each is now. None where none is asked. */
export function undoAsked(st: Pick<EditorState, "askUndo" | "steps">): DeleteQuestion | null {
  const ask = st.askUndo;
  if (!ask) return null;
  const steps = st.steps.filter((s) => ask.steps.includes(s.id));
  const running = steps.filter((s) => s.running).length;
  const [one, label] = [steps.length <= 1, steps.length <= 1 ? "Delete step" : "Delete steps"];
  // (all come to their end while it was asked: their results go with them)
  if (!running) return { title: `Delete ${several(Math.max(1, steps.length), "the step", "steps")}?`, message: `${ask.by < 0 ? "Redo" : "Undo"} brings ${one ? "it" : "them"} back until the workspace is closed.`, label };
  if (running < steps.length) return { title: `Delete ${steps.length} steps?`, message: `${running === 1 ? "One is running: its jobs are stopped, and their files go with it." : `${running} are running: their jobs are stopped, and their files go with them.`}`, label };
  return { title: one ? "Delete a step that is running?" : "Delete steps that are running?", message: one ? "Its jobs are stopped, and their files go with it." : "Their jobs are stopped, and their files go with them.", label };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The question the page asks now (`askDelete`), none where it asks none. In a selection it is of what was asked about and of what a
 * Delete has come not to take at once since - a step that began to run while the question stood.
 */
export function questionNow(st: EditorState, now = Date.now()): DeleteQuestion | null {
  const ask = st.askDelete;
  if (!ask?.selected) return ask && deleteAsked(st, ask, now);
  const { selFlow } = ask.selected;
  const { stays } = flowLeaves(st, selFlow, "delete");
  const [sets, steps] = [new Set([...ask.sets, ...stays.sets]), new Set([...ask.steps, ...stays.steps])];
  const without = (ids: ReadonlySet<number>, asked: ReadonlySet<number>) => new Set([...ids].filter((id) => !asked.has(id)));
  const more = selectedOf({ ...ask.selected, selFlow: { ...selFlow, sets: without(selFlow.sets, sets), steps: without(selFlow.steps, steps) } }).any;
  return deleteAsked(st, { sets: [...sets], steps: [...steps], more }, now);
}
