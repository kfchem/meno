/**
 * What a *Filter*'s card says of its conditions before it runs (docs/WORKFLOWS.md,
 * *Filter*): them as they are read by what comes into it - each number's
 * unit with it - and, where one names a property none of it has, that, with
 * the names there are. Nothing of it where nothing comes in yet, or what
 * does is to be made anew first: what it will carry is not known.
 */
import type { Entry, Property } from "../../../../lib/entry";
import { conditionsIn, namesIn, settled, type Named } from "../../../../lib/nodes/filter";
import type { DrawnRecord, Molecule3D, WorkflowStep } from "../store/types";
import { byOf, stepValues } from "./doers";
import { entryOfSet, FINISHED, setEntries } from "./entries";
import { findSet, inputOf, stateOf, stepOf, wiresInto } from "./flow";
import { filterHow } from "./kindSaid";
import { SOMETIMES } from "./compoundKeys";

type Flow = Parameters<typeof inputOf>[0];

/** The names each molecule's entries carry, worked out once for it: a molecule changed is a new one. */
const of3d = new WeakMap<Molecule3D, Named>();
function namesOf3d(m: Molecule3D): Named {
  let names = of3d.get(m);
  if (!names) of3d.set(m, (names = namesIn(setEntries([m], "molecules").map((e) => entryOfSet(e, "0")))));
  return names;
}

const STATE: Record<string, Property> = { state: { value: FINISHED, unit: "none", status: "computed" } };

/** The names what comes into a step carries, with their units; none where nothing does, or where it is not known yet what will. */
function comingIn(flow: Flow, step: number, who: (s: WorkflowStep) => string): Named | undefined {
  for (const w of wiresInto(flow, step)) {
    const made = findSet(flow, w.from.set)?.made?.step;
    const maker = made != null ? stepOf(flow, made) : undefined;
    if (maker && stateOf(flow, maker, who(maker)) !== "done") return undefined;
  }
  const input = inputOf(flow, step);
  if (!input) return undefined;
  if (input.holds !== "structures") {
    if (!input.molecules.length) return undefined;
    const there = new Map<string, Set<Entry["properties"][string]["unit"]>>();
    for (const m of input.molecules) for (const [name, units] of namesOf3d(m)) there.set(name, new Set([...(there.get(name) ?? []), ...units]));
    return there;
  }
  const records: (DrawnRecord | undefined)[] = [...input.records, ...(input.held ?? []).map((m) => m.record)];
  if (!input.structures.length && !records.length) return undefined;
  // (edited since their values were given, every one: each says so of itself as it runs)
  if (records.length && records.every((r) => r?.stale)) return undefined;
  return namesIn(records.map((r) => ({ properties: { ...r?.properties, ...STATE } })));
}

/** A Filter's conditions as its card says them; and why it cannot run, where one names nothing that comes into it. */
export function filterAsks(flow: Flow, step: WorkflowStep, who: (s: WorkflowStep) => string = byOf): { how: string; needs?: string } {
  const values = stepValues(step);
  const text = String(values.conditions ?? "");
  const match = values.match === "any" ? "any" : "all";
  const typed = conditionsIn(text, match);
  const there = "why" in typed || !typed.conditions.length ? undefined : comingIn(flow, step.id, who);
  if ("why" in typed || !there) return { how: filterHow(text, match) };
  const read = settled(typed.conditions, there, SOMETIMES);
  return { how: filterHow(text, match, there, SOMETIMES), ...("why" in read ? { needs: read.why } : {}) };
}
