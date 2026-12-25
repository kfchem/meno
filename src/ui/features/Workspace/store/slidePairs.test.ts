/**
 * Two structures made to become one another in a talk (docs/PRESENTING.md, *One thing becoming another*; presenting/pairs): which
 * becomes which, by a step or as the talk goes to the next slide; a slide's copy, its structures paired with their copies; and what
 * the page, a file and a copy keep of a pair.
 */
import { describe, expect, it } from "vitest";
import { useNotices } from "../../../notices";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { morphOffered } from "../presenting/pairs";
import { partOfStructure, turnsAt } from "../presenting/morphs";
import { partTaken } from "../utils/partTaken";
import { atomsShared } from "../utils/becoming";
import { readWorkspace, workspaceText } from "../utils/workspace";
import type { Atom, Bond, Slide, SlideChange, SlideStep, Thing } from "./types";

type Part = { atoms: Atom[]; bonds: Bond[] };
/** A chain of atoms from (x, y), numbered from `first`, its bonds after them. */
const chain = (first: number, els: string, x: number, y = 0): Part => ({
  atoms: [...els].map((el, i) => ({ id: first + i, el, x: x + i, y: y + (i % 2) * 0.5, r: 0.3 })),
  bonds: Array.from({ length: els.length - 1 }, (_, i) => ({ id: first + els.length + i, a: first + i, b: first + i + 1, order: 1 as const })),
});
const drawn = (...parts: Part[]): Part => ({ atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) });
const the = (structure: number): Thing => ({ structure });
const SLIDE = { w: 32, h: 18 };
const slide = (id: number, x: number, more: Partial<Slide> = {}): Slide => ({ id, x, y: 0, ...SLIDE, ...more });

/** Three slides side by side, a structure on each - propanol (1) on the first with an ethanol (11) at its right, ethanol (21) and propanol (31) on the second, methanol (41) on the third - and a caption on the first. */
function editor(more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const parts = [chain(1, "CCCO", -10), chain(11, "CCO", 4), chain(21, "CCO", 42), chain(31, "CCCO", 54), chain(41, "CO", 100)];
  doc.edit("page", (d) => ({
    ...d,
    model: drawn(...parts),
    nextId: 100,
    captions: [{ id: 1, text: "before", x: 0, y: 6 }] as never,
    nextCaptionId: 2,
    slides: [slide(1, 0), slide(2, 50), slide(3, 100)],
    nextSlideId: 4,
    ...more,
  }));
  const s = () => store.getState();
  const select = (...atoms: number[]) => s().setSel({ atoms: new Set(atoms), bonds: new Set() });
  const undos = () => doc.history().undoDepth;
  return { doc, s, select, undos };
}
const steps = (x: Slide) => (x.steps ?? []).map((t) => [t.motion, t.things, t.into, t.seconds]);

describe("two structures selected, one to become the other", () => {
  it("on one slide, are a step of it: the left one, or the upper of two one over the other, becomes the other", () => {
    const e = editor();
    e.select(12, 2);
    const was = e.undos();
    e.s().morphSelected(null);
    expect(steps(e.s().slides[0])).toEqual([["morph", [the(1)], the(11), 1]]);
    expect(e.undos()).toBe(was + 1);
    e.doc.undo();
    expect(e.s().slides[0].steps).toBeUndefined();
    const over = editor({ model: drawn(chain(1, "CCCO", 0, -4), chain(11, "CCO", 0, 4)) });
    over.select(1, 11);
    over.s().morphSelected(null);
    expect(steps(over.s().slides[0])).toEqual([["morph", [the(11)], the(1), 1]]);
  });

  it("the one the slide's steps have left there becomes the other, though it stands at the right", () => {
    const e = editor();
    e.select(1, 11);
    e.s().morphSelected(null);
    // (61 at the left of both, no step's: 11 is what there is by then)
    e.doc.edit("draw", (d) => ({ ...d, model: drawn(d.model, chain(61, "CCC", -10, -5)) }));
    e.select(61, 11);
    e.s().morphSelected(null);
    expect(steps(e.s().slides[0]).slice(-1)[0]).toEqual(["morph", [the(11)], the(61), 1]);
    e.select(61, 1);
    e.s().morphSelected(null);
    expect(steps(e.s().slides[0]).slice(-1)[0]).toEqual(["morph", [the(61)], the(1), 1]);
  });

  it("on two slides one after the other, go over as the talk goes there, the earlier in the talk the first; nothing on two farther apart, or off the slides", () => {
    const e = editor();
    e.select(21, 1);
    e.s().morphSelected(null);
    expect(e.s().slides.map((x) => x.change)).toEqual([undefined, { pairs: [{ from: the(1), into: the(21) }] }, undefined]);
    e.s().orderSlide(1, 1);
    expect(turnsAt(e.s(), 1)).toEqual([]);
    e.select(21, 1);
    e.s().morphSelected(null);
    expect(e.s().slides.map((x) => [x.id, x.change])).toEqual([[2, { pairs: [{ from: the(1), into: the(21) }] }], [1, { pairs: [{ from: the(21), into: the(1) }] }], [3, undefined]]);
    const far = editor();
    far.select(1, 41);
    expect(morphOffered(far.s(), null)).toBeNull();
    far.doc.edit("draw", (d) => ({ ...d, slides: d.slides!.slice(1) }));
    far.select(1, 21);
    expect(morphOffered(far.s(), null)).toBeNull();
    far.s().selectCaptions([1]);
    far.select();
    expect(morphOffered(far.s(), null)).toBeNull();
  });

  it("several on each of two slides go over each into the one it shares most with, a fade between the slides kept", () => {
    const e = editor();
    e.s().changeToSlide(2, { fade: 2 });
    e.select(1, 11, 21, 31);
    e.s().morphSelected(null);
    expect(e.s().slides[1].change).toEqual({ fade: 2, pairs: [{ from: the(1), into: the(31) }, { from: the(11), into: the(21) }] });
    // (one of them given another: each is in one pair only)
    e.select(1, 21);
    e.s().morphSelected(null);
    expect(e.s().slides[1].change?.pairs).toEqual([{ from: the(1), into: the(21) }]);
    e.s().removeSlidePair(2, 0);
    expect(e.s().slides[1].change).toEqual({ fade: 2 });
  });

  it("what two share is how they are bonded, not what they are made of", () => {
    // (21 has every atom 1 has, bonded otherwise, and lies nearer; 31 has one less, bonded alike)
    const e = editor({ model: drawn(chain(1, "CCCNNN", -10), chain(21, "CNCNCN", 40), chain(31, "CCCNN", 54)) });
    e.select(1, 21, 31);
    e.s().morphSelected(null);
    expect(e.s().slides[1].change?.pairs?.[0]).toEqual({ from: the(1), into: the(31) });
  });
});

