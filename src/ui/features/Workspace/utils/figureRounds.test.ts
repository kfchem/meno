// Circles, dots, signs and a chart's lines, read from figures drawn here by hand: none of them is an atom or a bond, and what is drawn at a
// structure and not read is said. Each structure is benzene, or toluene: benzene with one bond to a corner with nothing on it.
import { describe, expect, it } from "vitest";
import { DOT_LARGE, EVEN_RING, MARK_IN_RING, MINUS_BY, ROUND_UNREAD, SIGN_BETWEEN, SIGN_BY, TWO_IN_RING, UNEVEN_LINE } from "../../../../lib/figure/read";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "../../../../lib/figure/drawn";
import { partFormula } from "../chem/formulasWritten";
import { CHART_OUT, figureFrom } from "./figures";

type P = [number, number];
const L = 14.4;
const INK = "#000000ff";
const step = ([x, y]: P, deg: number, n = 1): P => [x + n * L * Math.cos((deg * Math.PI) / 180), y - n * L * Math.sin((deg * Math.PI) / 180)];
const along = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const lines = (pts: P[]): PathStep[] => pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]);
const stroke = (...pts: P[]): FigurePath => ({ fill: null, stroke: INK, width: 0.6, d: lines(pts) });
const round = ([x, y]: P, r: number, n: number, turn = 0): P[] => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos(turn + (2 * Math.PI * i) / n), y + r * Math.sin(turn + (2 * Math.PI * i) / n)]);
/** A circle as four curves, stroked or filled. */
function circle([x, y]: P, r: number, filled = false): FigurePath {
  const k = 0.5523 * r;
  const curves: P[] = [[r, k], [k, r], [0, r], [-k, r], [-r, k], [-r, 0], [-r, -k], [-k, -r], [0, -r], [k, -r], [r, -k], [r, 0]];
  const d: PathStep[] = [["M", x + r, y], ...curves.map(([dx, dy]): PathStep => ["C", x + dx, y + dy]), ["Z"]];
  return filled ? { fill: INK, stroke: null, width: 0, d } : { fill: null, stroke: INK, width: 0.6, d };
}
/** A circle as lines: one path of them, one path each, dashes, or a filled band between two edges. */
const circles = {
  "one path of lines": (c: P, r: number, n: number) => [stroke(...round(c, r, n))],
  "a path for each line": (c: P, r: number, n: number) => round(c, r, n).slice(1).map((p, i) => stroke(round(c, r, n)[i], p)),
  "a filled band": (c: P, r: number, n: number): FigurePath[] => [{ fill: INK, stroke: null, width: 0, d: [...lines(round(c, r + 0.3, n)), ["Z"], ...lines(round(c, r - 0.3, n).reverse()), ["Z"]] }],
};
const word = (text: string, [x, y]: P, size = 10): FigureLetter[] =>
  [...text].map((c, i) => {
    const left = x + (i - 0.5) * 0.72 * size;
    const base = y + 0.36 * size;
    return { c, box: [left + 0.04 * size, base - 0.72 * size, left + 0.68 * size, base], at: [left, base], size };
  });

const C: P = [200, 200];
const hexagon = (c: P): P[] => [90, 30, -30, -90, -150, 150].map((deg) => step(c, deg));
const benzeneAt = (c: P) => {
  const h = hexagon(c);
  return [...h.map((p, i) => stroke(p, h[(i + 1) % 6])), ...[0, 2, 4].map((i) => stroke(along(along(h[i], h[i + 1], 0.14), c, 0.2), along(along(h[i], h[i + 1], 0.86), c, 0.2)))];
};
const benzene = benzeneAt(C);
const corner = hexagon(C)[1];
const methyl = step(corner, 30);
const toluene = [...benzene, stroke(corner, methyl)];

const figure = (paths: FigurePath[], letters: FigureLetter[] = []): FigureDrawn => ({ paths, letters, pictures: [] });
function read(paths: FigurePath[], letters: FigureLetter[] = []) {
  const r = figureFrom(figure(paths, letters), "a".repeat(64), 0);
  if ("none" in r) return { formula: null, said: [r.none], left: undefined, model: undefined, scheme: undefined };
  const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return { formula: partFormula(r.model), said: [...new Set(said)], left: r.left, model: r.model, scheme: r.scheme };
}

