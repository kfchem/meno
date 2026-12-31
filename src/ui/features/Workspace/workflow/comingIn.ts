/**
 * The names of the properties that come into a step, as far as they are
 * known before it runs (docs/WORKFLOWS.md, *What a step lacks is said before
 * it runs*): read of the entries wired in; and, where a step before it is to
 * run first, of the entries that one starts from, with what is known of what
 * it adds to them.
 */
import type { Entry, Property } from "../../../../lib/entry";
import { PROPERTY } from "../../../../lib/nodes/base";
import { noneHasWords } from "../../../../lib/nodes/match";
import { fitting, nameOf, namesIn, noneHasAmong, noneHasNamed, type Named } from "../../../../lib/nodes/names";
import { givenByDescriptors } from "../../../../lib/propertyHeads";
import type { DrawnRecord, Molecule3D, Wire, WorkflowStep } from "../store/types";
import { byOf, inputsFor, stepOptions, stepValues, takesNothingBy } from "./doers";
import { entryOfSet, FINISHED, setEntries } from "./entries";
import { allWiresInto, findSet, givesOf, inputOf, stateOf, stepOf, wiresInto } from "./flow";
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
  if (names.has(name) || fitting(name, names.keys()).length) return false;
  return !unrun.length || (givenByDescriptors(name) && !unrun.some((s) => mayGive(s, name)));
}

/** What is said of a name typed that fits several of what comes in alike (lib/nodes/names `nameOf`), where all that comes in is known; nothing where it does not. */
function severalFit(name: string, coming: readonly (Coming | undefined)[]): string | undefined {
  if (coming.some((c) => !c || c.unrun.length)) return undefined;
  const there = allOf(coming.map((c) => c!.names));
  const of = nameOf(name, there);
  return "why" in of && fitting(name, there.keys()).length > 1 ? of.why : undefined;
}

/** An option that holds a property's name, and the options that say it is read, as they stand then. */
type NameAt = { where: Readonly<Record<string, string>>; name: string };

/** The kinds that match the entries of their two inputs on a property typed, and where its name is. */
const MATCHES: Partial<Record<StepKind, NameAt>> = {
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

/** What a kind groups its entries by, where it does so by a property. */
const EACH_VALUE: NameAt = { where: { within: "each value" }, name: "groupBy" };
/** The kinds that read a property typed of each entry, one without it set aside, and where its name is: what they rank, sum or keep one of each by, what they group by, and whose rows a table's are. */
const READS: Partial<Record<StepKind, readonly NameAt[]>> = {
  rank: [{ where: {}, name: "property" }, EACH_VALUE],
  ensemble: [{ where: {}, name: "property" }, EACH_VALUE],
  merge: [{ where: { keep: "one" }, name: "property" }],
  "energy-window": [EACH_VALUE],
  duplicates: [EACH_VALUE],
  restraints: [{ where: {}, name: "on" }],
  "torsion-restraints": [{ where: {}, name: "on" }],
};

/** The name of a property a step's options give at `at`; none where they do not read it, or none is typed. */
function nameAt(values: ReturnType<typeof stepValues>, { where, name }: NameAt): string | undefined {
  return Object.entries(where).every(([option, set]) => values[option] === set) ? String(values[name] ?? "").trim() || undefined : undefined;
}

/**
 * What a step's card says it lacks before it runs, of the properties it is told to read by name: that none of what comes in has one, in
 * the words of its run or of a Filter's card. Nothing where that is not sure (`cannotCome`). A Filter's own is its conditions'
 * (./filterAsks).
 */
export function propertyNeeds(flow: Flow, step: WorkflowStep, who: Who = byOf): string | undefined {
  const values = stepValues(step);
  // (its inputs of entries, one that may be left without a wire only where it has one)
  const ports = inputsFor(step.kind, who(step)).filter((p) => !p.takes.includes("table") && !(p.optional && !wiresInto(flow, step.id, p.id).length));
  const on = MATCHES[step.kind];
  const matched = on && nameAt(values, on);
  if (matched) {
    const into = ports.map((p) => comingIn(flow, step.id, who, p.id));
    const several = severalFit(matched, into);
    if (several) return several;
    // (one name for both inputs, as the step reads it: where one has it as it is typed, the other's of other capitals is not it)
    const there = into.every((c) => c && !c.unrun.length) ? nameOf(matched, allOf(into.map((c) => c!.names))) : undefined;
    const on = there && "name" in there ? there.name : matched;
    const without = ports.filter((_, k) => {
      const c = into[k];
      return c && (there ? !c.names.has(on) : cannotCome(matched, c));
    });
    const words = noneHasWords(without.map((p) => p.name), matched);
    if (words) return words.charAt(0).toUpperCase() + words.slice(1);
  }
  const read = (READS[step.kind] ?? []).flatMap((at) => nameAt(values, at) ?? []);
  // (and those its options are taken from, entry by entry - of molecules in 3D: what is drawn gives an option none)
  const bound = step.bound && ports.every((p) => wiresInto(flow, step.id, p.id).every((w) => ["molecules", "conformers"].includes(givesOf(flow, w.from) ?? ""))) ? stepOptions(step, who(step)).flatMap((o) => step.bound![o.id]?.trim() || []) : [];
  const names = [...read, ...bound];
  if (!names.length) return undefined;
  const coming = ports.map((p) => comingIn(flow, step.id, who, p.id));
  const known = coming.filter((c): c is Coming => !!c);
  if (!known.length || known.length < coming.length) return undefined;
  const several = names.map((name) => severalFit(name, coming)).find((why) => why);
  if (several) return several;
  // (a symmetry number is found of an entry as it is summed)
  const lacks = names.find((name) => name !== PROPERTY.symmetryNumber && known.every((there) => cannotCome(name, there)));
  if (lacks == null) return undefined;
  return known.some((there) => there.unrun.length) ? noneHasNamed(lacks) : noneHasAmong(lacks, allOf(known.map((there) => there.names)));
}
