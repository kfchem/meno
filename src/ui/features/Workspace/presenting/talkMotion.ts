/**
 * What of the page is there while a talk goes from one step to the next (docs/PRESENTING.md, *Steps*): the page with some of its
 * things not there (`Away`), or, as it goes over from one of these to another, a mix of a few of them, each as much of the picture as
 * its share - so that whatever lies over whatever, a thing coming is as strong as its share of the pictures it is in, and nothing else
 * changes. One thing becoming another (`Turning`) goes from the place of the one to the other's in all of them: drawn between the two
 * (./TalkMorphs), alike in each - or as the one in some and as the other in the rest, as large a share of them as it is far, so that the
 * one goes as the other comes and lies all the while over and under what it did. Pure: times in ms, on a clock of the caller's.
 */
import { easeInOut } from "./zoomPath";
import { clicksOf, thingsNamed, timesOf } from "./slideSteps";
import type { SlideStep, Thing } from "../store/types";
import type { Black } from "./stage";

/** The things not there, by their keys (./slideSteps `thingKeys`), in order. */
export type Away = readonly string[];
/** The page as it was seen at a moment, kept as a picture of it (./pageMix `keep`): what a slide that comes by a fade comes over. Each its own. */
export type Kept = { readonly kept: "page" };
/** The page still drawn as it was seen, though the view has gone from there: from where, how near, and what was black of it. */
export type Held = { readonly x: number; readonly y: number; readonly zoom: number; readonly black: Black | null };
/** A picture of the page: what of it is not there, how much of what is seen it is - and which things are on their way in it; where it is of the page as it was seen, the view `held`, or the picture `kept` of it. */
export type Part = { away: Away; share: number; kept?: Kept; held?: Held; turned?: readonly Turned[] };
/** The page as a mix of these: shares that add up to 1. */
export type Mix = readonly Part[];

const AND = "+";
/** Several things that become one together (`Turning.a`), by one key; and the keys of those a key is of: of one thing, its own. */
export const togetherKey = (keys: readonly string[]): string => keys.join(AND);
export const keysOf = (key: string): string[] => key.split(AND);
/** Whether what a key is of is not there: all of it; and whether it is, all of it. */
const gone = (away: Away, key: string): boolean => keysOf(key).every((k) => away.includes(k));
export const allThere = (away: Away, key: string): boolean => !keysOf(key).some((k) => away.includes(k));

/** A part of a going over: to `away`, from `from` to `to`, in ms from its beginning. */
type Leg = { away: Away; from: number; to: number };

/**
 * How one thing becomes another: `drawn`, by a drawing of its own between the two; `mixed`, the one itself going as the other itself
 * comes; `both`, drawn between the two, and what is joined to the one going as what is joined to the other comes.
 */
export type Way = "drawn" | "mixed" | "both";
/**
 * One thing on its way to being another, each by its key (./slideSteps `thingKeys`; several that become the one together, by one:
 * `togetherKey`), in ms from its motion's beginning: from `was` of
 * the way to `is`, 0 being the first and 1 the second - so a step taken back goes the way back, from wherever it was. `more`: how much
 * more of the page than as far as it is had the one it goes to as it set out, where that was not alike (`moreOf`): less and less on its way.
 */
export type Turning = { a: string; b: string; way: Way; from: number; to: number; was: number; is: number; more?: number };
/** One on its way at a moment: how far it is, evenly in time; and, in a picture that has one of the two and not the other, which: the first (0) or the second (1). */
export type Turned = { a: string; b: string; way: Way; at: number; side?: 0 | 1 };

