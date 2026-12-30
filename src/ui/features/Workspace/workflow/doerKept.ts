/**
 * What the runs of a step keep of the plugin that did them (store/types `StepRan.doer`), for where that plugin is not - a page in a browser,
 * an app it was never added to -: a plugin that is here is asked itself, always.
 */
import type { StepRan, WorkflowStep } from "../store/types";
import { pluginById } from "../../../../lib/calc/catalog";
import { byOf, doerOf, MENO, type Doer } from "./doers";
import { setAsRan } from "./flow";

const runsOf = (s: Pick<WorkflowStep, "ran" | "runs">): StepRan[] => [...(s.ran ? [s.ran] : []), ...(s.runs ?? [])];

/** Whether what is kept of `by` is what there is to go by: it is not Meno, and not here. */
export const goneFrom = (by: string): boolean => !!by && by !== MENO.id && !pluginById(by);

/** What the plugin `by`, not here, was called on its card, as any run of `steps` keeps it: a step it never ran is named by another's. */
export const nameKept = (steps: readonly WorkflowStep[] | undefined, by: string): string | undefined =>
  goneFrom(by) ? steps?.flatMap((s) => (byOf(s) === by ? runsOf(s) : [])).find((r) => r.doer)?.doer?.name : undefined;

/** Who does a step (doers `doerOf`), its plugin named as `steps`' runs keep it where it is not here. */
export function doerNamed(s: WorkflowStep, steps: readonly WorkflowStep[] | undefined): Doer | undefined {
  const name = nameKept(steps, byOf(s));
  return name ? { id: byOf(s), name } : doerOf(s);
}

/** How a step whose plugin is not here is set, in words: as its last run of the same kind, set the same, said; "" where none did. */
export const howKept = (s: WorkflowStep): string => (goneFrom(byOf(s)) ? runsOf(s).find((r) => r.doer && (r.kind ?? s.kind) === s.kind && setAsRan(s, r))?.doer?.how ?? "" : "");
