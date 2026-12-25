/**
 * Which structures become which in a talk, as the chemist says it (docs/PRESENTING.md, *One thing becoming another*): two on one
 * slide, by a step of it; two on slides one after the other, as the talk goes from the one to the other. And a slide put beside its
 * own copy, every structure of the one paired with its copy. How they are drawn on the way is ./morphs's. Pure: it reads a page, and
 * gives another.
 */
import { readAs } from "../chem/drawing";
import { orderSlide, type WorkspaceDocument } from "../document";
import type { EditorState, Slide, Thing } from "../store/types";
import { atomsShared, type Part } from "../utils/becoming";
import type { Box } from "../utils/extent";
import { hiddenInStacks } from "../utils/stacks";
import { partOfStructure, saidBetween } from "./morphs";
import { talkOf } from "./printFrames";
import { addSlideStep, changeToSlide, clickCount, shownAt, thingKeys } from "./slideSteps";
import { boxOf } from "./slides";
import { stepsOnStacks } from "./stepsOnStacks";
import { boxOfThing, liesIn, middle, slideUnder, thingsOnPage, thingsSelected } from "./stepThings";

/** How long one thing takes to become another where nothing else is said, in seconds: long enough to be followed. */
export const MORPH_SECONDS = 1;

/** One structure to become another: by a step of slide `slide`, or as the talk comes to it. */
export type Pairing = { by: "step" | "change"; slide: number; from: Thing; into: Thing };

/** Where in the talk a thing lies, from 0; -1, on none of its slides. */
function placeOf(st: EditorState, t: Thing, view: Box | null): number {
  const box = boxOfThing(st, t);
  const slide = box && slideUnder(st.slides, box, view);
  return slide ? talkOf(st.slides).indexOf(slide) : -1;
}

/**
 * Whether, of two on one slide, `b` comes first: a step more is after those it has, so what they bring is there by then and goes
 * first, and what they take away last; else as they are read - the left one first, or the upper of two one over the other.
 */
function readFirst(st: EditorState, slide: Slide, a: Thing, b: Thing): boolean {
  const keyOf = thingKeys(st.model);
  const steps = stepsOnStacks(st)(slide.steps ?? []);
  const there = shownAt(steps, clickCount(steps), keyOf);
  const left = (t: Thing) => ({ true: 2, undefined: 1, false: 0 })[`${there.get(keyOf(t))}`];
  if (left(a) !== left(b)) return left(b) > left(a);
  const [p, q] = [boxOfThing(st, a), boxOfThing(st, b)];
  if (!p || !q) return false;
  const apart = p.x1 <= q.x0 || q.x1 <= p.x0;
  return apart ? middle(q).x < middle(p).x : middle(q).y > middle(p).y;
}

/**
 * How `a` and `b` are paired: which becomes which - the one earlier in the talk the other; of two on one slide, `a` where that was
 * `said`, else as `readFirst` has it - and by what. None, where they are not both structures on one slide of the talk, or on two one
 * after the other.
 */
export function pairingOf(st: EditorState, a: Thing, b: Thing, view: Box | null, said: boolean): Pairing | null {
  const keyOf = thingKeys(st.model);
  if (!("structure" in a && "structure" in b) || keyOf(a) === keyOf(b)) return null;
  const talk = talkOf(st.slides);
  const [i, j] = [placeOf(st, a, view), placeOf(st, b, view)];
  if (i < 0 || j < 0 || Math.abs(i - j) > 1) return null;
  if (i === j) {
    const [from, into] = !said && readFirst(st, talk[i], a, b) ? [b, a] : [a, b];
    return { by: "step", slide: talk[i].id, from, into };
  }
  const [from, into] = i < j ? [a, b] : [b, a];
  return { by: "change", slide: talk[Math.max(i, j)].id, from, into };
}

/** The most two structures can share, by how many atoms of each element each has. */
function mostShared(a: Part, b: Part): number {
  const of = new Map<string, number>();
  for (const x of a.atoms) of.set(readAs(x), (of.get(readAs(x)) ?? 0) + 1);
  let n = 0;
  for (const x of b.atoms) {
    const left = of.get(readAs(x)) ?? 0;
    if (!left) continue;
    n++;
    of.set(readAs(x), left - 1);
  }
  return n;
}

