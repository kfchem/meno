/**
 * The things of a talk that become others (docs/PRESENTING.md, *One thing becoming another*): the pairs its steps and its changes of
 * slide have, which of them are next from where the talk is, and, of two structures, what the way from the one to the other is made
 * from - the two drawings, and what an atom map between them says of their atoms. Pure: it reads a page, and changes nothing.
 */
import { pageMaps } from "../chem/structureMaps";
import { mapStanding } from "../chem/atomMap";
import type { EditorState, PairOf, Presenting, Slide, Thing } from "../store/types";
import { together, type Part } from "../utils/atomsShared";
import { doneOn } from "./talk";
import { togetherKey } from "./talkMotion";
import { talkOf } from "./printFrames";
import { clicksOf, structureNames, thingKeys } from "./slideSteps";
import { oneSeenFor, stepsOnStacks } from "./stepsOnStacks";
import { liesIn, partsOf } from "./stepThings";

/** Two things, the one becoming the other, and their keys - of several structures that become it together, the first, the `others`, and one key of them all (./talkMotion `togetherKey`) -; and, where they do as the talk goes from one slide to the next, those slides. */
export type Morph = { key: string; a: string; b: string; from: Thing; others?: readonly Thing[]; into: Thing; slides?: { from: Slide; to: Slide } };

/** The pair of `all` that become `into` together, each named once; none, where `into` is all there is. */
const morphOf = (keyOf: (t: Thing) => string, all: readonly Thing[], into: Thing, slides?: Morph["slides"]): Morph[] => {
  const b = keyOf(into);
  const its = new Map(all.map((t) => [keyOf(t), t]));
  its.delete(b);
  const [from, ...others] = its.values();
  const a = togetherKey([...its.keys()]);
  return from ? [{ key: `${a} ${b}${slides ? ` ${slides.from.id} ${slides.to.id}` : ""}`, a, b, from, ...(others.length ? { others } : {}), into, ...(slides ? { slides } : {}) }] : [];
};

/** Pairs, those of structures that become one structure together as one: each what the first of them is, in their order. */
export function gathered<T extends PairOf<Thing>>(pairs: readonly T[], keyOf: (t: Thing) => string): T[][] {
  const out: T[][] = [];
  const by = new Map<string, T[]>();
  for (const p of pairs) {
    const key = "structure" in p.from && "structure" in p.into ? keyOf(p.into) : null;
    const had = key === null ? undefined : by.get(key);
    if (had) {
      had.push(p);
      continue;
    }
    const its = [p];
    out.push(its);
    if (key !== null) by.set(key, its);
  }
  return out;
}

/** Whether the talk sees a pair as it comes to `slide` from `before`: the one on the slide it leaves, the other on the one it comes to, each of a stack as what the stack shows (./stepsOnStacks). Either moved off it since, or another slide put between, the pair waits: the list says so (./StepList), and the talk shows two things. */
export const pairSeen = (st: EditorState, p: PairOf<Thing>, before: Slide, slide: Slide): boolean => {
  const seen = oneSeenFor(st);
  return liesIn(st, seen(p.from), before) && liesIn(st, seen(p.into), slide);
};

/** The pairs that go over as the talk comes to slide `at` of its slides from the one before it. */
function ofChange(st: EditorState, keyOf: (t: Thing) => string, talk: readonly Slide[], at: number): Morph[] {
  const [before, slide] = [talk[at - 1], talk[at]];
  if (!before || !slide?.change?.pairs) return [];
  const seen = oneSeenFor(st);
  // (of several that become one, those on the slide by now)
  const pairs = slide.change.pairs.flatMap((p) => (pairSeen(st, p, before, slide) ? [{ from: seen(p.from), into: seen(p.into) }] : []));
  return gathered(pairs, keyOf).flatMap((its) => morphOf(keyOf, its.map((p) => p.from), its[0].into, { from: before, to: slide }));
}

/** The pairs the talk can come to next, on or back, from where it is: a click's, or a change of slide's. */
export function morphsNear(st: EditorState, p: Presenting): Morph[] {
  const talk = talkOf(st.slides);
  const here = talk[p.at];
  if (!here) return [];
  const keyOf = thingKeys(st.model);
  const steps = stepsOnStacks(st)(here.steps ?? []);
  const [done, clicks] = [doneOn(p, here), clicksOf(steps)];
  const own = steps.flatMap((s, i) => (s.into !== undefined && (clicks[i] === done || clicks[i] === done + 1) ? morphOf(keyOf, s.things, s.into) : []));
  return [...own, ...ofChange(st, keyOf, talk, p.at + 1), ...ofChange(st, keyOf, talk, p.at)];
}

