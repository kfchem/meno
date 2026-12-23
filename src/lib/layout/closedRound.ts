/**
 * A large ring's outline closed exactly, every bond of one length, bent off the lattice at as few of its atoms as will do it. Four ways
 * in, by what is there already: a side of the ring (`closedRound`), an outline of it whose corners stay turned as they are
 * (`closedAgain`), nothing at all (`closedWhole`), or the two ends of a run of it (`closedBetween`). The last three give the ring the
 * angles its small rings ask for (ringClasses `anglesOwn`), the first the angle two of them leave.
 *
 * Closed round from a side of it already drawn, where the atom at one end of that side is in two small rings as well
 * (ringSystem `meetingIn`; docs/LAYOUT-2D.md, *Macrocycles*): the two small rings stand regular, and the large ring takes the angle
 * they leave at that atom - 132 degrees outside a six-membered ring and a five, shared between its own bond there and the five's -
 * and closes round on the far side of the side it has.
 *
 * No ring closes on the 60-degree lattice with one angle of 60 to 90 degrees. So the ring is a walk on the lattice whose end comes
 * near its start, each atom's turn as its groups and double bonds want it (`OutlineCosts`, as any outline's) - two of the lattice's
 * sixties at a corner two small rings share, whose angle is 60 to 72 degrees (`sixties`) - and the walk is then
 * closed exactly by bending it - at as few of its atoms as will do it with every angle within 108 to 135 degrees where it can be.
 */
import { HINGE_LEAST, HINGE_MOST, type OutlineCosts } from "./outline";
import { add, angleOf, dist, scale, sub, type Point } from "./geometry";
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
/** An angle this near its best, in degrees, is not bent: in a ring closed round, bent all along its way; in one closed again from a drawn outline, whose other bonds stay on the lattice. */
const STRAIGHT = 1.5;
const ON_LATTICE = 0.1;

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
/**
 * How far a walk's end may be from its start to be closed, in bonds; and for a ring closed whole that fewer ways close than are asked
 * for, its small rings taking several corners off the lattice, each leaving the end further out - a spirolide's three, 56, 66 and 72
 * degrees. (The same from 4 up; at 3.5 no walk of its nineteen atoms closes well.)
 */
const GAP = 3.1;
const GAP_WHOLE = 5;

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

/** How many of the lattice's sixties an atom turns at a corner that points out. */
const sixties = ({ best }: Bend) => (best < 90 ? 2 : 1);

/** A walk to be made round to the origin: from where, over how many atoms, and what each turn costs. */
type Setting = {
  /** The atom it sets off from, by its place in the ring; where it stands, and the way of the bond it is come to by, in degrees; and how many atoms turn, that one the first. */
  first: number;
  from: Point;
  ahead: number;
  count: number;
  /** The least and the most its turns come to in all, in sixty degrees: the rest is bent. */
  round: readonly [number, number];
  /** How many atoms the whole ring has. */
  size: number;
  /** How each atom bends, by its place in the ring: a corner whose best angle is nearer 60 degrees than 120 turns two of the lattice's sixties. */
  bends: readonly Bend[];
  costs: OutlineCosts;
  never: number;
  /** What an atom costs at a place. */
  at?: (p: Point) => number;
  /** How far its end may be from the origin, in bonds. */
  within: number;
  /** Whether the ring's atoms before the first and after the last are corners pointing out, whose turns cost with the walk's own; not so where they are placed. */
  ends: boolean;
  /** How many walks are kept for each place, way and turn, and how many in all at each atom. */
  kept: number;
  keptInAll: number;
};

/**
 * The walks on the lattice from a place round to near the origin, a turn at each atom: each its atoms' turns (true a corner pointing
 * out), the cheapest first.
 */