/** Each of `as` with the one of `bs` it shares most with, the pair that shares most first; of those that share as much, the one that moves least on its slide. */
function byShare(st: EditorState, as: readonly Thing[], bs: readonly Thing[], [on, next]: readonly [Slide, Slide]): [Thing, Thing][] {
  const partOf = (t: Thing) => ("structure" in t ? partOfStructure(st.model, t.structure) : null);
  const at = (t: Thing, s: Slide) => {
    const m = middle(boxOfThing(st, t) ?? boxOf(s));
    return { x: m.x - s.x, y: m.y - s.y };
  };
  const all = as.flatMap((a) =>
    bs.flatMap((b) => {
      const [p, q] = [partOf(a), partOf(b)];
      if (!p || !q) return [];
      const [u, v] = [at(a, on), at(b, next)];
      return [{ a, b, p, q, most: mostShared(p, q), off: Math.hypot(u.x - v.x, u.y - v.y), n: null as number | null }];
    }),
  );
  const out: [Thing, Thing][] = [];
  let left = all;
  while (left.length) {
    // (matched only as far as one could still share more than the best so far)
    let best = left[0];
    for (const x of [...left].sort((k, l) => l.most - k.most || k.off - l.off)) {
      if (best.n !== null && x.most < best.n) break;
      x.n ??= atomsShared(x.p, x.q, saidBetween(st, x.p, x.q))?.filter((i) => i >= 0).length ?? 0;
      if (best.n === null || x.n > best.n || (x.n === best.n && x.off < best.off)) best = x;
    }
    out.push([best.a, best.b]);
    left = left.filter((x) => x.a !== best.a && x.b !== best.b);
  }
  return out;
}

/** The structures selected by the slides of the talk they lie on, in its order; none, where one lies on none. */
function selectedOn(st: EditorState, view: Box | null): Map<number, Thing[]> | null {
  const by = new Map<number, Thing[]>();
  for (const t of thingsSelected(st)) {
    if (!("structure" in t)) continue;
    const i = placeOf(st, t, view);
    if (i < 0) return null;
    by.set(i, [...(by.get(i) ?? []), t]);
  }
  return new Map([...by].sort(([i], [j]) => i - j));
}

/**
 * What *Morph into* does with what is selected: pairs it (`pairs`), where it is two structures on one slide, or some on each of two
 * slides one after the other; waits for the one that a single structure becomes (`from`); else nothing. `matched`, whether several are
 * matched one to one - worked out only as they are paired, not as it is offered.
 */
export function morphOffered(st: EditorState, view: Box | null, matched = false): { pairs: Pairing[] } | { from: Thing } | null {
  if (!talkOf(st.slides).length) return null;
  const on = selectedOn(st, view);
  if (!on?.size) return null;
  const [[i, first], second] = [...on];
  if (!second) {
    if (first.length === 1) return { from: first[0] };
    const p = first.length === 2 ? pairingOf(st, first[0], first[1], view, false) : null;
    return p && { pairs: [p] };
  }
  if (on.size > 2 || second[0] !== i + 1) return null;
  const talk = talkOf(st.slides);
  const two = matched ? byShare(st, first, second[1], [talk[i], talk[i + 1]]) : [[first[0], second[1][0]] as const];
  return { pairs: two.map(([from, into]): Pairing => ({ by: "change", slide: talk[i + 1].id, from, into })) };
}

/** The structures that `from` can become, or that can become it, on the page as it is. */
export const canBecome = (st: EditorState, from: Thing, view: Box | null): { thing: Thing; box: Box }[] =>
  thingsOnPage(st).flatMap((t) => {
    const box = "structure" in t && pairingOf(st, from, t, view, true) ? boxOfThing(st, t) : null;
    return box ? [{ thing: t, box }] : [];
  });

/** `doc` with these paired: a step each, or a pair of the talk's coming to a slide - in place of what either was paired with there; `seen`, what is seen of a thing the pairs there name (./stepsOnStacks). */
export function paired(doc: WorkspaceDocument, pairs: readonly Pairing[], seen: (t: Thing) => Thing): WorkspaceDocument {
  const keyOf = thingKeys(doc.model);
  return pairs.reduce((d, { by, slide, from, into }) => {
    if (by === "step") return addSlideStep(d, slide, { motion: "morph", things: [from], into, seconds: MORPH_SECONDS });
    const was = d.slides?.find((s) => s.id === slide)?.change;
    const others = (was?.pairs ?? []).filter((p) => keyOf(seen(p.from)) !== keyOf(from) && keyOf(seen(p.into)) !== keyOf(into));
    return changeToSlide(d, slide, { ...was, pairs: [...others, { from, into }] });
  }, doc);
}

