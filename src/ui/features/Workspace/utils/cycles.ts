/**
 * Catalytic cycles as the page has them (lib/chem/cycle): what lies on
 * each - its structures, each with its labels, and its words - measured as
 * the canvas draws them, the arrows each is drawn with, what moves with a
 * cycle, and where a thing let go near a cycle's line is put on it.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { wordsSet } from "../../../../lib/chem/captions";
import { branchWordsAt, sameBranch, cycleArrows, cycleMembers, cycleStretches, endKey, ontoCycle, type Cycle, type CycleArrow, type CycleBox, type CycleBranch, type CycleInk, type CycleMember, type CycleMotion } from "../../../../lib/chem/cycle";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { styleOf } from "../../../../lib/chem/style";
import { DURATION, follow, TAU } from "../../../theme/motion";
import type { EditorStore } from "../store";
import { editorLayoutOptions } from "../layoutOptions";
import { labelBoxes, labelledPart } from "./freePlace";
import type { Caption, CaptionBranch, Model } from "../store/types";
import { structuresOf } from "../workflow/entries";

/** What may lie on a cycle: a structure, by its atoms, or words, by their id - the box round it, and what is drawn of it (`ink`), for the circle to stop short of. */
export type CycleThing = { atoms?: number[]; caption?: number; branch?: Caption["branch"]; box: CycleBox; ink?: CycleInk };

/**
 * Where a cycle was last pointed at on its line, round it (radians): where an
 * arrow coming in or going out is put from its menu.
 */
export const cyclePointed: { id: number | null; angle: number } = { id: null, angle: 0 };

/** How near round the circle an arrow coming in or going out is to where a cycle's menu was asked for, to be the arrow there: a few degrees (radians). */
const ARROW_NEAR = (12 * Math.PI) / 180;

/**
 * The arrows coming in or going out near an angle round a cycle (radians) -
 * where its menu was asked for (`ARROW_NEAR`): the first there, by its place
 * among them (-1, none), the one *Remove this arrow* takes away; and whether
 * one coming in, and one going out, is there - no second of that way is put
 * there.
 */
export function arrowsNear(branches: readonly CycleBranch[], at: number): { index: number; in: boolean; out: boolean } {
  const here = (b: CycleBranch) => Math.abs(Math.atan2(Math.sin(b.at - at), Math.cos(b.at - at))) < ARROW_NEAR;
  return { index: branches.findIndex(here), in: branches.some((b) => b.way === "in" && here(b)), out: branches.some((b) => b.way === "out" && here(b)) };
}

/** How near a cycle's line a thing let go is put on it, in bonds. */
const SNAP = 1.0;
/** How near words are put down, by hand, to where an arrow coming in or going out sets words of their size (`branchWordsAt`), their middle, to be its words, in bonds: a nudge keeps them its own, words taken well away are free. */
const LABEL_NEAR = 0.8;
/** How near a cycle's line anything is measured, in bonds: what lies further can be on no cycle, nor be put on one, nor be the words by its arrows. */
const NEAR = 3;

/** Whether a box comes within `reach` of a cycle's line. */
function nearLine(c: Cycle, b: CycleBox, reach: number): boolean {
  const dx = Math.max(b.x0 - c.x, 0, c.x - b.x1);
  const dy = Math.max(b.y0 - c.y, 0, c.y - b.y1);
  const far = Math.hypot(Math.max(Math.abs(b.x0 - c.x), Math.abs(b.x1 - c.x)), Math.max(Math.abs(b.y0 - c.y), Math.abs(b.y1 - c.y)));
  return Math.hypot(dx, dy) - reach <= c.r && c.r <= far + reach;
}

/**
 * The structures and words on the page, each with the box round it as it is
 * drawn: a structure's atoms and its labels' letters as far as they reach -
 * HO, B(OH)2 - and words as they are set. With `near`, only those that come
 * within a few bonds of one of those cycles' lines: the rest can be on none.
 */