describe("one selected, waiting for the one it becomes", () => {
  it("becomes the one pressed, though that stands at its left; let go of, or where the two cannot be, nothing is done", () => {
    const e = editor();
    e.select(11);
    const was = e.undos();
    e.s().morphSelected(null);
    expect([e.s().morphFrom, e.undos()]).toEqual([the(11), was]);
    e.s().morphInto(the(1), null);
    expect(e.s().morphFrom).toBeNull();
    expect(steps(e.s().slides[0])).toEqual([["morph", [the(11)], the(1), 1]]);
    e.s().swapMorph(e.s().slides[0].steps![0].id);
    expect(steps(e.s().slides[0])).toEqual([["morph", [the(1)], the(11), 1]]);
    const done = e.undos();
    for (const into of [the(41), the(12), { thing: "caption", id: 1 } as Thing]) {
      e.s().morphSelected(null);
      e.s().morphInto(into, null);
    }
    e.s().morphSelected(null);
    e.s().dropMorph();
    expect([e.s().morphFrom, e.undos()]).toEqual([null, done]);
  });

  it("on the slide before, becomes one of its own slide", () => {
    const e = editor();
    e.select(21);
    e.s().morphSelected(null);
    e.s().morphInto(the(1), null);
    expect(e.s().slides[1].change).toEqual({ pairs: [{ from: the(1), into: the(21) }] });
  });
});

