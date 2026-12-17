/**
 * The macrolactones of a structure: each ring of twelve atoms or more (of the smallest set) with an ester in it - the ester's carbonyl
 * carbon and the O on that carbon both atoms of the ring, a lactone's O-C(=O) - with the ring numbered as a macrolide's ring is: C-1 the
 * carbonyl carbon, C-2 its other neighbour on the ring, and on round the ring away from the O, the O last. A name's numbering of the
 * oxacycle (the O 1, the carbonyl carbon 2) runs round the ring the same way. A ring with several esters (a macrodiolide's) is given
 * numbered from each, and the one the ring's own numbering starts from is read where the core's locants give it (`lactoneNamedFrom`).
 * Read from the graph alone - the ester as the acyl carbons have it (./acyls), never a name; an amide in the ring as well (a
 * pipecolate's, sirolimus's) leaves the ester the lactone. Asked by the layout, which judges which way round the ring lies.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";
import { locants } from "./locants";

/** The fewest atoms of a ring that is a macrolactone's: a ring of twelve or more. */
export const MACROLACTONE = 12;

/** A lactone in a ring: its carbonyl carbon, its ring O, and the ring's atoms in order from C-1 (the carbonyl carbon) round to the O. */
export type RingLactone = {
  readonly carbonyl: number;
  readonly oxygen: number;
  /** The ring numbered from the carbonyl carbon: `numbered[0]` is C-1, `numbered[1]` C-2, the last the ring O. */
  readonly numbered: readonly number[];
};

/** A macrolactone: its ring (atoms in order round, as the smallest set has it) and each ester in it, numbered from that ester. */
export type Macrolactone = { readonly ring: readonly number[]; readonly lactones: readonly RingLactone[] };

/** The macrolactones of a graph, from its facts: each ring of twelve or more with an ester in it, in the order of the smallest set. */
export function macrolactonesOf(g: ChemGraph, f: Facts): Macrolactone[] {
  const esters = [...f.acyls.values()].filter((a) => a.kind === "ester" && a.form === "O" && a.inRing);
  if (!esters.length) return [];
  const out: Macrolactone[] = [];
  for (const ring of f.rings) {
    if (ring.length < MACROLACTONE) continue;
    const n = ring.length;
    const lactones: RingLactone[] = [];
    for (const ester of esters) {
      const k = ring.indexOf(ester.carbon);
      if (k < 0) continue;
      // (its O on the ring: a neighbour of the carbon round the ring, which way round fixes the numbering)
      const before = ring[(k - 1 + n) % n];
      const after = ring[(k + 1) % n];
      const oxygen = ester.hetero.find((o) => g.atoms[o].el === "O" && (o === before || o === after));
      if (oxygen == null) continue;
      const step = oxygen === before ? 1 : -1;
      const numbered = Array.from({ length: n }, (_, i) => ring[(((k + step * i) % n) + n) % n]);
      lactones.push({ carbonyl: ester.carbon, oxygen, numbered });
    }
    if (lactones.length) out.push({ ring, lactones });
  }
  return out;
}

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
