/**
 * Where two of an atom's groups are alike in a drawing: what the one comparison of two readings asks of each
 * (lib/chem/perception/stereo/compare `compared`, its `alike`), so that a unit at an atom whose groups are alike - a wedge on a CH of
 * two methyls - is no unit either side.
 */
import { symmetryClasses } from "../../../../lib/layout/canonical";
import type { Alike, Said } from "../../../../lib/chem/perception/stereo/compare";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { identityInputOf } from "./identityOf";

/**
 * Where two of an atom's groups in `model` are alike, by their classes (lib/layout/canonical `symmetryClasses`, the configurations read
 * with them), its carried H a group too. `said` is what `model` says (chem/engineLayout `stereoOf`): its H's, carried and drawn plain.
 */
export function alikeIn(model: Model, said: Said): Alike {
  // (worked out only where it is asked past the first test below: the classes are the whole structure's)
  let full: Alike | null = null;
  const fully = (): Alike => {
    if (full) return full;
    const { input } = identityInputOf(model);
    const classes = symmetryClasses(input);
    const index = new Map(model.atoms.map((a, i) => [a.id, i]));
    const around: number[][] = input.atoms.map(() => []);
    for (const b of input.bonds) {
      around[b.a].push(b.b);
      around[b.b].push(b.a);
    }
    return (full = (at, besides) => {
      const i = index.get(at);
      if (i == null) return false;
      const not = besides == null ? -1 : (index.get(besides) ?? -1);
      const groups = around[i].filter((j) => j !== not).map((j) => classes[j]);
      for (let h = 0; h < (input.atoms[i].hs ?? 0); h++) groups.push(-1);
      return new Set(groups).size < groups.length;
    });
  };
  // (two groups whose first atoms are of different elements are never alike: where an atom's neighbours in the structure are each an
  //  atom of an element, none a label, and no two of one element - its H's, carried or drawn plain, counted as one at most - none of
  //  its groups are alike, and the structure's classes are not asked)
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const apart = (at: number, besides?: number) => {
    const hs = said.hydrogens.get(at) ?? 0;
    if (hs > 1) return false;
    const seen = new Set<string>(hs ? ["H"] : []);
    let count = seen.size;
    for (const b of model.bonds) {
      if (b.hydrogen || b.a === b.b || (b.a !== at && b.b !== at)) continue;
      const n = byId.get(b.a === at ? b.b : b.a);
      if (!n || n.id === besides || said.plain.has(n.id)) continue;
      if (!isElementSymbol(n.el) || n.abbrev) return false;
      seen.add(n.el);
      count++;
    }
    return seen.size === count;
  };
  return (at, besides) => !apart(at, besides) && fully()(at, besides);
}
