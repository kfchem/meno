import { describe, expect, it } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import { figuresOf, type PageObject } from "../../../../lib/pdf/figures";
import { captionRegion, compoundLabelsOf, numbersIn, pageStructuresOf, wordsJoined, type PageMarks, type PageStructure } from "./pageStructures";
import { captionOf, familyOf, labelText, leadingLabel } from "./compoundWords";

type P = { x: number; y: number };
/** cos 30°: a zigzag's step along its length, in bonds. */
const ALONG = Math.sqrt(3) / 2;
type B = [number, number, number, number];
const NONE: PageMarks = { segments: [], points: [], boxes: [] };
/** A structure read, as a figure gives one: a zigzag of bonds 14.4 points long from `x`, `y`, its box round them. */
function zigzag(key: string, x: number, y = 300, read = true): PageStructure {
  const L = 14.4;
  const atoms: P[] = [0, 1, 2, 3, 4].map((i) => ({ x: x + i * L * ALONG, y: y + (i % 2) * L * 0.5 }));
  const bonds = atoms.slice(1).map((a, i): [P, P] => [atoms[i], a]);
  const box: B = [x, y, atoms[4].x, y + L * 0.5];
  return { key, bonds, atoms, labels: [], box, ends: [atoms[0], atoms[4]], reach: L / 3, read: read ? { model: {} as never } : { none: "not read" } };
}
const word = (text: string, x: number, y: number, h = 8): { text: string; box: B } => ({ text, box: [x, y, x + 5 * text.length, y + h] });

describe("a compound's number, as Meno writes it", () => {
  it("is a number, perhaps with letters or primes, in parentheses or not - its parentheses and spaces set aside", () => {
    expect(["12", "3a", "(4b)", "12ab", "7'", "7′", "( 9 )"].map(labelText)).toEqual(["12", "3a", "4b", "12ab", "7'", "7'", "9"]);
    expect(["12 h", "Table", "1.5", "1234", "a", "12abc", "-3", "2+", ""].map(labelText)).toEqual(Array(9).fill(null));
  });

  it("is a Roman numeral of two letters or more, or a number with its enantiomer's, racemate's or rotation's mark (found in review)", () => {
    expect(["IV", "XII", "IIb", "(VI)", "ent-21", "rac-3", "(+)-12", "((+)-12)"].map(labelText)).toEqual(["IV", "XII", "IIb", "VI", "ent-21", "rac-3", "(+)-12", "(+)-12"]);
    // (its mark's sign and dash written as typed, however set: a minus or an en dash, a hyphen)
    expect(["(\u2212)-12", "(\u2013)\u201312", "(-)-12", "(\u00b1)-5", "ent\u201321"].map(labelText)).toEqual(["(-)-12", "(-)-12", "(-)-12", "(\u00b1)-5", "ent-21"]);
    // (a lone I, V or X is an element's or a variable's; nor is a letter alone, a mark alone, a Roman numeral miswritten, or another mark)
    expect(["I", "V", "X", "S", "Sa", "ent-", "(+)-", "IIII", "VV", "(R)-12", "E1", "S1234", "SS3"].map(labelText)).toEqual(Array(13).fill(null));
  });

  it("is a supporting information's number too, S3, S14a, ent-S5 (found in review)", () => {
    expect(["S3", "S14a", "(S7)", "ent-S5"].map(labelText)).toEqual(["S3", "S14a", "S7", "ent-S5"]);
  });

  it("is taken at the head of a line with its yield in those shapes too", () => {
    expect(["ent-21, 80%", "(+)-12, 70%", "IV, 55%"].map(leadingLabel)).toEqual(["ent-21", "(+)-12", "IV"]);
  });
});

describe("the compounds' numbers of a figure", () => {
  const a = zigzag("0:0", 100);
  const b = zigzag("0:1", 200);
  const mid = (s: PageStructure) => (s.box[0] + s.box[2]) / 2;

  it("are the words of a number's shape under, over or beside a structure, within a bond of it, each the nearest structure's", () => {
    const words = [word("1", mid(a) - 2.5, a.box[3] + 6), word("(2a)", mid(b) - 10, b.box[1] - 14), word("3", b.box[2] + 4, b.box[1])];
    expect(compoundLabelsOf([a, b], words, NONE).map((l) => [l.label, l.key])).toEqual([
      ["1", "0:0"],
      ["2a", "0:1"],
      ["3", "0:1"],
    ]);
  });

  it("are none further below than a caption may lie, off to a corner, much shorter than the figure's words, or of a structure not read", () => {
    const far = word("1", mid(a) - 2.5, a.box[3] + 40);
    const corner = word("2", a.box[2] + 6, a.box[3] + 6);
    const sup = word("3", mid(a) - 2.5, a.box[3] + 4, 4);
    expect(compoundLabelsOf([a], [far, corner, sup, word("cat", 0, 0)], NONE)).toEqual([]);
    expect(compoundLabelsOf([zigzag("0:0", 100, 300, false)], [word("1", mid(a) - 2.5, a.box[3] + 6)], NONE)).toEqual([]);
  });

  it("are numbers a little shorter than the figure's words, and of their usual height however tall one word is - a title", () => {
    const usual = [word("Scheme", 0, 0), word("of", 50, 0), word("this", 70, 0)];
    expect(compoundLabelsOf([a], [...usual, word("1", mid(a) - 2.5, a.box[3] + 6, 0.8 * 8)], NONE).map((l) => l.label)).toEqual(["1"]);
    // (a title three times as tall: the numbers still the usual height's)
    const title = word("Synthesis", 0, -60, 24);
    expect(compoundLabelsOf([a], [title, ...usual, word("1", mid(a) - 2.5, a.box[3] + 6)], NONE).map((l) => l.label)).toEqual(["1"]);
  });

  it("are a structure's centred under it as a whole, though its lowest bond lies off to one side, more than a bond from the number", () => {
    // (a hook: across the top, then down the right side - nothing at the foot's middle)
    const L = 14.4;
    const atoms: P[] = [0, 1, 2, 3, 4].map((i) => ({ x: 100 + i * L, y: 300 })).concat([{ x: 100 + 4 * L, y: 300 + L }, { x: 100 + 4 * L, y: 300 + 2 * L }]);
    const hook: PageStructure = { ...zigzag("0:0", 100), atoms, bonds: atoms.slice(1).map((q, i): [P, P] => [atoms[i], q]), box: [100, 300, 100 + 4 * L, 300 + 2 * L] };
    // (its middle under the box's, 8 points below it: two bonds from the nearest bond, the hook's corner)
    const w = word("13", 100 + 2 * L - 5, 300 + 2 * L + 8);
    expect(compoundLabelsOf([hook], [w], NONE).map((l) => l.label)).toEqual(["13"]);
  });

  it("are, where two structures' boxes hold the word alike - a ring within a macrocycle's box - the one whose bonds are nearer", () => {
    const big: PageStructure = { ...zigzag("0:0", 100), box: [60, 260, 260, 360] };
    // (the ring's box reaching under its bonds - a label's, say - the word within it and within the big one's)
    const zz = zigzag("0:1", 140, 300);
    const ring: PageStructure = { ...zz, box: [zz.box[0], zz.box[1], zz.box[2], zz.box[3] + 16] };
    const w = word("7", mid(ring) - 2.5, zz.box[3] + 4);
    expect(compoundLabelsOf([big, ring], [w], NONE).map((l) => l.key)).toEqual(["0:1"]);
    expect(compoundLabelsOf([ring, big], [w], NONE).map((l) => l.key)).toEqual(["0:1"]);
  });

  it("are the nearer box's, though another structure's ink lies nearer than the first's own ink", () => {
    // (A: its box reaching down to 2 points over the word - a label's, say - its bonds ten points off; B: its box, and so its ink, six off)
    const zA = zigzag("0:0", 100, 300);
    const a: PageStructure = { ...zA, box: [zA.box[0], zA.box[1], zA.box[2], zA.box[3] + 8] };
    const w = word("8", mid(a) - 2.5, zA.box[3] + 10);
    const b = zigzag("0:1", w.box[2] + 6, w.box[1]);
    expect(compoundLabelsOf([a, b], [w], NONE).map((l) => l.key)).toEqual(["0:0"]);
    expect(compoundLabelsOf([b, a], [w], NONE).map((l) => l.key)).toEqual(["0:0"]);
  });

  it("are none off a corner even within a bond: more than half a bond beyond the structure's breadth, and beyond its height", () => {
    const corner = word("2", a.box[2] + 6, a.box[3] + 2);
    expect(compoundLabelsOf([a], [corner], NONE)).toEqual([]);
  });

  it("are a structure's by its labels and its lone atom too: a number by OH, and by a lone atom", () => {
    const oh: PageStructure = { ...zigzag("0:0", 100), labels: [[100 + 4 * 14.4 * Math.sqrt(3) / 2 + 2, 296, 100 + 4 * 14.4 * Math.sqrt(3) / 2 + 14, 306]] };
    const beyondOh = word("4", oh.labels[0][2] + 6, 297);
    // (its box made as the bonds alone, the label passing it - the number within a bond of OH, not of the bonds)
    expect(compoundLabelsOf([{ ...oh, box: [oh.box[0], 296, oh.labels[0][2], oh.box[3]] }], [beyondOh], NONE).map((l) => l.label)).toEqual(["4"]);
    // (a lone atom, by its place alone: no bond to it, and no label's box)
    const lone: PageStructure = { key: "0:1", bonds: [], atoms: [{ x: 300, y: 300 }], labels: [], box: [296, 296, 304, 304], ends: [], reach: 14.4 / 3, read: { model: {} as never } };
    expect(compoundLabelsOf([lone], [word("5", 297, 312)], NONE).map((l) => l.key)).toEqual(["0:1"]);
  });

  it("are none where an arrow or a \"+\" lies nearer: a scheme's conditions, a step's number", () => {
    const w = word("2", mid(a) - 2.5, a.box[3] + 8);
    const arrow: PageMarks = { segments: [[{ x: w.box[0] - 10, y: w.box[3] + 1 }, { x: w.box[2] + 10, y: w.box[3] + 1 }]], points: [], boxes: [] };
    expect(compoundLabelsOf([a], [w], arrow)).toEqual([]);
    const plus: PageMarks = { segments: [], points: [{ x: w.box[2] + 1, y: w.box[1] }], boxes: [] };
    expect(compoundLabelsOf([a], [w], plus)).toEqual([]);
    expect(compoundLabelsOf([a], [w], NONE)).toHaveLength(1);
  });

  it("are each a structure's once, set by the drawing and by the page's words alike", () => {
    const w = word("12", mid(a) - 5, a.box[3] + 6);
    expect(compoundLabelsOf([a], [w, { ...w }], NONE)).toHaveLength(1);
  });
});

