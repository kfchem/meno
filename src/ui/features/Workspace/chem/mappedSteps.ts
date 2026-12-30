/** The reaction steps on the page whose atoms are mapped: what *Alike across the arrow* is offered by and asked of (chem/alikeAcross). */
import type { Cycle } from "../../../../lib/chem/cycle";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowEnds, inReadingOrder } from "../../../../lib/chem/reactionScheme";
import type { Arrow, Model, Plus } from "../store/types";
import { mapShows, mapStanding, reactionOf } from "./atomMap";

export type Pt = { x: number; y: number };

/**
 * A step of a drawn reaction whose atom map stands for the drawing: its arrow (by id), its structures before the arrow and after it -
 * each by its atoms' ids, in the order drawn along the arrow (chem/atomMap `reactionOf`) - and each heavy atom after the arrow its map
 * pairs with one of its own element before it, by id (after to before).
 */
export type MappedStep = { arrow: number; before: number[][]; after: number[][]; pairs: ReadonlyMap<number, number> };

/** The steps on the page whose arrows keep an atom map standing for the drawing as it is (`MappedStep`), in reading order. */
export function mappedSteps(model: Model, arrows: readonly Arrow[], pluses: readonly Plus[], cycles?: readonly Cycle[]): MappedStep[] {
  const steps = arrows.flatMap((arrow): (MappedStep & { at: Pt })[] => {
    const map = arrow.atomMap;
    if (!map || !mapShows(mapStanding(arrow, model))) return [];
    const { reactants, products } = reactionOf(model, arrow, pluses, arrows, cycles);
    if (!reactants.length || !products.length) return [];
    const [before, after] = [new Set(reactants.flat()), new Set(products.flat())];
    const mapping = map.maps[map.chosen] ?? map.maps[0] ?? [];
    const pairs = new Map<number, number>();
    mapping.forEach((r, j) => {
      const [p, q] = [map.product.atoms[j], map.reactant.atoms[r]];
      if (r < 0 || !p || !q || p.el !== q.el || p.el === "H") return;
      const [to, from] = [map.product.drawnFrom[j], map.reactant.drawnFrom[r]];
      if (to != null && from != null && after.has(to) && before.has(from)) pairs.set(to, from);
    });
    const { from, to } = arrowEnds(arrow);
    return [{ arrow: arrow.id, before: reactants, after: products, pairs, at: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } }];
  });
  return inReadingOrder(steps, (s) => s.at, NOMINAL_BOND_LENGTH / 2).map(({ at: _at, ...s }) => s);
}
