/**
 * Of a molecule's atoms that are equal by their bonds and their arrangement
 * - a methyl's hydrogens, a phenyl's two sides, two ends alike, three waters
 * - which is which, so that one geometry lies nearest another: the least
 * RMSD after the best fit, every atom counted (docs/ATOM-MAPPING.md, *One
 * compound, its atoms in another order*; ./atomOrder).
 *
 * The ways the atoms can be exchanged (`Exchanges`) are taken as products:
 * those of one group - a methyl's three - leave the rest where they are, so
 * that twenty methyls are twenty times three ways, and not three to the
 * power of twenty.
 *
 * - **Under one turn of the whole** each group's best way is its own, found
 *   by itself. The turn is fitted, each group takes its best, and again,
 *   until nothing changes.
 * - **That no other is nearer** is then shown, not assumed. However many the
 *   groups, which way of each is best hangs on the turn alone, and a turn is
 *   three numbers: those that could lay the whole nearer are looked through
 *   box by box (branch and bound). A box is left out where the most its turns
 *   can gain is nothing; settled where few of the groups' ways can be the
 *   best at any of its turns, by laying each of these; and halved each way
 *   else. Few turns need it: one far from the best fit loses more than all
 *   the groups can gain. Where the groups have few ways together, each is
 *   laid outright.
 * - Exchanges of large parts with each other are tried one by one, each with
 *   its groups so.
 *
 * Where there are more than are tried (`MOST_WAYS`, `Tries`), it is
 * said that not every way was (`every` false). Coordinates are x, y, z by atom in turn.
 */

/** Whether the turn of what is worked out in turns is up: the page's own waits then. */
export type Due = () => boolean;

/** What work done in turns comes to, done all at once. */
export function atOnce<T>(turns: Generator<void, T>): T {
  for (;;) {
    const turn = turns.next();
    if (turn.done) return turn.value;
  }
}

/** Ways to exchange equal atoms, each an order of all of them (`way[i]`, the atom that takes `i`'s place), the first the one that changes nothing. */
export type Ways = readonly (readonly number[])[];
/** Every way to exchange a structure's equal atoms: one of each of `whole`, one after the other - large parts with each other -, and then one of each of `groups`, no two of which move the same atom. */
export type Exchanges = { whole: readonly Ways[]; groups: readonly { atoms: readonly number[]; ways: Ways }[]; every: boolean };

/** How many exchanges of large parts are tried, each with its groups. */
export const MOST_WAYS = 1500;
/** What is left of the work one geometry is given: how many times a way of a group is weighed in a box of turns, or ways of all groups together are laid. */
export type Tries = { left: number };
/** So many at first. */
export const MOST_WEIGHED = 1_000_000;
/** How many of the groups' ways together are laid, for a box to be settled. */
const MOST_LAID = 600;
/** Where there are no more than these, each is laid, and no box looked at. */
const LAID_OUTRIGHT = 4000;
/** How many ways one group's atoms can have, for it to be taken by itself. (What is found does not hang on it, only how fast.) */
const MOST_IN_GROUP = 400;
/** Sums of squared distances no further apart than this are one, in square angstroms. */
const ALIKE = 1e-7;
/** One nearer by less than this part of the squared distances left is not looked for: a twenty-thousandth of the RMSD. */
const NEARER = 1e-4;
/** Two geometries this near, by atom, are one: none can be nearer to any purpose. */
const SAME = 1e-7;

type Nine = Float64Array;

/**
 * Levels of ways, each fixing one atom more than the last (./atomOrder
 * `exchangesOf`), as `Exchanges`: apart where they move no atom in common,
 * nor two of one of `tied` - atoms that stand rightly or not only all
 * together -, a level taken for the whole where what it holds together has
 * too many. Where they are not known to be every way there is, what they
 * make one after the other is added.
 */
