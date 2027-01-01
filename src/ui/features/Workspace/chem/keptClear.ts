/**
 * Structures cleaned up together kept off one another (docs/EDITOR-2D.md, *Clean up*): each is laid out about its own middle, so that a
 * long one that stood at a slant between its neighbours comes to lie level - across them. Where two that did not touch before would touch
 * after, one of them is moved aside, the smaller, by the least way that leaves it clear of all there is: as far off each as it stood
 * before, up to a bond. The rest stay about their middles, and what touched before may touch after - but lie across the other only where
 * it did: two that stood near, a letter of the one by a line of the other, are not put one over the other for that. Where two come
 * nearer than a bond, and nearer than they stood, without touching, the smaller goes too, where a bond's way at the most leaves it as far
 * off all there is as it stood - or the larger, where that has such room and the smaller has none; where neither has, both stay.
 * One cleaned up by itself goes aside by the same rule for the page's other structures, which stay where they are: it is the one that goes,
 * be it the larger - at an arrow only along its row, on its own side of what stands there (`Stood.along`).
 */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { centreOf, magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import type { DrawingStyle } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import type { Steps } from "../utils/inTurns";
import { guestsIn } from "./guestsKept";
import { labelBoxes } from "../utils/labelBoxes";

type Pt = { x: number; y: number };

/** Two structures touch where a line or a label of the one is nearer than this to one of the other. */
export const TOUCH = L / 3;
/** ... and lie on each other where it is nearer than this. */
const ON = L / 10;
/** How far off its neighbours, at most, one moved aside is set: a bond. */
export const CLEAR = L;
/** The ways aside that are tried, evenly round, and how far apart the places tried along each are. */
const WAYS = 16;
const STEP = L / 2;
/** How far past its atoms a structure's labels may reach, where it is looked for beside another. */
const LABEL_REACH = 4 * L;

/** What of a page a Clean-up was asked about: one structure, or a few that stand together (`ionsBeside`), as it was and as it would be; `stays`, not to be moved: left as drawn, or only a part of it cleaned up. `along`: the way it is moved only, there or back - one at an arrow, along its row, past nothing that stands there. */
export type Stood = { was: readonly Model[]; now: readonly Model[]; stays?: boolean; along?: Pt };

/** What a structure's lines and labels take of the page: each a line, from and to - the first `bonds` numbers its bonds' and its lone atoms' -, and the box round them all. */
type Ink = { lines: Float64Array; bonds: number; x0: number; y0: number; x1: number; y1: number };

function inkOf(models: readonly Model[], style: DrawingStyle, frames?: readonly { c: Pt; k: number }[]): Ink {
  const [bonds, labels]: number[][] = [[], []];
  models.forEach((m, i) => {
    const { c, k } = frames?.[i] ?? { c: { x: 0, y: 0 }, k: 1 };
    let to = bonds;
    const line = (x1: number, y1: number, x2: number, y2: number) => to.push(c.x + (x1 - c.x) * k, c.y + (y1 - c.y) * k, c.x + (x2 - c.x) * k, c.y + (y2 - c.y) * k);
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const bonded = new Set<number>();
    for (const b of m.bonds) {
      const [p, q] = [at.get(b.a), at.get(b.b)];
      if (!p || !q) continue;
      bonded.add(b.a).add(b.b);
      line(p.x, p.y, q.x, q.y);
    }
    for (const a of m.atoms) if (!bonded.has(a.id)) line(a.x, a.y, a.x, a.y);
    // (a label: its box's edges, and across it - what lies within it is near one of them)
    to = labels;
    for (const b of labelBoxes(m, style)) {
      line(b.x0, b.y0, b.x1, b.y0);
      line(b.x0, b.y1, b.x1, b.y1);
      line(b.x0, b.y0, b.x0, b.y1);
      line(b.x1, b.y0, b.x1, b.y1);
      line(b.x0, b.y0, b.x1, b.y1);
      line(b.x0, b.y1, b.x1, b.y0);
    }
  });
  return boxed(Float64Array.from([...bonds, ...labels]), bonds.length);
}

function boxed(lines: Float64Array, bonds = lines.length): Ink {
  const ink = { lines, bonds, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < lines.length; i += 2) {
    ink.x0 = Math.min(ink.x0, lines[i]);
    ink.x1 = Math.max(ink.x1, lines[i]);
    ink.y0 = Math.min(ink.y0, lines[i + 1]);
    ink.y1 = Math.max(ink.y1, lines[i + 1]);
  }
  return ink;
}

/** How far the point (x, y) is from the line from (x1, y1) to (x2, y2), squared. */
function offLine(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const d = dx * dx + dy * dy;
  const t = d > 0 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / d)) : 0;
  return (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2;
}