describe("the compounds' numbers a figure's drawn words set, line by line", () => {
  const box: B = [100, 300, 220, 324];
  const labels = (w: Parameters<typeof numbersIn>[0]) => numbersIn(w).map((n) => [n.label, n.withYield]);

  it("are each line's number heading it - a series under one structure - each in its own line's share of the box", () => {
    const found = numbersIn({ text: "5, n = 1, 64%\n6, n = 3, 71%", box });
    expect(found.map((n) => [n.label, n.withYield])).toEqual([
      ["5", true],
      ["6", true],
    ]);
    expect(found.map((n) => [n.box[1], n.box[3]])).toEqual([
      [300, 312],
      [312, 324],
    ]);
  });

  it("are a number after words, on its own line, with its yield", () => {
    expect(labels({ text: "From the alcohol\n12, 64%", box })).toEqual([["12", true]]);
  });

  it("are the run set bold mid-line, its yield plain after it", () => {
    const text = "R = Me, 14, 41% 2:1 d.r.";
    expect(labels({ text, box, marks: [{ from: 8, to: 10, bold: true }] })).toEqual([["14", true]]);
    // (no bold: no number heads the line, none)
    expect(labels({ text, box })).toEqual([]);
  });

  it("are a line's first bold number only, and none after a \"from\": a product's line names what it was made from too", () => {
    expect(labels({ text: "3 (52% from 8)", box, marks: [{ from: 0, to: 1, bold: true }, { from: 12, to: 13, bold: true }] })).toEqual([["3", false]]);
    expect(labels({ text: "(88% from 4b and 5)", box, marks: [{ from: 10, to: 12, bold: true }, { from: 17, to: 18, bold: true }] })).toEqual([]);
    // (a caption's number - a table's, a scheme's - is none)
    expect(labels({ text: "Table 2. Screening of bases", box, marks: [{ from: 6, to: 7, bold: true }] })).toEqual([]);
    expect(labels({ text: "Scheme 4", box, marks: [{ from: 7, to: 8, bold: true }] })).toEqual([]);
  });

  it("are none in a line all bold, or a word that reads as no number: the line is read as one", () => {
    expect(labels({ text: "Table 2", box, marks: [{ from: 0, to: 7, bold: true }] })).toEqual([]);
    expect(labels({ text: "12", box, marks: [{ from: 0, to: 2, bold: true }] })).toEqual([["12", false]]);
  });

  it("are none in a line set much smaller than the figure's - a formula's subscript left over above a name - by that line's own height", () => {
    const st = zigzag("0:0", 100);
    const mid = (st.box[0] + st.box[2]) / 2;
    const top = st.box[3] + 4;
    const block = {
      text: "2\nAmide (6)",
      box: [mid - 20, top, mid + 20, top + 13] as B,
      marks: [
        { from: 0, to: 1, bold: true },
        { from: 9, to: 10, bold: true },
      ],
      lines: [[mid - 1, top, mid + 1, top + 4] as B, [mid - 20, top + 5, mid + 20, top + 13] as B],
    };
    // (beside the figure's other words, of the usual height)
    const others = [0, 1, 2].map((k) => word("text", 0, 20 * k));
    expect(compoundLabelsOf([st], [block, ...others], NONE).map((l) => l.label)).toEqual(["6"]);
  });

  it("are a structure's two bonds below it, with their yield or bare, and none past two and a half bonds", () => {
    const st = zigzag("0:0", 100);
    const mid = (st.box[0] + st.box[2]) / 2;
    const at = (text: string, dy: number) => ({ text, box: [mid - 10, st.box[3] + dy, mid + 10, st.box[3] + dy + 8] as B });
    // (a bond is 14.4: 25 below is past one bond, short of two)
    expect(compoundLabelsOf([st], [at("7, 83%", 25)], NONE).map((l) => l.label)).toEqual(["7"]);
    expect(compoundLabelsOf([st], [at("7", 25)], NONE).map((l) => l.label)).toEqual(["7"]);
    expect(compoundLabelsOf([st], [at("7, 83%", 30)], NONE).map((l) => l.label)).toEqual(["7"]);
    expect(compoundLabelsOf([st], [at("7", 40)], NONE)).toEqual([]);
    expect(compoundLabelsOf([st], [at("7, 83%", 40)], NONE)).toEqual([]);
    // (an NMR figure's locant over its shift, each line half the figure's usual line: none)
    expect(compoundLabelsOf([st], [at("5\n148.5, CH", 25)], NONE)).toEqual([]);
  });
});