export function exchangesFrom(levels: readonly Ways[], every: boolean, tied: readonly (readonly number[])[] = []): Exchanges {
  const whole: Ways[] = [];
  const groups: { atoms: number[]; ways: Ways }[] = [];
  const split = (of: readonly Ways[]) => {
    const parts: { atoms: Set<number>; ties: Set<number>; levels: Ways[] }[] = [];
    for (const level of of) {
      const atoms = new Set(level.flatMap((way) => way.flatMap((x, i) => (x === i ? [] : [i]))));
      const ties = new Set(tied.flatMap((tie, k) => (tie.some((a) => atoms.has(a)) ? [k] : [])));
      const joined = parts.filter((p) => [...atoms].some((a) => p.atoms.has(a)) || [...ties].some((k) => p.ties.has(k)));
      const into = joined.shift();
      if (!into) {
        parts.push({ atoms, ties, levels: [level] });
        continue;
      }
      for (const p of joined) {
        p.atoms.forEach((a) => into.atoms.add(a));
        p.ties.forEach((k) => into.ties.add(k));
        into.levels.push(...p.levels);
        parts.splice(parts.indexOf(p), 1);
      }
      atoms.forEach((a) => into.atoms.add(a));
      ties.forEach((k) => into.ties.add(k));
      into.levels.push(level);
    }
    for (const p of parts) {
      // (in the order they came: each fixes what those before it have placed)
      const mine = of.filter((l) => p.levels.includes(l));
      if (mine.reduce((n, l) => n * l.length, 1) <= MOST_IN_GROUP) {
        let ways: number[][] = [mine[0][0].slice()];
        for (const level of mine) ways = ways.flatMap((w) => level.map((then) => then.map((x) => w[x])));
        groups.push({ atoms: [...p.atoms].sort((a, b) => a - b), ways: every ? ways : closed(ways) });
      } else {
        whole.push(mine[0]);
        split(mine.slice(1));
      }
    }
  };
  split(levels);
  return { whole, groups, every };
}

/** `ways`, and all they make one after the other: as they are where these are more than a group has. */
function closed(ways: Ways): Ways {
  const out = ways.map((w) => [...w]);
  const had = new Set(out.map(String));
  for (let i = 0; i < out.length; i++)
    for (const way of ways) {
      const next = way.map((x) => out[i][x]);
      const key = String(next);
      if (had.has(key)) continue;
      if (out.length >= MOST_IN_GROUP) return ways;
      had.add(key);
      out.push(next);
    }
  return out;
}

/** A symmetric matrix's eigenvalues, and its eigenvectors as columns, by Jacobi's rotations; `a` is used up. */
export function eigen(a: number[][]): { values: number[]; vectors: number[][] } {
  const n = a.length;
  const v = a.map((_, i) => a.map((_, j): number => (i === j ? 1 : 0)));
  const size = a.reduce((s, r) => r.reduce((t, x) => t + x * x, s), 0);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off <= 1e-30 * size) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (a[p][q] === 0) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) [a[k][p], a[k][q]] = [c * a[k][p] - s * a[k][q], s * a[k][p] + c * a[k][q]];
        for (let k = 0; k < n; k++) [a[p][k], a[q][k]] = [c * a[p][k] - s * a[q][k], s * a[p][k] + c * a[q][k]];
        for (let k = 0; k < n; k++) [v[k][p], v[k][q]] = [c * v[k][p] - s * v[k][q], s * v[k][p] + c * v[k][q]];
      }
  }
  return { values: a.map((r, i) => r[i]), vectors: v };
}

/**
 * The turn that lays one geometry best on another - never a reflection -
 * from `m`, the sum over their atoms of the place it is laid on (row) by the
 * place it had (column), both about their centres: as a unit quaternion, the
 * largest eigenvalue's of a matrix of four made from `m`. `gain`: half of what
 * the fit takes off the two geometries' summed squares.
 */
export function turnOf(m: ArrayLike<number>): { turn: Nine; gain: number } {
  const [xx, yx, zx, xy, yy, zy, xz, yz, zz] = [m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]];
  const { values, vectors } = eigen([
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ]);
  let k = 0;
  for (let i = 1; i < 4; i++) if (values[i] > values[k]) k = i;
  const [w, x, y, z] = vectors.map((r) => r[k]);
  const turn = Float64Array.of(
    w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z,
  );
  return { turn, gain: values[k] };
}

