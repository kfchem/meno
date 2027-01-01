/** The things of a talk that become others (./morphs; docs/PRESENTING.md, *One thing becoming another*): which are next, and what a map says of their atoms. */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { storeOf } from "../store";
import type { ArrowAtomMap, EditorState, Slide, SlideChange, SlideStep, Thing } from "../store/types";
import { signatureOf } from "../utils/drawnLink";
import { morphsNear, morphsOf, partOfStructure, partsOfPair, saidBetween, turnsAt } from "./morphs";

const the = (structure: number): Thing => ({ structure });
// (structures of two atoms: 1-2, 3-4 and 5-6 on the first slide, 7-8 on the second)
const model = { atoms: [1, 2, 3, 4, 5, 6, 47, 48].map((x, i) => ({ id: i + 1, el: "C", x: 30 + x, y: 0 })), bonds: [1, 3, 5, 7].map((a) => ({ id: a, a, b: a + 1, order: 1 })) } as unknown as EditorState["model"];
const becomes = (id: number, a: number, b: number, more: Partial<SlideStep> = {}): SlideStep => ({ id, motion: "morph", things: [the(a)], into: the(b), start: "click", seconds: 1, ...more }) as SlideStep;
const slide = (id: number, more: Partial<Slide>): Slide => ({ id, x: id * 40, y: 0, w: 32, h: 18, ...more }) as Slide;
const slides = [slide(1, { steps: [becomes(1, 1, 3), becomes(2, 3, 5)] }), slide(2, { change: { pairs: [{ from: the(6), into: the(7) }] } })];
function page(of: Slide[]): EditorState {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 9, slides: of, nextSlideId: 9 });
  return storeOf(doc).getState();
}
const st = page(slides);
const atom = (t: Thing) => ("structure" in t ? t.structure : t.thing);
const pairs = (m: ReturnType<typeof morphsOf>) => m.map((x) => [atom(x.from), atom(x.into), x.slides ? [x.slides.from.id, x.slides.to.id] : null]);

describe("the pairs of a talk", () => {
  it("next are those of the click done and the click to come, and of the changes on either side", () => {
    expect(pairs(morphsNear(st, { at: 0 }))).toEqual([[1, 3, null], [6, 7, [1, 2]]]);
    expect(pairs(morphsNear(st, { at: 0, done: { 1: 1 } }))).toEqual([[1, 3, null], [3, 5, null], [6, 7, [1, 2]]]);
    expect(pairs(morphsNear(st, { at: 0, done: { 1: 2 } }))).toEqual([[3, 5, null], [6, 7, [1, 2]]]);
    expect(pairs(morphsNear(st, { at: 1 }))).toEqual([[6, 7, [1, 2]]]);
    expect(morphsNear(st, { at: 7 })).toEqual([]);
  });

  it("are all of the talk's, those from where it is first", () => {
    expect(pairs(morphsOf(st, 0))).toEqual([[1, 3, null], [3, 5, null], [6, 7, [1, 2]]]);
    expect(pairs(morphsOf(st, 1))).toEqual([[6, 7, [1, 2]], [1, 3, null], [3, 5, null]]);
  });

  it("are of things of any kind, a structure whole by any of its atoms; no thing becomes itself", () => {
    const plus: Thing = { thing: "plus", id: 1 };
    const to = (change: SlideChange) => turnsAt({ ...page([slide(1, {}), slide(2, { change })]), pluses: [{ id: 1, x: 40, y: 0 }] }, 1);
    expect(to({ pairs: [{ from: the(2), into: the(8) }, { from: the(7), into: the(8) }, { from: plus, into: the(7) }] })).toEqual([{ a: "structure:1", b: "structure:7" }, { a: "plus:1", b: "structure:7" }]);
    expect(partOfStructure(model, 2)?.atoms.map((a) => a.id)).toEqual([1, 2]);
    expect(partOfStructure(model, 99)).toBeNull();
  });

  it("lie as they do on the page; of one slide and the next, each as it lies from the middle of its own", () => {
    const at = (p: ReturnType<typeof partsOfPair>) => p && [p.a, p.b].map((x) => x.atoms.map((y) => y.x));
    expect(at(partsOfPair(st, 5, 7))).toEqual([[35, 36], [77, 78]]);
    expect(at(partsOfPair(st, 5, 7, { from: slides[0], to: slides[1] }))).toEqual([[-5, -4], [-3, -2]]);
    expect(partsOfPair(st, 5, 99)).toBeNull();
  });

  it("have the atoms the newest atom map between the two says, whichever it was made from, while it is of the drawing as it is", () => {
    // (`before` to `after`, each of the second's atoms by its place in the first)
    const map = (before: number[], after: number[], pairing: number[]) =>
      ({ reactant: { drawnFrom: before }, product: { drawnFrom: after }, maps: [pairing], chosen: 0, complete: true, shown: true, drawnAs: signatureOf(model, [...before, ...after]) }) as unknown as ArrowAtomMap;
    const said = (maps: ArrowAtomMap[], of = model, a = 1, b = 3) => {
      const s = { arrows: [], structureMaps: maps.map((m, i) => ({ id: i + 1, map: m })), model: of };
      const m = saidBetween(s, partOfStructure(of, a)!, partOfStructure(of, b)!);
      return m && [...m].sort(([x], [y]) => x - y);
    };
    expect(said([])).toBeNull();
    expect(said([map([1, 2], [3, 4], [1, 0])])).toEqual([[3, 2], [4, 1]]);
    expect(said([map([3, 4], [1, 2], [1, 0])])).toEqual([[3, 2], [4, 1]]);
    expect(said([map([1, 2], [3, 4], [1, 0]), map([1, 2], [3, 4], [0, 1])])).toEqual([[3, 1], [4, 2]]);
    expect(said([map([1, 2], [5, 6], [1, 0])])).toBeNull();
    expect(said([map([1, 2], [3, 4], [1, 0])], { ...model, atoms: model.atoms.map((x) => (x.id === 3 ? { ...x, el: "N" } : x)) })).toBeNull();
  });

  it("go over at a change of slide only from the slide left onto the slide come to", () => {
    const change: SlideChange = { fade: 1, pairs: [{ from: the(1), into: the(7) }, { from: the(3), into: the(5) }, { from: the(7), into: the(5) }] };
    expect(turnsAt(page([slide(1, {}), slide(2, { change })]), 1)).toEqual([{ a: "structure:1", b: "structure:7" }]);
    // (another slide between them now, or the slide the first of the talk)
    expect(turnsAt(page([slide(1, {}), slide(3, {}), slide(2, { change })]), 2)).toEqual([]);
    expect(turnsAt(page([slide(2, { change }), slide(1, {})]), 0)).toEqual([]);
    // (a print frame between is no slide of it)
    expect(turnsAt(page([slide(1, {}), slide(3, { paper: { size: "a4" } }), slide(2, { change })]), 1)).toHaveLength(1);
  });
});
