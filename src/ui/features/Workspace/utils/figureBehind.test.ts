/**
 * A colour laid behind a structure - a wide line under a bond, a filled area under all of it - is no bond, and hides none: Meno's own drawing
 * with such a colour under it, in every style, is the molecule it was drawn from. A bold bond is drawn in the bonds' own colour, and stays one.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { shapesOf, type FigureDrawn, type FigurePath, type PathStep, type Point } from "../../../../lib/figure/drawn";
import { BOLD_BAR } from "../../../../lib/figure/structure";
import { figureOfSvg } from "../../../../testing/drawnFigure";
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
const YELLOW = "#ffe066ff";
const BLUE = "#80d0ffff";

const pointsOf = (p: FigurePath): Point[] => p.d.flatMap((s: PathStep) => (s[0] === "Z" ? [] : [{ x: s[1], y: s[2] }]));
const apart = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const under = (figure: FigureDrawn, ...paths: FigurePath[]): FigureDrawn => ({ ...figure, paths: [...paths, ...figure.paths] });

function drawn(smiles: string, preset: string, change = (m: Model) => m): { model: Model; figure: FigureDrawn } {
  const model = change(drawnFromSmiles(smiles) as Model);
  const style = styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]);
  return { model, figure: figureOfSvg(drawingSvg(model, aromatic, style, false)) };
}

/** Where a model's atoms are in its figure, and how long a bond is there: the one shift that lays the most of its bonds on lines of the figure. */
function placed(model: Model, figure: FigureDrawn): { at: (id: number) => Point; bond: number } {
  const lines = figure.paths.flatMap((p): [Point, Point][] => {
    const at = pointsOf(p);
    return p.stroke && !p.fill ? at.slice(1).map((q, i) => [at[i], q]) : [];
  });
  const bond = Math.max(...lines.map(([a, b]) => apart(a, b)));
  const atom = new Map(model.atoms.map((a) => [a.id, a]));
  const ends = model.bonds.map((b) => [atom.get(b.a)!, atom.get(b.b)!]);
  const k = bond / Math.max(...ends.map(([a, b]) => apart(a, b)));
  const shifts = lines.flatMap(([p, q]) => ends.flatMap(([a, b]) => [[a, b], [b, a]].filter(([c, d]) => apart({ x: p.x + (d.x - c.x) * k, y: p.y - (d.y - c.y) * k }, q) < 0.02 * bond).map(([c]): Point => ({ x: p.x - c.x * k, y: p.y + c.y * k }))));
  const alike = (s: Point) => shifts.filter((t) => apart(s, t) < 0.02 * bond).length;
  const shift = shifts.reduce((m, s) => (alike(s) > alike(m) ? s : m));
  return { at: (id) => ({ x: shift.x + atom.get(id)!.x * k, y: shift.y - atom.get(id)!.y * k }), bond };
}

/** What a figure is read as: its formula, all that is said of it, and whether it is the molecule drawn. */
function told(figure: FigureDrawn, model: Model): [string, string[], boolean] {
  const r = figureFrom(figure, "a".repeat(64), 0);
  if ("none" in r) return [r.none, [], false];
  const said = [...r.model.atoms, ...r.model.bonds].flatMap((x) => (x.unsure as { said: string[] } | undefined)?.said ?? []);
  return [partFormula(r.model), [...said, ...(r.left ? [r.left] : [])], identityOfDrawn(r.model).text === identityOfDrawn(model).text];
}

const STRUCTURES = [
  ["trans-1,2-dimethylcycloheptane", "C[C@H]1CCCCC[C@@H]1C", "C9H18"],
  ["(3R,4R)-3,4-dimethylhexane", "CC[C@H](C)[C@@H](C)CC", "C8H18"],
  ["3-methylpent-1-en-4-yne", "C[C@H](C=C)C#C", "C6H8"],
  ["alanine", "N[C@@H](C)C(=O)O", "C3H7NO2"],
  ["(1R,2S)-2-chlorocyclohexanol", "O[C@@H]1CCCC[C@@H]1Cl", "C6H11ClO"],
] as const;

