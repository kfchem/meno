import { rowsFor, type CleanUpRow } from "../../../../lib/chem/cleanUpOptions";
import { factsOf } from "../../../../lib/chem/perception/facts";
import type { ChemGraph } from "../../../../lib/chem/perception/graph";
import type { Arrow, Model, Plus } from "../store/types";
import { mappedSteps } from "./alikeAcross";
import { piecesAsked } from "./cleanUp";
import { readAs } from "./drawing";
import { stereoOf } from "./engineLayout";
import { inPerspective } from "./wayRound";

/** The atoms of a structure's sugar units' rings (lib/chem/perception/sugars), by id: read from what it is made of, as drawn. */
export function sugarRingAtoms(part: Model): Set<number> {
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const graph: ChemGraph = {
    atoms: part.atoms.map((a) => ({ el: readAs(a), ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: part.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }] : [])),
  };
  return new Set(factsOf(graph).sugars.units.flatMap((u) => u.atoms.map((i) => part.atoms[i].id)));
}

/** Whether a structure holds a sugar unit. */
const holdsSugar = (part: Model) => sugarRingAtoms(part).size > 0;

/** Whether a structure can be brought nearer a shape (*Shape*): turned whole - none held in perspective - or folded at a bond joining two parts of it. */
function foldable(part: Model): boolean {
  if (part.bonds.length < 2) return false;
  if (!inPerspective(part)) return true;
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const bonds = part.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }] : []));
  const facts = factsOf({ atoms: part.atoms.map((a) => ({ el: readAs(a) })), bonds });
  return bonds.some((b) => b.order === 1 && !facts.rings.some((r) => r.includes(b.a) && r.includes(b.b)) && facts.around[b.a].length > 1 && facts.around[b.b].length > 1);
}

/** Whether a structure holds a stereocentre its drawing states that carries an H of its own, drawn or not (*Hydrogens*). */
function holdsStereoH(part: Model): boolean {
  const said = stereoOf(part);
  return [...said.centres.keys()].some((id) => (said.hydrogens.get(id) ?? 0) > 0);
}

/**
 * The options *Clean up with options* lists for the structures that hold `around` - every structure, where none is said - as Clean-up
 * takes them (chem/cleanUp `piecesAsked`, a label alone among them): those that can change anything there (lib/chem/cleanUpOptions
 * `rowsFor`) - whole, or by a part selected (`asked.part`); whether one of them holds a stereocentre carrying an H (`holdsStereoH`, asked of a whole structure only);
 * and, where the screen was opened on a bond of one of them or one bond is
 * selected (`asked.bond`), what is said of that bond; and, where one of them lies in a step of a reaction drawn with the page's arrows
 * and "+" signs (`scheme`) whose atom map stands (chem/alikeAcross `mappedSteps`), what is said of the step. None, where there is no
 * structure.
 */
export function cleanUpRowsAt(
  model: Model,
  around: number | Iterable<number> | null,
  asked: { part?: boolean; bond?: number } = {},
  scheme: { arrows: readonly Arrow[]; pluses: readonly Plus[] } = { arrows: [], pluses: [] },
): CleanUpRow[] {
  const parts = piecesAsked(model, around, true);
  if (!parts.length) return [];
  const bond = asked.bond != null && parts.some((p) => p.bonds.some((b) => b.id === asked.bond));
  const atoms = new Set(parts.flatMap((p) => p.atoms.map((a) => a.id)));
  // (the maps first: a page whose arrows keep none is read no further)
  const mapped = scheme.arrows.some((a) => a.atomMap) && mappedSteps(model, scheme.arrows, scheme.pluses).some((s) => [...s.before, ...s.after].some((ids) => ids.some((id) => atoms.has(id))));
  return rowsFor({ whole: !asked.part, sugar: parts.some(holdsSugar), turnable: parts.some((p) => p.bonds.length > 0) && !parts.some(inPerspective), bond, reaction: mapped, stereoH: !asked.part && parts.some(holdsStereoH), foldable: !asked.part && parts.some(foldable) });
}
