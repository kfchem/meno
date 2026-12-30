/** Numbers and letters of a figure that are no compound's number, or no part of a structure read, though they look it (docs/PDF.md, *A compound's number*). Every figure here is made up. */
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigurePath } from "../../../../lib/figure/drawn";
import { GROUP_IN_RING } from "../../../../lib/figure/read";
import { letterAt } from "../../../../testing/drawnFigure";
import { figureFrom } from "./figures";
import { compoundLabelsOf, type PageMarks, type PageStructure, type PageWord } from "./pageStructures";
import { captionOf, labelText } from "./compoundWords";

const NONE: PageMarks = { segments: [], points: [], boxes: [] };
const BOND = 14.4;
/** A zigzag of `n` atoms from `x`, 300 down the page, as a figure gives one. */
function chain(key: string, x: number, n = 5): PageStructure {
  const atoms = Array.from({ length: n }, (_, i) => ({ x: x + (i * BOND * Math.sqrt(3)) / 2, y: 300 + (i % 2) * BOND * 0.5 }));
  return { key, bonds: atoms.slice(1).map((a, i) => [atoms[i], a]), atoms, labels: [], box: [x, 300, atoms[n - 1].x, 300 + BOND * 0.5], ends: [atoms[0], atoms[n - 1]], reach: BOND / 3, read: { model: {} as never } };
}
const at = (text: string, x: number, y: number, more: Partial<PageWord> = {}, h = 8): PageWord => ({ text, box: [x, y, x + 4.5 * text.length, y + h], ...more });
const numbers = (structures: PageStructure[], words: PageWord[]) => compoundLabelsOf(structures, words, NONE).map((l) => `${l.label} ${l.key}`);
const a = chain("a", 100);
const [middle, foot] = [(a.box[0] + a.box[2]) / 2, a.box[3]];
/** A line of words centred under the first chain. */
const under = (text: string, more: Partial<PageWord> = {}, down = 8) => at(text, middle - 2.25 * text.length, foot + down, more);
const bold = (from: number, to: number) => ({ marks: [{ from, to, bold: true }] });

describe("what is no compound's number", () => {
  it("a piece of a name set in another weight: a ligand's L4, 24l's 24, 1-dodecanethiol's 1", () => {
    expect(numbers([a], [under("L4", bold(1, 2))])).toEqual([]);
    expect(numbers([a], [at("L", middle - 5, foot + 8, { bold: false }), at("4", middle - 0.3, foot + 8, { bold: true })])).toEqual([]);
    expect(numbers([a], [under("L 4, 80%")])).toEqual([]);
    expect(numbers([a], [at("24", middle - 6, foot + 8, { bold: true }), at("l", middle + 3.2, foot + 8, { bold: false })])).toEqual([]);
    expect(numbers([a], [under("1-dodecanethiol", bold(0, 1))])).toEqual([]);
    expect(numbers([a], [at("1", middle - 5, foot + 8), at("-dodecanethiol", middle - 0.4, foot + 8)])).toEqual([]);
    // (a number whole, its letter with it; a number and its yield; a method's letter)
    expect(numbers([a], [under("24l")])).toEqual(["24l a"]);
    expect(numbers([a], [under("24, 80%", bold(0, 2))])).toEqual(["24 a"]);
    expect(numbers([a], [under("B 12, 80%")])).toEqual(["12 a"]);
  });

  it("an amount or an ordinal set with no space, in a figure and in the text", () => {
    expect(["5ml", "10mg", "3eq", "2nd", "20nm"].map(labelText)).toEqual([null, null, null, null, null]);
    expect(["2h", "5a", "3aa", "12"].map(labelText)).toEqual(["2h", "5a", "3aa", "12"]);
    expect(numbers([a], [under("5 ml")])).toEqual([]);
  });

  it("a plain 2h, as often hours as a compound: the compound's where the figure names another of its family, says its R or sets it bold", () => {
    for (const t of ["2h", "(2h)", "2h, 85%", "12h", "heated at reflux\n2h"]) expect(numbers([a], [under(t)]), t).toEqual([]);
    expect(numbers([a], [under("2h"), under("9", {}, 14)])).toEqual(["9 a"]);
    expect(numbers([a], [under("2h"), at("4a", 400, 300)])).toEqual([]);
    const b = chain("b", 300);
    expect(numbers([a, b], [under("2h"), at("2a", (b.box[0] + b.box[2]) / 2 - 4, foot + 8)])).toEqual(["2h a", "2a b"]);
    expect(numbers([a], [under("2h"), at("2a, R = Me; 2b, R = Et", 400, 300)])).toEqual(["2h a"]);
    expect(numbers([a], [under("2h", { bold: true })])).toEqual(["2h a"]);
    expect(numbers([a], [under("2h, 85%", bold(0, 2))])).toEqual(["2h a"]);
    expect(numbers([a], [under("2h, R = Cl")])).toEqual(["2h a"]);
    // (another letter's is none of this)
    expect(numbers([a], [under("2g")])).toEqual(["2g a"]);
  });

  it("a table's rows, 1 on, each with its entries beside it - but the numbers of a drawing's R groups are", () => {
    const rows = (cells: (k: number) => string[], more: Partial<PageWord> = {}) => [1, 2, 3].flatMap((k) => [at(String(k), middle - 5, foot + 8 + 11 * (k - 1), more), ...cells(k).map((c, i) => at(c, middle + 20 + 40 * i, foot + 8 + 11 * (k - 1)))]);
    expect(numbers([a], rows((k) => ["THF", String(20 + 7 * k)]))).toEqual([]);
    expect(numbers([a], rows(() => ["R = Me", "80%"])).length).toBeGreaterThan(0);
    expect(numbers([a], rows((k) => ["THF", String(20 + 7 * k)], { bold: true })).length).toBeGreaterThan(0);
  });
});

