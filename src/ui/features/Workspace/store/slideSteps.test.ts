/**
 * The steps of a slide in the workspace (docs/PRESENTING.md, *Steps*): what is selected given one, what an edit of the page leaves of
 * them, and how a file, a copy and a paste carry them.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { useNotices } from "../../../notices";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp } from "../chem/cleanUp";
import { addPicture, createWorkspaceDocument, removeMolecules3d, type WorkspaceDocument } from "../document";
import { holdPicture } from "../../../../lib/picture/held";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { leftOutSaid } from "../utils/readNotes";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { styleOf } from "../../../../lib/chem/style";
import { thingsNamed } from "../presenting/slideSteps";
import { smallPicture, thingName } from "../presenting/stepPicture";
import type { Atom, Bond, Drawn, Molecule3D, Slide, SlideStep, Thing, ThingKind } from "./types";
import "../../../../testing/slidesThere";

const C = (id: number, x: number, y = 0): Atom => ({ id, el: "C", x, y, r: 0.3 });
/** A chain of carbons from (x, y), numbered from `first`, its bonds after them. */
const chain = (first: number, n: number, x: number, y = 0): { atoms: Atom[]; bonds: Bond[] } => ({
  atoms: Array.from({ length: n }, (_, i) => C(first + i, x + i, y + (i % 2) * 0.5)),
  bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: first + n + i, a: first + i, b: first + i + 1, order: 1 as const })),
});
// (a picture a paste has the bytes of: one it has not is not put down)
let P = "a".repeat(64);
beforeAll(async () => {
  const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  P = (await holdPicture(Uint8Array.from(atob(pixel), (c) => c.charCodeAt(0))))!.sha256;
});
const picture = (id: number, x: number, y = 0) => ({ id, name: `p${id}.png`, sha256: P, media: "image/png" as const, px: [10, 10] as [number, number], x, y, w: 2, h: 2 });
const SLIDE = { w: 32, h: 18 };
/** What the page says of steps a slide is left without. */
const lost = () => useNotices.getState().notices.filter((n) => n.id === "slide-steps-lost").map((n) => n.text);
beforeEach(() => useNotices.setState({ notices: [] }));

/** Two slides, side by side: on the first a propane (atoms 1-3), an ethane (11, 12) and picture 1; on the second picture 2 and an arrow. */
function editor(more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const [a, b] = [chain(1, 3, -8), chain(11, 2, 4)];
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] },
    nextId: 100,
    pictures: [picture(1, 0, 5), picture(2, 50, 5)],
    nextPictureId: 3,
    arrows: [{ id: 1, x: 50, y: 0, angle: 0, length: 3 }],
    nextArrowId: 2,
    slides: [
      { id: 1, x: 0, y: 0, ...SLIDE },
      { id: 2, x: 50, y: 0, ...SLIDE },
    ],
    nextSlideId: 3,
    ...more,
  }));
  const state = () => store.getState();
  const steps = (slide = 0) => state().slides[slide].steps ?? [];
  const named = (slide = 0) => steps(slide).map((s) => thingsNamed(s));
  /** A step put on a slide as the workspace keeps it. */
  const put = (slide: number, ...ss: Partial<SlideStep>[]) =>
    doc.edit("steps", (d) => ({ ...d, slides: d.slides!.map((s, i) => (i === slide ? { ...s, steps: ss.map((x, k) => ({ id: k + 1, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...x })) } : s)) }));
  return { doc, store, state, steps, named, put };
}
const pic = (id: number): Thing => ({ thing: "picture", id });

