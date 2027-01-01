/** A name on the page in lines and italics, what stands under it, and which is left out of what goes out (docs/EDITOR-2D.md, *Text*). */
import { describe, expect, it } from "vitest";
import { captionLines, wordsFontPx, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument, updateCaption, type WorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import type { Atom, Bond, Caption } from "../store/types";
import { belowItsName, keyOf, namesAdded, namesFollowed, namesSaid } from "./nameFollows";
import { tiedCaptionOf } from "./tiedCaptions";

const atom = (id: number, x: number): Atom => ({ id, x, y: id % 2 ? 0 : 0.5, el: "C", r: 0 });
const bond = (id: number, a: number, b: number): Bond => ({ id, a, b, order: 1, stereo: "none" });
/** Propane, and under it the name `name`. */
const named = (name: string): WorkspaceDocument => {
  const doc = { ...createWorkspaceDocument().getState(), model: { atoms: [atom(1, 0), atom(2, 1), atom(3, 2)], bonds: [bond(1, 1, 2), bond(2, 2, 3)] } };
  return namesAdded(doc, [{ atom: 1, name, key: keyOf(doc.model, 1) }]);
};
const follow = (doc: WorkspaceDocument, text: string) => namesFollowed(doc, new Map([[1, { of: "next", text }]]));
const of = (doc: WorkspaceDocument, id = 1): Caption => doc.captions!.find((c) => c.id === id)!;
const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** How many lines words are in, and where the lowest of them ends: half a letter's height under its middle. */
const captionBounds = (c: Caption) => {
  const ys = wordsSet(c, opts, labelSetOf(opts)).items.map((t) => t.y);
  const spread = Math.max(...ys) - Math.min(...ys);
  return { lines: new Set(ys).size, bottom: c.y - spread / 2 - opts.fontPx / 2 };
};
const LONG = "4-(2-hydroxyethyl)-3-methyl-5-phenyl-1,2-dihydropyridine-3-carboxylic acid";

describe("a name's lines", () => {
  it("are one while it is short, and several at a width of no hand's where it is long", () => {
    expect(of(named("propane")).width).toBeUndefined();
    const long = named(LONG);
    expect(of(long).width).toBeGreaterThan(0);
    expect(captionBounds(of(long)).lines).toBeGreaterThan(1);
    expect(of(follow(long, "propane")).width).toBeUndefined();
    expect(of(follow(named("propane"), LONG)).width).toBeCloseTo(of(long).width!, 9);
  });
  it("are few and of like length, and no short word is left on one of its own", () => {
    const linesOf = (name: string) => {
      const c = of(named(name));
      return captionLines(c.text, wordsFontPx(c, opts), labelSetOf(opts), c.width, "name");
    };
    expect(linesOf("(2S)-2-[4-(2-methylpropyl)phenyl]propanoic acid")).toEqual(["(2S)-2-[4-(2-", "methylpropyl)phenyl]propanoic acid"]);
    expect(linesOf("(2S)-2-(4-propylphenyl)propanoic acid")).toEqual(["(2S)-2-(4-", "propylphenyl)propanoic acid"]);
    expect(linesOf("4-methoxy-3-methyl-2-phenylpyridine-5-carbonitrile")).toEqual(["4-methoxy-3-methyl-2-", "phenylpyridine-5-carbonitrile"]);
  });
  it("keep the width a hand gave them, until that is taken back", () => {
    const wide = updateCaption(named(LONG), 1, { width: 20 });
    expect([of(wide).width, of(wide).name?.wide]).toEqual([20, true]);
    expect(of(follow(wide, "propane")).width).toBe(20);
    const back = updateCaption(wide, 1, { width: null });
    expect([of(back).width, of(back).name?.wide]).toEqual([of(named(LONG)).width, undefined]);
  });
  it("leave what stands under it as far below it", () => {
    const doc = named("propane");
    const one = { ...doc, captions: [...doc.captions!, { id: 2, x: 1, y: of(doc).y - 1.5, text: "1", of: { atom: 1 }, number: true as const }, { id: 3, x: 1, y: 3, text: "above", of: { atom: 1 } }] };
    const gap = (d: WorkspaceDocument) => captionBounds(of(d)).bottom - of(d, 2).y;
    const grown = follow(one, LONG);
    expect(of(grown, 2).y).toBeLessThan(of(one, 2).y - 0.5);
    expect(gap(grown)).toBeCloseTo(gap(one), 6);
    expect(of(grown, 3).y).toBe(3);
    expect(of(follow(grown, "propane"), 2).y).toBeCloseTo(of(one, 2).y, 6);
  });
});

describe("a name's letters", () => {
  const marks = (d: WorkspaceDocument) => of(d).marks?.map((m) => [m.from, m.to, !!m.italic, m.color]);
  it("are in italics where a name's are, a look of all of it kept as it changes", () => {
    const doc = named("N-ethylaniline");
    expect(marks(doc)).toEqual([[0, 1, true, undefined]]);
    const red = updateCaption(doc, 1, { marks: [{ from: 0, to: 1, italic: true, color: "#f00" }, { from: 1, to: 14, color: "#f00" }] });
    expect(marks(follow(red, "1H-indole"))).toEqual([[0, 1, false, "#f00"], [1, 2, true, "#f00"], [2, 9, false, "#f00"]]);
    expect(marks(follow(doc, "propane"))).toBeUndefined();
  });
});

describe("words of one's own under a structure that has its name", () => {
  it("may be put there, under the name", () => {
    const doc = named("propane");
    expect(tiedCaptionOf(doc, { atom: 2 })).toBeUndefined();
    expect(belowItsName(doc, 2, -1)).toBeCloseTo(captionBounds(of(doc)).bottom, 6);
    expect(belowItsName({ ...doc, captions: [] }, 2, -1)).toBe(-1);
    const own = { ...doc, captions: [...doc.captions!, { id: 2, x: 1, y: -3, text: "crude", of: { atom: 1 } }] };
    expect(tiedCaptionOf(own, { atom: 2 })?.id).toBe(2);
  });
});

describe("what goes out of a page", () => {
  it("has no name that is empty or behind, and all other words as they are", () => {
    const doc = named("propane");
    expect(namesSaid(doc)).toBe(doc);
    expect(namesSaid(follow(doc, "")).captions).toEqual([]);
    expect(namesSaid({ ...doc, model: { atoms: [...doc.model.atoms, atom(4, 3)], bonds: [...doc.model.bonds, bond(3, 3, 4)] } }).captions).toEqual([]);
  });
});