/** How far apart `a`, moved by `by`, and `b` are, up to `most`: 0 where they cross. */
function apart(a: Ink, b: Ink, most: number, by: Pt = { x: 0, y: 0 }): number {
  const gap = (p: number, q: number, r: number, s: number) => Math.max(0, r - q, p - s);
  if (Math.hypot(gap(a.x0 + by.x, a.x1 + by.x, b.x0, b.x1), gap(a.y0 + by.y, a.y1 + by.y, b.y0, b.y1)) >= most) return most;
  let least = most * most;
  const [p, q] = [a.lines, b.lines];
  for (let i = 0; i < p.length; i += 4) {
    const [x1, y1, x2, y2] = [p[i] + by.x, p[i + 1] + by.y, p[i + 2] + by.x, p[i + 3] + by.y];
    const [l, r, d, u] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
    // (nothing of the other near this line)
    if (gap(l, r, b.x0, b.x1) ** 2 + gap(d, u, b.y0, b.y1) ** 2 >= least) continue;
    for (let j = 0; j < q.length; j += 4) {
      const [x3, y3, x4, y4] = [q[j], q[j + 1], q[j + 2], q[j + 3]];
      const gx = x3 < x4 ? gap(l, r, x3, x4) : gap(l, r, x4, x3);
      const gy = y3 < y4 ? gap(d, u, y3, y4) : gap(d, u, y4, y3);
      if (gx * gx + gy * gy >= least) continue;
      const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (side(x1, y1, x2, y2, x3, y3) * side(x1, y1, x2, y2, x4, y4) < 0 && side(x3, y3, x4, y4, x1, y1) * side(x3, y3, x4, y4, x2, y2) < 0) return 0;
      least = Math.min(least, offLine(x1, y1, x3, y3, x4, y4), offLine(x2, y2, x3, y3, x4, y4), offLine(x3, y3, x1, y1, x2, y2), offLine(x4, y4, x1, y1, x2, y2));
    }
  }
  return Math.sqrt(least);
}

/** Whether a bond of `a` and one of `b` cross. */
const crossed = (a: Ink, b: Ink) => apart(a, b, ON) === 0 && apart(boxed(a.lines.subarray(0, a.bonds)), boxed(b.lines.subarray(0, b.bonds)), ON) === 0;

/** About where, and how many times as large as laid out, a structure is shown (lib/chem/magnified2d): the page's own atoms given at their true size. */
const frameOf = (was: Model) => ({ c: centreOf(was.atoms), k: was.atoms.length ? magnifiedOfAtom(was.atoms[0]) : 1 });

/** Those of `others` near enough to one of `now` for it to touch them, or come as near as a bond - but none that stands inside a ring of one of `asked`, or that one of those stands in: that is let be. */
function besideThem(asked: readonly Stood[], now: readonly Ink[], others: readonly Model[]): Model[] {
  const reach = LABEL_REACH + CLEAR;
  const near = others.filter((m) => {
    if (!m.atoms.length) return false;
    const { c, k } = frameOf(m);
    const [xs, ys] = [m.atoms.map((a) => c.x + (a.x - c.x) * k), m.atoms.map((a) => c.y + (a.y - c.y) * k)];
    const [x0, x1, y0, y1] = [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...ys) - reach, Math.max(...ys) + reach];
    return now.some((n) => n.x0 < x1 && x0 < n.x1 && n.y0 < y1 && y0 < n.y1);
  });
  if (!near.length) return near;
  const theirs = asked.flatMap((c) => c.was);
  const within = new Set(guestsIn([...theirs, ...near]).flatMap(({ guest, host }) => (guest < theirs.length === host < theirs.length ? [] : [Math.max(guest, host) - theirs.length])));
  return near.filter((_, i) => !within.has(i));
}