function walks({ from, ahead, first, count, round, size, bends, costs, never, at, within, ends, kept, keptInAll }: Setting): { out: boolean[]; cost: number }[] {
  const areaW = AREA / ((size * size) / (4 * Math.PI));
  const [cos, sin] = [ownMath.cos(ahead * DEG), ownMath.sin(ahead * DEG)];
  const standsAt = (a: number, b: number): Point => {
    const p = placeOf(a, b);
    return { x: from.x + p.x * cos - p.y * sin, y: from.y + p.x * sin + p.y * cos };
  };
  // (how many sixties the atoms still to come can turn at most)
  const left = new Array<number>(count + 1).fill(0);
  for (let i = count - 1; i >= 0; i--) left[i] = left[i + 1] + sixties(bends[first + i]);
  // (atom `first` a bond on from the start)
  let row: Walk[] = [{ a: 0, b: 0, way: 0, out: true, cost: 0, before: null }];
  for (let i = 0; i < count; i++) {
    const next = new Map<number, Walk[]>();
    const toGo = count - 1 - i;
    for (const w of row) {
      const here = standsAt(w.a, w.b);
      for (const out of [true, false]) {
        const way = w.way + (out ? sixties(bends[first + i]) : -1);
        if (way + left[i + 1] < round[0] || way - toGo > round[1]) continue;
        const [da, db] = WAYS[mod6(way)];
        const [a, b] = [w.a + da, w.b + db];
        const p = standsAt(a, b);
        const gap = ownMath.hypot(p.x, p.y);
        if (gap > toGo + within) continue;
        let onto = toGo > 0 && gap < 1e-6;
        for (let v: Walk | null = w; v && !onto; v = v.before) onto = v.a === a && v.b === b;
        if (onto) continue;
        const k = first + i;
        const pairs = (i || ends ? costs.pair(k - 1, w.out, out) : 0) + (!toGo && ends ? costs.pair(k, out, true) : 0);
        const cost = w.cost + costs.atom(k, out) + pairs + (toGo && at ? at(p) : 0) - (areaW * (here.x * p.y - here.y * p.x)) / 2;
        if (cost >= never) continue;
        // (its place, its way and its last corner as one number: no walk goes 512 bonds from where it set off, nor turns 128 times)
        const key = (((a + 512) * 1024 + b + 512) * 256 + way + 128) * 2 + (out ? 1 : 0);
        const same = next.get(key);
        const walk = { a, b, way, out, cost, before: w };
        if (!same) next.set(key, [walk]);
        else if (same.length < kept || cost < same[same.length - 1].cost - 1e-9) {
          let j = same.length;
          while (j > 0 && same[j - 1].cost > cost + 1e-9) j--;
          same.splice(j, 0, walk);
          if (same.length > kept) same.pop();
        }
      }
    }
    row = [...next.values()].flat();
    if (row.length > keptInAll) row = row.sort((p, q) => asCost(p.cost) - asCost(q.cost)).slice(0, keptInAll);
  }
  return row
    .map((w) => {
      const out: boolean[] = [];
      for (let v: Walk | null = w; v?.before; v = v.before) out.unshift(v.out);
      const p = standsAt(w.a, w.b);
      return { out, cost: w.cost, gap: ownMath.hypot(p.x, p.y) };
    })
    .filter((w) => w.gap <= within + 1e-9)
    .sort((p, q) => asCost(p.cost + p.gap) - asCost(q.cost + q.gap));
}

