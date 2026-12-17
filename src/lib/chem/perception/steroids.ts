/**
 * The steroid skeletons of a structure, numbered as the steroid rules number them (3S-1.0 and 3S-1.1): each set of seventeen carbons
 * bonded as cyclopenta[a]phenanthrene is - the table's entry (./locantParents), read, not entered again: rings A, B and C of six atoms
 * and D of five, A fused to B at C-5 and C-10, B to C at C-8 and C-9, C to D at C-13 and C-14 - with no bond between two of them that the
 * skeleton has not, each atom at its locant. Asked through `Facts.steroids` and worked out on its first asking; the definition knows no
 * names. The skeleton is found whatever else the structure has: a sugar on its O at C-3 (a glycoside, whose name's parent may be the
 * sugar's), a ring fused on (a 5,6-epoxide's, a spiroketal's on C-16 and C-17), double bonds or an aromatic ring A anywhere in it. Its
 * numbering is the skeleton's own: the skeleton has no symmetry, so each set of atoms is numbered one way only.
 *
 * C-18 and C-19, the angular carbons (3S-1.1), are the carbon on C-13 and the carbon on C-10 that are not of the skeleton, where it has
 * exactly one; -1 where it has none (an aromatic ring A's C-10, a 19-nor steroid's) or more than one.
 *
 * Not a steroid here: a skeleton with an atom that is not carbon (an aza steroid's N in a ring: named from the steroid by replacement,
 * not of the table's skeleton), or one with a bond across it (a 3,5-cyclo steroid's), or one with a ring made larger or smaller.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";
import { LOCANT_PARENTS } from "./locantParents";

/** A steroid skeleton: its atom at each locant, C-18 and C-19. */
export type Steroid = {
  /** The atom at each locant: `at[k - 1]` is C-k, k from 1 to 17. */
  readonly at: readonly number[];
  /** C-18: the carbon on C-13 not of the skeleton; -1 for none or more than one. */
  readonly c18: number;
  /** C-19: the carbon on C-10 not of the skeleton; -1 for none or more than one. */
  readonly c19: number;
};

/** The rings of a steroid, each by its locants: A, B, C, D. */
export const STEROID_RINGS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5, 10],
  [5, 6, 7, 8, 9, 10],
  [8, 9, 11, 12, 13, 14],
  [13, 14, 15, 16, 17],
];

/** The skeleton as read from the table: for each locant 1 to 17 (index k - 1), the locants bonded to it. */
const SKELETON: readonly (readonly number[])[] = (() => {
  const entry = LOCANT_PARENTS.find((p) => p.name === "cyclopenta[a]phenanthrene")!;
  const n = entry.atoms.length;
  const number = entry.atoms.map((a) => Number(a.base));
  const bonded: number[][] = Array.from({ length: n }, () => []);
  const link = (p: number, q: number) => {
    bonded[p - 1].push(q);
    bonded[q - 1].push(p);
  };
  // (the periphery, each atom to the next and the last to the first; then the bonds across)
  for (let k = 0; k < n; k++) link(number[k], number[(k + 1) % n]);
  for (const [p, q] of entry.across) link(Number(p), Number(q));
  return bonded;
})();

/**
 * The locants in the order the search places them: ring B round from C-10, then A, C and D, each round from the atom it shares with the
 * ring before - each next one bonded to the one placed before it, and each ring closed, or found not to close, as soon as it can be.
 */
const SEARCH: readonly number[] = [10, 5, 6, 7, 8, 9, 1, 2, 3, 4, 11, 12, 13, 14, 15, 16, 17];

/** The steroid skeletons of a graph, from its facts: each once, in the order of the atom at C-10. */
export function steroidsOf(g: ChemGraph, f: Facts): Steroid[] {
  const n = g.atoms.length;
  // (only carbons in a ring system of seventeen atoms or more can be one)
  const inBig = new Array<boolean>(n).fill(false);
  for (const s of f.ringSystems) if (s.atoms.length >= 17 && s.rings.length >= 4) for (const a of s.atoms) inBig[a] = true;
  if (!inBig.some(Boolean)) return [];
  const can = (a: number) => inBig[a] && g.atoms[a].el === "C";
  const found: Steroid[] = [];
  const at = new Array<number>(17).fill(-1);
  // (each atom's locant where it is placed, 0 where it is not)
  const locantOf = new Array<number>(n).fill(0);
  const place = (i: number): void => {
    if (i === SEARCH.length) {
      found.push({ at: [...at], c18: angular(13), c19: angular(10) });
      return;
    }
    const k = SEARCH[i];
    const ties = SKELETON[k - 1];
    const placed = ties.filter((q) => at[q - 1] >= 0);
    const pool = placed.length ? f.around[at[placed[0] - 1]] : [...Array(n).keys()];
    for (const a of pool) {
      if (locantOf[a] || !can(a) || f.around[a].length < ties.length) continue;
      // (bonded to each placed atom it is bonded to in the skeleton, and to no other placed atom)
      if (!placed.every((q) => f.around[a].includes(at[q - 1])) || f.around[a].some((b) => locantOf[b] && !ties.includes(locantOf[b]))) continue;
      at[k - 1] = a;
      locantOf[a] = k;
      place(i + 1);
      locantOf[a] = 0;
      at[k - 1] = -1;
    }
  };
  const angular = (k: number): number => {
    const off = f.around[at[k - 1]].filter((b) => !locantOf[b] && g.atoms[b].el === "C");
    return off.length === 1 ? off[0] : -1;
  };
  place(0);
  return found.sort((p, q) => p.at[9] - q.at[9]);
}
