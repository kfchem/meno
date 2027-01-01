/**
 * Atoms paired along their bonds, no atom in two pairs: where a ring system's double bonds can be, and which of its atoms must go without one.
 * Every answer takes a number of steps that grows with a power of the atoms only: no set of atoms is tried after another.
 */
type Bonds = readonly { a: number; b: number }[];

/** One largest set of pairs of the atoms `on`, each atom's partner (J. Edmonds, Can. J. Math. 1965, 17, 449: odd rings are drawn together). */
export function mostPairs(on: ReadonlySet<number>, bonds: Bonds): Map<number, number> {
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
    const before = ids.map(() => -1);
    const base = ids.map((_, i) => i);
    const outer = ids.map((_, i) => i === root);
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
    while (end >= 0) {
      const x = before[end];
      const next = mate[x];
      [mate[end], mate[x]] = [x, end];
      end = next;
    }
  }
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
