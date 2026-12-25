/** The words on the presenter's view (docs/PRESENTING.md, *The presenter's view*), as the server's renderer writes it: Vitest runs in Node, with no page to mount on. */
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { PresenterView } from "./PresenterView";
import { NOTHING_TOLD, type TalkNow, type View } from "./talk";

const NOW: TalkNow = { slide: [2, 9], step: [1, 3], notes: "Say why\nthen how", now: "a", next: "b", aspect: [16 / 9, 4 / 3], screen: null, began: Date.now() - 65_000 };
const shown = (now: Partial<TalkNow> | null, more: Partial<View> = {}) => renderToString(<PresenterView view={{ ...NOTHING_TOLD, talk: "t", now: now && { ...NOW, ...now }, ...more }} ask={() => {}} />);

describe("the presenter's view", () => {
  it("says which slide and which of its clicks, the notes, and how long the talk has gone on", () => {
    const html = shown({});
    for (const said of ["Slide 2 of 9", "Step 1 of 3", "Say why\nthen how", "1:05", "Back", "Next", "End the talk", 'title="Swap the screens (X)"']) expect(html).toContain(said);
    expect(html).not.toContain("No notes");
    expect(html).not.toContain("the end of the talk");
  });

  it("says no step of a slide with none, that there are no notes, and that the next click ends nothing more", () => {
    const html = shown({ step: [0, 0], notes: "", next: null });
    expect(html).not.toContain("Step");
    expect(html).toContain("No notes on this slide");
    expect(html).toContain("Next: the end of the talk");
  });

  it("says what a picture does not show, and that the screen is black", () => {
    expect(shown({}, { pictures: { b: { svg: "<svg/>", lacks: ["a text", "a workflow"] } } })).toContain("Not drawn here: a text, a workflow.");
    expect(shown({}, { pictures: { a: { lacks: [] } } })).toContain("This slide could not be drawn here.");
    expect(shown({ screen: "black" })).toContain("The screen is black");
    expect(shown({})).not.toContain("The screen is");
  });

  it("is dark and empty until it is told of a talk", () => {
    expect(shown(null)).toBe('<div class="h-full bg-gh-black"></div>');
  });
});
