/**
 * The main chain of an open carbon skeleton, and the branch points it runs on through (docs/LAYOUT-2D.md, *Chains*).
 *
 * A long chain with a methyl, an OH or a C=O in its middle is one chain with something on it, not two chains that meet: phytanic acid,
 * 12-hydroxystearic acid. Read as two it was folded at the branch, its halves laid side by side as a lipid's chains are.
 */

/** What the chains are read from: a structure's bonds, which atoms are carbons, which lie on a ring, and its rings. */
export type Skeleton = {
  neighbours: readonly (readonly number[])[];
  carbon: (a: number) => boolean;
  inRing: ReadonlySet<number>;
  rings: readonly (readonly number[])[];
  ringsAt: (a: number) => number;
  /** Whether the bond between two atoms is a double one. */
  double: (a: number, b: number) => boolean;
};

/**
 * The main chain of each open carbon skeleton: its carbons in no ring, bonded to each other - and a three-membered ring's two of the
 * chain (lactobacillic acid's cyclopropane), the ring standing on the bond between them, where no carbon of either side is
 * double-bonded to another (an epoxide among cis double bonds: the chain folds there). It is the stretch all the skeleton's longest
 * chains share, in order: phytanic acid's from its carboxyl to the CH its two last methyls hang on. Three chains as long on one carbon
 * share that carbon alone: none of them is the main one, and there is none.
 */
export function mainChains({ neighbours, carbon, inRing, rings, ringsAt, double }: Skeleton): number[][] {
  const tips = new Set<number>();
  for (const ring of rings) {
    if (ring.length !== 3 || ring.some((a) => ringsAt(a) !== 1)) continue;
    const carrying = ring.filter((a) => carbon(a) && neighbours[a].length === 3 && neighbours[a].some((b) => carbon(b) && !inRing.has(b)));
    if (carrying.length === 2) carrying.forEach((a) => tips.add(a));
  }
  const on = (a: number) => carbon(a) && (!inRing.has(a) || tips.has(a));
  const along = (a: number, from: number) => neighbours[a].filter((b) => b !== from && on(b));
  const skeletonOf = (s: number) => {
    const skeleton = new Set([s]);
    for (const u of skeleton) for (const v of along(u, -1)) skeleton.add(v);
    return skeleton;
  };
  for (const tip of [...tips]) {
    const skeleton = [...skeletonOf(tip)];
    if (skeleton.some((a) => along(a, -1).some((b) => double(a, b)))) skeleton.forEach((a) => tips.delete(a));
  }
  /** The furthest of a skeleton from `a`, not by way of `from`, as the way to it. */
  const furthest = (a: number, from: number): number[] => {
    const before = new Map([[a, from]]);
    const reached = [a];
    for (const u of reached) {
      for (const v of along(u, before.get(u)!)) {
        before.set(v, u);
        reached.push(v);
      }
    }
    const way = [reached[reached.length - 1]];
    while (way[way.length - 1] !== a) way.push(before.get(way[way.length - 1])!);
    return way;
  };
  const seen = new Set<number>();
  const out: number[][] = [];
  for (let s = 0; s < neighbours.length; s++) {
    if (seen.has(s) || !on(s)) continue;
    for (const a of skeletonOf(s)) seen.add(a);
    const longest = furthest(furthest(s, -1)[0], -1);
    const last = longest.length - 1;
    // (from an end inwards: past the last carbon another way as long leaves from, that one its end)
    const shared = (chain: readonly number[]) => {
      let from = 0;
      for (let i = 1; i <= last / 2; i++) {
        const [a, on1, on2] = [chain[i], chain[i - 1], chain[i + 1]];
        if (along(a, on1).some((b) => b !== on2 && furthest(b, a).length === i)) from = i;
      }
      return from;
    };
    const [from, to] = [shared(longest), last - shared([...longest].reverse())];
    if (from < to) out.push(longest.slice(from, to + 1));
  }
  return out;
}

/**
 * The branch points main chains (`mainChains`) run on through, each with its two atoms along the chain: where each thing branching off
 * there is no more, in atoms, than the chain has on its shorter side of there. A ceramide's NH, its other chain on it, leaves the CH2OH
 * past it no part of the line.
 */
export function chainAtBranches(neighbours: Skeleton["neighbours"], chains: readonly (readonly number[])[]): Map<number, readonly [number, number]> {
  const out = new Map<number, readonly [number, number]>();
  for (const chain of chains) {
    const on = new Set(chain);
    for (let i = 1; i + 1 < chain.length; i++) {
      const a = chain[i];
      if (neighbours[a].length < 3) continue;
      const shorter = Math.min(i, chain.length - 1 - i);
      const small = neighbours[a].every((b) => on.has(b) || hungFrom(neighbours, on, b).length <= shorter);
      if (small) out.set(a, [chain[i - 1], chain[i + 1]]);
    }
  }
  return out;
}

/** What hangs from a chain by its atom `b` beside it: that atom and all past it that is not on the chain. */
export function hungFrom(neighbours: Skeleton["neighbours"], chain: ReadonlySet<number>, b: number): number[] {
  const seen = new Set([b]);
  const past = [b];
  for (const u of past) {
    for (const v of neighbours[u]) {
      if (seen.has(v) || chain.has(v)) continue;
      seen.add(v);
      past.push(v);
    }
  }
  return past;
}
