/**
 * Which things become which in a talk, as the chemist says it (docs/PRESENTING.md, *One thing becoming another*): two on one slide, by
 * a step of it; two on slides one after the other, as the talk goes from the one to the other; of several, each kind with its own - and
 * several structures with the one they make up together, as starting materials with their product. And
 * a slide put beside its own copy, everything on the one paired with its copy. How they are drawn on the way is ./morphs's. Pure: it
 * reads a page, and gives another.
 */
import { readAs } from "../chem/drawing";
import { orderSlide, type WorkspaceDocument } from "../document";
import type { EditorState, Slide, Thing } from "../store/types";
import { CORE_MOST_ATOMS } from "../../../../lib/layout/morph";
import { atomsShared, together, type Part } from "../utils/atomsShared";
import { laidOver } from "../utils/laidOver3d";
import { conversationRooms } from "../utils/conversationRooms";
import type { Box } from "../utils/extent";
import { hiddenInStacks } from "../utils/stacks";
import { partOfStructure, saidBetween } from "./morphs";
import { talkOf } from "./printFrames";
import { addSlideStep, canGoInto, changeToSlide, clickCount, joinSlideStep, shownAt, thingKeys } from "./slideSteps";
import { boxOf } from "./slides";
import { stepsOnStacks } from "./stepsOnStacks";
import { boxOfThing, liesIn, middle, slideUnder, thingsOnPage, thingsSelected } from "./stepThings";

/** How long one thing takes to become another where nothing else is said, in seconds: long enough to be followed. */
export const MORPH_SECONDS = 1;

/** One thing to become another: by a step of slide `slide`, or as the talk comes to it. */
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
 * `said`, else as `readFirst` has it - and by what. None, where they are not both on one slide of the talk, or on two one after the
 * other.
 */
