/**
 * What of the page is there while a talk goes from one step to the next (docs/PRESENTING.md, *Steps*): the page with some of its
 * things not there (`Away`), or, as it goes over from one of these to another, a mix of a few of them, each as much of the picture as
 * its share - so that whatever lies over whatever, a thing coming is as strong as its share of the pictures it is in, and nothing else
 * changes. A structure becoming another (`Turning`) is in none of them while it is on its way: it is drawn over them (./TalkMorphs). Pure: times in ms, on a clock of the caller's.
 */
import { easeInOut } from "./zoomPath";
import { clicksOf, thingsNamed, timesOf } from "./slideSteps";
import type { SlideStep, Thing } from "../store/types";

/** The things not there, by their keys (./slideSteps `thingKeys`), in order. */
export type Away = readonly string[];
/** The page as it was seen at a moment, kept as a picture of it (./pageMix `keep`): what a slide that comes by a fade comes over. Each its own. */
export type Kept = { readonly kept: "page" };
/** The page as a mix of what it is with these things not there - and of a picture `kept` of it, where there is one: shares that add up to 1. */
export type Mix = readonly { away: Away; share: number; kept?: Kept }[];

/** A part of a going over: to `away`, from `from` to `to`, in ms from its beginning. */
type Leg = { away: Away; from: number; to: number };

/**
 * One thing on its way to being another, each by its key (./slideSteps `thingKeys`), in ms from its motion's beginning: from `was` of
 * the way to `is`, 0 being the first and 1 the second - so a step taken back goes the way back, from wherever it was.
 */
export type Turning = { a: string; b: string; from: number; to: number; was: number; is: number };
/** One on its way at a moment: how far it is, and how strong it is drawn. */
export type Turned = { a: string; b: string; at: number; much: number };

/** The page at rest (no legs), or going over leg by leg from what it was, still under way itself. */
export type Motion = {
  /** What it goes over from: at rest, what it is. */
  under: Motion | Away | Kept;
  /** When it was first seen; none yet. */
  start: number | null;
  legs: readonly Leg[];
  /** What becomes something else meanwhile. */
  turns?: readonly Turning[];
  /** Whether it is a click's own - its steps, or a slide coming by a fade -, which another click ends. */
  steps: boolean;
};

/** Going back, to another slide, and as a talk begins, in ms: a click's own steps take their own. */
export const GO_OVER_MS = 250;
/** A click in the middle of a step's motion: how long the rest takes, in ms. */
export const HURRY_MS = 100;
/** The page whole again as a talk ends, in ms: as long as the black about the slide takes to go. */
export const END_MS = 220;

/** A share too small to be seen: half a step of a colour on the screen. */
const NONE = 1 / 512;

export const sameAway = (a: Away, b: Away): boolean => a.length === b.length && a.every((k, i) => k === b[i]);

export const atRest = (away: Away): Motion => ({ under: away, start: null, legs: [], steps: false });

/** A slide coming by a fade, in `ms`: the page with `away` not there, over the picture `kept` of what was seen before. */
export const fadingIn = (kept: Kept, away: Away, ms: number, turns: readonly Turning[] = []): Motion => ({ under: kept, start: null, legs: [{ away, from: 0, to: ms }], steps: true, ...turning(turns) });

/** Going over to `away` from what `m` is by then, in `ms`; `turns`, what becomes something else meanwhile. */
export const goOver = (m: Motion, away: Away, ms: number, turns: readonly Turning[] = []): Motion => ({ under: m, start: null, legs: [{ away, from: 0, to: ms }], steps: false, ...turning(turns) });

const turning = (turns: readonly Turning[]): Pick<Motion, "turns"> => (turns.length ? { turns } : {});

/** `pairs` each becoming its second (`is` 1) or its first again (0) in `ms`: from wherever `m` has it at `now`, where it is on its way there. */
export function turnsTo(m: Motion, now: number, pairs: readonly Pick<Turning, "a" | "b" | "is">[], ms: number): Turning[] {
  const on = turnedAt(m, now);
  return pairs.map((p) => ({ a: p.a, b: p.b, from: 0, to: ms, was: on.find((x) => x.a === p.a && x.b === p.b)?.at ?? 1 - p.is, is: p.is }));
}

