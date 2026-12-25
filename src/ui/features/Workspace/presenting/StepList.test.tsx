import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { createWorkspaceDocument } from "../document";
import { EditorProvider, storeOf } from "../store";
import type { EditorState, Slide, SlideStep } from "../store/types";
import { START_SAID, startsOffered } from "./slideSteps";
import StepList, { StepRow } from "./StepList";

// Vitest runs in Node, with no page to mount on: the list as the server's renderer writes it - which reads a store as it began: here, as it stands.
vi.mock("../store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../store")>();
  return { ...real, useEditor: <T,>(pick: (s: EditorState) => T): T => pick(real.useEditorStore().getState()) };
});

const picture = (id: number) => ({ id, name: `p${id}.png`, sha256: "a".repeat(64), media: "image/png" as const, px: [10, 10] as [number, number], x: id, y: 0, w: 1, h: 1 });
const step = (id: number, more: Partial<SlideStep> = {}): SlideStep => ({ id, motion: "in", things: [{ thing: "picture", id: 1 }], start: "click", seconds: 0.5, ...more });
const slide = (id: number, more: Partial<Slide> = {}): Slide => ({ id, x: 50 * (id - 1), y: 0, w: 32, h: 18, ...more });

function page(slides: Slide[]) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), pictures: [picture(1), picture(2)], nextPictureId: 3, slides, nextSlideId: 9 });
  return { doc, st: () => storeOf(doc).getState(), shown: (what: ReactNode) => renderToString(<EditorProvider tabId="step-list" document={doc}>{what}</EditorProvider>) };
}
/** The list of `slides`, once `then` is done on the page. */
function list(slides: Slide[], then: (st: EditorState) => void = () => {}): string {
  const { st, shown } = page(slides);
  then(st());
  return shown(<StepList />);
}
/** The row of a step at a click, its choices open; `first`, its slide's. */
function opened(of: SlideStep, click: number, first = click === 1 && of.start === "click"): string {
  const { st, shown } = page([slide(1, { steps: [of] })]);
  const none = () => {};
  return shown(<StepRow step={of} click={click} start={of.start} first={first} last lit={false} open dy={null} page={st()} does={{ open: none, show: none, press: none, dragged: () => false }} />);
}
const rows = (html: string) => [...html.matchAll(/role="listitem" aria-label="([^"]*)"/g)].map((m) => m[1]);
const words = (html: string) => html.replace(/<!-- -->/g, "").replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]*>/g, "|").replace(/\|+/g, "|").split("|").map((w) => w.trim()).filter(Boolean);

describe("the list of the slides' steps", () => {
  const TALK = [slide(1, { steps: [step(1), step(2, { motion: "out", start: "with", seconds: 1.2 }), step(3, { start: "after" })] }), slide(2), slide(3, { steps: [step(4)], paper: { size: "a4" } })];

  it("has each slide of the talk in its order with how many steps it has, how the talk comes to it, and no print frame", () => {
    const said = words(list(TALK));
    expect(said.slice(0, -1)).toEqual(["1", "Slide 1", "3 steps", "To slide 2", "Move", "2", "Slide 2", "No steps"]);
  });

  it("shows the steps of the slide in view, each saying what it does and when, and folds the others", () => {
    expect(rows(list(TALK))).toEqual([]);
    expect(rows(list(TALK, (st) => st.setSlideSeen(2)))).toEqual([]);
    const html = list(TALK, (st) => st.setSlideSeen(1));
    expect(rows(html)).toEqual(["Fade in, on click", "Fade out, with the one before", "Fade in, after the one before"]);
    expect(words(html).filter((w) => w.endsWith(" s"))).toEqual(["0.5 s", "1.2 s", "0.5 s"]);
  });

  it("numbers a step by its click only where it waits for one", () => {
    const html = list([slide(1, { steps: [step(1), step(2, { start: "with" }), step(3, { start: "after" }), step(4)] })], (st) => st.setSlideSeen(1));
    // (the slide's own number, then the clicks)
    expect(words(html).filter((w) => /^\d+$/.test(w))).toEqual(["1", "1", "2"]);
  });

  it("opens a step to its choices: when it starts; its motion, but for one not offered; its length", () => {
    const choices = (html: string) => [...html.matchAll(/data-choice="([^"]*)"/g)].map((m) => m[1]);
    expect(choices(opened(step(1), 1))).toEqual(["Starts", "Motion"]);
    expect(choices(opened(step(1), 2))).toEqual(["Starts", "Motion"]);
    expect(choices(opened(step(1, { start: "with" }), 1))).toEqual(["Starts", "Motion"]);
    expect(choices(opened(step(1, { motion: "morph", into: { thing: "picture", id: 2 } }), 2))).toEqual(["Starts"]);
    for (const click of [1, 2]) expect(opened(step(1), click)).toContain('aria-label="Length of the step in seconds"');
    expect(words(opened(step(1), 1))).toContain("Delete step");
  });

  it("a slide's first step starts on a click or as the slide comes; any other on a click, or with or after the one before", () => {
    const starts = (first: boolean) => startsOffered(first).map((s) => START_SAID[s]);
    expect(starts(true)).toEqual(["On click", "After the slide comes"]);
    expect(starts(false)).toEqual(["On click", "With the one before", "After the one before"]);
    // (what the row says it is now is one of them, whatever a file or a move left it)
    const now = (steps: SlideStep[]) => rows(list([slide(1, { steps })], (st) => st.setSlideSeen(1)));
    expect(now([step(1, { start: "with" }), step(2, { start: "come" })])).toEqual(["Fade in, on click", "Fade in, after the one before"]);
    const html = list([slide(1, { steps: [step(1, { start: "come" }), step(2, { start: "with" }), step(3)] })], (st) => st.setSlideSeen(1));
    expect(rows(html)).toEqual(["Fade in, after the slide comes", "Fade in, with the one before", "Fade in, on click"]);
    // (no click of its own: the first number of a click is that of the third)
    expect(words(html).filter((w) => /^\d+$/.test(w))).toEqual(["1", "1"]);
  });

  it("shows, and lights, the steps of what is selected on the page, whatever slide is in view", () => {
    const html = list([slide(1, { steps: [step(1), step(2, { things: [{ thing: "picture", id: 2 }] })] }), slide(2)], (st) => {
      st.setSlideSeen(2);
      st.selectPictures([2]);
    });
    expect([...html.matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1])).toEqual(["false", "true"]);
  });

  it("offers a step only for what is selected on a slide", () => {
    const foot = (then?: (st: EditorState) => void) => words(list([slide(1)], then)).pop();
    expect(foot()).toBe("Select something on a slide to give it a step");
    expect(foot((st) => st.selectPictures([1]))).toBe("Add a step for what is selected");
    expect(foot((st) => st.selectSlides([1]))).toBe("Select something on a slide to give it a step");
  });

  it("says a change of slide as the workspace has it, and what goes over into what", () => {
    const html = list([slide(1), slide(2, { change: { fade: 0.8 }, steps: [step(1, { motion: "morph", into: { thing: "picture", id: 2 } })] })], (st) => st.setSlideSeen(2));
    expect(words(html)).toEqual(expect.arrayContaining(["Fade", "0.8 s", "Morph"]));
    expect(rows(html)).toEqual(["Morph, on click"]);
  });

  it("says so where the page has no slide", () => {
    expect(words(list([]))).toContain("No slides on the page");
  });
});
