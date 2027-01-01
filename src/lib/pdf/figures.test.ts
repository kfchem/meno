import { describe, expect, it } from "vitest";
import { figureAt, figuresOf, shapesAcross, pageObjectsOf, setAtomLabel, type Box, type PageObject } from "./figures";

const path = (box: Box): PageObject => ({ kind: "path", box });
const text = (box: Box): PageObject => ({ kind: "text", box });

/** A structure drawn as a paper draws one: short bonds, near one another, its atoms' labels over and beside them. */
function structureAt(x: number, y: number): PageObject[] {
  const bonds: PageObject[] = [];
  for (let i = 0; i < 6; i++) bonds.push(path([x + i * 12, y + (i % 2) * 7, x + i * 12 + 12, y + (i % 2) * 7 + 7]));
  return [...bonds, text([x - 9, y + 2, x - 1, y + 10]), text([x + 70, y + 20, x + 80, y + 28])];
}

describe("a PDF page's figures", () => {
  it("are read from the reader's answer: what each thing is and where it lies, 20 bytes each - a form never, its things listed instead", () => {
    const buf = new ArrayBuffer(80);
    const v = new DataView(buf);
    [
      [2, 1, 2, 3, 4],
      [3, 5, 6, 7, 8],
      [9, 0, 0, 1, 1],
      [5, 0, 0, 500, 700],
    ].forEach((row, i) => {
      v.setUint32(i * 20, row[0], true);
      row.slice(1).forEach((n, k) => v.setFloat32(i * 20 + 4 + k * 4, n, true));
    });
    expect(pageObjectsOf(buf)).toEqual([
      { kind: "path", box: [1, 2, 3, 4] },
      { kind: "image", box: [5, 6, 7, 8] },
    ]);
  });

  it("are where pictures and paths lie together, with their labels", () => {
    const figures = figuresOf(structureAt(100, 300));
    expect(figures).toHaveLength(1);
    // (the bonds, and the labels beside them)
    expect(figures[0]).toEqual([91, 300, 180, 328]);
  });

  it("leave out a panel's ground drawn across the page behind a figure and a column of words", () => {
    const panel = path([1.5, 270, 605.5, 360]);
    const column = [text([51, 280, 290, 290]), text([51, 292, 290, 302]), text([51, 304, 290, 314])];
    const figures = figuresOf([panel, ...column, ...structureAt(400, 300), text([51, 60, 555, 70])]);
    expect(figures).toEqual([[391, 300, 480, 328]]);
  });

  it("are each their own where they lie apart; a picture, however small, is one", () => {
    const figures = figuresOf([...structureAt(100, 300), ...structureAt(100, 500), { kind: "image", box: [300, 400, 316, 412] }]);
    expect(figures).toHaveLength(3);
    expect(figureAt(figures, 120, 510)).toEqual(figures.find((f) => f[1] === 500));
    expect(figureAt(figures, 10, 10)).toBeNull();
  });

  it("are no rule, no page's frame, and do not take a column's lines of words beside them", () => {
    const rule = path([72, 60, 523, 61]);
    const frame = path([0, 0, 595, 842]);
    const line = text([60, 330, 400, 340]);
    const figures = figuresOf([rule, frame, line, ...structureAt(100, 300), text([0, 0, 595, 842])]);
    expect(figures).toEqual([[91, 300, 180, 328]]);
    expect(figuresOf([rule, frame])).toEqual([]);
  });

  it("take a structure's part beyond a label as its, however small: an acetyl past an NH", () => {
    // (a ring, an NH beside it, and past the NH a C=O and a methyl - 20 points across, smaller than a figure alone)
    const ring = structureAt(100, 300);
    const nh = text([174, 306, 186, 316]);
    const acetyl = [path([188, 304, 200, 311]), path([200, 304, 208, 311]), path([199, 294, 201, 304])];
    const figures = figuresOf([...ring, nh, ...acetyl]);
    expect(figures).toHaveLength(1);
    expect(figures[0][2]).toBeGreaterThanOrEqual(208);
  });

  it("are not joined through a label wider than a word: two figures, the structure across them refused, not read in half (utils/pageStructures)", () => {
    const left = structureAt(100, 300);
    const label = text([174, 304, 234, 314]);
    const right = structureAt(236, 300);
    expect(figuresOf([...left, label, ...right])).toHaveLength(2);
  });

  it("are not joined through a line of words, taller than one line, between two figures", () => {
    const left = structureAt(100, 300);
    const words = text([174, 290, 274, 330]);
    const right = structureAt(276, 300);
    expect(figuresOf([...left, words, ...right])).toHaveLength(2);
  });

  it("are a small structure too, its labels taking it to 18 points, but no icon in a line of words nor a bullet", () => {
    // (an acetate drawn small: a bond 10 points long to the carbonyl's carbon, its two lines up to an O, one down to the other O)
    const acetate = [path([100, 306, 110, 312]), path([109, 296, 110, 306]), path([111, 296, 112, 306]), path([110, 312, 118, 316])];
    const os = [text([106, 286, 114, 294]), text([119, 313, 127, 321])];
    const figures = figuresOf([...acetate, ...os]);
    expect(figures).toEqual([[100, 286, 127, 321]]);
    // (the same lines - an icon - set in a line of running words, right beside them and level with them)
    const icon = acetate.map((o): PageObject => ({ ...o, box: [o.box[0] + 100, o.box[1] + 200, o.box[2] + 100, o.box[3] + 200] }));
    const line = [text([60, 500, 196, 510]), text([222, 500, 400, 510]), text([206, 486, 214, 494])];
    expect(figuresOf([...icon, ...line])).toEqual([]);
    // (bullets - each smaller than a bond, a line of words apart - none, however short their words)
    expect(figuresOf([600, 614, 628].flatMap((y) => [path([60, y, 64, y + 4]), text([68, y - 2, 80, y + 6])]))).toEqual([]);
  });

  it("take a counter-ion with its charge drawn by it, and a row of them, but no short word as far off without one", () => {
    // (a charge as Meno draws one: a ring of small pieces, its sign in it)
    const ring = (cx: number, cy: number): PageObject[] => [
      ...Array.from({ length: 24 }, (_, k): PageObject => {
        const [x, y] = [cx + 2.5 * Math.cos((k * Math.PI) / 12), cy + 2.5 * Math.sin((k * Math.PI) / 12)];
        return path([x - 0.3, y - 0.3, x + 0.3, y + 0.3]);
      }),
      path([cx - 1.5, cy - 0.2, cx + 1.5, cy + 0.2]),
    ];
    // (a structure ending at 180; K+ K+ 22 points apart, each its ring at its upper right; a number as far off, alone)
    const ions = [200, 230].flatMap((x) => [text([x, 305, x + 6, 313]), ...ring(x + 9, 304)]);
    const figures = figuresOf([...structureAt(100, 300), ...ions]);
    expect(figures).toHaveLength(1);
    expect(figures[0][2]).toBeGreaterThanOrEqual(241);
    const number = figuresOf([...structureAt(100, 300), text([200, 305, 206, 313])]);
    expect(number).toEqual([[91, 300, 180, 328]]);
  });

  it("are none on a page scanned in strips, as on a page scanned whole; a picture beside its words still one", () => {
    // (a page scanned as eight strips, one under another, its words read over them)
    const strips: PageObject[] = Array.from({ length: 8 }, (_, i) => ({ kind: "image", box: [0, i * 105.25, 595, (i + 1) * 105.25] }));
    expect(figuresOf([...strips, text([72, 300, 520, 310]), text([253, 214, 268, 224])])).toEqual([]);
    expect(figuresOf([{ kind: "image", box: [0, 0, 595, 842] }])).toEqual([]);
    // (pictures side by side, over less of the page: a figure)
    const panels: PageObject[] = [
      { kind: "image", box: [72, 100, 200, 200] },
      { kind: "image", box: [200, 100, 328, 200] },
    ];
    expect(figuresOf([...panels, text([72, 300, 520, 310]), text([72, 700, 520, 710])])).toEqual([[72, 100, 328, 200]]);
  });

  it("are none on a page scanned in strips further apart than a scan is told by, the words read over them - but one drawn with lines as large, on a page cut close round it", () => {
    // (three picture strips 5 points apart, forty lines of words read over them)
    const strips: PageObject[] = [0, 1, 2].map((i) => ({ kind: "image", box: [6, 10 + i * 275, 606, 10 + i * 275 + 270] }));
    const words = Array.from({ length: 40 }, (_, i) => text([60, 20 + i * 20, 560, 28 + i * 20]));
    expect(figuresOf([...strips, ...words])).toEqual([]);
    // (a scheme exported as a PDF of its own: compounds and an arrow, the page no larger than they are - nine tenths of it the figure)
    const arrow = [path([168, 108, 230, 109]), path([228, 105, 236, 112])];
    const scheme = [...structureAt(100, 100), ...arrow, ...structureAt(256, 100), text([180, 90, 220, 98])];
    const figures = figuresOf([...scheme, text([95, 132, 300, 136])]);
    expect(figures).toHaveLength(1);
    const pageBox = [...scheme, text([95, 132, 300, 136])].map((o) => o.box).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] as Box);
    const share = ((figures[0][2] - figures[0][0]) * (figures[0][3] - figures[0][1])) / ((pageBox[2] - pageBox[0]) * (pageBox[3] - pageBox[1]));
    expect(share).toBeGreaterThan(0.8);
    expect(figureAt(figures, 200, 105)).toEqual(figures[0]);
  });

  it("take a reaction scheme whole: its arrow joins the compounds beyond its ends, a + joins those beside it, and its conditions and numbers are its", () => {
    // (two compounds and a "+", an arrow 20 points on - its line straight and long, its head - and a product 20 points beyond)
    const plus: PageObject = { kind: "plus", box: [192, 305, 199, 312] };
    const arrow = [path([268, 308, 330, 309]), path([328, 305, 336, 312])];
    const conditions = [text([280, 290, 325, 298]), text([276, 279, 330, 287]), text([284, 312, 322, 320])];
    const numbers = [text([125, 330, 131, 338]), text([215, 330, 221, 338]), text([380, 330, 386, 338])];
    const figures = figuresOf([...structureAt(100, 300), plus, ...structureAt(210, 300), ...arrow, ...structureAt(356, 300), ...conditions, ...numbers]);
    expect(figures).toHaveLength(1);
    const [x0, y0, x1, y1] = figures[0];
    expect(x0).toBeLessThanOrEqual(91);
    expect(x1).toBeGreaterThanOrEqual(436);
    // (both lines of the conditions over the arrow, the line under it, and the numbers under the compounds)
    expect(y0).toBeLessThanOrEqual(279);
    expect(y1).toBeGreaterThanOrEqual(338);
  });

  it("take a \"+\" drawn with lines between two compounds as a \"+\": the two one scheme - but not a sign drawn with lines right by a word, a charge", () => {
    // (a stroke each way, 6 points across, its middle level with the compounds', 8 points clear of the second's label)
    const cross = [path([192, 307.5, 198, 308.5]), path([194.5, 305, 195.5, 311])];
    expect(figuresOf([...structureAt(100, 300), ...cross, ...structureAt(215, 300)])).toHaveLength(1);
    // (the same signs 2 points from a word - a label with its charge - join nothing)
    const by = text([199, 304, 205, 312]);
    expect(figuresOf([...structureAt(100, 300), ...cross, by, ...structureAt(215, 300)])).toHaveLength(2);
  });

  it("take one line with an atom's label at its end as a structure - CH3NH3+ - but not a word's underline, a line alone, nor one too long", () => {
    // (the editor's label reader, here as it reads these: lib/figure, utils/figures)
    setAtomLabel((t) => ["NH3+", "OMe"].includes(t));
    const words = new Map<string, string>([["116,296", "NH3+"], ["100,290", "OMe"]]);
    const wordsIn = (b: Box) => words.get(`${b[0]},${b[1]}`) ?? "";
    const bond = path([100, 300, 114.4, 300.6]);
    expect(figuresOf([bond, text([116, 296, 138, 305])], wordsIn)).toHaveLength(1);
    expect(figuresOf([path([100, 300, 114.4, 300.6]), text([100, 290, 130, 298])], wordsIn)).toEqual([]);
    expect(figuresOf([bond], wordsIn)).toEqual([]);
    // (a line three bonds long - a rule - with the label at its end: none; nor any, its words not known)
    expect(figuresOf([path([75, 300, 114.4, 300.6]), text([116, 296, 138, 305])], wordsIn)).toEqual([]);
    expect(figuresOf([bond, text([116, 296, 138, 305])])).toEqual([]);
    setAtomLabel(() => false);
  });

  it("join no compounds without an arrow or a + between them: not by a small word, nor by a chain drawn flat", () => {
    // (a small word between two compounds - an atom's label, a number - is no "+")
    const word = text([192, 305, 199, 312]);
    expect(figuresOf([...structureAt(100, 300), word, ...structureAt(210, 300)])).toHaveLength(2);
    // (a chain drawn flat is long and thin, but its bonds slant: no arrow's straight line)
    const chain = [0, 1, 2, 3, 4].map((i) => path([100 + i * 12, 300 + (i % 2) * 7, 112 + i * 12, 307 + (i % 2) * 7]));
    expect(figuresOf([...chain, ...structureAt(185, 300)])).toHaveLength(2);
    // (a compound's label at its end, beside its neighbour 12 points on: the compound's, not the neighbour's - the two apart)
    const label = text([173, 303, 203, 311]);
    expect(figuresOf([...structureAt(100, 300).slice(0, 6), label, ...structureAt(215, 300).slice(0, 6)])).toHaveLength(2);
  });

  it("take a line or two of words under a figure, never a column of them, each line set close under the one before", () => {
    // (each line's words each a thing of its own, as a journal sets them; a line 12 points under the one before, the first 4 under the labels)
    const column = Array.from({ length: 10 }, (_, k) => [text([100, 332 + 12 * k, 130, 342 + 12 * k]), text([135, 332 + 12 * k, 170, 342 + 12 * k])]).flat();
    const figures = figuresOf([...structureAt(100, 300), ...column]);
    expect(figures).toHaveLength(1);
    expect(figures[0][3]).toBe(354);
  });

  it("take all that is written under one compound - a third line, a name wider than a short word 10 points off - and nothing of four lines, nor of a line that runs on past it", () => {
    // (the compound from 91 to 180 across, down to 328 with its labels; each line 8 high, 10 under the one before)
    const under = (n: number, from: number, x0 = 110, x1 = 160) => Array.from({ length: n }, (_, k) => text([x0, from + 10 * k, x1, from + 8 + 10 * k]));
    const foot = (...lines: PageObject[]) => figuresOf([...structureAt(100, 300), ...lines]).map((f) => f[3]);
    expect(foot(...under(3, 332))).toEqual([360]);
    // (62 wide, more than six tenths of the compound, and 10 under it; with its yield under it)
    expect(foot(...under(1, 338, 105, 167))).toEqual([346]);
    expect(foot(...under(2, 338, 105, 167))).toEqual([356]);
    // (more lines: a column of words, of which none is taken that was not)
    expect(foot(...under(4, 338, 105, 167))).toEqual([328]);
    // (a line that begins under the compound and runs on past it, and a word of the next column beside it)
    expect(foot(...under(1, 338, 105, 230))).toEqual([328]);
    expect(foot(...under(1, 338, 105, 167), text([170, 338, 230, 346]))).toEqual([328]);
    // (and none farther off than a number is)
    expect(foot(...under(1, 344, 105, 167))).toEqual([328]);
  });

  it("take no word across a rule between it and the figure - a journal's rule under a scheme - but one past a rule that is not between them", () => {
    const number = text([125, 338, 131, 346]);
    expect(figuresOf([...structureAt(100, 300), number])[0][3]).toBe(346);
    expect(figuresOf([...structureAt(100, 300), number, path([60, 333, 540, 333.5])])[0][3]).toBe(328);
    // (over the figure, a rule between them: the word the other side of it)
    const over = text([125, 286, 131, 294]);
    expect(figuresOf([...structureAt(100, 300), over])[0][1]).toBe(286);
    expect(figuresOf([...structureAt(100, 300), over, path([60, 296.5, 540, 297])])[0][1]).toBe(300);
    // (a rule beside, not under the number: no rule between)
    expect(figuresOf([...structureAt(100, 300), number, path([200, 333, 360, 333.5])])[0][3]).toBe(346);
    // (upright, between the figure and a word beside it)
    const beside = text([186, 306, 196, 314]);
    expect(figuresOf([...structureAt(100, 300), beside])[0][2]).toBe(196);
    expect(figuresOf([...structureAt(100, 300), beside, path([183, 150, 183.5, 450])])[0][2]).toBe(180);
  });

  it("take a word across a line too thick or too short to be a rule, but none across a rule over the width they share, though not over all the figure's", () => {
    const number = text([125, 338, 131, 346]);
    // (3 points thick, a rule being 1.5 at most; 100 long, a rule being 150 at the least: no rule - the number taken)
    expect(figuresOf([...structureAt(100, 300), number, path([60, 332, 540, 335])])[0][3]).toBe(346);
    expect(figuresOf([...structureAt(100, 300), number, path([60, 333, 160, 333.5])])[0][3]).toBe(346);
    // (the figure 91 to 180 across, the number 125 to 131; a rule 110 to 300: over the width they share, not the figure's left end - between them)
    expect(figuresOf([...structureAt(100, 300), number, path([110, 333, 300, 333.5])])[0][3]).toBe(328);
  });

  it("take no column's line of words beside a scheme across two columns, however close", () => {
    const arrow = [path([150, 308, 212, 309]), path([210, 305, 218, 312])];
    const lines = [text([50, 291, 290, 299]), text([305, 291, 545, 299])];
    const figures = figuresOf([...structureAt(60, 300), ...arrow, ...structureAt(238, 300), ...lines, text([0, 0, 595, 10])]);
    expect(figures).toHaveLength(1);
    expect(figures[0][1]).toBe(300);
  });
});