/** Every pair of the talk, those of its slides from `at` on first. */
export function morphsOf(st: EditorState, at: number): Morph[] {
  const talk = talkOf(st.slides);
  const keyOf = thingKeys(st.model);
  const seen = stepsOnStacks(st);
  const on = talk.map((s, i) => [...ofChange(st, keyOf, talk, i), ...seen(s.steps ?? []).flatMap((x) => (x.into !== undefined ? morphOf(keyOf, x.things, x.into) : []))]);
  return [...on.slice(at), ...on.slice(0, at)].flat();
}

/** The pairs that go over as the talk comes to slide `at`, by the keys of the things. */
export const turnsAt = (st: EditorState, at: number): { a: string; b: string }[] => ofChange(st, thingKeys(st.model), talkOf(st.slides), at).map(({ a, b }) => ({ a, b }));

/** A structure of the drawing, by one of its atoms; none, where it is not there. */
export const partOfStructure = (model: EditorState["model"], atom: number): Part | null => partsOf(model).get(structureNames(model).get(atom) ?? -1) ?? null;

const placedFrom = (p: Part, mid: { x: number; y: number }): Part => ({ ...p, atoms: p.atoms.map((a) => ({ ...a, x: a.x - mid.x, y: a.y - mid.y })) });

/** The two structures of a pair, by an atom of each - of several that become one together, by one of each of these - of one that goes over from slide to slide (`slides`), each as it lies from the middle of its own - and what is said of their atoms (`saidBetween`): what the way from the one to the other is worked out from. None, where any is not there. */
export function partsOfPair(st: Pick<EditorState, "arrows" | "structureMaps" | "model">, from: number | readonly number[], into: number, slides?: Morph["slides"]): { a: Part; b: Part; said: ReadonlyMap<number, number> | null } | null {
  const all = [from].flat().map((x) => partOfStructure(st.model, x));
  const b = partOfStructure(st.model, into);
  const firsts = all.filter((x) => x !== null);
  if (!b || firsts.length < all.length) return null;
  // (a map of the whole reaction says it of each of them; of maps of each by itself, each its own)
  const said = new Map(firsts.flatMap((a) => [...(saidBetween(st, a, b) ?? [])]));
  const a = together(firsts);
  return { a: slides ? placedFrom(a, slides.from) : a, b: slides ? placedFrom(b, slides.to) : b, said: said.size ? said : null };
}

/** `partsOfPair`, of a pair of the talk; none, where it is of anything but structures. */
export function structuresOfPair(st: Parameters<typeof partsOfPair>[0], { from, others = [], into, slides }: Pick<Morph, "from" | "others" | "into" | "slides">): ReturnType<typeof partsOfPair> {
  const all = [from, ...others].map((t) => ("structure" in t ? t.structure : null));
  const firsts = all.filter((x) => x !== null);
  return "structure" in into && firsts.length === all.length ? partsOfPair(st, firsts, into.structure, slides) : null;
}

/** Which atom of `a` each atom of `b` is, by id, as the newest atom map between the two says that is still of the drawing as it is (chem/atomMap), whichever of them it was made from; none, where there is no such map. */
export function saidBetween(st: Pick<EditorState, "arrows" | "structureMaps" | "model">, a: Part, b: Part): ReadonlyMap<number, number> | null {
  const [inA, inB] = [new Set(a.atoms.map((x) => x.id)), new Set(b.atoms.map((x) => x.id))];
  for (const { map, kind, heads } of pageMaps(st).reverse()) {
    const pairing = map.maps[map.chosen] ?? map.maps[0];
    if (!pairing) continue;
    const said = new Map<number, number>();
    pairing.forEach((r, p) => {
      const [before, after] = [map.reactant.drawnFrom[r] ?? null, map.product.drawnFrom[p] ?? null];
      if (before === null || after === null) return;
      if (inA.has(before) && inB.has(after)) said.set(after, before);
      else if (inA.has(after) && inB.has(before)) said.set(before, after);
    });
    if (!said.size) continue;
    const standing = mapStanding({ atomMap: map, ...(kind ? { kind } : {}), ...(heads ? { heads } : {}) }, st.model);
    if (standing === "ready" || standing === "incomplete") return said;
  }
  return null;
}
