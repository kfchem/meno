/** A slide's steps worked out (presenting/slideSteps): the clicks, the lengths, what is there after each click - with answers known beforehand. */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { SlideStep, StepStart, Thing } from "../store/types";
import { addSlideStep, asItComes, changeSlideStep, changeToSlide, clickCount, clicksOf, eachOnce, lengthsOf, nextStepId, orderSlideStep, removeSlideStep, secondsWithin, shownAt, startOf, thingKeys, timesOf } from "./slideSteps";

const A: Thing = { thing: "picture", id: 1 };
const B: Thing = { thing: "picture", id: 2 };
const C: Thing = { thing: "picture", id: 3 };
let id = 0;
const step = (start: StepStart, more: Partial<SlideStep> = {}): SlideStep => ({ id: ++id, motion: "in", things: [A], start, seconds: 0.5, ...more });
const key = (t: Thing) => ("thing" in t ? `${t.thing} ${t.id}` : `structure ${t.structure}`);

describe("the clicks and lengths of a slide's steps", () => {
  it("a step on a click takes one of its own, one with or after the one before is brought by that one's", () => {
    const steps = [step("click"), step("with"), step("click"), step("click"), step("after")];
    expect(clicksOf(steps)).toEqual([1, 1, 2, 3, 3]);
    expect(clickCount(steps)).toBe(3);
    expect([clicksOf([]), clickCount([])]).toEqual([[], 0]);
  });

  it("the first waits for a click whatever it says: there is none before it", () => {
    for (const s of ["with", "after"] as const) {
      const steps = [step(s), step("with")];
      expect([startOf(steps, 0), startOf(steps, 1)]).toEqual(["click", "with"]);
      expect(clicksOf(steps)).toEqual([1, 1]);
    }
  });

  it("one after the one before begins once all before it on that click is over; one with it, as it begins; and a click lasts until all is over", () => {
    const after = [step("click"), step("after"), step("after")];
    expect(timesOf(after)).toEqual([
      { from: 0, to: 0.5 },
      { from: 0.5, to: 1 },
      { from: 1, to: 1.5 },
    ]);
    expect(lengthsOf(after)).toEqual([0, 1.5]);
    // (a long one, a short one with it, and one after both: it waits for the long one)
    const both = [step("click", { seconds: 2 }), step("with", { seconds: 0.5 }), step("after", { seconds: 1 })];
    expect(timesOf(both).map((t) => t.from)).toEqual([0, 0, 2]);
    // (one with a step that began after another begins with that one)
    expect(timesOf([step("click"), step("after"), step("with")]).map((t) => t.from)).toEqual([0, 0.5, 0.5]);
    // (each click counts its time from itself)
    expect(timesOf([step("click", { seconds: 2 }), step("click")])[1]).toEqual({ from: 0, to: 0.5 });
    expect(lengthsOf([...both, step("click", { seconds: 0.3 })])).toEqual([0, 3, 0.3]);
  });

  it("the first may run by itself once the slide has come, and what goes with and after it runs along: no click of theirs", () => {
    const steps = [step("come"), step("with"), step("after"), step("click"), step("after")];
    expect(clicksOf(steps)).toEqual([0, 0, 0, 1, 1]);
    expect(clickCount(steps)).toBe(1);
    expect(timesOf(steps).map((t) => t.from)).toEqual([0, 0, 0.5, 0, 0.5]);
    expect(lengthsOf(steps)).toEqual([1, 1]);
    // (the talk comes to the slide with nothing of it done; to one whose first waits, or with none, there is nothing to run)
    expect([steps, [step("click")], []].map(asItComes)).toEqual([-1, 0, 0]);
  });

  it("one that says the slide's coming, moved from the first place, goes after the one before it - and does again as it says, moved back", () => {
    const steps = [step("click"), step("come"), step("click")];
    expect(steps.map((_, i) => startOf(steps, i))).toEqual(["click", "after", "click"]);
    expect(clicksOf(steps)).toEqual([1, 1, 2]);
    expect(startOf([steps[1], steps[0]], 0)).toBe("come");
  });

  it("a length is kept to a tenth, within what a step can take", () => {
    expect([0.55, 0.04, 1000, 2].map(secondsWithin)).toEqual([0.6, 0.1, 60, 2]);
  });
});

