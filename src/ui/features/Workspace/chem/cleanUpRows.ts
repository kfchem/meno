import type { Cycle } from "../../../../lib/chem/cycle";
import { rowsFor, type CleanUpRow } from "../../../../lib/chem/cleanUpOptions";
import type { Arrow, Model, Plus } from "../store/types";
import { mappedSteps } from "./alikeAcross";
import { piecesAsked } from "./cleanUp";
import { stereoOf } from "./engineLayout";
import { bridgedRingAtoms, ringFactsOf } from "./perspectiveAsked";
import { groupsOnSkeleton } from "./skeletonKept";
import { inPerspective } from "./wayRound";

/** The atoms of a structure's sugar units' rings (lib/chem/perception/sugars), by id. */
export function sugarRingAtoms(part: Model): Set<number> {
  return new Set(ringFactsOf(part).sugars.units.flatMap((u) => u.atoms.map((i) => part.atoms[i].id)));
}

/** Whether a structure holds a sugar unit. */
const holdsSugar = (part: Model) => sugarRingAtoms(part).size > 0;

/** Whether a structure can be brought nearer a shape (*Shape*): turned whole - none held in perspective - or folded at a bond joining two parts of it. */
function foldable(part: Model): boolean {
  if (part.bonds.length < 2) return false;
  if (!inPerspective(part)) return true;
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const { rings, around } = ringFactsOf(part);
  return part.bonds.some(({ a, b, order }) => {
    const [p, q] = [index.get(a), index.get(b)];
    return order === 1 && p != null && q != null && !rings.some((r) => r.includes(p) && r.includes(q)) && around[p].length > 1 && around[q].length > 1;
  });
}

/** Whether a structure holds a stereocentre its drawing states that carries an H of its own, drawn or not (*Hydrogens*). */
function holdsStereoH(part: Model): boolean {
  const said = stereoOf(part);
  return [...said.centres.keys()].some((id) => (said.hydrogens.get(id) ?? 0) > 0);
}

/** Whether a structure holds a bridged ring system (*Perspective*): two of its rings share three atoms or more. */
const holdsBridged = (part: Model) => bridgedRingAtoms(part).size > 0;

/**
 * The options *Clean up with options* lists for the structures that hold `around` - every structure, where none is said - as Clean-up
 * takes them (chem/cleanUp `piecesAsked`, a label alone among them): those that can change anything there (lib/chem/cleanUpOptions
 * `rowsFor`) - whole, or by a part selected (`asked.part`); whether one of them holds a stereocentre carrying an H (`holdsStereoH`) or a bridged ring system (`holdsBridged`), both asked of a whole structure only;
 * and, where the screen was opened on a bond of one of them or one bond is
 * selected (`asked.bond`), what is said of that bond; and, where one of them lies in a step of a reaction drawn with the page's arrows
 * and "+" signs (`scheme`) whose atom map stands (chem/alikeAcross `mappedSteps`), what is said of the step. None, where there is no
 * structure.
 */
export function cleanUpRowsAt(
  model: Model,
  around: number | Iterable<number> | null,
  asked: { part?: boolean; bond?: number } = {},
  scheme: { arrows: readonly Arrow[]; pluses: readonly Plus[]; cycles?: readonly Cycle[] } = { arrows: [], pluses: [] },
): CleanUpRow[] {
  const parts = piecesAsked(model, around, true);
  if (!parts.length) return [];
  const bond = asked.bond != null && parts.some((p) => p.bonds.some((b) => b.id === asked.bond));
  const atoms = new Set(parts.flatMap((p) => p.atoms.map((a) => a.id)));
  // (the maps first: a page whose arrows keep none is read no further)
  const mapped = scheme.arrows.some((a) => a.atomMap) && mappedSteps(model, scheme.arrows, scheme.pluses, scheme.cycles).some((s) => [...s.before, ...s.after].some((ids) => ids.some((id) => atoms.has(id))));
  return rowsFor({ whole: !asked.part, sugar: parts.some(holdsSugar), turnable: parts.some((p) => p.bonds.length > 0) && !parts.some(inPerspective), bond, reaction: mapped, stereoH: !asked.part && parts.some(holdsStereoH), foldable: !asked.part && parts.some(foldable), bridged: !asked.part && parts.some(holdsBridged), groups: !asked.part && parts.some(groupsOnSkeleton) });
}