/** `doc` with a step's two things the other way round. */
export function turnedRound(doc: WorkspaceDocument, step: number): WorkspaceDocument {
  const slides = doc.slides?.map((s) => {
    const was = s.steps?.find((x) => x.id === step && x.into !== undefined);
    return was ? { ...s, steps: s.steps!.map((x) => (x === was ? { ...was, things: [was.into!], into: was.things[0] } : x)) } : s;
  });
  return slides?.some((s, i) => s !== doc.slides![i]) ? { ...doc, slides } : doc;
}

/** `doc` without a pair of the talk's coming to a slide, by its place among them. */
export function unpaired(doc: WorkspaceDocument, slide: number, at: number): WorkspaceDocument {
  const was = doc.slides?.find((s) => s.id === slide)?.change;
  return was?.pairs?.[at] ? changeToSlide(doc, slide, { ...was, pairs: was.pairs.filter((_, i) => i !== at) }) : doc;
}

// --- a slide and its copy --------------------------------------------------------------

/** What is seen on a slide once its steps are done: each thing whose middle lies in it, but those its steps have taken away by then, and a stack's molecules out of sight. */
export function endsWith(st: EditorState, slide: Slide): Thing[] {
  const keyOf = thingKeys(st.model);
  const steps = stepsOnStacks(st)(slide.steps ?? []);
  const there = shownAt(steps, clickCount(steps), keyOf);
  const outOfSight = hiddenInStacks(st.molecules3d, st.stacksShown);
  return thingsOnPage(st).filter((t) => there.get(keyOf(t)) !== false && !("thing" in t && t.thing === "molecule" && outOfSight.has(t.id)) && liesIn(st, t, slide));
}

/** How far apart a slide and its copy stand, as a share of its width. */
const APART = 1 / 8;

/** Where the copy of a slide goes: beside it, to the right, as far on as it is clear of every other slide and of all there is on the page. */
export function besideSlide(st: EditorState, slide: Slide): { x: number; y: number } {
  const taken = [...st.slides.filter((s) => s.id !== slide.id).map(boxOf), ...thingsOnPage(st).flatMap((t) => boxOfThing(st, t) ?? [])];
  const own = boxOf(slide);
  const gap = slide.w * APART;
  let x = own.x1 + gap;
  for (;;) {
    const x1 = x + slide.w;
    const inTheWay = taken.filter((b) => b.x0 < x1 && b.x1 > x && b.y0 < own.y1 && b.y1 > own.y0);
    if (!inTheWay.length) return { x: x + slide.w / 2, y: slide.y };
    x = Math.max(...inTheWay.map((b) => b.x1)) + gap;
  }
}

/**
 * `doc` with slide `copy` - a copy of `slide` just put down, `copied` the structures of it by what they were copied from - next after
 * it in the talk, come to by a fade, each structure becoming its copy; and what the slide after them had of `slide`'s, it has of the
 * copy's (`seen`, as in `paired`).
 */
export function besideItsCopy(doc: WorkspaceDocument, slide: number, copy: number, copied: readonly { from: Thing; into: Thing }[], seen: (t: Thing) => Thing): WorkspaceDocument {
  const talk = talkOf(doc.slides ?? []);
  const at = talk.findIndex((s) => s.id === slide);
  const next = talk[at + 1];
  const put = orderSlide(changeToSlide(doc, copy, { fade: MORPH_SECONDS, pairs: [...copied] }), copy, at + 1);
  if (!next?.change?.pairs) return put;
  const keyOf = thingKeys(doc.model);
  const of = new Map(copied.map((c) => [keyOf(c.from), c.into]));
  return changeToSlide(put, next.id, { ...next.change, pairs: next.change.pairs.map((p) => ({ ...p, from: of.get(keyOf(seen(p.from))) ?? p.from })) });
}
