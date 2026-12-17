import { rowsFor, type CleanUpRow } from "../../../../lib/chem/cleanUpOptions";
import { factsOf } from "../../../../lib/chem/perception/facts";
import type { ChemGraph } from "../../../../lib/chem/perception/graph";
import type { Model } from "../store/types";
import { fragmentsHolding, fragmentsOf, partOf } from "./cleanUp";
import { readAs } from "./drawing";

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

/**
 * The options *Clean up with options* lists for the whole structures that hold `around` - every structure, where none is said - as
 * Clean-up takes them (chem/cleanUp `cleanUp`): those that can change anything there (lib/chem/cleanUpOptions `rowsFor`). None, where
 * there is no structure.
 */
export function cleanUpRowsAt(model: Model, around: number | Iterable<number> | null): CleanUpRow[] {
  const all = around == null ? fragmentsOf(model, false) : fragmentsHolding(model, typeof around === "number" ? [around] : around, false);
  const parts = all.map((ids) => partOf(model, ids)).filter((part) => part.bonds.length > 0);
  if (!parts.length) return [];
  return rowsFor({ whole: true, sugar: parts.some(holdsSugar) });
}