export function pairingOf(st: EditorState, a: Thing, b: Thing, view: Box | null, said: boolean): Pairing | null {
  const keyOf = thingKeys(st.model);
  if (keyOf(a) === keyOf(b)) return null;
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

/** How much of a structure, of its atoms, others together have for it to be made up of them; how much of each of them is in it, and how many atoms at least; and how many are tried together. */
const MADE_UP = 0.9;
const OWN_PART = 0.4;
const OWN_ATOMS = 2;
const TOGETHER_MOST = 3;

const heavyOf = (p: Part) => p.atoms.filter((x) => readAs(x) !== "H");

/** Whether these have the atoms of `q` together, by their elements, and each some that the others have not. */
function haveAtomsOf(parts: readonly Part[], q: Part): boolean {
  const own = { atoms: heavyOf(q), bonds: [] };
  const had = (of: readonly Part[]) => mostShared({ atoms: of.flatMap(heavyOf), bonds: [] }, own);
  const all = had(parts);
  return parts.length > 1 && all >= MADE_UP * own.atoms.length && parts.every((p) => had(parts.filter((x) => x !== p)) < all);
}

/** How many atoms of each of these - but hydrogens - are in `q`, all of them matched to it at once (utils/atomsTogether); none, where they share too little with it. */
function partsIn(st: EditorState, parts: readonly Part[], q: Part): number[] | null {
  const a = together(parts);
  const of = atomsShared(a, q, new Map(parts.flatMap((p) => [...(saidBetween(st, p, q) ?? [])])));
  const heavy = of?.filter((i) => i >= 0 && readAs(a.atoms[i]) !== "H");
  return heavy ? parts.map((_, k) => heavy.filter((i) => (a.each?.[i] ?? 0) === k).length) : null;
}

/** Each way to take `n` of `all`. */
const taken = <T>(all: readonly T[], n: number): T[][] => (n === 0 ? [[]] : all.flatMap((x, i) => taken(all.slice(i + 1), n - 1).map((rest) => [x, ...rest])));

const partOf = (st: EditorState, t: Thing): Part | null => ("structure" in t ? partOfStructure(st.model, t.structure) : null);

/** Those of some structures of a slide that are the others put together, by their atoms: the one, if there is one alone. */
function madeOfOthers(st: EditorState, all: readonly Thing[]): Thing | null {
  const parts = all.flatMap((t) => partOf(st, t) ?? []);
  if (parts.length < all.length) return null;
  const made = all.filter((_, i) => haveAtomsOf(parts.filter((_, k) => k !== i), parts[i]));
  return made.length === 1 ? made[0] : null;
}

/**
 * Of structures of a slide and of the next, those that several make up together, each of these with it: the most wholly made up first.
 * Where the next has one alone, all that have a part in it - too large to be matched at once here, all, where they make it up by their atoms.
 */
function byParts(st: EditorState, as: readonly Thing[], bs: readonly Thing[]): [Thing, Thing][] {
  if (as.length < 2) return [];
  const partsOf = new Map([...as, ...bs].flatMap((t) => { const p = partOf(st, t); return p ? [[t, p] as const] : []; }));
  const of = (t: Thing) => partsOf.get(t)!;
  if (as.some((t) => !partsOf.has(t)) || bs.some((t) => !partsOf.has(t))) return [];
  if (bs.length === 1) {
    const [parts, one] = [as.map(of), of(bs[0])];
    const large = Math.max(parts.reduce((s, p) => s + heavyOf(p).length, 0), heavyOf(one).length) > CORE_MOST_ATOMS;
    const its = large ? null : partsIn(st, parts, one);
    const those = large ? (haveAtomsOf(parts, one) ? as : []) : as.filter((_, k) => (its?.[k] ?? 0) > 0);
    return those.length > 1 ? those.map((a) => [a, bs[0]]) : [];
  }
  const ways = bs.flatMap((b) =>
    [2, TOGETHER_MOST].flatMap((n) => taken(as, n)).flatMap((those) => {
      const parts = those.map(of);
      if (!haveAtomsOf(parts, of(b))) return [];
      const its = partsIn(st, parts, of(b));
      const share = (its ?? []).reduce((s, n) => s + n, 0) / heavyOf(of(b)).length;
      const each = its?.every((n, k) => n >= OWN_PART * heavyOf(parts[k]).length && n >= Math.min(OWN_ATOMS, heavyOf(parts[k]).length));
      return each && share >= MADE_UP ? [{ b, those, share }] : [];
    }),
  );
  const out: [Thing, Thing][] = [];
  for (const { b, those } of ways.sort((p, q) => q.share - p.share || p.those.length - q.those.length))
    if (!out.some(([a, x]) => x === b || those.includes(a))) out.push(...those.map((a): [Thing, Thing] => [a, b]));
  return out;
}

/** How far a thing of a slide moves to where one of the next lies, each from the middle of its own. */
function offOf(st: EditorState, a: Thing, b: Thing, [on, next]: readonly [Slide, Slide]): number {
  const at = (t: Thing, s: Slide) => {
    const m = middle(boxOfThing(st, t) ?? boxOf(s));
    return { x: m.x - s.x, y: m.y - s.y };
  };
  const [u, v] = [at(a, on), at(b, next)];
  return Math.hypot(u.x - v.x, u.y - v.y);
}

/** What a thing of a kind but a structure is, wherever it lies: a caption's words, a picture's file, an arrow's form. Two of one kind of the same are one thing, moved. */
function contentOf(st: EditorState, t: Exclude<Thing, { structure: number }>): string {
  const of = <T extends { id: number }>(all: readonly T[], said: (x: T) => unknown) => {
    const x = all.find((y) => y.id === t.id);
    return x ? JSON.stringify(said(x) ?? null) : "";
  };
  switch (t.thing) {
    case "caption":
      return of(st.captions, (c) => c.text);
    case "arrow":
      return of(st.arrows, (a) => [a.kind, a.heads, a.dash, a.branches?.length]);
    case "relation":
      return of(st.relations, (r) => r.kind);
    case "picture":
      return of(st.pictures, (p) => p.sha256);
    case "pdf":
      return of(st.pdfs, (p) => p.sha256);
    case "text":
      return of(st.texts, ({ id: _, at: _at, name: _name, ...x }) => x);
    case "shape":
      return of(st.shapes, (s) => s.kind);
    case "ink":
      return of(st.inks, (k) => [k.pen, k.strokes.length]);
    case "molecule":
      return of(st.molecules3d, (m) => [m.atoms.map((a) => `${a.el}${a.charge ?? ""}`).sort(), m.bonds.length]);
    case "plus":
    case "cycle":
      return "";
  }
}

/** Two molecules in 3D of one compound, whatever their conformers (utils/laidOver3d): asked only of those made of the same. */
function oneCompound(st: EditorState, a: Thing, b: Thing): boolean {
  const of = (t: Thing) => ("thing" in t && t.thing === "molecule" ? st.molecules3d.find((m) => m.id === t.id) : undefined);
  const [m, n] = [of(a), of(b)];
  const stood = (x: NonNullable<typeof m>) => ({ atoms: x.atoms, bonds: x.bonds, stereo: x.stereo, places: x.atoms.flatMap((p) => [p.x, p.y, p.z]) });
  return !m || !n || !!laidOver(stood(m), stood(n));
}

/** Each of `as` with one of `bs`, all of one kind but structures: those that are the same first, and of these the two that lie nearest. */
function byContent(st: EditorState, as: readonly Thing[], bs: readonly Thing[], slides: readonly [Slide, Slide]): [Thing, Thing][] {
  const is = new Map<Thing, string>([...as, ...bs].flatMap((t) => ("thing" in t ? [[t, contentOf(st, t)] as const] : [])));
  const same = (a: Thing, b: Thing) => is.get(a) === is.get(b) && oneCompound(st, a, b);
  let left = as.flatMap((a) => bs.map((b) => ({ a, b, same: same(a, b), off: offOf(st, a, b, slides) }))).sort((p, q) => Number(q.same) - Number(p.same) || p.off - q.off);
  const out: [Thing, Thing][] = [];
  while (left.length) {
    const { a, b } = left[0];
    out.push([a, b]);
    left = left.filter((x) => x.a !== a && x.b !== b);
  }
  return out;
}

const kindOf = (t: Thing): string => ("structure" in t ? "structure" : t.thing);

/** Things by their kinds, in the order they came. */
function byKind(things: readonly Thing[]): Map<string, Thing[]> {
  const of = new Map<string, Thing[]>();
  for (const t of things) of.set(kindOf(t), [...(of.get(kindOf(t)) ?? []), t]);
  return of;
}

/** Those of a slide and those of the next, each kind with its own: structures with the one they make up together, then by what they share, the rest by what they are. One alone on each are a pair, whatever they are. */
function matchedOf(st: EditorState, as: readonly Thing[], bs: readonly Thing[], slides: readonly [Slide, Slide]): [Thing, Thing][] {
  if (as.length === 1 && bs.length === 1) return [[as[0], bs[0]]];
  const theirs = byKind(bs);
  return [...byKind(as)].flatMap(([kind, own]) => {
    const those = theirs.get(kind) ?? [];
    if (kind !== "structure") return byContent(st, own, those, slides);
    const made = byParts(st, own, those);
    const left = (all: readonly Thing[]) => all.filter((t) => !made.some((p) => p.includes(t)));
    return [...made, ...byShare(st, left(own), left(those), slides)];
  });
}

/** Each of `as` with the one of `bs` it shares most with, the pair that shares most first; of those that share as much, the one that moves least on its slide. */
function byShare(st: EditorState, as: readonly Thing[], bs: readonly Thing[], slides: readonly [Slide, Slide]): [Thing, Thing][] {
  const all = as.flatMap((a) =>
    bs.flatMap((b) => {
      const [p, q] = [partOf(st, a), partOf(st, b)];
      return p && q ? [{ a, b, p, q, most: mostShared(p, q), off: offOf(st, a, b, slides), n: null as number | null }] : [];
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

/** What is selected by the slides of the talk they lie on, in its order; none, where one lies on none. */
function selectedOn(st: EditorState, view: Box | null): Map<number, Thing[]> | null {
  const by = new Map<number, Thing[]>();
  for (const t of thingsSelected(st)) {
    const i = placeOf(st, t, view);
    if (i < 0) return null;
    by.set(i, [...(by.get(i) ?? []), t]);
  }
  return new Map([...by].sort(([i], [j]) => i - j));
}

/**
 * What *Morph into* does with what is selected: pairs it (`pairs`), where it is two things on one slide - or two of one kind, or of
 * each of several, or structures one of which the others make up, whatever else is there once -, or some on each of two slides one after the other; waits for the one that a single
 * thing becomes (`from`); else nothing. `matched`, whether several are matched one to one - worked out only as they are paired, not as
 * it is offered.
 */
export function morphOffered(st: EditorState, view: Box | null, matched = false): { pairs: Pairing[] } | { from: Thing } | null {
  if (!talkOf(st.slides).length) return null;
  const on = selectedOn(st, view);
  if (!on?.size) return null;
  const [[i, first], second] = [...on];
  if (!second) {
    if (first.length === 1) return { from: first[0] };
    const kinds = first.length === 2 ? [first] : [...byKind(first).values()].filter((x) => x.length > 1);
    const made = new Map(kinds.flatMap((x) => { const into = x.length > 2 ? madeOfOthers(st, x) : null; return into ? [[x, into] as const] : []; }));
    // (of three of a kind, none of them the others together, no one can say which becomes which)
    if (kinds.some((x) => x.length > 2 && !made.has(x))) return null;
    const pairs = kinds.flatMap((x) => {
      const into = made.get(x);
      return into ? x.filter((t) => t !== into).flatMap((t) => pairingOf(st, t, into, view, true) ?? []) : (pairingOf(st, x[0], x[1], view, false) ?? []);
    });
    return pairs.length ? { pairs } : null;
  }
  if (on.size > 2 || second[0] !== i + 1) return null;
  const talk = talkOf(st.slides);
  const alone = first.length === 1 && second[1].length === 1;
  if (!alone && !first.some((a) => second[1].some((b) => kindOf(a) === kindOf(b)))) return null;
  const two = matched ? matchedOf(st, first, second[1], [talk[i], talk[i + 1]]) : [[first[0], second[1][0]] as const];
  return { pairs: two.map(([from, into]): Pairing => ({ by: "change", slide: talk[i + 1].id, from, into })) };
}

/** What `from` can become, or can become it, on the page as it is. */
export const canBecome = (st: EditorState, from: Thing, view: Box | null): { thing: Thing; box: Box }[] =>
  thingsOnPage(st).flatMap((t) => {
    const box = pairingOf(st, from, t, view, true) ? boxOfThing(st, t) : null;
    return box ? [{ thing: t, box }] : [];
  });

/** `doc` with these paired: a step each, those of one slide all at the one click, or a pair of the talk's coming to a slide - in place of what either was paired with there, but a structure beside those that become the same one already, together with them; `seen`, what is seen of a thing the pairs there name (./stepsOnStacks). */
export function paired(doc: WorkspaceDocument, pairs: readonly Pairing[], seen: (t: Thing) => Thing): WorkspaceDocument {
  const keyOf = thingKeys(doc.model);
  const is = (t: Thing, u: Thing) => keyOf(seen(t)) === keyOf(u);
  return pairs.reduce((d, { by, slide, from, into }, i) => {
    const on = by === "step" ? d.slides?.find((s) => s.id === slide)?.steps?.filter((s) => s.into && is(s.into, into) && !s.things.some((t) => is(t, from)) && canGoInto([...s.things, from], s.into)).pop() : undefined;
    if (on) return joinSlideStep(d, on.id, from);
    if (by === "step") return addSlideStep(d, slide, { motion: "morph", things: [from], into, seconds: MORPH_SECONDS, ...(i ? { start: "with" as const } : {}) });
    const was = d.slides?.find((s) => s.id === slide)?.change;
    const others = (was?.pairs ?? []).filter((p) => !is(p.from, from) && (!is(p.into, into) || canGoInto([p.from, from], into)));
    return changeToSlide(d, slide, { ...was, pairs: [...others, { from, into }] });
  }, doc);
}

/** `doc` with a step's two things the other way round; as it was, where several become one by it. */
export function turnedRound(doc: WorkspaceDocument, step: number): WorkspaceDocument {
  const slides = doc.slides?.map((s) => {
    const was = s.steps?.find((x) => x.id === step && x.into !== undefined && x.things.length === 1);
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

/** What is seen on a slide once its steps are done: each thing whose middle lies in it, the arrows on its atoms too, but those its steps have taken away by then, and a stack's molecules out of sight. */
export function endsWith(st: EditorState, slide: Slide): Thing[] {
  const keyOf = thingKeys(st.model);
  const steps = stepsOnStacks(st)(slide.steps ?? []);
  const there = shownAt(steps, clickCount(steps), keyOf);
  const outOfSight = hiddenInStacks(st.molecules3d, st.stacksShown);
  const onAtoms = st.relations.map(({ id }): Thing => ({ thing: "relation", id }));
  return [...thingsOnPage(st), ...onAtoms].filter((t) => there.get(keyOf(t)) !== false && !("thing" in t && t.thing === "molecule" && outOfSight.has(t.id)) && liesIn(st, t, slide));
}

/** How far apart a slide and its copy stand, as a share of its width. */
const APART = 1 / 8;

/** Where the copy of a slide goes: beside it, to the right, as far on as it is clear of every other slide and of all there is on the page. */
export function besideSlide(st: EditorState, slide: Slide): { x: number; y: number } {
  // (nor what is copied with it into a conversation's frame)
  const taken = [...conversationRooms(st), ...st.slides.filter((s) => s.id !== slide.id).map(boxOf), ...thingsOnPage(st).flatMap((t) => boxOfThing(st, t) ?? [])];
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
 * `doc` with slide `copy` - a copy of `slide` just put down, `copied` the things of it by what they were copied from - next after it in
 * the talk, come to by a fade, each becoming its copy; and what the slide after them had of `slide`'s, it has of the copy's (`seen`, as
 * in `paired`).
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
