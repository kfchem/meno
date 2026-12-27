/**
 * A long text pasted on the page goes into lines by itself (docs/EDITOR-2D.md, *Copy, cut and paste*; ./pastedLines): how wide, worked
 * out here from the millimetres by hand and from the letters' own widths, and the same lines in what is saved and in a picture.
 */
import { describe, expect, it } from "vitest";
import { captionLines, captionRuns, wordsFontPx } from "../../../../lib/chem/captions";
import { labelSetOf, runsWidth } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { drawingLayout } from "../fileActions";
import { editorLayoutOptions } from "../layoutOptions";
import { columnAt, frameOfPaper } from "../presenting/printFrames";
import { pointOfStyle } from "../restyle";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Slide } from "../store/types";
import { captionBox } from "./extent";
import { putPasted } from "./putRows";
import { putDownWords } from "./wordsTyped";
import { readWorkspace, workspaceText } from "./workspace";

const PARAGRAPH =
  "The mixture was stirred at 60 °C for 12 h under argon. It was then cooled to room temperature and poured into ice water. " +
  "The layers were parted, and the aqueous one was washed twice with ethyl acetate. The organic layers were dried over MgSO4 and filtered.";

function page(slides: Omit<Slide, "id">[] = []) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const point = pointOfStyle(store.getState().docStyle);
  slides.forEach((s) => store.getState().addSlide({ ...s, x: s.x * point, y: s.y * point, w: s.w * point, h: s.h * point }));
  const style = styleOf(store.getState().docStyle);
  const opts = editorLayoutOptions(style);
  const [px, set] = [wordsFontPx({}, opts), labelSetOf(opts)];
  const words = () => store.getState().captions[0];
  return {
    doc,
    store,
    point,
    style,
    words,
    /** What the paste of `text` at `at` (points) with `seen` of the page in view (points) puts there. */
    paste: (text: string, at = { x: 0, y: 0 }, seen?: { x0: number; y0: number; x1: number; y1: number }) => {
      putPasted(store, { text }, { x: at.x * point, y: at.y * point }, false, seen && { x0: seen.x0 * point, y0: seen.y0 * point, x1: seen.x1 * point, y1: seen.y1 * point });
      return words();
    },
    lines: () => captionLines(words().text, px, set, words().width),
    /** How wide letters are, in points. */
    wide: (t: string) => runsWidth(captionRuns(t), px, set) / point,
    box: () => {
      const b = captionBox(words(), opts);
      return { x0: b.x0 / point, x1: b.x1 / point, y0: b.y0 / point, y1: b.y1 / point };
    },
  };
}

/** That `lines` are `width` points wide at most, each as full as it goes: the next one's first word would not have gone on it. */
function full(p: ReturnType<typeof page>, lines: string[], width: number) {
  expect(lines.length).toBeGreaterThan(1);
  lines.forEach((l, i) => {
    expect(p.wide(l), l).toBeLessThanOrEqual(width);
    // (a number stays with its unit: the two as one word)
    const next = lines[i + 1]?.match(/^\d+ (°C|h)\b|^\S+/)?.[0];
    if (next) expect(p.wide(`${l} ${next}`), `${l} | ${next}`).toBeGreaterThan(width);
  });
}

