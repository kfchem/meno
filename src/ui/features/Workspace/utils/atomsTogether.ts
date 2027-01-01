/**
 * Which atom of several structures each atom of the one they become together is - the starting materials of a reaction and its product
 * (docs/PRESENTING.md, *One thing becoming another*): each goes to its own part of it. Of all the ways to put them there, no atom of the
 * product taken twice, the one that finds most of its atoms; of these the one by which the fewest bonds change over all of them at once
 * (lib/layout/morph `changesOf`); then the one by which each turns, and is bent, least. Pure.
 */
import { changesOf, CORE_MOST_STEPS, coreWays, fitOnto, lessChanged, type Changes, type MatchDrawing } from "../../../../lib/layout/morph";

/** How long a core is looked for of one put beside others already there; how many parts of the product those put there so far may have, the best, for the next to be put beside; and of how many structures every order to put them in is tried. */
const STEPS_BESIDE = 5000;
const PARTS_KEPT = 12;
const ORDERS_OF = 3;

/** Some of the structures put on the product: which of their atoms each of its is, how many are, what changes by it, and how they lie on it. */
type Put = { of: number[]; n: number; changes: Changes; lies: Lies };
/** How far a structure's atoms are from where its part of the product has them: laid on it as well as it goes, and not turned. */
type Lies = readonly [laid: number, turned: number];

const NO_CHANGE: Changes = [0, 0, 0, 0];
const added = (a: Changes, b: Changes): Changes => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
const nearer = (a: Lies, b: Lies): number => (Math.abs(a[0] - b[0]) > 1e-6 ? a[0] - b[0] : Math.abs(a[1] - b[1]) > 1e-9 ? a[1] - b[1] : 0);
/** The better of two first: more atoms put there, fewer bonds changed, less turned. */
const better = (a: Omit<Put, "of">, b: Omit<Put, "of">): number => b.n - a.n || lessChanged(a.changes, b.changes) || nearer(a.lies, b.lies);

/** A drawing with every bond single: which atoms are joined, and by how much not said. */
const single = (d: MatchDrawing): MatchDrawing => ({ ...d, bonds: d.bonds.map((b) => ({ ...b, order: 1 })) });

/** Each order `all` can be put in; of many, the largest first and the smallest first. */
function ordersOf(all: readonly number[], size: (k: number) => number): number[][] {
  if (all.length > ORDERS_OF) {
    const down = [...all].sort((a, b) => size(b) - size(a) || a - b);
    return [down, [...down].reverse()];
  }
  return all.length < 2 ? [[...all]] : all.flatMap((k) => ordersOf(all.filter((x) => x !== k), size).map((rest) => [k, ...rest]));
}

/** How `own` lies on its part of `q` (`of`: which atom of `own` each of `q`'s is). */
function liesOn(own: MatchDrawing, q: MatchDrawing, of: readonly number[]): Lies {
  const pairs = of.flatMap((i, j) => (i >= 0 ? [[own.atoms[i], q.atoms[j]] as const] : []));
  const f = fitOnto(
    pairs.map(([, v]) => v),
    pairs.map(([u]) => u),
  );
  return [f.off, pairs.reduce((s, [u, v]) => s + (v.x - f.from.x - u.x + f.to.x) ** 2 + (v.y - f.from.y - u.y + f.to.y) ** 2, 0)];
}

/**
 * Which atom of `p` - several structures, `each` which of them each of its atoms is of - each atom of `q` is, -1 for none. `told`: what is
 * said of some of them, which stays, the structures it says nothing of put beside it. `whole`: a match with what is left over beside its
 * atoms, as the reaction has it. `most`, as `coreWays` takes it. Null, where none has a place there.
 */
export function matchedTogether(p: MatchDrawing, q: MatchDrawing, each: readonly number[], told: readonly number[], whole: (of: readonly number[]) => number[], most: number): number[] | null {
  const heavy = (of: readonly number[]) => of.filter((i) => i >= 0 && p.atoms[i].el !== "H").length;
  const parts = [...new Set(each)].map((k) => {
    const its = each.flatMap((x, i) => (x === k ? [i] : []));
    const at = new Map(its.map((i, n) => [i, n]));
    const own: MatchDrawing = { atoms: its.map((i) => p.atoms[i]), bonds: p.bonds.flatMap((b) => (at.has(b.a) && at.has(b.b) ? [{ ...b, a: at.get(b.a)!, b: at.get(b.b)! }] : [])) };
    return { its, own, change: changesOf(own, q) };
  });
  const said = new Set(told.flatMap((i) => (i >= 0 ? [each[i]] : [])));
  const left = [...new Set(each)].flatMap((k, i) => (said.has(k) ? [] : [i]));
  const begun: Put = { of: told.length ? [...told] : q.atoms.map(() => -1), n: heavy(told), changes: NO_CHANGE, lies: [0, 0] };
  const orders = ordersOf(left, (i) => parts[i].its.length);

  // (as each is bonded, and again by which atoms are joined alone: a diene's double bonds are others in the ring it is closed into)
  const ended = [false, true].flatMap((plain): Put[] => {
    const to = plain ? single(q) : q;
    const kept = new Map<string, Put[]>();
    /** The ways structure `i` lies on what `taken` leaves of the product: of each part of it that it takes, the best. */
    const waysOf = (i: number, taken: readonly number[]): Put[] => {
      const key = `${i}|${taken.join()}`;
      const had = kept.get(key);
      if (had) return had;
      const { own, change } = parts[i];
      const byPart = new Map<string, { of: number[]; changes: Changes }[]>();
      for (const of of coreWays(plain ? single(own) : own, to, { steps: taken.length ? STEPS_BESIDE : CORE_MOST_STEPS, most, taken: new Set(taken) })) {
        const part = of.flatMap((x, j) => (x >= 0 ? [j] : [])).join();
        const changes = change(of);
        const best = byPart.get(part);
        const less = best ? lessChanged(changes, best[0].changes) : -1;
        if (less < 0) byPart.set(part, [{ of, changes }]);
        else if (!less) best!.push({ of, changes });
      }
      const ways = [...byPart.values()].map((all) => all.map((w): Put => ({ ...w, n: w.of.filter((x) => x >= 0).length, lies: liesOn(own, q, w.of) })).reduce((a, b) => (better(b, a) < 0 ? b : a)));
      kept.set(key, ways);
      return ways;
    };
    return orders.flatMap((order) => {
      let puts = [begun];
      for (const i of order) {
        const next = puts.flatMap((put) => {
          const ways = waysOf(i, put.of.flatMap((x, j) => (x >= 0 ? [j] : [])));
          // (none of it has a place beside these: it is left over)
          if (!ways.length) return [put];
          return ways.map((w): Put => ({ of: put.of.map((x, j) => (w.of[j] >= 0 ? parts[i].its[w.of[j]] : x)), n: put.n + w.n, changes: added(put.changes, w.changes), lies: [put.lies[0] + w.lies[0], put.lies[1] + w.lies[1]] }));
        });
        puts = next.sort(better).slice(0, PARTS_KEPT);
      }
      return puts;
    });
  });
  const change = changesOf(p, q);
  const seen = new Set<string>();
  let best: Put | null = null;
  for (const put of ended) {
    const key = put.of.join();
    if (!put.n || seen.has(key)) continue;
    seen.add(key);
    const of = whole(put.of);
    const now: Put = { of, n: heavy(of), changes: change(of), lies: put.lies };
    if (!best || better(now, best) < 0) best = now;
  }
  return best?.of ?? null;
}
