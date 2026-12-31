/**
 * The circle of a ring bound by its face to a metal, an ellipse in perspective, where one of the ring's atoms has a label: the N of an
 * azaferrocene, the P of a phosphaferrocene. It stops short of the letters as a bond does, by the style's label clearance (0.16 of the
 * letters' size, where the style says none) and half its line. Distances are measured here from the letters' own outlines, point by point.
 */
import { describe, expect, it } from "vitest";
import { gdiToSvg, plusToSvg } from "../../../scripts/figure/written/emfToSvg";
import { drawingLayout, drawingSvg } from "../../ui/features/Workspace/fileActions";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { layoutEmf } from "./emf";
import { circlePoints, labelHulls, labelSetOf, type Circle, type LayoutOptions, type TextItem, type Vec2 } from "./layout2d";
import { ACS_1996, MENO, type DrawingStyle } from "./style";

const NONE = { aromaticEnabled: false, aromaticRings: {} };
const STYLES = [["ACS 1996", ACS_1996], ["Meno", MENO]] as const;
// (a regular five-ring of bonds 1.8 long, seen from a little above: its short way 0.4 of its long one)
const R = 0.9 / Math.sin(Math.PI / 5);
/** A metal under a ring of these atoms, the first two at the front - right, then left -, the rest on round it. */
const bound = (els: readonly string[]): Drawn => ({
  atoms: [
    ...els.map((el, k) => ({ el, x: R * Math.sin(((1 - 2 * k) * Math.PI) / 5), y: -0.4 * R * Math.cos(((1 - 2 * k) * Math.PI) / 5) })),
    { el: "Fe", x: 0, y: 1.8 },
    { el: "*", x: 0, y: 0 },
  ].map((a, i) => ({ id: i + 1, r: 0.9, ...a })),
  bonds: [
    ...els.map((_, k) => ({ id: 20 + k, a: k + 1, b: ((k + 1) % 5) + 1, order: 1 as const, stereo: "none" as const })),
    { id: 30, a: 6, b: 7, order: 1 as const, stereo: "none" as const, coordination: true, endpoints: [1, 2, 3, 4, 5] },
  ] as Drawn["bonds"],
});
const laid = (part: Drawn, style: DrawingStyle) => drawingLayout(part, NONE, style) as { layout: { circles: Circle[]; texts: TextItem[] }; opts: LayoutOptions };

/** How far `p` is from the nearest letter of the ring's labels, their outlines walked in steps of a hundredth of an edge; within one, 0. */
function offLetters(p: Vec2, texts: readonly TextItem[], opts: LayoutOptions): number {
  let least = Infinity;
  for (const t of texts.filter((x) => x.text !== "Fe"))
    for (const hull of labelHulls(t, t.fontPx, labelSetOf(opts))) {
      const at = hull.map((q) => ({ x: t.x + q.x, y: t.y + q.y }));
      const sides = at.map((q, i) => (at[(i + 1) % at.length].x - q.x) * (p.y - q.y) - (at[(i + 1) % at.length].y - q.y) * (p.x - q.x));
      if (sides.every((s) => s >= 0) || sides.every((s) => s <= 0)) return 0;
      at.forEach((q, i) => {
        const n = at[(i + 1) % at.length];
        for (let k = 0; k <= 100; k++) least = Math.min(least, Math.hypot(q.x + ((n.x - q.x) * k) / 100 - p.x, q.y + ((n.y - q.y) * k) / 100 - p.y));
      });
    }
  return least;
}
const room = (opts: LayoutOptions) => (opts.labelMarginPx ?? 0.16 * opts.fontPx) + opts.lineWidthPx / 2;
const round = (els: string) => bound(els.split(""));

