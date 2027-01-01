/**
 * Which ions drawn apart from one another are one salt: one reading, by their charges and by how near they stand, for the structures of a
 * set (chem/saltsDrawn), for what stands at a drawn arrow's sides and for a compound's number (./arrowSides). What a page shows besides - a
 * plus or an arrow between two of them - is the caller's, which says which ions may be of one salt.
 *
 * Pure: no DOM, no store.
 */

/** How far apart, at most, two ions stand that are drawn as one salt: in bonds. */
export const SALT_APART_BONDS = 5;
/** So many pairs of ions near each other are paired otherwise than by the nearest, where that leaves ions over: a row's, not a page's. */
const PAIRS_TRIED = 24;
/** How far apart, at most, two ions of one sign stand in the row beside an ion of several charges: in bonds, twice as far as a layout sets them. */
const ROW_BONDS = 3;
/** How much shorter one way of pairing ions is than another, at least, for the drawing to say which is meant: in bonds. */
const TOLD_BONDS = 1;
/** So many ions, at most, are one salt by the order they were drawn in. */
const IONS_IN_ORDER = 12;
/** How often every pair of salts is looked at again for a shorter way of pairing their ions. */
const ROUNDS = 20;

/** Two ions of opposite charges that may be of one salt, and how far apart they stand. */
export type IonPair<T> = { s: T; t: T; off: number };

/**
 * `of` by the salts they are: ions of opposite charges whose charges add up to nothing; any other by itself. The nearest are of one salt
 * (`near`, the pairs that may be, the nearest first), but where that leaves more ions over than there need be: of an ammonium chloride and
 * a sodium hydroxide in a row, the ammonium may stand nearest the hydroxide.
 */
export function saltsByNearest<T>(of: readonly T[], charge: (some: readonly T[]) => number, near: readonly IonPair<T>[]): T[][] {
  const read = (by: readonly IonPair<T>[]) => {
    const salt = new Map(of.map((s) => [s, [s]]));
    for (const { s, t } of by) {
      const [p, q] = [salt.get(s)!, salt.get(t)!];
      if (p === q || !(charge(p) * charge(q) < 0)) continue;
      const both = [...p, ...q];
      for (const k of both) salt.set(k, both);
    }
    const salts = [...new Set(salt.values())].flatMap((ions) => (charge(ions) === 0 ? [ions] : ions.map((s) => [s])));
    return { salts, over: salts.filter((ions) => charge(ions)).length };
  };
  let best = read(near);
  for (let by = near; best.over && by.length <= PAIRS_TRIED; ) {
    const other = by.map((p) => by.filter((q) => q !== p)).map((without) => ({ without, ...read(without) })).filter(({ over }) => over < best.over).sort((p, q) => p.over - q.over)[0];
    if (!other) break;
    [best, by] = [other, other.without];
  }
  return best.salts;
}

/** Ions, by their places, as they are told apart: those of each salt; and those that could be paired in more than one way, which are of none (`untold`). */
export type SaltsTold = { salts: number[][]; untold: number[] };

/**
 * The salts that ions drawn anywhere on a page are, by each one's charge, how far apart two of them stand (`off`, in bonds: none, two that
 * cannot be of one salt) and whether they stand near enough to be of one (`near`). Those of one salt are the ones that stand nearest one
 * another, taken all together: of a row of K+ Br- Na+ Cl- the bromide is the potassium's, though it may stand nearer the sodium.
 *
 * Where another way of pairing them gives other compounds and is about as short (`TOLD_BONDS`) - two different cations between two
 * different anions - the drawing does not say which ion is whose: they are `untold`, and none is guessed. Ions that are the same compound
 * (`alike`) are no other way.
 */
