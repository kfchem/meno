/**
 * A highlight - a wide line in a colour, laid behind a bond - is no bond, and hides none: Meno's own drawing with such a colour under it, in
 * every style, is the molecule it was drawn from. A bold bond is drawn in the bonds' own colour, and stays one.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { shapesOf, type FigureDrawn, type FigurePath, type PathStep, type Point } from "../../../../lib/figure/drawn";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { measured } from "../../../../testing/timeouts";
import { partFormula } from "../chem/cleanUp";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];
const YELLOW = "#ffe066ff";

const pointsOf = (p: FigurePath): Point[] => p.d.flatMap((s: PathStep) => (s[0] === "Z" ? [] : [{ x: s[1], y: s[2] }]));
const apart = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const under = (figure: FigureDrawn, ...paths: FigurePath[]): FigureDrawn => ({ ...figure, paths: [...paths, ...figure.paths] });

function drawn(smiles: string, preset: string): { model: Model; figure: FigureDrawn } {
  const model = drawnFromSmiles(smiles) as Model;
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

  const [a, b]: Point[] = [{ x: 100, y: 100 }, { x: 114.4, y: 100 }];
  const line = (p: Point, q: Point, width: number, stroke: string): FigurePath => ({ fill: null, stroke, width, d: [["M", p.x, p.y], ["L", q.x, q.y]] });
  const widths = (...paths: FigurePath[]) => shapesOf({ paths, letters: [], pictures: [] }).strokes.map((s) => s.w);

  it("keeps a wide coloured line with but a short line or two on it: it may be the bond's only one", () => {
    const short = (x: number) => line({ x, y: 100 }, { x: x + 3, y: 100 }, 0.6, "#000000ff");
    expect(widths(line(a, b, 4, YELLOW), short(100))).toContain(4);
    expect(widths(line(a, b, 4, YELLOW), short(100), short(108))).toContain(4);
    expect(widths(line(a, b, 4, YELLOW), line(a, b, 0.6, "#000000ff"))).toEqual([0.6]);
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
  });
});
