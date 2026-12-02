import { describe, expect, it } from "vitest";
import { ARROW_PAST_WORDS, captionPlace, captionSet } from "../../../../lib/chem/captions";
import { ACS_LABEL_SET } from "../../../../lib/chem/layout2d";
import type { Caption } from "../store/types";
import { arrowsBeside, drawnArrows, wordsKeptBy } from "./drawnArrows";

const fs = 10;
const arrows = [{ id: 1, x: 0, y: 0, angle: 0, length: 40 }];
const long = "Pd(PPh3)4, K2CO3, dioxane, 100 °C";
const captions: Caption[] = [{ id: 7, x: 0, y: 8, text: long, arrow: 1 }];
const need = (text: string) => 2 * (captionSet(text, 0, 0, fs, ACS_LABEL_SET).halfW + ARROW_PAST_WORDS * fs);

describe("the arrows as they are drawn", () => {
  it("are as long as their kept words need", () => {
    expect(drawnArrows({ arrows, captions, wordsWriting: null }, null, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBeCloseTo(need(long), 6);
  });

  it("follow the words being written in place of their caption's own", () => {
    const wordsWriting = { arrow: 1, x: 0, y: 8, halfW: 5, halfH: 5, n: 1 };
    expect(drawnArrows({ arrows, captions, wordsWriting }, 7, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBe(40);
  });

  it("take new words being written besides those kept", () => {
    const wordsWriting = { arrow: 1, x: 0, y: -8, halfW: 120, halfH: 5, n: 2 };
    expect(drawnArrows({ arrows, captions, wordsWriting }, null, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBeCloseTo(2 * (120 + ARROW_PAST_WORDS * fs), 6);
  });

  it("are placed among without the words being put down", () => {
    expect(arrowsBeside({ arrows, captions }, { fontPx: fs }, ACS_LABEL_SET, 7)[0].length).toBe(40);
    expect(arrowsBeside({ arrows, captions }, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBeCloseTo(need(long), 6);
  });
});

describe("an arrow put down by itself", () => {
  it("keeps its words that are within its reach where it is put - along it, within its length; across it, within two and a half ems - and lets go of the rest", () => {
    const words: Caption[] = [
      { id: 7, x: 0, y: 8, text: "Pd(PPh3)4" },
      { id: 8, x: 15, y: -20, text: "K2CO3" },
      { id: 9, x: 0, y: 60, text: "dioxane" },
      { id: 10, x: 30, y: 8, text: "100 °C" },
    ];
    const kept = wordsKeptBy({ arrows, captions: words }, 1, [7, 8, 9, 10], { fontPx: fs }, ACS_LABEL_SET);
    // (8 and 7 within its reach, above and below; 9 too far across; 10 past its end, 20 along a line 40 long)
    expect([...kept]).toEqual([
      [7, 1],
      [8, 1],
      [9, null],
      [10, null],
    ]);
    // (no such arrow, or no such words: none kept)
    expect([...wordsKeptBy({ arrows, captions: words }, 2, [7], { fontPx: fs }, ACS_LABEL_SET)]).toEqual([[7, null]]);
    expect([...wordsKeptBy({ arrows, captions: words }, 1, [99], { fontPx: fs }, ACS_LABEL_SET)]).toEqual([[99, null]]);
  });
});

describe("an arrow moved alone along under its words", () => {
  it("keeps them as its words and is drawn as long as it was made, once they stand off its middle", () => {
    // (the arrow moved 15 along: "THF" over it at 15 back from its middle, outside a sixth of 40)
    const moved = [{ id: 1, x: 15, y: 0, angle: 0, length: 40 }];
    const words: Caption[] = [{ id: 7, x: 0, y: 8, text: "THF", arrow: 1 }];
    expect([...wordsKeptBy({ arrows: moved, captions: words }, 1, [7], { fontPx: fs }, ACS_LABEL_SET)]).toEqual([[7, 1]]);
    expect(drawnArrows({ arrows: moved, captions: words, wordsWriting: null }, null, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBe(40);
    expect(arrowsBeside({ arrows: moved, captions: words }, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBe(40);
  });
});

describe("an arrow moved alone away from its long words and back", () => {
  // (as the arrow's drag does: the words that are its when it is taken hold of, kept or let go where it is put - wordsKeptBy)
  const put = (s: { arrows: typeof arrows; captions: Caption[] }, x: number) => {
    const moved = s.arrows.map((a) => ({ ...a, x }));
    const words = s.captions.filter((c) => c.arrow === 1).map((c) => c.id);
    const kept = wordsKeptBy({ arrows: moved, captions: s.captions }, 1, words, { fontPx: fs }, ACS_LABEL_SET);
    return { arrows: moved, captions: s.captions.map((c) => (kept.has(c.id) ? { ...c, arrow: kept.get(c.id) ?? undefined } : c)) };
  };
  const drawn = (s: { arrows: typeof arrows; captions: Caption[] }) => drawnArrows({ ...s, wordsWriting: null }, null, { fontPx: fs }, ACS_LABEL_SET)[0].length;

  it("moved by its whole length lets them go, and back under them stays as long as it was made - until they are put down over it again", () => {
    let s = { arrows, captions };
    expect(drawn(s)).toBeCloseTo(need(long), 6);
    // (40 along: the words' middle 40 from its own, past half its length - out of its reach, theirs alone)
    s = put(s, 40);
    expect(s.captions[0].arrow).toBeUndefined();
    expect(drawn(s)).toBe(40);
    // (back under them: they are not its words, and it has none to take back)
    s = put(s, 0);
    expect(s.captions[0].arrow).toBeUndefined();
    expect(drawn(s)).toBe(40);
    // (the words dragged and put down near it: over it again, centred, and it is drawn out for them)
    const { halfW, halfH } = captionSet(long, 0, 0, fs, ACS_LABEL_SET);
    const placed = captionPlace({ x: 3, y: 6 }, { w: halfW, h: halfH }, arrowsBeside(s, { fontPx: fs }, ACS_LABEL_SET, 7), fs);
    expect(placed.arrow).toBe(1);
    expect(placed.x).toBeCloseTo(0, 9);
    s = { ...s, captions: [{ ...s.captions[0], x: placed.x, y: placed.y, arrow: placed.arrow }] };
    expect(drawn(s)).toBeCloseTo(need(long), 6);
  });

  it("moved by a third of its length keeps them, as long as it was made, and back under them is drawn out for them again", () => {
    let s = { arrows, captions };
    s = put(s, 40 / 3);
    expect(s.captions[0].arrow).toBe(1);
    expect(drawn(s)).toBe(40);
    s = put(s, 0);
    expect(s.captions[0].arrow).toBe(1);
    expect(drawn(s)).toBeCloseTo(need(long), 6);
  });
});

describe("words dragged alone and let go along an arrow", () => {
  it("go over its middle, centred, within its length - and it is drawn out for them; past its end they are their own", () => {
    const { halfW, halfH } = captionSet(long, 0, 0, fs, ACS_LABEL_SET);
    const free = [{ ...captions[0], arrow: undefined }];
    for (const [along, over, length] of [
      [40 / 12, true, need(long)],
      [40 / 4, true, need(long)],
      [(3 * 40) / 4, false, 40],
    ] as const) {
      const placed = captionPlace({ x: along, y: 8 }, { w: halfW, h: halfH }, arrowsBeside({ arrows, captions: free }, { fontPx: fs }, ACS_LABEL_SET, 7), fs);
      expect(placed.arrow != null).toBe(over);
      expect(placed.x).toBeCloseTo(over ? 0 : along, 9);
      const words = [{ ...free[0], x: placed.x, y: placed.y, arrow: placed.arrow }];
      expect(drawnArrows({ arrows, captions: words, wordsWriting: null }, null, { fontPx: fs }, ACS_LABEL_SET)[0].length).toBeCloseTo(length, 6);
    }
  });
});