describe("a number that is not the structure's it lies by", () => {
  it("a title's, that says what is made: the structure under it is not what the number names", () => {
    for (const t of ["Synthesis of X (6)", "Total synthesis of colchinol (6)", "Formation of lactam (6)", "Conversion to amine (6)"]) expect(captionOf(t)).toBeNull();
    expect(numbers([a], [at("Synthesis of X (6)", middle - 72, a.box[1] - 12)])).toEqual([]);
    expect(numbers([a], [at("Synthesis of X (6)", middle - 72, a.box[1] - 12), under("9")])).toEqual(["9 a"]);
    // (a name and its number, over or under)
    expect(captionOf("alkaloid (12)")?.label).toBe("12");
    expect(captionOf("synthetic lactam (12)")?.label).toBe("12");
  });

  it("the number by a piece read apart from its structure is the whole's, or nobody's", () => {
    const whole = chain("whole", a.box[2] + BOND, 12);
    expect(numbers([a, whole], [under("7")])).toEqual([]);
    expect(numbers([a, whole], [at("7", (a.box[0] + whole.box[2]) / 2 - 2, foot + 8)])).toEqual(["7 whole"]);
    // (two compounds side by side, two bonds apart, or as large as each other)
    expect(numbers([a, chain("b", a.box[2] + 2 * BOND, 12)], [under("7")])).toEqual(["7 a"]);
    expect(numbers([a, chain("b", a.box[2] + BOND)], [under("7")])).toEqual(["7 a"]);
  });
});