describe("a circle drawn in pieces is a circle, no ring of atoms", () => {
  for (const [how, drawn] of Object.entries(circles)) {
    it(`${how}, beside a structure: the structure alone`, () => {
      for (const n of [8, 12, 24, 48, 90]) for (const r of [3, 7, 10]) expect({ n, r, ...read([...toluene, ...drawn([270, 200], r, n)]) }).toMatchObject({ n, r, formula: "C7H8", said: [] });
    });
    it(`${how}, at a bond's end: toluene, and the bead is said`, () => {
      for (const n of [12, 24, 48, 90]) for (const r of [3, 7, 10]) expect({ n, r, ...read([...toluene, ...drawn(step(methyl, 30, r / L), r, n)]) }).toMatchObject({ n, r, formula: "C7H8", said: [ROUND_UNREAD] });
    });
    it(`${how}, in a six-membered ring of single bonds: benzene`, () => {
      const six = [stroke(...hexagon(C), hexagon(C)[0])];
      for (const n of [12, 24, 48]) for (const r of [5, 7, 8.5]) expect({ n, r, ...read([...six, ...drawn(C, r, n)]) }).toMatchObject({ n, r, formula: "C6H6", said: [] });
    });
  }

  it("a circle in lines with a filled piece at each joint is taken out with its pieces: toluene beside it, never a ring of twelve or a propane at each piece", () => {
    const pieces = (c: P, r: number, n: number) => {
      const out = ([x, y]: P, k: number): P => [x + 0.3 * Math.cos((2 * Math.PI * k) / n), y + 0.3 * Math.sin((2 * Math.PI * k) / n)];
      return round(c, r, n).slice(1).map((p, i): FigurePath => ({ fill: INK, stroke: null, width: 0, d: [...lines([p, out(p, i + 0.5), out(p, i + 1.5)]), ["Z"]] }));
    };
    for (const [n, r] of [[12, 3], [12, 7], [24, 7], [36, 10]]) expect({ n, r, ...read([...toluene, ...circles["a path for each line"]([270, 200], r, n), ...pieces([270, 200], r, n)]) }).toMatchObject({ n, r, formula: "C7H8", said: [] });
  });

  it("a circle in dashes in a ring is benzene's too, one much too small is not read and said", () => {
    const six = [stroke(...hexagon(C), hexagon(C)[0])];
    const dashes = (r: number, n: number) => round(C, r, n).slice(0, -1).map((p, i) => stroke(p, along(p, round(C, r, n)[i + 1], 0.55)));
    for (const n of [12, 24]) expect({ n, ...read([...six, ...dashes(8.5, n)]) }).toMatchObject({ n, formula: "C6H6", said: [] });
    expect(read([...six, circle(C, 3)])).toMatchObject({ formula: "C6H12", said: [MARK_IN_RING] });
  });

  it("an open curve in a ring, or short lines strewn in it, are not read and said; a line by one bond too many is said where two double bonds meet", () => {
    const six = [stroke(...hexagon(C), hexagon(C)[0])];
    const open: FigurePath = { fill: null, stroke: INK, width: 0.6, d: [["M", C[0] - 6, C[1]], ["C", C[0] - 6, C[1] - 8], ["C", C[0] + 6, C[1] - 8], ["C", C[0] + 6, C[1]]] };
    const strewn = [[-4, -1, 10], [-1, -4, 70], [3, -2, 130], [4, 2, 40], [0, 4, 100], [-3, 3, 160], [1, 0, 20]].map(([dx, dy, deg]) => stroke([C[0] + dx, C[1] + dy], step([C[0] + dx, C[1] + dy], deg, 0.2)));
    expect(read([...six, open])).toMatchObject({ formula: "C6H12", said: [MARK_IN_RING] });
    expect(read([...six, ...strewn])).toMatchObject({ formula: "C6H12", said: expect.arrayContaining([MARK_IN_RING]) });
    const h = hexagon(C);
    const inner = (i: number) => stroke(along(along(h[i], h[i + 1], 0.2), C, 0.2), along(along(h[i], h[i + 1], 0.8), C, 0.2));
    expect(read([...six, inner(0), inner(1)])).toMatchObject({ formula: "C6H8", said: [TWO_IN_RING] });
    expect(read([...six, inner(0), inner(2)])).toMatchObject({ formula: "C6H8", said: [] });
  });

  it("a circle whose corners lie a little off it is one still, in a ring, beside a structure and at a bond's end", () => {
    // (each corner a twentieth of the radius in or out, in turn by a fixed table)
    const off = [0.05, -0.03, 0.02, -0.05, 0.04, 0, -0.02, 0.05, -0.04, 0.03];
    const shaken = (c: P, r: number, n: number) => {
      const pts = round(c, r, n).slice(0, -1).map(([x, y], i): P => [c[0] + (x - c[0]) * (1 + off[i % 10]), c[1] + (y - c[1]) * (1 + off[i % 10])]);
      return stroke(...pts, pts[0]);
    };
    for (const n of [20, 36, 72]) {
      expect({ n, ...read([stroke(...hexagon(C), hexagon(C)[0]), shaken(C, 8, n)]) }).toMatchObject({ n, formula: "C6H6", said: [] });
      expect({ n, ...read([...toluene, shaken([270, 200], 8, n)]) }).toMatchObject({ n, formula: "C7H8", said: [] });
      expect({ n, ...read([...toluene, shaken(step(methyl, 30, 8 / L), 8, n)]) }).toMatchObject({ n, formula: "C7H8", said: [ROUND_UNREAD] });
    }
  });

  it("a ring of twelve atoms, its sides as long as the bonds, is a ring of atoms still; one of eight short sides is said to be perhaps a circle", () => {
    const sides = (n: number, long: number) => stroke(...round([290, 200], long / 2 / Math.sin(Math.PI / n), n));
    expect(read([...toluene, sides(12, L)])).toMatchObject({ formula: "C19H32", said: [] });
    expect(read([...toluene, sides(8, L)])).toMatchObject({ formula: "C15H24", said: [] });
    expect(read([...toluene, sides(8, 0.74 * L)])).toMatchObject({ formula: "C15H24", said: [EVEN_RING] });
    expect(read([...toluene, sides(24, L)])).toMatchObject({ formula: "C31H56", said: [EVEN_RING] });
  });
});

