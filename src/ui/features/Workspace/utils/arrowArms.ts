/**
 * The words of a reaction arrow that turns (docs/EDITOR-2D.md, *Text*): by
 * which of its arms - the straight stretches between its ends and its
 * corners - they stand, where they go as an arm is moved, and where they
 * are laid so that the arrow's line never runs through them. Pure geometry:
 * how words are set in lines is asked of who has their letters.
 */
import { MIDDLE_SHARE } from "../../../../lib/chem/captions";
import type { Ink } from "./arrowWords";

type Pt = { x: number; y: number };
type Half = { halfW: number; halfH: number };
/** Words as they stand: their middle, and how far they reach either way of it. */
export type Words = Pt & Half;

/** An arm: its ends, its middle, which way it runs, how long it is. */
type Arm = { from: Pt; to: Pt; mid: Pt; u: Pt; length: number };

const armsOf = (points: readonly Pt[]): Arm[] =>
  points.slice(1).map((to, i) => {
    const from = points[i];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    return { from, to, mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, u: length > 0 ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : { x: 1, y: 0 }, length };
  });

/** How far along an arm a point is, from its middle; and how far to its left. */
const along = (a: Arm, p: Pt) => (p.x - a.mid.x) * a.u.x + (p.y - a.mid.y) * a.u.y;
const across = (a: Arm, p: Pt) => -(p.x - a.mid.x) * a.u.y + (p.y - a.mid.y) * a.u.x;
/** How far words reach square to an arm, either way of their middle. */
const reach = (a: Arm, w: Half) => Math.abs(a.u.y) * w.halfW + Math.abs(a.u.x) * w.halfH;
/** The middle of words by an arm: `t` along it from its middle, on its left (1) or its right (-1), their edge `off` clear of its line. */
const placeBy = (a: Arm, t: number, side: number, off: number, w: Half): Pt => {
  const d = side * (off + reach(a, w));
  return { x: a.mid.x + a.u.x * t - a.u.y * d, y: a.mid.y + a.u.y * t + a.u.x * d };
};

/**
 * The arm words stand by: one whose middle part they are on (lib/chem/captions
 * `MIDDLE_SHARE`), clear of its line by half as much as words put down by it
 * are (`clear`), or more - the one they are centred on, else the nearest. None
 * for words off the middle of every arm, or nearer the line than that.
 */
function armBy(arms: readonly Arm[], w: Words, clear: number): number | null {
  let best: { arm: number; centred: boolean; off: number } | null = null;
  arms.forEach((a, arm) => {
    const t = Math.abs(along(a, w));
    const off = Math.abs(across(a, w)) - reach(a, w);
    if (t > MIDDLE_SHARE * a.length + 1e-9 || off < clear / 2) return;
    const centred = t <= 1e-6 * (1 + a.length);
    if (!best || (centred !== best.centred ? centred : off < best.off - 1e-9)) best = { arm, centred, off };
  });
  return (best as { arm: number } | null)?.arm ?? null;
}

/** Which arm of the line through `now` each arm of the one through `was` is: as many corners, the same in their order; one made or taken away, all but those it parts or joins - -1, none. */
function armsKept(was: readonly Pt[], now: readonly Pt[]): number[] {
  const arms = was.length - 1;
  if (now.length === was.length) return Array.from({ length: arms }, (_, i) => i);
  const more = now.length > was.length;
  const [few, many] = more ? [was, now] : [now, was];
  const near = 1e-6 * (1 + Math.max(...many.map((p) => Math.hypot(p.x - many[0].x, p.y - many[0].y))));
  if (many.length - few.length === 1)
    for (let j = 1; j < many.length - 1; j++) {
      if (!few.every((p, i) => Math.hypot(p.x - many[i < j ? i : i + 1].x, p.y - many[i < j ? i : i + 1].y) <= near)) continue;
      return Array.from({ length: arms }, (_, i) => (more ? (i < j - 1 ? i : i > j - 1 ? i + 1 : -1) : i < j - 1 ? i : i > j ? i - 1 : -1));
    }
  return new Array<number>(arms).fill(-1);
}

/**
 * Where the words by an arrow's arms go as its line, through `was`, comes to
 * run through `now`: each on with its arm - as far along it, as a share of
 * it, on the side it was, and as far clear of it, or of the words between, as
 * it was, whichever way the arm turns. None for words by no arm, or by one a
 * corner parted or took away.
 */
