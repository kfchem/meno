/**
 * What happens on a slide while it is shown, step by step (docs/PRESENTING.md, *Steps*): its things fade in or out, or one goes over
 * into another, as the talk is clicked on - and how the talk comes to the slide from the one before it. The steps' clicks and
 * lengths, and what is there after each click, worked out; and the steps as the workspace's document keeps them: settled as each
 * edit leaves the page, added, changed, put in order and taken away, and named as a file or a copy has them.
 *
 * A thing is named as references name things (lib/chem/reference): a structure by one of its atoms, any other by its kind and id.
 * Pure: no DOM, no store.
 */
import { referencesSettled, refText, type RefPage } from "../../../../lib/chem/reference";
import type { WorkspaceDocument } from "../document";
import type { ChangeOf, Model, Slide, SlideCarried, SlideChange, SlideNaming, SlideStep, StepMotion, StepOf, StepStart, Thing, ThingAt, ThingKind } from "../store/types";
import { leftOut } from "../utils/readNotes";
import { refPageOf } from "../utils/relations";
import { structuresOf } from "../workflow/entries";

/** How long a new step takes, and a change of slide by fading, in seconds; and the least and the most either can. */
export const STEP_SECONDS = 0.5;
export const SECONDS_RANGE = [0.1, 60] as const;

/** What the talk does with a thing alone, as the list and the menus offer it, each for the other in a step's own row. A step that makes one thing another is of two (./pairs). */
export const MOTIONS_OFFERED: readonly StepMotion[] = ["in", "out"];

/** What a step does, and when it starts, as they are said. */
export const MOTION_SAID: Record<StepMotion, string> = { in: "Fade in", out: "Fade out", morph: "Morph" };
export const MORPH_INTO = "Morph into…";
export const START_SAID: Record<StepStart, string> = { click: "On click", with: "With the one before", after: "After the one before", come: "After the slide comes" };

const MOTIONS: readonly StepMotion[] = ["in", "out", "morph"];
const STARTS: readonly StepStart[] = ["click", "with", "after", "come"];

/** Every kind a step can name besides a structure, and where the page keeps its things of that kind: of the texts, those whose sheet lies on it. */
const THINGS_OF: Record<ThingKind, (page: StepPage) => readonly { id: number }[]> = {
  molecule: (p) => p.molecules3d ?? NONE,
  picture: (p) => p.pictures ?? NONE,
  pdf: (p) => p.pdfs ?? NONE,
  text: (p) => p.texts ?? NONE,
  arrow: (p) => p.arrows ?? NONE,
  plus: (p) => p.pluses ?? NONE,
  caption: (p) => p.captions ?? NONE,
  shape: (p) => p.shapes ?? NONE,
  ink: (p) => p.inks ?? NONE,
  cycle: (p) => p.cycles ?? NONE,
  relation: (p) => p.relations ?? NONE,
};
const NONE: readonly { id: number }[] = [];
export const THING_KINDS = Object.keys(THINGS_OF) as ThingKind[];

/** What of a page the things its slides' steps name are found on. */
export type StepPage = { model: Pick<Model, "atoms" | "bonds"> } & Partial<
  Pick<WorkspaceDocument, "molecules3d" | "pictures" | "pdfs" | "texts" | "textsLost" | "arrows" | "pluses" | "captions" | "shapes" | "inks" | "cycles" | "relations">
>;

/** Seconds as a step keeps them: to a tenth, within what one can take. */
export const secondsWithin = (s: number): number => Math.min(SECONDS_RANGE[1], Math.max(SECONDS_RANGE[0], Math.round(s * 10) / 10));

// --- clicks and lengths --------------------------------------------------------------

/** The starts a step can be given, by whether it is its slide's first: the first has none before it, and only it follows the slide's own coming. */
export const startsOffered = (first: boolean): readonly StepStart[] => (first ? ["click", "come"] : ["click", "with", "after"]);

/**
 * What a slide's step waits for, as the talk takes it. The first, a click, or the slide's coming: there is no step before it,
 * whatever it says. Any other that says the slide's coming - it was the first, and was moved - the step before it.
 */
export function startOf(steps: readonly Pick<StepOf<unknown>, "start">[], i: number): StepStart {
  const said = steps[i].start;
  if (i === 0) return said === "come" ? "come" : "click";
  return said === "come" ? "after" : said;
}

/** Which click of its slide brings each step, from 1 - or 0, those that run by themselves once the slide has come: its first, if it does, and what goes with or after it. */
export function clicksOf(steps: readonly Pick<StepOf<unknown>, "start">[]): number[] {
  let click = 0;
  return steps.map((_, i) => (startOf(steps, i) === "click" ? ++click : click));
}

/** How many clicks a slide's steps take. */
export const clickCount = (steps: readonly Pick<StepOf<unknown>, "start">[]): number => Math.max(0, ...clicksOf(steps));

/**
 * When each step runs, in seconds from the click that brings it: one *with* the step before begins as that one does, one *after* it
 * once everything before it on that click is over.
 */
