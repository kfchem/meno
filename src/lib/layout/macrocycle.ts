/**
 * The shape of a macrocycle: a chain closed on itself, drawn as a chain is -
 * a zigzag on the lattice - rather than as a round polygon.
 *
 * Walking round a ring drawn on the lattice, each bond turns 60 degrees from
 * the last, one way or the other, and the whole walk turns once round. That
 * makes the shape a sequence of turns: on a zigzag the turns alternate; at a
 * corner two or more go the same way. Every such walk that closes without
 * meeting itself is a ring on the lattice, and the one chosen is the one that
 * lies wide and open, as a chain does, with its corners gathered at the
 * ends. Only an even ring closes on the lattice; an odd one takes the shape
 * of the ring one larger with two atoms drawn together into one, and eased
 * until its bonds are even again.
 */
import { cross, dir, rad, sub, TIE, type Point } from "./geometry";
import { sharesThreeAtoms } from "../chem/perception/rings";
import * as ownMath from "../ownMath";

const cache = new Map<number, Point[][]>();

/** How many shapes of a size are offered, best first. */
const OFFERED = 5;

/**
 * Rings of `n` atoms (nine or more) on the lattice, clockwise, bond length 1,
 * centred on the origin: its atoms in order. The few that lie best, best
 * first and all different: which of them suits a macrocycle depends on what
 * hangs from it - the substituents that point inside need room there.
 */
export function macrocycleShapes(n: number): Point[][] {
  let shapes = cache.get(n);
  if (!shapes) {
    shapes = (n % 2 === 0 ? evenShapes(n) : oddShapes(n)).map(centred);
    cache.set(n, shapes);
  }
  return shapes.map((shape) => shape.map((p) => ({ ...p })));
}

/**
 * A double bond in a ring, by place - from the ring's atom `i` to the next -
 * and whether it is cis: a cis one sits at a corner, both its atoms turning
 * the same way round the ring, a trans one along a zigzag.
 */
export type RingDouble = { i: number; cis: boolean };

/** Whether a ring drawn in `shape`, its atoms placed from some atom one way round or the other, has its double bonds as given. */
export function keepsDoubles(shape: readonly Point[], fixed: readonly RingDouble[]): boolean {
  return keepsTurns(turnsOf(shape), fixed);
}

/** How many shapes of a size are looked through where none offered keeps a ring's double bonds. */
const POOL = 60;

/**
 * The best few shapes of a size, at most `count`, that keep a ring's double
 * bonds as given, for where none of those offered does: two of them a few
 * bonds apart can want corners and zigzags at places none of those has
 * together. The lattice rings of the size are looked through best first,
 * as they lie, those with a dent among them (`latticePool`); for an odd
 * ring, the rings one larger, each drawn together where that eases best
 * of the places that keep the bonds.
 */
export function macrocycleKeeping(n: number, fixed: readonly RingDouble[], count: number): Point[][] {
  const out: Point[][] = [];
  if (n % 2 === 0) {
    for (const { pts, turns } of latticePool(n)) {
      if (out.length === count) break;
      if (keepsTurns(turns, fixed)) out.push(centred(pts));
    }
    return out;
  }
  const m = n + 1;
  const bases = latticePool(m);
  for (let b = 0; b < bases.length && out.length < count; b++) {
    const { pts, turns } = bases[b];
    // eased only where the turns left could keep them (easing is slow)
    let best: Point[] | null = null;
    let bestStrain = Infinity;
    for (let drop = 0; drop < m; drop++) {
      if (!keepsTurns(dropped(turns, drop), fixed)) continue;
      const key = `${m},${b},${drop}`;
      let tried = contracted.get(key);
      if (!tried) {
        tried = contractAt(pts, drop);
        contracted.set(key, tried);
      }
      // (eased alike - two places mirror images of each other on the ring - the first is kept, as in exact arithmetic: one eased
      // a last bit less does not win)
      if (tried.strain < bestStrain - TIE && keepsDoubles(tried.ring, fixed)) {
        bestStrain = tried.strain;
        best = tried.ring;
      }
    }
    if (best) out.push(centred(best));
  }
  return out;
}