export function carriedByArms(was: readonly Pt[], now: readonly Pt[], words: readonly Words[], clear: number): (Pt | null)[] {
  const [from, to, kept] = [armsOf(was), armsOf(now), armsKept(was, now)];
  const out: (Pt | null)[] = words.map(() => null);
  const by = words.map((w) => armBy(from, w, clear));
  from.forEach((a, i) => {
    const b = to[kept[i]] as Arm | undefined;
    if (!b) return;
    for (const side of [1, -1]) {
      let [far, farNow] = [0, 0];
      const here = words.map((w, k) => ({ w, k, off: side * across(a, w) - reach(a, w) })).filter(({ k, off }) => by[k] === i && off > 0);
      for (const { w, k, off } of here.sort((p, q) => p.off - q.off)) {
        const offNow = farNow + off - far;
        out[k] = placeBy(b, a.length > 0 ? (along(a, w) / a.length) * b.length : 0, side, offNow, w);
        [far, farNow] = [off + 2 * reach(a, w), offNow + 2 * reach(b, w)];
      }
    }
  });
  return out;
}

/** Words set in lines: where those begin besides the typed ones, how wide the widest is, and how far they reach. */
export type Lines = Half & { breaks: number[]; wide: number };
/** Words as they were put down, and as they are set in lines no wider than a room. */
export type ToLay = Words & { inLines: (room: number) => Lines };
/** Words as they are laid by an arm: `by`, which that is, and on what side of it beyond how much - while that is the same they go with the arm. */
export type LaidBy = Lines & Pt & { by: string };

/** What the words' room is worked out by: how clear of the line they stand, how far words beyond others are from them, how wide they go on one line, and what else stands near. */
export type Room = { clear: number; between: number; most: number; ink: () => readonly Ink[] };

/** Whether some ink comes within `dx` of words to either side and `dy` over or under them. */
function meets(w: Words, { a, b, box }: Ink, dx: number, dy: number): boolean {
  const [hx, hy] = [w.halfW + dx - 1e-6, w.halfH + dy - 1e-6];
  if (Math.max(a.x, b.x) <= w.x - hx || Math.min(a.x, b.x) >= w.x + hx || Math.max(a.y, b.y) <= w.y - hy || Math.min(a.y, b.y) >= w.y + hy) return false;
  if (box) return true;
  // (the part of the line between the box's sides, and then between its top and foot: any left)
  let [from, to] = [0, 1];
  for (const [p, d, h] of [[a.x - w.x, b.x - a.x, hx], [a.y - w.y, b.y - a.y, hy]]) {
    if (Math.abs(d) < 1e-12) continue;
    const [s, t] = [(-h - p) / d, (h - p) / d];
    [from, to] = [Math.max(from, Math.min(s, t)), Math.min(to, Math.max(s, t))];
  }
  return from < to;
}

const boxOf = (w: Words): Ink => ({ a: { x: w.x - w.halfW, y: w.y - w.halfH }, b: { x: w.x + w.halfW, y: w.y + w.halfH }, box: true });

/** The ways words are set in lines, from the widest no wider than `most`: each narrower than the one before it, so with as few lines as its room takes. */
function* settings(w: ToLay, most: number): Generator<Lines> {
  let now = w.inLines(most);
  yield now;
  for (;;) {
    const next = w.inLines(now.wide - 1e-6);
    if (next.wide >= now.wide - 1e-6) return;
    yield (now = next);
  }
}

/** The arms by the middle of words - as near it as the nearest, or all but, the longest first -, and on which side of the arrow's line that is: 1, its left. */
function nearest(arms: readonly Arm[], w: Pt, clear: number): { arms: number[]; side: number } {
  const offs = arms.map((a) => {
    const t = Math.max(-a.length / 2, Math.min(a.length / 2, along(a, w)));
    return { t, d: Math.hypot(w.x - a.mid.x - a.u.x * t, w.y - a.mid.y - a.u.y * t) };
  });
  const least = Math.min(...offs.map((o) => o.d));
  const by = arms.map((_, i) => i).filter((i) => offs[i].d <= least + clear);
  // (past a corner, by the two arms' ways together)
  const at = arms.reduce((sum, a, i) => (offs[i].d <= least + 1e-9 ? sum + (across(a, w) || 0) : sum), 0);
  return { arms: by.sort((p, q) => arms[q].length - arms[p].length), side: at < 0 ? -1 : 1 };
}

