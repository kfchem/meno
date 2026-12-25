/**
 * The atom map of a catalytic cycle's arrow (docs/ATOM-MAPPING.md, *On a
 * catalytic cycle*). A cycle's arrows are not kept - they are drawn between
 * what lies on its circle - so an arrow's map is kept on the page, between
 * the structures before and after it (chem/structureMaps), and says which
 * cycle it was made on: numbered, shown, stepped, renumbered and written as
 * any map between structures is, and gone with its cycle.
 */
import { styleOf } from "../../../../lib/chem/style";
import type { Cycle } from "../../../../lib/chem/cycle";
import type { EditorState, Model } from "../store/types";
import { cycleThings, stepAt, stepsOfCycle, type CycleStep } from "../utils/cycles";
import { mapShows, mapStanding } from "./atomMap";
import type { StructureMap } from "./structureMaps";

type Page = Pick<EditorState, "model" | "captions" | "docStyle" | "cycles" | "structureMaps">;

const drawnAtoms = (side: StructureMap["map"]["reactant"]) => new Set(side.drawnFrom.filter((id): id is number => id != null));
const shares = (p: ReadonlySet<number>, q: ReadonlySet<number>) => [...p].some((x) => q.has(x));
const same = (p: ReadonlySet<number>, q: ReadonlySet<number>) => p.size === q.size && [...p].every((x) => q.has(x));

/** A step's two sides, each its structures' atoms in one. */
const sidesOf = (s: CycleStep) => ({ before: new Set(s.before.flat()), after: new Set(s.after.flat()) });
/**
 * Whether a map's side is of exactly the structures `pieces`: each of them has an atom in it, and it has none of another. Asked by the
 * structure, not by the atom: what is drawn as a label (Cp, cod, LnPd) is atoms in 3D that the drawing has none of, and a hydrogen
 * drawn since on a centre is the same structure's (utils/drawnLink `signatureOf`, which says whether the map stands).
 */
function isOf(side: StructureMap["map"]["reactant"], pieces: readonly number[][]): boolean {
  const drawn = drawnAtoms(side);
  const of = new Set(pieces.flat());
  return drawn.size > 0 && pieces.every((p) => p.some((id) => drawn.has(id))) && [...drawn].every((id) => of.has(id));
}
/** Whether a map leads the way a step does: from a structure before its arrow to one after it. */
const along = (m: StructureMap, s: ReturnType<typeof sidesOf>) => shares(drawnAtoms(m.map.reactant), s.before) && shares(drawnAtoms(m.map.product), s.after);

const thingsOn = (page: Page, c: Cycle) => cycleThings(page.model, page.captions, styleOf(page.docStyle), [c]);

/** The arrow of a cycle at an angle round it (`stepAt`), and how its atom map stands. */
export type StepMap = {
  step: CycleStep;
  /** Its map: of exactly the structures before and after it, that way. None made, unset. */
  map?: StructureMap;
  /** None made; made of these structures before an edit, or of the step as it was before the cycle was turned round or another structure came on to it; partial; or ready. */
  standing: "none" | "changed" | "incomplete" | "ready";
  /** The maps one made now takes the place of, by id. */
  replacing: number[];
};

/**
 * The arrow of the cycle `id` at an angle round it, and its atom map: null
 * where it is no reaction (`stepAt`). Its map is one of exactly the
 * structures before and after it - made here, or between the two selected -
 * the newest, of several. One made here takes the place of those, and of
 * the cycle's own maps that this step was, and that are of no arrow of the
 * cycle any longer: from the same starting material, or to the same product
 * - made before a structure came on to the circle between two others - or
 * exactly the other way, made before it was turned round. A map that only
 * meets this step, its product this one's starting material or the other
 * way about, is the arrow's beside it: never taken.
 */
export function stepMapAt(page: Page, id: number, angle: number): StepMap | null {
  const c = page.cycles.find((x) => x.id === id);
  if (!c) return null;
  const things = thingsOn(page, c);
  const step = stepAt(c, things, angle);
  if (!step) return null;
  const here = sidesOf(step);
  const leads = (m: StructureMap, from: number[][], to: number[][]) => isOf(m.map.reactant, from) && isOf(m.map.product, to);
  const exact = page.structureMaps.filter((m) => leads(m, step.before, step.after));
  const steps = stepsOfCycle(c, things).map(sidesOf);
  const was = (m: StructureMap) => shares(drawnAtoms(m.map.reactant), here.before) || shares(drawnAtoms(m.map.product), here.after) || leads(m, step.after, step.before);
  const old = page.structureMaps.filter((m) => m.cycle === id && !exact.includes(m) && was(m) && (along(m, here) || !steps.some((s) => along(m, s))));
  const map = exact[exact.length - 1];
  const shown = (m: StructureMap) => m.map.shown && mapShows(mapStanding({ atomMap: m.map }, page.model));
  return {
    step,
    ...(map ? { map } : {}),
    standing: map ? standingOf(map, page.model) : old.some(shown) ? "changed" : "none",
    replacing: [...exact, ...old].map((m) => m.id),
  };
}

/** A map between structures has no arrow of its own to come to mean no reaction: never refused. */
const standingOf = (m: StructureMap, model: Model) => mapStanding({ atomMap: m.map }, model) as Exclude<ReturnType<typeof mapStanding>, "refused">;

/** The step of its cycle a map made there is of now, or null: its cycle gone or turned round, or its structures no longer next to each other on it. */
export function stepOfMap(page: Page, m: StructureMap): CycleStep | null {
  const c = m.cycle == null ? undefined : page.cycles.find((x) => x.id === m.cycle);
  return (c && stepsOfCycle(c, thingsOn(page, c)).find((s) => along(m, sidesOf(s)))) ?? null;
}

/** Whether a step is still one of the cycle `id`: the same structures before and after an arrow of it. */
export function stepStands(page: Page, id: number, step: CycleStep): boolean {
  const c = page.cycles.find((x) => x.id === id);
  const was = sidesOf(step);
  return !!c && stepsOfCycle(c, thingsOn(page, c)).map(sidesOf).some((s) => same(s.before, was.before) && same(s.after, was.after));
}