export function cycleThings(model: Pick<Model, "atoms" | "bonds">, captions: readonly Caption[], style: DrawingStyle, near?: readonly Cycle[]): CycleThing[] {
  if (near && !near.length) return [];
  const opts = editorLayoutOptions(style);
  const reach = NEAR * NOMINAL_BOND_LENGTH;
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const out: CycleThing[] = [];
  for (const ids of structuresOf(model as Model, true)) {
    let box: CycleBox | null = null;
    const take = (b: CycleBox) => (box = box ? { x0: Math.min(box.x0, b.x0), y0: Math.min(box.y0, b.y0), x1: Math.max(box.x1, b.x1), y1: Math.max(box.y1, b.y1) } : b);
    for (const id of ids) {
      const a = at.get(id);
      if (a) take({ x0: a.x, y0: a.y, x1: a.x, y1: a.y });
    }
    if (!box || (near && !near.some((c) => nearLine(c, box!, reach)))) continue;
    // (its labels' letters, as the drawing sets them)
    const these = new Set(ids);
    const part = { atoms: ids.flatMap((id) => (at.has(id) ? [at.get(id)!] : [])), bonds: model.bonds.filter((b) => these.has(b.a) && these.has(b.b)) };
    const letters = labelBoxes(labelledPart(part as Model), style);
    for (const b of letters) take(b);
    // (its bonds as drawn: each line as wide as it is drawn - a double bond's two, a wedge's broad end, a wave's swing)
    const line = opts.lineWidthPx / 2;
    const lines = part.bonds.flatMap((b) => {
      const a1 = at.get(b.a);
      const a2 = at.get(b.b);
      if (!a1 || !a2) return [];
      const half =
        b.order === 3 ? (isQuadruple(b) ? 1.5 : 1) * opts.tripleOffsetPx + line
        : b.order === 2 ? opts.doubleOffsetPx + line
        : b.stereo === "wavy" ? opts.wavyAmpPx + line
        : b.stereo === "up" || b.stereo === "down" || (b.display && b.display !== "plain" && b.display !== "dashed") ? opts.wedgeWidthPx / 2
        : line;
      return [{ a: { x: a1.x, y: a1.y }, b: { x: a2.x, y: a2.y }, half }];
    });
    // (an atom alone, with no letters: its point)
    const points = part.bonds.length || letters.length ? [] : part.atoms.map((a) => ({ x0: a.x - line, y0: a.y - line, x1: a.x + line, y1: a.y + line }));
    out.push({ atoms: ids, box, ink: { lines, boxes: [...letters, ...points] } });
  }
  const set = labelSetOf(opts);
  for (const c of captions) {
    const w = wordsSet(c, opts, set);
    const box = { x0: c.x - w.halfW, y0: c.y - w.halfH, x1: c.x + w.halfW, y1: c.y + w.halfH };
    // (the words of one of those cycles' arrows, however far they reach)
    if (near && !near.some((cy) => nearLine(cy, box, reach) || c.branch?.cycle === cy.id)) continue;
    out.push({ caption: c.id, ...(c.branch ? { branch: c.branch } : {}), box, ink: { lines: [], boxes: [box] } });
  }
  return out;
}

/** A cycle's gaps set by hand, kept for what they were of where that is numbered anew - pasted: `atom` and `words` say each one's new number. */
export function endsRenamed<C extends Pick<Cycle, "ends">>(c: C, atom: (id: number) => number | undefined, words: (id: number) => number | undefined): C {
  if (!c.ends) return c;
  const ends = Object.entries(c.ends).flatMap(([k, v]) => {
    const m = /^([ac])(\d+):(lo|hi)$/.exec(k);
    const id = m ? (m[1] === "a" ? atom : words)(Number(m[2])) : undefined;
    return id == null ? [] : [[`${m![1]}${id}:${m![3]}`, v] as const];
  });
  const { ends: _, ...rest } = c;
  return (ends.length ? { ...rest, ends: Object.fromEntries(ends) } : rest) as C;
}

/**
 * The ends of a cycle's arrows at an angle round it (radians) - where its
 * menu was asked for: on a stretch between two things, that arrow's two
 * ends; in the break round one thing, the end on the side nearer it - each
 * by its `endKey`. None, with nothing on it.
 */