describe("a step for what is selected", () => {
  it("is on all of it that lies on a slide, each structure whole and once, and one undo takes it back", () => {
    const { doc, state, steps } = editor();
    state().setSel({ atoms: new Set([2, 3]), bonds: new Set() });
    state().selectPictures([1], true);
    const depth = doc.history().undoDepth;
    expect(state().addStepsForSelection("in", null)).toBe(true);
    expect(steps()).toEqual([{ id: 1, motion: "in", things: [{ structure: 1 }, pic(1)], start: "click", seconds: 0.5 }]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(steps()).toEqual([]);
  });

  it("is one on each slide the selection lies on, in one undo step; none for what lies on no slide of the talk", () => {
    const { doc, state, named } = editor({ pictures: [picture(1, 0, 5), picture(2, 50, 5), picture(3, 0, 90)] });
    state().selectPictures([1, 2, 3]);
    const depth = doc.history().undoDepth;
    expect(state().addStepsForSelection("out", null)).toBe(true);
    expect([named(0), named(1)]).toEqual([[[pic(1)]], [[pic(2)]]]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    state().selectPictures([3]);
    expect(state().addStepsForSelection("in", null)).toBe(false);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("of slides one within another, is on the one most nearly in view - or, that not known, the smaller", () => {
    const within: Partial<WorkspaceDocument> = { slides: [{ id: 1, x: 0, y: 0, ...SLIDE }, { id: 2, x: 0, y: 5, w: 6.4, h: 3.6 }] };
    const on = (view: { x0: number; y0: number; x1: number; y1: number } | null) => {
      const { state, named } = editor(within);
      state().selectPictures([1]);
      state().addStepsForSelection("in", view);
      return [named(0).length, named(1).length];
    };
    expect(on(null)).toEqual([0, 1]);
    expect(on({ x0: -17, x1: 17, y0: -10, y1: 10 })).toEqual([1, 0]);
    expect(on({ x0: -3, x1: 3, y0: 3, y1: 7 })).toEqual([0, 1]);
  });

  it("chosen in the list, selects what it is on, and that alone", () => {
    const { state, put } = editor();
    put(0, { things: [{ structure: 11 }, pic(1)] });
    state().selectSlides([2]);
    state().selectThings(thingsNamed(state().slides[0].steps![0]));
    expect([[...state().sel.atoms], [...state().selPictures], [...state().selSlides]]).toEqual([[11, 12], [1], []]);
  });
});

describe("the steps, as the page is edited", () => {
  it("a thing deleted goes from its steps, a step left with nothing goes, and one Undo brings all of it back", () => {
    const { doc, state, named, put } = editor();
    put(0, { things: [pic(1)] }, { things: [pic(1), { structure: 1 }] });
    state().selectPictures([1]);
    state().deleteSelection();
    expect(named()).toEqual([[{ structure: 1 }]]);
    expect(state().pictures.map((p) => p.id)).toEqual([2]);
    doc.undo();
    expect(state().pictures.map((p) => p.id)).toEqual([1, 2]);
    expect(named()).toEqual([[pic(1)], [pic(1), { structure: 1 }]]);
  });

  it("a structure moved, drawn on or named by an atom that goes keeps its steps; wholly gone, it has none", () => {
    const { state, named, put } = editor();
    put(0, { things: [{ structure: 1 }] });
    state().moveAtoms([{ id: 1, x: -9, y: 1 }], "drag");
    expect(named()).toEqual([[{ structure: 1 }]]);
    state().setSel({ atoms: new Set([1]), bonds: new Set() });
    state().deleteSelection();
    const [t] = named()[0];
    expect("structure" in t && [2, 3].includes(t.structure)).toBe(true);
    state().setSel({ atoms: new Set([2, 3]), bonds: new Set() });
    state().deleteSelection();
    expect(named()).toEqual([]);
    expect("steps" in state().slides[0]).toBe(false);
  });

  it("a structure cleaned up is drawn anew and keeps its step", async () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }] });
    const bent = e.state().model;
    await cleanUp(e.store, new Set([1, 2, 3]), CLEAN_UP_DEFAULTS);
    expect(e.state().model).not.toEqual(bent);
    expect(e.named()).toEqual([[{ structure: 1 }]]);
  });

  it("a structure cut in two leaves its step on the piece with the atom that names it", () => {
    const { state, named, put } = editor();
    put(0, { things: [{ structure: 1 }] });
    state().setSel({ atoms: new Set(), bonds: new Set([5]) });
    state().deleteSelection();
    expect(state().model.bonds.map((b) => b.id)).toEqual([4, 13]);
    expect(named()).toEqual([[{ structure: 1 }]]);
  });

  it("a thing going over into another goes with either; two structures joined into one go over into nothing", () => {
    const morph = { motion: "morph" as const, things: [{ structure: 1 }], into: { structure: 11 } };
    const gone = editor();
    gone.put(0, morph);
    gone.state().setSel({ atoms: new Set([11, 12]), bonds: new Set() });
    gone.state().deleteSelection();
    expect(gone.named()).toEqual([]);
    const joined = editor();
    joined.put(0, morph);
    joined.doc.edit("join", (d) => ({ ...d, model: { ...d.model, bonds: [...d.model.bonds, { id: 99, a: 3, b: 11, order: 1 as const }] } }));
    expect(joined.named()).toEqual([]);
    joined.doc.undo();
    expect(joined.named()).toEqual([[{ structure: 1 }, { structure: 11 }]]);
  });

  it("a text's sheet taken off the page takes its steps, the text staying in the column", () => {
    const { doc, state, named, put } = editor({ texts: [{ id: 1, name: "notes.txt", text: "x", at: { x: 0, y: 0 } }] as WorkspaceDocument["texts"] });
    put(0, { things: [{ thing: "text", id: 1 }] });
    expect(named()).toHaveLength(1);
    doc.edit("off", (d) => ({ ...d, texts: d.texts!.map(({ at: _, ...t }) => t) }) as WorkspaceDocument);
    expect(state().texts).toHaveLength(1);
    expect(named()).toEqual([]);
  });

  it("a slide put elsewhere in the talk takes its steps along, and a slide deleted, its own; the rest untouched, object for object", () => {
    const { state, put, steps } = editor();
    put(0, { things: [pic(1)] });
    put(1, { things: [pic(2)] });
    const [one, two] = [steps(0), steps(1)];
    state().orderSlide(1, 1);
    expect([steps(0), steps(1)]).toEqual([two, one]);
    state().removeSlide(2);
    expect(state().slides.map((s) => s.steps)).toEqual([one]);
    expect(state().slides[0].steps).toBe(one);
  });

  it("the list is shut by a text or a PDF read, and shows again what was under it", () => {
    const { state } = editor({ texts: [{ id: 1, name: "a.txt", text: "x" }, { id: 2, name: "b.txt", text: "y" }] as WorkspaceDocument["texts"] });
    state().showText(1);
    state().showStepList(true);
    expect([state().stepListShown, state().textsOpen, state().textShown]).toEqual([true, true, 1]);
    state().showStepList(false);
    expect([state().stepListShown, state().textsOpen, state().textShown]).toEqual([false, true, 1]);
    state().showStepList(true);
    state().showText(2);
    expect([state().stepListShown, state().textsOpen, state().textShown]).toEqual([false, true, 2]);
    // (nothing under it: the column shuts with it - and opens again on it)
    const bare = editor();
    bare.state().showStepList(true);
    bare.state().addSlide({ x: 0, y: 40, ...SLIDE });
    expect([bare.state().stepListShown, bare.state().textsOpen]).toEqual([true, true]);
    bare.state().showStepList(false);
    expect([bare.state().stepListShown, bare.state().textsOpen]).toEqual([false, false]);
  });
});

