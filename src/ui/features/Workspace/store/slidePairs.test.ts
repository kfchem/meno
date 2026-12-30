/**
 * Two things made to become one another in a talk (docs/PRESENTING.md, *One thing becoming another*; presenting/pairs): which
 * becomes which, by a step or as the talk goes to the next slide; several at once, each kind with its own; a slide's copy, everything
 * on it paired with its copy; and what the page, a file and a copy keep of a pair.
 */
import { describe, expect, it } from "vitest";
import { useNotices } from "../../../notices";
import { connectStoreToDocument, createEditorStore } from ".";
import { holdPicture } from "../../../../lib/picture/held";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { morphOffered, paired } from "../presenting/pairs";
import { boxOfThing } from "../presenting/stepThings";
import { oneSeenFor } from "../presenting/stepsOnStacks";
import { partOfStructure, turnsAt } from "../presenting/morphs";
import { partTaken } from "../utils/partTaken";
import { atomsShared } from "../utils/atomsShared";
import { readWorkspace, workspaceText } from "../utils/workspace";
import type { Atom, Bond, Slide, SlideChange, SlideStep, Thing } from "./types";
import "../../../../testing/slidesThere";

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
    // (one of them given another: it goes into that one alone, together with the one that did)
    e.select(1, 21);
    e.s().morphSelected(null);
    expect(e.s().slides[1].change?.pairs).toEqual([{ from: the(11), into: the(21) }, { from: the(1), into: the(21) }]);
    e.s().removeSlidePair(2, 0);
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
    // (two slides on, the structure itself, and words that are not there)
    for (const into of [the(41), the(12), { thing: "caption", id: 9 } as Thing]) {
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

const of = (thing: Exclude<Thing, { structure: number }>["thing"], id: number): Thing => ({ thing, id });
/** Words, by id: what they say, and where. */
const words = (...all: [id: number, text: string, x: number, y: number][]) => ({ captions: all.map(([id, text, x, y]) => ({ id, text, x, y })), nextCaptionId: 50 });
/** Pictures, by id: of which file, and where. */
const pictures = (...all: [id: number, file: string, x: number, y: number][]) => ({
  pictures: all.map(([id, file, x, y]) => ({ id, name: file, sha256: file.repeat(64).slice(0, 64), x, y, w: 2, h: 1 })) as never,
  nextPictureId: 50,
});

describe("things of any kind", () => {
  /** `e`'s page with these selected, and no more. */
  const selected = (e: ReturnType<typeof editor>, atoms: number[], captions: number[] = [], pics: number[] = []) => ({
    ...e.s(),
    sel: { atoms: new Set(atoms), bonds: new Set<number>() },
    selCaptions: new Set(captions),
    selPictures: new Set(pics),
  });
  const pairsOf = (...x: Parameters<typeof selected>) => {
    const on = morphOffered(selected(...x), null, true);
    return on && "pairs" in on ? on.pairs.map((p) => [p.by, p.from, p.into]) : on;
  };

  it("two on one slide are a step, of one kind or not: the left one becomes the other", () => {
    const e = editor({ ...words([1, "before", 0, 6], [2, "after", 5, 6]), ...pictures([1, "a", 8, 5]) });
    expect(pairsOf(e, [], [1], [1])).toEqual([["step", of("caption", 1), of("picture", 1)]]);
    expect(pairsOf(e, [], [1, 2])).toEqual([["step", of("caption", 1), of("caption", 2)]]);
  });

  it("one alone waits, whatever it is, and becomes what is pressed", () => {
    const e = editor(words([1, "before", 0, 6], [2, "after", 5, 6]));
    e.s().selectCaptions([1]);
    e.s().morphSelected(null);
    expect(e.s().morphFrom).toEqual(of("caption", 1));
    e.s().morphInto(of("caption", 2), null);
    expect(steps(e.s().slides[0])).toEqual([["morph", [of("caption", 1)], of("caption", 2), 1]]);
  });

  it("of more on one slide, the two of each kind are a pair, all at the one click; of three of a kind, none", () => {
    const e = editor(words([1, "before", 0, 6], [2, "after", 5, 6], [3, "more", 9, 6]));
    expect(pairsOf(e, [1, 11], [1, 2])).toEqual([["step", the(1), the(11)], ["step", of("caption", 1), of("caption", 2)]]);
    expect(pairsOf(e, [1, 11], [1])).toEqual([["step", the(1), the(11)]]);
    expect(pairsOf(e, [1, 11], [1, 2, 3])).toBeNull();
    expect(pairsOf(e, [1], [1], [])).toEqual([["step", the(1), of("caption", 1)]]);
    const was = e.undos();
    const on = morphOffered(selected(e, [1, 11], [1, 2]), null, true) as { pairs: Parameters<typeof paired>[1] };
    e.doc.edit("morph", (d) => paired(d, on.pairs, oneSeenFor(e.s())));
    expect(e.s().slides[0].steps!.map((x) => [x.things, x.into, x.start])).toEqual([[[the(1)], the(11), "click"], [[of("caption", 1)], of("caption", 2), "with"]]);
    expect(e.undos()).toBe(was + 1);
  });

  it("on two slides, each kind goes with its own: the same words first, however far, then the nearest", () => {
    // (3 lies where 1 does on its slide, and says something else; 4 says what 1 says)
    const e = editor(words([1, "heat", -8, 6], [2, "light", 8, 6], [3, "cold", 42, 6], [4, "heat", 58, 6]));
    expect(pairsOf(e, [1, 21, 31], [1, 2, 3, 4])).toEqual([["change", the(1), the(31)], ["change", of("caption", 1), of("caption", 4)], ["change", of("caption", 2), of("caption", 3)]]);
    // (none the same: the two that lie nearest, and what is left)
    const other = editor(words([1, "a", -8, 6], [2, "b", 8, 6], [3, "c", 59, 6], [4, "d", 43, 6]));
    expect(pairsOf(other, [], [1, 2, 3, 4])).toEqual([["change", of("caption", 1), of("caption", 4)], ["change", of("caption", 2), of("caption", 3)]]);
  });

  it("on two slides, a picture goes to the one of its file, and what has none of its kind there is left as it is", () => {
    const e = editor({ ...words([1, "heat", 0, 6]), ...pictures([1, "a", -8, 5], [2, "b", 42, 5], [3, "a", 58, 5]) });
    expect(pairsOf(e, [], [1], [1, 2, 3])).toEqual([["change", of("picture", 1), of("picture", 3)]]);
    expect(pairsOf(e, [], [1], [2])).toEqual([["change", of("caption", 1), of("picture", 2)]]);
    expect(pairsOf(e, [1], [1], [2])).toBeNull();
  });

  it("on two slides, a molecule in 3D goes to one of its compound, though its mirror image lies nearer", () => {
    const HALOFORM = [["C", 0, 0, 0], ["F", 0, 0, 1.4], ["Cl", 1.7, 0, -0.6], ["Br", -0.9, 1.6, -0.6], ["H", -0.5, -0.9, -0.4]] as const;
    const molecule = (id: number, x: number, hand: 1 | -1) => ({
      id, at: { x, y: 5 }, atoms: HALOFORM.map(([el, ax, ay, az]) => ({ el, x: hand * ax, y: ay, z: az })), bonds: [1, 2, 3, 4].map((k) => ({ a1: 0, a2: k, order: 1 })),
    });
    const e = editor({ molecules3d: [molecule(1, -8, 1), molecule(2, 42, -1), molecule(3, 58, 1)], nextMolecule3dId: 5 } as never);
    const on = morphOffered({ ...e.s(), sel3d: new Set([1, 2, 3]) }, null, true) as { pairs: Parameters<typeof paired>[1] };
    expect(on.pairs.map((p) => [p.from, p.into])).toEqual([[of("molecule", 1), of("molecule", 3)]]);
  });
});

describe("a slide duplicated", () => {
  it("has everything on it become its copy, whatever its kind: words, pictures, shapes, arrows and those between atoms", async () => {
    // (a picture is copied only where its file is held)
    const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const { sha256 } = (await holdPicture(Uint8Array.from(atob(pixel), (c) => c.charCodeAt(0))))!;
    const shape = { id: 1, kind: "rect", x0: -4, y0: -7, x1: 4, y1: -5 };
    const arrow = { id: 1, x: 0, y: 3, angle: 0, length: 3 };
    const relation = { id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 11 }] };
    // (an orbital on an atom, and one free on the page)
    const orbitals = [{ id: 2, kind: "orbital", ends: [{ atom: 11 }], shape: { form: "p" } }, { id: 3, kind: "orbital", ends: [], at: { x: -6, y: 4 }, shape: { form: "s" } }];
    const drawing = pictures([7, "a", 8, 5], [8, "b", 9, -5]);
    const page = (...held: number[]) => ({ ...drawing, pictures: (drawing.pictures as { id: number }[]).map((p) => (held.includes(p.id) ? { ...p, sha256, media: "image/png", px: [1, 1] } : p)), shapes: [shape], nextShapeId: 5, arrows: [arrow], nextArrowId: 5, relations: [relation, ...orbitals], nextRelationId: 5 }) as never;
    const kinds = (pairs: readonly { from: Thing }[]) => pairs.map((p) => ("thing" in p.from ? p.from.thing : "structure")).sort();
    const e = editor(page(7, 8));
    e.s().duplicateSlide(1);
    const pairs = e.s().slides[1].change!.pairs!;
    expect(kinds(pairs)).toEqual(["arrow", "caption", "picture", "picture", "relation", "relation", "relation", "shape", "structure", "structure"]);
    const s = e.s();
    const box = (t: Thing) => boxOfThing(s, t)!;
    const by = e.s().slides[1].x;
    for (const p of pairs) {
      expect("thing" in p.from ? p.from.thing : 0).toBe("thing" in p.into ? p.into.thing : 0);
      expect(box(p.into).x0 - box(p.from).x0).toBeCloseTo(by, 6);
      expect(box(p.into).y0).toBeCloseTo(box(p.from).y0, 6);
    }
    // (into a file and out of it again, each between the same two)
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().openWorkspace(readWorkspace(workspaceText(e.s()))!, true);
    const opened = store.getState();
    const lie = (st: typeof opened, all: typeof pairs) => all.map((p) => [p.from, p.into].map((t) => ["thing" in t ? t.thing : "structure", boxOfThing(st, t)]));
    expect(lie(opened, opened.slides[1].change!.pairs!)).toEqual(lie(s, pairs));
    // (one of two pictures not to be had, neither is taken for the other's copy)
    const half = editor(page(8));
    half.s().duplicateSlide(1);
    expect(half.s().pictures).toHaveLength(3);
    expect(kinds(half.s().slides[1].change!.pairs!)).toEqual(["arrow", "caption", "relation", "relation", "relation", "shape", "structure", "structure"]);
  });

  it("has its copy beside it, clear of the others, and next in the talk; each structure and its words become their copies, and one Undo takes all of it back", () => {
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
    expect(pairs).toHaveLength(3);
    expect(pairs.map((p) => p.from)).toEqual([the(1), the(11), of("caption", 1)]);
    expect(e.s().captions.find((c) => c.id === (pairs[2].into as { id: number }).id)).toMatchObject({ text: "before", x: expect.closeTo(copy.x, 9) });
    // (every atom and word where it was on the slide)
    const at = (atom: number) => e.s().model.atoms.find((a) => a.id === atom)!;
    for (const { from, into } of pairs.slice(0, 2) as { from: { structure: number }; into: { structure: number } }[]) {
      expect(at(into.structure).x - at(from.structure).x).toBeCloseTo(copy.x, 9);
      expect(at(into.structure).y).toBeCloseTo(at(from.structure).y, 9);
      expect(at(into.structure).el).toBe(at(from.structure).el);
    }
    expect(e.s().captions.map((c) => [c.text, Math.round(c.x * 1e6) / 1e6])).toEqual([["before", 0], ["before", copy.x]]);
    expect(turnsAt(e.s(), 1)).toHaveLength(3);
    expect(e.undos()).toBe(was + 1);
    e.doc.undo();
    expect(e.doc.getState().model).toEqual(before.model);
    expect(e.doc.getState().slides).toEqual(before.slides);
    e.doc.redo();
    expect(e.s().slides[1].change?.pairs).toHaveLength(3);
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
  const twoPairs = () => {
    const e = editor();
    e.select(1, 11);
    e.s().morphSelected(null);
    e.select(11, 21);
    e.s().morphSelected(null);
    return e;
  };
  const both = (e: ReturnType<typeof editor>) => [e.s().slides[0].steps?.length ?? 0, e.s().slides[1].change?.pairs?.length ?? 0];

  it("either of its two deleted, goes; one Undo brings both back; and an atom of it deleted leaves it", () => {
    const e = twoPairs();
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
    const e = twoPairs();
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
