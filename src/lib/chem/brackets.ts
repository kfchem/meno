/**
 * Brackets, square or round: round a repeat unit - one across each bond out
 * of it, at the bond's middle and square to the chain, and where there is
 * one such bond alone a second past the unit's far end (lib/chem/layout2d draws a
 * group's, lib/chem/molWriter writes where they stand) - and round a whole
 * structure or several, one either side (lib/chem/shapes, the page's
 * *Brackets*). How far a bracket reaches, how far its ends turn in and what
 * is set at its corners are worked out here, once, for all of them.
 *
 * Lengths are in the units of the places given, `L` a bond's length in them.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import * as ownMath from "../ownMath";

export type Pt = { x: number; y: number };

/** How far a repeat unit's bracket reaches either side of its bond, in bonds' lengths: and how far at the most, where what is written by its end would stand on a label (lib/chem/layout2d `bracketedGroups`). */
export const UNIT_HALF = 0.5;
export const UNIT_HALF_MOST = 1.2;
/** How far past the letters at a unit's end its bracket there stands, in bonds' lengths. */
export const END_CLEAR = 0.4;
/** How far a bracket's ends turn in, as a share of its height: never less, nor more, than these, in bonds' lengths. */
const TURNED = 0.15;
const TURNED_LEAST = 0.12;
const TURNED_MOST = 0.3;
/** How far a round one's ends stand in from its middle, likewise. */
const BOWED = 0.2;
const BOWED_LEAST = 0.15;
const BOWED_MOST = 0.5;
/** How many pieces a round bracket is drawn in, where it is drawn as lines. */
const BOW_STEPS = 32;

const within = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));

/** How far in the ends of a bracket `height` tall stand from its line. */
export function bracketDepth(height: number, L: number, round: boolean): number {
  return round ? within(BOWED * height, BOWED_LEAST * L, BOWED_MOST * L) : within(TURNED * height, TURNED_LEAST * L, TURNED_MOST * L);
}

/** One bracket: the middle of its line, the way along it and the way in to what it is round (each of length 1), how far it reaches either way along, and how far its ends stand in. */
export type Bracket = { c: Pt; n: Pt; inward: Pt; half: number; depth: number };

const from = (k: Bracket, along: number, inward: number): Pt => ({ x: k.c.x + k.n.x * along + k.inward.x * inward, y: k.c.y + k.n.y * along + k.inward.y * inward });

/** A round bracket's line as a cubic Bezier segment, from the end `-n` of it to the other: its middle at the bracket's own. */
export function bowOf(k: Bracket): [Pt, Pt, Pt, Pt] {
  const bend = -k.depth / 3;
  return [from(k, -k.half, k.depth), from(k, -0.4 * k.half, bend), from(k, 0.4 * k.half, bend), from(k, k.half, k.depth)];
}

/** The line a bracket is, from the end `-n` of it to the other. */
export function bracketLine(k: Bracket, round: boolean): Pt[] {
  if (!round) return [from(k, -k.half, k.depth), from(k, -k.half, 0), from(k, k.half, 0), from(k, k.half, k.depth)];
  const [a, b, c, d] = bowOf(k);
  return Array.from({ length: BOW_STEPS + 1 }, (_, i) => {
    const t = i / BOW_STEPS;
    const u = 1 - t;
    const [p, q, r, s] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return { x: p * a.x + q * b.x + r * c.x + s * d.x, y: p * a.y + q * b.y + r * c.y + s * d.y };
  });
}

/** The least a chain's bond out runs along the chain for its bracket to stand square to the chain: the cosine of 45 degrees - further off, the bracket would run more along its bond than across it. */
const ALONG_LEAST = Math.SQRT1_2 - 1e-6;

/**
 * The way in at each of two brackets that stand square to the chain, not
 * each to its own bond: along the line from one bond's middle to the
 * other's, so that the two are parallel and face each other however the
 * chain zigzags. Null for any other number of bonds, or where a bond runs
 * more across that line than along it (a unit in a hairpin, or one whose
 * chain leaves it at a corner).
 */
function runOf(ends: readonly { c: Pt; inward: Pt }[]): [Pt, Pt] | null {
  if (ends.length !== 2) return null;
  const [p, q] = ends;
  const d = { x: q.c.x - p.c.x, y: q.c.y - p.c.y };
  const len = ownMath.hypot(d.x, d.y);
  if (len < 1e-9) return null;
  const u = { x: d.x / len, y: d.y / len };
  const v = { x: -u.x, y: -u.y };
  return p.inward.x * u.x + p.inward.y * u.y >= ALONG_LEAST && q.inward.x * v.x + q.inward.y * v.y >= ALONG_LEAST ? [u, v] : null;
}

const mean = (ps: readonly Pt[]): Pt => ({ x: ps.reduce((n, p) => n + p.x, 0) / ps.length, y: ps.reduce((n, p) => n + p.y, 0) / ps.length });

/**
 * The way in at each of the two brackets of a group left by one bond, `end`,
 * and the middle of the one past its far end: `pad` clear of its atoms, `at`,
 * and `END_CLEAR` of what their labels take, `taken`. The chain runs from the
 * bond's middle to that of its last bond, so that a level zigzag has both
 * brackets upright; where that is more than 45 degrees off the bond, each is
 * square to the bond there, as two bonds' are (`runOf`).
 */