/** One thing of every kind a step can name, all on one slide but the second of each two; and the steps naming the second. */
const HAND = { pen: "pen" as const, width: 1 as const, strokes: [{ points: [0, 0, 0.5, 1, 1, 0.5] }] };
const kinds = (): Partial<WorkspaceDocument> => ({
  pictures: [picture(1, 0, 5), picture(2, 3, 5)],
  arrows: [1, 2].map((id) => ({ id, x: id, y: 0, angle: 0, length: 1 })),
  pluses: [1, 2].map((id) => ({ id, x: id, y: -2 })),
  captions: [1, 2].map((id) => ({ id, x: id, y: -3, text: `words ${id}` })),
  shapes: [1, 2].map((id) => ({ id, kind: "rect" as const, x0: id, y0: -5, x1: id + 1, y1: -4 })),
  inks: [1, 2].map((id) => ({ ...HAND, id })),
  relations: [1, 2].map((id) => ({ id, kind: "link" as const, ends: [{ atom: 1 }, { atom: 10 + id }] })) as WorkspaceDocument["relations"],
  pdfs: [1, 2].map((id) => ({ id, name: `${id}.pdf`, sha256: String(id).repeat(64), pages: [[612, 792]] as [number, number][], x: 9, y: 0, page: 0 })) as WorkspaceDocument["pdfs"],
});
const NAMED: ThingKind[] = ["picture", "arrow", "plus", "caption", "shape", "ink", "relation", "pdf"];

