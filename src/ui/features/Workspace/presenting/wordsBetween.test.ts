/** Words on their way to being others (./wordsBetween; docs/PRESENTING.md, *One thing becoming another*): which letters stay, which go and which come, and where each is. */
import { describe, expect, it } from "vitest";
import { ACS_LABEL_SET, placeLabel, type PlacedRun } from "../../../../lib/chem/layout2d";
import { wordsFontPx, wordsLabelSet, wordsSet, type Words } from "../../../../lib/chem/captions";
import { lettersAt, shared, wordsBetween, type Letters } from "./wordsBetween";

const sizes = { fontPx: 1, pointPx: 0.1 };
const words = (text: string, more: Partial<Words> = {}): Words => ({ text, x: 0, y: 0, ...more });
const way = (a: Words, b: Words) => wordsBetween(a, b, sizes, ACS_LABEL_SET);
const said = (all: readonly Letters[], how: Letters["way"]) => all.filter((l) => l.way === how).map((l) => l.text);
const still = (l: Letters) => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) < 1e-9 && l.a.size === l.b.size;
/** The words as the page sets them, letter by letter where each is. */
const onPage = (c: Words): PlacedRun[] => {
  const set = wordsLabelSet(c, ACS_LABEL_SET);
  return wordsSet(c, sizes, ACS_LABEL_SET, { x: 0, y: 0 }).items.flatMap((t) => placeLabel(t, wordsFontPx(c, sizes), set));
};

describe("what two rows share", () => {
  it("is the longest there is, in order", () => {
    expect(shared([..."ABCBDAB"], [..."BDCABA"], (p, q) => p === q).filter((x) => x >= 0)).toHaveLength(4);
    expect(shared([..."abc"], [..."xabyc"], (p, q) => p === q)).toEqual([1, 2, 4]);
    expect(shared([], ["a"], (p, q) => p === q)).toEqual([]);
  });
});

describe("words on their way", () => {
  it("equal, stand still, every letter of them", () => {
    const all = way(words("two words"), words("two words"));
    expect([all.map((l) => l.text), all.every(still), all.every((l) => l.way === "stays")]).toEqual([["two", "words"], true, true]);
  });

  it("keep the words both have, the others going and coming", () => {
    const all = way(words("add the acid"), words("add the base slowly"));
    expect([said(all, "stays"), said(all, "goes"), said(all, "comes")]).toEqual([["add", "the"], ["acid"], ["base", "slowly"]]);
  });

  it("begin and end where the page has them", () => {
    const [a, b] = [words("add the acid", { size: 12 }), words("the base")];
    const all = way(a, b);
    const first = all.filter((l) => l.way !== "comes").sort((p, q) => p.a.x - q.a.x);
    const last = all.filter((l) => l.way !== "goes").sort((p, q) => p.b.x - q.b.x);
    // (each word of the one line where the line set whole has it: the first where the line begins)
    expect(first[0].a).toEqual({ x: expect.closeTo(onPage(a)[0].x, 9), y: expect.closeTo(onPage(a)[0].y, 9), size: onPage(a)[0].size });
    expect(last[0].b).toEqual({ x: expect.closeTo(onPage(b)[0].x, 9), y: expect.closeTo(onPage(b)[0].y, 9), size: onPage(b)[0].size });
  });

  it("a formula keeps its letters: CH3OH to CH3Cl keeps CH3", () => {
    const all = way(words("CH3OH"), words("CH3Cl"));
    expect([said(all, "stays").join(""), said(all, "goes").join(""), said(all, "comes").join("")]).toEqual(["CH3", "OH", "Cl"]);
    // (a word that is none is kept or not as a whole: no letter of one is made another's)
    expect(said(way(words("heat"), words("cheat")), "stays")).toEqual([]);
  });

  it("the formula between two words both have goes over into the one between them", () => {
    const all = way(words("in H2O at rt"), words("in D2O at rt"));
    expect([said(all, "stays"), said(all, "goes"), said(all, "comes")]).toEqual([["in", "2", "O", "at", "rt"], ["H"], ["D"]]);
  });

  it("set larger, are the same words sized on the way; set otherwise - slanted -, one going as the other comes", () => {
    const [l] = way(words("solid", { size: 10 }), words("solid", { size: 20 }));
    const at = lettersAt(l, 0.5, "#000000");
    expect([l.way, at.size / l.a.size, at.strength]).toEqual(["stays", expect.closeTo(1.5, 9), 1]);
    const slanted = way(words("solid"), words("solid", { marks: [{ from: 0, to: 5, italic: true }] }));
    expect([said(slanted, "goes"), said(slanted, "comes")]).toEqual([["solid"], ["solid"]]);
  });

  it("go over from colour to colour, those that go fading as those that come", () => {
    const [l] = way(words("red"), words("red", { marks: [{ from: 0, to: 3, color: "#ff0000" }] }));
    expect([0, 0.5, 1].map((u) => lettersAt(l, u, "#000000").color)).toEqual(["#000000", "#800000", "#ff0000"]);
    const [gone, come] = way(words("one"), words("two"));
    expect([0, 0.25, 1].map((u) => [lettersAt(gone, u, "#000000").strength, lettersAt(come, u, "#000000").strength])).toEqual([[1, 0], [0.75, 0.25], [0, 1]]);
  });
});