describe("page furniture is no figure: a journal's logo, its banner, its cover thumbnail", () => {
  /** The words of a page of running text, from its top margin to its foot: what makes it as high as a page is. */
  const body = (): PageObject[] => Array.from({ length: 30 }, (_, i) => text([60, 90 + i * 22, 540, 100 + i * 22]));
  const frame = (box: Box): PageObject[] => [path(box)];

  it("is none where a shape lies round words, the words most of what lies in it - a banner, a button", () => {
    const banner: PageObject[] = [...frame([400, 300, 520, 328]), text([420, 308, 470, 320]), text([476, 308, 505, 320])];
    expect(figuresOf([...body(), ...banner, ...structureAt(100, 300)])).toEqual([[91, 300, 180, 328]]);
    // (a frame round a structure, its labels a few of what lies in it, is still a figure)
    const boxed = figuresOf([...body(), path([85, 290, 190, 340]), ...structureAt(100, 300)]);
    expect(boxed).toHaveLength(1);
  });

  it("is none within the header or footer band, as small as a logo - a picture or drawn - but a figure of the page's body is", () => {
    const logo: PageObject = { kind: "image", box: [60, 24, 140, 56] };
    const drawnLogo = [path([60, 30, 90, 50]), path([92, 30, 120, 50]), path([60, 52, 120, 56])];
    const foot: PageObject = { kind: "image", box: [60, 790, 120, 810] };
    const page = [...body(), ...structureAt(100, 300)];
    expect(figuresOf([logo, foot, ...drawnLogo, ...page])).toEqual([[91, 300, 180, 328]]);
    // (a tall thing at the top is the page's own: no logo)
    expect(figuresOf([{ kind: "image", box: [60, 24, 300, 200] }, ...page])).toHaveLength(2);
    // (a page of little: the band is none to speak of)
    expect(figuresOf([logo, ...structureAt(100, 200)])).toHaveLength(2);
  });

  // (the thresholds, each one just over and one just under: a page `high` points high, made so by two short words at its corners, far from the figures)
  const pageOf = (high: number, ...things: PageObject[]): PageObject[] => [text([580, 0, 590, 8]), text([580, high - 8, 590, high]), ...things];

  it("is a logo of 40 points high or less, no more - 41 is a figure", () => {
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 5, 140, 45] }))).toEqual([]);
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 5, 140, 46] }))).toEqual([[60, 5, 140, 46]]);
    // (the same at the foot)
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 955, 140, 995] }))).toEqual([]);
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 954, 140, 995] }))).toEqual([[60, 954, 140, 995]]);
  });

  it("is in the band of a twentieth of the page at the top or the foot: a little lower in, it is the page's own", () => {
    // (the band 50 of 1000: a logo ending at 50 is in it, one ending at 51 is not)
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 10, 140, 50] }))).toEqual([]);
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 11, 140, 51] }))).toEqual([[60, 11, 140, 51]]);
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 950, 140, 985] }))).toEqual([]);
    expect(figuresOf(pageOf(1000, { kind: "image", box: [60, 949, 140, 984] }))).toEqual([[60, 949, 140, 984]]);
  });

  it("is a page of 400 points high or more that has a band: a page of 399 has none", () => {
    // (the band 20 of 400: a logo ending at 18)
    expect(figuresOf(pageOf(400, { kind: "image", box: [60, 2, 140, 18] }))).toEqual([]);
    expect(figuresOf(pageOf(399, { kind: "image", box: [60, 2, 140, 18] }))).toEqual([[60, 2, 140, 18]]);
  });

  it("gives the shapes across the page that it leaves out and no figure meets, for one may be a chain drawn in one line", () => {
    const wide: PageObject = { kind: "path", box: [60, 260, 546, 267] };
    const words = [50, 62, 74].map((y) => text([60, y, 530, y + 9]));
    expect(figuresOf([...words, wide])).toEqual([]);
    expect(shapesAcross([...words, wide], [])).toEqual([wide.box]);
    // (a figure on it - a panel's ground -, a rule, and one less wide, which is a figure itself)
    expect(shapesAcross([...words, wide], [[100, 200, 200, 300]])).toEqual([]);
    expect(shapesAcross([...words, { kind: "path", box: [60, 260, 546, 262] }], [])).toEqual([]);
    expect(shapesAcross([...words, { kind: "path", box: [60, 260, 440, 267] }], [])).toEqual([]);
  });

  it("is a banner only as a path - an image round words is a picture - and where the words are a quarter of it, at the least", () => {
    // (a path 120 by 28 = 3360; its words 70 by 12 = 840, exactly a quarter, are a banner; 69 by 12, a hair less, is a figure)
    const banner = (wide: number, kind: "path" | "image"): PageObject[] => pageOf(800, { kind, box: [400, 300, 520, 328] }, text([410, 308, 410 + wide, 320]));
    expect(figuresOf(banner(70, "path"))).toEqual([]);
    expect(figuresOf(banner(69, "path"))).toHaveLength(1);
    expect(figuresOf(banner(70, "image"))).toHaveLength(1);
  });
});

