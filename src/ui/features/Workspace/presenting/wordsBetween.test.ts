/** Words on their way to being others (./wordsBetween; docs/PRESENTING.md, *One thing becoming another*): which letters stay, which go and which come, and where each is. */
import { describe, expect, it } from "vitest";
import { ACS_LABEL_SET, placeLabel, type PlacedRun } from "../../../../lib/chem/layout2d";
import { wordsFontPx, wordsLabelSet, wordsSet, type Words } from "../../../../lib/chem/captions";
import { lettersAt, lettersOnward, lettersPast, shared, wordsBetween, type Letters } from "./wordsBetween";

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

describe("words changed where they stand, by no hand", () => {
  const here = (a: Words, b: Words, by: "words" | "letters" | "lines" = "words") => wordsBetween(a, b, sizes, ACS_LABEL_SET, by);

  it("a word written otherwise keeps its letters; one that is another goes whole", () => {
    const comma = here(words("reflux"), words("refluxed, 4 h"));
    expect([said(comma, "stays").join(""), said(comma, "goes"), said(comma, "comes").join("")]).toEqual(["reflux", [], "ed,4h"]);
    const other = here(words("add reflux"), words("add heated"));
    expect([said(other, "stays"), said(other, "goes"), said(other, "comes")]).toEqual([["add"], ["reflux"], ["heated"]]);
    // (a figure of a table's number: the letter after it stays)
    expect(said(here(words("1a"), words("2a")), "stays")).toEqual(["a"]);
  });

  it("some letters of a word given another colour are the same letters all the way", () => {
    const all = here(words("solid"), words("solid", { marks: [{ from: 0, to: 2, color: "#ff0000" }] }));
    expect(all.every((l) => l.way === "stays" && still(l))).toBe(true);
    expect(all.map((l) => lettersAt(l, 0.5, "#000000").color)).toEqual(["#800000", "#800000", "#000000", "#000000", "#000000"]);
  });

  it("what comes is beside what stays in every frame, and so is what goes", () => {
    const all = here(words("reflux"), words("reflux 4 h"));
    const at = (u: number, text: string) => lettersAt(all.find((l) => l.text === text)!, u, "#000000").x;
    const apart = at(1, "4") - at(1, "reflux");
    for (const u of [0, 0.3, 0.7]) expect(at(u, "4") - at(u, "reflux")).toBeCloseTo(apart, 9);
    expect(at(0, "reflux")).not.toBeCloseTo(at(1, "reflux"), 3);
    const back = here(words("reflux 4 h"), words("reflux"));
    const four = back.find((l) => l.text === "4")!;
    expect(four.b.x - back.find((l) => l.text === "reflux")!.b.x).toBeCloseTo(apart, 9);
  });

  it("in a table a cell written anew goes along with its column, not with the cell beside it", () => {
    const table = (text: string) => words(text, { grid: {} });
    const all = here(table("Base\tYield\nK2CO3\t45"), table("Base\tYield\nK2CO3, dry\t92"));
    const [yields, gone, come] = ["Yield", "45", "92"].map((t) => all.find((l) => l.text === t)!);
    const went = (l: Letters) => l.b.x - l.a.x;
    expect(Math.abs(went(yields))).toBeGreaterThan(0.1);
    expect([went(gone), went(come)]).toEqual([expect.closeTo(went(yields), 9), expect.closeTo(went(yields), 9)]);
  });

  it("line by line, a line the same in both stays, and of one written otherwise its letters", () => {
    const all = here(words("one line\nand two"), words("one line\nand three"), "lines");
    expect([said(all, "stays")[0], said(all, "stays").slice(1).join(""), said(all, "goes").join(""), said(all, "comes").join("")]).toEqual(["one line", "and t", "wo", "hree"]);
  });

  it("changed again on the way, sets out from what is drawn; undone there, all of it comes back so", () => {
    const [a, b] = [words("H2SO4, reflux"), words("H2SO4, 80 h")];
    const u = 0.4;
    const first = here(a, b);
    const seen = (all: readonly Letters[], k: number) =>
      all
        .flatMap((l) => {
          const s = lettersAt(l, k, "#000000");
          return s.strength > 1e-9 ? [...l.text].map((ch, i) => ({ ch, x: i ? null : s.x, k: s.strength })) : [];
        })
        .sort((p, q) => p.ch.localeCompare(q.ch) || p.k - q.k);
    const back = lettersOnward(first, u, here(b, a, "letters"), { x: 0, y: 0 }, ACS_LABEL_SET, "#000000");
    // (as many letters, each as strong as it was)
    expect(seen(back, 0).map((s) => [s.ch, s.k.toFixed(9)])).toEqual(seen(first, u).map((s) => [s.ch, s.k.toFixed(9)]));
    // (and where they were: the first of each piece)
    for (const p of seen(first, u)) if (p.x != null) expect(seen(back, 0).some((q) => q.ch === p.ch && Math.abs(q.x! - p.x!) < 1e-9)).toBe(true);
    expect(seen(back, 1).map((s) => s.ch).join("")).toBe(seen(here(a, a, "letters"), 1).map((s) => s.ch).join(""));
    // (none of it drawn twice on the way back: what had begun to go is what comes)
    expect(back.filter((l) => l.text === "r")).toHaveLength(1);
  });

  it("goes through no line of an arrow: fades where it was, and comes where it is to be", () => {
    const [a, b] = [words("over", { lines: 1 }), words("over")];
    const moved = here(a, b).map((l) => ({ ...l, a: { ...l.a, y: l.a.y + 3 } }));
    const line = [[{ x: -9, y: 1.5 }, { x: 9, y: 1.5 }]];
    expect(lettersPast(moved, line, ACS_LABEL_SET).map((l) => [l.text, l.way, l.a.y === l.b.y])).toEqual([["over", "goes", true], ["over", "comes", true]]);
    expect(lettersPast(moved, [], ACS_LABEL_SET)).toEqual(moved);
  });
});