export function timesOf(steps: readonly Pick<StepOf<unknown>, "start" | "seconds">[]): { from: number; to: number }[] {
  let over = 0;
  let from = 0;
  return steps.map((s, i) => {
    const start = startOf(steps, i);
    if (start === "click" || start === "come") over = 0;
    if (start !== "with") from = over;
    over = Math.max(over, from + s.seconds);
    return { from, to: from + s.seconds };
  });
}

/** How long each click of a slide lasts, in seconds, until all it brought is over: by click, that of 0 what runs by itself as the slide comes. */
export function lengthsOf(steps: readonly Pick<StepOf<unknown>, "start" | "seconds">[]): number[] {
  const clicks = clicksOf(steps);
  const out: number[] = Array.from({ length: clickCount(steps) + 1 }, () => 0);
  timesOf(steps).forEach(({ to }, i) => (out[clicks[i]] = Math.max(out[clicks[i]], to)));
  return out;
}

/** What a slide's place in its steps is as the talk comes to it: before what runs by itself, where its first step does; else before its first click. */
export const asItComes = (steps: readonly Pick<StepOf<unknown>, "start">[]): number => (steps.length && startOf(steps, 0) === "come" ? -1 : 0);

/** Everything a step names: what it shows, takes away or turns, and what that turns into. */
export const thingsNamed = <T>(s: Pick<StepOf<T>, "things" | "into">): T[] => (s.into === undefined ? [...s.things] : [...s.things, s.into]);

/** Whether these can go over into `into` in one step: one thing, whatever it is, or several structures into one structure. */
export const canGoInto = (things: readonly (Thing | ThingAt)[], into: Thing | ThingAt | null | undefined): boolean => !!into && (things.length === 1 || (things.length > 1 && [...things, into].every((t) => "structure" in t)));

/**
 * Whether each thing a slide's steps name is there once `click` clicks are done, by its key (`keyOf`: `thingKeys`): after 0, what
 * runs by itself as the slide comes is done too; at -1, nothing is yet (`asItComes`). Before its first step, a thing that step brings - by a fade in, or as what another goes over into - is not there, and
 * one it takes away is. What no step names is not among them: it is there all along.
 */
export function shownAt<T>(steps: readonly StepOf<T>[], click: number, keyOf: (t: T) => string): Map<string, boolean> {
  const there = new Map<string, boolean>();
  const clicks = clicksOf(steps);
  const firstly = (t: T, is: boolean) => there.has(keyOf(t)) || there.set(keyOf(t), is);
  for (const s of steps) {
    for (const t of s.things) firstly(t, s.motion !== "in");
    if (s.into !== undefined) firstly(s.into, false);
  }
  steps.forEach((s, i) => {
    if (clicks[i] > click) return;
    for (const t of s.things) there.set(keyOf(t), s.motion === "in");
    if (s.into !== undefined) there.set(keyOf(s.into), true);
  });
  return there;
}

// --- the things named ----------------------------------------------------------------

type Drawing = Pick<Model, "atoms" | "bonds">;

/** Whether two states of the drawing have the same structures: the same atoms and bonds, and the same parts joined - wherever they lie. Its bonds are one list until one is changed. */
const sameStructures = (a: Drawing, b: Drawing): boolean =>
  a.atoms === b.atoms ? a.bonds === b.bonds : a.bonds === b.bonds && a.atoms.length === b.atoms.length && a.atoms.every((x, i) => x.id === b.atoms[i].id && x.joined === b.atoms[i].joined);

const roots = new WeakMap<object, { drawing: Drawing; of: Map<number, number> }>();

/** Each atom's structure, by the lowest id of its atoms: worked out once while the structures are the same, though they are moved. */
export function structureNames(drawing: Drawing): Map<number, number> {
  const had = roots.get(drawing.bonds);
  if (had && sameStructures(had.drawing, drawing)) {
    // (asked of the same drawing again: known at once)
    had.drawing = drawing;
    return had.of;
  }
  const of = new Map<number, number>();
  for (const s of structuresOf(drawing as Model)) {
    const name = s.reduce((p, q) => Math.min(p, q));
    for (const id of s) of.set(id, name);
  }
  roots.set(drawing.bonds, { drawing, of });
  return of;
}

/** What names each thing the same however it is named: a structure's two atoms, each naming it, one key. */
export function thingKeys(drawing: Drawing): (t: Thing) => string {
  const of = structureNames(drawing);
  return (t) => ("structure" in t ? `structure:${of.get(t.structure) ?? t.structure}` : refText(t));
}

/** Whether two lists of things not there, by their keys, in order, are one. */
export const sameAway = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((k, i) => k === b[i]);

/** `things`, each once, however named, in their order. */
export function eachOnce(things: readonly Thing[], drawing: Drawing): Thing[] {
  const keyOf = thingKeys(drawing);
  const seen = new Set<string>();
  return things.filter((t) => !seen.has(keyOf(t)) && !!seen.add(keyOf(t)));
}

/** Whether a slide has any step, or says how the talk comes to it. */
export const hasSteps = (s: Pick<Slide, "steps" | "change"> | Pick<SlideCarried, "steps" | "change">): boolean => !!s.steps?.length || !!s.change;

