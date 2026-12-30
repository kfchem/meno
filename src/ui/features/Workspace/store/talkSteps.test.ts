/** Where a talk is as it is gone through step by step (docs/PRESENTING.md, *A talk*, *Steps*; presenting/talk), and what of the page is not there then. */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { talkMoves } from "../presenting/printFrames";
import { changeBetween, doneOn, talkSteps, thereNow, thingsAway } from "../presenting/talk";
import { workspaceText } from "../utils/workspace";
import type { Atom, SlideStep, Thing } from "./types";
import "../../../../testing/slidesThere";

const C = (id: number, x: number, y = 0): Atom => ({ id, el: "C", x, y, r: 0.3 });
const plus = (id: number, x: number, y = 0) => ({ id, x, y });
const the = (id: number): Thing => ({ thing: "plus", id });

/**
 * Three slides side by side, a print frame between: on the first an ethane (atoms 1, 2) and "+" 1 and 2, on the second "+" 3, on the
 * third "+" 4; `steps`, each slide's.
 */
function talk(...steps: Partial<SlideStep>[][]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  let id = 1;
  const slide = (k: number, n: number, x: number) => ({
    id: k,
    x,
    y: 0,
    w: 32,
    h: 18,
    ...(steps[n] ? { steps: steps[n].map((s) => ({ id: id++, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...s })) } : {}),
  });
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [C(1, -8), C(2, -7)], bonds: [{ id: 3, a: 1, b: 2, order: 1 as const }] },
    nextId: 100,
    pluses: [plus(1, 0), plus(2, 5), plus(3, 50), plus(4, 100)],
    nextPlusId: 5,
    slides: [slide(1, 0, 0), { id: 9, x: 25, y: 40, w: 21, h: 29.7, paper: { size: "a4" as const } }, slide(2, 1, 50), slide(3, 2, 100)],
    nextSlideId: 10,
  }));
  const state = () => store.getState();
  const away = () => thingsAway(state(), state().presenting!);
  return { doc, state, away };
}
const on = (e: ReturnType<typeof talk>, n = 1) => {
  for (let i = 0; i < n; i++) e.state().presentOn();
  return e.state().presenting;
};
const back = (e: ReturnType<typeof talk>, n = 1) => {
  for (let i = 0; i < n; i++) e.state().presentBack();
  return e.state().presenting;
};

describe("a talk gone through step by step", () => {
  const three = () => talk([{ things: [the(1)] }, { things: [the(2)], start: "with" }, { things: [the(1)], motion: "out" }], undefined as never, [{ things: [the(4)] }]);

  it("goes on by the clicks of the slide shown, then to the next slide, and stays at the last one's end", () => {
    const e = three();
    e.state().present(0);
    expect(e.state().presenting).toEqual({ at: 0 });
    expect(e.away()).toEqual(["plus:1", "plus:2", "plus:4"]);
    expect(on(e)).toEqual({ at: 0, done: { 1: 1 } });
    expect(e.away()).toEqual(["plus:4"]);
    expect(on(e)).toEqual({ at: 0, done: { 1: 2 } });
    expect(e.away()).toEqual(["plus:1", "plus:4"]);
    // (what was gone through is as it was left, while the next slide is shown)
    expect(on(e)).toEqual({ at: 1, done: { 1: 2 } });
    expect(e.away()).toEqual(["plus:1", "plus:4"]);
    expect(on(e)).toEqual({ at: 2, done: { 1: 2 } });
    expect(on(e)).toEqual({ at: 2, done: { 1: 2, 3: 1 } });
    const end = e.state().presenting;
    expect(on(e)).toBe(end);
  });

  it("goes back a step at a time, and from a slide as it comes to the one before with all of it done", () => {
    const e = three();
    e.state().present(0);
    on(e, 4);
    expect(back(e)).toEqual({ at: 1, done: { 1: 2 } });
    expect(back(e)).toEqual({ at: 0, done: { 1: 2 } });
    expect(back(e)).toEqual({ at: 0, done: { 1: 1 } });
    expect(back(e)).toEqual({ at: 0 });
    const start = e.state().presenting;
    expect(back(e)).toBe(start);
    // (from the second, which has no steps, to the first at its end)
    e.state().presentAt(1);
    expect(back(e)).toEqual({ at: 0, done: { 1: 2 } });
    // a slide left by going back is as it comes again
    e.state().presentAt(2);
    on(e);
    expect(e.away()).toEqual(["plus:1"]);
    back(e, 2);
    expect(e.away()).toEqual(["plus:1", "plus:4"]);
  });

  it("goes to a slide as it comes, by its place - the one shown too - and nowhere past the ends", () => {
    const e = three();
    e.state().present(0);
    on(e, 2);
    e.state().presentAt(0);
    expect(e.state().presenting).toEqual({ at: 0 });
    on(e, 3);
    e.state().presentAt(0);
    expect(e.state().presenting).toEqual({ at: 0 });
    const was = e.state().presenting;
    for (const to of [-1, 3, 0]) {
      e.state().presentAt(to);
      expect(e.state().presenting).toBe(was);
    }
  });

  it("brings what comes by itself once the slide has come, once; a click before then brings it", () => {
    const e = talk([{ things: [the(1)], start: "come" }, { things: [the(2)] }], [{ things: [the(3)], start: "come" }]);
    const here = () => doneOn(e.state().presenting!, e.state().slides[0]);
    e.state().present(0);
    expect(here()).toBe(-1);
    expect(e.away()).toEqual(["plus:1", "plus:2", "plus:3"]);
    e.state().presentCome();
    expect(e.state().presenting).toEqual({ at: 0, done: { 1: 0 } });
    expect(e.away()).toEqual(["plus:2", "plus:3"]);
    const come = e.state().presenting;
    e.state().presentCome();
    expect(e.state().presenting).toBe(come);
    on(e, 2);
    expect(e.state().presenting).toEqual({ at: 1, done: { 1: 1 } });
    on(e);
    expect(e.away()).toEqual([]);
    // (going back takes no click of it: the slide before)
    expect(back(e)).toEqual({ at: 0, done: { 1: 1 } });
    expect(back(e)).toEqual({ at: 0, done: { 1: 0 } });
    // (a slide with nothing that comes by itself has nothing to bring)
    const f = three();
    f.state().present(0);
    const was = f.state().presenting;
    f.state().presentCome();
    expect(f.state().presenting).toBe(was);
  });

  it("writes nothing: the document is the one it was, with nothing to undo, and a pen's writing goes with the slide, not with a step", () => {
    const e = three();
    const doc = e.doc.getState();
    const undo = e.doc.history();
    const text = workspaceText(e.state());
    e.state().present(0);
    e.state().writeTalkStroke({ tool: "pen", color: "#000", width: 1 } as never, [0, 0, 1, 1] as never);
    expect(e.state().talkInk).toHaveLength(1);
    on(e, 2);
    back(e);
    expect(e.state().talkInk).toHaveLength(1);
    on(e, 2);
    expect(e.state().presenting!.at).toBe(1);
    expect(e.state().talkInk).toHaveLength(0);
    e.state().endPresenting();
    expect(e.state().presenting).toBeNull();
    expect(e.doc.getState()).toBe(doc);
    expect(e.doc.history()).toEqual(undo);
    expect(workspaceText(e.state())).toBe(text);
  });

  it("knows a talk with steps from one with none", () => {
    expect(talkSteps(three().state().slides)).toBe(true);
    expect(talkSteps(talk().state().slides)).toBe(false);
  });
});

