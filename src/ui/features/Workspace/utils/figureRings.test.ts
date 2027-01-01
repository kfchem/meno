/**
 * The filled pieces that round off a drawing's joints: a ring drawn alone, or a chain with narrow corners, has more of them than bonds. Each is read
 * from Meno's drawing of it, in every style, turned and mirrored, as the molecule it was drawn from; and a wedge with a thick
 * line's end beside it - a bar, a band, a highlight - stays the bond it is.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { shapesOf, type FigureDrawn, type FigureLetter, type FigurePath } from "../../../../lib/figure/drawn";
import { EVEN_RING, figureBond, UNEVEN_LINE } from "../../../../lib/figure/read";
import { BOLD_BAR, LONG_OPEN, WEDGE_OPEN } from "../../../../lib/figure/structure";
import { figureOfSvg, letterAt } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/formulasWritten";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];

type Place = (x: number, y: number, i: number) => [number, number];
const asDrawn: Place = (x, y) => [x, y];

/** Meno's drawing of a structure in a style, its atoms where `place` has them, turned, and mirrored where `flip`. */
function drawn(smiles: string, preset: string, turn: number, flip: boolean, place = asDrawn): { model: Model; figure: FigureDrawn } {
  const plain = drawnFromSmiles(smiles) as Model;
  const [c, s, f] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180), flip ? -1 : 1];
  const atoms = plain.atoms.map((a, i) => {
    const [x, y] = place(a.x, a.y, i);
    return { ...a, x: f * x * c - y * s, y: f * x * s + y * c };
  });
  const model = { ...plain, atoms };
  const style = styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]);
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, style, false)) };
}

/** What a figure is read as: its formula, and all that is said of it. */
function told(figure: FigureDrawn): { formula: string; said: string[]; model: Model } {
  const r = figureFrom(figure, "a".repeat(64), 0);
  if ("none" in r) throw new Error(r.none);
  const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return { formula: partFormula(r.model), said: [...said, ...(r.left ? [r.left] : [])], model: r.model };
}

/** Whether a structure is read as itself in every style and three ways round, and nothing said of it but `said`. */
function readsInEveryStyle(smiles: string, formula: string, place?: Place, said?: string): void {
  for (const { id } of STYLE_PRESETS)
    for (const [turn, flip] of [[0, false], [13, true], [100, false]] as const) {
      const { model, figure } = drawn(smiles, id, turn, flip, place);
      const r = told(figure);
      expect([id, turn, r.formula, [...new Set(r.said)]]).toEqual([id, turn, formula, said ? [said] : []]);
      expect(identityOfDrawn(r.model).text).toBe(identityOfDrawn(model).text);
    }
}

/** A ring of `n` even about its middle, its bonds 1.5 long; pressed flat to `q` of its height. */
const even = (n: number, q = 1): Place => (_x, _y, i) => {
  const [turn, r] = [(2 * Math.PI * i) / n, 0.75 / Math.sin(Math.PI / n)];
  return [r * Math.cos(turn), q * r * Math.sin(turn)];
};
/** A chain's atoms up and down, its corners `deg` wide, its bonds 1.5 long. */
const zigzag = (deg: number): Place => (_x, _y, i) => [i * 1.5 * Math.sin((deg * Math.PI) / 360), i % 2 ? 1.5 * Math.cos((deg * Math.PI) / 360) : 0];