/** The ring's atoms from its turns, in degrees (turn 0 counts only in the whole): atom 0 at the origin, atom 1 `side` along x, each bond after 1; last, where the ring ends. */
function walked(turns: readonly number[], side: number): Point[] {
  const pts: Point[] = [{ x: 0, y: 0 }];
  let way = 0;
  for (let i = 0; i < turns.length; i++) {
    if (i) way += turns[i];
    const p = pts[i];
    const l = i ? 1 : side;
    pts.push({ x: p.x + l * ownMath.cos(way * DEG), y: p.y + l * ownMath.sin(way * DEG) });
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

/** How far an atom's turn may still go in the last step of a closing, in degrees: of the ring as it is kept, and of one only tried. The ring closes by the square of that step, so one tried is closed too, its turns not yet the best. */
const SETTLED = 1e-7;
const TRIED = 1e-3;
/** How many steps a ring kept is given to settle in, and one only tried. */
const STEPS = 60;
const STEPS_TRIED = 30;

/** A bond of a ring to lie along the lattice, from its atom `i` (1 or on) to the next: its way from the side's, in degrees, `by` or some sixties more. */
type Level = { i: number; by: number };

/**
 * Turns bent the least they can be for the ring to close exactly - every bond 1, the turns one whole turn - and to stand clear of
 * itself and of the small rings as well as it can, each atom giving by `gives` (0: never): the least squares step to what must hold,
 * taken from the turns `from` till none goes further than `to`. Null where it does not close, or not with the bond asked for along the
 * lattice (`level`).
 */
function closed(wanted: readonly number[], gives: readonly number[], side: number, near: (pts: readonly Point[]) => Near[], level: Level | undefined, from: readonly number[], to: number): number[] | null {
  const n = wanted.length;
  const t = [...from];
  /** How far the level bond's way is short of the lattice's nearest. */
  const askew = () => {
    if (!level) return 0;
    const way = t.reduce((s, v, i) => (i && i <= level.i ? s + v : s), 0) - level.by;
    return 60 * Math.round(way / 60) - way;
  };
  // (in plain loops: most of the time a ring takes to close is spent here)
  const giving = gives.flatMap((g, i) => (g ? [i] : []));
  for (let it = 0; it < (to === TRIED ? STEPS_TRIED : STEPS); it++) {
    const pts = walked(t, side);
    const end = pts[n];
    // (what must hold, each its slope by every turn and by how much it is missed; `soft`: how readily it is let go)
    const [whole, across, along] = [new Array<number>(n).fill(1), new Array<number>(n).fill(0), new Array<number>(n).fill(0)];
    for (let i = 1; i < n; i++) {
      across[i] = -(end.y - pts[i].y) * DEG;
      along[i] = (end.x - pts[i].x) * DEG;
    }
    const rows = [whole, across, along];
    const miss = [360 - t.reduce((s, v) => s + v, 0), -end.x, -end.y];
    const soft = [0, 0, 0];
    if (level) {
      rows.push(t.map((_, i) => (i && i <= level.i ? 1 : 0)));
      miss.push(askew());
      soft.push(0);
    }
    for (const { i, to: other, j } of near(pts)) {
      const d = dist(pts[i], other) || 1;
      const u = scale(sub(pts[i], other), 1 / d);
      // (a turn at an atom before both moves the two alike)
      const row = new Array<number>(n).fill(0);
      for (let k = Math.max(1, j ?? 1); k < i; k++) row[k] = (u.y * (pts[i].x - pts[k].x) - u.x * (pts[i].y - pts[k].y)) * DEG;
      rows.push(row);
      miss.push(APART - d);
      soft.push(SOFT);
    }
    const off = t.map((v, i) => wanted[i] - v);
    const short: number[] = [];
    const slopes: number[][] = [];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      let held = 0;
      for (let i = 0; i < n; i++) held += row[i] * off[i];
      short.push(miss[r] - held);
      const slope: number[] = [];
      for (let c = 0; c < rows.length; c++) {
        let sum = 0;
        for (const i of giving) sum += row[i] * gives[i] * rows[c][i];
        slope.push(sum + (r === c ? soft[r] : 0));
      }
      slopes.push(slope);
    }
    const by = solved(slopes, short);
    if (!by) return null;
    let most = 0;
    const step = [...off];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let r = 0; r < rows.length; r++) sum += by[r] * rows[r][i];
      step[i] += gives[i] * sum;
      most = Math.max(most, Math.abs(step[i]));
    }
    const part = most > 20 ? 20 / most : 1;
    for (let i = 0; i < n; i++) t[i] += part * step[i];
    if (most < to) break;
  }
  // (two atoms on the edge of standing clear may leave it going to and fro: closed is what counts)
  const end = walked(t, side)[n];
  return Math.abs(askew()) < 1e-5 && Math.abs(360 - t.reduce((s, v) => s + v, 0)) < 1e-5 && ownMath.hypot(end.x, end.y) < 1e-6 ? t : null;
}

/**
 * A ring to be bent closed: how each atom's angle bends, the length of the side from atom 0 to atom 1 (every other bond is 1), whether
 * atom 0 is where small rings meet - it bends whatever the others do, and every try is settled -, how near its best an angle is not bent, which of its atoms
 * stand too near which places, a bond of it that is to lie along the lattice, and whether it lies as it never may.
 */
type Loop = { bends: readonly Bend[]; side: number; meets: boolean; straight: number; near: (pts: readonly Point[]) => Near[]; level?: Level; barred?: (pts: readonly Point[]) => boolean };

/** The ring's angles as its turns have them, in degrees: at a corner pointing out the angle inside it, at one pointing in the angle outside. */
const anglesOf = (turns: readonly number[], out: readonly boolean[]) => turns.map((t, i) => (out[i] ? 180 - t : 180 + t));

/**
 * A ring with its turns given - `out`, true a corner pointing out - closed exactly by bending it from each atom's best angle: every
 * atom giving a little, then fewer and fewer of them, the one bent the least set straight each time, for as long as it closes; of all
 * those the cheapest, by how many are bent, how far, and how near its atoms come. Its atoms with atom 0 at the origin and atom 1 along
 * x; null where it does not close, or cannot cost less than `under`: fewer atoms bent, each bends further.
 */