export function endsAt(c: Cycle, things: readonly CycleThing[], angle: number): string[] {
  const on = membersOn(c, things).sort((p, q) => p.angle - q.angle);
  const round = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  for (let i = 0; i < on.length; i++) {
    const m = on[i];
    const key = (side: "lo" | "hi") => endKey(thingKey(things[m.index]), side);
    // (in the break round it: the nearer side's end)
    const off = Math.atan2(Math.sin(angle - m.angle), Math.cos(angle - m.angle));
    if (off >= -m.lo && off <= m.hi) return [key(off >= 0 ? "hi" : "lo")];
  }
  for (let i = 0; i < on.length; i++) {
    const m = on[i];
    const n = on[(i + 1) % on.length];
    // (the stretch from its anticlockwise side round to the next one's clockwise side)
    const from = m.angle + m.hi;
    const span = on.length === 1 ? 2 * Math.PI - m.lo - m.hi : round(n.angle - n.lo - from);
    if (round(angle - from) <= span) return [endKey(thingKey(things[m.index]), "hi"), endKey(thingKey(things[n.index]), "lo")];
  }
  return [];
}

/** A step of a cycle: the structures an arrow on its circle leads from, and those it leads to, each by its atoms' ids. */
export type CycleStep = { before: number[][]; after: number[][] };

/**
 * The step an arrow of a cycle is (docs/ATOM-MAPPING.md, *On a catalytic
 * cycle*), of `things`, at an angle round it (radians) - where its menu was
 * asked for: the arrow that runs there; in the break round one thing, the
 * one whose end is on the side nearer it. On the circle, the way the cycle
 * goes, what stands before the arrow is its starting material and what
 * stands after it its product; things with no arrow drawn between them stand
 * on one side together. Null where the arrow has no structure on one side -
 * words only, or one thing alone on the circle, or nothing - or none is
 * drawn there. What stands beside the circle, at the ends of its arrows
 * coming in and going out too, is not on it: in no step.
 */
export function stepAt(c: Cycle, things: readonly CycleThing[], angle: number): CycleStep | null {
  const members = membersOn(c, things);
  const at = arrowAt(c, members, angle);
  return at < 0 ? null : stepsRead(c, things, members)[at];
}

/** Every step of a cycle, of `things` (`stepAt`), in the order it goes round. */
export function stepsOfCycle(c: Cycle, things: readonly CycleThing[]): CycleStep[] {
  return stepsRead(c, things, membersOn(c, things)).filter((s): s is CycleStep => !!s);
}

/** Which stretch of a cycle's circle (`cycleStretches`) is meant at an angle round it: the one that runs there, or, in the break round a thing, the one on the side nearer the angle. -1, with nothing on it. */
function arrowAt(c: Cycle, members: readonly CycleMember[], angle: number): number {
  const stretches = cycleStretches(c, members);
  const way = c.ccw ? 1 : -1;
  const round = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const off = (m: CycleMember) => Math.atan2(Math.sin(angle - m.angle), Math.cos(angle - m.angle));
  const within = members.filter((m) => off(m) >= -m.lo && off(m) <= m.hi).sort((p, q) => Math.abs(off(p)) - Math.abs(off(q)))[0];
  if (within) return stretches.findIndex((s) => (off(within) * way >= 0 ? s.from : s.to) === within.index);
  return stretches.findIndex((s) => round((angle - s.start) * way) <= s.sweep);
}

/** Each stretch of a cycle's circle as the step it is, or null where it is none (`stepAt`). */
function stepsRead(c: Cycle, things: readonly CycleThing[], members: readonly CycleMember[]): (CycleStep | null)[] {
  const stretches = cycleStretches(c, members);
  const n = stretches.length;
  return stretches.map((s, k) => {
    if (!s.drawn) return null;
    // (what stands together with the thing at each end: on past it for as long as no arrow is drawn between)
    const before = [s.from];
    for (let i = 1; i < n && !stretches[(k - i + n) % n].drawn; i++) before.push(stretches[(k - i + n) % n].from);
    const after = [s.to];
    for (let i = 1; i < n && !stretches[(k + i) % n].drawn; i++) after.push(stretches[(k + i) % n].to);
    // (round to where it began: from a thing to itself)
    if (before.some((i) => after.includes(i))) return null;
    const drawn = (of: number[]) => of.flatMap((i) => (things[i].atoms ? [things[i].atoms!] : []));
    const step = { before: drawn(before), after: drawn(after) };
    return step.before.length && step.after.length ? step : null;
  });
}