/**
 * `turnOf`'s gain alone, without its turn, of the nine numbers of `m` from `at` on: the largest root of the
 * quaternion matrix's characteristic polynomial, by Newton's steps from
 * above it. Its other coefficients follow from `m`'s squares, its
 * determinant and its cofactors' squares (the roots are the singular values
 * of `m` summed with signs).
 */
function gainOf(m: ArrayLike<number>, at: number): number {
  const [a, b, c, d, e, f, g, h, i] = [m[at], m[at + 1], m[at + 2], m[at + 3], m[at + 4], m[at + 5], m[at + 6], m[at + 7], m[at + 8]];
  const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g];
  const crossed = A * A + B * B + C * C + (c * h - b * i) ** 2 + (a * i - c * g) ** 2 + (b * g - a * h) ** 2 + (b * f - c * e) ** 2 + (c * d - a * f) ** 2 + (a * e - b * d) ** 2;
  const squares = a * a + b * b + c * c + d * d + e * e + f * f + g * g + h * h + i * i;
  const det = a * A + b * B + c * C;
  const last = squares * squares - 4 * crossed;
  let x = Math.sqrt(3 * squares);
  for (let step = 0; step < 60; step++) {
    const slope = 4 * x * (x * x - squares) - 8 * det;
    const less = slope > 0 ? (x * x * (x * x - 2 * squares) - 8 * det * x + last) / slope : 0;
    x -= less;
    if (!(less > 1e-13 * x)) break;
  }
  return x;
}

const zero = (): Nine => new Float64Array(9);
const dot9 = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6] + a[7] * b[7] + a[8] * b[8];
const less9 = (a: ArrayLike<number>, b: ArrayLike<number>) => [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3], a[4] - b[4], a[5] - b[5], a[6] - b[6], a[7] - b[7], a[8] - b[8]];
/** The turn undone, and then `m`: how `m` stands to a further turn. */
const seenFrom = (turn: Nine, m: ArrayLike<number>): number[] => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => turn[r] * m[c] + turn[3 + r] * m[3 + c] + turn[6 + r] * m[6 + c]));

/** The angles, from none to half a turn, between which a further turn is looked at: close together where it is small. */
const ANGLES = Array.from({ length: 49 }, (_, j) => Math.PI * (j / 48) ** 2);
const STEPS = ANGLES.slice(1).map((to, j) => {
  const from = ANGLES[j];
  return { least: 1 - Math.cos(from), most: 1 - Math.cos(to), sine: from <= Math.PI / 2 && to >= Math.PI / 2 ? 1 : Math.max(Math.sin(from), Math.sin(to)) };
});

/** The turn by `v`, an axis as long as its angle. */
function turnBy([x, y, z]: readonly number[]): Nine {
  const angle = Math.hypot(x, y, z);
  const [s, c] = angle > 1e-9 ? [Math.sin(angle) / angle, (1 - Math.cos(angle)) / (angle * angle)] : [1, 0.5];
  const w = 1 - c * angle * angle;
  return Float64Array.of(w + c * x * x, c * x * y - s * z, c * x * z + s * y, c * x * y + s * z, w + c * y * y, c * y * z - s * x, c * x * z - s * y, c * y * z + s * x, w + c * z * z);
}

/** What a part of the sum gives as it stands (`here`); how much more, at most, a further turn finds in it, by how far its cosine falls short of 1 (`size`) and by its sine (`lean`). */
function readOf(e: ArrayLike<number>): { here: number; size: number; lean: number } {
  const here = e[0] + e[4] + e[8];
  const size = Math.sqrt(e[0] ** 2 + e[4] ** 2 + e[8] ** 2 + ((e[1] + e[3]) ** 2 + (e[2] + e[6]) ** 2 + (e[5] + e[7]) ** 2) / 2);
  return { here, size: size - here, lean: Math.hypot(e[7] - e[5], e[2] - e[6], e[3] - e[1]) };
}

/** `r` seen from the turn `t` (`seenFrom`), written at `into` of `out`. */
function seenInto(t: Nine, m: Nine, at: number, out: Nine, into: number): void {
  for (let r = 0; r < 3; r++) {
    const [x, y, z] = [t[r], t[3 + r], t[6 + r]];
    for (let c = 0; c < 3; c++) out[into + 3 * r + c] = x * m[at + c] + y * m[at + 3 + c] + z * m[at + 6 + c];
  }
}