describe("a supporting information's number, and a second compound on a structure's line (found in review)", () => {
  const box: B = [100, 300, 220, 312];
  const labels = (w: Parameters<typeof numbersIn>[0]) => numbersIn(w).map((n) => n.label);
  const bold = (text: string, x: number, y: number) => ({ ...word(text, x, y), bold: true });

  it("is a compound's number set bold - alone, or heading its line with its yield - and none set plain: a page's number, a state's", () => {
    expect(labels({ text: "S3", box, bold: true })).toEqual(["S3"]);
    expect(labels({ text: "S3, 90%", box, marks: [{ from: 0, to: 2, bold: true }] })).toEqual(["S3"]);
    expect(labels({ text: "S14", box })).toEqual([]);
    expect(labels({ text: "S3, 90%", box })).toEqual([]);
    // (a plain number is taken as before)
    expect(labels({ text: "27", box })).toEqual(["27"]);
  });

  it("is a structure's, set bold under it alone", () => {
    const st = zigzag("0:0", 100);
    const mid = (st.box[0] + st.box[2]) / 2;
    expect(compoundLabelsOf([st], [bold("S3", mid - 5, st.box[3] + 6)], NONE).map((l) => l.label)).toEqual(["S3"]);
    expect(compoundLabelsOf([st], [word("S3", mid - 5, st.box[3] + 6)], NONE)).toEqual([]);
  });

  it("is none of the structure's where it follows the structure's own number on its line, each with its yield: another compound's", () => {
    const a = zigzag("0:0", 100);
    const b = zigzag("0:1", 200);
    const y = a.box[3] + 6;
    // (each line under its structure: its number and yield, then the second compound's; each number set bold, its yield plain)
    const entry = (n: string, yld: string, x: number) => ({ ...word(`${n}, ${yld}`, x, y), marks: [{ from: 0, to: n.length, bold: true }] });
    const line = (st: PageStructure, own: string, other: string) => {
      // (a zigzag is some 50 wide: both numbers within its breadth)
      const x = (st.box[0] + st.box[2]) / 2 - 24;
      return [entry(own, "72%", x), entry(other, "90%", x + 26)];
    };
    expect(compoundLabelsOf([a, b], [...line(a, "8", "S3"), ...line(b, "9", "S3")], NONE).map((l) => [l.label, l.key])).toEqual([
      ["8", "0:0"],
      ["9", "0:1"],
    ]);
    // (the same, all plain, a number second: "8, 72%  10, 90%")
    const mid = (a.box[0] + a.box[2]) / 2;
    expect(compoundLabelsOf([a], [word("8, 72%", mid - 24, y), word("10, 90%", mid + 2, y)], NONE).map((l) => l.label)).toEqual(["8"]);
  });

  it("is the next structure's where one reads the word as an atom's label: an S3 by an arrow's tail, read as a sulfur bonded to it", () => {
    const st = zigzag("0:0", 100);
    const mid = (st.box[0] + st.box[2]) / 2;
    const w = bold("S3", mid - 5, st.box[3] + 6);
    // (the reader's: the word a label, the arrow's tail a bond from it)
    const read: PageStructure = { ...zigzag("0:1", mid - 5, st.box[3] + 10), labels: [w.box], box: [w.box[0], w.box[1], w.box[2], w.box[3] + 6] };
    expect(compoundLabelsOf([st, read], [w], NONE).map((l) => [l.label, l.key])).toEqual([["S3", "0:0"]]);
    // (a number all the same; and none where no other structure is near)
    const seven = word("7", mid - 2.5, st.box[3] + 6);
    expect(compoundLabelsOf([st, { ...read, labels: [seven.box] }], [seven], NONE).map((l) => [l.label, l.key])).toEqual([["7", "0:0"]]);
    expect(compoundLabelsOf([read], [w], NONE)).toEqual([]);
    // (one not read holds it: none, as a word nearest a structure not read is)
    expect(compoundLabelsOf([st, { ...read, read: { none: "not read" } }], [w], NONE)).toEqual([]);
  });

  it("is the structure's it is set under, with its yield, though the next row's structure begins a little nearer below it", () => {
    // (a row: the numbers 15 under the zigzag's foot, the next row's top 13 below them)
    const a = zigzag("0:0", 100, 300);
    const b = zigzag("0:1", 90, a.box[3] + 15 + 8 + 13);
    const mid = (a.box[0] + a.box[2]) / 2;
    const yld = word("23, 72%", mid - 5, a.box[3] + 15);
    expect(compoundLabelsOf([a, b], [yld], NONE).map((l) => [l.label, l.key])).toEqual([["23", "0:0"]]);
    // (two such, side by side, each under its own: neither is a second compound's)
    const c = zigzag("0:2", 200, 300);
    const wide: PageStructure = { ...b, box: [90, b.box[1], 260, b.box[3]] };
    const other = word("24, 58%", (c.box[0] + c.box[2]) / 2 - 5, c.box[3] + 15);
    expect(compoundLabelsOf([a, c, wide], [yld, other], NONE).map((l) => [l.label, l.key])).toEqual([
      ["23", "0:0"],
      ["24", "0:2"],
    ]);
    // (a bare number is the nearest structure's, as before: an NMR figure's locant may be set over its atom)
    expect(compoundLabelsOf([a, b], [word("23", mid - 2.5, a.box[3] + 15)], NONE).map((l) => [l.label, l.key])).toEqual([["23", "0:1"]]);
  });

  it("is each line's own, a series set line by line under one structure", () => {
    const st = zigzag("0:0", 100);
    const x = (st.box[0] + st.box[2]) / 2 - 15;
    expect(compoundLabelsOf([st], [word("5, 57%", x, st.box[3] + 4), word("6, 71%", x, st.box[3] + 14)], NONE).map((l) => l.label)).toEqual(["5", "6"]);
  });
});

describe("a formula's subscript beside a structure's label", () => {
  it("is no compound's number - the 2 of an NH2, set small against the label's right side and low - though the same 2 under the structure is", () => {
    const st = zigzag("0:0", 100);
    // (an NH label at the zigzag's last atom, 8 high; its subscript 2 set against it, 6 high - not so small that it is a superscript by
    //  the figure's words - low on it)
    const last = st.atoms[4];
    const label: B = [last.x + 2, last.y - 4, last.x + 12, last.y + 4];
    const withLabel = { ...st, labels: [label], box: [st.box[0], st.box[1], label[2], label[3]] as B };
    const others = [0, 1, 2].map((k) => word("text", 0, 20 * k));
    const sub = { text: "2", box: [label[2] + 0.3, last.y - 1.5, label[2] + 3.3, last.y + 4.5] as B };
    expect(compoundLabelsOf([withLabel], [sub, ...others], NONE)).toEqual([]);
    const mid = (withLabel.box[0] + withLabel.box[2]) / 2;
    const under = word("2", mid - 2.5, withLabel.box[3] + 6);
    expect(compoundLabelsOf([withLabel], [under, ...others], NONE).map((l) => l.label)).toEqual(["2"]);
  });

  it("is none where the label's box holds it - an R2's 2, wide, beginning well left of the box's right side - nor a 1 there", () => {
    const st = zigzag("0:0", 100);
    const last = st.atoms[4];
    // (an R label 10 high whose box takes in its script: its script 4 wide and 6 high - not so small that it is a superscript by the
    //  figure's words - its foot at the label's middle)
    const label: B = [last.x + 2, last.y - 5, last.x + 11, last.y + 5];
    const withLabel = { ...st, labels: [label], box: [st.box[0], st.box[1], label[2], label[3]] as B };
    const others = [0, 1, 2].map((k) => word("text", 0, 20 * k));
    for (const text of ["2", "1"]) {
      const script = { text, box: [label[2] - 4, last.y - 5.5, label[2], last.y + 0.5] as B };
      expect(compoundLabelsOf([withLabel], [script, ...others], NONE)).toEqual([]);
    }
  });
});

