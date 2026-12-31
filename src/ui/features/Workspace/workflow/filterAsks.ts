/**
 * What a *Filter*'s card says of its conditions before it runs (docs/WORKFLOWS.md,
 * *Filter*): them as they are read by what comes into it - each number's
 * unit with it - and, where one names a property none of it has, that, with
 * the names there are. Where what comes in is to be made anew first, it says
 * only what is sure then: a number no step before it gives (./comingIn).
 */
import { conditionsIn, settled } from "../../../../lib/nodes/filter";
import { noneHasNamed } from "../../../../lib/nodes/names";
import type { WorkflowStep } from "../store/types";
import { cannotCome, comingIn } from "./comingIn";
import { byOf, stepValues } from "./doers";
import type { inputOf } from "./flow";
import { filterHow } from "./kindSaid";
import { SOMETIMES } from "./compoundKeys";

type Flow = Parameters<typeof inputOf>[0];

/** A Filter's conditions as its card says them; and why it cannot run, where one names nothing that comes into it. */
export function filterAsks(flow: Flow, step: WorkflowStep, who: (s: WorkflowStep) => string = byOf): { how: string; needs?: string } {
  const values = stepValues(step);
  const text = String(values.conditions ?? "");
  const match = values.match === "any" ? "any" : "all";
  const typed = conditionsIn(text, match);
  const there = "why" in typed || !typed.conditions.length ? undefined : comingIn(flow, step.id, who);
  if ("why" in typed || !there) return { how: filterHow(text, match) };
  if (there.unrun.length) {
    const lacks = typed.conditions.flatMap((c) => ("its" in c ? [c.property, c.its] : [c.property])).find((name) => cannotCome(name, there));
    return { how: filterHow(text, match), ...(lacks != null ? { needs: noneHasNamed(lacks) } : {}) };
  }
  const read = settled(typed.conditions, there.names, SOMETIMES);
  return { how: filterHow(text, match, there.names, SOMETIMES), ...("why" in read ? { needs: read.why } : {}) };
}
