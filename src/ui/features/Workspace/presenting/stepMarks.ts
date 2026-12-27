/**
 * Where the numbers of the slides' steps stand on the page (docs/PRESENTING.md, *Steps*): each beside what the step names - over it
 * where there is room, else under it or at its side - clear of the drawing, of the slide's own number and of one another. Pure: it
 * reads a page, and changes nothing.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import type { EditorState, Slide, Thing } from "../store/types";
import type { Box } from "../utils/extent";
import { pairSeen } from "./morphs";
import { talkOf } from "./printFrames";
import { clicksOf, thingKeys } from "./slideSteps";
import { boxOf, joinOf } from "./slides";
import { oneSeenFor, seenFor } from "./stepsOnStacks";
import { boxOfThing, thingsOnPage } from "./stepThings";

/**
 * The number a step puts at a thing on the page: the click that brings it, and whether the thing goes at it; the upper left corner of
 * the thing (`x`, `y`), and how far from it the number's middle stands (`dx`, `dy`); and how wide the number is.
 */
export type StepMark = { key: string; step: number; n: number; out: boolean; x: number; y: number; dx: number; dy: number; wide: number };

/** How wide a step's number is, on a slide `h` tall, that it can be read where the slide fills the view; or `least`, where that is more. */
export const stepWide = (h: number, least: number): number => Math.max(least, STEP_SHARE * h);
const STEP_SHARE = 1 / 25;

/** From one number to the next beside it, and from a number to what it stands by, as a share of a number's width. */
const PITCH = 1.12;
const GAP = 0.16;

const over = (a: Box, b: Box): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const within = (a: Box, b: Box): boolean => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
const meet = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * Where a row of numbers `w` by `h` stands at the thing in `box`, by its lower left corner: over the thing, from its left or to its
 * right; under it, the same; at its left, at its right, from its top down; and on its corner, for what fills its slide. The first of
 * these clear of everything, else the one that covers the least - what is off the slide counting as covered, as it would not be seen
 * with it.
 */
function placed(box: Box, w: number, h: number, wide: number, slide: Box, taken: readonly Box[]): Box {
  const gap = GAP * wide;
  const [above, under, left, right] = [box.y1 + gap, box.y0 - gap - h, box.x0 - gap - w, box.x1 + gap];
  const down = [box.y1 - h, (box.y0 + box.y1 - h) / 2, box.y0];
  // (on its corner: clear of the slide's own number, where that is there)
  const inside = { x: Math.max(box.x0, slide.x0 + wide) + gap, y: box.y1 - gap - h };
  const spots = [
    { x: box.x0, y: above },
    { x: box.x1 - w, y: above },
    { x: box.x0, y: under },
    { x: box.x1 - w, y: under },
    ...down.map((y) => ({ x: left, y })),
    ...down.map((y) => ({ x: right, y })),
    inside,
  ].map(({ x, y }): Box => ({ x0: x, y0: y, x1: x + w, y1: y + h }));
  const covers = (b: Box) => 2 * (w * h - over(b, slide)) + taken.reduce((s, t) => s + over(b, t), 0);
  let best = spots[0];
  let least = Infinity;
  for (const b of spots) {
    const c = covers(b);
    if (c < least - 1e-9 * w * h) [best, least] = [b, c];
    if (least <= 1e-9 * w * h) break;
  }
  return best;
}

/** The numbers of the steps on the page: `wideOn`, how wide each is on a slide so tall; `own`, how wide the slide's own number is, at its upper left corner. A thing that is not shown has none. */
export function marksOf(st: EditorState, style: DrawingStyle, wideOn: (h: number) => number, own: (h: number) => number): StepMark[] {
  const talk = talkOf(st.slides).filter((s) => s.steps?.length);
  if (!talk.length) return [];
  const keyOf = thingKeys(st.model);
  // (every thing there is, whether a step names it or not: none is covered)
  const all = thingsOnPage(st).flatMap((t) => {
    const box = boxOfThing(st, t, style);
    return box ? [{ key: keyOf(t), box }] : [];
  });
  return talk.flatMap((slide) => marksOn(st, slide, all, keyOf, wideOn(slide.h), own(slide.h), style));
}