export function saltsTold(charges: readonly number[], off: (i: number, j: number) => number | null, near: (i: number, j: number) => boolean, alike: (i: number, j: number) => boolean): SaltsTold {
  const all = charges.map((_, i) => i);
  const sum = (of: readonly number[]) => of.reduce((n, i) => n + charges[i], 0);
  const beside = all.map((i) => all.filter((j) => j !== i && near(i, j)));
  /** How far a salt's ions stand from one another, going round all of them by the nearest: none, one of them cannot be reached (`by`). */
  const length = (of: readonly number[], by: (i: number, j: number) => number | null): number => {
    const left = new Set(of.slice(1));
    const reached = of.slice(0, 1);
    let total = 0;
    while (left.size) {
      let next = -1;
      let least = Infinity;
      for (const i of reached)
        for (const j of left) {
          const d = by(i, j) ?? Infinity;
          if (d < least) [next, least] = [j, d];
        }
      if (next < 0) return Infinity;
      left.delete(next);
      reached.push(next);
      total += least;
    }
    return total;
  };
  const hop = (i: number, j: number) => (near(i, j) ? off(i, j) : null);
  // (an ion of several charges with its counter-ions in a row beside it: the last of them is far from it, and near the one before)
  const alongRow = (i: number): IonPair<number>[] => {
    if (Math.abs(charges[i]) < 2) return [];
    const at = new Map(beside[i].filter((j) => charges[i] * charges[j] < 0).map((j) => [j, off(i, j) ?? 0]));
    const direct = new Set(at.keys());
    for (const [j, d] of at) for (const k of beside[j]) if (!at.has(k) && charges[j] * charges[k] > 0 && (off(j, k) ?? Infinity) <= ROW_BONDS) at.set(k, d + off(j, k)!);
    return [...at].flatMap(([j, d]) => (direct.has(j) ? [] : [{ s: i, t: j, off: d }]));
  };
  const pairs = all
    .flatMap((i) => [...beside[i].flatMap((j) => (j > i && charges[i] * charges[j] < 0 ? [{ s: i, t: j, off: off(i, j)! }] : [])), ...alongRow(i)])
    .sort((p, q) => p.off - q.off);
  /** Whether some of these ions, not all of them, come to nothing among themselves: then they are several salts. */
  const several = (of: readonly number[]): boolean => {
    let ways = new Map([[0, 1]]);
    for (const i of of) {
      const next = new Map(ways);
      for (const [q, n] of ways) next.set(q + charges[i], (next.get(q + charges[i]) ?? 0) + n);
      ways = next;
    }
    return ways.get(0)! > 2;
  };
  // (and the ions in the order they were drawn, as a salt put down as one text has them: the first run of them that comes to nothing, all near)
  const inOrder: number[][] = [];
  for (let from = 0; from < all.length; ) {
    let to = from + 1;
    while (to < all.length && to - from < IONS_IN_ORDER && sum(all.slice(from, to)) !== 0) to++;
    const open = all.slice(from, to);
    const whole = sum(open) === 0 && length(open, hop) < Infinity;
    if (whole) {
      const of = new Set(open);
      inOrder.push(...(several(open) ? saltsByNearest(open, sum, pairs.filter(({ s, t }) => of.has(s) && of.has(t))) : [open]));
    }
    from = whole ? to : from + 1;
  }
  const taken = new Set(inOrder.flat());
  const read = [saltsByNearest(all, sum, pairs), [...inOrder, ...all.flatMap((i) => (taken.has(i) ? [] : [[i]]))]].map((groups) => {
    const by = groups.flatMap((g) => (g.length > 1 && length(g, hop) === Infinity ? g.map((i) => [i]) : [g]));
    shortened(by);
    return { by, over: by.filter((g) => g.length === 1).length, total: by.reduce((n, g) => n + length(g, off), 0) };
  });
  const { by: found } = read.sort((p, q) => p.over - q.over || p.total - q.total)[0];

  /** The ways two of the groups may have some of their ions changed about, each as they would then be, and whether that gives other compounds (`other`, asked only where it matters). */
  function* changed(p: readonly number[], q: readonly number[]): Generator<{ p: number[]; q: number[]; other: () => boolean }> {
    if (p.length < 2 && q.length < 2) return;
    const swapped = (a: readonly number[], b: readonly number[]) => {
      const [p0, q0] = [p.filter((i) => !a.includes(i)), q.filter((i) => !b.includes(i))];
      return { p: [...p0, ...b], q: [...q0, ...a], other: () => !sameOnes(a, b) && !sameOnes(p0, q0) };
    };
    for (const a of p) for (const b of q) if (charges[a] === charges[b]) yield swapped([a], [b]);
    const cations = [p, q].map((g) => g.filter((i) => charges[i] > 0));
    if (p.length > 1 && q.length > 1 && cations[0].length + cations[1].length > 2 && sum(cations[0]) === sum(cations[1])) yield swapped(cations[0], cations[1]);
  }
  /** Whether two groups of ions are the same compounds, as many of each. */
  function sameOnes(a: readonly number[], b: readonly number[]): boolean {
    const left = [...b];
    return a.length === b.length && a.every((i) => {
      const k = left.findIndex((j) => alike(i, j));
      if (k >= 0) left.splice(k, 1);
      return k >= 0;
    });
  }
  /** The places of the groups beside the one at `k`, past it: some ion of the one near one of the other. */
  function* neighbours(by: readonly (readonly number[])[], k: number, at: ReadonlyMap<number, number>): Generator<number> {
    const met = new Set<number>();
    for (const i of by[k])
      for (const j of beside[i]) {
        const m = at.get(j)!;
        if (m <= k || met.has(m)) continue;
        met.add(m);
        yield m;
      }
  }
  /** `by`, its ions changed about for as long as that brings those of one salt nearer one another. */
  function shortened(by: number[][]): void {
    const at = new Map(by.flatMap((g, k) => g.map((i) => [i, k] as const)));
    for (let round = 0, any = true; any && round < ROUNDS; round++) {
      any = false;
      for (let k = 0; k < by.length; k++)
        for (const m of [...neighbours(by, k, at)])
          for (const to of changed(by[k], by[m])) {
            if (!(length(to.p, hop) + length(to.q, hop) < length(by[k], hop) + length(by[m], hop) - 1e-9)) continue;
            [by[k], by[m]] = [to.p, to.q];
            for (const i of by[k]) at.set(i, k);
            for (const i of by[m]) at.set(i, m);
            any = true;
            break;
          }
    }
  }

  const at = new Map(found.flatMap((g, k) => g.map((i) => [i, k] as const)));
  const doubted = new Set<number>();
  found.forEach((g, k) => {
    for (const m of neighbours(found, k, at)) {
      const is = length(g, off) + length(found[m], off);
      for (const to of changed(g, found[m])) if (length(to.p, off) + length(to.q, off) < is + TOLD_BONDS && to.other()) for (const x of [k, m]) doubted.add(x);
    }
  });
  const inTurn = (of: readonly number[]) => [...of].sort((i, j) => i - j);
  return { salts: found.flatMap((g, k) => (g.length > 1 && !doubted.has(k) ? [inTurn(g)] : [])), untold: inTurn([...doubted].flatMap((k) => found[k])) };
}
