/**
 * What of the page is there while a talk goes from one step to the next (docs/PRESENTING.md, *Steps*): the page with some of its
 * things not there (`Away`), or, as it goes over from one of these to another, a mix of a few of them, each as much of the picture as
 * its share - so that whatever lies over whatever, a thing coming is as strong as its share of the pictures it is in, and nothing else
 * changes. Pure: times in ms, on a clock of the caller's.
 */
import { easeInOut } from "./zoomPath";
import { clicksOf, thingsNamed, timesOf } from "./slideSteps";
import type { SlideStep, Thing } from "../store/types";

/** The things not there, by their keys (./slideSteps `thingKeys`), in order. */
export type Away = readonly string[];
/** The page as a mix of what it is with these things not there: shares that add up to 1. */
export type Mix = readonly { away: Away; share: number }[];

/** A part of a going over: to `away`, from `from` to `to`, in ms from its beginning. */
type Leg = { away: Away; from: number; to: number };

/** The page at rest (no legs), or going over leg by leg from what it was, still under way itself. */
export type Motion = {
  /** What it goes over from: at rest, what it is. */
  under: Motion | Away;
  /** When it was first seen; none yet. */
  start: number | null;
  legs: readonly Leg[];
  /** Whether it is the steps' of a click, which another click ends. */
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

/** Going over to `away` from what `m` is by then, in `ms`. */
export const goOver = (m: Motion, away: Away, ms: number): Motion => ({ under: m, start: null, legs: [{ away, from: 0, to: ms }], steps: false });

/**
 * The steps of a slide's click `click`, from what `m` is by then: each thing's last step in it is what it does; `before` and `after`,
 * what is not there before the click and after it. Going over at once where the click changes nothing.
 */
export function stepping(m: Motion, steps: readonly SlideStep[], click: number, before: Away, after: Away, keyOf: (t: Thing) => string): Motion {
  const clicks = clicksOf(steps);
  const times = timesOf(steps);
  const mine = steps.map((s, i) => ({ s, i, ...times[i] })).filter(({ i }) => clicks[i] === click);
  const lastOf = new Map(mine.flatMap(({ s, i }) => thingsNamed(s).map((t) => [keyOf(t), i] as const)));
  // (in the order they are done: those beginning together, the shorter first)
  const done = [...mine].sort((a, b) => a.to - b.to || a.i - b.i);
  const away = new Set(before);
  const legs: Leg[] = [];
  for (const { s, i, from, to } of done) {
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
  return { under: m, start: null, legs, steps: true };
}

const under = (m: Motion): Motion | null => (Array.isArray(m.under) ? null : (m.under as Motion));

/** What it comes to. */
export const comesTo = (m: Motion): Away => m.legs[m.legs.length - 1]?.away ?? (m.under as Away);

/** Whether it is done by `now`. */
export const isDone = (m: Motion, now: number): boolean => !m.legs.length || (m.start !== null && now - m.start >= Math.max(...m.legs.map((l) => l.to)));

/** Whether a click ends it rather than going on: the steps of a click, not done. */
export const isStepping = (m: Motion, now: number): boolean => m.steps && !isDone(m, now);

/** The motion seen at `now`: begun then, if it was not; at rest, once done - and what is under it so too. */
export function seenAt(m: Motion, now: number): Motion {
  if (isDone(m, now)) return m.legs.length ? atRest(comesTo(m)) : m;
  const below = under(m);
  const seen = below && seenAt(below, now);
  return m.start !== null && seen === below ? m : { ...m, start: m.start ?? now, under: seen ?? m.under };
}

/** The page at `now`: the shares of what it is a mix of, the largest part of the way first. */
export function mixAt(m: Motion, now: number): Mix {
  if (!m.legs.length) return [{ away: m.under as Away, share: 1 }];
  const t = m.start === null ? 0 : now - m.start;
  const done = m.legs.map((l) => easeInOut((t - l.from) / Math.max(1, l.to - l.from)));
  const below = under(m);
  const was: Mix = below ? mixAt(below, now) : [{ away: m.under as Away, share: 1 }];
  const all = [...was.map((x) => ({ away: x.away, share: x.share * (1 - done[0]) })), ...m.legs.map((l, i) => ({ away: l.away, share: Math.max(0, done[i] - (done[i + 1] ?? 0)) }))];
  const out: { away: Away; share: number }[] = [];
  for (const x of all) {
    const same = out.find((o) => sameAway(o.away, x.away));
    if (same) same.share += x.share;
    else out.push({ ...x });
  }
  const seen = out.filter((x) => x.share >= NONE);
  const sum = seen.reduce((s, x) => s + x.share, 0);
  return seen.map((x) => ({ away: x.away, share: x.share / sum }));
}