describe("a figure's own words on its page", () => {
  it("are joined where a PDF sets each glyph apart on one line, and left out where the drawing holds words there already", () => {
    const glyph = (c: string, x: number, y = 300) => ({ text: c, box: [x, y, x + 5, y + 8] as B });
    expect(wordsJoined([glyph("2", 105), glyph("1", 100), glyph("7", 140)], []).map((w) => w.text)).toEqual(["12", "7"]);
    // (on the next line: apart)
    expect(wordsJoined([glyph("1", 100), glyph("2", 105, 320)], []).map((w) => w.text)).toEqual(["1", "2"]);
    expect(wordsJoined([glyph("1", 100), glyph("2", 105)], [{ text: "12", box: [100, 300, 110, 308] }])).toEqual([]);
  });

  it("join glyphs no more than a fifth of their height apart - 0.15 of it, not 0.3", () => {
    const glyph = (c: string, x: number) => ({ text: c, box: [x, 300, x + 5, 308] as B });
    expect(wordsJoined([glyph("1", 100), glyph("2", 105 + 0.15 * 8)], []).map((w) => w.text)).toEqual(["12"]);
    expect(wordsJoined([glyph("1", 100), glyph("2", 105 + 0.3 * 8)], []).map((w) => w.text)).toEqual(["1", "2"]);
  });

  it("join glyphs on one line - middles 0.2 of their height apart, not 0.5 - the joined box over the raised one's top", () => {
    const glyph = (c: string, x: number, y: number) => ({ text: c, box: [x, y, x + 5, y + 8] as B });
    const raised = wordsJoined([glyph("1", 100, 300), glyph("2", 105, 300 - 0.2 * 8)], []);
    // (the 2 raised a little, as a PDF may set it: one word still, its box over the 2's top)
    expect(raised).toHaveLength(1);
    expect(raised[0].box[1]).toBeCloseTo(300 - 0.2 * 8, 9);
    expect(raised[0].box[3]).toBe(308);
    expect(wordsJoined([glyph("1", 100, 300), glyph("2", 105, 300 + 0.5 * 8)], [])).toHaveLength(2);
  });

  it("are not bridged by a blank glyph, and never take a glyph to the left of the last", () => {
    const glyph = (c: string, x: number, y = 300) => ({ text: c, box: [x, y, x + 5, y + 8] as B });
    expect(wordsJoined([glyph("1", 100), glyph(" ", 105), glyph("2", 110)], []).map((w) => w.text)).toEqual(["1", "2"]);
    // (taken left to right: a glyph set before another, whatever their order on the page, reads first - never "21")
    expect(wordsJoined([glyph("2", 105, 299.5), glyph("1", 100, 300)], []).map((w) => w.text)).toEqual(["12"]);
    // (and one overlapping the word's start, to its left, is no part of it)
    expect(wordsJoined([glyph("1", 100), glyph("2", 105), glyph("3", 98, 314)], []).map((w) => w.text)).toEqual(["3", "12"]);
    // (a glyph set over another - a bold faked by striking twice - is not read as two: "1", not "11")
    expect(wordsJoined([glyph("1", 100), glyph("1", 100.6)], []).map((w) => w.text)).toEqual(["1", "1"]);
  });
});