describe("what is there after each click", () => {
  const there = (steps: SlideStep[], click: number) => Object.fromEntries(shownAt(steps, click, key));

  it("what a step fades in is not there before it, and is after; what one fades out is there before it, and is not after", () => {
    const steps = [step("click", { things: [A, B] }), step("click", { motion: "out", things: [A] }), step("with", { motion: "out", things: [C] })];
    expect(there(steps, 0)).toEqual({ "picture 1": false, "picture 2": false, "picture 3": true });
    expect(there(steps, 1)).toEqual({ "picture 1": true, "picture 2": true, "picture 3": true });
    expect(there(steps, 2)).toEqual({ "picture 1": false, "picture 2": true, "picture 3": false });
    // (more clicks than it has: as after the last)
    expect(there(steps, 9)).toEqual(there(steps, 2));
  });

  it("what another goes over into is not there before, and the one it came from is not after", () => {
    const steps = [step("click", { motion: "morph", things: [A], into: B }), step("click", { motion: "morph", things: [B], into: C })];
    expect([0, 1, 2].map((k) => there(steps, k))).toEqual([
      { "picture 1": true, "picture 2": false, "picture 3": false },
      { "picture 1": false, "picture 2": true, "picture 3": false },
      { "picture 1": false, "picture 2": false, "picture 3": true },
    ]);
  });

  it("what runs by itself as the slide comes is not done before it does, and is before any click", () => {
    const steps = [step("come"), step("with", { motion: "out", things: [B] }), step("click", { things: [C] })];
    expect([-1, 0, 1].map((k) => there(steps, k))).toEqual([
      { "picture 1": false, "picture 2": true, "picture 3": false },
      { "picture 1": true, "picture 2": false, "picture 3": false },
      { "picture 1": true, "picture 2": false, "picture 3": true },
    ]);
  });

  it("two names of one structure are one thing", () => {
    const drawing = { atoms: [1, 2, 9].map((a) => ({ id: a, el: "C", x: a, y: 0, r: 0.3 })), bonds: [{ id: 5, a: 1, b: 2, order: 1 as const }] };
    const keyOf = thingKeys(drawing);
    expect(keyOf({ structure: 1 })).toBe(keyOf({ structure: 2 }));
    expect(keyOf({ structure: 1 })).not.toBe(keyOf({ structure: 9 }));
    expect(eachOnce([{ structure: 2 }, { structure: 9 }, { structure: 1 }, A, A], drawing)).toEqual([{ structure: 2 }, { structure: 9 }, A]);
  });
});

describe("a slide's steps changed", () => {
  const page = (): WorkspaceDocument => ({
    ...createWorkspaceDocument().getState(),
    slides: [
      { id: 1, x: 0, y: 0, w: 32, h: 18 },
      { id: 2, x: 50, y: 0, w: 32, h: 18 },
      { id: 3, x: 0, y: 50, w: 21, h: 29.7, paper: { size: "a4" } },
    ],
  });
  const ids = (d: WorkspaceDocument, slide = 0) => d.slides![slide].steps?.map((s) => s.id);

  it("one is added after the others, on a click, half a second long, numbered past every step there is", () => {
    let d = addSlideStep(page(), 1, { motion: "in", things: [A] });
    expect(d.slides![0].steps).toEqual([{ id: 1, motion: "in", things: [A], start: "click", seconds: 0.5 }]);
    d = addSlideStep(d, 2, { motion: "out", things: [B] });
    d = addSlideStep(d, 1, { motion: "in", things: [C] });
    expect([ids(d, 0), ids(d, 1), nextStepId(d.slides)]).toEqual([[1, 3], [2], 4]);
    // (two atoms of one structure name it once)
    const drawn = { ...page(), model: { atoms: [1, 2].map((a) => ({ id: a, el: "C", x: a, y: 0, r: 0.3 })), bonds: [{ id: 5, a: 1, b: 2, order: 1 as const }] } };
    expect(addSlideStep(drawn, 1, { motion: "in", things: [{ structure: 2 }, { structure: 1 }, A] }).slides![0].steps![0].things).toEqual([{ structure: 2 }, A]);
    // (a print frame is in no talk; nor is a step of nothing one, nor a morph of one thing, nor of three)
    for (const [slide, s] of [[3, { motion: "in", things: [A] }], [9, { motion: "in", things: [A] }], [1, { motion: "in", things: [] }], [1, { motion: "morph", things: [A] }], [1, { motion: "morph", things: [A, B], into: C }]] as const) {
      expect(addSlideStep(d, slide, { ...s, things: [...s.things] })).toBe(d);
    }
  });

  it("is put elsewhere among its slide's, the others moving up or down one", () => {
    const d = [A, B, C, A].reduce((x, t) => addSlideStep(x, 1, { motion: "in", things: [t] }), page());
    expect(ids(orderSlideStep(d, 4, 0))).toEqual([4, 1, 2, 3]);
    expect(ids(orderSlideStep(d, 1, 2))).toEqual([2, 3, 1, 4]);
    expect(ids(orderSlideStep(d, 1, 99))).toEqual([2, 3, 4, 1]);
    expect(orderSlideStep(d, 2, 1)).toBe(d);
  });

  it("has another start, length or motion - never a morph made of a fade - and goes; the slide with none left as one that never had any", () => {
    const d = addSlideStep(page(), 1, { motion: "in", things: [A] });
    expect(changeSlideStep(d, 1, { start: "after", seconds: 1.24, motion: "out" }).slides![0].steps![0]).toMatchObject({ start: "after", seconds: 1.2, motion: "out" });
    expect(changeSlideStep(d, 1, { seconds: 0.5 })).toBe(d);
    expect(changeSlideStep(d, 1, { seconds: Number.NaN })).toBe(d);
    expect(changeSlideStep(d, 1, { motion: "morph" })).toBe(d);
    expect(Object.keys(removeSlideStep(d, 1).slides![0])).toEqual(["id", "x", "y", "w", "h"]);
  });

  it("the talk comes to a slide by a fade, or by the view's move as ever", () => {
    const d = page();
    const faded = changeToSlide(d, 2, { fade: 0.75 });
    expect(faded.slides![1].change).toEqual({ fade: 0.8 });
    expect(changeToSlide(faded, 2, { fade: 0.8 })).toBe(faded);
    expect("change" in changeToSlide(faded, 2, null).slides![1]).toBe(false);
    expect(changeToSlide(d, 2, null)).toBe(d);
    expect(changeToSlide(d, 3, { fade: 1 })).toBe(d);
  });
});
