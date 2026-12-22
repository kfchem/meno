/**
 * A large ring closed round from a side of it already drawn, where the atom at one end of that side is in two small rings as well
 * (ringSystem `meetingIn`; docs/LAYOUT-2D.md, *Macrocycles*): the two small rings stand regular, and the large ring takes the angle
 * they leave at that atom - 132 degrees outside a six-membered ring and a five, shared between its own bond there and the five's -
 * and closes round on the far side of the side it has.
 *
 * No ring closes on the 60-degree lattice with one angle of 60 to 90 degrees. So the ring is a walk on the lattice whose end comes
 * near its start, each atom's turn as its groups and double bonds want it (`OutlineCosts`, as any outline's), and the walk is then
 * closed exactly by bending it - at as few of its atoms as will do it with every angle within 108 to 135 degrees where it can be.
 */
import { HINGE_LEAST, HINGE_MOST, type OutlineCosts } from "./outline";
import { add, dist, scale, sub, type Point } from "./geometry";
import * as ownMath from "../ownMath";

/** An atom's angle in the ring, in degrees: the one it has best, how narrow and how wide it goes before it costs by the degree, and how readily it gives. */
export type Bend = { best: number; least: number; most: number; gives: number };

/** How an atom bends that nothing holds. */
export const FREE: Bend = { best: 120, least: HINGE_LEAST, most: HINGE_MOST, gives: 1 };

/** A ring to close: atom 0 the one where the small rings meet, atom 1 the other end of the side drawn, the rest in order round. */
export type Round = {
  /** How many atoms the ring has. */
  size: number;
  /** Where atoms 0 and 1 stand, a bond apart. */
  meet: Point;
  next: Point;
  /** Which side of the line from atom 0 to atom 1 the ring lies on: 1 the left, -1 the right. */
  side: 1 | -1;
  /** How each atom's angle bends. */
  bends: readonly Bend[];
  /** What each atom's turn costs, and each two neighbours' together; and what no ring's turns may cost (one breaks a double bond's cis or trans). */
  costs: OutlineCosts;
  never: number;
  /** The small rings' other atoms, kept clear of. */
  clear: readonly Point[];
};

/** Weight of the open area (over a circle's of the same perimeter), taken off, as in any outline's (ringClasses `heldOutlines`). */
const AREA = 1;
/** What an atom bent off its best angle costs: a little for being bent at all, by how far (in tens of degrees, squared), and for each degree beyond what it bends to. */
const BENT = 0.3;
const BY_TENS = 0.3;
const BEYOND = 1;
/** An angle this near its best, in degrees, is not bent. */
const STRAIGHT = 1.5;

/** Two atoms of the ring three bonds apart or more stand this far apart where they can, and never nearer than the second. */
const APART = 1.2;
const TOUCHING = 0.75;
/** How near two atoms bonded to one where the rings meet may stand, in bonds: a gap of 41 degrees between their bonds. */
const BESIDE = 0.7;
/** What each bond nearer than that costs. */
const NEAR = 10;

/** An atom of the ring too near another place: the atom, that place, and the atom before it in the ring that stands there, if one does. */
type Near = { i: number; to: Point; j: number | null };
/** How readily standing clear is let go for the angles: the lower, the more they bend for it. */
const SOFT = 1e-4;

/** How many walks are kept for each place, way and turn as the ring is walked, and how many in all at each atom; and how many are closed. */
const KEPT = 6;
const KEPT_IN_ALL = 3000;
const CLOSED = 60;
/** How far a walk's end may be from its start to be closed, in bonds. */
const GAP = 3.1;

const DEG = Math.PI / 180;
const HALF_ROOT3 = Math.sqrt(3) / 2;
/** The lattice's six ways, each as steps along two of them. */
const WAYS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];
const mod6 = (d: number) => ((d % 6) + 6) % 6;
const placeOf = (a: number, b: number): Point => ({ x: a + b / 2, y: b * HALF_ROOT3 });

type Walk = { a: number; b: number; way: number; out: boolean; cost: number; before: Walk | null };

/** Costs as good apart from rounding: the same however the small rings stand. */
const asCost = (c: number) => Math.round(c * 1e6);

/**
 * The walks on the lattice from atom 0 through atom 1 and round, a turn at each atom, whose end comes near the start: each its turns
 * (true a corner pointing out, atom 0's always), the cheapest first.
 */
