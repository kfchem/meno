/**
 * The names of the properties that come into a step, as far as they are
 * known before it runs (docs/WORKFLOWS.md, *What a step lacks is said before
 * it runs*): read of the entries wired in; and, where a step before it is to
 * run first, of the entries that one starts from, with what is known of what
 * it adds to them.
 */
import type { Entry, Property } from "../../../../lib/entry";
import { namesIn, type Named } from "../../../../lib/nodes/filter";
import { noneHasWords } from "../../../../lib/nodes/match";
import { givenByDescriptors, propertyHead } from "../../../../lib/propertyHeads";
import type { DrawnRecord, Molecule3D, Wire, WorkflowStep } from "../store/types";
import { byOf, inputsFor, stepValues, takesNothingBy } from "./doers";
import { entryOfSet, FINISHED, setEntries } from "./entries";
import { allWiresInto, findSet, inputOf, stateOf, stepOf, wiresInto } from "./flow";
import type { StepKind } from "./kinds";

type Flow = Parameters<typeof inputOf>[0];
type Units = Set<Entry["properties"][string]["unit"]>;
type Who = (s: WorkflowStep) => string;

/** What comes into a step's input: the names its entries carry, with their units - and the steps before it, to be run first, that may add others (none: the names are all there are). */
export type Coming = { names: Named; unrun: readonly WorkflowStep[] };

/** The names each molecule's entries carry, worked out once for it: a molecule changed is a new one. */
const of3d = new WeakMap<Molecule3D, Named>();
function namesOf3d(m: Molecule3D): Named {
  let names = of3d.get(m);
  if (!names) of3d.set(m, (names = namesIn(setEntries([m], "molecules").map((e) => entryOfSet(e, "0")))));
  return names;
}

const STATE: Record<string, Property> = { state: { value: FINISHED, unit: "none", status: "computed" } };

/** The names the entries that come into an input now carry; none where nothing does. */
function namesNow(flow: Flow, step: number, port?: string): Named | undefined {
  const input = inputOf(flow, step, port);
  if (!input) return undefined;
  if (input.holds !== "structures") {
    if (!input.molecules.length) return undefined;
    return allOf(input.molecules.map(namesOf3d));
  }
  const records: (DrawnRecord | undefined)[] = [...input.records, ...(input.held ?? []).map((m) => m.record)];
  if (!input.structures.length && !records.length) return undefined;
  // (edited since their values were given, every one: each says so of itself as it runs)
  if (records.length && records.every((r) => r?.stale)) return undefined;
  return namesIn(records.map((r) => ({ properties: { ...r?.properties, ...STATE } })));
}

/** Several lists of names as one, each name with all its units. */
function allOf(lists: readonly Named[]): Named {
  const all = new Map<string, Units>();
  for (const list of lists) for (const [name, units] of list) all.set(name, new Set([...(all.get(name) ?? []), ...units]));
  return all;
}

/** Meno's kinds that hand on the entries they take as they came, some of them set aside: what one gives has the names that came into it, and a Tag's its own. */
export const HANDS_ON: readonly StepKind[] = ["tag", "filter", "rank", "energy-window"];

/**
 * What comes into step `step`'s input `port` - its first where none is named; undefined where nothing does, or where what does is not
 * there yet: a set still empty, a step before it with nothing wired in.
 */