/** Everything a slide's steps, and the talk's coming to it, name. */
export const namedOn = <T>(s: { steps?: readonly StepOf<T>[]; change?: ChangeOf<T> }): T[] => [
  ...(s.steps ?? []).flatMap((x) => thingsNamed(x)),
  ...(s.change?.pairs ?? []).flatMap((p) => [p.from, p.into]),
];

/** What a thing is now named: another name, several - each of them now stands for it - or none. */
type Named<U> = U | readonly U[] | null;

/**
 * A slide's steps and its coming with each thing named as `to` names it, and each it names no more left out: a step with nothing left
 * to show goes, and a morph, or a pair of a change, with either side gone - or with its two sides now one (`one`); of several that become
 * one together, those left do. Where several stand for a thing, a step has them all, each once (`once`); one that becomes another, or that
 * something becomes, the first.
 */
function renamed<T, U, S extends { steps?: readonly StepOf<T>[]; change?: ChangeOf<T> }>(
  slide: S,
  to: (t: T) => Named<U>,
  one: (a: U, b: U) => boolean = () => false,
  once: (things: U[]) => U[] = (things) => things,
) {
  const { steps: was, change: had, ...rest } = slide;
  const each = (t: T): readonly U[] => [to(t) ?? []].flat() as U[];
  const pair = (from: T, into: T) => {
    const [a, b] = [each(from)[0], each(into)[0]];
    return a && b && !one(a, b) ? { from: a, into: b } : null;
  };
  const steps = (was ?? []).flatMap((s): StepOf<U>[] => {
    const { things: _t, into: _i, ...own } = s;
    if (s.motion !== "morph") {
      const things = once(s.things.flatMap(each));
      return things.length ? [{ ...own, things }] : [];
    }
    const its = s.into === undefined ? [] : s.things.flatMap((t) => pair(t, s.into!) ?? []);
    return its.length ? [{ ...own, things: once(its.map((p) => p.from)), into: its[0].into }] : [];
  });
  const pairs = (had?.pairs ?? []).flatMap((p) => pair(p.from, p.into) ?? []);
  const change: ChangeOf<U> = { ...(had?.fade ? { fade: had.fade } : {}), ...(pairs.length ? { pairs } : {}) };
  return { ...rest, ...(steps.length ? { steps } : {}), ...(change.fade || change.pairs ? { change } : {}) } as Omit<S, "steps" | "change"> & { steps?: StepOf<U>[]; change?: ChangeOf<U> };
}

/** Whether a page has a thing: a structure's atom, or one of that kind with that id - a text, with its sheet on the page. */
export function standsOn(page: StepPage): (t: Thing) => boolean {
  const lists = new Map<string, Set<number>>();
  const idsOf = (key: string, list: () => Iterable<number>) => {
    let ids = lists.get(key);
    if (!ids) lists.set(key, (ids = new Set(list())));
    return ids;
  };
  return (t) => {
    if ("structure" in t) return idsOf("structure", () => page.model.atoms.map((a) => a.id)).has(t.structure);
    // (a text's sheet, taken off the page, leaves its text in the column: a talk shows the page. One that could not be read keeps its place, and its steps)
    if (t.thing === "text") return idsOf("text", () => [...(page.texts ?? []), ...(page.textsLost ?? [])].flatMap((x) => (x.at ? [x.id] : []))).has(t.id);
    return idsOf(t.thing, () => THINGS_OF[t.thing](page).map((x) => x.id)).has(t.id);
  };
}

// --- one thing put in the place of another -------------------------------------------

/**
 * What an edit put in the place of a thing of the page it took away: `was`, all that names the old one - each atom of a structure -
 * and `now`, what stands for it: one, several, or none.
 */
export type PutInPlace = { was: readonly Thing[]; now: readonly Thing[] };

/** A structure as `PutInPlace` has it: by each of its atoms. */
export const byItsAtoms = (atoms: Iterable<number>): Thing[] => [...atoms].map((structure) => ({ structure }));

/**
 * How many steps of a slide, and pairs of a change of slide, the edit under way has left without something they showed, as nothing
 * stands for it (`putInPlace`): by the slide as it is so far. And once the edit is settled, how many of all its slides (`stepsLost`),
 * by the slides as it leaves them: so that it is the page's to say of that edit alone, and never a file's.
 */
const losing = new WeakMap<Slide, number>();
const lost = new WeakMap<readonly Slide[], number>();

/** `slide` in the place of `was`, and `more` of its steps having lost something in the edit under way. */
function losingToo(slide: Slide, was: Slide, more = 0): Slide {
  const n = (losing.get(was) ?? 0) + more;
  if (n) losing.set(slide, n);
  return slide;
}

/** The edit under way settled: what its slides' steps have lost, its own. */
function lossesTold(doc: WorkspaceDocument): WorkspaceDocument {
  let n = 0;
  for (const s of doc.slides ?? []) {
    n += losing.get(s) ?? 0;
    losing.delete(s);
  }
  if (n) lost.set(doc.slides!, n);
  return doc;
}