describe("dots", () => {
  it("a small dot by a corner is its unpaired electron: benzyl, C7H7; a larger one too, and said", () => {
    const by = step(methyl, 90, 0.35);
    expect(read([...toluene, circle(by, 0.8, true)])).toMatchObject({ formula: "C7H7", said: [] });
    expect(read([...toluene, circle(by, 1.6, true)])).toMatchObject({ formula: "C7H7", said: [DOT_LARGE] });
  });

  it("a disc drawn twice over is one: a radical's dot one electron, a line's round joint nothing", () => {
    const dot = circle([methyl[0] + 4, methyl[1] - 3], 1.1, true);
    for (const by of [0, 0.1]) expect({ by, ...read([...toluene, dot, circle([methyl[0] + 4 + by, methyl[1] - 3], 1.1, true)]) }).toMatchObject({ by, formula: "C7H7", said: [] });
    const joints = [...hexagon(C), methyl].map((p) => circle(p, 0.3, true));
    expect(read([...toluene, ...joints])).toMatchObject({ formula: "C7H8", said: [] });
    expect(read([...toluene, ...joints, ...joints])).toMatchObject({ formula: "C7H8", said: [] });
  });

  it("a dot at a bond's end, on a corner of the ring or on a bond is no electron: toluene, and it is said", () => {
    for (const at of [methyl, hexagon(C)[3], along(corner, methyl, 0.5)]) for (const r of [1.3, 1.8, 2.5]) expect({ at, r, ...read([...toluene, circle(at, r, true)]) }).toMatchObject({ at, r, formula: "C7H8", said: [ROUND_UNREAD] });
  });
});

describe("signs by a corner with no label", () => {
  const at = step(methyl, 90, 0.42);
  const minus = (c: P, w: number) => [stroke([c[0] - w, c[1]], [c[0] + w, c[1]])];
  const plus = (c: P, w: number) => [...minus(c, w), stroke([c[0], c[1] - w], [c[0], c[1] + w])];

  it("a sign in a stroked circle, of lines or a letter, is its charge: the benzyl anion and cation", () => {
    for (const [sign, formula] of [[minus(at, 1.8), "C7H7-"], [plus(at, 1.8), "C7H7+"]] as const) expect(read([...toluene, circle(at, 3), ...sign])).toMatchObject({ formula, said: [] });
    for (const [c, formula] of [["\u2212", "C7H7-"], ["+", "C7H7+"]] as const) expect(read([...toluene, circle(at, 3)], word(c, at, 6))).toMatchObject({ formula, said: [] });
  });

  it("a sign alone is its charge, and said; a short line alone is only said", () => {
    for (const [c, formula] of [["\u2212", "C7H7-"], ["+", "C7H7+"]] as const) expect(read(toluene, word(c, at, 6))).toMatchObject({ formula, said: [SIGN_BY] });
    expect(read([...toluene, ...plus(at, 1.8)])).toMatchObject({ formula: "C7H7+", said: [SIGN_BY] });
    expect(read([...toluene, ...minus(at, 1.8)])).toMatchObject({ formula: "C7H8", said: [MINUS_BY] });
  });

  it("a plus between two structures joins them, however close to one: no charge, and said", () => {
    const by = step(methyl, 0, 0.6);
    const r = read([...toluene, ...plus(by, 2), ...benzeneAt([by[0] + 2 * L, 200])]);
    expect(r).toMatchObject({ formula: "C13H14", said: [SIGN_BETWEEN] });
    expect(r.scheme?.pluses).toHaveLength(1);
  });
});