function walks(size: number, costs: OutlineCosts, never: number): { out: boolean[]; cost: number }[] {
  const areaW = AREA / ((size * size) / (4 * Math.PI));
  let row: Walk[] = [{ a: 1, b: 0, way: 0, out: true, cost: 0, before: null }];
  for (let i = 1; i < size; i++) {
    const next = new Map<string, Walk[]>();
    const toGo = size - 1 - i;
    for (const w of row) {
      for (const out of [true, false]) {
        const way = w.way + (out ? 1 : -1);
        // (the turns but atom 0's come to 240 degrees, 300 or 360, and atom 0's to 100 to 120: the rest is bent)
        if (way + toGo < 4 || way - toGo > 6) continue;
        const [da, db] = WAYS[mod6(way)];
        const [a, b] = [w.a + da, w.b + db];
        const p = placeOf(a, b);
        if (ownMath.hypot(p.x, p.y) > toGo + GAP) continue;
        let onto = toGo > 0 && a === 0 && b === 0;
        for (let v: Walk | null = w; v && !onto; v = v.before) onto = v.a === a && v.b === b;
        if (onto) continue;
        const from = placeOf(w.a, w.b);
        const cost = w.cost + costs.atom(i, out) + costs.pair(i - 1, w.out, out) + (toGo ? 0 : costs.pair(i, out, true)) - (areaW * (from.x * p.y - from.y * p.x)) / 2;
        if (cost >= never) continue;
        const key = `${a},${b},${way},${out}`;
        const at = next.get(key);
        const walk = { a, b, way, out, cost, before: w };
        if (!at) next.set(key, [walk]);
        else if (at.length < KEPT || cost < at[at.length - 1].cost - 1e-9) {
          let k = at.length;
          while (k > 0 && at[k - 1].cost > cost + 1e-9) k--;
          at.splice(k, 0, walk);
          if (at.length > KEPT) at.pop();
        }
      }
    }
    row = [...next.values()].flat();
    if (row.length > KEPT_IN_ALL) row = row.sort((p, q) => asCost(p.cost) - asCost(q.cost)).slice(0, KEPT_IN_ALL);
  }
  return row
    .map((w) => {
      const out: boolean[] = [];
      for (let v: Walk | null = w; v; v = v.before) out.unshift(v.out);
      const p = placeOf(w.a, w.b);
      return { out, cost: w.cost, gap: ownMath.hypot(p.x, p.y) };
    })
    .filter((w) => w.gap <= GAP + 1e-9)
    .sort((p, q) => asCost(p.cost + p.gap) - asCost(q.cost + q.gap));
}

/** The ring's atoms from its turns, in degrees (turn 0 counts only in the whole): atom 0 at the origin, atom 1 a bond along x; last, where the ring ends. */
function walked(turns: readonly number[]): Point[] {
  const pts: Point[] = [{ x: 0, y: 0 }];
  let way = 0;
  for (let i = 0; i < turns.length; i++) {
    if (i) way += turns[i];
    const p = pts[i];
    pts.push({ x: p.x + ownMath.cos(way * DEG), y: p.y + ownMath.sin(way * DEG) });
  }
  return pts;
}