describe("positions and captions", () => {
  it("a row of plain numbers under one structure - a spectrum's positions, its axis - numbers none; one under each of a row of structures does", () => {
    expect(numbers([a], ["1", "2", "3", "4"].map((t, i) => at(t, a.box[0] + 12 * i, foot + 8)))).toEqual([]);
    expect(numbers([a], ["8", "7", "6", "5", "4", "3"].map((t, i) => at(t, a.box[0] - 60 + 24 * i, foot + 20)))).toEqual([]);
    const row = [0, 1, 2].map((i) => chain(`s${i}`, 100 + 100 * i));
    expect(numbers(row, row.map((st, i) => at(String(4 + i), (st.box[0] + st.box[2]) / 2 - 2, foot + 8)))).toEqual(["4 s0", "5 s1", "6 s2"]);
  });

  it("two plain numbers or more inside a structure's box are its positions", () => {
    const tall: PageStructure = { ...a, box: [100, 260, 150, foot] };
    expect(numbers([tall], [at("1", 105, 270), at("2", 135, 280)])).toEqual([]);
    expect(numbers([tall], [at("1", 105, 270), at("2", 135, 280), at("12", 120, foot + 8)])).toEqual(["12 a"]);
  });

  it("one plain number alone, by a structure or inside its box, is a position of it where the figure's other numbers are bold - else its number", () => {
    const b = chain("b", 300);
    const c = chain("c", 500);
    const by = (st: PageStructure, text: string, more: Partial<PageWord> = {}, down = 8) => at(text, (st.box[0] + st.box[2]) / 2 - 2.25 * text.length, st.box[3] + down, more);
    const set = { bold: true };
    expect(numbers([a, b], [by(a, "4"), by(b, "12", set)])).toEqual(["12 b"]);
    // (its own bold number under the position)
    expect(numbers([a, b], [by(a, "4"), by(a, "11", set, 18), by(b, "12", set)])).toEqual(["12 b", "11 a"]);
    const tall: PageStructure = { ...a, box: [100, 260, 150, foot] };
    expect(numbers([tall, b], [at("4", 105, 270), by(b, "12", set)])).toEqual(["12 b"]);
    // (nothing to tell it by: no other number, another plain too, or higher than the structure has atoms; or it says more)
    expect(numbers([a], [by(a, "4")])).toEqual(["4 a"]);
    expect(numbers([a, b], [by(a, "4"), by(b, "12")])).toEqual(["4 a", "12 b"]);
    expect(numbers([a, b, c], [by(a, "4"), by(b, "5"), by(c, "12", set)])).toEqual(["4 a", "5 b", "12 c"]);
    expect(numbers([a, b], [by(a, "14"), by(b, "12", set)])).toEqual(["14 a", "12 b"]);
    expect(numbers([a, b], [by(a, "4, 85%"), by(b, "12", set)])).toEqual(["4 a", "12 b"]);
  });

  it("a bold position on the structure's lines gives it no second number", () => {
    expect(numbers([a], [at("3", 118, 300, { bold: true }), under("12", { bold: true })])).toEqual(["12 a"]);
  });

  it("two captions set closer than a line's height are each their own structure's", () => {
    const b = chain("b", a.box[2] + 22);
    for (const gap of [7, 5, 3]) {
      const edge = (a.box[2] + b.box[0]) / 2;
      const [w1, w2] = [at("10 R = Me", edge - gap / 2 - 40.5, foot + 8), at("11 R = Et", edge + gap / 2, foot + 8)];
      expect(numbers([a, b], [w1, w2])).toEqual(["10 a", "11 b"]);
    }
  });
});

describe("a number in a figure's words by its structure", () => {
  /** Words of several lines, centred under the first chain, each line's own box given as a figure gives it. */
  const lines = (...texts: string[]): PageWord => {
    const boxes = texts.map((t, k): [number, number, number, number] => [middle - 2.25 * t.length, foot + 6 + 10 * k, middle + 2.25 * t.length, foot + 14 + 10 * k]);
    return { text: texts.join("\n"), box: [Math.min(...boxes.map((b) => b[0])), foot + 6, Math.max(...boxes.map((b) => b[2])), foot + 4 + 10 * texts.length], lines: boxes };
  };
  it("is found at the head or the end of a line longer than its structure is wide, set about its middle", () => {
    expect(numbers([a], [under("14: the diol, a white solid, from step 2")])).toEqual(["14 a"]);
    expect(numbers([a], [under("tetraacetylated aminocyclitol (14)")])).toEqual(["14 a"]);
    // (a line that runs on to one side is about something else; a sentence's number)
    expect(numbers([a], [at("14: the diol, a white solid, from step 2", a.box[0] - 120, foot + 8)])).toEqual([]);
    expect(numbers([a], [under("made as the cyclic diamine was before (14)")])).toEqual([]);
  });
  it("is found on a line of its own after a name of up to three lines", () => {
    expect(numbers([a], [lines("protected", "cyclic", "diamine", "14")])).toEqual(["14 a"]);
    expect(numbers([a], [lines("protected", "diamine", "14", "85%")])).toEqual(["14 a"]);
    expect(numbers([a], [lines("heated", "in", "a tube", "for hours", "14")])).toEqual([]);
  });
});

describe("a group's letter over a ring", () => {
  const corners = Array.from({ length: 6 }, (_, i) => ({ x: 200 + BOND * Math.sin((i * Math.PI) / 3), y: 200 - BOND * Math.cos((i * Math.PI) / 3) }));
  const ring = corners.map((p, i): FigurePath => ({ d: [["M", p.x, p.y], ["L", corners[(i + 1) % 6].x, corners[(i + 1) % 6].y]], stroke: "#000000ff", width: 0.6 }) as unknown as FigurePath);
  const said = (letter: string) => {
    const r = figureFrom({ paths: ring, letters: [letterAt(letter, 196.7, 203.4, 10)], pictures: [] } as unknown as FigureDrawn, "a".repeat(64), 0);
    return "none" in r ? [r.none] : [...new Set(r.model.bonds.flatMap((b) => b.unsure?.said ?? []))];
  };
  it("is said on the ring, never left out without a word; a ring's own name is none", () => {
    expect(said("R")).toEqual([GROUP_IN_RING]);
    expect(said("B")).toEqual([]);
  });
});