export function comingIn(flow: Flow, step: number, who: Who = byOf, port?: string): Coming | undefined {
  /** The step a wire comes from that is to be run before it gives anything; none for a chemist's set, or a step done. */
  const unrunBefore = (w: Wire): WorkflowStep | undefined => {
    const made = findSet(flow, w.from.set)?.made?.step;
    const maker = made != null ? stepOf(flow, made) : undefined;
    return maker && stateOf(flow, maker, who(maker)) !== "done" ? maker : undefined;
  };
  const into = wiresInto(flow, step, port);
  if (!into.some(unrunBefore)) {
    const names = namesNow(flow, step, port);
    return names && { names, unrun: [] };
  }
  const lists: Named[] = [];
  const unrun = new Map<number, WorkflowStep>();
  // (back along the wires, through every step to be run, to the entries there are)
  const wires = [...into];
  for (const w of wires) {
    const maker = unrunBefore(w);
    if (!maker) {
      const names = namesNow({ ...flow, wires: [w] }, w.to.step, w.to.port);
      if (!names) return undefined;
      lists.push(names);
    } else if (!unrun.has(maker.id)) {
      unrun.set(maker.id, maker);
      const back = allWiresInto(flow, maker.id);
      if (!back.length && !takesNothingBy(maker.kind, who(maker))) return undefined;
      wires.push(...back);
    }
  }
  // (a Tag's own name, on every entry it hands on)
  const tags = new Map<string, Units>();
  for (const s of unrun.values()) if (s.kind === "tag") tags.set(String(stepValues(s).name ?? "").trim(), new Set(["none"]));
  lists.push(tags);
  return { names: allOf(lists), unrun: [...unrun.values()].filter((s) => !HANDS_ON.includes(s.kind)) };
}

/** Whether a step may give its entries a property typed `name`, one of the numbers Descriptors works out: it does so itself, or a model names what it gives; or the name stands in an option of it. */
function mayGive(s: WorkflowStep, name: string): boolean {
  return s.kind === "descriptors" || s.kind === "generate" || Object.values(stepValues(s)).some((v) => typeof v === "string" && v.toLowerCase().includes(name.toLowerCase()));
}

/**
 * Whether it is sure, before the steps in front have run, that nothing coming in will have the property typed `name`: no entry they
 * start from has it, and none of them gives it. Of a step's results only the numbers Descriptors works out are known to come from no
 * other kind; any other name is one it may give, and nothing is said of it.
 */
export function cannotCome(name: string, { names, unrun }: Coming): boolean {
  const low = name.toLowerCase();
  if ([...names.keys()].some((n) => n.toLowerCase() === low || propertyHead(n).toLowerCase() === low)) return false;
  return !unrun.length || (givenByDescriptors(name) && !unrun.some((s) => mayGive(s, name)));
}

/** How each kind that matches the entries of its two inputs on a property typed is told to: the options that say so, as they stand then, and the one that holds the name. */
const MATCHES: Partial<Record<StepKind, { where: Readonly<Record<string, string>>; name: string }>> = {
  rebond: { where: { pairs: "property" }, name: "property" },
  "path-search": { where: { pairs: "property" }, name: "property" },
  "saddle-point": { where: { pairs: "property" }, name: "property" },
  barrier: { where: { pairs: "property" }, name: "property" },
  "compare-bonding": { where: { reference: "property" }, name: "property" },
  "compare-torsions": { where: { reference: "property" }, name: "property" },
  "torsion-restraints": { where: { torsions: "reference", reference: "property" }, name: "property" },
  "atom-map": { where: { reference: "property" }, name: "property" },
  join: { where: {}, name: "on" },
};

/** What the card of a step that matches its two inputs on a property says it lacks, before it runs: which of them has no entry with it, and what gives them one to match on (lib/nodes/match `noneHasWords`, the line of its run). */
export function matchNeeds(flow: Flow, step: WorkflowStep, who: Who = byOf): string | undefined {
  const on = MATCHES[step.kind];
  if (!on) return undefined;
  const values = stepValues(step);
  const name = String(values[on.name] ?? "").trim();
  if (!name || Object.entries(on.where).some(([option, set]) => values[option] !== set)) return undefined;
  const without = inputsFor(step.kind, who(step))
    .filter((p) => !p.takes.includes("table"))
    .filter((p) => {
      const there = comingIn(flow, step.id, who, p.id);
      // (matched on as it is written, its capitals too: as the step reads it)
      return there && (there.unrun.length ? cannotCome(name, there) : !there.names.has(name));
    })
    .map((p) => p.name);
  const words = noneHasWords(without, name);
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : undefined;
}
