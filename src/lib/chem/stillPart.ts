/**
 * The part two structures have alike where the rest of one has moved - a loop bent aside, a domain turned, a tail elsewhere: of points in
 * pairs, the largest number one rigid move brings within a distance of their partners, all at once (docs/WORKSPACE.md, *Superposition*).
 *
 * Which pairs those are is not known, and a fit over all of them lies somewhere between the parts. So it is begun from few that could be
 * among them - every run of `RUN` pairs in a row, runs of `STRETCH`, every two short runs -, and from all pairs at once. From each, the
 * pairs that its fit brings near are fitted, and again, for as long as that finds others; and from where that ends, once more with those
 * that lie a little further off taken in (`WIDER`), for as long as more come near. What a run of four finds is what lies about it;
 * two of them apart from each other hold the turn far better, which a part broken up by loops wants. (A fit grown from short runs of a
 * chain: N. Siew, A. Elofsson, L. Rychlewski and D. Fischer, Bioinformatics 16, 776 (2000).) Of long chains the runs begun from are spread
 * evenly, so many at the most. Pure.
 */
import { bestTurn, fitted, fixesTurn, rmsdOver, type Fit, type Point } from "./rigidFit";

/** How many pairs in a row a fit is begun from: few enough to lie between two loops, and as many as say how a chain stands there; and more, for two chains alike only on the whole. */
const RUN = 4;
const STRETCH = 20;
/** The most beginnings of a single run of either length; and of two runs, for a chain of so many pairs that looking at each pair for each comes to no more than this. */
const MOST_RUNS = 400;
const MOST_TWOS = 1000;
const MOST_LOOKS = 60_000;
/** How many times a beginning's fit is made anew before it is judged by how many pairs it brings near; and how many of the best are followed to their end. */
const GROWN = 4;
const MOST_FOLLOWED = 12;
/** How many times as far off a pair may lie to be taken in from where a fit has ended. */
const WIDER = [1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.3, 2.6, 3, 4];
/** The most times a fit is made anew with other pairs left out. */
const MOST_ROUNDS = 100;
/** The most sets of three pairs tried, where no beginning ends with any. */
const MOST_THREES = 20_000;

export type StillPart = { fit: Fit; kept: number[] };

/** The fit over the largest number of pairs it brings within `most` of each other, and those; of as many, the nearest. Null where no three pairs that fix a turn come so near at once. `ways`: how many such fits are asked for, to choose among: each is then looked for from as many fewer beginnings. */
export function fittedWithin(from: readonly Point[], to: readonly Point[], most: number, ways = 1): StillPart | null {
  const n = from.length;
  const every = from.map((_, i) => i);
  const near = nearBy(from, to, most);
  /** From some pairs on until those kept are the ones their own fit brings near. */
  const settled = (first: readonly number[]): StillPart | null => {
    let kept = [...first];
    let back = true;
    const seen = new Set<string>();
    for (let round = 0; kept.length > 2; round++) {
      const said = named(kept);
      // (sets that come round again: from there on none is taken back, so that it ends)
      if (round >= MOST_ROUNDS || seen.has(said)) back = false;
      seen.add(said);
      const next = near(kept, back ? every : kept);
      if (next.length === kept.length && next.every((i, k) => i === kept[k])) {
        const [p, q] = [kept.map((i) => from[i]), kept.map((i) => to[i])];
        return fixesTurn(p) && fixesTurn(q) ? { fit: fitted(p, q), kept } : null;
      }
      kept = next;
    }
    return null;
  };
  let best: (StillPart & { rmsd: number }) | null = null;
  const take = (end: StillPart | null) => {
    if (!end || (best && end.kept.length < best.kept.length)) return;
    const rmsd = rmsdOver(end.fit, end.kept.map((i) => from[i]), end.kept.map((i) => to[i]));
    if (!best || end.kept.length > best.kept.length || rmsd < best.rmsd - 1e-9) best = { ...end, rmsd };
  };
  const found = () => best && { fit: best.fit, kept: best.kept };
  take(settled(every));
  if (best && (best as StillPart).kept.length === n) return found();

  const ends = new Map<string, readonly number[]>();
  const seen = new Set<string>();
  const begin = (first: readonly number[]) => {
    let kept = first;
    for (let round = 0; round < GROWN; round++) {
      kept = near(kept, every);
      if (kept.length < 3) return;
      const key = named(kept);
      if (seen.has(key)) break;
      seen.add(key);
    }
    ends.set(named(kept), kept);
  };
  /** Where runs of so many pairs begin, `many` of them at the most. */
  const runs = (length: number, many: number) => {
    const last = n - length;
    const step = Math.max(1, last / many);
    return last < 0 ? [] : Array.from({ length: Math.floor(last / step) + 1 }, (_, k) => Math.round(k * step));
  };
  const run = (at: number, length = RUN) => every.slice(at, at + length);
  for (const at of runs(RUN, MOST_RUNS / ways)) begin(run(at));
  for (const at of runs(STRETCH, Math.min(n / (STRETCH / 2), MOST_RUNS))) begin(run(at, STRETCH));
  const twos = runs(RUN, Math.sqrt((2 * Math.min(MOST_TWOS, MOST_LOOKS / n)) / ways));
  for (const a of twos) for (const b of twos) if (b >= a + RUN) begin([...run(a), ...run(b)]);
  const large = (some: Iterable<readonly number[]>, many: number) => [...some].sort((a, b) => b.length - a.length).slice(0, many);
  const settledAt = new Map<string, StillPart>();
  for (const kept of large(ends.values(), MOST_FOLLOWED)) {
    const end = settled(kept);
    if (end) settledAt.set(named(end.kept), end);
  }
  for (const end of settledAt.values()) take(end);
  const wider = WIDER.map((by) => nearBy(from, to, by * most));
  for (let kept of large([...settledAt.values()].map((end) => end.kept), Math.ceil(MOST_FOLLOWED / ways))) {
    for (let k = 0; k < wider.length; k++) {
      const end = settled(wider[k](kept, every));
      if (!end || end.kept.length <= kept.length) continue;
      take(end);
      [kept, k] = [end.kept, -1];
    }
  }
  if (best) return found();
  // (counted, not taken as said: every three pairs there are)
  let tried = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        if (++tried > MOST_THREES) return null;
        take(settled([i, j, k]));
        if (best) return found();
      }
  return null;
}