describe("the circle of a ring bound by its face, by a label of the ring's", () => {
  it.each(STYLES.flatMap(([name, style]) => ["NCCCC", "CNCCC", "PCCCC", "CPCCC"].map((els) => [name, els, style] as const)))(
    "stops short of it at both its ends, and is drawn all the rest of the way: %s, %s",
    (_, els, style) => {
      const { layout, opts } = laid(round(els), style);
      expect(layout.texts.map((t) => t.text).sort()).toEqual(["Fe", els.replace(/C/g, "")].sort());
      expect(layout.circles).toHaveLength(1);
      const [c] = layout.circles;
      const drawn = circlePoints(c, 200).map((p) => offLetters(p, layout.texts, opts));
      expect(Math.min(...drawn)).toBeGreaterThan(room(opts) - 1e-6);
      for (const end of [drawn[0], drawn[200]]) expect(end).toBeCloseTo(room(opts), 3);
      // (what is left out is all of it nearer than that, and less than a third of the way round)
      const [from, to] = c.arc!;
      const left = circlePoints({ ...c, arc: [to, from + 2 * Math.PI] }, 50).slice(1, -1);
      expect(Math.max(...left.map((p) => offLetters(p, layout.texts, opts)))).toBeLessThan(room(opts) + 1e-6);
      expect(to - from).toBeGreaterThan((4 * Math.PI) / 3);
    },
  );

  it("is two parts between two of them at the front", () => {
    const { layout, opts } = laid(round("NNCCC"), MENO);
    expect(layout.circles).toHaveLength(2);
    for (const c of layout.circles) expect(Math.min(...circlePoints(c, 100).map((p) => offLetters(p, layout.texts, opts)))).toBeGreaterThan(room(opts) - 1e-6);
  });

  it.each(STYLES)("is whole where no label is in its way, a ring of carbons or an N at its side: %s", (_, style) => {
    for (const els of ["CCCCC", "CCNCC", "CCCCN"]) {
      const [c, ...more] = laid(round(els), style).layout.circles;
      expect(more, els).toEqual([]);
      expect("arc" in c, els).toBe(false);
      expect([c.r, c.squash], els).toEqual([expect.closeTo(R / 2, 9), expect.closeTo(0.4, 9)]);
    }
  });

  it("is whole in a benzene and a pyridine, drawn flat", () => {
    const six = (el: string): Drawn => ({
      atoms: Array.from({ length: 6 }, (_, k) => ({ id: k + 1, x: 1.8 * Math.sin((k * Math.PI) / 3), y: 1.8 * Math.cos((k * Math.PI) / 3), r: 0.9, el: k ? "C" : el })),
      bonds: Array.from({ length: 6 }, (_, k) => ({ id: 20 + k, a: k + 1, b: ((k + 1) % 6) + 1, order: (1 + (k % 2)) as 1 | 2, stereo: "none" as const })),
    });
    for (const el of ["C", "N"]) {
      const { circles } = drawingLayout(six(el), { aromaticEnabled: true, aromaticRings: {} }, MENO).layout;
      expect(circles.map(({ r, arc }) => [r, arc])).toEqual([[expect.closeTo(0.9, 9), undefined]]);
    }
  });

  it("is written so in a picture: a curve in an SVG, a line of points in both drawings of an EMF, from the one end to the other", () => {
    const part = round("NCCCC");
    const { layout, opts } = laid(part, MENO);
    const [c] = layout.circles;
    const svg = drawingSvg(part, NONE, MENO) as string;
    expect(svg).not.toContain("<ellipse");
    const paths = [...svg.matchAll(/<path d="M([^"Z]*C[^"Z]*)" fill="none"/g)].map((m) => m[1].split(/[ C]/).map(Number));
    expect(paths).toHaveLength(1);
    const pts = Array.from({ length: paths[0].length / 2 }, (_, i) => ({ x: paths[0][2 * i], y: -paths[0][2 * i + 1] }));
    const ends = circlePoints(c, 1);
    [pts[0], pts[pts.length - 1]].forEach((p, i) => (expect(p.x).toBeCloseTo(ends[i].x, 9), expect(p.y).toBeCloseTo(ends[i].y, 9)));
    // (each piece of the curve on the ellipse at its middle, to a thousandth of its size)
    for (let i = 0; i + 3 < pts.length; i += 3) {
      const at = (k: "x" | "y") => (pts[i][k] + 3 * pts[i + 1][k] + 3 * pts[i + 2][k] + pts[i + 3][k]) / 8 - c.c[k];
      expect(Math.hypot(at("x") / c.r, at("y") / (c.r * c.squash!))).toBeCloseTo(1, 3);
    }
    const { emf } = layoutEmf(layout as never, opts);
    for (const [form, drawn] of [["gdi", gdiToSvg(emf)], ["plus", plusToSvg(emf)]] as const) {
      const line = [...drawn.matchAll(/<polyline points="([^"]+)"/g)].map((m) => m[1].split(" ").map((p) => p.split(",").map(Number))).filter((l) => l.length > 40);
      expect(line, form).toHaveLength(1);
      const [a, b] = [line[0][0], line[0][line[0].length - 1]];
      // (open: its ends apart, as the ellipse's are)
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]), form).toBeGreaterThan(1);
    }
  });
});

describe("the circle of a structure shown magnified", () => {
  /** Benzene, each atom shown `k` times as large: its places as many times apart. */
  const benzene = (k: number): Drawn => ({
    atoms: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, r: 0.9, el: "C", x: 1.8 * k * Math.sin((i * Math.PI) / 3), y: 1.8 * k * Math.cos((i * Math.PI) / 3), ...(k === 1 ? {} : { magnified: k }) })),
    bonds: Array.from({ length: 6 }, (_, i) => ({ id: 20 + i, a: i + 1, b: ((i + 1) % 6) + 1, order: (i % 2 ? 1 : 2) as 1 | 2, stereo: "none" as const })),
  });
  const ON = { aromaticEnabled: true, aromaticRings: { "1-2-3-4-5-6": true } };
  const width = (tag: string) => Number(/stroke-width="([^"]+)"/.exec(tag)![1]);
  it.each(STYLES)("has a line as wide as the bonds there are: %s", (_, style) => {
    for (const k of [1, 1.5, 3]) {
      const svg = drawingSvg(benzene(k), ON, style);
      const [ring, bond] = [/<(?:circle|ellipse)[^>]*stroke-width[^>]*>/.exec(svg)![0], /<line[^>]*stroke-width[^>]*>/.exec(svg)![0]];
      expect(width(ring) / width(bond), `${k} times`).toBeCloseTo(1, 6);
      const { layout, opts } = drawingLayout(benzene(k), ON, style);
      const as = plusToSvg(layoutEmf(layout as never, opts).emf);
      const pens = [...as.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
      // (every pen of it, the circle's and the bonds', one width)
      expect(Math.max(...pens) / Math.min(...pens), `${k} times, as a metafile`).toBeCloseTo(1, 2);
    }
  });
});