// (a ring of sixteen even about its middle, and a chain of narrow corners, no label on either: a circle or a chart's line may be drawn so, and that is said)
const RINGS: [string, string, string, Place?, string?][] = [
  ["cycloheptane", "C1CCCCCC1", "C7H14"],
  ["cyclooctane", "C1CCCCCCC1", "C8H16"],
  ["cyclooctatetraene", "C1=CC=CC=CC=C1", "C8H8"],
  ["1,5-cyclooctadiene", "C1CC=CCCC=C1", "C8H12"],
  ["the tropylium ion", "[CH+]1C=CC=CC=C1", "C7H7+"],
  ["methylcyclooctane", "CC1CCCCCCC1", "C9H18"],
  ["azulene", "c1ccc2cccc2cc1", "C10H8"],
  ["two rings of seven", "C1CCCCCC1.C1CCCCCC1", "C14H28"],
  ["cyclononane, an even ring", "C1CCCCCCCC1", "C9H18", even(9)],
  ["cyclodecane, an even ring", "C1CCCCCCCCC1", "C10H20", even(10)],
  ["cyclohexadecane, an even ring", "C1CCCCCCCCCCCCCCC1", "C16H32", even(16), EVEN_RING],
  ["cyclopentane pressed flat", "C1CCCC1", "C5H10", even(5, 0.5)],
  ["cyclohexane pressed flat", "C1CCCCC1", "C6H12", even(6, 0.5)],
  ["cyclodecane pressed flat", "C1CCCCCCCCC1", "C10H20", even(10, 0.5)],
  ["a chain of five with corners of 42 degrees", "CCCCC", "C5H12", zigzag(42), UNEVEN_LINE],
  ["a chain of five with corners of 30 degrees", "CCCCC", "C5H12", zigzag(30), UNEVEN_LINE],
];

describe("a structure with more joints than bonds, its corners' pieces no wedges", () => {
  for (const [name, smiles, formula, place, said] of RINGS)
    it(`reads ${name} as ${formula} in every style`, { timeout: measured(1500) }, () => readsInEveryStyle(smiles, formula, place, said));

  it("reads an even ring of 24 or 30 as the ring where its corners have pieces, as the four styles draw it that round off each joint, and says it may be a circle; in Meno's and in Slides, whose lines end round and need no pieces, no structure is read, and that is said", { timeout: measured(1500) }, () => {
    const unread: string[] = [];
    for (const n of [24, 30])
      for (const { id, style } of STYLE_PRESETS) {
        const { figure } = drawn(`C1${"C".repeat(n - 1)}1`, id, 0, false, even(n));
        expect([n, id, shapesOf(figure).wedges.length > 0]).toEqual([n, id, style.ends !== "round"]);
        if (style.ends === "round") {
          // (nothing but lines all round: as a circle drawn in short lines is, and read as no more)
          unread.push(`${id} ${n}`);
          expect([n, id, figureFrom(figure, "a".repeat(64), 0)]).toEqual([n, id, { none: "No structure is drawn there." }]);
        } else expect([n, id, told(figure).formula, [...new Set(told(figure).said)]]).toEqual([n, id, `C${n}H${2 * n}`, [EVEN_RING]]);
      }
    expect(unread).toEqual(["meno 24", "slides 24", "meno 30", "slides 30"]);
  });
});

describe("a ring among other bonds, read as before", () => {
  // (these guard what the pieces must not move: a ring whose bonds are the more by themselves, and one beside another structure)
  for (const [name, smiles, formula] of [
    ["cyclopentane", "C1CCCC1", "C5H10"],
    ["cyclohexane", "C1CCCCC1", "C6H12"],
    ["guaiazulene", "CC(C)c1ccc(C)c2ccc(C)c2c1", "C15H18"],
    ["benzocycloheptene", "C1CCc2ccccc2CC1", "C11H14"],
    ["a ring of eight beside ethanol", "C1CCCCCCC1.CCO", "C10H22O"],
    ["azulene beside benzene", "c1ccc2cccc2cc1.c1ccccc1", "C16H14"],
  ] as const)
    it(`reads ${name} as ${formula} in every style`, { timeout: measured(1500) }, () => readsInEveryStyle(smiles, formula));
});

type At = [number, number];
const BOND = 14.4;
const to = ([x, y]: At, deg: number, n = 1): At => [x + n * BOND * Math.cos((deg * Math.PI) / 180), y - n * BOND * Math.sin((deg * Math.PI) / 180)];
const line = (width: number, ...pts: At[]): FigurePath => ({ fill: null, stroke: "#000000ff", width, d: pts.map(([x, y], i) => [i ? "L" : "M", x, y]) });
/** A filled wedge from a point, as wide as asked at its far end. */
const wedge = (p: At, q: At, wide = 2.4): FigurePath => {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [nx, ny] = [((-wide / 2) * (q[1] - p[1])) / d, ((wide / 2) * (q[0] - p[0])) / d];
  return { fill: "#000000ff", stroke: null, width: 0, d: [["M", ...p], ["L", q[0] + nx, q[1] + ny], ["L", q[0] - nx, q[1] - ny], ["Z"]] };
};
/** A label's letters in a row, the middle of the first at a point; a digit small and low. */
function label(text: string, [x, y]: At): FigureLetter[] {
  const out: FigureLetter[] = [];
  let left = NaN;
  for (const c of text) {
    const digit = /\d/.test(c);
    const [size, foot] = [digit ? 7 : 10, digit ? y + 5.6 : y + 3.6];
    const room = letterAt(c, 0, foot, size).loose![2];
    if (Number.isNaN(left)) left = x - room / 2;
    out.push(letterAt(c, left, foot, size));
    left += room;
  }
  return out;
}