describe("a chart's lines", () => {
  const [x, y, right, top] = [250, 230, 370, 150];
  const axes = [stroke([x, top], [x, y], [right, y])];
  const ticks = [1, 2, 3, 4, 5].map((i) => stroke([x + 20 * i, y], [x + 20 * i, y + 3]));
  const numbers = [1, 2, 3, 4, 5].flatMap((i) => word(String(i), [x + 20 * i, y + 10], 7));
  const up = [22, 48, 30, 61, 40, 66, 35, 52];
  const plot = (n: number, by = 0) => stroke(...up.slice(0, n).map((h, i): P => [x + 6 + (104 * i) / (n - 1), y - h - by]));
  const bars = up.slice(0, 5).map((h, i) => stroke([x + 8 + 20 * i, y], [x + 8 + 20 * i, y - h], [x + 20 + 20 * i, y - h], [x + 20 + 20 * i, y]));
  const squares = up.slice(0, 6).map((h, i) => {
    const [cx, cy] = [x + 6 + (104 * i) / 5, y - h];
    return stroke([cx - 2, cy - 2], [cx + 2, cy - 2], [cx + 2, cy + 2], [cx - 2, cy + 2], [cx - 2, cy - 2]);
  });
  const drawn: Record<string, FigurePath[]> = { "three points": [plot(3)], "five points": [plot(5)], "eight points": [plot(8)], "two plots": [plot(8), plot(5, 9)], "square marks": [plot(6), ...squares], bars };
  const frame = stroke([x, top], [x, y], [right, y], [right, top], [x, top]);
  const marked: Record<string, [FigurePath[], FigureLetter[]]> = { ticks: [ticks, []], numbers: [[], numbers] };

  for (const [mark, [paths, letters]] of Object.entries(marked))
    it(`with ${mark} on its axes, are no bonds: benzene beside it, and no structure without`, () => {
      for (const [name, plots] of Object.entries(drawn)) {
        expect({ name, ...read([...benzene, ...axes, ...paths, ...plots], letters) }).toMatchObject({ name, formula: "C6H6", said: [], left: CHART_OUT });
        expect({ name, ...read([...axes, ...paths, ...plots], letters) }).toMatchObject({ name, formula: null, said: [CHART_OUT] });
        // (framed, only its ${mark} tell it)
        expect({ name, ...read([...benzene, frame, ...paths, ...plots], letters) }).toMatchObject({ name, formula: "C6H6", said: [], left: CHART_OUT });
      }
    });

  it("are said beside a structure with a charge in a circle, too", () => {
    const sign: P = [methyl[0] + 5, methyl[1]];
    const ringed = [circle(sign, 2.6), stroke([sign[0] - 1.5, sign[1]], [sign[0] + 1.5, sign[1]]), stroke([sign[0], sign[1] - 1.5], [sign[0], sign[1] + 1.5])];
    expect(read([...toluene, ...ringed, ...axes, ...ticks, plot(8)])).toMatchObject({ formula: "C7H7+", left: CHART_OUT });
  });

  it("with marks of three to six sides at its points, are no small rings", () => {
    for (const n of [3, 4, 5, 6])
      for (const r of [1.5, 3, 4.5]) {
        const marks = up.slice(0, 6).map((h, i) => stroke(...round([x + 6 + (104 * i) / 5, y - h], r, n, 0.3)));
        expect({ n, r, ...read([...benzene, ...axes, ...ticks, ...marks]) }).toMatchObject({ n, r, formula: "C6H6", said: [], left: CHART_OUT });
      }
  });

  it("with nothing on its axes, are none where its axes are longer than each of its lines and end free", () => {
    for (const n of [3, 5, 8]) expect({ n, ...read([...benzene, ...axes, plot(n)]) }).toMatchObject({ n, formula: "C6H6", said: [], left: CHART_OUT });
  });

  it("leave a structure drawn between the axes as it is: benzene, cyclohexane, butane, ethanol", () => {
    const at: P = [320, 178];
    const a: P = [300, 168];
    const [b, c] = [step(a, 30), step(step(a, 30), -30)];
    const inset: [string, FigurePath[], FigureLetter[]][] = [
      ["C6H6", benzeneAt(at), []],
      ["C6H12", [stroke(...hexagon(at), hexagon(at)[0])], []],
      ["C4H10", [stroke(a, b, c, step(c, 30))], []],
      ["C2H6O", [stroke(a, b, along(b, c, 0.6))], word("OH", c)],
    ];
    const low = stroke([x + 6, y - 5], [x + 30, y - 12], [x + 55, y - 8], [x + 80, y - 19], [x + 110, y - 14]);
    for (const [formula, paths, letters] of inset) expect(read([...axes, ...ticks, low, ...paths], letters)).toMatchObject({ formula, said: [], left: CHART_OUT });
  });

  it("in a frame that nothing tells for a chart's, or with no axes, are read as a chain and said to be perhaps none; a chain drawn as one is not", () => {
    expect(read([...benzene, frame, plot(8)])).toMatchObject({ formula: "C14H24", said: [UNEVEN_LINE] });
    expect(read([...benzene, plot(8)])).toMatchObject({ formula: "C14H24", said: [UNEVEN_LINE] });
    // (a line goes on from the level one's end: no axes)
    expect(read([...benzene, stroke([x, top], [x, y], [right, y], [right + 40, y - 20]), plot(8)]).left).toBeUndefined();
    const zigzag = [30, -30, 30, -30, 30].reduce<P[]>((pts, deg) => [...pts, step(pts[pts.length - 1], deg)], [[260, 200]]);
    expect(read([...benzene, stroke(...zigzag)])).toMatchObject({ formula: "C12H20", said: [] });
    // (as even, but each line twice a bond long)
    const wide = [30, -30, 30].reduce<P[]>((pts, deg) => [...pts, step(pts[pts.length - 1], deg, 2)], [[260, 200]]);
    expect(read([...benzene, stroke(...wide)])).toMatchObject({ formula: "C10H16", said: [UNEVEN_LINE] });
  });

  it("a curve drawn as many short lines is no chain, and does not say how long a bond is", () => {
    const curve = stroke(...Array.from({ length: 40 }, (_, i): P => [260 + 3 * i, 200 - 45 * Math.exp(-(((i - 18) / 7) ** 2))]));
    expect(read([...benzene, curve])).toMatchObject({ formula: "C6H6", said: [] });
  });
});