describe("the compounds' numbers on a page drawn as Meno draws one", () => {
  const L = 14.4;
  const stroke = (...pts: [number, number][]) => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) }) as FigureDrawn["paths"][number];
  const letters = (text: string, [x, y]: [number, number]) => [...text].map((c, i) => ({ c, box: [x - 3.4 + 6.8 * i, y - 3.6, x + 3.4 + 6.8 * i, y + 3.6] as B, at: [x - 3.4 + 6.8 * i, y + 3.6] as [number, number], size: 10 }));
  const zig = (x: number) => stroke(...[0, 1, 2, 3, 4].map((i): [number, number] => [x + i * L * ALONG, 300 + (i % 2) * L * 0.5]));

  it("are read with its structures: each zigzag's number under it", () => {
    const drawn: FigureDrawn = { paths: [zig(100), zig(200)], letters: [...letters("1", [100 + 2 * L * ALONG, 300 + 1.4 * L]), ...letters("2", [200 + 2 * L * ALONG, 300 + 1.4 * L])], pictures: [] };
    const boxOf = (p: FigureDrawn["paths"][number]): B => {
      const xs = p.d.flatMap((st) => (st[0] === "Z" ? [] : [st[1]]));
      const ys = p.d.flatMap((st) => (st[0] === "Z" ? [] : [st[2]]));
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const objects: PageObject[] = [...drawn.paths.map((p) => ({ kind: "path" as const, box: boxOf(p) })), ...drawn.letters.map((l) => ({ kind: "text" as const, box: l.box }))];
    const wordsIn = (bx: B) => drawn.letters.filter((l) => (l.box[0] + l.box[2]) / 2 >= bx[0] && (l.box[0] + l.box[2]) / 2 <= bx[2] && (l.box[1] + l.box[3]) / 2 >= bx[1] && (l.box[1] + l.box[3]) / 2 <= bx[3]).map((l) => l.c).join("");
    const figures = figuresOf(objects, wordsIn);
    // (each figure drawn as the reader draws one: what lies within it)
    const inside = (b: B, f: B) => (b[0] + b[2]) / 2 >= f[0] && (b[0] + b[2]) / 2 <= f[2] && (b[1] + b[3]) / 2 >= f[1] && (b[1] + b[3]) / 2 <= f[3];
    const drawnOf = (k: number): FigureDrawn => ({ paths: drawn.paths.filter((p) => inside(boxOf(p), figures[k])), letters: drawn.letters.filter((l) => inside(l.box, figures[k])), pictures: [] });
    const read = pageStructuresOf({ objects, wordsIn }, figures, drawnOf, "pdf", 0);
    const byKey = new Map(read.structures.map((s) => [s.key, (s.box[0] + s.box[2]) / 2]));
    const labelled = read.labels.map((l) => [l.label, Math.round(byKey.get(l.key)! / 100)]).sort();
    expect(labelled).toEqual([
      ["1", 1],
      ["2", 2],
    ]);
  });

  it("are read from the page's glyphs set one by one, joined: \"1\" and \"2\" apart on the page, \"12\" its number", () => {
    const drawn: FigureDrawn = { paths: [zig(100)], letters: [], pictures: [] };
    const x = 100 + 2 * L * ALONG - 5;
    const one: B = [x, 300 + 1.4 * L - 3.6, x + 5, 300 + 1.4 * L + 3.6];
    const two: B = [x + 5, one[1], x + 10, one[3]];
    const objects: PageObject[] = [{ kind: "path", box: [100, 300, 100 + 4 * L * ALONG, 300 + L * 0.5] }, { kind: "text", box: one }, { kind: "text", box: two }];
    const figures: B[] = [[98, 298, 104 + 4 * L * ALONG, one[3] + 2]];
    const read = pageStructuresOf({ objects, wordsIn: (b) => (b === one ? "1" : b === two ? "2" : "") }, figures, () => drawn, "pdf", 0);
    expect(read.labels.map((l) => l.label)).toEqual(["12"]);
  });

  describe("set on a line with the compound's yield, as a scope table sets them", () => {
    /**
     * A zigzag, and under it its line set as runs of text, each its own thing on the page, side by side: [what it says, whether bold] - the
     * line set so that its first bold run, or else its start, lies under the zigzag's middle, as a scope table centres a compound's number.
     */
    const scopeRow = (runs: [string, boolean][]) => {
      const drawn: FigureDrawn = { paths: [zig(100)], letters: [], pictures: [] };
      const y = 300 + 1.4 * L;
      const before = runs.slice(0, Math.max(0, runs.findIndex(([, bold]) => bold))).reduce((t, [text]) => t + 5 * text.length + 0.5, 0);
      let x = 100 + 2 * L * ALONG - 5 - before;
      const left = x;
      const placed = runs.map(([text, bold]) => {
        const box: B = [x, y - 3.6, x + 5 * text.length, y + 3.6];
        x = box[2] + 0.5;
        return { text, bold, box };
      });
      const objects: PageObject[] = [{ kind: "path", box: [100, 300, 100 + 4 * L * ALONG, 300 + L * 0.5] }, ...placed.map((r) => ({ kind: "text" as const, box: r.box }))];
      const figures: B[] = [[Math.min(left, 98) - 2, 298, Math.max(x, 104 + 4 * L * ALONG) + 2, y + 6]];
      const find = (b: B) => placed.find((r) => r.box === b);
      return (fonts: boolean) =>
        pageStructuresOf({ objects, wordsIn: (b) => find(b)?.text ?? "", ...(fonts ? { boldIn: (b: B) => find(b)?.bold ?? false } : {}) }, figures, () => drawn, "pdf", 0).labels.map((l) => l.label);
    };

    it("is the bold number before its plain yield - \"21, 83%, 1:1 d.r.\" - read as 21", () => {
      expect(scopeRow([["21", true], [", 83%, 1:1 d.r.", false]])(true)).toEqual(["21"]);
    });

    it("is the number heading the line where its yield is set in the same weight: the number before the line's first comma", () => {
      expect(scopeRow([["21", false], [", 83%, 1:1 d.r.", false]])(true)).toEqual(["21"]);
      expect(scopeRow([["21, 83%, 1:1 d.r.", false]])(false)).toEqual(["21"]);
    });

    it("is the bold number set after words or mid-line: \"From the alcohol 12, 64%\", \"R = Me, 14, 41%\"", () => {
      expect(scopeRow([["From the alcohol ", false], ["12", true], [", 64%", false]])(true)).toEqual(["12"]);
      expect(scopeRow([["R = Me, ", false], ["14", true], [", 41% 2:1 d.r.", false]])(true)).toEqual(["14"]);
    });

    it("is none in a line of yields, ratios, equivalents and times: no number of the shape heads it before a comma, nor is set bold", () => {
      for (const line of ["83%, 1:1 d.r.", "n = 2", "2.0 equiv, 80 °C", "3 h, 80%", "1:1 d.r., 75%"]) expect(scopeRow([[line, false]])(true), line).toEqual([]);
      expect(["21, 83%", "(3a), 70%", " 7', 91%", "21,83%", "21 , 83%", "21; 83%", "1.5, 2"].map(leadingLabel)).toEqual(["21", "3a", "7'", null, null, null, null]);
      // (a list of numbers of the shape - atoms' locants, a table's - is no number with its yield)
      expect(["6', 8a', 11'", "2, 4, 5", "9a, 9b, 9c", "4, alkene", "12, 95:5 e.r.", "3c, <2%"].map(leadingLabel)).toEqual([null, null, null, "4", "12", "3c"]);
      // (what follows, where it begins with a digit, a yield or a ratio - no list, locant, size or heat; a word, as it comes)
      expect(["8d, <2%", "8d, 96:4 e.r.", "8d, 1.3:1 d.r.", "8d, Pd(OAc)2", "8d, E"].map(leadingLabel)).toEqual(["8d", "8d", "8d", "8d", "8d"]);
      expect(["1, 3-dichlorobenzene", "1, 2-diol", "6, 8", "10, 20 nm", "21, 83", "10, 80 °C", "8d, 7"].map(leadingLabel)).toEqual(Array(7).fill(null));
    });
  });

  it("are read from the page's own words too, where the figure's drawing holds no letters of them", () => {
    const drawn: FigureDrawn = { paths: [zig(100)], letters: [], pictures: [] };
    const number: B = [100 + 2 * L * ALONG - 3.4, 300 + 1.4 * L - 3.6, 100 + 2 * L * ALONG + 3.4, 300 + 1.4 * L + 3.6];
    const objects: PageObject[] = [{ kind: "path", box: [100, 300, 100 + 4 * L * ALONG, 300 + L * 0.5] }, { kind: "text", box: number }];
    const figures: B[] = [[98, 298, 104 + 4 * L * ALONG, number[3] + 2]];
    const read = pageStructuresOf({ objects, wordsIn: (b) => (b === number ? "9" : "") }, figures, () => drawn, "pdf", 0);
    expect(read.labels.map((l) => l.label)).toEqual(["9"]);
  });

  it("are none of a table's rule: its line drawn cell by cell is no chain, and the bold headings over it no compound's numbers", () => {
    // (a table's heading rule drawn as four lines end to end, a bond each, its bold headings "1a" and "1b" set over it within a bond - a
    //  zigzag of the same four bonds beside it, its bold "5" under it, as before)
    const rule = [0, 1, 2, 3].map((i) => stroke([300 + i * L, 300 + L], [300 + (i + 1) * L, 300 + L]));
    const heads = ["1a", "1b"].flatMap((t, i) => letters(t, [300 + (2 * i + 1) * L - 3.4, 300 + 0.4 * L]));
    const drawn: FigureDrawn = { paths: [zig(100), ...rule], letters: [...letters("5", [100 + 2 * L * ALONG, 300 + 1.4 * L]), ...heads], pictures: [] };
    const boxOf = (p: FigureDrawn["paths"][number]): B => {
      const xs = p.d.flatMap((st) => (st[0] === "Z" ? [] : [st[1]]));
      const ys = p.d.flatMap((st) => (st[0] === "Z" ? [] : [st[2]]));
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const objects: PageObject[] = [...drawn.paths.map((p) => ({ kind: "path" as const, box: boxOf(p) })), ...drawn.letters.map((l) => ({ kind: "text" as const, box: l.box }))];
    const inside = (b: B, f: B) => (b[0] + b[2]) / 2 >= f[0] && (b[0] + b[2]) / 2 <= f[2] && (b[1] + b[3]) / 2 >= f[1] && (b[1] + b[3]) / 2 <= f[3];
    const wordsIn = (bx: B) => drawn.letters.filter((l) => inside(l.box, bx)).map((l) => l.c).join("");
    // (one figure round both, as a scheme with its table of conditions is one)
    const figures: B[] = [[95, 290, 370, 330]];
    const drawnOf = (k: number): FigureDrawn => ({ paths: drawn.paths.filter((p) => inside(boxOf(p), figures[k])), letters: drawn.letters.filter((l) => inside(l.box, figures[k])), pictures: [] });
    const read = pageStructuresOf({ objects, wordsIn, boldIn: () => true }, figures, drawnOf, "pdf", 0);
    expect(read.structures.map((s) => s.atoms.length)).toEqual([5]);
    expect(read.labels.map((l) => l.label)).toEqual(["5"]);
  });
});