/** How many steps the edit from `before` to `doc` left without something they showed, nothing standing for it (`putInPlace`): what the chemist did not ask for, and cannot see on the page. */
export const stepsLost = (doc: Pick<WorkspaceDocument, "slides">, before: Pick<WorkspaceDocument, "slides">): number =>
  !doc.slides || doc.slides === before.slides ? 0 : (lost.get(doc.slides) ?? 0);

/** How the page says them, once: undone, they are back with what they showed. */
export const stepsLostSaid = (n: number): { title: string; text: string } => ({
  title: "Slide steps",
  text:
    n === 1
      ? "A step on a slide showed something that is no longer on the page, and nothing has taken its place. Undo brings it back."
      : `${n} steps on slides showed things that are no longer on the page, and nothing has taken their place. Undo brings them back.`,
});

/** How the page says the steps a slide pasted is without: what they showed did not come with it, and is not where it is pasted. */
export const stepsNotPastedSaid = (n: number): { title: string; text: string } => ({
  title: "Slide steps",
  text:
    n === 1
      ? "A step of the slide pasted showed something that did not come with it and is not on this page."
      : `${n} steps of what was pasted showed things that did not come with it and are not on this page.`,
});

/** How many of a slide's steps, and of the pairs of its change of slide, name something `has` does not have. */
export const stepsWithout = (slide: Slide, has: (t: Thing) => boolean): number =>
  (slide.steps ?? []).filter((s) => !thingsNamed(s).every(has)).length + (slide.change?.pairs ?? []).filter((p) => !(has(p.from) && has(p.into))).length;

/** Of some things of the page `before`, those that `now`, an edit of it, no longer has: a structure, with every atom of it gone. */
function goneOf(things: readonly Thing[], now: StepPage, before: StepPage): Thing[] {
  const [stood, stands] = [standsOn(before), standsOn(now)];
  const gone = things.filter((t) => !stands(t) && stood(t));
  if (!gone.some((t) => "structure" in t)) return gone;
  const nameOf = structureNames(before.model);
  const left = new Set(now.model.atoms.flatMap((a) => nameOf.get(a.id) ?? []));
  return gone.filter((t) => !("structure" in t) || !left.has(nameOf.get(t.structure)!));
}

/** The things of a page's own that its slides' steps name and `doc`, an edit of it, no longer has. */
export const thingsGone = (doc: WorkspaceDocument, before: WorkspaceDocument): Thing[] =>
  doc.slides?.some(hasSteps) ? goneOf(doc.slides.flatMap((s) => namedOn<Thing>(s)), doc, before) : [];

/** A page with its slides. */
type SlidesPage = StepPage & Pick<WorkspaceDocument, "slides">;

/**
 * What an edit left of the steps of the slides there still: how many of them - and of the pairs of a change of slide - are gone, and
 * how many show less than they did, something they showed being gone from the page. What is said of an edit the person did not make
 * themselves (../conversation/changesSaid).
 */
export function stepsLess(was: SlidesPage, now: SlidesPage): { gone: number; less: number } {
  const out = { gone: 0, less: 0 };
  if (was.slides === now.slides) return out;
  const slides = new Map((now.slides ?? []).map((s) => [s.id, s]));
  const fewer: SlideStep[] = [];
  for (const slide of was.slides ?? []) {
    const left = slides.get(slide.id);
    if (!left || left === slide) continue;
    const steps = new Map((left.steps ?? []).map((s) => [s.id, s]));
    for (const s of slide.steps ?? []) {
      const n = steps.get(s.id)?.things.length ?? 0;
      if (!n) out.gone++;
      else if (n < s.things.length) fewer.push(s);
    }
    out.gone += Math.max(0, (slide.change?.pairs?.length ?? 0) - (left.change?.pairs?.length ?? 0));
  }
  // (two structures made one are one thing of a step: it shows no less)
  const gone = new Set(goneOf(fewer.flatMap((s) => s.things), now, was).map(refText));
  out.less = fewer.filter((s) => s.things.some((t) => gone.has(refText(t)))).length;
  return out;
}

/**
 * `doc`, in which an edit took things away and put others in their place, with its slides' steps on what now stands for each: the
 * one rule for every such edit, which says it itself, as nothing on the page does (`slideStepsSettled` sees a thing gone, and
 * another come). A thing nothing stands for leaves its steps as a deleted one does, and is counted (`stepsLost`). As it was where
 * no step names any of them.
 */