describe("the steps in a workspace's file", () => {
  it("a slide without steps is written as it always was, to the byte", () => {
    const { state } = editor();
    const text = workspaceText(state());
    expect(JSON.parse(text).slides).toEqual([{ id: 1, x: 0, y: 0, ...SLIDE }, { id: 2, x: 50, y: 0, ...SLIDE }]);
    expect(text).not.toMatch(/steps":\[\{"motion|"change"/);
    // (steps given and taken away leave no trace)
    state().selectPictures([1]);
    state().addStepsForSelection("in", null);
    expect(workspaceText(state())).not.toBe(text);
    state().removeSlideStep(1);
    expect(workspaceText(state())).toBe(text);
  });

  it("each names its things by where the file has them, and they come back as they were", () => {
    const { state, put, named } = editor(kinds());
    put(0, { things: [{ structure: 11 }], start: "come" }, { motion: "out", things: NAMED.map((thing) => ({ thing, id: 2 })), start: "after", seconds: 1.5 }, { motion: "morph", things: [{ structure: 1 }], into: pic(1), start: "with" });
    state().changeToSlide(2, { fade: 0.8, pairs: [{ from: { structure: 1 }, into: pic(2) }] });
    const text = workspaceText(state());
    const file = JSON.parse(text).slides as { steps?: { things: unknown[] }[] }[];
    expect(file[0].steps![1].things).toEqual(NAMED.map((thing) => ({ thing, at: 1 })));
    expect(file[0].steps!.some((s) => "id" in s)).toBe(false);
    const back = editor();
    back.state().openWorkspace(readWorkspace(text)!, true);
    // (each thing the same one: by what it is, its id being the opened page's own)
    const what = (e: ReturnType<typeof editor>) => (t: Thing) => {
      if ("structure" in t) return e.state().fullModel.atoms.find((a) => a.id === t.structure)!.x;
      const list = { picture: e.state().pictures, arrow: e.state().arrows, plus: e.state().pluses, caption: e.state().captions, shape: e.state().shapes, ink: e.state().inks, relation: e.state().relations, pdf: e.state().pdfs }[t.thing as "picture"] as { id: number }[];
      return `${t.thing} ${list.findIndex((x) => x.id === t.id)}`;
    };
    const here = { state, put, named } as ReturnType<typeof editor>;
    expect(back.named().map((ts) => ts.map(what(back)))).toEqual(named().map((ts) => ts.map(what(here))));
    expect(back.steps().map(({ id, motion, start, seconds }) => [id, motion, start, seconds])).toEqual([
      [1, "in", "come", 0.5],
      [2, "out", "after", 1.5],
      [3, "morph", "with", 0.5],
    ]);
    expect(back.state().slides[1].change).toMatchObject({ fade: 0.8, pairs: [{ into: pic(2) }] });
    expect(JSON.parse(workspaceText(back.state())).slides).toEqual(file);
  });

  it("a thing that does not read leaves the steps on those after it where they were, and is said", () => {
    const { state, put } = editor(kinds());
    put(0, { things: [pic(1)] }, { things: [pic(2)] }, { things: [{ thing: "shape", id: 2 }] });
    const file = JSON.parse(workspaceText(state()));
    file.pictures[0].px = "none";
    file.shapes[0].kind = "blob";
    const { workspace, leftOut } = readNoted(JSON.stringify(file));
    const back = editor();
    back.state().openWorkspace(workspace, true);
    expect(back.state().pictures.map((p) => p.name)).toEqual(["p2.png"]);
    expect(back.named().map((ts) => ts.map((t) => ("thing" in t ? [t.thing, at(back, t)] : t)))).toEqual([[["picture", 0]], [["shape", 0]]]);
    expect(leftOut).toMatchObject({ slideStep: 1 });
  });

  it("of a step on several things, those that do not read are said, each, and the step is on the others", () => {
    const { state, put } = editor(kinds());
    put(0, { things: [pic(1), pic(2), { thing: "shape", id: 2 }] }, { things: [pic(1)] }, { things: [{ structure: 1 }, pic(2)] });
    const file = JSON.parse(workspaceText(state()));
    file.pictures[0].px = "none";
    file.slides[0].steps[2].things.push({ structure: 999 }, { thing: "gone", at: 0 }, null);
    const { workspace, leftOut } = readNoted(JSON.stringify(file));
    const back = editor();
    back.state().openWorkspace(workspace, true);
    expect(back.named().map((ts) => ts.map((t) => ("thing" in t ? [t.thing, at(back, t)] : "structure")))).toEqual([[["picture", 0], ["shape", 1]], ["structure", ["picture", 0]]]);
    expect(leftOut).toEqual({ picture: 1, slideStep: 1, slideStepThing: 4 });
    expect(leftOutSaid(leftOut)).toBe("1 picture, 1 step of a slide and 4 things slides' steps were on in the file could not be read and were left out.");
  });

  it("what is no step is left out, the slide and its other steps kept", () => {
    const { state, put } = editor();
    put(0, { things: [pic(1)] });
    const file = JSON.parse(workspaceText(state()));
    const good = file.slides[0].steps[0];
    file.slides[0].steps = [null, { ...good, motion: "spin" }, { ...good, start: "never" }, { ...good, seconds: -1 }, { ...good, things: [] }, { ...good, things: [{ thing: "picture", at: 7 }] }, { ...good, things: [{ structure: 999 }] }, { ...good, motion: "morph" }, good];
    file.slides[1].change = { fade: "slow", pairs: [{ from: good.things[0] }] };
    const { workspace, leftOut } = readNoted(JSON.stringify(file));
    // (the eight that are none, and the fade and the pair)
    expect(leftOut).toEqual({ slideStep: 10 });
    const back = editor();
    back.state().openWorkspace(workspace, true);
    expect(back.named()).toEqual([[pic(1)]]);
    expect(back.state().slides).toHaveLength(2);
    expect("change" in back.state().slides[1]).toBe(false);
  });

  it("a drawing opened over the page's brings its slides after those there, each one's steps on its own things", () => {
    const hand = { inks: [{ ...HAND, id: 1 }], nextInkId: 2 };
    const other = editor(hand);
    other.put(0, { things: [{ structure: 1 }, pic(1), { thing: "ink", id: 1 }] }, { things: [{ thing: "arrow", id: 1 }] });
    const { state, named, put } = editor(hand);
    put(0, { things: [pic(2)] }, { things: [{ structure: 1 }] }, { things: [{ thing: "arrow", id: 1 }, { thing: "ink", id: 1 }] });
    state().openModel(readWorkspace(workspaceText(other.state()))!.drawn);
    expect(state().slides).toHaveLength(4);
    // (the page's: its structures and arrows gone with their steps, though the file's have the same ids; its pictures and writing there still)
    expect(named(0)).toEqual([[pic(2)], [{ thing: "ink", id: 1 }]]);
    // (the file's: its picture is not opened)
    expect(state().inks.map((k) => k.id)).toEqual([1, 2]);
    expect(named(2)).toEqual([[{ structure: 1 }, { thing: "ink", id: 2 }]]);
    const ids = state().slides.flatMap((x) => (x.steps ?? []).map((y) => y.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

const at = (e: ReturnType<typeof editor>, t: Exclude<Thing, { structure: number }>) => (({ picture: e.state().pictures, shape: e.state().shapes }) as Record<string, { id: number }[]>)[t.thing].findIndex((x) => x.id === t.id);
const readNoted = (text: string) => {
  const workspace = readWorkspace(text)!;
  return { workspace, leftOut: workspace.leftOut };
};

describe("the steps in a copy", () => {
  /** What is selected, copied as Meno's own record has it, and pasted here. */
  const copied = (e: ReturnType<typeof editor>): Drawn => readRecord(recordText(partTaken(e.state())!.part))!;

  it("a thing of a step that does not read in a copy is said, as of a file", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] });
    e.state().selectOnSlide(1);
    const record = JSON.parse(recordText(partTaken(e.state())!.part));
    record.pictures[0].px = "none";
    const read = readRecord(JSON.stringify(record))!;
    expect(read.slides![0].steps!.map((s) => s.things)).toEqual([[{ structure: 1 }]]);
    expect(read.leftOut).toEqual({ picture: 1, slideStepThing: 1 });
  });

  it("a slide copied with what is on it brings its steps, on the copies", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] }, { things: [{ structure: 11 }], motion: "out" });
    e.state().selectOnSlide(1);
    e.state().pasteModel(centredAt(copied(e), { x: 0, y: 100 }));
    expect(e.state().slides).toHaveLength(3);
    const made = e.state().slides[2] as Slide;
    expect(made.steps!.map((s) => [s.motion, s.things.length])).toEqual([["in", 2], ["out", 1]]);
    const [s, p] = made.steps![0].things as [{ structure: number }, { id: number }];
    expect(e.state().model.atoms.find((a) => a.id === s.structure)!.y).toBeGreaterThan(50);
    expect(e.state().pictures.find((x) => x.id === p.id)!.y).toBeGreaterThan(50);
    // (and the slide copied keeps its own)
    expect(e.named()).toEqual([[{ structure: 1 }, pic(1)], [{ structure: 11 }]]);
  });

  it("a slide copied without something its steps are on brings those left; a thing copied without its slide, no step", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] }, { things: [pic(1)] });
    e.state().selectSlides([1]);
    e.state().setSel({ atoms: new Set([1, 2, 3]), bonds: new Set([4, 5]) });
    e.state().selectSlides([1], true);
    const part = copied(e);
    expect(part.slides![0].steps!.map((s) => s.things.length)).toEqual([1]);
    e.state().clearSel();
    e.state().selectPictures([1]);
    e.state().pasteModel(centredAt(copied(e), { x: 0, y: 100 }));
    expect(e.state().pictures).toHaveLength(3);
    expect(e.named().flat().filter((t) => "thing" in t && t.id === 3)).toEqual([]);
  });

  it("a picture whose bytes are not here is not put down, and the steps on those after it are on them still", () => {
    const e = editor({ pictures: [{ ...picture(1, 0, 5), sha256: "a".repeat(64) }, picture(2, 5, 5)] });
    e.put(0, { things: [pic(1)] }, { things: [pic(2)], motion: "out" });
    e.state().selectOnSlide(1);
    e.state().pasteModel(centredAt(copied(e), { x: 0, y: 100 }));
    const made = e.state().slides[2] as Slide;
    expect(e.state().pictures.map((p) => p.name)).toEqual(["p1.png", "p2.png", "p2.png"]);
    expect(made.steps!.map((s) => [s.motion, s.things])).toEqual([["out", [pic(e.state().pictures[2].id)]]]);
  });

  it("a structure copied in part, without the atom that names it, is named by one that went along", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }] }, { things: [{ structure: 11 }] });
    e.state().setSel({ atoms: new Set([2, 3]), bonds: new Set() });
    e.state().selectSlides([1], true);
    e.state().pasteModel(centredAt(copied(e), { x: 0, y: 100 }));
    const { model, slides } = e.state();
    const pasted = model.atoms.slice(-2).map((a) => a.id);
    expect(model.atoms).toHaveLength(7);
    expect(slides[2].steps!.map((s) => s.things)).toEqual([[{ structure: pasted[0] }]]);
  });

  /** What is selected cut, as the page's own cut does it, and its record. */
  const cut = (e: ReturnType<typeof editor>): Drawn => {
    const taken = partTaken(e.state())!;
    const record = readRecord(recordText(taken.part))!;
    e.state().deleteDrawn(taken.cut ?? taken.part, taken.ids3d, { ...taken, page: e.state() });
    return record;
  };
  const away = { x: 0, y: 100 };

  it("cut and pasted, a slide with what is on it has its steps still, on what was pasted", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }] }, { things: [{ structure: 11 }, pic(1)], motion: "out" });
    e.state().selectOnSlide(1);
    const part = cut(e);
    expect(e.state().slides.map((s) => s.id)).toEqual([2]);
    expect(e.state().model.atoms).toEqual([]);
    e.state().pasteModel(centredAt(part, away));
    // (the propane's first atom and the ethane's, as they were pasted: the first and the fourth of the page's five)
    const ids = e.state().model.atoms.map((a) => a.id);
    expect(ids).toHaveLength(5);
    expect(e.steps(1).map((s) => [s.motion, s.things])).toEqual([["in", [{ structure: ids[0] }]], ["out", [{ structure: ids[3] }, pic(3)]]]);
  });

  it("cut with molecules in 3D of which one was deleted while the copy was made, it has its steps on the right one still", () => {
    const e = editor();
    const at = (id: number) => ({ id, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 3 * id, y: 0 } }) as unknown as Molecule3D;
    e.doc.edit("made", (d) => ({ ...d, molecules3d: [1, 2, 3].map(at), nextMolecule3dId: 4 }));
    e.put(0, { things: [{ thing: "molecule", id: 2 }] }, { things: [{ structure: 1 }], motion: "out" });
    e.state().selectSlides([1]);
    e.store.setState({ sel3d: new Set([1, 2, 3]) });
    const page = e.state();
    const taken = partTaken(page)!;
    const record = readRecord(recordText(taken.part))!;
    e.doc.edit("delete molecule", (d) => removeMolecules3d(d, [1]));
    e.state().deleteDrawn(taken.cut ?? taken.part, [2, 3], { ...taken, page });
    e.state().pasteModel(centredAt(record, away));
    // (three pasted, 4 to 6, the second of them the one its step was on; the other step on the propane, which stayed)
    expect(e.state().molecules3d.map((m) => m.id)).toEqual([4, 5, 6]);
    expect(e.steps(1).map((s) => s.things)).toEqual([[{ thing: "molecule", id: 5 }], [{ structure: 1 }]]);
  });

  it("a slide cut alone and pasted on its page has all its steps, and how the talk comes to it, on the things it left there", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] }, { things: [{ structure: 11 }], motion: "out", start: "after", seconds: 2 });
    e.doc.edit("change", (d) => ({ ...d, slides: d.slides!.map((s) => (s.id === 1 ? { ...s, change: { fade: 0.4, pairs: [{ from: { thing: "arrow" as const, id: 1 }, into: pic(1) }] } } : s)) }));
    const was = e.state().slides[0];
    e.state().selectSlides([1]);
    const part = cut(e);
    expect(e.state().slides.map((s) => s.id)).toEqual([2]);
    e.state().pasteModel(centredAt(part, away));
    const now = e.state().slides[1];
    expect(now.y).toBe(100);
    expect(now.steps!.map(({ id: _, ...s }) => s)).toEqual(was.steps!.map(({ id: _, ...s }) => s));
    expect(now.change).toEqual(was.change);
    // (undone and pasted again, the same; pasted once more, it is a copy of a slide that is there: none of its things came with it)
    e.doc.undo();
    e.state().pasteModel(centredAt(part, away));
    expect(e.named(1)).toEqual([[{ structure: 1 }, pic(1)], [{ structure: 11 }]]);
    e.state().pasteModel(centredAt(part, away));
    expect(e.state().slides[2].steps).toBeUndefined();
    // (and cut again from where it is now)
    e.state().selectSlides([e.state().slides[1].id]);
    e.state().pasteModel(centredAt(cut(e), away));
    expect(e.named(2)).toEqual([[{ structure: 1 }, pic(1)], [{ structure: 11 }]]);
  });

  it("a slide cut with one of its things has its steps on that one as pasted, and on those left where they were - not on one deleted since", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] }, { things: [{ structure: 11 }] }, { things: [pic(1)] });
    e.state().selectPictures([1]);
    e.state().selectSlides([1], true);
    const part = cut(e);
    e.state().setSel({ atoms: new Set([11, 12]), bonds: new Set() });
    e.state().deleteSelection();
    e.state().pasteModel(centredAt(part, away));
    expect(e.named(1)).toEqual([[{ structure: 1 }, pic(3)], [pic(3)]]);
  });

  it("copied alone, or pasted on another page, a slide has no step on things that did not come with it", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] });
    e.state().selectSlides([1]);
    e.state().pasteModel(centredAt(copied(e), away));
    expect(e.state().slides[2].steps).toBeUndefined();
    // (another page with things of the same names, a slide of its own cut from it)
    const other = editor();
    other.put(0, { things: [{ structure: 11 }] });
    other.state().selectSlides([1]);
    cut(other);
    e.state().selectSlides([1]);
    const part = cut(e);
    other.state().pasteModel(centredAt(part, away));
    expect(other.state().slides.map((s) => s.steps)).toEqual([undefined, undefined]);
  });

  it("an orbital, on an atom or free on the page, is given a step, goes with its slide's copy, and is let go of as it is deleted", () => {
    const e = editor();
    e.doc.edit("page", (d) => ({ ...d, relations: [{ id: 1, kind: "orbital", ends: [{ atom: 1 }], shape: { form: "p" } }, { id: 2, kind: "orbital", ends: [], at: { x: 5, y: 5 }, shape: { form: "s" } }], nextRelationId: 3 }));
    const orbital = (id: number): Thing => ({ thing: "relation", id });
    for (const id of [1, 2]) {
      e.state().clearSel();
      e.state().selectPushes([id]);
      expect(e.state().addStepsForSelection("in", null)).toBe(true);
      // (a small drawing of its own in the list; by name, an orbital)
      expect(smallPicture(e.state(), orbital(id), styleOf(e.state().docStyle))).toContain("<svg");
      expect(thingName(e.state(), orbital(id))).toBe("Orbital");
    }
    expect(e.named(0)).toEqual([[orbital(1)], [orbital(2)]]);
    e.state().clearSel();
    e.state().selectSlides([1]);
    e.state().selectPushes([1, 2]);
    const part = copied(e);
    e.state().pasteModel(centredAt(part, away));
    expect(e.named(e.state().slides.length - 1)).toEqual([[orbital(3)], [orbital(4)]]);
    e.doc.undo();
    e.state().removePush(2);
    expect(e.named(0)).toEqual([[orbital(1)]]);
    e.doc.undo();
    expect(e.named(0)).toEqual([[orbital(1)], [orbital(2)]]);
  });

  it("a copy made after a cut was undone is of the slide as copied, not as cut", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }] });
    e.state().selectSlides([1]);
    cut(e);
    e.doc.undo();
    e.put(0, { things: [{ structure: 1 }] }, { things: [pic(1)] });
    e.state().selectSlides([1]);
    const part = copied(e);
    e.state().selectSlides([1]);
    e.state().deleteSelection();
    expect(e.state().slides.map((s) => s.id)).toEqual([2]);
    e.state().pasteModel(centredAt(part, away));
    // (its things did not come with it, and the slide that is on them is gone: said)
    expect(e.state().slides[1].steps).toBeUndefined();
    expect(lost()).toEqual(["2 steps of what was pasted showed things that did not come with it and are not on this page."]);
  });

  it("cut and pasted, both undone, and pasted: a copy of the slide that is there again, with no step on its things", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }, pic(1)] });
    e.state().selectSlides([1]);
    const part = cut(e);
    e.state().pasteModel(centredAt(part, away));
    expect(e.named(1)).toEqual([[{ structure: 1 }, pic(1)]]);
    e.doc.undo();
    e.doc.undo();
    expect(e.named(0)).toEqual([[{ structure: 1 }, pic(1)]]);
    e.state().pasteModel(centredAt(part, away));
    expect(e.state().slides.map((s) => s.steps?.length ?? 0)).toEqual([1, 0, 0]);
    expect(lost()).toEqual([]);
    // (both redone: cut again, and pasted - the same)
    e.doc.undo();
    e.doc.redo();
    expect(e.state().slides).toHaveLength(3);
  });

  it("cut alone, its structure's naming atom deleted since: the slide pasted has its step on the structure still - and one on a thing gone since is said", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }] }, { things: [pic(1)] }, { things: [{ structure: 1 }], motion: "morph", into: { structure: 11 } });
    e.state().selectSlides([1]);
    const part = cut(e);
    e.state().deleteAtom(1);
    e.state().removePicture(1);
    e.state().pasteModel(centredAt(part, away));
    expect(e.named(1)).toEqual([[{ structure: 2 }], [{ structure: 2 }, { structure: 11 }]]);
    expect(lost()).toEqual(["A step of the slide pasted showed something that did not come with it and is not on this page."]);
    e.doc.undo();
    e.doc.redo();
    expect(e.named(1)).toEqual([[{ structure: 2 }], [{ structure: 2 }, { structure: 11 }]]);
  });

  it("cut, its page put away by another file and had back by an undo, a slide pasted has its steps; pasted in another window, or once its cut is undone and its things' names given again, it has none, said", () => {
    const e = editor();
    e.put(0, { things: [{ structure: 1 }] }, { things: [pic(1)] });
    e.state().selectSlides([1]);
    const part = cut(e);
    e.state().openWorkspace(readWorkspace(workspaceText(e.state()))!);
    e.doc.undo();
    e.state().pasteModel(centredAt(part, away));
    expect(e.named(1)).toEqual([[{ structure: 1 }], [pic(1)]]);
    expect(lost()).toEqual([]);
    const other = editor();
    other.state().pasteModel(centredAt(part, away));
    expect(other.state().slides[2].steps).toBeUndefined();
    expect(lost()).toEqual(["2 steps of what was pasted showed things that did not come with it and are not on this page."]);
    // (a picture put, a step on it, the slide cut: all undone, and another picture put, which is given the same number)
    useNotices.setState({ notices: [] });
    const f = editor();
    const put = (name: string) => f.doc.edit("add picture", (d) => addPicture(d, { ...picture(0, 5), name }));
    put("one.png");
    f.put(0, { things: [pic(3)] });
    f.state().selectSlides([1]);
    const slide = cut(f);
    for (let k = 0; k < 3; k++) f.doc.undo();
    put("another.png");
    f.state().removeSlide(1);
    expect(f.state().pictures[2]).toMatchObject({ id: 3, name: "another.png" });
    f.state().pasteModel(centredAt(slide, away));
    expect(f.state().slides[1].steps).toBeUndefined();
    expect(lost()).toEqual(["A step of the slide pasted showed something that did not come with it and is not on this page."]);
  });

  it("cut alone and pasted once another file is open in the page's place, a slide has no step on what has the same names there", () => {
    type E = ReturnType<typeof editor>;
    // (the file: the page itself as it stands with the slide cut, opened over it; and a drawing put in place of the page's, or opened as a page of its own)
    for (const open of [(e: E) => e.state().openWorkspace(readWorkspace(workspaceText(e.state()))!), (e: E) => e.state().replaceModel(chain(1, 3, 0)), (e: E) => e.state().openModel(chain(1, 3, 0))]) {
      const e = editor();
      e.put(1, { things: [{ structure: 1 }] });
      e.state().selectSlides([2]);
      const part = cut(e);
      open(e);
      expect(e.state().model.atoms.some((a) => a.id === 1)).toBe(true);
      e.state().pasteModel(centredAt(part, away));
      expect(e.state().slides[e.state().slides.length - 1]).toMatchObject({ y: 100 });
      expect(e.state().slides.flatMap((s) => s.steps ?? [])).toEqual([]);
    }
  });
});
