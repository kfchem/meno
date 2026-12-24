import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { ACS_LABEL_SET, createSVG, labelHulls, labelSetOf, placeLabel, runsPlaces, runsWidth, type LabelSet, type PlacedRun, type TextRun } from "./layout2d";
import { emfPlusRecords, layoutEmf } from "./emf";
import { labelFont, letterPlaces, readGlyphs, registerGlyphs } from "./labelFonts";
import { readKerning } from "./kerning";
import { ACS_1996, MENO, type DrawingStyle } from "./style";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { drawingLayout } from "../../ui/features/Workspace/fileActions";
import type { Model } from "../../ui/features/Workspace/store/types";

// A count after a closing bracket, set as near to it as PPh3's 3 is to its h - the bracket bends away from it - on the page, whose
// labels `placeLabel` sets, in the SVG the PDF is printed from, and in the EMF.

type P = { x: number; y: number };
const toSegment = (p: P, a: P, b: P) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const apart = (a: P[], b: P[]) => Math.min(...[[a, b], [b, a]].flatMap(([s, t]) => s.flatMap((p) => t.map((q, i) => toSegment(p, q, t[(i + 1) % t.length])))));

/** The gap between the count `runs[k]` and the letter before it, from ink to ink, in ems of the label. */
function gapAt(runs: readonly PlacedRun[], k: number, set: LabelSet): number {
  const font = labelFont(set.fontFamily);
  const ink = (ch: string, x: number, y: number, size: number) => font.hull(ch).map((p) => ({ x: x + p.x * size, y: y + p.y * size }));
  const before = runs[k - 1];
  const letters = [...before.text];
  const x = before.x + letters.slice(0, -1).reduce((w, ch) => w + font.advance(ch) * before.size, 0);
  return apart(ink(letters[letters.length - 1], x, before.y, before.size), ink([...runs[k].text][0], runs[k].x, runs[k].y, runs[k].size)) / before.size;
}

const L = NOMINAL_BOND_LENGTH;
/** A carbon and the group `name` on it, as the drawing lays them out in `style`. */
function drawn(name: string, style: DrawingStyle) {
  const model: Model = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }, { id: 2, x: L, y: 0, r: 0.9, el: name }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] };
  const { layout, opts } = drawingLayout(model, { aromaticEnabled: false, aromaticRings: {} }, style);
  const set = labelSetOf(opts);
  const label = layout.texts.find((t) => t.atom != null)!;
  const runs = placeLabel(label, opts.fontPx, set);
  return { layout, opts, set, runs, count: runs.findIndex((r) => r.sub) };
}

describe.each([["the ACS style, in Arial", ACS_1996], ["Meno's own, in IBM Plex Sans", MENO]] as const)("a count after a closing bracket, in %s", (_, style) => {
  it.each([["P(OMe)3", "3"], ["Si(CH3)3", "3"], ["Al(OiPr)3", "3"], ["B(OH)2", "2"], ["N(TMS)2", "2"], ["Ge(CH3)4", "4"]])("%s's stands as near to its bracket as the same count stands to an h", (name, count) => {
    const { runs, set } = drawn(name, style);
    const k = runs.length - 1;
    expect(runs.map((r) => r.text).join("")).toBe(name);
    expect(runs[k]).toMatchObject({ text: count, sub: true });
    expect(runs[k - 1].text.endsWith(")")).toBe(true);
    const measure = placeLabel({ x: 0, y: 0, text: `Ph${count}`, fontPx: 1, runs: [{ text: "Ph" }, { text: count, sub: true }] }, 1, set);
    expect(gapAt(runs, k, set)).toBeCloseTo(gapAt(measure, 1, set), 4);
  });

  it("PPh3's own is where its letters' widths have it, and so is a count within the brackets", () => {
    const { runs, set } = drawn("PPh3", style);
    const font = labelFont(set.fontFamily);
    const wide = (r: PlacedRun) => [...r.text].reduce((w, ch) => w + font.advance(ch) * r.size, 0);
    expect(runs[1].x - runs[0].x).toBeCloseTo(wide(runs[0]), 9);
    const group = drawn("Si(CH3)3", style).runs;
    const inner = group.findIndex((r) => r.sub);
    expect(group[inner].x - group[inner - 1].x).toBeCloseTo(wide(group[inner - 1]), 9);
  });

  it("is in one place on the page, in an SVG and in an EMF", () => {
    const { layout, opts, runs } = drawn("P(OMe)3", style);
    const svg = [...createSVG(layout, opts).matchAll(/<text x="([-\d.e]+)"[^>]*>([^<]*)</g)];
    expect(svg.map((m) => m[2])).toEqual(runs.map((r) => r.text));
    svg.forEach((m, i) => expect(Number(m[1])).toBeCloseTo(runs[i].x, 9));
    const { emf } = layoutEmf(layout, opts, new Uint8Array());
    // (each piece's text, and where its first letter starts)
    const written = emfPlusRecords(emf).filter((r) => r.type === 0x4036).map(({ data }) => {
      const n = data.getUint32(12, true);
      return { text: String.fromCharCode(...Array.from({ length: n }, (_u, i) => data.getUint16(16 + 2 * i, true))), x: data.getFloat32(16 + 2 * n, true) };
    });
    const at = (text: string) => written.find((w) => w.text.startsWith(text))!.x;
    const lines = emfPlusRecords(emf).find((r) => r.type === 0x400d)!.data;
    const line = layout.lines[0];
    // (the picture's own scale, off its one bond)
    const scale = (lines.getFloat32(12, true) - lines.getFloat32(4, true)) / (line.x2 - line.x1);
    expect((at("3") - at("P")) / scale).toBeCloseTo(runs[runs.length - 1].x - runs[0].x, 2);
  });
});