/** The most what is at `k` of `e`, less what is at `from` where it is not -1, gives at any turn whose cosine falls short of 1 by `short` at most, its sine `sine` at most (`readOf`). */
function mostOf(e: Nine, k: number, from: number, short: number, sine: number): number {
  const at = (i: number) => (from < 0 ? e[k + i] : e[k + i] - e[from + i]);
  const [a, b, c, d, f, g, h, i, j] = [at(0), at(1), at(2), at(3), at(4), at(5), at(6), at(7), at(8)];
  const here = a + f + j;
  const size = Math.sqrt(a * a + f * f + j * j + ((b + d) ** 2 + (c + h) ** 2 + (g + i) ** 2) / 2);
  return here + short * Math.max(0, size - here) + sine * Math.sqrt((i - g) ** 2 + (c - h) ** 2 + (d - b) ** 2);
}

/** A geometry's places about their centre, and the sum of their squares. */
export function aboutCentre(xyz: ArrayLike<number>): { at: Float64Array; squares: number } {
  const at = Float64Array.from(xyz);
  const n = at.length / 3;
  let squares = 0;
  for (let d = 0; d < 3; d++) {
    let c = 0;
    for (let i = d; i < at.length; i += 3) c += at[i] / n;
    for (let i = d; i < at.length; i += 3) {
      at[i] -= c;
      squares += at[i] * at[i];
    }
  }
  return { at, squares };
}

/** The sum of the squared distances between `p`'s atoms and `q`'s, `q`'s in `order`, laid on each other at their best; and the turn that lays them so. */
export function laid(p: ReturnType<typeof aboutCentre>, q: ReturnType<typeof aboutCentre>, order: readonly number[]): { off: number; turn: Nine } {
  const m = zero();
  order.forEach((j, i) => add(m, p.at, i, q.at, j));
  const { turn, gain } = turnOf(m);
  return { off: Math.max(0, p.squares + q.squares - 2 * gain), turn };
}

function add(m: Nine, p: Float64Array, i: number, q: Float64Array, j: number): void {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[3 * r + c] += p[3 * i + r] * q[3 * j + c];
}

/**
 * `order` - `q`'s atom at each of `p`'s - with equal atoms exchanged so that
 * `q` lies nearest `p`, of `ways`; how near, as the sum of squared distances
 * (`off`); and whether every way was looked at (`every`), so that none is
 * nearer. `stands`: whether an order can be taken as far as the atoms of a
 * group go, by its place, or those of none (-1); `order` itself can. Of ways
 * as near as each other, the first. Where the large parts have too many ways,
 * or `tries` are none left, the one they have in `order` alone; and there,
 * and where `ways` are not all there are, the groups at their best as far as
 * the turn is fitted, a nearer way of them not looked for. In turns: it
 * lets go wherever its turn is up (`due`).
 */
