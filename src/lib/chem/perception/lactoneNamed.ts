/**
 * The ester a macrolactone's ring is numbered from, by the core's locants: apart from ./macrolactones, which every structure's perception
 * reads, so that the locants come only with what lays a ring out.
 */
import type { ChemGraph } from "./graph";
import { locants } from "./locants";
import type { Macrolactone, RingLactone } from "./macrolactones";

/**
 * Of a macrolactone's lactones, the one its ring is numbered from: the only one, or of several (a macrodiolide's) the one whose ring O
 * the core's locants number 1 and its carbonyl carbon 2 - as the oxacycle's name numbers it, its heteroatoms the lowest locants (P-22.2,
 * P-31.1.4). None where the locants number no one of them so - the ring not the parent, or a tie no rule breaks (./locants `own`) - and
 * the caller then chooses by its own order. The locants are worked out only where there are several.
 */
export function lactoneNamedFrom(g: ChemGraph, m: Macrolactone): RingLactone | undefined {
  if (m.lactones.length === 1) return m.lactones[0];
  const { locant, own } = locants({ atoms: g.atoms, bonds: g.bonds });
  const unsure = new Set(own.map((o) => o.atom));
  const at = (a: number, base: string) => locant[a]?.base === base && !locant[a]?.sup && !unsure.has(a);
  const named = m.lactones.filter((l) => at(l.oxygen, "1") && at(l.carbonyl, "2"));
  return named.length === 1 ? named[0] : undefined;
}
