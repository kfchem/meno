import { describe, expect, it } from "vitest";
import { registerGlyphs, type GlyphSource } from "../../../../lib/chem/labelFonts";
import type { LabelSet, TextItem } from "../../../../lib/chem/layout2d";
import { BLANK, lettersApart } from "./labelRuns";

const SET = { fontFamily: "Arial" } as LabelSet;
const count = (text: string): TextItem => ({ text, x: 3, y: 1, fontPx: 0.4, by: { group: 1, atom: 0 } }) as TextItem;

describe("what is written at a bracket, letter by letter", () => {
  const apart = (texts: readonly TextItem[], set = SET) => lettersApart(texts, set, new WeakMap());

  it("is nothing for a drawing without any: its texts are drawn as they are", () => {
    expect(apart([{ text: "OH", x: 0, y: 0, fontPx: 0.4 } as TextItem])).toBeNull();
  });

  it("names a letter by what it is and where it stands in it, so 12 and 15 share their 1 alone", () => {
    const [a, b] = [apart([count("12")])!, apart([count("15")])!];
    expect(a.more.length).toBe(2);
    expect(a.more[0]).toBe(b.more[0]);
    expect(a.more[1]).not.toBe(b.more[1]);
    expect(a.from).toEqual([0, 0]);
  });

  it("sets each letter where the whole has it: the same text, one letter of it drawn", () => {
    const whole = count("12");
    const of = new WeakMap<TextItem, TextItem>();
    const { texts } = lettersApart([whole], SET, of)!;
    expect(texts.map((t) => [t.text, t.x, t.y, t.fontPx, t.only])).toEqual([["12", 3, 1, 0.4, [0]], ["12", 3, 1, 0.4, [1]]]);
    expect(texts.map((t) => of.get(t))).toEqual([whole, whole]);
  });

  it("keeps one left blank, as it is while it is written over, by a name of its own", () => {
    expect(apart([count(" ")])!.more).toEqual([BLANK]);
  });

  it("draws letters set nearer one another for being together - AV - as one, the others of such a typeface each by itself", () => {
    const file: GlyphSource = { capHeight: 0.7, has: () => true, advance: () => 0.6, hull: () => [], kern: (a, b) => (a + b === "AV" ? -0.07 : 0) };
    registerGlyphs("Closer", file);
    const set = { fontFamily: "Closer" } as LabelSet;
    expect(["AV", "12"].map((c) => apart([count(c)], set)!.texts.map((t) => t.runs!.map((r) => r.text)))).toEqual([[["AV"]], [["1", "2"], ["1", "2"]]]);
  });
});