export function* nearestOf(p: ReturnType<typeof aboutCentre>, q: ReturnType<typeof aboutCentre>, order: readonly number[], ways: Exchanges, stands: (order: readonly number[], group: number) => boolean, tries: Tries, due: Due): Generator<void, { order: number[]; off: number; every: boolean }> {
  const n = order.length;
  const all = (p.squares + q.squares) / 2;
  let best = { order: [...order], gain: turnOf(sumOver(p.at, q.at, order)).gain };
  const many = tries.left <= 0 || ways.whole.reduce((t, w) => t * w.length, 1) > MOST_WAYS;
  /** The gain another has to pass, to be worth looking for. */
  const enough = () => best.gain + 1e-8 + NEARER * Math.max(0, all - best.gain);
  const same = () => 2 * (all - best.gain) <= SAME * n;
  const moved = new Set(ways.groups.flatMap((g) => g.atoms));
  const still = order.flatMap((_, i) => (moved.has(i) ? [] : [i]));

  /** The ways of the large parts, each fitted: how much it gains so, to be gone through once more, the best first. */
  const fits: { at: readonly number[]; gain: number }[] = [];

  /** One way of the large parts, `at` its order, with its groups at their best; and then (`shown`) whether any other of its groups' ways lies nearer than the best there is. */
  const tried = function* (at: readonly number[], shown: boolean): Generator<void, void> {
    if (!stands(at, -1)) return;
    const fixed = zero();
    for (const i of still) add(fixed, p.at, i, q.at, at[i]);
    // (each group's part of the sum, in each of its ways that can be taken)
    const parts = ways.groups.map((g, i) =>
      g.ways.flatMap((way, k) => {
        if (!stands(way.map((x) => at[x]), i)) return [];
        const m = zero();
        for (const i of g.atoms) add(m, p.at, i, q.at, at[way[i]]);
        return [{ m, k }];
      }),
    );
    if (parts.some((ps) => !ps.length)) return;
    const now = parts.map(() => 0);
    const sum = () => {
      const m = fixed.slice();
      parts.forEach((ps, g) => ps[now[g]].m.forEach((v, i) => (m[i] += v)));
      return m;
    };
    let m = sum();
    let fit = turnOf(m);
    for (let round = 0; round < 60; round++) {
      let changed = false;
      parts.forEach((ps, g) => {
        let [k, most] = [now[g], dot9(fit.turn, ps[now[g]].m)];
        ps.forEach((x, j) => {
          const here = dot9(fit.turn, x.m);
          if (here > most + ALIKE) [k, most] = [j, here];
        });
        if (k !== now[g]) {
          now[g] = k;
          changed = true;
        }
      });
      if (!changed) break;
      m = sum();
      fit = turnOf(m);
    }
    const take = (gain: number) => {
      if (gain <= best.gain + ALIKE) return;
      const found = [...at];
      ways.groups.forEach((g, i) => g.atoms.forEach((a) => (found[a] = at[g.ways[parts[i][now[i]].k][a]])));
      best = { order: found, gain };
    };
    take(fit.gain);
    if (!shown) return void fits.push({ at, gain: fit.gain });
    // (how far on it can be turned, and the whole still gain: turned by an angle it loses, at least, its cosine's want of 1 times its two least directions)
    const own = seenFrom(fit.turn, m);
    const values = eigen([0, 1, 2].map((r) => [0, 1, 2].map((c) => (own[3 * r + c] + own[3 * c + r]) / 2))).values;
    const loss = values[0] + values[1] + values[2] - Math.max(...values);
    const others = parts.map((ps, g) =>
      ps.map((x, j) => {
        const e = seenFrom(fit.turn, less9(x.m, ps[now[g]].m));
        return { j, e, ...readOf(e) };
      }),
    );
    const wanted = enough() - fit.gain;
    const could = others.map(() => new Set<number>());
    let far = 0;
    STEPS.forEach((s, i) => {
      const gains = others.map((os) => os.map((o) => o.here + (o.size > 0 ? s.most : s.least) * o.size + s.sine * o.lean));
      if (gains.reduce((t, g) => t + Math.max(0, ...g), 0) - s.least * loss < wanted) return;
      far = ANGLES[i + 1];
      gains.forEach((g, k) => g.forEach((x, j) => x > 0 && could[k].add(j)));
    });
    const open = others.flatMap((os, g) => (could[g].size ? [{ g, ways: os.filter((o, j) => o.j === now[g] || could[g].has(j)) }] : []));
    if (!far || !open.length) return;
    // (the turns within that, box by box: `e`, what each of the groups' ways changes in the sum, one after another, and `seen`, the same from the box's centre)
    const all9 = open.flatMap((o) => o.ways);
    const e = Float64Array.from(all9.flatMap((w) => w.e));
    const seen = new Float64Array(e.length);
    const ends = open.map(((n) => (o) => (n += o.ways.length))(0));
    /** Of each group the way best at the centre, and those that could be better somewhere in the box; and the most one of these gains. */
    const tops = open.map(() => 0);
    const near = open.map((): number[] => []);
    const ups = open.map(() => 0);
    const sums = new Float64Array(9 * (open.length + 1));
    const [whole, wholeSeen] = [zero(), zero()];
    /** The groups from `i` on in each of their ways, those before as they are now, their sum at `i` of `sums`: `left`, the most the rest can still gain. */
    const lay = (i: number, left: number): void => {
      tries.left--;
      if (gainOf(sums, 9 * i) + left <= enough()) return;
      if (i === open.length) return take(turnOf(sum()).gain);
      const top = tops[i];
      for (let k = -1; k < near[i].length; k++) {
        const w = k < 0 ? top : near[i][k];
        now[open[i].g] = all9[w].j;
        for (let d = 0; d < 9; d++) sums[9 * i + 9 + d] = sums[9 * i + d] + e[9 * w + d] - e[9 * top + d];
        lay(i + 1, left - ups[i]);
      }
      now[open[i].g] = all9[top].j;
    };
    // (few enough to lay each: what a group's other ways gain at most is each one's own best turn)
    if (open.reduce((t, o) => t * o.ways.length, 1) <= LAID_OUTRIGHT) {
      if (due()) yield;
      open.forEach((o, i) => {
        const from = i ? ends[i - 1] : 0;
        for (let w = from; w < ends[i]; w++) {
          if (all9[w].j === now[o.g]) tops[i] = w;
          else {
            near[i].push(w);
            ups[i] = Math.max(ups[i], gainOf(e, 9 * w));
          }
        }
      });
      sums.set(own);
      return lay(0, ups.reduce((t, x) => t + x, 0));
    }
    const boxes: [centre: number[], half: number][] = [[[0, 0, 0], far]];
    while (boxes.length) {
      if (tries.left <= 0) return;
      if (due()) yield;
      const [centre, half] = boxes.pop()!;
      const reach = Math.min(Math.PI, Math.sqrt(3) * half);
      if (Math.hypot(...centre) - reach > far) continue;
      const short = 1 - Math.cos(reach);
      const sine = Math.sin(Math.min(reach, Math.PI / 2));
      const turn = turnBy(centre);
      whole.set(own);
      let [gains, together] = [0, 1];
      for (let g = 0, w = 0; g < open.length; g++) {
        const from = w;
        let [top, most] = [w, -Infinity];
        for (; w < ends[g]; w++) {
          seenInto(turn, e, 9 * w, seen, 9 * w);
          const here = seen[9 * w] + seen[9 * w + 4] + seen[9 * w + 8];
          if (here > most + ALIKE) [top, most] = [w, here];
        }
        tries.left -= w - from;
        for (let d = 0; d < 9; d++) whole[d] += e[9 * top + d];
        tops[g] = top;
        near[g].length = 0;
        ups[g] = 0;
        for (let v = from; v < w; v++) {
          const more = v === top ? 0 : mostOf(seen, 9 * v, 9 * top, short, sine);
          if (more <= 0) continue;
          near[g].push(v);
          if (more > ups[g]) ups[g] = more;
        }
        gains += ups[g];
        together *= 1 + near[g].length;
      }
      seenInto(turn, whole, 0, wholeSeen, 0);
      if (Math.min(mostOf(wholeSeen, 0, -1, short, sine), gainOf(whole, 0)) + gains <= enough()) continue;
      if (together > MOST_LAID) {
        for (let k = 0; k < 8; k++) boxes.push([centre.map((c, d) => c + (k & (1 << d) ? half : -half) / 2), half / 2]);
        continue;
      }
      open.forEach((o, i) => (now[o.g] = all9[tops[i]].j));
      sums.set(whole);
      lay(0, gains);
    }
  };

  const each = function* (at: readonly number[], i: number): Generator<void, void> {
    if (due()) yield;
    if (same()) return;
    if (many || i === ways.whole.length) return yield* tried(at, false);
    for (const way of ways.whole[i]) yield* each(way.map((x) => at[x]), i + 1);
  };
  yield* each(order, 0);
  // (the best first: the nearer one is found, the less there is to look through for a nearer)
  for (const x of many || !ways.every ? [] : fits.sort((a, b) => b.gain - a.gain)) if (!same()) yield* tried(x.at, true);
  return { order: best.order, off: Math.max(0, 2 * (all - best.gain)), every: (ways.every && !many && tries.left > 0) || same() };
}

function sumOver(p: Float64Array, q: Float64Array, order: readonly number[]): Nine {
  const m = zero();
  order.forEach((j, i) => add(m, p, i, q, j));
  return m;
}