/** The answer of a small set of linear equations, by elimination on the largest left in each column; null where there is none. */
function solved(m: number[][], right: number[]): number[] | null {
  const n = right.length;
  const rows = m.map((r, i) => [...r, right[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[p][c]) + 1e-12) p = r;
    if (Math.abs(rows[p][c]) < 1e-9) return null;
    [rows[c], rows[p]] = [rows[p], rows[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const by = rows[r][c] / rows[c][c];
      for (let k = c; k <= n; k++) rows[r][k] -= by * rows[c][k];
    }
  }
  return rows.map((r, i) => r[n] / r[i]);
}

/**
 * Turns bent the least they can be for the ring to close exactly - every bond 1, the turns one whole turn - and to stand clear of
 * itself and of the small rings as well as it can, each atom giving by `gives` (0: never): the least squares step to what must hold,
 * taken till it does. Null where it does not close.
 */
function closed(wanted: readonly number[], gives: readonly number[], near: (pts: readonly Point[]) => Near[]): number[] | null {
  const n = wanted.length;
  const t = [...wanted];
  for (let it = 0; it < 60; it++) {
    const pts = walked(t);
    const end = pts[n];
    // (what must hold, each its slope by every turn and by how much it is missed; `soft`: how readily it is let go)
    const rows = [t.map(() => 1), t.map((_, i) => (i ? -(end.y - pts[i].y) * DEG : 0)), t.map((_, i) => (i ? (end.x - pts[i].x) * DEG : 0))];
    const miss = [360 - t.reduce((s, v) => s + v, 0), -end.x, -end.y];
    const soft = [0, 0, 0];
    for (const { i, to, j } of near(pts)) {
      const d = dist(pts[i], to) || 1;
      const u = scale(sub(pts[i], to), 1 / d);
      // (a turn at an atom before both moves the two alike)
      rows.push(t.map((_, k) => (!k || k >= i || (j != null && k < j) ? 0 : (u.y * (pts[i].x - pts[k].x) - u.x * (pts[i].y - pts[k].y)) * DEG)));
      miss.push(APART - d);
      soft.push(SOFT);
    }
    const off = t.map((v, i) => wanted[i] - v);
    const short = miss.map((m, r) => m - rows[r].reduce((s, c, i) => s + c * off[i], 0));
    const by = solved(rows.map((p, r) => rows.map((q, c) => p.reduce((s, v, i) => s + v * gives[i] * q[i], 0) + (r === c ? soft[r] : 0))), short);
    if (!by) return null;
    const step = t.map((_, i) => off[i] + gives[i] * by.reduce((s, l, r) => s + l * rows[r][i], 0));
    const most = Math.max(...step.map(Math.abs));
    const part = most > 20 ? 20 / most : 1;
    for (let i = 0; i < n; i++) t[i] += part * step[i];
    if (most < 1e-7) break;
  }
  // (two atoms on the edge of standing clear may leave it going to and fro: closed is what counts)
  const end = walked(t)[n];
  return Math.abs(360 - t.reduce((s, v) => s + v, 0)) < 1e-5 && ownMath.hypot(end.x, end.y) < 1e-6 ? t : null;
}

/**
 * The outlines of a large ring closed round from the side it has, the best `count`, each its atoms in order from the one where the
 * small rings meet; none two alike in their turns. Empty where no walk closes.
 */
export function closedRound(round: Round, count: number): Point[][] {
  const { size, meet, next, side, bends, costs, never, clear } = round;
  // (its own frame: atom 0 the origin, atom 1 along x, the ring on the left)
  const u = sub(next, meet);
  const v = { x: -u.y * side, y: u.x * side };
  const within = (p: Point): Point => ({ x: sub(p, meet).x * u.x + sub(p, meet).y * u.y, y: sub(p, meet).x * v.x + sub(p, meet).y * v.y });
  const others = clear.map(within);
  const placed = (pts: readonly Point[]) => pts.map((p) => add(meet, add(scale(u, p.x), scale(v, p.y))));
  // (a bond apart from an end they share: their angle there says how near they come)
  const [atMeet, atNext] = [others.filter((p) => Math.abs(dist(p, { x: 0, y: 0 }) - 1) < 0.05), others.filter((p) => Math.abs(dist(p, { x: 1, y: 0 }) - 1) < 0.05)];

  const angles = (turns: readonly number[], out: readonly boolean[]) => turns.map((t, i) => (out[i] ? 180 - t : 180 + t));
  const nearIn = (pts: readonly Point[]): Near[] => {
    const all: Near[] = [];
    for (let i = 2; i < size; i++) {
      for (let j = 0; j <= i - 3; j++) if (i - j <= size - 3 && dist(pts[i], pts[j]) < APART) all.push({ i, to: pts[j], j });
      for (const p of others) if (!(i === 2 && atNext.includes(p)) && !(i === size - 1 && atMeet.includes(p)) && dist(pts[i], p) < APART) all.push({ i, to: p, j: null });
    }
    return all;
  };
  /** Whether a bond of the ring at an end of the side it has lies along another there. */
  const along = (pts: readonly Point[]) => [...atMeet, { x: 1, y: 0 }].some((p) => dist(pts[size - 1], p) < BESIDE) || atNext.some((p) => dist(pts[2], p) < BESIDE);
  const costOf = (turns: readonly number[], out: readonly boolean[], pts: readonly Point[]): number => {
    if (along(pts)) return Infinity;
    let cost = 0;
    angles(turns, out).forEach((a, i) => {
      const { best, least, most } = bends[i];
      if (Math.abs(a - best) > STRAIGHT) cost += BENT;
      cost += BY_TENS * ownMath.sq((a - best) / 10) + BEYOND * Math.max(0, least - a, a - most);
    });
    for (const { i, to } of nearIn(pts)) {
      const d = dist(pts[i], to);
      if (d < TOUCHING) return Infinity;
      cost += NEAR * (APART - d);
    }
    return cost;
  };

  const found: { pts: Point[]; cost: number }[] = [];
  for (const { out, cost: turning } of walks(size, costs, never).slice(0, CLOSED)) {
    const wanted = out.map((o, i) => (o ? 180 - bends[i].best : bends[i].best - 180));
    const gives = bends.map((b) => b.gives);
    let best: { pts: Point[]; cost: number } | null = null;
    const take = (turns: readonly number[]) => {
      const pts = walked(turns).slice(0, size);
      const cost = turning + costOf(turns, out, pts);
      if (cost < Infinity && (!best || cost < best.cost - 1e-9)) best = { pts, cost };
    };
    let turns = closed(wanted, gives, nearIn);
    // (every atom giving a little, those bent too far then less)
    for (let k = 0; turns && k < 4; k++) {
      const a = angles(turns, out);
      const beyond = a.map((x, i) => x < bends[i].least || x > bends[i].most);
      if (!beyond.some((b) => b)) break;
      beyond.forEach((b, i) => b && (gives[i] /= 2));
      turns = closed(wanted, gives, nearIn) ?? turns;
    }
    if (!turns) continue;
    take(turns);
    // (then at fewer and fewer of them, the one bent the least set straight each time, for as long as it closes)
    for (let k = size - 1; k > 2; k--) {
      const by = turns.map((t, i) => (i && gives[i] ? Math.abs(t - wanted[i]) : Infinity));
      gives[by.indexOf(Math.min(...by))] = 0;
      const fewer = closed(wanted, gives, nearIn);
      if (!fewer) break;
      turns = fewer;
      take(turns);
    }
    if (best) found.push(best);
  }
  found.sort((p, q) => asCost(p.cost) - asCost(q.cost));
  return found.slice(0, count).map(({ pts }) => placed(pts));
}