/**
 * How far each of `asked`, the structures cleaned up, is to be moved, as it is laid out - null, not at all - so that none touches another
 * it did not touch before - one alone, none of `others`, the page's other structures. Those stay, and nothing is moved onto them, nor onto
 * `lines`, its arrows and plus signs, each a line from and to, for which nothing is moved.
 */
export function* clearOfEachOther(asked: readonly Stood[], others: readonly Model[], lines: readonly (readonly [Pt, Pt])[], style: DrawingStyle): Steps<(Pt | null)[]> {
  const out: (Pt | null)[] = asked.map(() => null);
  if (asked.every((c) => c.stays)) return out;
  const was: Ink[] = [];
  const now: Ink[] = [];
  const frames = asked.map((c) => c.was.map(frameOf));
  for (const [i, c] of asked.entries()) {
    was.push(inkOf(c.was, style, frames[i]));
    now.push(inkOf(c.now, style, frames[i]));
    yield;
  }
  // (one by itself: the page's others that are near it, as those left as drawn are)
  const beside = asked.length === 1 ? besideThem(asked, now, others) : [];
  const cleaned = [...asked, ...beside.map((m): Stood => ({ was: [m], now: [m], stays: true }))];
  if (cleaned.length < 2) return out;
  for (const m of beside) {
    const ink = inkOf([m], style, [frameOf(m)]);
    was.push(ink);
    now.push(ink);
    yield;
  }
  const besides = new Set(beside);
  // (how near to each other two may come: as they stood before, up to a bond - and those that touched before, as they will)
  const stood = new Map<number, number>();
  const before = (i: number, j: number): number => {
    const key = Math.min(i, j) * cleaned.length + Math.max(i, j);
    let d = stood.get(key);
    if (d === undefined) stood.set(key, (d = apart(was[i], was[j], CLEAR)));
    return d;
  };
  /** Whether the `i`th and the `j`th, `d` apart now, lie where they are not to: touching where they did not - or, near each other before, one on the other; their labels one on the other before, their bonds across. */
  const amiss = (i: number, j: number, d: number): boolean => {
    if (d >= TOUCH) return false;
    const stoodOff = before(i, j);
    return stoodOff >= TOUCH || (stoodOff >= ON ? d < ON : d === 0 && crossed(now[i], now[j]) && !crossed(was[i], was[j]));
  };
  const across = (i: number) => cleaned.some((_, j) => j !== i && amiss(i, j, apart(now[i], now[j], TOUCH)));
  /** Whether the `i`th comes nearer to another than they stood, up to a bond, though they do not touch (what is less than `ON` is not seen). */
  const nearer = (i: number) =>
    cleaned.some((_, j) => {
      const d = j === i ? CLEAR : apart(now[i], now[j], CLEAR);
      return d < CLEAR - ON && d >= TOUCH && d < before(i, j) - ON;
    });
  // (the smaller is moved first, clear of all there is: the larger then has none across it, and stays)
  const order = cleaned.map((_, i) => i).sort((p, q) => now[p].lines.length - now[q].lines.length || q - p);
  let rest: Ink[] | null = null;
  // (those that touch first, however far they are to go; then those that only come near, a bond's way at the most)
  for (const [i, touching] of [...order.map((i) => [i, true] as const), ...order.map((i) => [i, false] as const)]) {
    yield;
    if (cleaned[i].stays || !(touching ? across(i) : nearer(i))) continue;
    rest ??= [...others.flatMap((m) => (besides.has(m) ? [] : [inkOf([m], style, [frameOf(m)])])), ...lines.map(([p, q]) => boxed(Float64Array.of(p.x, p.y, q.x, q.y)))];
    // (each it is to keep off, and by how much: as it stood off them, but no more than it is off them as it lies, where it lies well)
    const off = [
      ...cleaned.flatMap((_, j) => {
        if (j === i) return [];
        const d = apart(now[i], now[j], CLEAR);
        if (!touching) return [{ ink: now[j], least: d < TOUCH ? d : before(i, j) }];
        return [{ ink: now[j], least: !amiss(i, j, d) ? Math.min(d, before(i, j)) : before(i, j) >= ON ? before(i, j) : TOUCH }];
      }),
      ...rest.map((ink) => ({ ink, least: touching ? Math.min(TOUCH, apart(now[i], ink, TOUCH)) : apart(now[i], ink, CLEAR) })),
    ].filter((o) => o.least > 0);
    const { along } = cleaned[i];
    // (in a row: what is in its way there, and on which side of each in the row it stood)
    const hit = (by: Pt) => off.filter(({ ink, least }) => apart(now[i], ink, least, by) < least);
    const inWay = along ? new Set(hit({ x: 0, y: 0 })) : null;
    const on = (k: Ink) => (along ? ((k.x0 + k.x1) / 2) * along.x + ((k.y0 + k.y1) / 2) * along.y : 0);
    const sides = along ? [...inWay!].map((o) => ({ o, side: Math.sign(on(was[i]) - on(was[now.indexOf(o.ink)] ?? o.ink)) })) : [];
    const clear = (by: Pt) => off.every(({ ink, least }) => apart(now[i], ink, least, by) >= least) && (!along || sides.every(({ o, side }) => Math.sign(on(now[i]) + by.x * along.x + by.y * along.y - on(o.ink)) === side));
    let best: { by: Pt; far: number } | null = null;
    // (far enough for any page: past everything on it)
    const all = [...now, ...rest];
    const most = Math.max(...all.map((k) => k.x1)) - Math.min(...all.map((k) => k.x0)) + Math.max(...all.map((k) => k.y1)) - Math.min(...all.map((k) => k.y0)) + 2 * CLEAR;
    for (let w = 0; w < (along ? 2 : WAYS); w++) {
      // (straight up, down and to the sides first: another way only where it is nearer; one in a row, along that)
      const turn = ((w < 4 ? 4 * w : w - 3 + Math.floor((w - 4) / 3)) * 2 * Math.PI) / WAYS;
      const [ux, uy] = along ? [w ? -along.x : along.x, w ? -along.y : along.y] : [Math.cos(turn), Math.sin(turn)];
      const at = (far: number): Pt => ({ x: ux * far, y: uy * far });
      let far = STEP;
      const until: number = best ? best.far - STEP / 2 : touching ? most : CLEAR + STEP / 2;
      while (far < until && !clear(at(far))) {
        // (past nothing that stands in the row)
        if (inWay && hit(at(far)).some((o) => !inWay.has(o))) far = until;
        far += STEP;
      }
      if (far >= until) continue;
      // (and back to where it is only just clear)
      let near = far - STEP;
      for (let k = 0; k < 6; k++) {
        const mid = (near + far) / 2;
        if (clear(at(mid))) far = mid;
        else near = mid;
      }
      best = { by: at(far), far };
      yield;
    }
    if (!best) continue;
    const { by } = best;
    now[i] = boxed(now[i].lines.map((v, k) => v + (k % 2 ? by.y : by.x)), now[i].bonds);
    // (moved as it is shown; as it is laid out, by as much less as it is shown larger - and on from where it was already moved to)
    const { k } = frames[i][0] ?? { k: 1 };
    out[i] = { x: (out[i]?.x ?? 0) + by.x / k, y: (out[i]?.y ?? 0) + by.y / k };
  }
  return out;
}