function bentClosed(out: readonly boolean[], { bends, side, meets, straight, near, level, barred }: Loop, under = Infinity): { pts: Point[]; cost: number } | null {
  const size = out.length;
  const costOf = (turns: readonly number[], pts: readonly Point[]): number => {
    if (barred?.(pts)) return Infinity;
    let cost = 0;
    anglesOf(turns, out).forEach((a, i) => {
      const { best, least, most } = bends[i];
      if (Math.abs(a - best) > straight) cost += BENT;
      cost += BY_TENS * ownMath.sq((a - best) / 10) + BEYOND * Math.max(0, least - a, a - most);
    });
    for (const { i, to } of near(pts)) {
      const d = dist(pts[i], to);
      if (d < TOUCHING) return Infinity;
      cost += NEAR * (APART - d);
    }
    return cost;
  };
  const wanted = out.map((o, i) => (o ? 180 - bends[i].best : bends[i].best - 180));
  const gives = bends.map((b) => b.gives);
  const laid = (turns: readonly number[]) => {
    const pts = walked(turns, side).slice(0, size);
    return { pts, cost: costOf(turns, pts) };
  };
  let best: { turns: number[]; gives: number[]; cost: number } | null = null;
  const take = (turns: number[]) => {
    const { cost } = laid(turns);
    if (cost < Infinity && (!best || cost < best.cost - 1e-9)) best = { turns, gives: [...gives], cost };
  };
  // (each tried from the one before it, and only the best settled; a ring closed round from where small rings meet settled at every
  // try, from its best angles)
  const closing = (before: readonly number[]) => closed(wanted, gives, side, near, level, meets ? wanted : before, meets ? SETTLED : TRIED);
  let turns = closing(wanted);
  // (every atom giving a little, those bent too far then less)
  for (let k = 0; turns && k < 4; k++) {
    const a = anglesOf(turns, out);
    const beyond = a.map((x, i) => x < bends[i].least || x > bends[i].most);
    if (!beyond.some((b) => b)) break;
    beyond.forEach((b, i) => b && (gives[i] /= 2));
    turns = closing(turns) ?? turns;
  }
  if (!turns) return null;
  take(turns);
  if (under < Infinity && laid(turns).cost - BENT * size >= under) return null;
  // (then at fewer and fewer of them, the one bent the least set straight each time, for as long as it closes)
  for (let k = size - 1; k > 2; k--) {
    const by = turns.map((t, i) => (gives[i] && !(meets && !i) ? Math.abs(t - wanted[i]) : Infinity));
    gives[by.indexOf(Math.min(...by))] = 0;
    const fewer = closing(turns);
    if (!fewer) break;
    turns = fewer;
    take(turns);
  }
  const kept = best as { turns: number[]; gives: number[] } | null;
  return kept && laid(meets ? kept.turns : (closed(wanted, kept.gives, side, near, level, kept.turns, SETTLED) ?? kept.turns));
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

  const nearIn = (pts: readonly Point[]): Near[] => {
    const all: Near[] = [];
    for (let i = 2; i < size; i++) {
      for (let j = 0; j <= i - 3; j++) if (i - j <= size - 3 && tooNear(pts[i], pts[j])) all.push({ i, to: pts[j], j });
      for (const p of others) if (tooNear(pts[i], p) && !(i === 2 && atNext.includes(p)) && !(i === size - 1 && atMeet.includes(p))) all.push({ i, to: p, j: null });
    }
    return all;
  };
  /** Whether a bond of the ring at an end of the side it has lies along another there. */
  const along = (pts: readonly Point[]) => [...atMeet, { x: 1, y: 0 }].some((p) => dist(pts[size - 1], p) < BESIDE) || atNext.some((p) => dist(pts[2], p) < BESIDE);

  const found: { pts: Point[]; cost: number }[] = [];
  for (const { out, cost: turning } of roundFrom(bends.map((b, i) => (i ? b : FREE)), costs, never, GAP)) {
    const bent = bentClosed(out, { bends, side: 1, meets: true, straight: STRAIGHT, near: nearIn, barred: along });
    if (bent) found.push({ pts: bent.pts, cost: turning + bent.cost });
  }
  found.sort((p, q) => asCost(p.cost) - asCost(q.cost));
  return found.slice(0, count).map(({ pts }) => placed(pts));
}