function marksOn(st: EditorState, slide: Slide, all: readonly { key: string; box: Box }[], keyOf: (t: Thing) => string, wide: number, own: number, style: DrawingStyle): StepMark[] {
  const steps = slide.steps ?? [];
  const clicks = clicksOf(steps);
  const shown = seenFor(st);
  // (a thing's numbers together, in the order of its steps)
  const things = new Map<string, { box: Box; steps: number[] }>();
  steps.forEach((step, i) => {
    for (const t of step.things.flatMap(shown)) {
      const key = keyOf(t);
      const had = things.get(key);
      if (had) had.steps.push(i);
      else {
        const box = boxOfThing(st, t, style);
        if (box) things.set(key, { box, steps: [i] });
      }
    }
  });
  const on = boxOf(slide);
  // (of what is larger than the slide, the part on it)
  const seen = (b: Box): Box => (meet(b, on) ? { x0: Math.max(b.x0, on.x0), y0: Math.max(b.y0, on.y0), x1: Math.min(b.x1, on.x1), y1: Math.min(b.y1, on.y1) } : b);
  const near = all.filter((t) => meet(t.box, on));
  const numbers: Box[] = [{ x0: on.x0 - own / 2, x1: on.x0 + own / 2, y0: on.y1 - own / 2, y1: on.y1 + own / 2 }];
  return [...things].flatMap(([key, { box, steps: mine }]) => {
    const w = wide * (1 + PITCH * (mine.length - 1));
    // (what it lies on - a picture under it, a sheet - is no more in the way of its number than of itself)
    const row = placed(seen(box), w, wide, wide, on, [...near.flatMap((t) => (t.key !== key && within(box, t.box) ? [] : [t.box])), ...numbers]);
    numbers.push(row);
    return mine.map((i, k): StepMark => {
      const x = row.x0 + wide * (0.5 + PITCH * k);
      return { key: `${steps[i].id}-${key}`, step: steps[i].id, n: clicks[i], out: steps[i].motion === "out", x: box.x0, y: box.y1, dx: x - box.x0, dy: (row.y0 + row.y1) / 2 - box.y1, wide };
    });
  });
}

type Pt = { x: number; y: number };

/** The line from a box to another, from the edge of the one to the edge of the other; none where they meet. */
export function lineBetween(a: Box, b: Box): { from: Pt; to: Pt } | null {
  const as = (x: Box) => ({ x: (x.x0 + x.x1) / 2, y: (x.y0 + x.y1) / 2, w: x.x1 - x.x0, h: x.y1 - x.y0 });
  return meet(a, b) ? null : joinOf(as(a), as(b));
}

/** The line from each thing of the talk to the one it goes over into - of several that become it together, one each -, by a step or as the talk goes to the next slide, as they lie on the page; `h`, the height of the smaller of the slides it goes over on. One of a stack is what the stack shows; a pair the talk does not see (./morphs `pairSeen`) has none. */
export function pairLines(st: EditorState, style: DrawingStyle): { key: string; from: Pt; to: Pt; h: number; things: [Thing, Thing] }[] {
  const seen = oneSeenFor(st);
  const line = (key: string, ...[first, second, h]: [Thing, Thing, number]) => {
    const [from, into] = [seen(first), seen(second)];
    const [a, b] = [boxOfThing(st, from, style), boxOfThing(st, into, style)];
    const l = a && b && lineBetween(a, b);
    return l ? [{ key, ...l, h, things: [from, into] as [Thing, Thing] }] : [];
  };
  const talk = talkOf(st.slides);
  return talk.flatMap((s, i) => [
    ...(i > 0 ? (s.change?.pairs ?? []) : []).flatMap((p, k) => (pairSeen(st, p, talk[i - 1], s) ? line(`change-${s.id}-${k}`, p.from, p.into, Math.min(s.h, talk[i - 1].h)) : [])),
    ...(s.steps ?? []).flatMap((x) => (x.into !== undefined ? x.things.flatMap((t, k) => line(`step-${x.id}${k ? `-${k}` : ""}`, t, x.into!, s.h)) : [])),
  ]);
}