describe("a highlight behind a bond is no bond, and hides none", () => {
  for (const [name, smiles, formula] of STRUCTURES) {
    it(`reads ${name} as ${formula} with a wide line under any of its bonds, and under every other one`, { timeout: measured(3000) }, () => {
      for (const { id } of STYLE_PRESETS) {
        const { model, figure } = drawn(smiles, id);
        const { at, bond } = placed(model, figure);
        // (each bond by itself - a line, two lines, a wedge, a hashed bond - and every other one)
        const marked = [...model.bonds.map((b) => [b]), model.bonds.filter((_, i) => i % 2 === 0)];
        for (const wide of [0.5, 0.9])
          for (const on of marked) {
            const colour = on.map((b): FigurePath => ({ fill: null, stroke: YELLOW, width: wide * bond, d: [["M", at(b.a).x, at(b.a).y], ["L", at(b.b).x, at(b.b).y]] }));
            expect([id, wide, ...told(under(figure, ...colour), model)]).toEqual([id, wide, formula, [], true]);
          }
      }
    });
  }

  it("reads alanine with one wide line under two bonds that meet, one of them its wedge", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("N[C@@H](C)C(=O)O", id);
      const { at, bond } = placed(model, figure);
      const wedge = model.bonds.find((b) => b.stereo === "up")!;
      const centre = wedge.narrow!;
      const others = model.bonds.filter((b) => b !== wedge && [b.a, b.b].includes(centre));
      expect([id, others.length]).toEqual([id, 2]);
      for (const o of others) {
        const colour: FigurePath = { fill: null, stroke: YELLOW, width: 0.3 * bond, d: [wedge.a === centre ? wedge.b : wedge.a, centre, o.a === centre ? o.b : o.a].map((i, k): PathStep => [k ? "L" : "M", at(i).x, at(i).y]) };
        expect([id, ...told(under(figure, colour), model)]).toEqual([id, "C3H7NO2", [], true]);
      }
    }
  });

  it("reads a bond as it is on a highlight in two halves of two colours, though it stops short of the label the second half runs on to", { timeout: measured(3000) }, () => {
    for (const [smiles, formula] of [["C[C@H](F)Cl", "C2H4ClF"], ["CC#N", "C2H3N"], ["O[C@@H]1CCCC[C@@H]1Cl", "C6H11ClO"], ["CCO", "C2H6O"]] as const)
      for (const { id } of STYLE_PRESETS) {
        const { model, figure } = drawn(smiles, id);
        const { at, bond } = placed(model, figure);
        const labelled = model.bonds.filter((b) => [b.a, b.b].some((i) => model.atoms.find((x) => x.id === i)!.el !== "C"));
        for (const o of labelled)
          for (const [wide, share] of [[0.64, 0.25], [0.8, 0.4], [0.5, 0.5], [0.8, 0.75]] as const) {
            const [p, q] = [at(o.a), at(o.b)];
            const m = { x: p.x + (q.x - p.x) * share, y: p.y + (q.y - p.y) * share };
            const half = (from: Point, to: Point, stroke: string): FigurePath => ({ fill: null, stroke, width: wide * bond, d: [["M", from.x, from.y], ["L", to.x, to.y]] });
            expect([id, o.id, wide, ...told(under(figure, half(p, m, YELLOW), half(m, q, BLUE)), model)]).toEqual([id, o.id, wide, formula, [], true]);
          }
      }
  });

  const [a, b]: Point[] = [{ x: 100, y: 100 }, { x: 114.4, y: 100 }];
  const line = (p: Point, q: Point, width: number, stroke: string): FigurePath => ({ fill: null, stroke, width, d: [["M", p.x, p.y], ["L", q.x, q.y]] });
  const widths = (...paths: FigurePath[]) => shapesOf({ paths, letters: [], pictures: [] }).strokes.map((s) => s.w);

  it("keeps a wide coloured line with but a short line or two on it: it may be the bond's only one", () => {
    const short = (x: number) => line({ x, y: 100 }, { x: x + 3, y: 100 }, 0.6, "#000000ff");
    expect(widths(line(a, b, 4, YELLOW), short(100))).toContain(4);
    expect(widths(line(a, b, 4, YELLOW), short(100), short(108))).toContain(4);
    expect(widths(line(a, b, 4, YELLOW), line(a, b, 0.6, "#000000ff"))).toEqual([0.6]);
  });

  it("takes a highlight in pieces end to end for one, and no line that is not of it", () => {
    // (the bond's line goes on for a quarter of the second piece, past the first one's end: over half of the whole)
    const thin = line(a, { x: 107.4, y: 100 }, 0.6, "#000000ff");
    const on = (x: number, y = 100): Point => ({ x, y });
    const first = line(a, on(105), 4, YELLOW);
    expect(widths(first, line(on(105), b, 4, BLUE), thin)).toEqual([0.6]);
    // (in three, in either order, and each drawn twice)
    const three = [line(a, on(103), 4, YELLOW), line(on(103), on(107), 4, BLUE), line(on(107), b, 4, YELLOW)];
    expect(widths(...three, thin)).toEqual([0.6]);
    expect(widths(thin, ...[...three].reverse(), ...three)).toEqual([0.6]);
    // (another way, another width, a gap between them: two lines, and one of them may be the bond's own)
    const stays = (...paths: FigurePath[]) => expect(Math.max(...widths(...paths, thin))).toBeGreaterThanOrEqual(4);
    stays(first, line(on(105), on(113.4, 101.1), 4, BLUE));
    stays(first, line(on(105), b, 5, BLUE));
    stays(first, line(on(106), b, 4, BLUE));
    // (the line on it of a piece's own colour: a bold bond in halves, its middle line drawn on it)
    const bold = shapesOf({ paths: [first, line(on(105), b, 4, "#000000ff"), thin], letters: [], pictures: [] }).strokes;
    expect(bold.some((x) => x.w === 4 && Math.min(x.a.x, x.b.x) === 100)).toBe(true);
    // (the bond under less than half of the whole)
    stays(first, line(on(105), on(125), 4, BLUE));
    // (in more pieces than a highlight has: a scale of colours)
    const scale = Array.from({ length: 9 }, (_, i) => line(on(100 + 10 * i), on(110 + 10 * i), 4, i % 2 ? YELLOW : BLUE));
    expect(Math.max(...widths(...scale, line(a, on(155), 0.6, "#000000ff")))).toBe(4);
  });

  it("keeps a wide line that only crosses a bond, and a frame whose one side lies along a bond by chance", () => {
    const thin = line(a, b, 0.6, "#000000ff");
    // (at a slant, though the bond lies near its middle all along)
    expect(widths(line({ x: 100, y: 97.6 }, { x: 114, y: 102.4 }, 12, YELLOW), thin)).toContain(12);
    // (a bold bond, its own middle line drawn on it in its colour)
    expect(widths(line(a, b, 4, "#000000ff"), thin)).toContain(4);
    const [c, d]: Point[] = [{ x: 114.4, y: 130 }, { x: 100, y: 130 }];
    const frame = [[a, b], [b, c], [c, d], [d, a]].map(([p, q]) => line(p, q, 4, YELLOW));
    expect(widths(...frame, thin).filter((w) => w === 4)).toHaveLength(4);
    // (two highlights that meet at an atom are two, each along its own bond)
    expect(widths(line(a, b, 4, YELLOW), line(b, c, 4, YELLOW), thin, line(b, c, 0.6, "#000000ff"))).toEqual([0.6, 0.6]);
    // (and a frame's side that meets it in another colour is no part of it)
    expect(widths(line(a, b, 4, YELLOW), line(b, c, 4, "#c0c0c0ff"), thin)).toEqual([4, 0.6]);
  });
});