describe("a structure's caption, sought from the structure's side", () => {
  const L = 14.4;
  const mid = (s: PageStructure) => (s.box[0] + s.box[2]) / 2;
  /** A word set under a structure, `dy` below its box, its text centred on the structure's middle - or, given `x`, from there. */
  const under = (text: string, st: PageStructure, dy: number, x?: number, h = 8): { text: string; box: B } => {
    const left = x ?? mid(st) - (5 * text.length) / 2;
    return { text, box: [left, st.box[3] + dy, left + 5 * text.length, st.box[3] + dy + h] };
  };
  const labelled = (sts: PageStructure[], words: Parameters<typeof compoundLabelsOf>[1], marks = NONE) => compoundLabelsOf(sts, words, marks).map((l) => [l.label, l.key]);
  /** A structure of two bonds: a piece read apart from its structure. */
  const piece = (key: string, x: number, y = 300): PageStructure => {
    const z = zigzag(key, x, y);
    return { ...z, atoms: z.atoms.slice(0, 3), bonds: z.bonds.slice(0, 2), box: [x, y, z.atoms[2].x, y + L * 0.5] };
  };
  /** Two structures side by side, boxes 50 wide and 10 apart. */
  const pair = (readLeft = true): [PageStructure, PageStructure] => [
    { ...zigzag("0:0", 100, 300, readLeft), box: [100, 300, 150, 307] },
    { ...zigzag("0:1", 160), box: [160, 300, 210, 307] },
  ];

  it("reads a line loosely: the number alone, spaced, heading the line, or after a name", () => {
    const taken = ["12", "(12)", "ent-12", "(\u00b1)-12", "IV", "1 2", "1 2 a", "12 (R = H)", "12, 85%", "12: R = Me", "12 R = Me", "12 \u00b7 HCl", "alkaloid (12)", "methyl ester (4b)"];
    expect(taken.map((t) => captionOf(t)?.label ?? null)).toEqual(["12", "12", "ent-12", "(\u00b1)-12", "IV", "12", "12a", "12", "12", "12", "12", "12", "12", "4b"]);
    // (the characters it takes: the number at the head, the parentheses after a name)
    expect([captionOf("12 (R = H)"), captionOf("alkaloid (12)")].map((c) => [c?.from, c?.to])).toEqual([
      [0, 2],
      [9, 13],
    ]);
    const refused = ["Scheme 3. Synthesis of 12", "Table 1", "entry 4", "2, 3", "10, 20 nm", "85%", "12 (13)", "as shown before for this compound (12)", "Scheme (2)", "the ketone, (12)", "1:1 d.r., 75%", "3 h, 80%"];
    expect(refused.map(captionOf)).toEqual(Array(refused.length).fill(null));
  });

  it("gives a structure the number under it in each shape a caption sets it", () => {
    const st = zigzag("0:0", 100);
    for (const [text, label] of [
      ["12", "12"],
      ["(12)", "12"],
      ["ent-12", "ent-12"],
      ["(\u00b1)-12", "(\u00b1)-12"],
      ["12 (R = H)", "12"],
      ["12, 85%", "12"],
      ["12: R = Me", "12"],
      ["12 R = Me", "12"],
      ["alkaloid (12)", "12"],
    ])
      expect(labelled([st], [under(text, st, 6)]), text).toEqual([[label, "0:0"]]);
    // (spaced characters set tight: two characters' width, a height each)
    expect(labelled([st], [{ text: "1 2", box: [mid(st) - 5, st.box[3] + 6, mid(st) + 5, st.box[3] + 14] }])).toEqual([["12", "0:0"]]);
    // (a caption's second line: a name over its number)
    const top = st.box[3] + 6;
    const block = { text: "Name\n(12)", box: [mid(st) - 10, top, mid(st) + 10, top + 16] as B, lines: [[mid(st) - 10, top, mid(st) + 10, top + 8] as B, [mid(st) - 10, top + 8, mid(st) + 10, top + 16] as B] };
    expect(labelled([st], [block])).toEqual([["12", "0:0"]]);
  });

  it("gives none in a line that is no caption: a title, a list, a size, a yield, two numbers, a sentence", () => {
    const st = zigzag("0:0", 100);
    for (const text of ["Scheme 3. Synthesis of 12", "2, 3", "10, 20 nm", "85%", "12 (13)", "as shown before for this compound (12)"]) expect(labelled([st], [under(text, st, 6)]), text).toEqual([]);
  });

  it("gives none for spaced characters set wide, a number read with the words beside it, or a script", () => {
    const st = zigzag("0:0", 100);
    expect(labelled([st], [{ text: "1 2", box: [mid(st) - 10, st.box[3] + 6, mid(st) + 10, st.box[3] + 14] }])).toEqual([]);
    // (more than a bond below - no number today's reading takes - its line "see (1) then")
    const one = under("(1)", st, 20);
    const beside = [{ text: "see", box: [one.box[0] - 17, one.box[1], one.box[0] - 2, one.box[3]] as B }, { text: "then", box: [one.box[2] + 2, one.box[1], one.box[2] + 22, one.box[3]] as B }];
    expect(labelled([st], [one, ...beside])).toEqual([]);
    expect(labelled([st], [one])).toEqual([["1", "0:0"]]);
    // (0.6 of the figure's usual height)
    const others = [0, 1, 2].map((k) => word("text", 0, 20 * k));
    expect(labelled([st], [under("12 (R = H)", st, 6, undefined, 0.6 * 8), ...others])).toEqual([]);
  });

  it("takes a caption up to two and a half bonds below, or level beside within a bond", () => {
    const st = zigzag("0:0", 100);
    expect(labelled([st], [under("12 (R = H)", st, 2 * L)])).toEqual([["12", "0:0"]]);
    expect(labelled([st], [under("12 (R = H)", st, 3 * L)])).toEqual([]);
    expect(labelled([st], [{ text: "12 (R = H)", box: [st.box[2] + 10, st.box[1], st.box[2] + 60, st.box[1] + 8] }])).toEqual([["12", "0:0"]]);
  });

  it("takes none past a line of words, another structure, or where an arrow lies nearer", () => {
    const st = zigzag("0:0", 100);
    const cap = under("12 (R = H)", st, 18);
    expect(labelled([st], [under("reagent words here", st, 4), cap])).toEqual([]);
    // (a two-bond piece between: itself no caption's, yet between)
    const between = piece("0:1", mid(st) - 30, st.box[3] + 2);
    expect(labelled([st, between], [cap])).toEqual([]);
    expect(labelled([st], [cap])).toEqual([["12", "0:0"]]);
    const arrow: PageMarks = { segments: [[{ x: cap.box[0], y: cap.box[3] + 1 }, { x: cap.box[2], y: cap.box[3] + 1 }]], points: [], boxes: [] };
    expect(labelled([st], [cap], arrow)).toEqual([]);
  });

  it("grants each caption once, cheapest first: the structure it is centred under; between two alike, the first by key", () => {
    const [a, b] = pair();
    expect(labelled([a, b], [under("12 (R = H)", a, 6)])).toEqual([["12", "0:0"]]);
    // (its number's two characters exactly between the boxes)
    const between = under("12 (R = H)", a, 6, 150);
    expect(labelled([a, b], [between])).toEqual([["12", "0:0"]]);
    expect(labelled([b, a], [between])).toEqual([["12", "0:0"]]);
    // (two apart, each caption under its own - set apart more than a height, so neither line is read with the other)
    const [c, d] = [zigzag("0:0", 100), zigzag("0:1", 200)];
    expect(labelled([c, d], [under("12 (R = H)", c, 6), under("13 (R = Me)", d, 6)])).toEqual([
      ["12", "0:0"],
      ["13", "0:1"],
    ]);
  });

  it("gives nobody the caption a structure not read wins, though a read one beside it might have taken it", () => {
    const cap = under("12 (R = H)", pair()[0], 6, 148);
    expect(labelled(pair(false), [cap])).toEqual([]);
    expect(labelled(pair(), [cap])).toEqual([["12", "0:0"]]);
  });

  it("takes a plain smaller number inside the box for an atom's locant where a caption lies below; one with none below stays", () => {
    const st = zigzag("0:0", 100);
    const locant = { text: "4", box: [120, 301, 124, 307] as B };
    const caption = { ...under("7", st, 6), bold: true };
    expect(labelled([st], [locant, caption])).toEqual([["7", "0:0"]]);
    // (a bold one too, where it lies on the structure's lines: one number to a structure)
    expect(labelled([st], [{ ...locant, bold: true }, caption])).toEqual([["7", "0:0"]]);
    expect(labelled([st], [locant])).toEqual([["4", "0:0"]]);
  });

  it("gives a piece of two bonds none", () => {
    const p = piece("0:0", 100);
    expect(labelled([p], [under("12 (R = H)", p, 6)])).toEqual([]);
  });

  it("reads the number with its yield, a variable or a name after a space, spaced tokens with a letter, or after a method's letter", () => {
    const taken = ["12 85%", "12 92 ee", "12 yield 85%", "12 R", "12 R1 -", "12 X: Br", "12 Lactone A", "12 Yield 80% (75%)", "1 2a", "1 01", "B 12, 80%"];
    expect(taken.map((t) => captionOf(t)?.label ?? null)).toEqual(["12", "12", "12", "12", "12", "12", "12", "12", "12a", "101", "12"]);
    // (the characters it takes: the number at the head, the spaced tokens whole, the number after the letter)
    expect(["12 85%", "1 2a", "B 12, 80%"].map((t) => [captionOf(t)?.from, captionOf(t)?.to])).toEqual([
      [0, 2],
      [0, 4],
      [2, 4],
    ]);
    const refused = ["2 equiv", "3 steps", "12 h", "2 4-dimethyl", "3 80 °C", "1 23 45", "12 Scheme 2", "B 12", "1 2 3 4"];
    expect(refused.map(captionOf)).toEqual(Array(refused.length).fill(null));
  });

  it("gives a structure the number under it with its yield, a variable or a name after a space, or after a method's letter", () => {
    const st = zigzag("0:0", 100);
    for (const text of ["12 85%", "12 92 ee", "12 yield 85%", "12 R", "12 R1 -", "12 X: Br", "12 Lactone A", "B 12, 80%"]) expect(labelled([st], [under(text, st, 6)]), text).toEqual([["12", "0:0"]]);
    // (spaced tokens set tight: 16 points for three characters 8 high; at 20, wider than 0.8 of a height each, none)
    const spaced = (text: string, width: number) => ({ text, box: [mid(st) - width / 2, st.box[3] + 6, mid(st) + width / 2, st.box[3] + 14] as B });
    expect(labelled([st], [spaced("1 2a", 16)])).toEqual([["12a", "0:0"]]);
    expect(labelled([st], [spaced("1 01", 16)])).toEqual([["101", "0:0"]]);
    expect(labelled([st], [spaced("1 2a", 20)])).toEqual([]);
  });

  it("takes a number as tall as the figure's usual line for no script, though its words of several lines are taller", () => {
    const st = zigzag("0:0", 100);
    // (three words of three lines each, 24 high, their lines 8; the number more than a bond below, which only the caption's reading takes)
    const block = (x: number) => ({ text: "one\ntwo\nthree", box: [x, 0, x + 25, 24] as B, lines: [0, 1, 2].map((k) => [x, 8 * k, x + 25, 8 * k + 8] as B) });
    const blocks = [0, 40, 80].map(block);
    expect(labelled([st], [...blocks, under("12", st, 20)])).toEqual([["12", "0:0"]]);
    expect(labelled([st], [...blocks, under("12", st, 20, undefined, 0.6 * 8)])).toEqual([]);
    // (lines taller than the words: two words of two lines 12 high, three of one line 8 high - a number 8 high is still taken)
    const tall = (x: number) => ({ text: "one\ntwo", box: [x, 0, x + 15, 24] as B, lines: [0, 1].map((k) => [x, 12 * k, x + 15, 12 * k + 12] as B) });
    const others = [word("text", 0, 40), word("text", 40, 40), word("text", 80, 40)];
    expect(labelled([st], [tall(0), tall(40), ...others, under("12", st, 20)])).toEqual([["12", "0:0"]]);
  });

  describe("inside the structure's box", () => {
    // (a zigzag along the top, a group hanging three bonds down from its left end: the box 300 to 343.2 high, its middle at 321.6)
    const hanging = (extra: [P, P][] = []): PageStructure => {
      const z = zigzag("0:0", 100);
      const down: P[] = [1, 2, 3].map((k) => ({ x: 100, y: 300 + k * L }));
      const bonds: [P, P][] = [...z.bonds, [z.atoms[0], down[0]], [down[0], down[1]], [down[1], down[2]], ...extra];
      const ys = bonds.flat().map((p) => p.y);
      return { ...z, atoms: [...z.atoms, ...down], bonds, box: [100, 300, z.box[2], Math.max(...ys)] };
    };
    const at = (text: string, x: number, y: number) => ({ text, box: [x, y, x + 5 * text.length, y + 8] as B });

    it("takes a caption in the box's lower part, a bond clear of its ink", () => {
      expect(labelled([hanging()], [at("12 85%", 118, 330)])).toEqual([["12", "0:0"]]);
    });

    it("takes none 0.3 of a bond from a bond, in the box's upper half, or above a bond of the structure across its line", () => {
      expect(labelled([hanging()], [at("12 85%", 100 + 0.3 * L, 330)])).toEqual([]);
      // (clear of the zigzag by more than 0.6 of a bond, its middle above the box's)
      expect(labelled([hanging()], [at("12 85%", 118, 307.2 + 0.65 * L)])).toEqual([]);
      // (a bond along the foot, below the line and clear of it)
      expect(labelled([hanging([[{ x: 116, y: 350 }, { x: 146, y: 350 }]])], [at("12 85%", 118, 330)])).toEqual([]);
    });
  });

  describe("a column of numbers under one drawing with an R group", () => {
    const st = zigzag("0:0", 100);
    const left = mid(st) - 22;
    /** The column's lines, 8 high, left edges aligned, the first 4 below the structure, each `gaps[k]` below the one before (2: set as lines are). */
    const column = (gaps = [2, 2]) => {
      const tops = [st.box[3] + 4];
      for (const g of gaps) tops.push(tops[tops.length - 1] + 8 + g);
      return ["12 R = Me", "13 R = Et", "14 R = Ph"].map((text, k) => ({ text, box: [left, tops[k], left + 5 * text.length, tops[k] + 8] as B }));
    };

    it("gives each number of the column that drawing", () => {
      expect(labelled([st], column())).toEqual([
        ["12", "0:0"],
        ["13", "0:0"],
        ["14", "0:0"],
      ]);
    });

    it("ends the column at a line set more than a height below the last, or one an arrow or a \"+\" lies nearer", () => {
      expect(labelled([st], column([2, 16]))).toEqual([
        ["12", "0:0"],
        ["13", "0:0"],
      ]);
      // (a "+" left of the second line: nearer its number than the first caption is)
      const lines = column();
      const plus: PageMarks = { segments: [], points: [{ x: lines[1].box[0] - 5, y: (lines[1].box[1] + lines[1].box[3]) / 2 }], boxes: [] };
      expect(labelled([st], lines, plus)).toEqual([["12", "0:0"]]);
    });

    it("gives no number another structure of the figure has, and none where the structure did not win the first", () => {
      const other = zigzag("0:1", 300);
      const thirteen = { text: "13", box: [mid(other) - 5, other.box[3] + 6, mid(other) + 5, other.box[3] + 14] as B };
      expect(labelled([st, other], [...column(), thirteen])).toEqual([
        ["13", "0:1"],
        ["12", "0:0"],
        ["14", "0:0"],
      ]);
      // (a "+" nearer the first caption than the structure: no caption won, so no column)
      const lines = column();
      const plus: PageMarks = { segments: [], points: [{ x: lines[0].box[0] - 1, y: (lines[0].box[1] + lines[0].box[3]) / 2 }], boxes: [] };
      expect(labelled([st], lines, plus)).toEqual([]);
    });
  });
});