/** A set of pairs, in their order, as a short name: two numbers that no two sets are likely to share. */
function named(kept: readonly number[]): string {
  let [a, b] = [0, 5381];
  for (const i of kept) {
    a = (Math.imul(a, 1000003) + i + 1) | 0;
    b = (Math.imul(b, 33) ^ (i + 1)) | 0;
  }
  return `${kept.length} ${a} ${b}`;
}

/** Of points in pairs, those among some of them that a fit over others brings within `most` of each other. */
function nearBy(from: readonly Point[], to: readonly Point[], most: number): (of: readonly number[], among: readonly number[]) => number[] {
  const flat = (ps: readonly Point[]) => Float64Array.from(ps.flatMap((v) => [v.x, v.y, v.z]));
  const [p, q] = [flat(from), flat(to)];
  const middle = (ps: Float64Array, of: readonly number[]) => {
    let [x, y, z] = [0, 0, 0];
    for (const i of of) {
      x += ps[3 * i];
      y += ps[3 * i + 1];
      z += ps[3 * i + 2];
    }
    return [x / of.length, y / of.length, z / of.length] as const;
  };
  const about = (ps: Float64Array, of: readonly number[], [x, y, z]: readonly [number, number, number]) => {
    const out = new Float64Array(3 * of.length);
    let k = 0;
    for (const i of of) {
      out[k++] = ps[3 * i] - x;
      out[k++] = ps[3 * i + 1] - y;
      out[k++] = ps[3 * i + 2] - z;
    }
    return out;
  };
  return (of, among) => {
    const [a, b] = [middle(p, of), middle(q, of)];
    const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = bestTurn(about(p, of, a), about(q, of, b)).turn;
    const out: number[] = [];
    for (const i of among) {
      const [x, y, z] = [p[3 * i] - a[0], p[3 * i + 1] - a[1], p[3 * i + 2] - a[2]];
      const dx = xx * x + xy * y + xz * z + b[0] - q[3 * i];
      const dy = yx * x + yy * y + yz * z + b[1] - q[3 * i + 1];
      const dz = zx * x + zy * y + zz * z + b[2] - q[3 * i + 2];
      if (dx * dx + dy * dy + dz * dz <= most * most) out.push(i);
    }
    return out;
  };
}
