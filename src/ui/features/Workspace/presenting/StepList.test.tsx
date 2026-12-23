import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { EditorProvider, storeOf } from "../store";
import type { EditorState, Slide, SlideStep } from "../store/types";
import StepList from "./StepList";

// Vitest runs in Node, with no page to mount on: the list as the server's renderer writes it - which reads a store as it began: here, as it stands.
vi.mock("../store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../store")>();
  return { ...real, useEditor: <T,>(pick: (s: EditorState) => T): T => pick(real.useEditorStore().getState()) };
});

const picture = (id: number) => ({ id, name: `p${id}.png`, sha256: "a".repeat(64), media: "image/png" as const, px: [10, 10] as [number, number], x: id, y: 0, w: 1, h: 1 });
const step = (id: number, more: Partial<SlideStep> = {}): SlideStep => ({ id, motion: "in", things: [{ thing: "picture", id: 1 }], start: "click", seconds: 0.5, ...more });
const slide = (id: number, more: Partial<Slide> = {}): Slide => ({ id, x: 50 * (id - 1), y: 0, w: 32, h: 18, ...more });

/** The list of `slides`, once `then` is done on the page. */
function list(slides: Slide[], then: (st: EditorState) => void = () => {}, more: Partial<WorkspaceDocument> = {}): string {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), pictures: [picture(1), picture(2)], nextPictureId: 3, slides, nextSlideId: 9, ...more });
  then(storeOf(doc).getState());
  return renderToString(
    <EditorProvider tabId="step-list" document={doc}>
      <StepList />
    </EditorProvider>,
  );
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