function closedAt(end: { c: Pt; inward: Pt; outside: Pt }, at: readonly Pt[], taken: readonly Pt[], L: number, pad: number): { ways: [Pt, Pt]; c: Pt } {
  const apart = (p: Pt, q: Pt) => ownMath.hypot(p.x - q.x, p.y - q.y);
  const furthest = Math.max(...at.map((p) => apart(p, end.c)));
  // (the last atom, or the two or three of a fork that end alike; and what it is bonded to: the nearest there is)
  const last = at.filter((p) => apart(p, end.c) > furthest - 0.05 * L);
  const before = mean(
    last.map((f) => {
      const others = [...at, end.outside].filter((p) => apart(p, f) > 1e-9);
      const nearest = Math.min(...others.map((p) => apart(p, f)));
      return mean(others.filter((p) => apart(p, f) < 1.1 * nearest));
    }),
  );
  const tip = mean(last);
  const middle = mean([tip, before]);
  const way = (from: Pt, to: Pt): Pt => {
    const len = apart(from, to);
    return len < 1e-6 * L ? end.inward : { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  };
  const run = way(end.c, middle);
  const straight = run.x * end.inward.x + run.y * end.inward.y >= ALONG_LEAST;
  const u = straight ? run : way(before, tip);
  const along = (p: Pt) => (p.x - middle.x) * u.x + (p.y - middle.y) * u.y;
  const reach = Math.max(...at.map((p) => along(p) + pad), ...taken.map((p) => along(p) + END_CLEAR * L));
  return { ways: [straight ? run : end.inward, { x: -u.x, y: -u.y }], c: { x: middle.x + u.x * reach, y: middle.y + u.y * reach } };
}

/**
 * The brackets of a group of atoms: one across each bond out of it - `out`,
 * each the end within and the one without - at its middle, two of them
 * square to the chain (`runOf`), any others each to its bond, each reaching `half` bonds' lengths either way; with one bond out alone, a second past
 * the group's far end (`closedAt`), clear of what its labels take, `taken` (the corners of their boxes); or, with no bond out, one either side of `at`,
 * the atoms' own places, `pad` clear of them.
 */
export function groupBrackets(out: readonly { inside: Pt; outside: Pt }[], at: readonly Pt[], L: number, pad: number, round: boolean, half = UNIT_HALF, taken: readonly Pt[] = []): Bracket[] {
  const ends = out.flatMap(({ inside, outside }) => {
    const d = { x: inside.x - outside.x, y: inside.y - outside.y };
    const len = ownMath.hypot(d.x, d.y);
    return len < 1e-9 ? [] : [{ c: { x: (inside.x + outside.x) / 2, y: (inside.y + outside.y) / 2 }, inward: { x: d.x / len, y: d.y / len }, outside }];
  });
  const closed = ends.length === 1 && at.length ? closedAt(ends[0], at, taken, L, pad) : null;
  const run = closed ? closed.ways : runOf(ends);
  const across = [...ends, ...(closed ? [{ c: closed.c, inward: closed.ways[1] }] : [])].map(({ c, inward }, i): Bracket => {
    const way = run ? run[i] : inward;
    return { c, n: { x: -way.y, y: way.x }, inward: way, half: half * L, depth: bracketDepth(2 * half * L, L, round) };
  });
  if (across.length || !at.length) return across;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of at) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return sideBrackets({ x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad }, L, round);
}

/** The two brackets either side of a box, as tall as it. */
export function sideBrackets(b: { x0: number; y0: number; x1: number; y1: number }, L: number, round: boolean): [Bracket, Bracket] {
  const half = (b.y1 - b.y0) / 2;
  const cy = (b.y0 + b.y1) / 2;
  // (never so far in that the two would meet)
  const depth = Math.min(bracketDepth(2 * half, L, round), (b.x1 - b.x0) / 3);
  return [
    { c: { x: b.x0, y: cy }, n: { x: 0, y: 1 }, inward: { x: 1, y: 0 }, half, depth },
    { c: { x: b.x1, y: cy }, n: { x: 0, y: 1 }, inward: { x: -1, y: 0 }, half, depth },
  ];
}

/** The lower and the upper end of a bracket's own line - of the last one of `all`, the furthest right, of two one over the other the lower - where what a group is is set: outside it. */
export function lastBracket(all: readonly Bracket[]): { lower: Pt; upper: Pt; inward: Pt } | null {
  if (!all.length) return null;
  const k = all.reduce((p, q) => (q.c.x > p.c.x + 1e-9 || (q.c.x > p.c.x - 1e-9 && q.c.y < p.c.y) ? q : p));
  const [a, b] = [from(k, -k.half, 0), from(k, k.half, 0)];
  // (one lying flat, over a bond up or down: at its right end, as at the right of any other)
  const aLower = Math.abs(a.y - b.y) > 1e-6 ? a.y < b.y : a.x > b.x;
  return aLower ? { lower: a, upper: b, inward: k.inward } : { lower: b, upper: a, inward: k.inward };
}
