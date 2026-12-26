import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { headLines } from "../../../../lib/chem/arrowBranches";
import { ARROW_CLEAR, captionLines, captionPlaces, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Arrow, Atom, Caption } from "../store/types";
import { pressedIn, wordsAsLaid, wordsLaidAmong, type ArrowWordsPage, type Laid } from "./arrowWords";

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

  it("leaves long words on one line where nothing stands beside them", () => {
    const captions = [over(LONG)];
    expect(wordsAsLaid(page(captions), opts)).toBe(captions);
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
    const low = wall(10, 3 * L, -20 * em, 0);
    expect(laid(page([over(LONG)], [], { model: low })).breaks).toBeUndefined();
    expect(linesOf(laid(page([over(LONG, -1)], [], { model: low }))).length).toBeGreaterThan(1);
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
    expect(laid(page(captions, [-20 * L, 20 * L]))).toBe(captions[0]);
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
    expect([n, lines.length - n]).toEqual([2, 1]);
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
    expect(lie(c).map((l) => [l.text, l.y > 0])).toEqual([["DMP (1.2 equiv),", true], ["NaHCO3", true], ["CH2Cl2", true], ["0 °C to rt", false], ["2 h", false]]);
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