describe("pieces slimmer than a joint's own shape", () => {
  /** An even ring in lines 1.8 wide, at each joint two pieces from its middle, outward and inward, 1.6 long and 0.68 wide. */
  const ring = (n: number) => {
    const turn = 360 / n;
    const at = Array.from({ length: n }, (_, i): At => to([300, 300], turn * i, 1 / (2 * Math.sin(Math.PI / n))));
    return [...at.map((p, i) => line(1.8, p, at[(i + 1) % n])), ...at.flatMap((p, i) => [0, 180].map((side) => wedge(p, to(p, turn * i + side, 1.6 / BOND), 0.68)))];
  };

  it("are no wedges where a drawing has them at five joints and more", () => {
    for (const [n, formula] of [[7, "C7H14"], [8, "C8H16"], [9, "C9H18"]] as const) expect([n, told({ paths: ring(n), letters: [], pictures: [] }).formula]).toEqual([n, formula]);
  });

  it("are no wedges where they are slivers, as at the three corners of a chain drawn nearly straight", () => {
    const at: At[] = [[100, 300]];
    for (const deg of [10, -10, 10, -10]) at.push(to(at[at.length - 1], deg));
    const pieces = at.slice(1, 4).flatMap((p) => [90, 270].map((side) => wedge(p, to(p, side, 0.95 / BOND), 0.35)));
    expect(told({ paths: [line(1.8, ...at), ...pieces], letters: [], pictures: [] }).formula).toBe("C5H12");
  });
});