describe("the way from one slide of a talk to another", () => {
  it("is what the later of two side by side says, going back too; none between others, nor of the first", () => {
    const e = talk();
    const change = { fade: 1.5 };
    e.state().changeToSlide(1, { fade: 9 });
    expect(talkMoves(e.state().slides)).toBe(false);
    e.state().changeToSlide(2, change);
    const { slides } = e.state();
    // (a print frame between them on the page is no slide of the talk)
    expect(changeBetween(slides, 0, 1)).toEqual({ fade: 1.5, back: false });
    expect(changeBetween(slides, 1, 0)).toEqual({ fade: 1.5, back: true });
    for (const [a, b] of [[1, 2], [2, 1], [0, 2], [2, 0], [1, 1], [0, -1]]) expect([a, b, changeBetween(slides, a, b)]).toEqual([a, b, null]);
    expect([talkSteps(slides), talkMoves(slides)]).toEqual([false, true]);
  });
});

describe("what is not there", () => {
  it("is under no press while the talk is given: there again as its step brings it, and everything outside a talk", () => {
    const e = talk([{ things: [the(1), { structure: 1 }] }]);
    const there = () => ["plus:1", "structure:1", "plus:2"].map(thereNow(e.state()));
    expect(there()).toEqual([true, true, true]);
    e.state().present(0);
    expect(there()).toEqual([false, false, true]);
    on(e);
    expect(there()).toEqual([true, true, true]);
    back(e);
    e.state().endPresenting();
    expect(there()).toEqual([true, true, true]);
  });

  it("is a structure by any of its atoms, whole", () => {
    const e = talk([{ things: [{ structure: 2 }] }]);
    e.state().present(0);
    expect(e.away()).toEqual(["structure:1"]);
    on(e);
    expect(e.away()).toEqual([]);
  });

  it("is, for a thing named on several slides, as the slide shown says, then as the nearest before left it, then as the first after shows it", () => {
    const e = talk([{ things: [the(3)], motion: "out" }], [{ things: [the(3)] }], [{ things: [the(4)] }]);
    e.state().present(0);
    expect(e.away()).toEqual(["plus:4"]);
    on(e);
    expect(e.away()).toEqual(["plus:3", "plus:4"]);
    on(e, 2);
    expect(e.state().presenting).toEqual({ at: 1, done: { 1: 1, 2: 1 } });
    expect(e.away()).toEqual(["plus:4"]);
    on(e);
    expect(e.away()).toEqual(["plus:4"]);
    // (from the third, begun there: as the second first shows it)
    e.state().endPresenting();
    e.state().present(2);
    expect(e.away()).toEqual(["plus:3", "plus:4"]);
  });

  it("is not a thing that lies on the slide shown, only another slide naming it", () => {
    // (the first slide's step names what lies on the second, and it is gone from there; on the second, which says nothing of it, it is there)
    const e = talk([{ things: [the(3)], motion: "out" }]);
    e.state().present(0);
    on(e);
    expect(e.away()).toEqual(["plus:3"]);
    on(e);
    expect(e.state().presenting!.at).toBe(1);
    expect(e.away()).toEqual([]);
    on(e);
    expect(e.away()).toEqual(["plus:3"]);
  });
});
