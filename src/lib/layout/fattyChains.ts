// A fatty acyl's chain turned as a whole where it joins the rest of its piece (docs/LAYOUT-2D.md, *Chains*).

import { flip, type Grown } from "./assemble";
import { FATTY_CHAIN } from "./metrics";
import type { Molecule } from "./perceive";

/** The bonds that join a fatty acyl's chain to what it hangs from, each a bond the search may flip, nearest the rest first. */
export type FattyLink = readonly (readonly [number, number])[];

/**
 * The links of each fatty acyl in `piece` - the core's straight chain of `FATTY_CHAIN` carbons or more on an ester's or an amide's
 * carbonyl carbon (`Acyl` `chain`), as the measure reads one: the bond from the atom its O or N hangs from to that O or N, the O's or
 * N's bond to the carbonyl carbon, and the carbonyl carbon's bond to the chain; of them, those among `flips` (one held, or in a ring,
 * is not turned).
 */
export function fattyLinksIn(mol: Molecule, piece: readonly number[], flips: readonly (readonly [number, number])[]): FattyLink[] {
  const here = new Set(piece);
  const flipped = new Set(flips.map(([a, b]) => (a < b ? `${a},${b}` : `${b},${a}`)));
  const out: FattyLink[] = [];
  for (const acyl of mol.acyls.values()) {
    const chain = acyl.chain;
    if (!chain || chain.length < FATTY_CHAIN || !here.has(acyl.carbon) || (acyl.kind !== "ester" && acyl.kind !== "amide")) continue;
    const on = acyl.hetero[0];
    const from = mol.neighbours[on].find((v) => v !== acyl.carbon && mol.el[v] !== "H");
    const bonds = [
      ...(from == null ? [] : [[from, on] as const]),
      [on, acyl.carbon] as const,
      [acyl.carbon, chain[1]] as const,
    ].filter(([a, b]) => flipped.has(a < b ? `${a},${b}` : `${b},${a}`));
    if (bonds.length) out.push(bonds);
  }
  return out;
}

/**
 * A drawing with each fatty acyl's chain turned as a whole where it joins the rest: every way round of its links (`fattyLinksIn`)
 * tried together - each set of them flipped at once - and the one `measure` reads best kept, the chains taken in turn; the drawing
 * as it was (`score`, as `measure` reads it) where none is better. The search's first pass sets a drawing right one flip at a time,
 * keeping a flip only where it helps on its own: a chain laid toward the rest can need two or three of its links turned together
 * before it reads better (the chain on a macrolide's ring O, docs/LAYOUT-2D.md).
 */
export function fattyChainsTurned(mol: Molecule, pos: Grown, score: number, links: readonly FattyLink[], sides: Map<string, number>, measure: (pos: Grown) => number): { pos: Grown; score: number } {
  let best = { pos, score };
  for (const bonds of links) {
    const from = best.pos;
    for (let set = 1; set < 1 << bonds.length; set++) {
      const trial = new Map(from);
      bonds.forEach(([a, b], i) => {
        if (set & (1 << i)) flip(mol, trial, a, b, sides);
      });
      const s = measure(trial);
      if (s < best.score - 1e-6) best = { pos: trial, score: s };
    }
  }
  return best;
}