/**
 * Whether a ring of nine or more is drawn as a regular polygon, as a ring of
 * three to eight is, rather than as a macrocycle: where every double bond in
 * it given cis or trans (`given`, one at least) is cis, and no shape of its
 * size keeps them - those offered, nor any `macrocycleKeeping` finds - with
 * each side a ring is fused on, which a regular ring fused there holds cis
 * too. A regular polygon draws every bond in it cis: an azonine's four double
 * bonds, cyclononatetraene's, all-cis [10]annulene's five, for which no
 * closed zigzag of the size has corners enough. `ring`: its atoms in order
 * round it; `rings`: the rings of the structure, itself among them or not. A
 * ring that shares three atoms or more with another - bridged across it, or
 * running through it - is drawn as before.
 */
export function drawnRegular(ring: readonly number[], rings: readonly (readonly number[])[], given: readonly RingDouble[]): boolean {
  const n = ring.length;
  if (n < 9 || !given.length || given.some((d) => !d.cis)) return false;
  const inRing = new Set(ring);
  const others = rings.filter((q) => q.length !== n || q.some((a) => !inRing.has(a)));
  if (others.some((q) => sharesThreeAtoms(q, ring))) return false;
  const fused: RingDouble[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % n]];
    if (!given.some((d) => d.i === i) && others.some((q) => q.includes(a) && q.includes(b))) fused.push({ i, cis: true });
  }
  const fixed = [...given, ...fused];
  return !macrocycleShapes(n).some((shape) => keepsDoubles(shape, fixed)) && !macrocycleKeeping(n, fixed, 1).length;
}

const pools = new Map<number, { pts: Point[]; turns: number[] }[]>();

/** Each lattice ring's contractions eased so far, by size, place in its pool and atom taken out. */
const contracted = new Map<string, { ring: Point[]; strain: number }>();

/**
 * The lattice rings of an even size looked through for `macrocycleKeeping`:
 * the best `POOL` as they lie (`shapeCost`), best first, of those
 * `macrocycleShapes` offers from and those with a dent or two, each shape
 * once however it is turned or mirrored. Built when first asked for, and
 * kept.
 */
function latticePool(m: number): { pts: Point[]; turns: number[] }[] {
  let walks = pools.get(m);
  if (!walks) {
    const seen = new Set<string>();
    walks = [];
    for (const { pts } of [...evenWalks(m), ...dentedWalks(m)].sort((p, q) => p.cost - q.cost)) {
      const turns = turnsOf(pts);
      const key = turnsKey(turns);
      if (seen.has(key)) continue;
      seen.add(key);
      walks.push({ pts, turns });
      if (walks.length === POOL) break;
    }
    pools.set(m, walks);
  }
  return walks;
}

/** A ring's turns as one key, the same wherever round it they are read from and either way. */
function turnsKey(turns: readonly number[]): string {
  const n = turns.length;
  let key = "";
  // (walked the other way round, a mirror image turns the same ways in reverse)
  for (const seq of [turns, [...turns].reverse()]) {
    const s = seq.map((t) => (t > 0 ? "l" : "r")).join("");
    for (let r = 0; r < n; r++) {
      const k = s.slice(r) + s.slice(0, r);
      if (!key || k < key) key = k;
    }
  }
  return key;
}

/** Which way a shape turns at each of its atoms, walked round in order: 1 left, -1 right. */
function turnsOf(ps: readonly Point[]): number[] {
  const n = ps.length;
  return ps.map((p, i) => Math.sign(cross(sub(p, ps[(i - 1 + n) % n]), sub(ps[(i + 1) % n], p))));
}

/** `keepsDoubles`, read from a ring's turns (one of 0: either way). */
function keepsTurns(turns: readonly number[], fixed: readonly RingDouble[]): boolean {
  const n = turns.length;
  const at = (shift: number, way: number, k: number) => turns[(((shift + way * k) % n) + n) % n];
  for (const way of [1, -1]) {
    for (let shift = 0; shift < n; shift++) {
      const kept = fixed.every(({ i, cis }) => {
        const a = at(shift, way, i);
        const b = at(shift, way, i + 1);
        return !a || !b || (a === b) === cis;
      });
      if (kept) return true;
    }
  }
  return false;
}