describe("the caption a number was read from, as its card shows it", () => {
  const st = zigzag("0:0", 100);
  const mid = (s: PageStructure) => (s.box[0] + s.box[2]) / 2;
  const caption = (words: Parameters<typeof compoundLabelsOf>[1], sts: PageStructure[] = [st]) => compoundLabelsOf(sts, words, NONE).map((l) => [l.label, l.caption]);

  it("is the whole line the number was read from, where it is short", () => {
    const line: B[] = [
      [100, 320, 110, 328],
      [112, 320, 117, 328],
      [119, 320, 124, 328],
      [126, 320, 141, 328],
    ];
    expect(captionRegion([100, 320, 110, 328], line, [100, 300, 160, 310])).toEqual([100, 320, 141, 328]);
    // (read from a figure: "12 R = Me" under its structure, one word)
    const w = { text: "12 R = Me", box: [mid(st) - 22.5, st.box[3] + 6, mid(st) + 22.5, st.box[3] + 14] as B };
    expect(caption([w])).toEqual([["12", w.box]]);
    // (its words set apart, read with it as one line)
    const y = st.box[3] + 6;
    const apart = [
      { text: "12", box: [110, y, 120, y + 8] as B },
      { text: "(R", box: [123, y, 133, y + 8] as B },
      { text: "=", box: [136, y, 141, y + 8] as B },
      { text: "Me)", box: [144, y, 159, y + 8] as B },
    ];
    expect(caption(apart)).toEqual([["12", [110, y, 159, y + 8]]]);
  });

  it("is all of spaced characters", () => {
    const w = { text: "1 2 a", box: [mid(st) - 7, st.box[3] + 6, mid(st) + 7, st.box[3] + 14] as B };
    expect(caption([w])).toEqual([["12a", w.box]]);
  });

  it("is, in a long sentence with a bold number, the words from the gap nearest outside the structure's left to the nearest outside its right - never through a word", () => {
    // (the structure 100 to 149.9 across: "and" reaches into it on the left, "after" out of it on the right)
    const y = st.box[3] + 6;
    const tokens: [string, number][] = [
      ["the", 40],
      ["ketone", 58],
      ["and", 91],
      ["12", 109],
      ["gave", 122],
      ["after", 145],
      ["three", 173],
      ["hours", 201],
      ["at", 229],
      ["room", 242],
      ["temperature", 265],
    ];
    const words = tokens.map(([text, x]) => ({ text, box: [x, y, x + 5 * text.length, y + 8] as B, ...(text === "12" ? { bold: true } : {}) }));
    expect(caption(words)).toEqual([["12", [91, y, 170, y + 8]]]);
    // (the pure rule: the number's own word kept whole, though the cut would fall within it)
    expect(captionRegion([105, 0, 110, 8], [[0, 0, 20, 8], [100, 0, 120, 8], [130, 0, 400, 8]], [104, -50, 111, -10])).toEqual([100, 0, 120, 8]);
  });

  it("is a number's own word where it is set inside its structure's box", () => {
    expect(captionRegion([120, 302, 130, 308], [[120, 302, 130, 308], [133, 302, 150, 308]], [100, 300, 160, 320])).toEqual([120, 302, 130, 308]);
    // (a caption set beside a hanging group, inside the box: "12" of "12 85%")
    const L = 14.4;
    const z = zigzag("0:0", 100);
    const down: P[] = [1, 2, 3].map((k) => ({ x: 100, y: 300 + k * L }));
    const hanging: PageStructure = { ...z, atoms: [...z.atoms, ...down], bonds: [...z.bonds, [z.atoms[0], down[0]], [down[0], down[1]], [down[1], down[2]]], box: [100, 300, z.box[2], 300 + 3 * L] };
    expect(caption([{ text: "12 85%", box: [118, 330, 148, 338] }], [hanging])).toEqual([["12", [118, 330, 128, 338]]]);
  });

  it("is, for each number of a column under one drawing with an R group, its own line alone - no other number's line with it", () => {
    const left = mid(st) - 22;
    // (the first line a little wider than the ones under it)
    const lines = ["12 R = Me", "13 R = Et", "14 R = Ph"].map((text, k) => ({ text, box: [left, st.box[3] + 4 + 10 * k, left + 5 * text.length + (k === 0 ? 6 : 0), st.box[3] + 12 + 10 * k] as B }));
    expect(caption(lines)).toEqual(lines.map((l) => [l.text.slice(0, 2), l.box]));
    // (none said to name another number with it: each line names its own alone)
    expect(compoundLabelsOf([st], lines, NONE).some((l) => l.shared)).toBe(false);
  });

  it("is the whole line, said to name another number with it, where the number's text cannot be told apart from another's - \"4a,b\"", () => {
    const y = st.box[3] + 6;
    const m = mid(st);
    const shared = (words: Parameters<typeof compoundLabelsOf>[1]) => compoundLabelsOf([st], words, NONE).map((l) => [l.label, l.caption, l.shared ?? false]);
    // (one word)
    expect(shared([{ text: "4a,b R = Me", box: [m - 27, y, m + 27, y + 8] }])).toEqual([["4a", [m - 27, y, m + 27, y + 8], true]]);
    // (its words set apart)
    const apart = [
      { text: "4a,b", box: [m - 25, y, m - 5, y + 8] as B },
      { text: "R", box: [m - 2, y, m + 3, y + 8] as B },
      { text: "=", box: [m + 6, y, m + 11, y + 8] as B },
      { text: "Me", box: [m + 14, y, m + 24, y + 8] as B },
    ];
    expect(shared(apart)).toEqual([["4a", [m - 25, y, m + 24, y + 8], true]]);
    // ("4a, R = Me" and "4a,R = Me", a word run on to it: its own alone)
    expect(shared([{ text: "4a, R = Me", box: [m - 25, y, m + 25, y + 8] }])).toEqual([["4a", [m - 25, y, m + 25, y + 8], false]]);
    expect(shared([{ text: "4a,R = Me", box: [m - 22.5, y, m + 22.5, y + 8] }]).map((l) => [l[0], l[2]])).toEqual([["4a", false]]);
  });
});