/**
 * Where the words of an arrow whose line runs through `points`, turning, are
 * laid: none (null) for those that stand as they were put. By the arm they
 * stand by, on the side they were put, in as few lines as the room there
 * takes: on one, past the arm's ends where nothing stands, no wider than
 * `most` or the arm, by one nearer level than upright; else in lines - moved along
 * the arm as far as its middle part goes, where that takes fewer - clear of
 * its other arms, of what stands near and of the words laid before them.
 * By an arm too short for their narrowest lines, those lines go on past its
 * own free end, the arrow's tail or point: shortened under them, it has them
 * over it still. Where there is no room for them there either, by the next
 * longest arm that has it, on that side of the line before the other. Words off the middle of every
 * arm stay where they were put, unless the line comes through them, or
 * against them: then they go by the arm nearest them, or on, the same way.
 * With no room by any arm, they stand clear of the arrow alone.
 */
export function laidByArms(points: readonly Pt[], words: readonly ToLay[], { clear, between, most, ink }: Room): (LaidBy | null)[] {
  const arms = armsOf(points);
  const lines = arms.map((a): Ink => ({ a: a.from, b: a.to }));
  const out: (LaidBy | null)[] = words.map(() => null);
  /** The words that stand, and by each side of an arm how far out the last of them reaches, and how many lines they are. */
  const standing: Ink[] = [];
  const far = new Map<string, { out: number; lines: number }>();
  const level = (a: Arm) => Math.abs(a.u.y) <= Math.abs(a.u.x) + 1e-9;
  const covers = (a: Arm, t: number) => (level(a) ? Math.abs(a.u.x) * (a.length - 2 * Math.abs(t)) : 0);
  /** How wide words by arm `i` go on one line, if nothing is in the way: as wide as it is, or `most` - put beside one nearer upright (`put`), as they were typed. */
  const widest = (i: number, t: number, put: boolean) => (level(arms[i]) ? Math.max(most, covers(arms[i], t)) : put ? Infinity : most);
  /** Where along arm `i`, from `t0`, words set so stand clear of `near`: the nearest such place on its middle part. */
  const along0 = (i: number, side: number, off: number, w: Lines, t0: number, near: readonly Ink[]): number | null => {
    const a = arms[i];
    const free = (t: number) => {
      const at = { ...placeBy(a, t, side, off, w), halfW: w.halfW, halfH: w.halfH };
      return !near.some((l) => meets(at, l, clear, clear / 2));
    };
    if (free(t0)) return t0;
    const reachT = MIDDLE_SHARE * a.length;
    let best: number | null = null;
    for (const way of [1, -1]) {
      let shut = t0;
      for (let k = 1; k <= 12; k++) {
        const t = way * reachT * (k / 12) + t0 * (1 - k / 12);
        if (!free(t)) {
          shut = t;
          continue;
        }
        let open = t;
        for (let n = 0; n < 24; n++) {
          const half = (shut + open) / 2;
          if (free(half)) open = half;
          else shut = half;
        }
        if (best == null || Math.abs(open - t0) < Math.abs(best - t0)) best = open;
        break;
      }
    }
    return best;
  };
  const stand = (k: number, i: number, side: number, off: number, w: Lines, t: number) => {
    const at = placeBy(arms[i], t, side, off, w);
    const [w0, key] = [words[k], `${i}/${side}`];
    const before = far.get(key)?.lines ?? 0;
    standing.push(boxOf({ ...at, halfW: w.halfW, halfH: w.halfH }));
    far.set(key, { out: off + 2 * reach(arms[i], w), lines: before + w.breaks.length + 1 });
    if (w.breaks.length || Math.hypot(at.x - w0.x, at.y - w0.y) > 1e-9 * (1 + Math.hypot(at.x, at.y))) out[k] = { ...w, ...at, by: `${i}/${arms.length}/${side}/${before}` };
  };
  /** The words `k` laid by arm `i`, in as few lines as `near` leaves room for: whether they are. */
  const laid = (k: number, i: number, side: number, off: number, t0: number, near: readonly Ink[]): boolean => {
    for (const w of settings(words[k], widest(i, t0, by[k] === i))) {
      const t = along0(i, side, off, w, t0, [...lines.filter((_, j) => j !== i), ...standing, ...near]);
      if (t == null) continue;
      stand(k, i, side, off, w, t);
      return true;
    }
    return false;
  };
  /**
   * The words `k` laid by arm `i`, too short for them between its other arms, on past its own free end - the arrow's tail or point -
   * in the lines that reach least far along it, as near its middle as they are clear, some of them by it still: whether they are.
   */
  const pastEnd = (k: number, i: number, side: number, off: number, t0: number): boolean => {
    const a = arms[i];
    const ways = [...(i === 0 ? [-1] : []), ...(i === arms.length - 1 ? [1] : [])];
    const far = (w: Half) => Math.abs(a.u.x) * w.halfW + Math.abs(a.u.y) * w.halfH;
    const w = [...settings(words[k], widest(i, t0, true))].reduce((p, q) => (far(q) < far(p) - 1e-9 ? q : p));
    const near = [...lines.filter((_, j) => j !== i), ...standing, ...ink()];
    const free = (t: number) => {
      const at = { ...placeBy(a, t, side, off, w), halfW: w.halfW, halfH: w.halfH };
      return !near.some((l) => meets(at, l, clear, clear / 2));
    };
    for (const way of ways) {
      let [shut, open] = [t0, way * (a.length / 2 + far(w))];
      if (!free(open)) continue;
      for (let n = 0; n < 40; n++) {
        const half = (shut + open) / 2;
        if (free(half)) open = half;
        else shut = half;
      }
      stand(k, i, side, off, w, open);
      return true;
    }
    return false;
  };
  const by = words.map((w) => armBy(arms, w, clear));
  words.forEach((w, k) => {
    if (by[k] == null && !lines.some((l) => meets(w, l, clear / 2, clear / 2))) standing.push(boxOf(w));
  });
  /** Those with no room by the arm they are by, or through which the line runs. */
  const loose: number[] = words.flatMap((w, k) => (by[k] == null && lines.some((l) => meets(w, l, clear / 2, clear / 2)) ? [k] : []));
  // (by each arm, the nearest it first: those beyond them out by as much as they came to reach further)
  arms.forEach((a, i) => {
    for (const side of [1, -1]) {
      let further = 0;
      const here = words.map((w, k) => ({ w, k, off: side * across(a, w) - reach(a, w) })).filter(({ k, off }) => by[k] === i && off > 0);
      for (const { w, k, off } of here.sort((p, q) => p.off - q.off)) {
        const t0 = along(a, w);
        // (no wider than the arm: whatever stands beside them, as over a straight arrow)
        const near = 2 * w.halfW <= covers(a, t0) ? [] : ink();
        if (!laid(k, i, side, off + further, t0, near) && !pastEnd(k, i, side, off + further, t0)) {
          loose.push(k);
          continue;
        }
        further += 2 * (reach(a, out[k] ?? w) - reach(a, w));
      }
    }
  });
  const beyond = (i: number, side: number) => {
    const there = far.get(`${i}/${side}`);
    return there ? there.out + between : clear;
  };
  for (const k of loose) {
    const at = nearest(arms, words[k], clear);
    const home = by[k];
    const side = home == null ? at.side : across(arms[home], words[k]) < 0 ? -1 : 1;
    const first = home == null ? at.arms : [home];
    const order = [...first, ...arms.map((_, i) => i).filter((i) => !first.includes(i)).sort((p, q) => arms[q].length - arms[p].length)].filter((i) => arms[i].length > 1e-9);
    const places = [side, -side].flatMap((s) => order.map((i) => [i, s] as const));
    if (places.some(([i, s]) => laid(k, i, s, beyond(i, s), 0, ink()))) continue;
    // (no room by any for what stands beside it: clear of the arrow, no wider than the arm where they can be)
    const own = places.some(([i, s]) => {
      const free = [...settings(words[k], widest(i, 0, home === i))].flatMap((w) => {
        const t = along0(i, s, beyond(i, s), w, 0, [...lines.filter((_, j) => j !== i), ...standing]);
        return t == null ? [] : [{ w, t }];
      });
      const one = free.find(({ w }) => 2 * w.halfW <= covers(arms[i], 0)) ?? free[free.length - 1];
      if (one) stand(k, i, s, beyond(i, s), one.w, one.t);
      return !!one;
    });
    if (own) continue;
    // (nor clear of it by any arm: out from the one they belong to until they are)
    const [i, s] = places[0];
    const w = words[k].inLines(most);
    const free = (off: number) => !lines.some((l) => meets({ ...placeBy(arms[i], 0, s, off, w), halfW: w.halfW, halfH: w.halfH }, l, clear / 2, clear / 2));
    let [shut, open] = [beyond(i, s), beyond(i, s)];
    while (!free(open)) [shut, open] = [open, open + clear];
    for (let n = 0; n < 24 && open > shut; n++) {
      const half = (shut + open) / 2;
      if (free(half)) open = half;
      else shut = half;
    }
    stand(k, i, s, open, w, 0);
  }
  return out;
}