export function putInPlace(doc: WorkspaceDocument, pairs: () => Iterable<PutInPlace>): WorkspaceDocument {
  const slides = doc.slides;
  if (!slides?.some(hasSteps)) return doc;
  const named = new Set(slides.flatMap((s) => namedOn<Thing>(s)).map(refText));
  const now = new Map<string, readonly Thing[]>();
  for (const p of pairs()) for (const t of p.was) if (named.has(refText(t))) now.set(refText(t), p.now);
  if (!now.size) return doc;
  const to = (t: Thing): readonly Thing[] => now.get(refText(t)) ?? [t];
  const keyOf = thingKeys(doc.model);
  const one = (a: Thing, b: Thing) => keyOf(a) === keyOf(b);
  const short = (things: readonly Thing[], into?: Thing) => things.some((t) => !to(t).length) || (into !== undefined && (!to(into).length || things.some((t) => one(to(t)[0], to(into)[0]))));
  const less = (s: Slide) => (s.steps ?? []).filter((x) => short(x.things, x.into)).length + (s.change?.pairs ?? []).filter((p) => short([p.from], p.into)).length;
  const touched = (s: Slide) => namedOn<Thing>(s).some((t) => now.has(refText(t)));
  return { ...doc, slides: slides.map((s) => (touched(s) ? losingToo(renamed(s, to, one, (things) => eachOnce(things, doc.model)) as Slide, s, less(s)) : s)) };
}

/** A drawing as a structure's name is settled on it: its structures worked out too. */
const withStructures = (model: Drawing): RefPage => ({ ...refPageOf(model), structures: structuresOf(model as Model) });

/** Of the stack a thing stood in on `page` - molecules in 3D, or records drawn flat, one shown at a time -, the first other that `stands` still: a step on one of a stack is on the stack (./stepsOnStacks). */
function leftOfItsStack(t: Thing, page: Pick<WorkspaceDocument, "model" | "molecules3d">, stands: (t: Thing) => boolean): Thing | null {
  if ("thing" in t) {
    const stack = t.thing === "molecule" ? page.molecules3d?.find((m) => m.id === t.id)?.stack : undefined;
    const next = stack && !stack.spread && page.molecules3d?.find((m) => m.stack?.id === stack.id && stands({ thing: "molecule", id: m.id }));
    return next ? { thing: "molecule", id: next.id } : null;
  }
  const stack = page.model.atoms.find((a) => a.id === t.structure)?.stack;
  const next = stack && !stack.spread && page.model.atoms.find((a) => a.stack?.id === stack.id && a.stack.record !== stack.record && stands({ structure: a.id }));
  return next ? { structure: next.id } : null;
}

/**
 * `doc` - made by an edit of `before` - with its slides' steps as they stand after it: a thing deleted leaves its steps, and a step
 * with nothing left goes, in that edit's own step, so that one Undo brings both back. A structure is the same as long as an atom of
 * it is there: its naming atom gone, it is named by another; cut in two, its steps stay with the piece that has the atom they name
 * (lib/chem/reference `referencesSettled`). One of a stack is the same as long as anything of the stack is there. A morph whose two
 * structures were joined into one goes. As it was where nothing they name changed.
 */