/** The page at rest (no legs), or going over leg by leg from what it was, still under way itself. */
export type Motion = {
  /** What it goes over from: at rest, what it is. */
  under: Motion | Away | Kept;
  /** How what it goes over from was seen, where the view has gone from there. */
  held?: Held;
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
export const fadingIn = (kept: Kept, away: Away, ms: number): Motion => ({ under: kept, start: null, legs: [{ away, from: 0, to: ms }], steps: true });

/** The same over what `m` is, drawn on as it was seen (`held`): with what goes from the one slide to the other (`turns`) in both. */
export const fadingOver = (m: Motion, held: Held, away: Away, ms: number, turns: readonly Turning[]): Motion => ({ under: m, held, start: null, legs: [{ away, from: 0, to: ms }], steps: true, ...turning(turns) });

/** Going over to `away` from what `m` is by then, in `ms`; `turns`, what becomes something else meanwhile. */
export const goOver = (m: Motion, away: Away, ms: number, turns: readonly Turning[] = []): Motion => ({ under: m, start: null, legs: [{ away, from: 0, to: ms }], steps: false, ...turning(turns) });

const turning = (turns: readonly Turning[]): Pick<Motion, "turns"> => (turns.length ? { turns } : {});

/**
 * How far the one is on its way to the other as `m` has the two at `now`, for them to go on from there and nothing of either to jump:
 * as far as it is, on its way; not begun (0) or there (1), at rest. None, where the one it would set out from - the first, to the
 * second (`is` 1), or the second, back - is not whole, or the one it goes to not gone yet, or the two are on their way in some of what is
 * seen and not in the rest: still fading from what was before, they fade on. `apart`, the two on two slides: what there is of the one gone to is not seen.
 */
export function standsAt(m: Motion, now: number, { a, b, is }: Pick<Turning, "a" | "b" | "is">, apart = false): number | null {
  const on = turnedAt(m, now).find((x) => samePair(x, { a, b }));
  const all = mixAt(m, now);
  if (on) return all.every((x) => !hasPlace(x, { a, b }) || x.turned?.some((t) => samePair(t, { a, b }))) ? on.at : null;
  // (in a picture kept, or of the page seen from elsewhere, neither is; and where one of the two is on its way to be something else, that goes on)
  const parts = all.filter((x) => !x.kept && !x.held && !x.turned?.some((t) => meet(t, { a, b })));
  const stands = (whole: string, other: string | null) => parts.every((x) => allThere(x.away, whole) && (!other || gone(x.away, other)));
  const [from, to] = is ? [a, b] : [b, a];
  if (stands(from, apart ? null : to)) return 1 - is;
  return stands(to, from) ? is : null;
}

/** `pairs` each becoming its second (`is` 1) or its first again (0) in `ms`: from where `m` has it at `now` (`standsAt`) - none of those it can go on from nowhere, or that are there. */
export function turnsTo(m: Motion, now: number, pairs: readonly Pick<Turning, "a" | "b" | "way" | "is">[], ms: number, apart = false): Turning[] {
  return pairs.flatMap((p) => {
    const was = standsAt(m, now, p, apart);
    return was === null || was === p.is ? [] : [{ a: p.a, b: p.b, way: p.way, from: 0, to: ms, was, is: p.is, ...moreOf(m, now, p, was) }];
  });
}

/** What `m` has on its way at `now`, each going on to where it was going - or, one of the two not in `away` and the other in it, to that one. */
export function goingOn(m: Motion, now: number, away: Away): Pick<Turning, "a" | "b" | "way" | "is">[] {
  const to = (x: Turned): number | null => {
    const [a, b] = [gone(away, x.a), gone(away, x.b)];
    if (a !== b) return a ? 1 : 0;
    return a ? null : (goal(m, x) ?? null);
  };
  return turnedAt(m, now).flatMap((x) => {
    const is = to(x);
    return is === null ? [] : [{ a: x.a, b: x.b, way: x.way, is }];
  });
}
const goal = (m: Motion, x: Pick<Turned, "a" | "b">): number | undefined => m.turns?.find((t) => t.a === x.a && t.b === x.b)?.is ?? ("legs" in m.under ? goal(m.under, x) : undefined);

/**
 * The steps of a slide's click `click`, from what `m` is by then, `now`: each thing's last step in it is what it does; `before` and `after`,
 * what is not there before the click and after it; `turns`, how one thing can be drawn on its way to being another - not at all, the
 * one fades where it is as the other comes. Going over at once where the click changes nothing.
 */
export function stepping(m: Motion, now: number, steps: readonly SlideStep[], click: number, before: Away, after: Away, keyOf: (t: Thing) => string, turns: (a: string, b: string) => Way | null = () => null): Motion {
  const clicks = clicksOf(steps);
  const times = timesOf(steps);
  const mine = steps.map((s, i) => ({ s, i, ...times[i] })).filter(({ i }) => clicks[i] === click);
  const lastOf = new Map(mine.flatMap(({ s, i }) => thingsNamed(s).map((t) => [keyOf(t), i] as const)));
  // (in the order they are done: those beginning together, the shorter first)
  const done = [...mine].sort((a, b) => a.to - b.to || a.i - b.i);
  const away = new Set(before);
  const legs: Leg[] = [];
  const turned: Turning[] = [];
  const begun = seenAt(m, now);
  for (const { s, i, from, to } of done) {
    if (s.into !== undefined) {
      const [firsts, b] = [s.things.map(keyOf), keyOf(s.into)];
      const a = togetherKey(firsts);
      // (each named once in the click: what else is done to it then is a fade's to show)
      const way = !firsts.some((k) => away.has(k)) && away.has(b) && [...firsts, b].every((k) => mine.filter((x) => thingsNamed(x.s).some((t) => keyOf(t) === k)).length === 1) ? turns(a, b) : null;
      const was = way && standsAt(begun, now + from * 1000, { a, b, is: 1 });
      if (way && was !== null) turned.push({ a, b, way, from: from * 1000, to: to * 1000, was, is: 1, ...moreOf(begun, now + from * 1000, { a, b, way, is: 1 }, was) });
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

/** Whether it comes over the page as it was seen from elsewhere, or a picture of it: still seen, till it is done. */
export const comesOver = (m: Motion): boolean => !!m.held || ("legs" in m.under ? comesOver(m.under) : "kept" in m.under);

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

/** Each thing on its way to being another at `now`: how far, evenly in time - its own, and those still seen of a motion the page goes over from. */
export function turnedAt(m: Motion, now: number): Omit<Turned, "side">[] {
  if (!m.legs.length) return [];
  const own = ownTurned(m, now);
  const below = under(m);
  const others = below && 1 - legsDone(m, now)[0] >= NONE ? turnedAt(below, now).filter((x) => !own.some((o) => samePair(o, x))) : [];
  return [...own, ...others];
}
const samePair = (a: Pick<Turned, "a" | "b">, b: Pick<Turned, "a" | "b">): boolean => a.a === b.a && a.b === b.b;
const meet = (a: Pick<Turned, "a" | "b">, b: Pick<Turned, "a" | "b">): boolean => {
  const its = [...keysOf(b.a), b.b];
  return [...keysOf(a.a), a.b].some((k) => its.includes(k));
};

/** One of a motion's own on its way: which of the two it goes to, and how much of the page is to have that one by now. */
type Own = Omit<Turned, "side"> & { is: number; share: number };

function ownTurned(m: Motion, now: number): Own[] {
  const t = m.start === null ? 0 : now - m.start;
  return itsTurning(m, now).map((x) => {
    const on = (t - x.from) / Math.max(1, x.to - x.from);
    const at = x.was + (x.is - x.was) * on;
    return { a: x.a, b: x.b, way: x.way, at, is: x.is, share: farOf(at, x.is) + (x.more ?? 0) * (1 - easeInOut(on)) };
  });
}

/** How much of the page has the one a pair goes to, as far as it is. */
const farOf = (at: number, is: number): number => (is ? easeInOut(at) : 1 - easeInOut(at));

/** `Turning.more` of a pair that sets out at `now` from where `m` has it, `was` of the way. */
function moreOf(m: Motion, now: number, p: Pick<Turning, "a" | "b" | "way" | "is">, was: number): Pick<Turning, "more"> {
  if (p.way === "drawn") return {};
  const more = mixAt(m, now).reduce((s, x) => s + x.share * shown(x, p), 0) - farOf(was, p.is);
  return Math.abs(more) < NONE ? {} : { more };
}

/** The page at `now`: the shares of what it is a mix of, the largest part of the way first. */
export function mixAt(m: Motion, now: number): Mix {
  if (!m.legs.length) return [{ away: m.under as Away, share: 1 }];
  const done = legsDone(m, now);
  const below = under(m);
  const was: Mix = below ? mixAt(below, now).map((x) => (m.held && !x.kept && !x.held ? { ...x, held: m.held } : x)) : "kept" in m.under ? [{ away: [], share: 1, kept: m.under }] : [{ away: m.under as Away, share: 1 }];
  const all: Mix = [...was.map((x) => ({ ...x, share: x.share * (1 - done[0]) })), ...m.legs.map((l, i) => ({ away: l.away, share: Math.max(0, done[i] - (done[i + 1] ?? 0)) }))];
  const out: Part[] = [];
  for (const x of withTurned(all, ownTurned(m, now))) {
    const same = out.find((o) => samePage(o, x));
    if (same) same.share += x.share;
    else out.push({ ...x });
  }
  const seen = out.filter((x) => x.share >= NONE);
  const sum = seen.reduce((s, x) => s + x.share, 0);
  return seen.map((x) => ({ ...x, share: x.share / sum }));
}

/** Whether two pictures of the page are one: the same of it there, seen alike. */
export const samePage = (a: Part, b: Part): boolean =>
  a.kept === b.kept && a.held === b.held && sameAway(a.away, b.away) && (a.turned?.length ?? 0) === (b.turned?.length ?? 0) && (a.turned ?? []).every((x, i) => samePair(x, b.turned![i]) && x.side === b.turned![i].side);

/**
 * `all` with what is on its way in each: one that has both - the first, and the second - as it is far, parted into those with the one
 * and those with the other. What is gone over from is parted last: the order of `all` is that of the way, so that a pair as far as the
 * page itself parts none. In a picture that has no place for a pair (`hasPlace`) it is not, and what is there of the one it goes to
 * counts: so much of all of them has that one as it is far, whatever the page was a mix of as it set out.
 */
function withTurned(all: Mix, own: readonly Own[]): Mix {
  if (!own.length) return all;
  const whole = all.reduce((s, x) => s + x.share, 0);
  // (each one's way on: up to `cut` of the pictures it is in, in their order, have what it goes from)
  const pairs = own.map((p) => {
    const [places, rest] = [all.filter((x) => hasPlace(x, p)), all.filter((x) => !hasPlace(x, p))];
    const room = places.reduce((s, x) => s + x.share, 0);
    const its = p.share * whole - rest.reduce((s, x) => s + x.share * shown(x, p), 0);
    return { p, cut: p.way === "drawn" ? room : room - Math.min(room, Math.max(0, its)), from: 0 };
  });
  return all.flatMap((part): Mix => {
    const its = pairs.filter((x) => hasPlace(part, x.p)).map((x) => {
      const cut = x.cut - x.from;
      x.from += part.share;
      return { p: x.p, cut };
    });
    if (!its.length) return [part];
    const at = [0, ...[...new Set(its.map((x) => x.cut))].sort((p, q) => p - q).filter((c) => c > NONE && c < part.share - NONE), part.share];
    return at.slice(1).map((end, i) => {
      const mid = (at[i] + end) / 2;
      const away = new Set(part.away);
      const turned = its.map(({ p: { a, b, way, at, is }, cut }): Turned => {
        const side = (mid < cut) === (is === 1) ? 0 : 1;
        // (one drawn between the two: neither of them there, itself)
        for (const [key, own] of [[a, 0], [b, 1]] as const) for (const k of keysOf(key)) if (way === "mixed" && side === own) away.delete(k);
        else away.add(k);
        return { a, b, way, at, ...(way === "drawn" ? {} : { side }) };
      });
      const others = (part.turned ?? []).filter((x) => !its.some(({ p }) => samePair(p, x)));
      return { ...part, share: end - at[i], away: [...away].sort(), turned: [...others, ...turned] };
    });
  });
}

/** Whether a picture has a place for a pair on its way: on its way there already, or one of the two there - but not in a picture kept, nor where one of the two is on its way to be something else. */
function hasPlace(part: Part, p: Pick<Turned, "a" | "b">): boolean {
  if (part.kept) return false;
  if (part.turned?.some((x) => samePair(x, p))) return true;
  return !part.turned?.some((x) => meet(x, p)) && !(gone(part.away, p.a) && gone(part.away, p.b));
}

/** How much a picture has of the one a pair goes to: all, none - two things of two slides both there, it is not seen -, or as much as is there of one drawn on its way to or from something else. */
function shown(part: Part, p: Pick<Turning, "a" | "b" | "is">): number {
  if (part.kept) return 0;
  const on = part.turned?.find((x) => samePair(x, p));
  if (on?.side !== undefined) return on.side === p.is ? 1 : 0;
  const [from, to] = p.is ? [p.a, p.b] : [p.b, p.a];
  const other = part.turned?.find((x) => x.way !== "mixed" && (x.a === to || x.b === to));
  return other ? (other.a === to ? 1 - other.at : other.at) : gone(part.away, to) || !gone(part.away, from) ? 0 : 1;
}

/** The page round what is on its way, as what stands on a structure that is needs it (components/RelationsOnWay): all that is on its way then; and how much of a thing is there that is while none of `keys` is away. */
export type Round = { on: readonly Pick<Turned, "a" | "b" | "way">[]; there: (keys: readonly string[]) => number };

/** The page round what is on its way at `now`: a thing as much there as the pictures it is in have of the page - but for one kept of it, which stands for what comes over it. */
export function roundAt(m: Motion, now: number): Round {
  const pictures = mixAt(m, now).filter((x) => !x.kept);
  const of: Mix = pictures.length ? pictures : [{ away: comesTo(m), share: 1 }];
  const all = of.reduce((s, x) => s + x.share, 0);
  return { on: turnedAt(m, now), there: (keys) => of.reduce((s, x) => (keys.some((k) => x.away.includes(k)) ? s : s + x.share), 0) / all };
}
