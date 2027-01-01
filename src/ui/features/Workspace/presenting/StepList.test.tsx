import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { createWorkspaceDocument } from "../document";
import { EditorProvider, storeOf } from "../store";
import type { EditorState, Slide, SlideStep, Thing } from "../store/types";
import { START_SAID, startsOffered } from "./slideSteps";
import StepList, { ChangeRow, StepRow } from "./StepList";
import "../../../../testing/slidesThere";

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
  doc.reset({ ...doc.getState(), model: { atoms: [{ id: 1, el: "O", x: 4, y: 4, r: 0.3 }], bonds: [] }, nextId: 2, pictures: [picture(1), picture(2)], nextPictureId: 3, slides, nextSlideId: 9 });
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

  it("has a slide's notes under its steps, or where it has none, once it is open; and says of a folded one that it has some", () => {
    const fields = (html: string) => [...html.matchAll(/<textarea aria-label="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
    const noted = [slide(1, { steps: [step(1)], notes: "Slowly, twice" }), slide(2, { notes: " \n" })];
    expect(fields(list(noted))).toEqual([]);
    expect(words(list(noted)).filter((w) => w.includes("step"))).toContain("1 step, notes");
    expect(words(list(noted))).toContain("No steps");
    expect(fields(list(noted, (st) => st.setSlideSeen(1)))).toEqual([["Notes of slide 1", "Slowly, twice"]]);
    expect(fields(list([slide(1), slide(2)], (st) => st.setSlideSeen(2)))).toEqual([["Notes of slide 2", ""]]);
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

  it("opens the change to each slide but the first to its choices: the view's move or a fade, and only a fade's length", () => {
    const names = (html: string) => [...html.matchAll(/aria-label="(How the talk goes to slide \d+)"/g)].map((m) => m[1]);
    const html = list([slide(1, { change: { fade: 2 } }), slide(2), slide(3, { change: { fade: 0.8 } })]);
    expect(names(html)).toEqual(["How the talk goes to slide 2", "How the talk goes to slide 3"]);
    // (the first one comes from no slide: what it says is not asked)
    expect(words(html).filter((w) => w === "Move" || w === "Fade" || w.endsWith(" s"))).toEqual(["Move", "Fade", "0.8 s"]);
    const row = (of: Slide) => {
      const { shown } = page([slide(1), of]);
      return shown(<ChangeRow slide={of} before={slide(1)} n={2} open lit={new Set()} page={page([slide(1), of]).st()} does={{ open: () => {}, show: () => {}, press: () => {}, dragged: () => false }} />);
    };
    expect(row(slide(2))).toContain('data-choice="Change of slide"');
    expect(row(slide(2))).not.toContain("Length of the change");
    expect(row(slide(2, { change: { fade: 0.8 } }))).toContain('aria-label="Length of the change in seconds"');
  });

  it("has what becomes something else as the talk comes to a slide under its change, each pair to be taken away, and says where the talk cannot show one", () => {
    const pic = (id: number): Thing => ({ thing: "picture", id });
    const to = slide(2, { change: { fade: 1, pairs: [{ from: pic(1), into: pic(2) }] } });
    const said = (first: Slide, lit: string[] = []) => {
      const { st, shown } = page([first, to]);
      return shown(<ChangeRow slide={to} before={first} n={2} open lit={new Set(lit)} page={st()} does={{ open: () => {}, show: () => {}, press: () => {}, dragged: () => false }} />);
    };
    // (both pictures lie on the first slide: the second of the pair is not on the one the talk comes to)
    expect(words(said(slide(1)))).toEqual(expect.arrayContaining(["1 morph", "Fade", "Not on these two slides now"]));
    // (what has no small drawing is named)
    expect(words(said(slide(1)))).toEqual(expect.arrayContaining(["p1.png", "p2.png"]));
    expect(said(slide(1))).toContain('aria-label="Delete morph"');
    expect([said(slide(1)), said(slide(1), ["2-0"])].map((h) => /aria-label="Select the two" aria-pressed="(true|false)"/.exec(h)?.[1])).toEqual(["false", "true"]);
    expect(words(list([slide(1), slide(2)]))).not.toContain("1 morph");
  });

  it("opens a step of one thing becoming another to its two the other way round; and says what to press while one waits", () => {
    expect(words(opened(step(1, { motion: "morph", into: { thing: "picture", id: 2 } }), 1))).toContain("Swap the two");
    expect(words(opened(step(1), 1))).not.toContain("Swap the two");
    const waits = list([slide(1)], (st) => {
      st.setSel({ atoms: new Set([1]), bonds: new Set() });
      st.morphSelected(null);
    });
    expect(words(waits).pop()).toBe("Press what it becomes");
  });

  it("draws, of one of a stack that becomes another, what the stack shows", () => {
    const stacked = (id: number, el: string, record: number) => ({ id, el, x: 4, y: 4, r: 0.3, stack: { id: 7, record } });
    const { doc, st, shown } = page([]);
    const of = step(1, { motion: "morph", things: [{ structure: 1 }], into: { structure: 3 } });
    doc.reset({ ...doc.getState(), model: { atoms: [stacked(1, "O", 0), stacked(2, "N", 1), { id: 3, el: "S", x: 8, y: 4, r: 0.3 }], bonds: [] }, nextId: 4, slides: [slide(1, { steps: [of] })] });
    st().showRecord(7, 1);
    const none = () => {};
    const row = shown(<StepRow step={of} click={1} start="click" first last lit={false} open dy={null} page={st()} does={{ open: none, show: none, press: none, dragged: () => false }} />);
    // (the two of the row itself, and the two larger ones it opens to)
    expect([...row.matchAll(/<svg[^>]*>.*?<\/svg>/gs)].filter(([svg]) => svg.includes("<text")).map(([svg]) => svg.replace(/<[^>]*>/g, "").replace(/[^NOS]/g, ""))).toEqual(["N", "S", "N", "S"]);
  });

  it("has several that become one together as that: each with its own drawing beside the product's, to be taken off by itself, and none to be turned round", () => {
    const structure = (id: number): Thing => ({ structure: id });
    const { doc, st, shown } = page([]);
    const [does, stepDoes] = [{ open: () => {}, show: () => {}, press: () => {}, dragged: () => false }, { open: () => {}, show: () => {}, press: () => {}, dragged: () => false }];
    const of = step(1, { motion: "morph", things: [structure(1), structure(2)], into: structure(3), seconds: 1 });
    const change = { pairs: [{ from: structure(1), into: structure(4) }, { from: structure(2), into: structure(4) }] };
    const [first, second] = [slide(1, { steps: [of] }), slide(2, { change })];
    doc.reset({ ...doc.getState(), model: { atoms: [["O", 0], ["N", 4], ["S", 8], ["P", 50], ["F", 54]].map(([el, x], i) => ({ id: i + 1, el: el as string, x: x as number, y: 4, r: 0.3 })), bonds: [] }, nextId: 6, slides: [first, second] });
    const offs = (html: string) => html.split('aria-label="Delete morph"').length - 1;
    const row = shown(<StepRow step={of} click={1} start="click" first last lit={false} open dy={null} page={st()} does={stepDoes} />);
    expect(words(row)).toContain("2 into 1");
    expect(words(row)).not.toContain("Swap the two");
    expect(offs(row)).toBe(2);
    const drawn = (html: string) => [...html.matchAll(/<svg[^>]*>.*?<\/svg>/gs)].filter(([svg]) => svg.includes("<text")).map(([svg]) => svg.replace(/<[^>]*>/g, "").replace(/[^ONSPF]/g, ""));
    // (the first and the product on the row itself, then each and the product)
    expect(drawn(row)).toEqual(["O", "S", "O", "S", "N", "S"]);
    const come = (to: Slide) => shown(<ChangeRow slide={to} before={first} n={2} open lit={new Set()} page={st()} does={does} />);
    expect(words(come(second))).toEqual(expect.arrayContaining(["2 into 1"]));
    expect([offs(come(second)), drawn(come(second))]).toEqual([2, ["O", "P", "N", "P"]]);
    // (one of them into another: two morphs; and with a third into the first's, still two)
    const more = (...pairs: [number, number][]) => words(come({ ...second, change: { pairs: pairs.map(([a, b]) => ({ from: structure(a), into: structure(b) })) } }));
    expect(more([1, 4], [2, 5])).toContain("2 morphs");
    expect(more([1, 4], [2, 5], [3, 4])).toContain("2 morphs");
    expect(more([1, 4])).toContain("1 morph");
  });

  it("says so where the page has no slide", () => {
    expect(words(list([]))).toContain("No slides on the page");
  });
});