export const slideStepsSettled = (doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument => lossesTold(stepsSettled(doc, before));

function stepsSettled(doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument {
  const slides = doc.slides;
  if (!slides?.some(hasSteps)) return doc;
  const drawn = sameStructures(doc.model, before.model);
  if (drawn && slides === before.slides && doc.textsLost === before.textsLost && THING_KINDS.every((k) => THINGS_OF[k](doc) === THINGS_OF[k](before))) return doc;
  const stands = standsOn(doc);
  // (only what the page had before is followed to where it now is: a file opened over it names its own atoms, and one that is not there is none)
  let had: Set<string> | null = null;
  const known = (t: Thing) => (had ??= new Set((before.slides ?? []).flatMap((s) => namedOn<Thing>(s)).map(refText))).has(refText(t));
  let pages: [RefPage, RefPage] | null = null;
  const now = new Map<string, Thing | null>();
  for (const t of slides.flatMap((s) => namedOn<Thing>(s))) {
    if (stands(t) || now.has(refText(t))) continue;
    let next: Thing | null = null;
    if ("structure" in t && known(t)) {
      pages ??= [withStructures(before.model), withStructures(doc.model)];
      next = referencesSettled([t], pages[0], pages[1])[0] as Thing | null;
    }
    now.set(refText(t), next ?? (known(t) ? leftOfItsStack(t, before, stands) : null));
  }
  // (the structures' names worked out only for a morph between two)
  const pairsOf = (s: Slide) => [...(s.steps ?? []).flatMap((x) => (x.into ? x.things.map((t) => [t, x.into!] as const) : [])), ...(s.change?.pairs ?? []).map((p) => [p.from, p.into] as const)];
  const one = (a: Thing, b: Thing) => ("structure" in a && "structure" in b ? thingKeys(doc.model)(a) === thingKeys(doc.model)(b) : refText(a) === refText(b));
  const to = (t: Thing) => (now.has(refText(t)) ? now.get(refText(t))! : t);
  const touched = (s: Slide) => namedOn<Thing>(s).some((t) => now.has(refText(t))) || pairsOf(s).some(([a, b]) => one(a, b));
  if (!slides.some(touched)) return doc;
  return { ...doc, slides: slides.map((s) => (touched(s) ? losingToo(renamed(s, to, one, (things) => eachOnce(things, doc.model)) as Slide, s) : s)) };
}

/**
 * `doc` as it stays when a file's drawing takes the place of the page's: its slides' steps on the structures, molecules in 3D and
 * marks it replaces gone - its own atoms may have the same ids, and stand for none of them.
 */
export function withoutDrawing(doc: WorkspaceDocument): WorkspaceDocument {
  // (each kind as the page's own goes or stays: ../document `AS_REPLACED`)
  const stays: Record<ThingKind, boolean> = { picture: true, pdf: true, text: true, ink: true, molecule: false, arrow: false, plus: false, caption: false, shape: false, cycle: false, relation: false };
  return putInPlace(doc, () => (doc.slides ?? []).flatMap((s) => namedOn<Thing>(s)).flatMap((t) => ("thing" in t && stays[t.thing] ? [] : [{ was: [t], now: [] }])));
}

// --- the steps of a slide, changed ---------------------------------------------------

/** The id the next step added is given: one past the largest there is, over all the slides. */
export const nextStepId = (slides: readonly Slide[] | undefined): number => 1 + Math.max(0, ...(slides ?? []).flatMap((s) => (s.steps ?? []).map((x) => x.id)));

/** `doc` with one slide as `to` leaves it: itself where that is as it was. */
function withSlide(doc: WorkspaceDocument, of: (s: Slide) => boolean, to: (s: Slide) => Slide): WorkspaceDocument {
  const was = doc.slides?.find(of);
  const next = was && to(was);
  return !was || next === was ? doc : { ...doc, slides: doc.slides!.map((s) => (s === was ? next! : s)) };
}

const withSteps = (slide: Slide, steps: readonly SlideStep[]): Slide => {
  const { steps: _, ...rest } = slide;
  return steps.length ? { ...rest, steps } : rest;
};
const ofStep = (id: number) => (s: Slide) => !!s.steps?.some((x) => x.id === id);

/** `doc` with a step added to a slide, after its others. A print frame has none; nor is a step of nothing one. */
export function addSlideStep(doc: WorkspaceDocument, slide: number, step: Pick<StepOf<Thing>, "motion" | "things" | "into"> & Partial<StepOf<Thing>>): WorkspaceDocument {
  const things = eachOnce(step.things, doc.model);
  if (!things.length || (step.motion === "morph") !== (step.into !== undefined) || (step.motion === "morph" && !canGoInto(things, step.into))) return doc;
  const id = nextStepId(doc.slides);
  return withSlide(doc, (s) => s.id === slide && !s.paper, (s) => withSteps(s, [...(s.steps ?? []), { start: "click", ...step, things, seconds: secondsWithin(step.seconds ?? STEP_SECONDS), id }]));
}

/** `doc` with another that becomes what a morph's things do, together with them; and with one of several taken off it again. */
export const joinSlideStep = (doc: WorkspaceDocument, id: number, thing: Thing): WorkspaceDocument => withStepOn(doc, id, (was) => eachOnce([...was.things, thing], doc.model));
export const leaveSlideStep = (doc: WorkspaceDocument, id: number, thing: Thing): WorkspaceDocument => {
  const keyOf = thingKeys(doc.model);
  return withStepOn(doc, id, (was) => was.things.filter((t) => keyOf(t) !== keyOf(thing)));
};

/** `doc` with a morph of these things instead: as it was where they are as many, or cannot be. */
function withStepOn(doc: WorkspaceDocument, id: number, to: (was: SlideStep) => Thing[]): WorkspaceDocument {
  return withSlide(doc, ofStep(id), (slide) => {
    const was = slide.steps!.find((x) => x.id === id)!;
    const things = to(was);
    return things.length === was.things.length || !canGoInto(things, was.into) ? slide : withSteps(slide, slide.steps!.map((x) => (x === was ? { ...was, things } : x)));
  });
}

/** `doc` with a step's start, length or motion another - its motion only between fading in and out: a morph is of two things. */
export function changeSlideStep(doc: WorkspaceDocument, id: number, patch: Partial<Pick<SlideStep, "start" | "seconds" | "motion">>): WorkspaceDocument {
  return withSlide(doc, ofStep(id), (slide) => {
    const was = slide.steps!.find((x) => x.id === id)!;
    if (patch.motion && (patch.motion === "morph") !== (was.motion === "morph")) return slide;
    if (patch.seconds !== undefined && !Number.isFinite(patch.seconds)) return slide;
    const next = { ...was, ...patch, ...(patch.seconds !== undefined ? { seconds: secondsWithin(patch.seconds) } : {}) };
    const same = next.start === was.start && next.seconds === was.seconds && next.motion === was.motion;
    return same ? slide : withSteps(slide, slide.steps!.map((x) => (x === was ? next : x)));
  });
}

/** `doc` with a step at `to` among its slide's, from 0 - the others moving up or down one. */
export function orderSlideStep(doc: WorkspaceDocument, id: number, to: number): WorkspaceDocument {
  return withSlide(doc, ofStep(id), (slide) => {
    const steps = slide.steps!;
    const from = steps.findIndex((x) => x.id === id);
    const at = Math.max(0, Math.min(steps.length - 1, Math.round(to)));
    if (at === from) return slide;
    const rest = steps.filter((x) => x.id !== id);
    return withSteps(slide, [...rest.slice(0, at), steps[from], ...rest.slice(at)]);
  });
}

/** `doc` without a step. */
export const removeSlideStep = (doc: WorkspaceDocument, id: number): WorkspaceDocument => withSlide(doc, ofStep(id), (slide) => withSteps(slide, slide.steps!.filter((x) => x.id !== id)));

/** `doc` with the talk's coming to a slide another: `null`, the view's move as ever. */
export function changeToSlide(doc: WorkspaceDocument, slide: number, change: SlideChange | null): WorkspaceDocument {
  return withSlide(doc, (s) => s.id === slide && !s.paper, (s) => {
    const { change: was, ...rest } = s;
    const fade = change?.fade === undefined ? undefined : secondsWithin(change.fade);
    const next: SlideChange = { ...(fade ? { fade } : {}), ...(change?.pairs?.length ? { pairs: change.pairs } : {}) };
    if (JSON.stringify(next) === JSON.stringify(was ?? {})) return s;
    return next.fade || next.pairs ? { ...rest, change: next } : rest;
  });
}

// --- in a file, and in a copy --------------------------------------------------------

/**
 * How the things of a file or a copy are named there: a structure by its atom - as `atom` gives it: another of its atoms, where the
 * naming one did not come along - and any other by its place in its list (`lists`, by id, in the order written). None, where the
 * file or copy does not have it.
 */
export function thingAt(atom: (id: number) => number | undefined, lists: Partial<Record<ThingKind, readonly { id: number }[]>>): (t: Thing) => ThingAt | null {
  const at = new Map<ThingKind, Map<number, number>>();
  return (t) => {
    if ("structure" in t) {
      const id = atom(t.structure);
      return id === undefined ? null : { structure: id };
    }
    let places = at.get(t.thing);
    if (!places) at.set(t.thing, (places = new Map((lists[t.thing] ?? []).map((x, i) => [x.id, i]))));
    const i = places.get(t.id);
    return i === undefined ? null : { thing: t.thing, at: i };
  };
}

/** A slide as a file or a copy has it, its steps' things named by `to` (`thingAt`): the slide itself, where it has no steps. A step's own id is the page's, and not written. */
export function slideCarried<T = ThingAt>(slide: Slide, to: (t: Thing) => T | null): SlideNaming<T> {
  if (!hasSteps(slide)) return slide as SlideNaming<T>;
  const steps = slide.steps?.map(({ id: _, ...s }) => s);
  return renamed({ ...slide, ...(steps ? { steps } : {}) } as Omit<Slide, "steps"> & { steps?: StepOf<Thing>[] }, to);
}

/** How the page names what a file or a copy names: a structure by its atom's id here (`atom`), any other by the id of the one at that place in `lists`. */
export const thingOpened =
  (atom: (id: number) => number | undefined, lists: Partial<Record<ThingKind, readonly { id: number }[]>>) =>
  (t: ThingAt): Thing | null => {
    const id = "structure" in t ? atom(t.structure) : lists[t.thing]?.[t.at]?.id;
    return id === undefined ? null : "structure" in t ? { structure: id } : { thing: t.thing, id };
  };

/**
 * How a slide cut and pasted on the page it was cut from has its steps: `slide`, as it was on the page, with each thing cut with it by
 * its place among those `copied` (`thingAt`) that `were` pasted, and each left on the page by its name there now (`left`) - which
 * `pasted` then reads: the one that came with it, or the one there still.
 */
export const slideCut = (slide: Slide, copied: (t: Thing) => ThingAt | null, were: (t: ThingAt) => ThingAt | null, left: (t: Thing) => Thing): SlideNaming<ThingAt | Thing> =>
  slideCarried<ThingAt | Thing>(slide, (t) => {
    const at = copied(t);
    return (at && were(at)) ?? left(t);
  });

/** What a thing of `model` is named by once an atom it was named by is gone: a structure, by the first of the atoms it had there that `has` still has. */
export function leftNamed(model: Drawing): (t: Thing, has: (t: Thing) => boolean) => Thing {
  const nameOf = structureNames(model);
  const atoms = model.atoms.map((a) => a.id);
  return (t, has) => {
    if (!("structure" in t) || has(t)) return t;
    const left = atoms.find((id) => nameOf.get(id) === nameOf.get(t.structure) && has({ structure: id }));
    return left === undefined ? t : { structure: left };
  };
}

/** How the page names what `slideCut` names: what was `pasted` (`thingOpened`), and else by its own name - what is not there any more leaves the steps as they settle. */
export const thingBack =
  (pasted: (t: ThingAt) => Thing | null) =>
  (t: ThingAt | Thing): Thing | null =>
    "id" in t ? t : (pasted(t) ?? ("at" in t ? null : t));

/** A page's things of each kind, in the order it keeps them - only those put after `before` had its own, where given: what a paste put down. */
export function thingLists(page: StepPage, before?: StepPage): Record<ThingKind, readonly { id: number }[]> {
  const of = (k: ThingKind) => THINGS_OF[k](page).slice(before ? THINGS_OF[k](before).length : 0);
  return Object.fromEntries(THING_KINDS.map((k) => [k, of(k)] as const)) as unknown as Record<ThingKind, readonly { id: number }[]>;
}

/** A slide of a file or a copy as the page has it, its steps' things named by `to` and its steps numbered from `first`. */
export function slideOpened<T, S extends Omit<SlideNaming<T>, "id">>(slide: S, to: (t: T) => Thing | null, first: number): Omit<S, "steps" | "change"> & Pick<Slide, "steps" | "change"> {
  const { steps, ...rest } = renamed(slide, to);
  return { ...rest, ...(steps ? { steps: steps.map((s, i) => ({ ...s, id: first + i })) } : {}) } as Omit<S, "steps" | "change"> & Pick<Slide, "steps" | "change">;
}

/**
 * What names a place in the lists of a file or a copy as they were read, given which places of each kind were (`at`, in order): a
 * thing that was not read is none, and those after it move up. A kind `at` does not say is left for whoever reads it.
 */
export const placedAgain =
  (at: Partial<Record<ThingKind, readonly number[]>>) =>
  (t: ThingAt): ThingAt | null => {
    if ("structure" in t || !at[t.thing]) return t;
    const i = at[t.thing]!.indexOf(t.at);
    return i < 0 ? null : { thing: t.thing, at: i };
  };

/**
 * A carried slide with its things named by `to`, and what it names none for said as left out: a step, or a pair of a change, left with
 * nothing for it; and of a step that has others, each thing - of a morph, unless it is what the others become.
 */
export function slideReplaced(slide: SlideCarried, to: (t: ThingAt) => ThingAt | null): SlideCarried {
  if (!hasSteps(slide)) return slide;
  const none = (things: readonly ThingAt[]) => things.filter((t) => !to(t)).length;
  for (const s of slide.steps ?? []) unread(s.into && !to(s.into) ? s.things.length : none(s.things), s.things.length);
  for (const p of slide.change?.pairs ?? []) unread(none([p.from, p.into]), 1);
  return renamed(slide, to);
}

/** `n` of a step's things that do not read, said as left out: the step, where `all` of them or more do not, else the things. */
function unread(n: number, all: number): void {
  if (n >= all) leftOut("slideStep");
  else leftOut("slideStepThing", n);
}

const isSeconds = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** A thing named as a file names one, where it reads: a structure by an atom that is there (`atoms`), any other by a place in a list of a kind there is. */
function thingRead(v: unknown, atoms: ReadonlySet<unknown>): ThingAt | null {
  if (typeof v !== "object" || v === null) return null;
  const t = v as { structure?: unknown; thing?: unknown; at?: unknown };
  if (t.structure !== undefined) return typeof t.structure === "number" && atoms.has(t.structure) ? { structure: t.structure } : null;
  return THING_KINDS.includes(t.thing as ThingKind) && Number.isInteger(t.at) && (t.at as number) >= 0 ? { thing: t.thing as ThingKind, at: t.at as number } : null;
}

/**
 * A slide's steps and the talk's coming to it, as a file has them: each step whose motion, start and length read, with the things of
 * it that do; and what does not, said as left out. None, where it has none.
 */
export function slideStepsRead(slide: { steps?: unknown; change?: unknown }, atoms: ReadonlySet<unknown>): Pick<SlideCarried, "steps" | "change"> {
  const steps = (Array.isArray(slide.steps) ? slide.steps : []).flatMap((v): StepOf<ThingAt>[] => {
    const s = (typeof v === "object" && v !== null ? v : {}) as Partial<Record<keyof StepOf<ThingAt>, unknown>>;
    const listed: unknown[] = Array.isArray(s.things) ? s.things : [];
    const things = listed.flatMap((t) => thingRead(t, atoms) ?? []);
    const into = s.into === undefined ? undefined : thingRead(s.into, atoms);
    const morph = s.motion === "morph";
    const reads = MOTIONS.includes(s.motion as StepMotion) && STARTS.includes(s.start as StepStart) && isSeconds(s.seconds) && (morph ? canGoInto(things, into) : things.length > 0);
    if (!reads) return leftOut("slideStep"), [];
    leftOut("slideStepThing", listed.length - things.length);
    return [{ motion: s.motion as StepMotion, things, ...(morph ? { into: into! } : {}), start: s.start as StepStart, seconds: secondsWithin(s.seconds as number) }];
  });
  const c = (typeof slide.change === "object" && slide.change !== null ? slide.change : {}) as { fade?: unknown; pairs?: unknown };
  const pairs = (Array.isArray(c.pairs) ? c.pairs : []).flatMap((p: { from?: unknown; into?: unknown } | null) => {
    const [from, into] = [thingRead(p?.from, atoms), thingRead(p?.into, atoms)];
    return from && into ? [{ from, into }] : (leftOut("slideStep"), []);
  });
  if (c.fade !== undefined && !isSeconds(c.fade)) leftOut("slideStep");
  const change = { ...(isSeconds(c.fade) ? { fade: secondsWithin(c.fade) } : {}), ...(pairs.length ? { pairs } : {}) };
  return { ...(steps.length ? { steps } : {}), ...(change.fade || change.pairs ? { change } : {}) };
}
