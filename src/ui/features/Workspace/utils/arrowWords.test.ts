import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { acrossBy, arrowLines, headLines } from "../../../../lib/chem/arrowBranches";
import { ARROW_CLEAR, ARROW_PAST_WORDS, captionLines, captionPlace, captionPlaces, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { wordsLine } from "../../../../lib/chem/reactionScheme";
import { editorLayoutOptions } from "../layoutOptions";
import type { Arrow, Atom, Caption } from "../store/types";
import { ARROW_MOST, arrowsAsLaid, pressedIn, seenArrow, wordsAsLaid, wordsLaidAmong, type ArrowWordsPage, type Laid } from "./arrowWords";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const set = labelSetOf(opts);
const em = opts.fontPx;
const LONG = "DMP (1.2 equiv), NaHCO3, CH2Cl2, 0 °C to rt, 2 h";

const arrow: Arrow = { id: 1, x: 0, y: 0, angle: 0, length: 4 * L };
/** Words as they are put over the arrow (or, -1, under it): half an em clear, as typed. */
const over = (text: string, side = 1, a = arrow, id = 7): Caption => {
  const s = wordsSet({ text, x: 0, y: 0 }, opts, set);
  const [nx, ny] = [-Math.sin(a.angle) * side, Math.cos(a.angle) * side];
  const out = ARROW_CLEAR * em + Math.abs(nx) * s.halfW + Math.abs(ny) * s.halfH;
  return { id, text, x: a.x + nx * out, y: a.y + ny * out, arrow: a.id };
};
/** A bond standing upright at `x`, from the arrow's line up to `top`. */
const wall = (id: number, x: number, y0: number, y1: number) => ({ atoms: [{ id, x, y: y0, el: "C" }, { id: id + 1, x, y: y1, el: "C" }] as Atom[], bonds: [{ id, a: id, b: id + 1, order: 1 as const }] });
const page = (captions: Caption[], xs: number[] = [], more: Partial<ArrowWordsPage> = {}): ArrowWordsPage => {
  const walls = xs.map((x, i) => wall(10 * (i + 1), x, -20 * em, 20 * em));
  return { model: { atoms: walls.flatMap((w) => w.atoms), bonds: walls.flatMap((w) => w.bonds) }, arrows: [arrow], pluses: [], captions, ...more } as ArrowWordsPage;
};
/** The words over the arrow, with a yield under it: all their lines stay over it. */
const withYield = (c: Caption) => [c, over("93%", -1, arrow, 9)];
const linesOf = (c: Caption & { breaks?: readonly number[] }) => captionLines(c.text, em, set, undefined, c.breaks);
const laid = (p: ArrowWordsPage) => wordsAsLaid(p, opts)[0];
const c0 = (c: Caption) => c.x;
const halves = (c: Caption) => wordsSet(c, opts, set);

describe("words over an arrow in the room there is", () => {
  it("leaves words the arrow has room for as they are, the same objects", () => {
    const captions = [over("Ac2O"), over("THF", -1, arrow, 8)];
    expect(wordsAsLaid(page(captions, [-2.2 * L, 2.2 * L]), opts)).toBe(captions);
  });

  it("sets words longer than an arrow is drawn out to in lines, with nothing beside them too", () => {
    expect(linesOf(laid(page([over(LONG)])))).toEqual(["DMP (1.2 equiv), NaHCO3,", "CH2Cl2, 0 °C to rt, 2 h"]);
  });

  it("sets them in lines between their neighbours, half an em clear of each, the edge by the arrow where it was", () => {
    const at = 3 * L;
    const c = laid(page(withYield(over(LONG)), [-at, at]));
    expect(linesOf(c).length).toBeGreaterThan(1);
    expect(linesOf(c).join(" ")).toBe(LONG);
    const s = halves(c);
    expect(s.halfW).toBeLessThanOrEqual(at - ARROW_CLEAR * em + 1e-9);
    expect(c.x).toBe(0);
    expect(c.y - s.halfH).toBeCloseTo(ARROW_CLEAR * em, 9);
    expect(c.text).toBe(LONG);
  });

  it("goes by the nearer side, and by what stands at the words' height only", () => {
    const one = linesOf(laid(page([over(LONG)], [-3 * L, 3 * L])));
    expect(linesOf(laid(page([over(LONG)], [-3 * L, 9 * L])))).toEqual(one);
    // (a bond below the arrow's line is not at the height of words over it)
    const low = wall(10, 3 * L, -20 * em, -L);
    const text = "NaBH4, MeOH, 0 °C";
    expect(laid(page([over(text)], [], { model: low })).breaks).toBeUndefined();
    expect(linesOf(laid(page([over(text, -1)], [], { model: low }))).length).toBeGreaterThan(1);
  });

  it("never makes the room narrower than the arrow", () => {
    const tight = laid(page([over(LONG)], [-0.5 * L, 0.5 * L]));
    const atEnds = laid(page([over(LONG)], [-2 * L, 2 * L]));
    expect(tight.breaks).toEqual(atEnds.breaks);
    expect(2 * halves(tight).halfW).toBeLessThanOrEqual(arrow.length + 1e-9);
  });

  it("gives a word wider than the room a line of its own, standing out evenly", () => {
    const c = laid(page([over("dichlorobis(triphenylphosphine)palladium, rt")], [-2.1 * L, 2.1 * L]));
    expect(linesOf(c)).toEqual(["dichlorobis(triphenylphosphine)palladium,", "rt"]);
    expect(c.x).toBe(0);
  });

  it("goes higher where more lines reach something that stands lower down beside them", () => {
    // (a roof on both sides from the second line up: the room under it is not enough for the words as first laid)
    const roof = [wall(10, -2.3 * L, 2.2 * em, 20 * em), wall(20, 2.3 * L, 2.2 * em, 20 * em), wall(30, -3.6 * L, -20 * em, 20 * em), wall(40, 3.6 * L, -20 * em, 20 * em)];
    const c = laid(page(withYield(over(LONG)), [], { model: { atoms: roof.flatMap((w) => w.atoms), bonds: roof.flatMap((w) => w.bonds) } }));
    expect(halves(c).halfW).toBeLessThanOrEqual(2.3 * L - ARROW_CLEAR * em + 1e-9);
  });

  it("moves words beyond them out by as much, on that side only", () => {
    const near = over(LONG);
    const far: Caption = { id: 8, text: "93%", x: 0, y: near.y + 2 * em, arrow: 1 };
    const under = over("rt", -1, arrow, 9);
    const out = wordsAsLaid(page([near, far, under], [-3 * L, 3 * L]), opts);
    expect(out[1].y - far.y).toBeCloseTo(2 * (halves(out[0]).halfH - halves(near).halfH), 9);
    expect(out[2]).toBe(under);
  });

  it("leaves an upright arrow's words, words off its middle, and words made a width by hand as they stand", () => {
    const up: Arrow = { ...arrow, angle: Math.PI / 2 };
    for (const [a, c] of [[up, over(LONG, 1, up)], [arrow, { ...over(LONG), x: L }], [arrow, { ...over(LONG), width: 9 * em }]] as const) {
      const captions = [c];
      expect(wordsAsLaid(page(captions, [-3 * L, 3 * L], { arrows: [a] }), opts)).toBe(captions);
    }
  });

  it("keeps words by a slanting arrow clear of it as they get narrower", () => {
    const slant: Arrow = { ...arrow, angle: Math.PI / 6 };
    const c = laid(page([over(LONG, 1, slant), over("93%", -1, slant, 9)], [-6 * L, 3 * L], { arrows: [slant] }));
    expect(c.breaks?.length).toBeGreaterThan(0);
    const s = halves(c);
    expect(-c.x * 0.5 + c.y * Math.cos(Math.PI / 6) - 0.5 * s.halfW - Math.cos(Math.PI / 6) * s.halfH).toBeCloseTo(ARROW_CLEAR * em, 9);
  });

  it("lays the words by each head of a branched arrow in that branch's own room", () => {
    // (one head at the point, a branch up from the middle to a head level with it)
    const split: Arrow = { ...arrow, length: 8 * L, branches: [{ leaves: 0.5, corners: [{ along: 0.5, across: 3 * L }], to: { along: 1, across: 3 * L } }] };
    const [, first, second] = headLines(split);
    expect([first.line.length, second.line.length].map((l) => l / L)).toEqual([4, 4].map((l) => expect.closeTo(l, 6)));
    const words = [first, second].map(({ line }, i) => ({ ...over(LONG, 1, { ...split, ...line }), id: 7 + i }));
    const yields = [first, second].map(({ line }, i) => ({ ...over("93%", -1, { ...split, ...line }), id: 17 + i }));
    const out = wordsAsLaid(page([...words, ...yields], [7 * L], { arrows: [split] }), opts).slice(0, 2);
    // (each beside the upright of the branch on its left, and the wall on its right; neither runs over either)
    out.forEach((c, i) => {
      expect(c.breaks?.length, `head ${i}`).toBeGreaterThan(0);
      expect(c.x).toBeCloseTo(words[i].x, 9);
      expect(c.y - halves(c).halfH).toBeCloseTo([first, second][i].line.y + ARROW_CLEAR * em, 6);
    });
    expect(c0(out[0]) - halves(out[0]).halfW).toBeGreaterThan(0);
  });

  it("counts other words, arrows, signs and a frame drawn round it all as beside them", () => {
    const beside: Partial<ArrowWordsPage>[] = [
      { pluses: [{ id: 2, x: 3 * L, y: em }] as ArrowWordsPage["pluses"] },
      { arrows: [arrow, { id: 2, x: 3 * L, y: 0, angle: Math.PI / 2, length: 9 * L }] },
      { cycles: [{ x: 6 * L, y: 0, r: 3 * L }] },
      { pictures: [{ x: 5 * L, y: 0, w: 4 * L, h: 9 * L }] },
      { texts: [{ id: 2, name: "note", text: "stirred overnight", at: { x: 3 * L, y: 2 * L } }] },
    ];
    for (const b of beside) expect(laid(page([over(LONG)], [], b)).breaks?.length, JSON.stringify(b)).toBeGreaterThan(0);
    const free: Caption = { id: 8, text: "3a", x: 3 * L, y: em };
    expect(laid(page([over(LONG), free])).breaks?.length).toBeGreaterThan(0);
  });

  it("sets them again as a neighbour goes away or the arrow is made longer, and gives the same words back while nothing changes", () => {
    const captions = [over(LONG)];
    const near = laid(page(captions, [-3 * L, 3 * L]));
    expect(laid(page(captions, [-3 * L, 3 * L]))).toBe(near);
    expect(linesOf(laid(page(captions, [-20 * L, 20 * L]))).length).toBeLessThan(linesOf(near).length);
    expect(laid(page(captions, [-3 * L, 3 * L], { arrows: [{ ...arrow, length: 20 * L }] }))).toBe(captions[0]);
  });

  it("lays words being written as they will lie once kept", () => {
    const c = over(LONG);
    expect(wordsLaidAmong(page([{ ...c, text: "DMP" }], [-3 * L, 3 * L]), c, opts)).toEqual(laid(page([c], [-3 * L, 3 * L])));
  });
});

describe("words over an arrow with nothing under it", () => {
  /** Each line laid, and how far up or down from the arrow it lies, in ems. */
  const lie = (c: Laid) => {
    const p = captionPlaces(c.text, c.x, c.y, em, set, undefined, undefined, undefined, undefined, c.breaks, c.apart);
    return linesOf(c).map((text, i) => ({ text, y: p.lines[i].y / em, mid: (p.lines[i].x0 + p.lines[i].x1) / 2 }));
  };

  it("go on under it, the first half over it with the odd line", () => {
    for (const [text, up, down] of [
      ["Pd(PPh3)4, K2CO3, dioxane, 100 °C", ["Pd(PPh3)4,", "K2CO3,"], ["dioxane,", "100 °C"]],
      ["H2, Pd/C, EtOH, 25 °C, 3 h", ["H2,", "Pd/C,", "EtOH,"], ["25 °C,", "3 h"]],
      ["HNO3, H2SO4", ["HNO3,"], ["H2SO4"]],
    ] as const) {
      const short: Arrow = { ...arrow, length: 2.4 * L };
      const c = laid(page([over(text, 1, short)], [-1.4 * L, 1.4 * L], { arrows: [short] }));
      const lines = lie(c);
      expect([lines.filter((l) => l.y > 0).map((l) => l.text), lines.filter((l) => l.y < 0).map((l) => l.text)], text).toEqual([up, down]);
      expect(c.text).toBe(text);
      lines.forEach((l) => expect(l.mid, l.text).toBeCloseTo(0, 6));
    }
  });

  it("stands as far clear of the arrow under it as over it, a line's height between lines, and its box round both", () => {
    const c = laid(page([over(LONG)], [-3 * L, 3 * L]));
    const lines = lie(c);
    const n = lines.filter((l) => l.y > 0).length;
    expect([n, lines.length - n]).toEqual([3, 3]);
    lines.forEach((l, i) => i && i !== n && expect(lines[i - 1].y - l.y).toBeCloseTo(1.25, 9));
    const [up, low] = c.parts!;
    expect(c.y + up.y0).toBeCloseTo(ARROW_CLEAR * em, 9);
    expect(c.y + low.y1).toBeCloseTo(-ARROW_CLEAR * em, 9);
    const s = halves(c);
    // (what is drawn lies within its box, and its box reaches no further than its parts by more than a letter's drop)
    expect(s.halfH).toBeGreaterThanOrEqual(Math.max(up.y1, -low.y0) - 0.2 * em);
    expect(s.halfH).toBeLessThanOrEqual(Math.max(up.y1, -low.y0) + 0.2 * em);
    expect(s.halfW).toBeCloseTo(Math.max(up.x1, low.x1), 9);
    // (a press on the arrow's line is the arrow's)
    const pressed = pressedIn(c, s, 0.3 * em);
    const on = (x: number, y: number) => pressed.some((b) => x >= c.x + b.x0 && x <= c.x + b.x1 && y >= c.y + b.y0 && y <= c.y + b.y1);
    expect([on(0, 0), on(0, 0.15 * em), on(0, -0.15 * em), on(0, em), on(0, -em)]).toEqual([false, false, false, true, true]);
  });

  it("stays on its side with other words of the arrow under it, on its middle or off it", () => {
    for (const x of [0, 1.5 * L]) {
      const c = laid(page([over(LONG), { ...over("93%", -1, arrow, 9), x }], [-3 * L, 3 * L]));
      expect(c.breaks?.length).toBeGreaterThan(0);
      expect(c.apart).toBeUndefined();
      expect(c.y - halves(c).halfH).toBeCloseTo(ARROW_CLEAR * em, 9);
    }
  });

  it("stays under the arrow where it was put under it", () => {
    const c = laid(page([over(LONG, -1)], [-3 * L, 3 * L]));
    expect(c.breaks?.length).toBeGreaterThan(0);
    expect(c.apart).toBeUndefined();
    expect(c.y + halves(c).halfH).toBeCloseTo(-ARROW_CLEAR * em, 9);
  });

  it("goes by over and under as they are seen, whichever way the arrow points", () => {
    const back: Arrow = { ...arrow, angle: Math.PI };
    expect(laid(page([over(LONG, -1, back)], [-3 * L, 3 * L], { arrows: [back] })).apart).toBeDefined();
    expect(laid(page([over(LONG, 1, back)], [-3 * L, 3 * L], { arrows: [back] })).apart).toBeUndefined();
  });

  it("counts the typed lines, and leaves typed lines that fit where they are", () => {
    const c = laid(page([over("DMP (1.2 equiv), NaHCO3\nCH2Cl2\n0 °C to rt\n2 h")], [-3 * L, 3 * L]));
    expect(lie(c).map((l) => [l.text, l.y > 0])).toEqual([["DMP", true], ["(1.2 equiv),", true], ["NaHCO3", true], ["CH2Cl2", false], ["0 °C to rt", false], ["2 h", false]]);
    const short = [over("Ac2O\nrt")];
    expect(wordsAsLaid(page(short, [-3 * L, 3 * L]), opts)).toBe(short);
  });

  it("has only the words nearest the arrow go on under it", () => {
    const near = over("Pd(PPh3)4, dioxane, 100 °C");
    const far: Caption = { ...over(LONG, 1, arrow, 8), y: near.y + 2 * em };
    const [a, b] = wordsAsLaid(page([near, far], [-2.2 * L, 2.2 * L]), opts) as Laid[];
    expect([a.apart?.over, b.breaks?.length, b.apart]).toEqual([2, expect.any(Number), undefined]);
    // (the ones beyond stand as far from the first's upper part as they were put)
    const top = (c: Laid) => c.y + (c.parts?.[0].y1 ?? halves(c).halfH);
    expect(b.y - halves(b).halfH - top(a)).toBeCloseTo(far.y - halves(far).halfH - top(near), 9);
  });

  it("stays over the arrow where it would lie on something under it", () => {
    const things: Partial<ArrowWordsPage>[] = [
      { model: { ...wall(50, 0, -4 * em, -1.2 * em) } },
      { arrows: [arrow, { id: 2, x: 0, y: -1.2 * em, angle: 0, length: 4 * L }] },
    ];
    const sides = { cycles: [{ x: 6 * L, y: 0, r: 3 * L }] };
    expect(laid(page([over(LONG)], [], sides)).apart).toBeDefined();
    for (const t of things) {
      const c = laid(page([over(LONG)], [], { ...sides, ...t }));
      expect([c.breaks!.length > 0, c.apart], JSON.stringify(t)).toEqual([true, undefined]);
    }
    const free: Caption = { id: 8, text: "3a", x: 0, y: -1.5 * em };
    expect(laid(page([over(LONG), free], [], sides)).apart).toBeUndefined();
  });

  it("stays over a branch's line where it would stand right against the branch under it", () => {
    const wide = halves({ id: 1, text: "MeOH", x: 0, y: 0 }).halfW;
    // (the line to the head at the point as long as "MeOH" and a tenth of an em either side of it, the branch going down where it begins)
    const length = 4 * (wide + 0.1 * em);
    const split: Arrow = { ...arrow, length, branches: [{ leaves: 0.5, corners: [{ along: 0.5, across: -5 * L }], to: { along: 1, across: -5 * L } }] };
    const line = headLines(split)[1].line;
    expect(line.length).toBeCloseTo(length / 2, 9);
    const words = over("NaBH4, MeOH", 1, { ...arrow, ...line });
    const right = [line.x + line.length / 2 + 0.6 * em];
    const c = laid(page([words], right, { arrows: [split] }));
    expect([linesOf(c), c.apart]).toEqual([["NaBH4,", "MeOH"], undefined]);
    // (an arrow of that length with no branch: under it)
    expect(laid(page([words], right, { arrows: [{ ...arrow, ...line }] })).apart).toBeDefined();
  });

  it("stands clear of a slanting arrow on both sides, each half by the arrow's middle", () => {
    const slant: Arrow = { ...arrow, angle: Math.PI / 6 };
    const c = laid(page([over(LONG, 1, slant)], [-6 * L, 3 * L], { arrows: [slant] }));
    expect(c.apart).toBeDefined();
    const [sin, cos] = [Math.sin(slant.angle), Math.cos(slant.angle)];
    c.parts!.forEach((b, i) => {
      const [x, y, w, h] = [c.x + (b.x0 + b.x1) / 2, c.y + (b.y0 + b.y1) / 2, (b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2];
      const side = i ? -1 : 1;
      expect(side * (-x * sin + y * cos) - sin * w - cos * h, `part ${i}`).toBeCloseTo(ARROW_CLEAR * em, 9);
      expect(x * cos + y * sin, `part ${i}`).toBeCloseTo(0, 9);
    });
    // (each line is drawn about its own part's middle)
    const lines = lie(c);
    lines.forEach((l, i) => expect(l.mid).toBeCloseTo(c.x + (c.parts![i < c.apart!.over ? 0 : 1].x0 + c.parts![i < c.apart!.over ? 0 : 1].x1) / 2, 6));
  });
});

describe("an arrow as long as its words", () => {
  const past = 2 * ARROW_PAST_WORDS * em;
  const wide = (text: string) => 2 * wordsSet({ text, x: 0, y: 0 }, opts, set).halfW;
  const drawn = (p: ArrowWordsPage) => arrowsAsLaid(p, opts)[0];
  const long = (p: ArrowWordsPage) => drawn(p).length;
  const NITRATION = "HNO3, H2SO4";
  const short: Arrow = { ...arrow, length: (8 / 3) * L };
  const by = (captions: Caption[], xs: number[] = [], a: Arrow = short, more: Partial<ArrowWordsPage> = {}) => page(captions, xs, { arrows: [a], ...more });
  const on = (text: string, side = 1, a: Arrow = short, id = 7) => over(text, side, a, id);

  it("keeps the length it was made for no words, for short words, and for words that just fit", () => {
    expect(arrowsAsLaid(by([]), opts)[0]).toBe(short);
    expect(drawn(by([on("rt")]))).toBe(short);
    const fits = { ...short, length: wide(NITRATION) + past };
    expect(drawn(by([on(NITRATION, 1, fits)], [], fits))).toBe(fits);
  });

  it("is drawn past usual conditions by as much at either end, about its middle, the words on one line", () => {
    const p = by([on(NITRATION)], [-6 * L, 6 * L]);
    expect(long(p)).toBeCloseTo(wide(NITRATION) + past, 9);
    expect(drawn(p)).toMatchObject({ x: 0, y: 0, angle: 0 });
    expect(laid(p)).toBe(p.captions![0]);
    expect(p.arrows[0].length).toBe(short.length);
  });

  it("goes by the longer of the words over it and under it", () => {
    expect(long(by([on("rt"), on(NITRATION, -1, short, 8)]))).toBeCloseTo(wide(NITRATION) + past, 9);
    expect(long(by([on("NaBH4, MeOH, 0 °C"), on("93%", -1, short, 8)]))).toBeCloseTo(wide("NaBH4, MeOH, 0 °C") + past, 9);
  });

  it("goes by the longest of the lines typed", () => {
    expect(long(by([on("rt\nNaBH4, MeOH\n2 h")]))).toBeCloseTo(wide("NaBH4, MeOH") + past, 9);
  });

  it("ends a bond's length from what stands beside it, nearer the one side or the other alike", () => {
    expect(long(by([on(NITRATION)], [-3.2 * L, 3.2 * L]))).toBeCloseTo(2 * 2.2 * L, 6);
    expect(long(by([on(NITRATION)], [-3.2 * L]))).toBeCloseTo(2 * 2.2 * L, 6);
    expect(long(by([on(NITRATION)], [-9 * L, 3.2 * L]))).toBeCloseTo(2 * 2.2 * L, 6);
  });

  it("sets words in lines no wider than the arrow where they do not fit it at that length", () => {
    const p = by([on(NITRATION)], [-2.9 * L, 2.9 * L]);
    expect(linesOf(laid(p))).toEqual(["HNO3,", "H2SO4"]);
    expect(long(p)).toBeCloseTo(wide("H2SO4") + past, 9);
    const q = by([on(LONG)], [-4 * L, 4 * L]);
    expect(long(q)).toBeLessThanOrEqual(6 * L + 1e-6);
    for (const line of linesOf(laid(q))) expect(wide(line)).toBeLessThanOrEqual(long(q));
  });

  it("keeps the length it was made between neighbours a bond off, or nearer", () => {
    for (const x of [2.3, 1.5]) expect(drawn(by([on(NITRATION)], [-x * L, x * L]))).toBe(short);
  });

  it("is drawn out as far as its room for a word that cannot be broken", () => {
    const word = "bis(trimethylsilyl)amide";
    expect(long(by([on(word)]))).toBeCloseTo(Math.min(wide(word) + past, ARROW_MOST * em), 9);
    expect(long(by([on(word)], [-3.5 * L, 3.5 * L]))).toBeCloseTo(5 * L, 6);
  });

  it("is drawn out to twelve ems at the most with nothing beside it, and no longer arrow is made shorter", () => {
    const words = "DMP (1.2 equiv), NaHCO3, CH2Cl2";
    expect(wide(words)).toBeGreaterThan(ARROW_MOST * em);
    const p = by([on(words)]);
    expect(linesOf(laid(p))).toEqual(["DMP (1.2 equiv), NaHCO3,", "CH2Cl2"]);
    expect(long(p)).toBeCloseTo(ARROW_MOST * em, 9);
    const far = { ...arrow, length: 14 * em };
    expect(drawn(by([on(LONG, 1, far)], [], far))).toBe(far);
    expect(linesOf(laid(by([on(LONG, 1, far)], [], far))).length).toBe(2);
  });

  it("leaves no word of a step alone on a line where the one before it can come over, the arrow as long as the longest line then is", () => {
    const text = "1) KMnO4, NaOH, H2O, reflux; 2) aq. HCl";
    for (const preset of ["acs1996", "nature"]) {
      const o = editorLayoutOptions(styleOf({ preset, changes: {} } as Parameters<typeof styleOf>[0]));
      const s = labelSetOf(o);
      const made: Arrow = { ...arrow, length: 2.5 * L };
      const c: Caption = { id: 7, text, x: 0, y: (ARROW_CLEAR + 0.5) * o.fontPx, arrow: 1 };
      const p = { ...page([c]), arrows: [made] };
      const [now] = wordsAsLaid(p, o);
      // (twelve ems hold "1) KMnO4, NaOH, H2O," and not the whole step)
      expect(captionLines(text, o.fontPx, s, undefined, now.breaks)).toEqual(["1) KMnO4, NaOH,", "H2O, reflux;", "2) aq. HCl"]);
      expect(now.apart?.over).toBe(2);
      const widest = 2 * wordsSet({ text: "1) KMnO4, NaOH,", x: 0, y: 0 }, o, s).halfW;
      const drawn = arrowsAsLaid(p, o)[0];
      expect(drawn.length).toBeCloseTo(widest + 2 * ARROW_PAST_WORDS * o.fontPx, 2);
      expect(drawn.length).toBeLessThan(ARROW_MOST * o.fontPx);
    }
  });

  it("does not come near a structure over it or under it either", () => {
    // (a bond that ends a little over the arrow's line: past it, the arrow would run under it)
    const model = wall(10, 3 * L, 0.5 * L, 20 * em);
    const end = long(by([on(NITRATION, -1)], [], short, { model })) / 2;
    expect(Math.hypot(3 * L - end, 0.5 * L)).toBeCloseTo(L, 6);
    // (a bond's length over it, it is in no one's way)
    expect(long(by([on(NITRATION, -1)], [], short, { model: wall(10, 2.6 * L, 1.01 * L, 20 * em) }))).toBeCloseTo(wide(NITRATION) + past, 9);
  });

  it("goes along something that was already near it as it was made, but no nearer to it", () => {
    const note = { id: 9, text: "Scheme of three steps", x: 0, y: 1.3 * em } as Caption;
    expect(long(by([on(NITRATION, -1), note]))).toBeCloseTo(wide(NITRATION) + past, 9);
  });

  it("stands clear of signs, other arrows as they are drawn, their words, shapes and molecules in 3D", () => {
    const x = 3.5 * L;
    const free = wide(NITRATION) + past;
    expect(long(by([on(NITRATION)], [], short, { pluses: [{ id: 1, x, y: 0 }] }))).toBeCloseTo(2 * (x - em / 2 - L), 6);
    expect(long(by([on(NITRATION)], [], short, { shapes: [{ id: 1, kind: "rect", x1: x, y1: -L, x2: x + L, y2: L }] as never }))).toBeLessThan(free - 0.1);
    const atoms = [{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 1.5, y: 0, z: 0 }];
    expect(long(by([on(NITRATION)], [], short, { molecules3d: [{ at: { x: x + 0.4 * L, y: 0 }, atoms }] as never }))).toBeLessThan(free - 0.1);
    // (two arrows in a line, each with words: they never meet)
    const next = { ...short, id: 2, x: 5.4 * L };
    const p = by([on(NITRATION), { ...over(NITRATION, 1, next, 8), arrow: 2 }], [], short, { arrows: [short, next] });
    const [a, b] = arrowsAsLaid(p, opts);
    expect(a.length).toBeGreaterThan(short.length);
    expect(b.x - b.length / 2 - (a.x + a.length / 2)).toBeGreaterThanOrEqual(L - 1e-6);
  });

  it("is drawn alike whichever way it points, and as an equilibrium", () => {
    const back = { ...short, angle: Math.PI };
    expect(long(by([on(NITRATION, -1, back)], [-3.2 * L, 3.2 * L], back))).toBeCloseTo(4.4 * L, 6);
    const both = { ...short, kind: "equilibrium" } as Arrow;
    expect(drawn(by([on(NITRATION, 1, both)], [], both))).toMatchObject({ kind: "equilibrium", length: expect.closeTo(wide(NITRATION) + past, 9) });
  });

  it("covers its words along a slanting line, and beside an upright one", () => {
    const s = wordsSet({ text: NITRATION, x: 0, y: 0 }, opts, set);
    const slant = { ...short, angle: Math.PI / 6 };
    expect(long(by([on(NITRATION, 1, slant)], [], slant))).toBeCloseTo(2 * (Math.cos(Math.PI / 6) * s.halfW + Math.sin(Math.PI / 6) * s.halfH) + past, 9);
    const up = { ...short, angle: Math.PI / 2 };
    expect(drawn(by([on(NITRATION, 1, up)], [], up))).toBe(up);
    const tall = "NaH\nTHF\n0 °C\n2 h\nthen MeI";
    expect(long(by([on(tall, 1, up)], [], up))).toBeCloseTo(2 * wordsSet({ text: tall, x: 0, y: 0 }, opts, set).halfH + past, 9);
  });

  it("counts words a little off its middle by where they end, and none off its middle part", () => {
    const off = { ...on(NITRATION), x: 0.3 * L };
    expect(long(by([off]))).toBeCloseTo(wide(NITRATION) + 0.6 * L + past, 9);
    expect(drawn(by([{ ...off, x: 0.5 * L }]))).toBe(short);
    // (in the middle they would fit; there they would stand out over its end)
    expect(laid(by([on(NITRATION)], [-3.2 * L, 3.2 * L])).breaks).toBeUndefined();
    expect(laid(by([{ ...off, x: 0.2 * L }], [-3.2 * L, 3.2 * L])).breaks).toHaveLength(1);
  });

  /** An arrow bent at its middle, up by `up` bonds and down again, its two arms as long. */
  const bent = (up: number) => ({ ...arrow, corners: [{ along: 0.5, across: up * L }] }) as Arrow;
  /** Words put over (or, -1, under) the stretch of an arrow that turns which its words go by, half an em clear of it. */
  const besideArm = (text: string, a: Arrow, side = 1): Caption => {
    const c = over(text, 1, wordsLine(a) as Arrow);
    const l = wordsLine(a);
    const up = Math.cos(l.angle) >= 0 ? side : -side;
    return up === 1 ? c : { ...c, x: 2 * l.x - c.x, y: 2 * l.y - c.y };
  };
  /** The least room between a caption's words as they are laid and the arrow's own line. */
  const clearOf = (c: Laid, a: Arrow) => {
    const s = halves(c);
    const pts = arrowLines(a).line;
    let least = Infinity;
    for (let i = 1; i < pts.length; i++)
      for (let t = 0; t <= 200; t++) {
        const [x, y] = [pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * t) / 200, pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * t) / 200];
        least = Math.min(least, Math.hypot(Math.max(0, Math.abs(x - c.x) - s.halfW), Math.max(0, Math.abs(y - c.y) - s.halfH)));
      }
    return least;
  };

  it("leaves a bent arrow as it was bent, its corner in the middle, whatever its words' length", () => {
    for (const text of ["THF", "PCC, CH2Cl2", "NaBH4, MeOH, 0 \u00b0C", LONG]) {
      const a = bent(1.4);
      const p = by([besideArm(text, a)], [], a);
      expect(drawn(p)).toBe(a);
    }
    const twice = { ...arrow, corners: [{ along: 0, across: 1.5 * L }, { along: 0.75, across: 1.5 * L }] } as Arrow;
    expect(drawn(by([besideArm("NaBH4, MeOH, 0 \u00b0C", twice)], [], twice))).toBe(twice);
  });

  it("keeps words written as one line on one line beside a bent arrow's arm, clear of the arrow, past the arm's ends where nothing is there", () => {
    const a = bent(1.4);
    const words = besideArm("PCC, CH2Cl2", a);
    // (longer than the arm is wide)
    expect(wide("PCC, CH2Cl2")).toBeGreaterThan(Math.abs(Math.cos(wordsLine(a).angle)) * wordsLine(a).length);
    const c = laid(by([words], [], a));
    expect(c).toBe(words);
    expect(clearOf(c, a)).toBeGreaterThan(0.4 * em);
  });

  it("lays words too long for one line beside the arm in lines, all of them on their side of it, none under it", () => {
    const a = bent(1.4);
    const c = laid(by([besideArm(LONG, a)], [], a));
    expect(linesOf(c)).toEqual(["DMP (1.2 equiv), NaHCO3,", "CH2Cl2, 0 \u00b0C to rt, 2 h"]);
    expect([c.apart, c.parts]).toEqual([undefined, undefined]);
    expect(clearOf(c, a)).toBeGreaterThan(0.4 * em);
  });

  it("lays them in lines where the arrow's other arm, or what stands beside it, takes the room", () => {
    // (over the top of an arrow that goes up, across and down again they stand free; under it, between its legs, they do not)
    const legs = { ...arrow, corners: [{ along: 0, across: 3 * L }, { along: 1, across: 3 * L }] } as Arrow;
    const text = "NaBH4, MeOH, 0 \u00b0C";
    expect(wide(text)).toBeGreaterThan(legs.length);
    const free = besideArm(text, legs);
    expect(laid(by([free], [], legs))).toBe(free);
    const between = laid(by([besideArm(text, legs, -1)], [], legs));
    // (half an em clear of either leg, no two of them have room on one line)
    expect(wide("MeOH, 0 \u00b0C")).toBeGreaterThan(legs.length - 2 * ARROW_CLEAR * em);
    expect(linesOf(between)).toEqual(["NaBH4,", "MeOH,", "0 \u00b0C"]);
    expect(clearOf(between, legs)).toBeGreaterThan(0.4 * em);
    expect(drawn(by([free, { ...besideArm(text, legs, -1), id: 8 }], [], legs))).toBe(legs);
    // (a bond standing beside the bent arrow's words, nearer than they reach)
    const a = bent(1.4);
    const words = besideArm("PCC, CH2Cl2", a);
    const c = laid(by([words], [words.x + wide("PCC, CH2Cl2") / 2 - 0.2 * em], a));
    expect(linesOf(c)).toEqual(["PCC,", "CH2Cl2"]);
    expect(c.apart).toBeUndefined();
  });

  it("stands clear of the words over another arrow, and stays within a cycle it was made in", () => {
    const other = { ...short, id: 2, x: 3.5 * L, y: 40 * L };
    const its = { id: 8, text: "rt", x: 3.6 * L, y: 0, arrow: 2 } as Caption;
    const p = by([on(NITRATION), its], [], short, { arrows: [short, other] });
    expect(long(p) / 2).toBeCloseTo(3.6 * L - wide("rt") / 2 - L, 6);
    expect(long(by([on(NITRATION)], [], short, { cycles: [{ x: 0, y: 0, r: 2.4 * L }] }))).toBeLessThan(4.8 * L);
  });

  it("draws a branched arrow out for the words of a head, short of what stands past its point", () => {
    const branched = { ...arrow, branches: [{ leaves: 0.3, corners: [{ along: 0.3, across: -4 * L }], to: { along: 1, across: -4 * L } }] } as Arrow;
    const [, , low] = headLines(branched).map((l) => l.line);
    const s = wordsSet({ text: "NaBH4, MeOH, 0 °C", x: 0, y: 0 }, opts, set);
    const words = { id: 7, text: "NaBH4, MeOH, 0 °C", x: low.x, y: low.y - ARROW_CLEAR * em - s.halfH, arrow: 1 } as Caption;
    const point = (xs: number[]) => Math.max(...arrowLines(drawn(by([words], xs, branched))).branches[0].map((p) => p.x));
    expect(point([])).toBeGreaterThan(low.x + s.halfW);
    expect(point([4 * L])).toBeLessThanOrEqual(3 * L + 1e-6);
  });

  it("has words put down by any part of it as it is seen, over its middle, and none past its ends", () => {
    const p = by([on(NITRATION)], []);
    const [rt, reach] = [wordsSet({ text: "rt", x: 0, y: 0 }, opts, set), long(p) / 2];
    const put = (x: number, page = p) => captionPlace({ x, y: -em }, { w: rt.halfW, h: rt.halfH }, page.arrows, em, [], seenArrow(page, opts));
    // (past its end as it was made, within it as it is drawn)
    const x = (short.length / 2 + reach) / 2;
    expect([short.length / 2 < x, x < reach]).toEqual([true, true]);
    expect(put(x)).toEqual({ x: 0, y: -(ARROW_CLEAR * em + rt.halfH), arrow: 1 });
    expect(put(-x).arrow).toBe(1);
    expect(put(reach + 0.1 * em)).toEqual({ x: reach + 0.1 * em, y: -em });
    // (with no words it is seen as it was made)
    expect(put(x, by([], [])).arrow).toBeUndefined();
  });

  it("has words put down by a head's own line as it is drawn out, over that line as it was made", () => {
    const branched = { ...arrow, branches: [{ leaves: 0.3, corners: [{ along: 0.3, across: -4 * L }], to: { along: 1, across: -4 * L } }] } as Arrow;
    const [, , low] = headLines(branched).map((l) => l.line);
    const [s, rt] = [NITRATION, "rt"].map((text) => wordsSet({ text, x: 0, y: 0 }, opts, set));
    const p = by([{ id: 7, text: NITRATION, x: low.x, y: low.y - ARROW_CLEAR * em - s.halfH, arrow: 1 } as Caption], [], branched);
    const [, , seen] = headLines(drawn(p)).map((l) => l.line);
    const end = (l: { x: number; length: number }) => l.x + l.length / 2;
    expect(end(seen)).toBeGreaterThan(end(low) + 0.2 * em);
    const at = { x: (end(seen) + end(low)) / 2, y: low.y + em };
    const put = captionPlace(at, { w: rt.halfW, h: rt.halfH }, p.arrows, em, [], seenArrow(p, opts));
    expect(put).toEqual({ x: low.x, y: low.y + ARROW_CLEAR * em + rt.halfH, arrow: 1 });
  });

  it("gives the same arrow while nothing by it changes, and is as it was made once its words go", () => {
    const captions = [on(NITRATION)];
    const far = by(captions, [-9 * L, 9 * L]);
    expect(drawn(by(captions, [-9.5 * L, 9 * L]))).toBe(drawn(far));
    expect(drawn(by([], [-9 * L, 9 * L]))).toBe(short);
  });
});

