/**
 * Where a talk is (docs/PRESENTING.md, *A talk*, *Steps*): the slide shown and, of the slides whose steps were gone through, how many
 * of the clicks on each are done; what going on, back and to a slide makes of it; and which things of the page are not there, then.
 * Pure: it reads a page, and changes nothing.
 */
import type { EditorState, Presenting, Slide, Thing } from "../store/types";
import { talkOf } from "./printFrames";
import { boxOf } from "./slides";
import { boxOfThing } from "./stepThings";
import { asItComes, clickCount, shownAt, thingKeys, thingsNamed } from "./slideSteps";
import { seenFor, stepsOnStacks } from "./stepsOnStacks";

type Stepped = Pick<Slide, "id" | "steps">;

const stepsOf = (s: Pick<Slide, "steps"> | undefined) => s?.steps ?? [];

/** How many of a slide's clicks are done: none as it comes, or -1 while what comes by itself after the slide is not there yet (./slideSteps `asItComes`). */
export function doneOn(p: Presenting, slide: Stepped): number {
  const steps = stepsOf(slide);
  return Math.min(p.done?.[slide.id] ?? asItComes(steps), clickCount(steps));
}

/** The talk at slide `at` with `done` of its clicks done; null, as the slide comes. */
function placed(p: Presenting, slides: readonly Stepped[], to: number, done: number | null): Presenting {
  const { [slides[to].id]: _, ...others } = p.done ?? {};
  const now = done === null || done === asItComes(stepsOf(slides[to])) ? others : { ...others, [slides[to].id]: done };
  return Object.keys(now).length ? { at: to, done: now } : { at: to };
}

/** Gone on: the slide's next step - what comes by itself first, if it has not - or, with none left, the next slide as it comes. The same at the last one's end. */
export function goneOn(p: Presenting, slides: readonly Slide[]): Presenting {
  const talk = talkOf(slides);
  const here = talk[p.at];
  if (!here) return p;
  const done = doneOn(p, here);
  if (done < clickCount(stepsOf(here))) return placed(p, talk, p.at, done + 1);
  return p.at < talk.length - 1 ? placed(p, talk, p.at + 1, null) : p;
}

/** Gone back: the slide's last step taken back or, with none done, the slide before with all of its done. The same at the first one's start. */
export function goneBack(p: Presenting, slides: readonly Slide[]): Presenting {
  const talk = talkOf(slides);
  const here = talk[p.at];
  if (!here) return p;
  const done = doneOn(p, here);
  if (done > 0) return placed(p, talk, p.at, done - 1);
  return p.at > 0 ? placed(placed(p, talk, p.at, null), talk, p.at - 1, clickCount(stepsOf(talk[p.at - 1]))) : p;
}

/** Gone to a slide by its place in the talk: as it comes, the one shown too. */
export function goneTo(p: Presenting, slides: readonly Slide[], to: number): Presenting {
  const talk = talkOf(slides);
  if (!talk[to]) return p;
  return to === p.at && p.done?.[talk[to].id] === undefined ? p : placed(p, talk, to, null);
}

/** The slide has come: what comes by itself after it does. */
export function hasCome(p: Presenting, slides: readonly Slide[]): Presenting {
  const talk = talkOf(slides);
  return talk[p.at] && doneOn(p, talk[p.at]) < 0 ? placed(p, talk, p.at, 0) : p;
}

/** Whether any slide of the talk has a step. */
export const talkSteps = (slides: readonly Slide[]): boolean => talkOf(slides).some((s) => !!s.steps?.length);

/**
 * The things not there with the talk where it is (`p`), by their keys (./slideSteps `thingKeys`), in order. What a thing's own slide
 * says of it is so; one named on several is as the slide shown says or, that one not naming it, there where it lies on the slide
 * shown, and elsewhere as the nearest slide before that names it left it, or the first after will first show it. A step on one of a
 * stack is on the stack, whichever it shows (./stepsOnStacks).
 */
export function thingsAway(st: EditorState, p: Presenting): string[] {
  const talk = talkOf(st.slides);
  const keyOf = thingKeys(st.model);
  const [asGone, seen] = [stepsOnStacks(st), seenFor(st)];
  const stepsOn = talk.map((s) => asGone(stepsOf(s)));
  const said = talk.map((s, i) => (stepsOn[i].length ? shownAt(stepsOn[i], doneOn(p, s), keyOf) : null));
  const named = new Map<string, Thing>();
  for (const steps of stepsOn) for (const step of steps) for (const t of thingsNamed(step)) if (!named.has(keyOf(t))) named.set(keyOf(t), t);
  const here = said[p.at];
  // (from the slide shown back to the first, then from the one after it on)
  const order = [...said.slice(0, p.at + 1).reverse(), ...said.slice(p.at + 1)];
  const away = [...named].filter(([key, t]) => {
    const is = order.find((s) => s?.has(key))?.get(key) ?? true;
    // (what is out of sight in a stack lies where the stack does)
    return !is && (here?.has(key) || !seen(t).some((x) => liesOn(st, x, talk[p.at])));
  });
  return away.map(([key]) => key).sort();
}

/** Whether a thing, by its key, is there for a press in the talk being given: all of them outside one, and in one with no step. */
export function thereNow(st: EditorState): (key: string) => boolean {
  if (!st.presenting || !talkSteps(st.slides)) return () => true;
  const away = new Set(thingsAway(st, st.presenting));
  return (key) => !away.has(key);
}

/** Whether a thing lies on a slide: its middle in it. */
function liesOn(st: EditorState, t: Thing, slide: Slide | undefined): boolean {
  const box = slide && boxOfThing(st, t);
  if (!box) return false;
  const on = boxOf(slide);
  const [x, y] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
  return x >= on.x0 && x <= on.x1 && y >= on.y0 && y <= on.y1;
}
