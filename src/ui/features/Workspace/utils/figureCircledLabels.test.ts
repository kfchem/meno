// Meno's own drawing of a label with its charge of one in a circle - NMe3+, CO2-, CH(NH3+)CO2- - read back as the same compound: from its lines,
// as a PDF has them, and from its picture at 300 dpi, in every style, at either end of a bond. In the smallest styles a picture's ring is
// some fourteen pixels across, its outline in steps of a pixel, its sign one pixel thick or run together with it. Nothing else in a ring is a sign.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { chargeMarks } from "../../../../lib/figure/charges";
import type { FigureDrawn, FigurePath, PathStep } from "../../../../lib/figure/drawn";
import { readDrawnLabel } from "../../../../lib/figure/structure";
import { tracePicture } from "../../../../lib/figure/trace";
import { readTracedPicture } from "../../../../lib/figure/tracedRead";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { painted } from "../../../../testing/paintedFigure";
import { measured } from "../../../../testing/timeouts";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { FigureSpot, Model } from "../store/types";
import { figureFrom, figureLabels, pictureResult } from "./figures";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];
const STYLES = STYLE_PRESETS.map((p) => p.id);
type Label = { el: string; charge?: number };
/** Three carbons and a label, its bond going right (`way` 1) or left, up or down; `beside`, an ion apart from it. */
const chain = (label: Label, way: 1 | -1, up: 1 | -1, beside?: string): Model => ({
  atoms: [
    ...[label, { el: "C" }, { el: "C" }, { el: "C" }].map((a, i) => ({ id: i + 1, x: way * i * L * 0.866, y: ((i % 2) * up * L) / 2, r: 0.9, ...a })),
    ...(beside ? [{ id: 5, x: way * L * 1.3, y: -2.2 * L, r: 0.9, el: beside }] : []),
  ],
  bonds: [1, 2, 3].map((a) => ({ id: 10 + a, a, b: a + 1, order: 1 })),
}) as Model;
const same = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
const drawn = (m: Model, preset: string): FigureDrawn => {
  const style = { ...styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), chargeCircles: "single" as const };
  return figureOfSvg(drawingSvg(m, aromatic, style, false));
};
/** What a drawing's lines read as, and its picture, its letters given. */
const readings = (f: FigureDrawn): [string, string] => {
  const { pixels, at } = painted(f);
  const traced = readTracedPicture(pixels, at, [], (l) => readDrawnLabel(l, figureLabels, false, true).read, f.letters);
  const both = [figureFrom(f, "0".repeat(64), 1), "none" in traced ? traced : pictureResult(traced, (x, y) => ({ x, y }) as unknown as FigureSpot)];
  return both.map((r) => ("none" in r ? `none: ${r.none}` : same(r.model))) as [string, string];
};

const LABELS: Label[] = [
  ...["NMe3+", "NEt3+", "PPh3+", "SMe2+", "N2+", "CO2-", "SO3-", "PO3H-", "OSO3-", "CH2SO3-", "CH2CO2-", "CH2NMe3+", "CH2CH2NMe3+", "CH2NH3+", "CH2CH2NH3+", "CH(NH3+)CO2-"].map((el) => ({ el })),
  { el: "CH2NMe3", charge: 1 },
  { el: "O", charge: -1 },
];

describe("a label with its charge in a circle, read back from Meno's own drawing", () => {
  it.each(STYLES)("is the compound it was drawn from, from its lines and from its picture, in the style %s", (preset) => {
    for (const label of LABELS)
      for (const way of [1, -1] as const)
        for (const up of [1, -1] as const) {
          const m = chain(label, way, up);
          expect(readings(drawn(m, preset)), `${label.el} ${way} ${up}`).toEqual([same(m), same(m)]);
        }
  }, measured(20000));

  it("an acid with two charges, set first at a left end, is read from its lines, at either end", () => {
    for (const el of ["PO3(2-)", "CH2PO3(2-)", "OPO3(2-)"])
      for (const way of [1, -1] as const) {
        const m = chain({ el }, way, 1);
        expect(readings(drawn(m, "acs"))[0], `${el} ${way}`).toBe(same(m));
      }
  });

  it("a counter-ion apart, BF4- by a diazonium, is read with its charge", () => {
    for (const preset of STYLES) {
      const m = chain({ el: "N2+" }, -1, 1, "BF4-");
      expect(readings(drawn(m, preset))[0], preset).toBe(same(m));
    }
  });
});

describe("what a small ring in a picture holds", () => {
  const INK = "#000000ff";
  const line = (a: [number, number], b: [number, number], width = 0.45): FigurePath => ({ fill: null, stroke: INK, width, d: [["M", ...a], ["L", ...b]] });
  const R = 1.55;
  /** A ring as the smallest style draws one, moved by parts of a pixel, and the lines `within`, in the ring's radius from its middle; a bond by it. */
  const marksOf = (within: [number, number, number, number][], by: number) => {
    const [cx, cy] = [30 + by, 30 + by / 2];
    const round: PathStep[] = Array.from({ length: 49 }, (_, k): PathStep => [k ? "L" : "M", cx + R * Math.cos((k * Math.PI) / 24), cy + R * Math.sin((k * Math.PI) / 24)]);
    const paths = [
      { fill: null, stroke: INK, width: 0.3, d: round },
      ...within.map(([a, b, c, d]) => line([cx + a * R, cy + b * R], [cx + c * R, cy + d * R])),
      line([10, 40], [20, 46]), line([20, 46], [30, 40]), line([30, 40], [40, 46]),
    ];
    const t = tracePicture(painted({ paths, letters: [], pictures: [] }).pixels);
    if (!("shapes" in t)) throw new Error("not traced");
    return chargeMarks(t.shapes, 11.66 * (300 / 72)).map((m) => m.charge);
  };
  const PLACES = [0, 0.05, 0.1, 0.15, 0.2];

  it("is a plus or a minus, wherever the pixels fall, its sign clear of the ring or touching it", () => {
    for (const long of [0.6, 0.75, 0.95])
      for (const by of PLACES) {
        expect(marksOf([[-long, 0, long, 0], [0, -long, 0, long]], by), `+ ${long} ${by}`).toEqual([1]);
        expect(marksOf([[-long, 0, long, 0]], by), `- ${long} ${by}`).toEqual([-1]);
      }
    // (a plus whose one bar touches: never a minus)
    for (const up of [0.4, 0.5, 0.6]) for (const by of PLACES) for (const m of marksOf([[-0.95, 0, 0.95, 0], [0, -up, 0, up]], by)) expect(m, `${up} ${by}`).toBe(1);
  }, measured(1_650));

  it("is no sign where it is a letter, a bar upright, or nothing", () => {
    const LETTERS: Record<string, [number, number, number, number][]> = {
      nothing: [],
      X: [[-0.6, -0.6, 0.6, 0.6], [-0.6, 0.6, 0.6, -0.6]],
      T: [[-0.6, -0.6, 0.6, -0.6], [0, -0.6, 0, 0.7]],
      H: [[-0.5, -0.7, -0.5, 0.7], [0.5, -0.7, 0.5, 0.7], [-0.5, 0, 0.5, 0]],
      N: [[-0.5, 0.7, -0.5, -0.7], [-0.5, -0.7, 0.5, 0.7], [0.5, 0.7, 0.5, -0.7]],
      L: [[-0.4, -0.7, -0.4, 0.6], [-0.4, 0.6, 0.5, 0.6]],
    };
    for (const [name, lines] of Object.entries(LETTERS)) for (const by of PLACES) expect(marksOf(lines, by), `${name} ${by}`).toEqual([]);
  }, measured(1_050));
});