/** What is on a cycle, of `things`: each by its box's middle, the circle cut short of its ink - by the cycle's gap, or an end's set by hand. */
export function membersOn(c: Cycle, things: readonly CycleThing[]): CycleMember[] {
  const ends = c.ends ?? {};
  const gaps = things.map((t) => {
    const k = thingKey(t);
    const lo = ends[endKey(k, "lo")];
    const hi = ends[endKey(k, "hi")];
    return lo == null && hi == null ? undefined : { ...(lo != null ? { lo } : {}), ...(hi != null ? { hi } : {}) };
  });
  return cycleMembers(c, things.map((t) => t.box), NOMINAL_BOND_LENGTH, things.map((t) => t.ink), gaps);
}

/** The arrows the cycles are drawn with, what is on each measured from `things`. */
export function arrowsOfCycles(cycles: readonly Cycle[], things: readonly CycleThing[]): CycleArrow[] {
  const boxes = things.map((t) => t.box);
  return cycles.flatMap((c) => cycleArrows(c, boxes, NOMINAL_BOND_LENGTH, membersOn(c, things)));
}

/**
 * The words of each arrow coming in or going out of a cycle, of `things`,
 * in the order of its arrows: those that say they are its words (`branch`,
 * set as they are written at it), wherever they stand and however long
 * they are - none, where none say so.
 */
export function wordsOfBranches(c: Cycle, things: readonly CycleThing[]): (number | null)[] {
  return (c.branches ?? []).map((b) => branchWords(c, b, things));
}

/** The cycle and its arrow words are the words of: none, for words of no arrow there. */
function branchOf(cycles: readonly Cycle[], w: Pick<Caption, "branch">): { c: Cycle; b: CycleBranch } | null {
  const c = w.branch && cycles.find((x) => x.id === w.branch!.cycle);
  const b = c && c.branches?.find((x) => sameBranch(x, w.branch!));
  return c && b ? { c, b } : null;
}

/**
 * Words of a cycle's arrow opened to be written: where they stand as they
 * grow or shrink, as large as `half` - set on from the arrow's end as the
 * rule sets words of their size, their side facing it kept the gap clear
 * of it, any move of theirs by hand kept. None, for words of no arrow.
 */
export function branchOpened(cycles: readonly Cycle[], w: Caption, style: DrawingStyle): ((half: { w: number; h: number }) => { x: number; y: number }) | null {
  const own = branchOf(cycles, w);
  if (!own) return null;
  const opts = editorLayoutOptions(style);
  const set = wordsSet(w, opts, labelSetOf(opts));
  const was = branchWordsAt(own.c, own.b, NOMINAL_BOND_LENGTH, { w: set.halfW, h: set.halfH });
  const by = { x: w.x - was.x, y: w.y - was.y };
  return (half) => {
    const m = branchWordsAt(own.c, own.b, NOMINAL_BOND_LENGTH, half);
    return { x: m.x + by.x, y: m.y + by.y };
  };
}

/**
 * Words put down by hand with their middle at `at`, as large as `half`:
 * the cycle's arrow they are the words of - their own still, put down near
 * where it sets them (`LABEL_NEAR`); or, free, one with no words of its
 * own that they are put down by - or none, taken well away from any.
 */
