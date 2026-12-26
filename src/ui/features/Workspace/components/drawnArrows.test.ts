import { describe, expect, it } from "vitest";
import { ACS_LABEL_SET, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { captionPlace, captionSet } from "../../../../lib/chem/captions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Caption } from "../store/types";
import { wordsAsLaid, type ArrowWordsPage } from "../utils/arrowWords";
import { laidBeside, wordsKeptBy } from "./drawnArrows";

const fs = 10;
const arrows = [{ id: 1, x: 0, y: 0, angle: 0, length: 40 }];
const opts: LayoutOptions = { ...editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), fontPx: fs };
const long = "Pd(PPh3)4, K2CO3, dioxane, 100 °C";
const { halfW, halfH } = captionSet(long, 0, 0, fs, ACS_LABEL_SET);
const captions: Caption[] = [{ id: 7, text: long, x: 0, y: fs / 2 + halfH, arrow: 1 }];
/** A page with a "+" at either side of the arrow as it was first put, a quarter of its length from its ends. */
const among = (s: Pick<ArrowWordsPage, "arrows" | "captions">) => ({ ...s, model: { atoms: [], bonds: [] }, pluses: [-30, 30].map((x, i) => ({ id: i + 2, x, y: 0 })) }) as ArrowWordsPage;
/** How many lines the arrow's words are laid in. */
const lines = (s: Pick<ArrowWordsPage, "arrows" | "captions">) => 1 + (wordsAsLaid(among(s), opts)[0].breaks?.length ?? 0);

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
  it("keeps them as its words, on the lines they were typed in once they stand off its middle", () => {
    // (the arrow moved 15 along: the words over it at 15 back from its middle, outside a sixth of 40)
    const moved = [{ ...arrows[0], x: 15 }];
    expect([...wordsKeptBy({ arrows: moved, captions }, 1, [7], { fontPx: fs }, ACS_LABEL_SET)]).toEqual([[7, 1]]);
    expect(lines({ arrows, captions })).toBeGreaterThan(1);
    expect(lines({ arrows: moved, captions })).toBe(1);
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

  it("moved by its whole length lets them go, and back under them they stay as typed - until they are put down over it again", () => {
    let s = { arrows, captions };
    const laid = lines(s);
    expect(laid).toBeGreaterThan(1);
    // (40 along: the words' middle 40 from its own, past half its length - out of its reach, theirs alone)
    s = put(s, 40);
    expect([s.captions[0].arrow, lines(s)]).toEqual([undefined, 1]);
    // (back under them: they are not its words, and it has none to take back)
    s = put(s, 0);
    expect([s.captions[0].arrow, lines(s)]).toEqual([undefined, 1]);
    // (the words dragged and put down near it: over it again, centred, and in lines)
    const placed = captionPlace({ x: 3, y: 6 }, { w: halfW, h: halfH }, s.arrows, fs);
    expect(placed.arrow).toBe(1);
    expect(placed.x).toBeCloseTo(0, 9);
    s = { ...s, captions: [{ ...s.captions[0], x: placed.x, y: placed.y, arrow: placed.arrow }] };
    expect(lines(s)).toBe(laid);
  });

  it("moved by a third of its length keeps them, as they were typed, and back under them has them in lines again", () => {
    let s = { arrows, captions };
    const laid = lines(s);
    s = put(s, 40 / 3);
    expect([s.captions[0].arrow, lines(s)]).toEqual([1, 1]);
    s = put(s, 0);
    expect([s.captions[0].arrow, lines(s)]).toEqual([1, laid]);
  });
});

describe("words dragged alone and let go along an arrow", () => {
  it("go over its middle, centred, within its length, and into lines there; past its end they are their own, as typed", () => {
    const free = [{ ...captions[0], arrow: undefined }];
    for (const [along, over] of [[40 / 12, true], [40 / 4, true], [(3 * 40) / 4, false]] as const) {
      const placed = captionPlace({ x: along, y: 8 }, { w: halfW, h: halfH }, arrows, fs);
      expect(placed.arrow != null).toBe(over);
      expect(placed.x).toBeCloseTo(over ? 0 : along, 9);
      expect(lines({ arrows, captions: [{ ...free[0], x: placed.x, y: placed.y, arrow: placed.arrow }] }) > 1, `${along}`).toBe(over);
    }
  });
});

describe("the arrow's other words, while some are written", () => {
  it("lie beside those as they will be kept: words going on under the arrow come over it as a yield is written there, and go back as it is let go", () => {
    const page = among({ arrows, captions });
    const [alone] = laidBeside(page, null, opts);
    expect(alone.apart).toBeDefined();
    const yielded: Caption = { id: -1, text: "93%", x: 0, y: -fs / 2 - halfH, arrow: 1 };
    const beside = laidBeside(page, yielded, opts);
    expect(beside.map((c) => [c.id, c.breaks!.length > 0, c.apart])).toEqual([[7, true, undefined]]);
    // (written anew, they are laid as they are now, in their own place among the page's)
    const [short] = laidBeside(page, { ...captions[0], text: "rt" }, opts);
    expect([short.text, short.breaks]).toEqual(["rt", undefined]);
    expect(laidBeside(page, null, opts)[0]).toEqual(alone);
  });
});