/** The walks of a whole ring from its first side round, atom 0 a corner pointing out: its turns come to 300 degrees, 360 or 420, and the rest is bent. */
function roundFrom(bends: readonly Bend[], costs: OutlineCosts, never: number, within: number): { out: boolean[]; cost: number }[] {
  const size = bends.length;
  const others = 6 - sixties(bends[0]);
  return walks({ first: 1, from: { x: 1, y: 0 }, ahead: 0, count: size - 1, round: [others - 1, others + 1], size, bends, costs, never, within, ends: true, kept: KEPT, keptInAll: KEPT_IN_ALL })
    .slice(0, CLOSED)
    .map(({ out, cost }) => ({ out: [true, ...out], cost }));
}

/**
 * The outlines of a whole large ring with nothing drawn yet, atom 0 a corner that points out, the best `count`: walked on the lattice
 * and closed exactly as a round is, bent at as few atoms as will do it, the others on the lattice. Each counterclockwise, atom 0 at
 * the origin and atom 1 along x; empty where no walk closes.
 */
export function closedWhole(bends: readonly Bend[], costs: OutlineCosts, never: number, count: number): Point[][] {
  const closings = (within: number) =>
    roundFrom(bends, costs, never, within).flatMap(({ out, cost }) => {
      const bent = closedAgain(out, bends);
      return bent ? [{ pts: bent.pts, cost: cost + bent.cost }] : [];
    });
  const near = closings(GAP);
  return (near.length < count ? closings(GAP_WHOLE) : near)
    .sort((p, q) => asCost(p.cost) - asCost(q.cost))
    .slice(0, count)
    .map(({ pts }) => pts);
}

/** Whether two places are nearer than `APART`: told by the square first, most being far apart. */
const tooNear = (p: Point, q: Point) => (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) < APART * APART + 0.01 && dist(p, q) < APART;

/** The pairs of a ring's own atoms from the `from`th on, three bonds apart or more, that stand too near each other. */
function nearItself(pts: readonly Point[], from = 0): Near[] {
  const all: Near[] = [];
  for (let i = from + 3; i < pts.length; i++) for (let j = from; j <= i - 3; j++) if (i - j <= pts.length - 3 && tooNear(pts[i], pts[j])) all.push({ i, to: pts[j], j });
  return all;
}

/**
 * An outline closed again with its corners turned as they were (`out`, true a corner pointing out) and each atom's angle as `bends`
 * has it - an atom that gives nothing at its best angle exactly: bent the least that closes it with every bond 1, at as few atoms as
 * will do it. Counterclockwise, atom 0 at the origin and atom 1 along x, with what the bending costs; null where it does not close.
 */
export function closedAgain(out: readonly boolean[], bends: readonly Bend[]): { pts: Point[]; cost: number } | null {
  return bentClosed(out, { bends, side: 1, meets: false, straight: ON_LATTICE, near: nearItself });
}

/** A chain of a large ring to close between two atoms already placed. */
export type Chain = {
  /** Where the two stand, the chain's first atom bonded to `from` and its last to `to`; and the ways each one's bond to the chain may go, those that share out the room there. */
  from: Point;
  to: Point;
  leaves: readonly Point[];
  arrives: readonly Point[];
  /** Which side of the line from `to` to `from` the ring lies on, that the line and the chain close: 1 the left, -1 the right. */
  side: 1 | -1;
  /** The chain's atoms: how many atoms the whole ring has, the chain's first at 1 in it; what each one's turn costs; how each one bends. */
  size: number;
  costs: OutlineCosts;
  never: number;
  bends: readonly Bend[];
  /** The atom of the chain, by its place in it, whose bond to the next - the side a row of rings stands on - is to lie `way`, in degrees, or some sixties more: as a six-membered ring already placed has its sides. */
  level?: { i: number; way: number };
  /** The atoms placed, the two left out. */
  clear: readonly Point[];
  /** What a way it closes costs besides: what it goes round; infinite, and it is not taken. */
  besides: (pts: readonly Point[]) => number;
};

/** How far the bond at either end of a chain goes off its best way before it costs by the degree, and the ways off it that are walked from, in degrees. */
const END_TURNS = 15;
const SETS_OFF = [0, -25, 25];
/** What an atom of a walk costs for each bond nearer than 0.9 to a placed one: it may still be bent clear. */
const CROWDED = 5;
/** How many walks of a chain are kept, as KEPT and KEPT_IN_ALL, and how many are closed from each way it sets off and arrives. */
const CHAINS_KEPT = 4;
const CHAINS_IN_ALL = 800;
const CHAINS_CLOSED = 12;