/**
 * The turns of a lattice ring with its atom `drop` taken out, as
 * `contractAt` leaves them: the rest turn as they did, and so do the two
 * drawn together where it was a corner with either; where it was a zigzag,
 * turning the other way from both, either of them can turn round.
 */
function dropped(turns: readonly number[], drop: number): number[] {
  const m = turns.length;
  const before = (drop - 1 + m) % m;
  const after = (drop + 1) % m;
  const zigzag = turns[before] !== turns[drop] && turns[after] !== turns[drop];
  return turns.flatMap((t, i) => (i === drop ? [] : [zigzag && (i === before || i === after) ? 0 : t]));
}

/** A shape turned, by a step of the lattice, the way it lies widest, and centred on the origin. */
function centred(shape: Point[]): Point[] {
  const w = widest(shape);
  const c = centreOf(w);
  return w.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

/** The shape that lies best for a ring of `n` atoms. */
export function macrocycleShape(n: number): Point[] {
  return macrocycleShapes(n)[0];
}

/** The same shape, whichever way round it is walked and turned: one key. */
function signature(ps: readonly Point[]): string {
  const w = widest([...ps]);
  const c = centreOf(w);
  const keyOf = (flip: number) =>
    w
      .map((p) => `${Math.round(flip * (p.x - c.x) * 10)},${Math.round((p.y - c.y) * 10)}`)
      .sort()
      .join(";");
  const a = keyOf(1);
  const b = keyOf(-1);
  return a < b ? a : b;
}

function centreOf(ps: readonly Point[]): Point {
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/** The shape turned, by a step of the lattice, the way it lies widest. */
function widest(ps: Point[]): Point[] {
  let best = ps;
  let bestRatio = Infinity;
  for (const turn of [0, 60, 120]) {
    const t = rad(turn);
    const q = ps.map((p) => ({
      x: p.x * ownMath.cos(t) - p.y * ownMath.sin(t),
      y: p.x * ownMath.sin(t) + p.y * ownMath.cos(t),
    }));
    const xs = q.map((p) => p.x);
    const ys = q.map((p) => p.y);
    const ratio = (Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs));
    if (ratio < bestRatio - 1e-9) {
      bestRatio = ratio;
      best = q;
    }
  }
  return best;
}

/** Whether a shape is its own mirror image, across an upright or a level line through its middle. */
function symmetric(ps: readonly Point[]): boolean {
  const w = widest([...ps]);
  const c = centreOf(w);
  const keys = new Set(w.map((p) => `${Math.round((p.x - c.x) * 100)},${Math.round((p.y - c.y) * 100)}`));
  const across = w.every((p) => keys.has(`${Math.round(-(p.x - c.x) * 100)},${Math.round((p.y - c.y) * 100)}`));
  const down = w.every((p) => keys.has(`${Math.round((p.x - c.x) * 100)},${Math.round(-(p.y - c.y) * 100)}`));
  return across || down;
}

/** The walk a sequence of turns (+1 left, -1 right) makes, or null if it meets itself or does not close. */
function walk(turns: readonly number[]): Point[] | null {
  const pts: Point[] = [];
  const seen = new Set<string>();
  let x = 0;
  let y = 0;
  let d = 0;
  for (const t of turns) {
    const k = `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
    if (seen.has(k)) return null;
    seen.add(k);
    pts.push({ x, y });
    const v = dir(rad(30 + 60 * d));
    x += v.x;
    y += v.y;
    d += t;
  }
  if (ownMath.hypot(x, y) > 1e-6) return null;
  return pts;
}

/** How well a closed shape lies: wide and open, lower better. */
function shapeCost(ps: readonly Point[]): number {
  const n = ps.length;
  // measured the way up it lies widest, of the lattice's three
  let best = Infinity;
  for (const turn of [0, 60, 120]) {
    const t = rad(turn);
    const xs = ps.map((p) => p.x * ownMath.cos(t) - p.y * ownMath.sin(t));
    const ys = ps.map((p) => p.x * ownMath.sin(t) + p.y * ownMath.cos(t));
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    best = Math.min(best, h / Math.max(w, 1e-9));
  }
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = ps[i];
    const q = ps[(i + 1) % n];
    area += p.x * q.y - q.x * p.y;
  }
  area = Math.abs(area) / 2;
  // a circle's area for this perimeter is n^2 / 4 pi
  const open = area / ((n * n) / (4 * Math.PI));
  return 4 * ownMath.sq(best - 0.55) - open - (symmetric(ps) ? 0.1 : 0);
}

function evenShapes(n: number): Point[][] {
  const best = evenWalks(n).slice(0, OFFERED);
  // no lattice ring of this size (eight): a regular polygon
  return best.length ? best.map((b) => b.pts) : [regular(n)];
}

/** The rings of `n` atoms on the lattice with no dent, all different, best first. */
function evenWalks(n: number): { pts: Point[]; cost: number }[] {
  // clockwise: six more right turns than left, none of the left ones together
  const lefts = (n - 6) / 2;
  const extras = 6;
  const found = new Map<string, { pts: Point[]; cost: number }>();
  const tryGaps = (gaps: number[]) => {
    const turns: number[] = [];
    if (!gaps.length) for (let i = 0; i < n; i++) turns.push(-1);
    for (const g of gaps) {
      turns.push(1);
      for (let i = 0; i < g; i++) turns.push(-1);
    }
    const pts = walk(turns);
    if (!pts) return;
    const cost = shapeCost(pts);
    const key = signature(pts);
    const had = found.get(key);
    if (!had || cost < had.cost) found.set(key, { pts, cost });
  };
  if (lefts === 0) {
    tryGaps([]);
  } else {
    // the extra right turns gathered into at most four corners, the first
    // corner at the first gap (a shape turned round is the same shape)
    const parts = partitions(extras, 4, 3);
    for (const part of parts) {
      const k = part.length;
      if (k > lefts) continue;
      for (const at of placements(lefts, k)) {
        const gaps = new Array<number>(lefts).fill(1);
        at.forEach((g, i) => (gaps[g] += part[i]));
        tryGaps(gaps);
      }
    }
  }
  return [...found.values()].sort((p, q) => p.cost - q.cost);
}

/** The largest ring given dented shapes (`dentedWalks`): past it, too many walks to look through. */
const DENTED_UP_TO = 24;

/**
 * Rings of `n` atoms on the lattice with a dent or two - two left turns
 * together, a corner pointing in: a cis double bond can sit in
 * a dent where the ring has no room for it at a corner pointing out (two of
 * them a bond apart, in a ring of twelve). Only for the pool, and only up
 * to `DENTED_UP_TO`.
 */
function dentedWalks(n: number): { pts: Point[]; cost: number }[] {
  if (n > DENTED_UP_TO) return [];
  const lefts = (n - 6) / 2;
  const total = lefts + 6;
  const found = new Map<string, { pts: Point[]; cost: number }>();
  // the right turns after each left: no more than four together, a dent
  // (none) at most twice - the first one a dent (a shape turned round to
  // start at one is the same shape)
  const rec = (gaps: number[], left: number, dents: number) => {
    if (gaps.length === lefts) {
      if (left !== 0) return;
      const turns: number[] = [];
      for (const g of gaps) {
        turns.push(1);
        for (let i = 0; i < g; i++) turns.push(-1);
      }
      const pts = walk(turns);
      if (!pts) return;
      const key = signature(pts);
      const cost = shapeCost(pts);
      const had = found.get(key);
      if (!had || cost < had.cost) found.set(key, { pts, cost });
      return;
    }
    for (let g = 0; g <= Math.min(4, left); g++) {
      if (g === 0 && dents === 2) continue;
      rec([...gaps, g], left - g, dents + (g === 0 ? 1 : 0));
    }
  };
  rec([0], total, 1);
  return [...found.values()];
}

/** Ordered ways of writing `total` as `count` parts of 1 to `most`, for count up to `maxCount`. */
function partitions(total: number, maxCount: number, most: number): number[][] {
  const out: number[][] = [];
  const rec = (left: number, acc: number[]) => {
    if (left === 0) {
      out.push([...acc]);
      return;
    }
    if (acc.length === maxCount) return;
    for (let v = 1; v <= Math.min(most, left); v++) rec(left - v, [...acc, v]);
  };
  rec(total, []);
  return out;
}

/** Increasing positions among `slots` for `count` corners, the first at 0. */
function placements(slots: number, count: number): number[][] {
  const out: number[][] = [];
  const rec = (from: number, acc: number[]) => {
    if (acc.length === count) {
      out.push([...acc]);
      return;
    }
    for (let i = from; i < slots; i++) rec(i + 1, [...acc, i]);
  };
  if (count === 0) return [[]];
  rec(1, [0]);
  return out;
}

function regular(n: number): Point[] {
  const r = 1 / (2 * ownMath.sin(Math.PI / n));
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI / 2 - (i * 2 * Math.PI) / n;
    return { x: r * ownMath.cos(a), y: r * ownMath.sin(a) };
  });
}

function oddShapes(n: number): Point[][] {
  return evenShapes(n + 1)
    .slice(0, 3)
    .map((base) => contract(base));
}

/** A ring one smaller than `base`: two neighbours drawn together into one, where that eases best. */
function contract(base: Point[]): Point[] {
  const n = base.length - 1;
  let best: Point[] | null = null;
  let bestStrain = Infinity;
  for (let drop = 0; drop < base.length; drop++) {
    const { ring, strain } = contractAt(base, drop);
    // (the first of those eased alike kept, as above)
    if (strain < bestStrain - TIE) {
      bestStrain = strain;
      best = ring;
    }
  }
  return best ?? regular(n);
}

/** `base` with its atom `drop` taken out, the two either side drawn together to a bond apart, and the ring eased: with the strain left. */
function contractAt(base: readonly Point[], drop: number): { ring: Point[]; strain: number } {
  const ring = base.filter((_, i) => i !== drop).map((p) => ({ ...p }));
  const iB = (drop - 1 + ring.length) % ring.length;
  const iA = drop % ring.length;
  const dx = ring[iA].x - ring[iB].x;
  const dy = ring[iA].y - ring[iB].y;
  const d = ownMath.hypot(dx, dy);
  const k = (d - 1) / (2 * d);
  ring[iB] = { x: ring[iB].x + dx * k, y: ring[iB].y + dy * k };
  ring[iA] = { x: ring[iA].x - dx * k, y: ring[iA].y - dy * k };
  return { ring, strain: relaxRing(ring) };
}

/**
 * Eases a ring until its bonds are 1 and each atom's neighbours sqrt 3
 * apart (a 120 degree angle, inside or out); returns what strain is left.
 */
function relaxRing(ps: Point[]): number {
  const n = ps.length;
  const pull = (i: number, j: number, target: number, k: number) => {
    const dx = ps[j].x - ps[i].x;
    const dy = ps[j].y - ps[i].y;
    const d = ownMath.hypot(dx, dy) || 1e-9;
    const f = ((d - target) / d) * 0.5 * k;
    ps[i].x += dx * f;
    ps[i].y += dy * f;
    ps[j].x -= dx * f;
    ps[j].y -= dy * f;
  };
  for (let it = 0; it < 3000; it++) {
    for (let i = 0; i < n; i++) pull(i, (i + 1) % n, 1, 1);
    for (let i = 0; i < n; i++) pull(i, (i + 2) % n, Math.sqrt(3), 0.3);
  }
  let strain = 0;
  for (let i = 0; i < n; i++) {
    strain += ownMath.sq(ownMath.hypot(ps[(i + 1) % n].x - ps[i].x, ps[(i + 1) % n].y - ps[i].y) - 1);
    strain +=
      0.3 * ownMath.sq(ownMath.hypot(ps[(i + 2) % n].x - ps[i].x, ps[(i + 2) % n].y - ps[i].y) - Math.sqrt(3));
  }
  return strain;
}