describe("a wedge with a thick line's end beside it is a bond", () => {
  const c: At = [300, 300];
  const thick = (width: number, from: number, long: number, deg: number) => line(width, to(c, deg, from / BOND), to(c, deg, (from + long) / BOND));
  /** Bonds round one carbon: a filled wedge, a line, or six lines across - a hash - each, to a label or a methyl. */
  const around = (bonds: [number, "wedge" | "line" | "hash", string][]) => ({
    paths: bonds.flatMap(([deg, kind, text]) => {
      const end = to(c, deg, text ? 0.58 : 1);
      const across = (i: number) => [90, -90].map((side) => to(to(c, deg, ((i + 0.5) / 6) * (text ? 0.58 : 1)), deg + side, (0.2 * (i + 1)) / BOND));
      if (kind === "hash") return Array.from({ length: 6 }, (_, i) => line(0.6, ...across(i)));
      return [kind === "wedge" ? wedge(c, end) : line(0.6, c, end)];
    }),
    letters: bonds.flatMap(([deg, , text]) => (text ? label(text, to(c, deg)) : [])),
  });
  const amino = around([[30, "wedge", "OH"], [150, "line", "NH2"]]);
  const chloro = around([[30, "wedge", "F"], [150, "wedge", "Cl"], [270, "wedge", ""]]);
  const read = (f: { paths: FigurePath[]; letters: FigureLetter[] }, ...more: FigurePath[]) => told({ paths: [...f.paths, ...more], letters: f.letters, pictures: [] });

  it("aminomethanol beside a bar: one wedge, one line, both to labels", () => {
    expect(read(amino)).toMatchObject({ formula: "CH5NO", said: [] });
    for (const [width, from, long, deg] of [[7, 0, 60, 45], [7, 2, 80, 10], [7, 6, 80, 10], [9, 6, 80, 10], [12, 12, 60, 10]] as const)
      expect([width, from, read(amino, thick(width, from, long, deg)).formula]).toEqual([width, from, "CH5NO"]);
  });

  it("1-chloro-1-fluoroethane beside a band: its three bonds wedges, two to labels", () => {
    expect(read(chloro)).toMatchObject({ formula: "C2H4ClF", said: [] });
    for (const [width, from, long, deg] of [[7, 6, 60, 10], [9, 6, 60, 10], [9, 12, 80, 10], [12, 12, 60, 45]] as const)
      expect([width, from, read(chloro, thick(width, from, long, deg)).formula]).toEqual([width, from, "C2H4ClF"]);
  });

  it("1-chloro-1-fluoroethane, its chlorine on a hash, a bar over the fluorine's wedge as wide as sixteen lines: a bond read of the bar is said, for the hash's lines are the bonds' width", () => {
    const hashed = around([[30, "wedge", "F"], [150, "hash", "Cl"], [270, "line", ""]]);
    // (a wedge and a hash with a plain bond, 120 degrees apart each, state no side for the fourth: so said)
    expect(read(hashed)).toMatchObject({ formula: "C2H4ClF", said: [WEDGE_OPEN] });
    for (const width of [10, 11]) expect([width, read(hashed, thick(width, 6, 80, 10)).said.includes(BOLD_BAR)]).toEqual([width, true]);
  });

  it("1-chloro-1-fluoroethane, its chlorine on a hash, a thick curve of short pieces past its carbon: a piece in line with the hash's lines is none of them", () => {
    const hashed = around([[30, "wedge", "F"], [150, "hash", "Cl"], [270, "line", ""]]);
    const curve = [2, 3.4].map((far) => { const m = to(c, 330, far / BOND); return line(3, to(m, 60, 0.6 / BOND), to(m, 240, 0.6 / BOND)); });
    for (const n of [1, 2]) expect([n, read({ ...hashed, paths: [...hashed.paths, ...curve.slice(0, n)] }).formula]).toEqual([n, "C2H4ClF"]);
  });

  it("isobutane and neopentane without a letter, a thick bar over them", () => {
    const butane = around([[30, "wedge", ""], [150, "wedge", ""], [270, "wedge", ""]]);
    for (const [width, from] of [[12, 2], [12, 6], [16, 12]] as const) expect([width, from, read(butane, thick(width, from, 80, 90)).formula]).toEqual([width, from, "C4H10"]);
    const neo = around([[0, "wedge", ""], [90, "wedge", ""], [180, "wedge", ""], [270, "line", ""]]);
    const small: At = [380, 300];
    const propane = line(0.6, small, to(small, 30, 0.5), to(to(small, 30, 0.5), -30, 0.5));
    // (a bar from the neopentane's own middle is a fifth bond of it: it is left out and said, never read with the bar for the bond the bar covers)
    for (const width of [12, 16]) {
      const { formula, said } = read(neo, propane, thick(width, 0, 60, 45));
      expect([width, formula, said.some((x) => x.startsWith("A structure of this figure was left out"))]).toEqual([width, "C3H8", true]);
    }
  });

  it("1-chloro-1-fluoroethane with a bar beside each of its three bonds' far ends: one line's end at each, no joint", () => {
    const beside = (width: number) => [30, 150, 270].map((deg) => line(width, to(to(c, deg), deg + 20, 3 / BOND), to(to(c, deg), deg + 20, 2 + 3 / BOND)));
    for (const width of [9, 12]) expect([width, read(chloro, ...beside(width)).formula]).toEqual([width, "C2H4ClF"]);
  });

  it("1-chloro-1-fluoroethane at the corner of a thick frame, where two lines end", () => {
    // (the wedge's tip lies by the ends of two alike lines, as a joint's piece does, but at this one corner only)
    for (const width of [7, 9]) {
      const [p, q] = [to(c, 230, 3 / BOND), to(to(c, 230, 3 / BOND), 185, 2.5)];
      const [r, s] = [to(q, 275, 2.5), to(p, 275, 2.5)];
      expect([width, read(chloro, line(width, p, q), line(width, q, r), line(width, r, s), line(width, s, p)).formula]).toEqual([width, "C2H4ClF"]);
    }
  });

  it("fluoroform beside propane, a bar at its carbon: no arrow with a fluorine's bond for its head, and a bond far too long said", () => {
    const fluoroform = around([[0, "wedge", "F"], [120, "wedge", "F"], [240, "line", "F"]]);
    const o: At = [420, 300];
    const propane = line(0.6, o, to(o, 30), to(to(o, 30), -30));
    expect(read(fluoroform, propane)).toMatchObject({ formula: "C4H9F3", said: [] });
    // (on the carbon, five and a half bonds long: read as a bond of it, and said)
    for (const width of [0.6, 1, 4]) expect(read(fluoroform, propane, thick(width, 0, 5.5 * BOND, 200))).toMatchObject({ formula: "C5H11F3", said: [LONG_OPEN] });
    // (off it, as long as a bond and nearly as wide)
    expect(read(fluoroform, propane, thick(12, 12, BOND, 200)).formula).toBe("C4H9F3");
  });

  it("aminomethanol and propane, each of their two wedges with a bar bent round its wide end: two lines end at both", () => {
    const bent = (f: ReturnType<typeof around>, end: number, width: number, past: number) =>
      read(f, ...[30, 150].map((deg) => {
        const corner = to(c, deg, end + past / BOND);
        return line(width, to(corner, deg - 45, 40 / BOND), corner, to(corner, deg + 45, 40 / BOND));
      }));
    const both = around([[30, "wedge", "OH"], [150, "wedge", "NH2"]]);
    for (const [width, past] of [[5, 2.5], [12, 10.8]] as const) expect([width, bent(both, 0.58, width, past).formula]).toEqual([width, "CH5NO"]);
    const propane = around([[30, "wedge", ""], [150, "wedge", ""]]);
    for (const [width, past] of [[8, 4], [8, 7.2], [10, 5], [12, 6]] as const) expect([width, past, bent(propane, 1, width, past).formula]).toEqual([width, past, "C3H8"]);
  });

  it("2,2,3,3-tetramethylbutane, four methyls on wedges half as wide as long, beside smaller propanes: its bonds' length is the figure's", () => {
    const b = to(c, 0);
    const small = (at: At) => line(0.6, at, to(at, 30, 0.5), to(to(at, 30, 0.5), -30, 0.5));
    for (const wide of [2.4, 7.5, 9]) {
      const four = [line(0.6, to(c, 120), c, b, to(b, 60)), ...[180, 240].map((deg) => wedge(c, to(c, deg), wide)), ...[0, 300].map((deg) => wedge(b, to(b, deg), wide))];
      const paths = [...four, small([400, 260]), small([400, 300])];
      expect([wide, read({ paths, letters: [] }).formula]).toEqual([wide, "C14H34"]);
      expect(figureBond(shapesOf({ paths, letters: [], pictures: [] }), [])).toBeCloseTo(BOND);
    }
  });

  it("2,2,3,3-tetramethylbutane, a straight bar at each of its four wedges, beside smaller propanes: one line ends at each", () => {
    const b = to(c, 0);
    const wedges = [[c, 180], [c, 240], [b, 0], [b, 300]] as const;
    const small = (at: At) => line(0.6, at, to(at, 30, 0.5), to(to(at, 30, 0.5), -30, 0.5));
    const paths = [line(0.6, to(c, 120), c, b, to(b, 60)), ...wedges.map(([p, deg]) => wedge(p, to(p, deg), 7.5)), small([400, 260]), small([400, 300]), small([400, 340])];
    const bars = wedges.map(([p, deg]) => line(8, to(p, deg, 1 + 4 / BOND), to(p, deg, 1 + 24 / BOND)));
    const bond = (all: FigurePath[]) => figureBond(shapesOf({ paths: all, letters: [], pictures: [] }), []);
    expect(bond(paths)).toBeCloseTo(BOND);
    expect(bond([...paths, ...bars])).toBeCloseTo(BOND);
  });

  it("methanol of one wedge, half as wide as long, a bar bent round its wide end: the one such joint of the drawing", () => {
    const methanol = { paths: [wedge(c, to(c, 30, 0.58), 4.4)], letters: label("OH", to(c, 30)) };
    const corner = to(c, 30, 0.58 + 2.5 / BOND);
    expect(read(methanol)).toMatchObject({ formula: "CH4O", said: [] });
    for (const width of [5, 8]) expect([width, read(methanol, line(width, to(corner, -15, 40 / BOND), corner, to(corner, 75, 40 / BOND))).formula]).toEqual([width, "CH4O"]);
  });
});
