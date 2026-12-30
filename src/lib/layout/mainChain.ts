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

/**
 * What `endsOnChain` reads: a structure's bonds, which atoms are carbons, lie on a ring, are no H, and are drawn straight through; and
 * of a part laid out alone, which stand for what it goes on into, and what the whole structure says of the chain (`LayoutAtom.longChain`).
 */
type ThroughFour = Pick<Skeleton, "neighbours" | "carbon"> & {
  inRing: Pick<ReadonlySet<number>, "has">;
  heavy: (a: number) => boolean;
  straight: (a: number) => boolean;
  onward: (a: number) => boolean;
  said: (a: number) => boolean | undefined;
};

/**
 * Whether atom `a` is one of a chain's own as a carbon is: a carbon, or an N or a Si of four bonds that a chain of carbons runs through -
 * two of its neighbours carbons bonded to nothing else, two carbons that go on - as didodecyldimethylammonium's N and dimethyldioctylsilane's
 * Si are. A chain is drawn on through such an atom as through a carbon with two methyls.
 */
export function chainCarries(el: (a: number) => string | undefined, neighbours: Skeleton["neighbours"], a: number): boolean {
  if (el(a) === "C") return true;
  if ((el(a) !== "N" && el(a) !== "Si") || neighbours[a].length !== 4 || neighbours[a].some((b) => el(b) !== "C")) return false;
  return neighbours[a].filter((b) => neighbours[b].length === 1).length === 2;
}

/** How many atoms a chain of carbons has at least, through an atom of four bonds, to be laid as a zigzag there (`endsOnChain`). */
const THROUGH_LEAST = 8;
/** How many atoms the one group beside a single end may have, no more than an end is, for the chain to run on through (`endsOnChain`). */
const GROUP_MOST = 3;

/**
 * The two ends on a carbon of four bonds that a long chain of carbons runs through - 9,9-dimethylheptadecane's two methyls, a tertiary
 * alcohol's methyl and OH: a carbon in no ring, two of its four neighbours heavy atoms bonded to nothing else, and the longest way of
 * carbons in no ring by the other two of `THROUGH_LEAST` atoms or more, it with them, none of them on a ring (such a chain lies as the ring
 * sends it) and neither of the two on a straight run (an alkynol's carbon, a cross on the run's line). In a part laid out alone it is as
 * the whole structure has it, the chain's length past the part not being seen there. Drawn with the chain in its zigzag, a third of a turn
 * between its two bonds, and the ends a sixth of a turn apart on the wider side (GR-4.1.3's form for two ends and two that go on), not as a
 * cross, which puts a corner in the chain. One of the two may be a group of `GROUP_MOST` atoms or fewer, the one smallest there, and the
 * atom an N or a Si with two methyls (`chainCarries`). Null at any other atom, one with three ends (a tert-butyl's) or none.
 */
export function endsOnChain({ neighbours, carbon, inRing, heavy, straight, onward, said }: ThroughFour, a: number): [number, number] | null {
  if (neighbours[a].length !== 4 || inRing.has(a) || said(a) === false || (!said(a) && !carbon(a))) return null;
  const ends = neighbours[a].filter((b) => neighbours[b].length === 1 && heavy(b) && !(said(a) && onward(b)));
  // (one end, and the smallest group beside it, of three atoms at most in no ring: a CH2OH, a cyano, a carboxyl)
  if (ends.length === 1) {
    const small = neighbours[a]
      .filter((b) => b !== ends[0])
      .map((b) => ({ b, hung: hungFrom(neighbours, new Set([a]), b) }))
      .filter(({ hung }) => hung.length <= GROUP_MOST && hung.every((c) => heavy(c) && !inRing.has(c) && !onward(c)))
      .sort((p, q) => p.hung.length - q.hung.length);
    if (small.length === 1 || (small.length > 1 && small[0].hung.length < small[1].hung.length)) ends.push(small[0].b);
  }
  if (said(a)) return ends.length === 2 ? [ends[0], ends[1]] : null;
  const on = neighbours[a].filter((b) => !ends.includes(b));
  if (ends.length !== 2 || on.some((b) => neighbours[b].length === 1 || straight(b))) return null;
  let onRing = false;
  const reach = (b: number, from: number): number => {
    if (inRing.has(b)) onRing = true;
    return carbon(b) && !inRing.has(b) ? 1 + Math.max(0, ...neighbours[b].filter((c) => c !== from).map((c) => reach(c, b))) : 0;
  };
  const ways = on.map((b) => reach(b, a));
  return !onRing && Math.min(...ways) > 0 && 1 + ways[0] + ways[1] >= THROUGH_LEAST ? [ends[0], ends[1]] : null;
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