export function branchDropped(cycles: readonly Cycle[], captions: readonly Caption[], w: Caption, at: { x: number; y: number }, half: { w: number; h: number }): CaptionBranch | null {
  const near = (c: Cycle, b: CycleBranch) => {
    const m = branchWordsAt(c, b, NOMINAL_BOND_LENGTH, half);
    return Math.hypot(at.x - m.x, at.y - m.y);
  };
  const own = branchOf(cycles, w);
  if (own) return near(own.c, own.b) < LABEL_NEAR * NOMINAL_BOND_LENGTH ? w.branch! : null;
  let best: { d: number; to: CaptionBranch } | null = null;
  for (const c of cycles)
    for (const b of c.branches ?? []) {
      if (captions.some((x) => x.id !== w.id && x.branch?.cycle === c.id && sameBranch(x.branch, b))) continue;
      const d = near(c, b);
      if (d < LABEL_NEAR * NOMINAL_BOND_LENGTH && (!best || d < best.d)) best = { d, to: { cycle: c.id, at: b.at, way: b.way } };
    }
  return best?.to ?? null;
}

/**
 * Where the words of a cycle's arrow go, their middle at `at` and as large
 * as `half`, as the cycle changes from `was` to `now` - turned round, moved
 * or sized: where the rule sets words of their size by the arrow
 * (`branchWordsAt`), with any move of theirs by hand from there kept in the
 * arrow's own frame - out from the circle, and along it the way the arrow
 * runs - so that words nudged clear of the arrow stay as clear of it. A
 * turn mirrors the arrow across the line from the middle to where it joins
 * the circle, and so the nudge; sized or moved, the arrow only moves, and
 * the words with it.
 */
export function wordsFollowing(was: Cycle, now: Cycle, b: CycleBranch, half: { w: number; h: number }, at: { x: number; y: number }): { x: number; y: number } {
  const from = branchWordsAt(was, b, NOMINAL_BOND_LENGTH, half);
  const to = branchWordsAt(now, b, NOMINAL_BOND_LENGTH, half);
  const n = { x: Math.cos(b.at), y: Math.sin(b.at) };
  const way = (c: Cycle) => (c.ccw ? 1 : -1);
  const t0 = { x: -n.y * way(was), y: n.x * way(was) };
  const t1 = { x: -n.y * way(now), y: n.x * way(now) };
  const off = { x: at.x - from.x, y: at.y - from.y };
  const out = off.x * n.x + off.y * n.y;
  const along = off.x * t0.x + off.y * t0.y;
  return { x: to.x + out * n.x + along * t1.x, y: to.y + out * n.y + along * t1.y };
}

/** New words kept where they were typed, their middle at `at`, as large as `half`: the words of the arrow they were typed at (`given`, a new arrow's), or of an arrow with none whose place they stand at (`branchDropped`) - or of none. */
export function branchTyped(cycles: readonly Cycle[], captions: readonly Caption[], given: CaptionBranch | undefined, at: { x: number; y: number }, half: { w: number; h: number }): CaptionBranch | null {
  return given ?? branchDropped(cycles, captions, { id: -1, x: at.x, y: at.y, text: "" }, at, half);
}

/** The words of one of a cycle's arrows coming in or going out, of `things` (`wordsOfBranches`): none, where none are its own. */
export function branchWords(c: Cycle, b: CycleBranch, things: readonly CycleThing[]): number | null {
  return things.find((t) => t.caption != null && t.branch?.cycle === c.id && sameBranch(t.branch, b))?.caption ?? null;
}

/** What goes with a cycle as it is moved or sized: what is on its line, and the words at its arrows' far ends. */
export function carriedByCycle(c: Cycle, things: readonly CycleThing[]): { atoms: number[]; captions: number[] } {
  const on = new Set(membersOn(c, things).map((m) => m.index));
  const words = new Set(wordsOfBranches(c, things));
  const atoms: number[] = [];
  const captions: number[] = [];
  things.forEach((t, i) => {
    if (!on.has(i) && !(t.caption != null && words.has(t.caption))) return;
    if (t.atoms) atoms.push(...t.atoms);
    if (t.caption != null) captions.push(t.caption);
  });
  return { atoms, captions };
}