/**
 * A chain of a large ring closed between two atoms already placed, exactly onto both: walked on the lattice, then every bond 1, bent
 * the least that closes it and stands it clear of what is placed, at as few atoms as will do it, the bond at each end near the way it
 * goes best. Of the ways it closes the cheapest, by its turns, its bending and what it costs `besides`: its atoms in order, and that
 * cost; null where none costs less than `under`.
 */
export function closedBetween({ from, to, leaves, arrives, side, size, costs, never, bends, level, clear, besides }: Chain, under: number): { pts: Point[]; cost: number } | null {
  // (a ring whose one side is the line between the two, however long: `to` its atom 0, `from` its atom 1, the ring on the left)
  const long = dist(from, to);
  const u = scale(sub(from, to), 1 / long);
  const v = { x: -u.y * side, y: u.x * side };
  const within = (p: Point): Point => ({ x: p.x * u.x + p.y * u.y, y: p.x * v.x + p.y * v.y });
  const placed = clear.map((p) => within(sub(p, to)));
  const [end, start] = [{ x: 0, y: 0 }, { x: long, y: 0 }];
  const [atEnd, atStart] = [placed.filter((p) => Math.abs(dist(p, end) - 1) < 0.05), placed.filter((p) => Math.abs(dist(p, start) - 1) < 0.05)];
  const count = bends.length;
  const n = count + 2;
  const near = (pts: readonly Point[]): Near[] => {
    const all = nearItself(pts, 2);
    for (let i = 2; i < n; i++) {
      if (i > 3 && tooNear(pts[i], start)) all.push({ i, to: pts[1], j: 1 });
      if (i < n - 2 && tooNear(pts[i], end)) all.push({ i, to: pts[0], j: null });
      for (const p of placed) if (tooNear(pts[i], p) && !(i === 2 && atStart.includes(p)) && !(i === n - 1 && atEnd.includes(p))) all.push({ i, to: p, j: null });
    }
    return all;
  };
  const barred = (pts: readonly Point[]) => atEnd.some((p) => dist(pts[n - 1], p) < BESIDE) || atStart.some((p) => dist(pts[2], p) < BESIDE);
  // (the angle inside the ring at each end, its bond to the chain going a way)
  const wayOf = (p: Point) => ownMath.atan2(p.y, p.x) / DEG;
  const round360 = (t: number) => ((t % 360) + 360) % 360;
  const crowd = (p: Point) => placed.reduce((c, q) => c + CROWDED * Math.max(0, 0.9 - dist(p, q)), 0);
  const seen = new Set<string>();
  let best: { pts: Point[]; cost: number } | null = null;
  for (const leaving of leaves.map(within)) {
    for (const arriving of arrives.map(within)) {
      const [atTo, atFrom] = [round360(wayOf(arriving)), round360(180 - wayOf(leaving))];
      const ends = [atTo, atFrom].map((best): Bend => ({ best, least: best - END_TURNS, most: best + END_TURNS, gives: 1 }));
      const ways = SETS_OFF.flatMap((off) => {
        const ahead = 180 - atFrom + off;
        // (the chain's turns and the two ends' come to a whole turn round)
        const whole = (atTo + atFrom - off) / 60;
        return walks({
          first: 1,
          from: { x: long + ownMath.cos(ahead * DEG), y: ownMath.sin(ahead * DEG) },
          ahead,
          count,
          round: [whole - 1.5, whole + 1.5],
          size,
          bends: [FREE, ...bends],
          costs,
          never,
          within: GAP,
          at: crowd,
          ends: false,
          kept: CHAINS_KEPT,
          keptInAll: CHAINS_IN_ALL,
        }).slice(0, CHAINS_CLOSED);
      });
      for (const { out, cost: turning } of ways) {
        const key = out.map((o) => (o ? "1" : "0")).join("");
        if (seen.has(key)) continue;
        seen.add(key);
        const most = Math.min(under, best?.cost ?? Infinity) - turning;
        const along = level === undefined ? undefined : { i: level.i + 2, by: side * (level.way - angleOf(u) / DEG) };
        const bent = bentClosed([true, true, ...out], { bends: [...ends, ...bends], side: long, meets: false, straight: ON_LATTICE, near, level: along, barred }, most);
        if (!bent || bent.cost >= most) continue;
        const pts = bent.pts.slice(2).map((p) => add(to, add(scale(u, p.x), scale(v, p.y))));
        const cost = turning + bent.cost + besides(pts);
        if (cost < Math.min(under, best?.cost ?? Infinity) - 1e-6) best = { pts, cost };
      }
    }
  }
  return best;
}
