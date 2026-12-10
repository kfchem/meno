import { describe, expect, it } from "vitest";
import { renderInfo, type Rendering } from "./renders";
import { said } from "./Renders2D";

const film = (done: number | undefined, total: number | undefined, over: Partial<Rendering> = {}) => ({ kind: "film", state: "running", done, total, ...over }) as unknown as Rendering;

describe("what a render says it is doing", () => {
  it("says a film's progress in hundredths of its length, not as frames of a count it was never given", () => {
    // (240 frames, told as hundredths: 9 of 100 is 9%, not "frame 10 of 100")
    expect(said(film(9, 100))).toBe("Rendering 9%…");
    expect(said(film(91, 100))).toBe("Rendering 91%…");
    expect(said(film(100, 100))).toBe("Rendering 100%…");
  });

  it("says a film's frame of how many, and the percent, where it was given its frames", () => {
    expect(said(film(0, 100, { frames: 90 }))).toBe("Frame 1 of 90 · 0%…");
    expect(said(film(13, 100, { frames: 90 }))).toBe("Frame 12 of 90 · 13%…");
    expect(said(film(100, 100, { frames: 90 }))).toBe("Frame 90 of 90 · 100%…");
  });

  it("says nothing a program printed: a line with a folder's path on the render shows none of it", () => {
    const printed = { line: "Saved: '/Users/someone/job-1/frame.png'" };
    for (const r of [film(40, 100, { frames: 90, ...printed } as Partial<Rendering>), { kind: "picture", state: "running", done: 40, total: 100, ...printed } as unknown as Rendering]) {
      expect(said(r)).not.toMatch(/Saved|\/|frame\.png/);
    }
  });

  it("says a picture is rendering, with the percent where its program says how far, and the stages before and after", () => {
    expect(said({ kind: "picture", state: "running", done: 40, total: 100 } as unknown as Rendering)).toBe("Rendering 40%…");
    expect(said({ kind: "picture", state: "running" } as unknown as Rendering)).toBe("Rendering…");
    expect(said(film(undefined, undefined))).toBe("Rendering…");
    expect(said(film(0, 100, { state: "preparing" }))).toBe("Getting ready…");
    expect(said(film(5, 100, { state: "finishing" }))).toBe("Putting it on the page…");
  });
});

describe("what a render says of what it makes", () => {
  it("is its note, in its grey mark's tip - none where it has none, or once it has failed, its frame saying why", () => {
    const note = "Ribbons move every 2nd frame";
    expect(renderInfo({ state: "running", note })).toEqual([note]);
    expect(renderInfo({ state: "running" })).toEqual([]);
    expect(renderInfo({ state: "failed", note })).toEqual([]);
  });
});