/** How far a thing let go with its box at `box` is moved to lie on the line of the cycle nearest it - none, where no cycle's line is near (`SNAP` bonds). */
export function snapToCycles(cycles: readonly Cycle[], box: CycleBox): { x: number; y: number } | null {
  const m = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  let best: { d: number; c: Cycle } | null = null;
  for (const c of cycles) {
    const d = Math.abs(Math.hypot(m.x - c.x, m.y - c.y) - c.r);
    if (d <= SNAP * NOMINAL_BOND_LENGTH && (!best || d < best.d)) best = { d, c };
  }
  if (!best) return null;
  const by = ontoCycle(best.c, box);
  return Math.hypot(by.x, by.y) > 1e-6 ? by : null;
}

/** Which thing on the page a thing is, from one measuring to the next: a structure by its first atom, words by their id. */
export function thingKey(t: CycleThing): string {
  return t.atoms ? `a${Math.min(...t.atoms)}` : `c${t.caption}`;
}

/**
 * What is on a cycle as it is drawn, following what is on it: the circle
 * opening round what comes on to its line and closing after what goes off
 * it, eased rather than at a jump. `take` is given what is on it now, each
 * with its `thingKey`; `step` moves on by `dt` seconds and says whether
 * anything is still on its way.
 */
export class CycleEase {
  private shown = new Map<string, CycleMember & { toLo: number; toHi: number }>();
  private last: readonly (CycleMember & { key: string })[] | null = null;

  take(now: readonly (CycleMember & { key: string })[]): void {
    if (now === this.last) return;
    // (as they are, the first time: a cycle opened is not drawn opening)
    const first = this.last === null;
    this.last = now;
    const on = new Set(now.map((m) => m.key));
    for (const m of now) {
      const was = this.shown.get(m.key);
      const from = (side: "lo" | "hi") => (was ? was[side] : first ? m[side] : 0);
      this.shown.set(m.key, { index: m.index, angle: m.angle, lo: from("lo"), hi: from("hi"), toLo: m.lo, toHi: m.hi });
    }
    for (const [k, s] of this.shown) if (!on.has(k)) this.shown.set(k, { ...s, toLo: 0, toHi: 0, passing: true });
  }

  step(dt: number): boolean {
    let moving = false;
    for (const [k, s] of this.shown) {
      if (Math.abs(s.lo - s.toLo) < 1e-4 && Math.abs(s.hi - s.toHi) < 1e-4) {
        s.lo = s.toLo;
        s.hi = s.toHi;
        if (s.passing) this.shown.delete(k);
        continue;
      }
      s.lo = follow(s.lo, s.toLo, dt, TAU.move);
      s.hi = follow(s.hi, s.toHi, dt, TAU.move);
      moving = true;
    }
    return moving;
  }

  members(): CycleMember[] {
    return [...this.shown.values()].map(({ index, angle, lo, hi, passing }) => ({ index, angle, lo, hi, ...(passing ? { passing } : {}) }));
  }
}

/** How long a cycle takes to turn round, in seconds: its heads travelling round, its arrows in and out and their words swinging across. */
export const TURN_S = DURATION.move * 1.5;

/** The way a turn goes, from 0 to 1: as gentle out of its start as into its end. */
export function turnEase(t: number): number {
  const u = Math.min(Math.max(t, 0), 1);
  return u * u * (3 - 2 * u);
}

const branchKey = (b: CycleBranch) => `${b.way}:${b.at.toFixed(5)}`;

/**
 * A cycle as it is drawn while it changes, following what it is: turned
 * round, its heads travel round to the other ends of its stretches; an
 * arrow coming in or going out put there grows, and one taken away goes -
 * eased, rather than at a jump. `take` is given the cycle as it is now;
 * `step` moves on by `dt` seconds and says whether anything is still on its
 * way; `motion` is what `cycleArrows` draws it with.
 */
export class CycleChange {
  private ccw: boolean | null = null;
  /** How far round its turn it is, in time, 0 to 1: 1, not turning. */
  private t = 1;
  private shown: { key: string; b: CycleBranch; grown: number; to: number }[] = [];
  private last: readonly CycleBranch[] | null = null;