describe("words of a size of their own over an arrow", () => {
  /** The page `p` made `k` times as large, its words' size with it. */
  const larger = (p: ArrowWordsPage, k: number): ArrowWordsPage => ({
    ...p,
    model: { ...p.model, atoms: p.model.atoms.map((a) => ({ ...a, x: a.x * k, y: a.y * k })) },
    arrows: p.arrows.map((a) => ({ ...a, x: a.x * k, y: a.y * k, length: a.length * k, ...acrossBy(a, k) })),
    captions: p.captions!.map((c) => ({ ...c, x: c.x * k, y: c.y * k, size: (em / opts.pointPx!) * k })),
  });
  const bent = { ...arrow, corners: [{ along: 0.5, across: 4 * L }] } as Arrow;
  const branched = { ...arrow, length: 6 * L, branches: [{ leaves: 0.5, corners: [{ along: 0.5, across: -5 * L }], to: { along: 1, across: -5 * L } }] } as Arrow;
  for (const [name, a, words] of [
    ["one line", arrow, [over("Pd(PPh3)4, KF, rt")]],
    ["lines over it and under it", arrow, [over(LONG)]],
    ["lines over it, a yield under it", arrow, withYield(over(LONG))],
    ["an arm of an arrow that turns", bent, [over(LONG, 1, bent)]],
    ["a head of an arrow with two", branched, headLines(branched).map(({ line }, i) => over(LONG, 1, { ...branched, ...line }, 7 + i))],
    ["the outer side of a head of an arrow with two", branched, [over(LONG, -1, { ...branched, ...headLines(branched).slice(-1)[0].line })]],
  ] as const)
    it(`${name}: have it as long for them, and lie by it, as words of the labels' size do - half as large and twice`, () => {
      const p = page([...words], [], { arrows: [a] });
      const at = (q: ArrowWordsPage, k: number) => ({
        line: [arrowLines(arrowsAsLaid(q, opts)[0])].flatMap((l) => [l.line, ...l.branches]).map((l) => l.map((o) => [o.x / k, o.y / k])),
        words: wordsAsLaid(q, opts).map((c) => [c.x / k, c.y / k]),
        breaks: wordsAsLaid(q, opts).map((c) => [c.breaks, c.apart?.over]),
      });
      const was = at(p, 1);
      if (name !== "one line") expect(was.breaks[0][0]).toBeDefined();
      for (const k of [0.5, 2]) {
        const now = at(larger(p, k), k);
        expect(now.breaks).toEqual(was.breaks);
        now.line.flat(2).forEach((v, i) => expect(v).toBeCloseTo(was.line.flat(2)[i], 6));
        now.words.flat().forEach((v, i) => expect(v).toBeCloseTo(was.words.flat()[i], 6));
      }
    });
});