describe("a coloured ground behind a structure is no bond, and hides none", () => {
  for (const [name, smiles, formula] of STRUCTURES)
    it(`reads ${name} as ${formula} on a coloured ground`, { timeout: measured(1500) }, () => {
      for (const { id } of STYLE_PRESETS) {
        const { model, figure } = drawn(smiles, id);
        const at = [...figure.paths.flatMap(pointsOf), ...figure.letters.flatMap((l) => [{ x: l.box[0], y: l.box[1] }, { x: l.box[2], y: l.box[3] }])];
        const [x0, x1] = [Math.min(...at.map((p) => p.x)), Math.max(...at.map((p) => p.x))];
        const [y0, y1] = [Math.min(...at.map((p) => p.y)) - 6, Math.max(...at.map((p) => p.y)) + 6];
        // (beside it no more than round it, and far to its sides: a band across a page)
        for (const aside of [6, 80]) {
          const ground: FigurePath = { fill: YELLOW, stroke: null, width: 0, d: [["M", x0 - aside, y0], ["L", x1 + aside, y0], ["L", x1 + aside, y1], ["L", x0 - aside, y1], ["Z"]] };
          expect([id, aside, ...told(under(figure, ground), model)]).toEqual([id, aside, formula, [], true]);
        }
      }
    });

  it("reads acetonitrile on a band wider than the molecule is long, its methyl's bond no other half of the band's line", { timeout: measured(1000) }, () => {
    for (const { id } of STYLE_PRESETS)
      for (const ink of [YELLOW, "#c0c0c0ff"]) {
        const { model, figure } = drawn("CC#N", id);
        const { at } = placed(model, figure);
        const [y, xs] = [at(model.atoms[0].id).y, model.atoms.map((a) => at(a.id).x)];
        const band: FigurePath = { fill: null, stroke: ink, width: 65, d: [["M", Math.min(...xs) - 30, y], ["L", Math.max(...xs) + 36, y]] };
        expect([id, ink, ...told(under(figure, band), model)]).toEqual([id, ink, "C2H3N", [], true]);
      }
  });

  it("takes a line in two colours for one where its halves are as wide as each other or up to twice, and no wider", () => {
    const half = (stroke: string, width: number, x: number): FigurePath => ({ fill: null, stroke, width, d: [["M", x, 100], ["L", x + 10, 100]] });
    const lines = (width: number) => shapesOf({ paths: [half("#000000ff", 1, 100), half("#ff0000ff", width, 110)], letters: [], pictures: [] }).strokes.length;
    expect([1, 1.9, 2.1, 6].map(lines)).toEqual([1, 1, 2, 2]);
  });

  it("only with three pieces of the drawing on it, and none across its edge", () => {
    const line = (x: number, y: number, long: number): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", x, y], ["L", x + long, y]] });
    const band = (y0: number, y1: number): FigurePath => ({ fill: YELLOW, stroke: null, width: 0, d: [["M", 100, y0], ["L", 150, y0], ["L", 150, y1], ["L", 100, y1], ["Z"]] });
    const wide = (...paths: FigurePath[]) => shapesOf({ paths: [band(100, 110), ...paths], letters: [], pictures: [] }).strokes.filter((s) => s.w > 1).length;
    const three = [line(105, 102, 9), line(120, 107, 9), line(135, 102, 9)];
    expect(wide(...three)).toBe(0);
    expect(wide(...three.slice(1))).toBe(1);
    expect(wide(...three, line(145, 107, 9))).toBe(1);
  });
});

