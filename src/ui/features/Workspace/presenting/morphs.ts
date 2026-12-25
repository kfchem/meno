/**
 * The structures of a talk that become others (docs/PRESENTING.md, *One thing becoming another*): the pairs its steps and its changes
 * of slide have, which of them are next from where the talk is, and what each is made from - the two drawings, and what an atom map
 * between them says of their atoms. How one becomes the other is utils/becoming's. Pure: it reads a page, and changes nothing.
 */
import { pageMaps } from "../chem/structureMaps";
import { mapStanding } from "../chem/atomMap";
import type { EditorState, PairOf, Presenting, Slide, Thing } from "../store/types";
import type { Part } from "../utils/becoming";
import { doneOn } from "./talk";
import { talkOf } from "./printFrames";
import { clicksOf, structureNames, thingKeys } from "./slideSteps";
import { oneSeenFor, stepsOnStacks } from "./stepsOnStacks";
import { liesIn, partsOf } from "./stepThings";

/** Two structures, the one becoming the other, by their keys; and, where they do as the talk goes from one slide to the next, those slides. */
export type Morph = { key: string; a: string; b: string; from: number; into: number; slides?: { from: Slide; to: Slide } };

const morphOf = (keyOf: (t: Thing) => string, from: Thing, into: Thing, slides?: Morph["slides"]): Morph[] => {
  if (!("structure" in from && "structure" in into)) return [];
  const [a, b] = [keyOf(from), keyOf(into)];
  return a === b ? [] : [{ key: `${a} ${b}${slides ? ` ${slides.from.id} ${slides.to.id}` : ""}`, a, b, from: from.structure, into: into.structure, ...(slides ? { slides } : {}) }];
};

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
  return slide.change.pairs.flatMap((p) => (pairSeen(st, p, before, slide) ? morphOf(keyOf, seen(p.from), seen(p.into), { from: before, to: slide }) : []));
}

/** The pairs the talk can come to next, on or back, from where it is: a click's, or a change of slide's. */
export function morphsNear(st: EditorState, p: Presenting): Morph[] {
  const talk = talkOf(st.slides);
  const here = talk[p.at];
  if (!here) return [];
  const keyOf = thingKeys(st.model);
  const steps = stepsOnStacks(st)(here.steps ?? []);
  const [done, clicks] = [doneOn(p, here), clicksOf(steps)];
  const own = steps.flatMap((s, i) => (s.into !== undefined && (clicks[i] === done || clicks[i] === done + 1) ? morphOf(keyOf, s.things[0], s.into) : []));
  return [...own, ...ofChange(st, keyOf, talk, p.at + 1), ...ofChange(st, keyOf, talk, p.at)];
}

/** Every pair of the talk, those of its slides from `at` on first. */
export function morphsOf(st: EditorState, at: number): Morph[] {
  const talk = talkOf(st.slides);
  const keyOf = thingKeys(st.model);
  const seen = stepsOnStacks(st);
  const on = talk.map((s, i) => [...ofChange(st, keyOf, talk, i), ...seen(s.steps ?? []).flatMap((x) => (x.into !== undefined ? morphOf(keyOf, x.things[0], x.into) : []))]);
  return [...on.slice(at), ...on.slice(0, at)].flat();
}

/** The pairs that go over as the talk comes to slide `at`, by the keys of the things. */
export const turnsAt = (st: EditorState, at: number): { a: string; b: string }[] => ofChange(st, thingKeys(st.model), talkOf(st.slides), at).map(({ a, b }) => ({ a, b }));

/** A structure of the drawing, by one of its atoms; none, where it is not there. */
export const partOfStructure = (model: EditorState["model"], atom: number): Part | null => partsOf(model).get(structureNames(model).get(atom) ?? -1) ?? null;

const placedFrom = (p: Part, mid: { x: number; y: number }): Part => ({ ...p, atoms: p.atoms.map((a) => ({ ...a, x: a.x - mid.x, y: a.y - mid.y })) });

/** The two structures of a pair, by an atom of each - of one that goes over from slide to slide (`slides`), each as it lies from the middle of its own - and what is said of their atoms (`saidBetween`): what the way from the one to the other is worked out from. None, where either is not there. */
export function partsOfPair(st: Pick<EditorState, "arrows" | "structureMaps" | "model">, from: number, into: number, slides?: Morph["slides"]): { a: Part; b: Part; said: ReadonlyMap<number, number> | null } | null {
  const [a, b] = [partOfStructure(st.model, from), partOfStructure(st.model, into)];
  if (!a || !b) return null;
  return { a: slides ? placedFrom(a, slides.from) : a, b: slides ? placedFrom(b, slides.to) : b, said: saidBetween(st, a, b) };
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