describe("a number's family", () => {
  it("is the number with its one or two letters taken off, its mark and primes kept; none for a number with no letter or a Roman numeral", () => {
    expect(["12c", "3ab", "ent-12c", "12c'", "S4b"].map(familyOf)).toEqual(["12", "3", "ent-12", "12'", "S4"]);
    expect(["12", "12'", "IV", "IVa"].map(familyOf)).toEqual([null, null, null, null]);
  });
});

describe("a drawing that may stand for its number's family", () => {
  /** A zigzag read, its atoms labelled `els`. */
  const drawn = (els: string[]): PageStructure => ({ ...zigzag("0:0", 100), read: { model: { atoms: els.map((el, i) => ({ id: i + 1, x: 0, y: 0, r: 0.9, el })), bonds: [] } as never } });
  const st = drawn(["C", "C", "R"]);
  const mid = (s: PageStructure) => (s.box[0] + s.box[2]) / 2;
  const under = (text: string, s: PageStructure = st, dx = 0) => ({ text, box: [mid(s) - (5 * text.length) / 2 + dx, s.box[3] + 6, mid(s) + (5 * text.length) / 2 + dx, s.box[3] + 14] as B });
  const marked = (s: PageStructure, words: Parameters<typeof compoundLabelsOf>[1]) => compoundLabelsOf([s], words, NONE).map((l) => [l.label, !!l.generic]);

  it("is one with a variable group and its number alone under it", () => {
    expect(marked(st, [under("12")])).toEqual([["12", true]]);
    for (const el of ["Ar", "R1", "OR", "CO2R"]) expect(marked(drawn(["C", el]), [under("12")]), el).toEqual([["12", true]]);
    // (spaced characters set tight, alone)
    expect(marked(st, [{ text: "1 2", box: [mid(st) - 5, st.box[3] + 6, mid(st) + 5, st.box[3] + 14] }])).toEqual([["12", true]]);
  });

  it("is none with no variable group: O, N, Br, Rh", () => {
    expect(marked(drawn(["O", "N", "Br", "Rh"]), [under("12")])).toEqual([["12", false]]);
  });

  it("is none where the number's line says more: a value for its variable, a yield, a note, or a word beside it", () => {
    for (const text of ["12 R = Me", "12, 85%", "12 (trace)"]) expect(marked(st, [under(text)]), text).toEqual([["12", false]]);
    // (a word "R = Me" on its line, half a height to the right)
    const twelve = under("12");
    const beside = { text: "R = Me", box: [twelve.box[2] + 4, twelve.box[1], twelve.box[2] + 34, twelve.box[3]] as B };
    expect(marked(st, [twelve, beside])).toEqual([["12", false]]);
  });

  it("is none for a number set inside the structure's box, nor for a member's number", () => {
    const L = 14.4;
    const z = drawn(["C", "R"]);
    const down: P[] = [1, 2, 3].map((k) => ({ x: 100, y: 300 + k * L }));
    const hanging: PageStructure = { ...z, atoms: [...z.atoms, ...down], bonds: [...z.bonds, [z.atoms[0], down[0]], [down[0], down[1]], [down[1], down[2]]], box: [100, 300, z.box[2], 300 + 3 * L] };
    expect(marked(hanging, [{ text: "12", box: [118, 330, 128, 338] }])).toEqual([["12", false]]);
    expect(marked(st, [under("12a")])).toEqual([["12a", false]]);
  });
});