describe("a group whose letters are drawn nearer together", () => {
  const plex = readFileSync(new URL("../../assets/fonts/IBMPlexSans-Regular.ttf", import.meta.url));
  const bytes = plex.buffer.slice(plex.byteOffset, plex.byteOffset + plex.byteLength) as ArrayBuffer;
  registerGlyphs("Kerned Count Sans", readGlyphs(parse(bytes), readKerning(bytes)));
  const set = { ...ACS_LABEL_SET, fontFamily: "Kerned Count Sans" };
  it("has its count, and its letters' outlines, where they are drawn: (o-Tol)3P, whose o is drawn under the bar of its T", () => {
    const runs: TextRun[] = [{ text: "(" }, { text: "o", italic: true }, { text: "-Tol)" }, { text: "3", sub: true }, { text: "P" }];
    const label = { x: 0, y: 0, text: "(o-Tol)3P", fontPx: 1, runs, anchorRun: 4 };
    const placed = placeLabel(label, 1, set);
    const places = letterPlaces(labelFont(set.fontFamily), "-Tol)");
    const bare = [..."-Tol)"].reduce((w, ch) => w + labelFont(set.fontFamily).advance(ch), 0);
    expect(places[5]).toBeLessThan(bare - 0.02);
    const measure = placeLabel({ x: 0, y: 0, text: "Ph3", fontPx: 1, runs: [{ text: "Ph" }, { text: "3", sub: true }] }, 1, set);
    const nearer = placed[2].x + places[5] - placed[3].x;
    expect(nearer).toBeGreaterThan(0.005);
    expect(nearer).toBeLessThan(0.05);
    // (its bracket's outline, the third run's last, as near the count's as the h's is)
    const hulls = labelHulls(label, 1, set);
    const at = 1 + 1 + 5;
    expect(apart(hulls[at - 1], hulls[at])).toBeCloseTo(gapAt(measure, 1, set), 4);
    expect(runsWidth(runs, 1, set)).toBeCloseTo(Math.max(...runsPlaces(runs, 1, set)), 12);
  });
});

describe("a bracketed group's width", () => {
  const runs: TextRun[] = [{ text: "P(OMe)" }, { text: "3", sub: true }, { text: "+", sup: true }];
  it("is what it is set at: its places, its width and its letters agree", () => {
    const placed = placeLabel({ x: 0, y: 0, text: "P(OMe)3+", fontPx: 1, runs }, 1, ACS_LABEL_SET);
    const places = runsPlaces(runs, 1, ACS_LABEL_SET);
    expect(places[places.length - 1]).toBeCloseTo(runsWidth(runs, 1, ACS_LABEL_SET), 12);
    expect(placed[2].x - placed[0].x).toBeCloseTo(runsWidth(runs.slice(0, 2), 1, ACS_LABEL_SET), 12);
    expect(placed[1].x - placed[0].x).toBeLessThan(runsWidth(runs.slice(0, 1), 1, ACS_LABEL_SET));
  });

  it("is no less for a raised sign, a letter, or a count in a typeface of its own after the bracket", () => {
    const wide = (after: TextRun) => runsWidth([{ text: "(OMe)" }, after], 1, ACS_LABEL_SET) - runsWidth([{ text: "(OMe)" }], 1, ACS_LABEL_SET) - runsWidth([after], 1, ACS_LABEL_SET);
    expect(wide({ text: "3", sub: true })).toBeLessThan(-0.005);
    for (const after of [{ text: "3", sup: true }, { text: "3" }, { text: "3", sub: true, family: "Times New Roman" }]) expect(wide(after)).toBeCloseTo(0, 12);
  });
});