describe("a slide duplicated", () => {
  it("has its copy beside it, clear of the others, and next in the talk; each structure becomes its copy, and one Undo takes all of it back", () => {
    const e = editor();
    const was = e.undos();
    const before = e.doc.getState();
    const id = e.s().duplicateSlide(1);
    expect(id).toBe(4);
    expect(e.s().slides.map((x) => x.id)).toEqual([1, 4, 2, 3]);
    const copy = e.s().slides[1];
    expect([copy.y, copy.w, copy.h, copy.steps]).toEqual([0, 32, 18, undefined]);
    // (past the third slide, whose right edge is at 116, an eighth of a slide on)
    expect(copy.x).toBeCloseTo(116 + 4 + 16, 9);
    const pairs = copy.change!.pairs!;
    expect(copy.change!.fade).toBe(1);
    expect(pairs.map((p) => p.from)).toEqual([the(1), the(11)]);
    // (every atom and word where it was on the slide)
    const at = (atom: number) => e.s().model.atoms.find((a) => a.id === atom)!;
    for (const { from, into } of pairs as { from: { structure: number }; into: { structure: number } }[]) {
      expect(at(into.structure).x - at(from.structure).x).toBeCloseTo(copy.x, 9);
      expect(at(into.structure).y).toBeCloseTo(at(from.structure).y, 9);
      expect(at(into.structure).el).toBe(at(from.structure).el);
    }
    expect(e.s().captions.map((c) => [c.text, Math.round(c.x * 1e6) / 1e6])).toEqual([["before", 0], ["before", copy.x]]);
    expect(turnsAt(e.s(), 1)).toHaveLength(2);
    expect(e.undos()).toBe(was + 1);
    e.doc.undo();
    expect(e.doc.getState().model).toEqual(before.model);
    expect(e.doc.getState().slides).toEqual(before.slides);
    e.doc.redo();
    expect(e.s().slides[1].change?.pairs).toHaveLength(2);
  });

  it("copies what its steps leave on it, with no step of its own; and what went over to the slide after them goes there from the copy", () => {
    const change: SlideChange = { fade: 2, pairs: [{ from: the(11), into: the(21) }] };
    const step: SlideStep = { id: 1, motion: "morph", things: [the(1)], into: the(11), start: "click", seconds: 1 };
    const e = editor({ slides: [slide(1, 0, { steps: [step, { ...step, id: 2, motion: "out", things: [{ thing: "caption", id: 1 }], into: undefined }] }), slide(2, 50, { change }), slide(3, 100)] });
    e.s().duplicateSlide(1);
    const [first, copy, next] = e.s().slides;
    expect(first.steps).toHaveLength(2);
    expect(copy.steps).toBeUndefined();
    expect(e.s().captions).toHaveLength(1);
    expect(copy.change!.pairs!.map((p) => p.from)).toEqual([the(11)]);
    expect(next.change).toEqual({ fade: 2, pairs: [{ from: copy.change!.pairs![0].into, into: the(21) }] });
    expect([turnsAt(e.s(), 1), turnsAt(e.s(), 2)].map((x) => x.length)).toEqual([1, 1]);
    // (nothing is said of steps the copy came without: the slide it is of has them)
    expect(useNotices.getState().notices).toEqual([]);
  });

  it("an empty slide, too; a print frame is none of the talk", () => {
    const e = editor({ slides: [slide(1, 500), slide(2, 0, { paper: { size: "a4" } })] });
    expect(e.s().duplicateSlide(2)).toBeNull();
    expect(e.s().duplicateSlide(1)).toBe(4);
    expect(e.s().slides.find((x) => x.id === 4)).toEqual(slide(4, 500 + 36, { change: { fade: 1 } }));
  });

  it("what is drawn on in the copy is what comes: every other atom is the one it was", () => {
    const e = editor();
    e.s().duplicateSlide(1);
    const { into } = e.s().slides[1].change!.pairs![0] as { into: { structure: number } };
    e.doc.edit("draw", (d) => ({ ...d, model: { atoms: [...d.model.atoms, { id: d.nextId, el: "C", x: 0, y: 1, r: 0.3 }], bonds: [...d.model.bonds, { id: d.nextId + 1, a: into.structure, b: d.nextId, order: 1 as const }] }, nextId: d.nextId + 2 }));
    expect(atomsShared(partOfStructure(e.s().model, 1)!, partOfStructure(e.s().model, into.structure)!)).toEqual([0, 1, 2, 3, -1]);
  });
});

describe("a pair, as the page is edited and carried", () => {
  /** The first slide's propanol becoming its ethanol by a step, and the second's ethanol as the talk goes there. */
  const paired = () => {
    const e = editor();
    e.select(1, 11);
    e.s().morphSelected(null);
    e.select(11, 21);
    e.s().morphSelected(null);
    return e;
  };
  const both = (e: ReturnType<typeof editor>) => [e.s().slides[0].steps?.length ?? 0, e.s().slides[1].change?.pairs?.length ?? 0];

  it("either of its two deleted, goes; one Undo brings both back; and an atom of it deleted leaves it", () => {
    const e = paired();
    expect(both(e)).toEqual([1, 1]);
    e.select(11, 12, 13);
    e.s().deleteSelection();
    expect(both(e)).toEqual([0, 0]);
    expect(e.s().slides[1].change).toBeUndefined();
    e.doc.undo();
    expect(both(e)).toEqual([1, 1]);
    e.select(11);
    e.s().deleteSelection();
    expect(both(e)).toEqual([1, 1]);
    expect(e.s().slides[1].change!.pairs![0].from).toEqual(the(12));
  });

  it("goes with its slides into a file, and into a copy that has both of its two", () => {
    const e = paired();
    const read = readWorkspace(workspaceText(e.s()));
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().openWorkspace(read!, true);
    expect(turnsAt(store.getState(), 1)).toHaveLength(1);
    expect(store.getState().slides[0].steps).toMatchObject([{ motion: "morph", seconds: 1 }]);
    const copyOf = (...slides: number[]) => {
      const x = e.s();
      x.selectOnSlide(slides[0]);
      const sel = e.s().sel;
      if (slides[1]) {
        x.selectOnSlide(slides[1]);
        x.setSel({ atoms: new Set([...sel.atoms, ...e.s().sel.atoms]), bonds: new Set() });
        x.selectSlides(slides);
      }
      return partTaken(e.s())!.part.slides!.map((s) => [s.steps?.length ?? 0, s.change?.pairs?.length ?? 0]);
    };
    expect([copyOf(1), copyOf(2), copyOf(1, 2)]).toEqual([[[1, 0]], [[0, 0]], [[1, 0], [0, 1]]]);
  });
});
