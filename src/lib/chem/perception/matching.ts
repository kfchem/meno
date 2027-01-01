/**
 * Atoms paired along their bonds, no atom in two pairs: where a ring system's double bonds can be, and which of its atoms must go without one.
 * Every answer takes a number of steps that grows with a power of the atoms only: no set of atoms is tried after another.
 */
type Bonds = readonly { a: number; b: number }[];

/** The atoms an unpaired one reaches: `outer`, those that can be alone in its stead; `end`, another unpaired one (or -1), `before` the way there. */
function reach(root: number, near: readonly number[][], mate: readonly number[]) {
  const before = near.map(() => -1);
  const base = near.map((_, i) => i);
  const outer = near.map((_, i) => i === root);
  const queue = [root];
  const meeting = (a: number, b: number) => {
    const way = new Set<number>();
    for (let x = base[a]; ; x = base[before[mate[x]]]) {
      way.add(x);
      if (mate[x] < 0) break;
    }
    let x = base[b];
    while (!way.has(x)) x = base[before[mate[x]]];
    return x;
  };
  const mark = (from: number, to: number, next: number, ring: Set<number>) => {
    for (let [x, child] = [from, next]; base[x] !== to; child = mate[x], x = before[mate[x]]) {
      ring.add(base[x]).add(base[mate[x]]);
      before[x] = child;
    }
  };
  let end = -1;
  for (let q = 0; q < queue.length && end < 0; q++) {
    const x = queue[q];
    for (const y of near[x]) {
      if (base[x] === base[y] || mate[x] === y) continue;
      if (y === root || (mate[y] >= 0 && before[mate[y]] >= 0)) {
        const top = meeting(x, y);
        const ring = new Set<number>();
        mark(x, top, y, ring);
        mark(y, top, x, ring);
        base.forEach((b, i) => {
          if (!ring.has(b)) return;
          base[i] = top;
          if (!outer[i]) {
            outer[i] = true;
            queue.push(i);
          }
        });
      } else if (before[y] < 0) {
        before[y] = x;
        if (mate[y] < 0) {
          end = y;
          break;
        }
        outer[mate[y]] = true;
        queue.push(mate[y]);
      }
    }
  }
  return { end, before, outer };
}

/** The atoms `on` by their numbers, the atoms beside each, and one largest set of pairs (J. Edmonds, Can. J. Math. 1965, 17, 449: odd rings are drawn together). */
function pairing(on: ReadonlySet<number>, bonds: Bonds) {
  const ids = [...on];
  const at = new Map(ids.map((a, i) => [a, i]));
  const near: number[][] = ids.map(() => []);
  for (const { a, b } of bonds) {
    const i = at.get(a);
    const j = at.get(b);
    if (i == null || j == null || i === j) continue;
    near[i].push(j);
    near[j].push(i);
  }
  const mate = ids.map(() => -1);
  // (most pairs at once, without a search)
  near.forEach((to, i) => {
    const j = mate[i] < 0 ? to.find((x) => mate[x] < 0) : undefined;
    if (j != null) [mate[i], mate[j]] = [j, i];
  });
  for (let root = 0; root < ids.length; root++) {
    if (mate[root] >= 0) continue;
    const found = reach(root, near, mate);
    let { end } = found;
    while (end >= 0) {
      const x = found.before[end];
      const next = mate[x];
      [mate[end], mate[x]] = [x, end];
      end = next;
    }
  }
  return { ids, near, mate };
}

/** One largest set of pairs of the atoms `on`, each atom's partner. */
export function mostPairs(on: ReadonlySet<number>, bonds: Bonds): Map<number, number> {
  const { ids, mate } = pairing(on, bonds);
  return new Map(mate.flatMap((j, i): [number, number][] => (j < 0 ? [] : [[ids[i], ids[j]]])));
}

/**
 * The fewest atoms, all of `from`, that left out of `on` let every other be paired, and of such sets the lowest in the order of `from`; null where
 * none does. The atoms a largest pairing can leave alone are the independent sets of a matroid, so that each is taken as it comes and none tried again.
 */
export function leastLeft(on: ReadonlySet<number>, from: readonly number[], bonds: Bonds): number[] | null {
  const pairs = mostPairs(on, bonds).size;
  const many = on.size - pairs;
  const left = new Set(on);
  const out: number[] = [];
  for (const x of from) {
    if (out.length === many) break;
    if (!left.delete(x)) continue;
    if (mostPairs(left, bonds).size === pairs) out.push(x);
    else left.add(x);
  }
  return out.length === many ? out : null;
}

/**
 * Every set of the fewest atoms that left out of `on` let all others be paired, each in rising order; null where there are more than `most`.
 * The atoms that can be alone are those an unpaired one reaches, so that only these are taken; parts that no bond joins are settled one by one.
 */
export function everyLeast(on: ReadonlySet<number>, bonds: Bonds, most: number): number[][] | null {
  const parts: number[][] = [];
  const { ids, near, mate } = pairing(on, bonds);
  const seen = new Set<number>();
  ids.forEach((_, i) => {
    if (seen.has(i)) return;
    const part = new Set([i]);
    for (const x of part) for (const y of near[x]) part.add(y);
    for (const x of part) seen.add(x);
    if ([...part].some((x) => mate[x] < 0)) parts.push([...part].map((x) => ids[x]));
  });
  let steps = 4 * most;
  const sets = (left: ReadonlySet<number>, after: number): number[][] => {
    const now = pairing(left, bonds);
    const alone = now.mate.flatMap((j, i) => (j < 0 ? [i] : []));
    if (!alone.length) return [[]];
    if (steps-- <= 0) return [];
    const can = new Set(alone.flatMap((root) => reach(root, now.near, now.mate).outer.flatMap((x, i) => (x && now.ids[i] > after ? [now.ids[i]] : []))));
    const rising = [...can].sort((a, b) => a - b);
    if (alone.length === 1) return rising.map((x) => [x]);
    return rising.flatMap((x) => sets(new Set([...left].filter((y) => y !== x)), x).map((rest) => [x, ...rest]));
  };
  let all: number[][] = [[]];
  for (const part of parts) {
    const own = sets(new Set(part), -1);
    if (steps < 0 || all.length * own.length > most) return null;
    all = all.flatMap((a) => own.map((b) => [...a, ...b].sort((p, q) => p - q)));
  }
  return all;
}
