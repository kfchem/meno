/**
 * A step on something that stands in a stack (docs/PRESENTING.md, *Steps*): the molecules in 3D one file brought, or its records drawn
 * flat, stand in one place, one of them shown at a time (../utils/stacks). A step names one of them, the one shown as it was added;
 * the talk takes it for the stack, whichever it shows: what the step shows, takes away, or has its number on is what is seen there.
 * Laid out as a grid, each of them is itself. Pure: it reads a page, and changes nothing.
 */
import type { EditorState, SlideStep, Thing } from "../store/types";
import { shownOf } from "../utils/stacks";
import { structureNames, thingsNamed } from "./slideSteps";

export type StackedPage = Pick<EditorState, "model" | "fullModel" | "molecules3d" | "stacksShown">;

/** What of a stack is seen, and what of it is not. */
type Stood = { seen: Thing[]; hidden: Thing[] };

/** The stack a thing stands in with others, one of them shown at a time; none, where it stands by itself. */
type StoodOn = (t: Thing) => Stood | undefined;

const read = new WeakMap<object, { page: StackedPage; of: StoodOn }>();

/** Each thing's stack on a page: worked out once while the page and what its stacks show are the same. */
function stoodOn(page: StackedPage): StoodOn {
  const had = read.get(page.fullModel);
  if (had && had.page.model === page.model && had.page.molecules3d === page.molecules3d && had.page.stacksShown === page.stacksShown) return had.of;
  const [molecules, structures] = [moleculesStood(page), structuresStood(page)];
  const of: StoodOn = (t) => ("structure" in t ? structures(t.structure) : t.thing === "molecule" ? molecules.get(t.id) : undefined);
  const { model, fullModel, molecules3d, stacksShown } = page;
  read.set(page.fullModel, { page: { model, fullModel, molecules3d, stacksShown }, of });
  return of;
}

/** The stacks of molecules in 3D, by each of their molecules. */
function moleculesStood(page: StackedPage): Map<number, Stood> {
  const out = new Map<number, Stood>();
  const stacks = new Map<number, Stood & { shown: number | null }>();
  for (const m of page.molecules3d) {
    if (!m.stack || m.stack.spread) continue;
    let stood = stacks.get(m.stack.id);
    if (!stood) stacks.set(m.stack.id, (stood = { seen: [], hidden: [], shown: shownOf(page.molecules3d, m.stack.id, page.stacksShown) }));
    stood[m.id === stood.shown ? "seen" : "hidden"].push({ thing: "molecule", id: m.id });
    out.set(m.id, stood);
  }
  return out;
}

/** The stacks of records drawn flat, by any atom of theirs. */
function structuresStood(page: StackedPage): (atom: number) => Stood | undefined {
  // (the drawing as it is shown is the whole one, where nothing of it is out of sight)
  if (page.model === page.fullModel) return () => undefined;
  const names = structureNames(page.fullModel);
  const seen = new Set(page.model.atoms.map((a) => a.id));
  const out = new Map<number, Stood>();
  const stacks = new Map<number, Stood>();
  for (const a of page.fullModel.atoms) {
    // (each structure once, by the atom that names it)
    if (!a.stack || a.stack.spread || names.get(a.id) !== a.id) continue;
    let stood = stacks.get(a.stack.id);
    if (!stood) stacks.set(a.stack.id, (stood = { seen: [], hidden: [] }));
    stood[seen.has(a.id) ? "seen" : "hidden"].push({ structure: a.id });
    out.set(a.id, stood);
  }
  return (atom) => out.get(names.get(atom) ?? atom);
}

/** What is seen where a thing is: itself or, out of sight in its stack, what the stack shows - a record drawn flat may be of several structures. */
export function seenFor(page: StackedPage): (t: Thing) => readonly Thing[] {
  const of = stoodOn(page);
  const names = structureNames(page.fullModel);
  const same = (a: Thing, b: Thing) => ("structure" in a ? "structure" in b && (names.get(b.structure) ?? b.structure) === a.structure : "thing" in b && a.id === b.id);
  return (t) => {
    const stood = of(t);
    return stood?.hidden.some((h) => same(h, t)) ? stood.seen : [t];
  };
}

/** The one thing seen where a thing is, for what is of one alone - a side of a morph, a small drawing: itself or, out of sight in its stack, the first of what the stack shows. */
export function oneSeenFor(page: StackedPage): (t: Thing) => Thing {
  const seen = seenFor(page);
  return (t) => seen(t)[0] ?? t;
}

/**
 * A slide's steps as the talk goes through them: a step on one of a stack is on what the stack shows and on all of it that is out of
 * sight, so that nothing of the stack is seen before its step, whichever is shown by then. A morph, each of whose things goes into one, is
 * of what is seen. The steps given, where none of them is on a stack.
 */
export function stepsOnStacks(page: StackedPage): (steps: readonly SlideStep[]) => readonly SlideStep[] {
  const of = stoodOn(page);
  const seen = seenFor(page);
  const one = oneSeenFor(page);
  return (steps) =>
    steps.some((s) => thingsNamed(s).some(of))
      ? steps.map((s) => (s.into !== undefined ? { ...s, things: s.things.map(one), into: one(s.into) } : { ...s, things: s.things.flatMap((t) => [...seen(t), ...(of(t)?.hidden ?? [])]) }))
      : steps;
}