/** What `m` has on its way at `now`, each going on to where it was going - or, one of the two not in `away` and the other in it, to that one. */
export function goingOn(m: Motion, now: number, away: Away): Pick<Turning, "a" | "b" | "is">[] {
  const to = (x: Turned): number | null => {
    const [a, b] = [away.includes(x.a), away.includes(x.b)];
    if (a !== b) return a ? 1 : 0;
    return a ? null : (goal(m, x) ?? null);
  };
  return turnedAt(m, now).flatMap((x) => {
    const is = to(x);
    return is === null ? [] : [{ a: x.a, b: x.b, is }];
  });
}
const goal = (m: Motion, x: Pick<Turned, "a" | "b">): number | undefined => m.turns?.find((t) => t.a === x.a && t.b === x.b)?.is ?? ("legs" in m.under ? goal(m.under, x) : undefined);

/**
 * The steps of a slide's click `click`, from what `m` is by then: each thing's last step in it is what it does; `before` and `after`,
 * what is not there before the click and after it; `turns`, whether one thing can be drawn on its way to being another - else the one
 * fades as the other comes. Going over at once where the click changes nothing.
 */
export function stepping(m: Motion, steps: readonly SlideStep[], click: number, before: Away, after: Away, keyOf: (t: Thing) => string, turns: (a: string, b: string) => boolean = () => false): Motion {
  const clicks = clicksOf(steps);
  const times = timesOf(steps);
  const mine = steps.map((s, i) => ({ s, i, ...times[i] })).filter(({ i }) => clicks[i] === click);
  const lastOf = new Map(mine.flatMap(({ s, i }) => thingsNamed(s).map((t) => [keyOf(t), i] as const)));
  // (in the order they are done: those beginning together, the shorter first)
  const done = [...mine].sort((a, b) => a.to - b.to || a.i - b.i);
  const away = new Set(before);
  const legs: Leg[] = [];
  const turned: Turning[] = [];
  for (const { s, i, from, to } of done) {
    if (s.into !== undefined) {
      const [a, b] = [keyOf(s.things[0]), keyOf(s.into)];
      // (each named once in the click: what else is done to it then is a fade's to show)
      if (!away.has(a) && away.has(b) && [a, b].every((k) => mine.filter((x) => thingsNamed(x.s).some((t) => keyOf(t) === k)).length === 1) && turns(a, b)) turned.push({ a, b, from: from * 1000, to: to * 1000, was: 0, is: 1 });
    }
    for (const t of thingsNamed(s)) {
      const key = keyOf(t);
      if (lastOf.get(key) !== i) continue;
      if (s.motion === "in" || t === s.into) away.delete(key);
      else away.add(key);
    }
    legs.push({ away: [...away].sort(), from: from * 1000, to: to * 1000 });
  }
  if (!legs.length) return goOver(m, after, GO_OVER_MS);
  legs[legs.length - 1].away = after;
  return { under: m, start: null, legs, steps: true, ...turning(turned) };
}

const under = (m: Motion): Motion | null => ("legs" in m.under ? m.under : null);

/** The picture of the page it comes over, still seen; none, of one that has none. */
export const keptOf = (m: Motion): Kept | null => ("legs" in m.under ? keptOf(m.under) : "kept" in m.under ? m.under : null);

/** What it comes to. */
export const comesTo = (m: Motion): Away => m.legs[m.legs.length - 1]?.away ?? (m.under as Away);

/** Whether it is done by `now`. */
export const isDone = (m: Motion, now: number): boolean => !m.legs.length || (m.start !== null && now - m.start >= Math.max(...m.legs.map((l) => l.to), ...(m.turns ?? []).map((t) => t.to)));

/** Whether a click ends it rather than going on: a click's own, not done. */
export const isStepping = (m: Motion, now: number): boolean => m.steps && !isDone(m, now);