describe("a bar or a frame's side beside a structure is no bond of it in silence", () => {
  const GREY = "#c0c0c0ff";
  const bar = (stroke: string, width: number, ...pts: Point[]): FigurePath => ({ fill: null, stroke, width, d: pts.map((p, i): PathStep => [i ? "L" : "M", p.x, p.y]) });
  const off = (p: Point, d: number, deg: number): Point => ({ x: p.x + d * Math.cos((deg * Math.PI) / 180), y: p.y - d * Math.sin((deg * Math.PI) / 180) });
  /** The thinnest line of a figure: how wide, and its colour. */
  const lineOf = (figure: FigureDrawn) => figure.paths.filter((p) => p.stroke && !p.fill).reduce((m, p) => (p.width < m.width ? p : m));
  /** The way out of a structure at an atom of one bond. */
  const outward = (model: Model, id: number) => {
    const b = model.bonds.find((x) => x.a === id || x.b === id)!;
    const [a, o] = [id, b.a === id ? b.b : b.a].map((i) => model.atoms.find((x) => x.id === i)!);
    return (Math.atan2(a.y - o.y, a.x - o.x) * 180) / Math.PI;
  };

  it("says a line far thicker than a bold bond, or thick and of another colour, that goes on from a methyl", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("CCCC", id);
      const { at, bond } = placed(model, figure);
      const [p, way] = [at(1), outward(model, 1) - 60];
      const { width: w, stroke: ink } = lineOf(figure);
      for (const [colour, width] of [[ink!, 6 * w], [GREY, 3 * w]] as const) {
        const [formula, said] = told(under(figure, bar(colour, Math.max(width, 0.14 * bond), p, off(p, bond, way))), model);
        expect([id, colour, formula, said]).toEqual([id, colour, "C5H12", [BOLD_BAR]]);
      }
      // (a bold bond as one is drawn, in the bonds' own colour: a bond)
      expect([id, ...told(under(figure, bar(ink!, Math.max(3 * w, 0.14 * bond), p, off(p, bond, way))), model).slice(0, 2)]).toEqual([id, "C5H12", []]);
    }
  });

  it("says a line as thick as a bold bond that joins the two ends of propane, for it is longer than any bond", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("CCC", id);
      const { at, bond } = placed(model, figure);
      const { width, stroke } = lineOf(figure);
      expect([id, ...told(under(figure, bar(stroke!, Math.max(3 * width, 0.14 * bond), at(1), at(3))), model).slice(0, 2)]).toEqual([id, "C3H6", [BOLD_BAR]]);
    }
  });

  it("says the sides of a triangle drawn thick round alanine, longer than any bold bond", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("N[C@@H](C)C(=O)O", id);
      const { at, bond } = placed(model, figure);
      const c = at(2);
      const [p, q, r] = [90, 210, 330].map((deg) => off(c, 3 * bond, deg));
      const [formula, said] = told(under(figure, bar(GREY, 0.3 * bond, p, q, r, p)), model);
      if (formula !== "C3H7NO2") expect([id, said.length > 0]).toEqual([id, true]);
    }
  });

  it("keeps the bonds of cyclohexanol a bar far wider than they are lies on, in their own colour or grey", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("OC1CCCCC1", id);
      const { at, bond } = placed(model, figure);
      const { stroke } = lineOf(figure);
      const [p, q] = [at(4), at(5)];
      const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      const way = (Math.atan2(p.y - q.y, q.x - p.x) * 180) / Math.PI;
      for (const ink of [stroke!, GREY])
        for (const turn of [20, 45, 90]) {
          const [formula] = told(under(figure, bar(ink, 0.6 * bond, off(m, 1.6 * bond, way + turn), off(m, 1.6 * bond, way + turn + 180))), model);
          expect([id, ink, turn, formula]).toEqual([id, ink, turn, "C6H12O"]);
        }
    }
  });

  it("says a frame drawn far thicker than the bonds, joined to the structure or apart from it", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("OCC", id);
      const { at, bond } = placed(model, figure);
      const { width, stroke } = lineOf(figure);
      const p = at(3);
      // (and one apart from it in a colour of its own, where it is drawn no thicker than a bold bond)
      const apart = off(p, 4 * bond, outward(model, 3));
      for (const [from, ink, times] of [[p, stroke!, 5], [apart, stroke!, 5], [apart, GREY, 2.5]] as const) {
        const side = outward(model, 3) - 60;
        const hexagon = [0, 60, 120, 180, 240].reduce<Point[]>((pts, deg) => [...pts, off(pts[pts.length - 1], 1.2 * bond, side + deg)], [from]);
        const [, said] = told(under(figure, bar(ink, times * width, ...hexagon, from)), model);
        expect([id, ink, [...new Set(said)]]).toEqual([id, ink, [BOLD_BAR]]);
      }
    }
  });

  it("says a thick hexagon of another colour beside propane drawn as two wedges, with no line to tell it by", () => {
    for (const { id } of STYLE_PRESETS) {
      const { figure } = drawn("CCC", id, (m) => ({ ...m, bonds: m.bonds.map((b) => ({ ...b, a: 2, b: b.a === 2 ? b.b : b.a, stereo: "up" as const })) }));
      const plain = drawn("CCC", id);
      const { bond } = placed(plain.model, plain.figure);
      const at = figure.paths.flatMap(pointsOf);
      const from = { x: Math.max(...at.map((p) => p.x)) + 3 * bond, y: at[0].y };
      const hexagon = [0, 60, 120, 180, 240].reduce<Point[]>((pts, deg) => [...pts, off(pts[pts.length - 1], bond, deg)], [from]);
      const read = (ink: string, width: number) => {
        const [formula, said] = told(under(figure, bar(ink, width * bond, ...hexagon, from)), plain.model);
        return [formula, [...new Set(said)]];
      };
      expect([id, read(GREY, 0.3)]).toEqual([id, ["C9H20", [BOLD_BAR]]]);
      // (no thicker than a bond is drawn, or in the wedges' own colour: a ring)
      expect([id, read(GREY, 0.05)]).toEqual([id, ["C9H20", []]]);
      expect([id, read(figure.paths[0].fill!, 0.3)]).toEqual([id, ["C9H20", []]]);
    }
  });

  it("says nothing of butane drawn in thick lines beside a thin arrow and a thin rule, nor of a bold bond beside a molecule in thinner lines", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("CCCC", id);
      const { at, bond } = placed(model, figure);
      const { width, stroke } = lineOf(figure);
      const thick = { ...figure, paths: figure.paths.map((x) => (x.stroke ? { ...x, width: 5 * x.width } : x)) };
      const o = off(at(4), 4 * bond, 0);
      const tip = off(o, 3 * bond, 0);
      const more = [bar(stroke!, width, o, tip), bar(stroke!, width, off(tip, 0.4 * bond, 150), tip, off(tip, 0.4 * bond, 210)), bar(stroke!, width, off(o, 3 * bond, 270), off(tip, 3 * bond, 270))];
      const [formula, said] = told({ ...thick, paths: [...thick.paths, ...more] }, model);
      expect([id, formula, said]).toEqual([id, "C4H10", []]);
      // (a bold bond beside propane drawn in lines a third as wide: bold by the lines it hangs together with)
      const bold = bar(stroke!, Math.max(3 * width, 0.14 * bond), at(1), off(at(1), bond, outward(model, 1) - 60));
      const propane = bar(stroke!, width / 3, o, off(o, bond, 30), off(off(o, bond, 30), bond, -30));
      const both = told({ ...figure, paths: [...figure.paths, bold, propane] }, model);
      expect([id, both[0], both[1]]).toEqual([id, "C8H20", []]);
      // (nor of all of butane drawn so bold, propane and a rule thinner still beside it: the rule tells nothing of a molecule's lines)
      const heavy = { ...figure, paths: figure.paths.map((x) => (x.stroke ? { ...x, width: Math.max(3 * x.width, 0.14 * bond) } : x)) };
      const q = off(o, 3 * bond, 270);
      const three = told({ ...heavy, paths: [...heavy.paths, bar(stroke!, width, o, off(o, bond, 30), off(off(o, bond, 30), bond, -30)), bar(stroke!, width / 3, q, off(q, bond, 0))] }, model);
      expect([id, three[1].includes(BOLD_BAR)]).toEqual([id, false]);
      // (nor of a bond in a colour of its own that is wider than a hairline, and still a line)
      const hair = { ...figure, paths: figure.paths.map((x) => (x.stroke ? { ...x, width: 0.03 * bond } : x)) };
      const tail = bar(GREY, 0.1 * bond, at(1), off(at(1), bond, outward(model, 1) - 60));
      expect([id, ...told({ ...hair, paths: [...hair.paths, tail] }, model).slice(0, 2)]).toEqual([id, "C5H12", []]);
    }
  });

  it("reads cyclooctanol beside a thick zigzag of long lines, which is said: they say nothing of how long its bonds are, and it is no circle", () => {
    for (const { id } of STYLE_PRESETS) {
      const { model, figure } = drawn("OC1CCCCCCC1", id);
      const { at, bond } = placed(model, figure);
      const xs = model.atoms.map((a) => at(a.id).x);
      const start = { x: Math.max(...xs) + 3 * bond, y: at(1).y };
      const zigzag = [30, -30, 30, -30].reduce<Point[]>((pts, deg) => [...pts, off(pts[pts.length - 1], 5.5 * bond, deg)], [start]);
      const { width, stroke } = lineOf(figure);
      const [formula, said] = told(under(figure, bar(stroke!, 5 * width, ...zigzag)), model);
      expect([id, formula, said.includes(BOLD_BAR)]).toEqual([id, "C13H28O", true]);
    }
  });

  it("reads butane-2,3-diol with a circle drawn round its middle bond as it is: the bond is no minus in a ring", () => {
    for (const { id } of STYLE_PRESETS) {
      // (its letters set large for its bonds, as many a figure has them: the ring of a charge is as large as those are)
      const plain = drawn("C[C@H](O)[C@@H](C)O", id);
      const large = plain.figure.letters.map((l) => ({ ...l, size: 1.4 * l.size }));
      const { model, figure } = { ...plain, figure: { ...plain.figure, letters: large } };
      const { at, bond } = placed(model, figure);
      const [p, q] = [at(2), at(4)];
      const c = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      const [r, k] = [0.56 * bond, 0.5523 * 0.56 * bond];
      const round = [[r, 0], [r, k], [k, r], [0, r], [-k, r], [-r, k], [-r, 0], [-r, -k], [-k, -r], [0, -r], [k, -r], [r, -k], [r, 0]];
      const { width, stroke } = lineOf(figure);
      const circle: FigurePath = { fill: null, stroke, width: 3 * width, d: [...round.map(([x, y], i): PathStep => [i ? "C" : "M", c.x + x, c.y + y]), ["Z"]] };
      const [formula, , same] = told(under(figure, circle), model);
      expect([id, formula, same]).toEqual([id, "C4H10O2", true]);
    }
  });
});