/** An even ring of `n` atoms, `label` naming those written, its lines cut back by `cut` at each letter. */
function ringOf([x, y]: P, n: number, label: (i: number) => string, cut: number, size = 10): [FigurePath[], FigureLetter[]] {
  const at = round([x, y], L / (2 * Math.sin(Math.PI / n)), n);
  const sides = at.slice(1).map((q, i) => stroke(along(at[i], q, label(i) ? cut / L : 0), along(at[i], q, label((i + 1) % n) ? 1 - cut / L : 1)));
  return [sides, at.slice(0, n).flatMap((p, i) => (label(i) ? word(label(i), p, size) : []))];
}

describe("a ring of atoms with its letters is no circle", () => {
  const crown = (i: number) => (i % 3 ? "" : "O");
  it("a crown ether drawn even beside a structure: both, every atom", () => {
    for (const [n, formula] of [[24, "C23H40O8"], [30, "C27H48O10"]] as const) {
      const [sides, letters] = ringOf([400, 200], n, crown, 5);
      expect({ n, ...read([...toluene, ...sides], letters) }).toMatchObject({ n, formula, said: [] });
    }
  });
  it("alone: the crown ether", () => {
    for (const [n, formula] of [[24, "C16H32O8"], [30, "C20H40O10"]] as const) expect({ n, ...read(...ringOf([400, 200], n, crown, 5)) }).toMatchObject({ n, formula, said: [] });
  });
  it("large letters, the lines short between them: twelve and eighteen atoms beside a structure", () => {
    for (const [n, formula] of [[12, "C15H24O4"], [18, "C19H32O6"]] as const) {
      const [sides, letters] = ringOf([400, 200], n, crown, 7.5, 13);
      expect({ n, ...read([...toluene, ...sides], letters) }).toMatchObject({ n, formula, said: [] });
    }
  });
  it("a dashed circle with a letter in one of its gaps is a circle still", () => {
    const at = round([400, 200], 20, 48);
    const dashes = at.slice(1).flatMap((q, i) => (i % 2 ? [] : [stroke(at[i], q)]));
    const gap: P = [(at[1][0] + at[2][0]) / 2, (at[1][1] + at[2][1]) / 2];
    expect(read([...toluene, ...dashes], word("a", gap, 4)).formula).toBe("C7H8");
  });
});