/** The motion seen at `now`: begun then, if it was not; at rest, once done - and what is under it so too. */
export function seenAt(m: Motion, now: number): Motion {
  if (isDone(m, now)) return m.legs.length ? atRest(comesTo(m)) : m;
  const below = under(m);
  const seen = below && seenAt(below, now);
  return m.start !== null && seen === below ? m : { ...m, start: m.start ?? now, under: seen ?? m.under };
}

/** How far each leg of a motion is at `now`. */
const legsDone = (m: Motion, now: number): number[] => m.legs.map((l) => easeInOut(((m.start === null ? 0 : now - m.start) - l.from) / Math.max(1, l.to - l.from)));

/** The motion's own things on their way at `now`. */
const itsTurning = (m: Motion, now: number): readonly Turning[] => {
  const t = m.start === null ? 0 : now - m.start;
  return (m.turns ?? []).filter((x) => t >= x.from && t < x.to);
};

/**
 * Each thing on its way to being another at `now`: how far, evenly in time, and how strong it is drawn - whole, or as much as what is
 * still seen of a motion the page goes over from.
 */
export function turnedAt(m: Motion, now: number): Turned[] {
  if (!m.legs.length) return [];
  const t = m.start === null ? 0 : now - m.start;
  const own = itsTurning(m, now).map((x) => ({ a: x.a, b: x.b, at: x.was + ((x.is - x.was) * (t - x.from)) / Math.max(1, x.to - x.from), much: 1 }));
  const below = under(m);
  const left = 1 - legsDone(m, now)[0];
  const others = below && left >= NONE ? turnedAt(below, now).filter((x) => !own.some((o) => o.a === x.a && o.b === x.b)) : [];
  return [...own, ...others.map((x) => ({ ...x, much: x.much * left }))];
}

/** The page at `now`: the shares of what it is a mix of, the largest part of the way first. */
export function mixAt(m: Motion, now: number): Mix {
  if (!m.legs.length) return [{ away: m.under as Away, share: 1 }];
  const done = legsDone(m, now);
  const below = under(m);
  const was: Mix = below ? mixAt(below, now) : "kept" in m.under ? [{ away: [], share: 1, kept: m.under }] : [{ away: m.under as Away, share: 1 }];
  const all: Mix = [...was.map((x) => ({ ...x, share: x.share * (1 - done[0]) })), ...m.legs.map((l, i) => ({ away: l.away, share: Math.max(0, done[i] - (done[i + 1] ?? 0)) }))];
  const out: { away: Away; share: number; kept?: Kept }[] = [];
  // (what is on its way is drawn over the page, and is in no picture of it)
  const over = itsTurning(m, now).flatMap((x) => [x.a, x.b]);
  const without = (away: Away): Away => (over.every((k) => away.includes(k)) ? away : [...new Set([...away, ...over])].sort());
  for (const part of all) {
    const x = over.length && !part.kept ? { ...part, away: without(part.away) } : part;
    const same = out.find((o) => o.kept === x.kept && sameAway(o.away, x.away));
    if (same) same.share += x.share;
    else out.push({ ...x });
  }
  const seen = out.filter((x) => x.share >= NONE);
  const sum = seen.reduce((s, x) => s + x.share, 0);
  return seen.map((x) => ({ ...x, share: x.share / sum }));
}

/** The page round what is on its way, as what stands on that needs it (components/RelationsOnWay): all that is on its way then; and how much of a thing is there that is while none of `keys` is away. */
export type Round = { on: readonly Pick<Turned, "a" | "b">[]; there: (keys: readonly string[]) => number };

/** The page round what is on its way at `now`: a thing as much there as the pictures it is in have of the page - but for one kept of it, which stands for what comes over it. */
export function roundAt(m: Motion, now: number): Round {
  const pictures = mixAt(m, now).filter((x) => !x.kept);
  const of = pictures.length ? pictures : [{ away: comesTo(m), share: 1 }];
  const all = of.reduce((s, x) => s + x.share, 0);
  return { on: turnedAt(m, now), there: (keys) => of.reduce((s, x) => (keys.some((k) => x.away.includes(k)) ? s : s + x.share), 0) / all };
}