describe("a paragraph pasted on the page", () => {
  it("goes into lines 84 mm wide, one text still, its middle where it was put, one step to undo and another to do again", () => {
    const p = page();
    const c = p.paste(PARAGRAPH, { x: 30, y: 40 });
    // (84 mm by hand: 84 / 25.4 * 72 = 238.110 points)
    expect(c.width! / p.point).toBeCloseTo(238.11, 2);
    expect([c.text, c.align, c.x / p.point, c.y / p.point]).toEqual([PARAGRAPH, "left", 30, 40]);
    expect(p.store.getState().showRequest).toBeNull();
    const lines = p.lines();
    full(p, lines, 238.111);
    expect(lines.join(" ")).toBe(PARAGRAPH);
    p.doc.undo();
    expect(p.store.getState().captions).toEqual([]);
    p.doc.redo();
    expect(p.lines()).toEqual(lines);
  });

  it("keeps the line breaks it was copied with, each long line of it broken by itself", () => {
    const p = page();
    p.paste(`Procedure\n${PARAGRAPH}\n\nYield: 82%`);
    const lines = p.lines();
    expect([lines[0], ...lines.slice(-2)]).toEqual(["Procedure", "", "Yield: 82%"]);
    full(p, lines.slice(1, -2), 238.111);
  });

  it("is as wide as what is seen of the page, a margin in, where that is narrower; and never narrower than 10 mm", () => {
    const p = page();
    // (200 points seen, 6% from each side: 176)
    expect(p.paste(PARAGRAPH, undefined, { x0: -100, x1: 100, y0: -80, y1: 80 }).width! / p.point).toBeCloseTo(176, 6);
    full(p, p.lines(), 176.001);
    const wide = page();
    expect(wide.paste(PARAGRAPH, undefined, { x0: -600, x1: 600, y0: -80, y1: 80 }).width! / wide.point).toBeCloseTo(238.11, 2);
    const near = page();
    // (10 mm: 28.346 points)
    expect(near.paste(PARAGRAPH, undefined, { x0: -10, x1: 10, y0: -8, y1: 8 }).width! / near.point).toBeCloseTo(28.346, 3);
  });

  it("is as wide as the slide it is put in, a margin in, and lies whole in it, however near its edge", () => {
    // (a slide 500 by 281.25 points about (1000, 0): 440 wide, from 780 to 1220, and from -123.75 to 123.75)
    const p = page([{ x: 1000, y: 0, w: 500, h: 281.25 }]);
    // (what is seen is asked only where there is no slide)
    const c = p.paste(PARAGRAPH, { x: 1240, y: 135 }, { x0: 900, x1: 1100, y0: -50, y1: 50 });
    expect([c.width! / p.point, c.x / p.point]).toEqual([expect.closeTo(440, 6), expect.closeTo(1000, 6)]);
    full(p, p.lines(), 440.001);
    expect(p.box().y1).toBeCloseTo(123.75, 6);
    expect(p.box().y0).toBeGreaterThan(-123.75);
    // (seen, as it lies elsewhere than it was put)
    expect(p.store.getState().showRequest?.box).toMatchObject({ x0: expect.any(Number) });
    // (where it has its height there, it stays at the pointer's; beside the slide it is as on the page)
    const mid = page([{ x: 1000, y: 0, w: 500, h: 281.25 }]);
    expect(mid.paste(PARAGRAPH, { x: 900, y: 20 }).y / mid.point).toBeCloseTo(20, 6);
    const off = page([{ x: 1000, y: 0, w: 500, h: 281.25 }]);
    expect(off.paste(PARAGRAPH, { x: 740, y: 0 }).width! / off.point).toBeCloseTo(238.11, 2);
  });

  it("goes from the slide's top down where it is higher than the slide", () => {
    const p = page([{ x: 0, y: 0, w: 500, h: 281.25 }]);
    p.paste(Array.from({ length: 12 }, () => PARAGRAPH).join("\n"), { x: 0, y: -100 });
    expect(p.box().y1).toBeCloseTo(123.75, 6);
    expect(p.box().y0).toBeLessThan(-140);
  });

  it("is as wide as a print frame, a margin in, and as a journal's column whole; in one in another, as the narrower", () => {
    // (A4: 210 mm, 595.276 points, less 6% on each side: 523.843)
    const a4 = page([frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, 1)]);
    expect(a4.paste(PARAGRAPH).width! / a4.point).toBeCloseTo(523.843, 3);
    // (178 mm: 504.567 points)
    const column = page([columnAt({ width: 178 }, { x: 0, y: 0 }, 20, 1), frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, 1)]);
    expect(column.paste(PARAGRAPH, { x: 90, y: 0 }).width! / column.point).toBeCloseTo(504.567, 3);
    expect(column.words().x).toBeCloseTo(0, 6);
  });

  it("is saved with its lines, and a picture of it has the same", () => {
    const p = page();
    p.paste(`Procedure\n${PARAGRAPH}`);
    const st = p.store.getState();
    const items = drawingLayout({ atoms: [], bonds: [], captions: st.captions }, { aromaticEnabled: false, aromaticRings: {} }, p.style).layout.texts;
    expect(items.map((t) => t.text)).toEqual(p.lines());
    const q = page();
    q.store.getState().openWorkspace(readWorkspace(workspaceText(p.store.getState()))!);
    expect(q.words()).toEqual(p.words());
    expect(q.lines()).toEqual(p.lines());
  });
});

describe("what stays as it was", () => {
  it("a short text, one of several short lines, and a table: no width, the middle where it was put, in a slide too", () => {
    for (const slides of [[], [{ x: 0, y: 0, w: 500, h: 281.25 }]]) {
      for (const words of [{ text: "yellow oil" }, { text: "a) NaH, THF, 0 °C\nb) MeI, 2 h\nc) aq. NH4Cl" }, { text: `${PARAGRAPH}\t${PARAGRAPH}`, grid: {} }]) {
        const p = page(slides);
        putPasted(p.store, words, { x: 7, y: 5 });
        expect(p.words()).toMatchObject({ text: words.text, x: 7, y: 5 });
        expect(p.words()).not.toHaveProperty("width");
      }
    }
  });

  it("words typed: one line, however long", () => {
    const p = page();
    p.store.getState().setQuickAdd({ at: { x: 7, y: 5 }, x: 0, y: 0, within: { width: 800, height: 600 } });
    expect(putDownWords(p.store, p.store.getState().quickAdd, { typed: PARAGRAPH, as: "words", over: false })).toBe(true);
    expect(p.words()).not.toHaveProperty("width");
    expect(p.lines()).toEqual([PARAGRAPH]);
  });
});