  take(c: Cycle): void {
    const ccw = !!c.ccw;
    // (turned round again on the way: back from where it has got to)
    if (this.ccw !== null && ccw !== this.ccw) this.t = 1 - this.t;
    this.ccw = ccw;
    const now = c.branches ?? [];
    if (now === this.last) return;
    // (as they are, the first time: a cycle opened is not drawn growing)
    const first = this.last === null;
    this.last = now;
    const keys = new Set(now.map(branchKey));
    for (const s of this.shown) if (!keys.has(s.key)) s.to = 0;
    for (const b of now) {
      const s = this.shown.find((x) => x.key === branchKey(b));
      if (s) Object.assign(s, { b, to: 1 });
      else this.shown.push({ key: branchKey(b), b, grown: first ? 1 : 0, to: 1 });
    }
  }

  step(dt: number): boolean {
    let moving = false;
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / TURN_S);
      moving = true;
    }
    this.shown = this.shown.filter((s) => {
      if (Math.abs(s.grown - s.to) < 1e-3) {
        s.grown = s.to;
        return s.to > 0;
      }
      s.grown = follow(s.grown, s.to, dt, TAU.move);
      moving = true;
      return true;
    });
    return moving;
  }

  motion(): CycleMotion {
    return { ...(this.t < 1 ? { turn: turnEase(this.t) } : {}), branches: this.shown.map(({ b, grown }) => ({ b, grown })) };
  }
}

/** The turns of cycles on their way, by page and cycle: the words they carry, each from where it was to where it goes - and how to stop one. */
type Turning = { moves: { id: number; x: number; y: number; tx: number; ty: number }[]; stop: () => void };
const turnings = new WeakMap<EditorStore, Map<number, Turning>>();

/**
 * A cycle turned round, as one step: the way it goes, and the words of its
 * arrows coming in and going out carried across to where those arrows now
 * end, in time with the arrows swinging across (`TURN_S`, `turnEase`). Any
 * move of theirs by hand is kept as each arrow is: mirrored with it, across
 * the line from the cycle's middle to where it joins it - so that words
 * nudged clear of an arrow stay as clear of it turned. Turned back on the
 * way, they go back from where they have got to, to where they were.
 */
export function turnCycle(store: EditorStore, id: number, frame: (go: () => void) => void = (go) => void requestAnimationFrame(go)): void {
  const st = store.getState();
  const c = st.cycles.find((x) => x.id === id);
  if (!c) return;
  const turned: Cycle = { ...c, ccw: c.ccw ? undefined : true };
  const turning = turnings.get(store) ?? new Map<number, Turning>();
  turnings.set(store, turning);
  const before = turning.get(id);
  before?.stop();
  const now = (w: number) => st.captions.find((x) => x.id === w);
  const moves = before
    ? before.moves.flatMap((m) => {
        const w = now(m.id);
        return w ? [{ id: m.id, x: w.x, y: w.y, tx: m.x, ty: m.y }] : [];
      })
    : (() => {
        const things = cycleThings(st.model, st.captions, styleOf(st.docStyle), [c]);
        const own = wordsOfBranches(c, things);
        return (c.branches ?? []).flatMap((b, i) => {
          const words = now(own[i] ?? NaN);
          const box = things.find((t) => t.caption === own[i])?.box;
          if (!words || !box) return [];
          // (by the arrow turned, their move by hand mirrored with it)
          const to = wordsFollowing(c, turned, b, { w: (box.x1 - box.x0) / 2, h: (box.y1 - box.y0) / 2 }, words);
          return [{ id: words.id, x: words.x, y: words.y, tx: to.x, ty: to.y }];
        });
      })();
  const gesture = `turn-${performance.now()}`;
  const start = performance.now();
  let stopped = false;
  const self = { moves, stop: () => void (stopped = true) };
  turning.set(id, self);
  const go = () => {
    if (stopped) return;
    const t = Math.min((performance.now() - start) / (TURN_S * 1000), 1);
    const u = turnEase(t);
    store.getState().updateCycle(id, { ccw: !c.ccw }, gesture, moves.map((m) => ({ id: m.id, x: t >= 1 ? m.tx : m.x + (m.tx - m.x) * u, y: t >= 1 ? m.ty : m.y + (m.ty - m.y) * u })));
    if (t < 1) frame(go);
    else if (turning.get(id) === self) turning.delete(id);
  };
  go();
}
