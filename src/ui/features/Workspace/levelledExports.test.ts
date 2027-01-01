import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

// (the molecules in 3D drawn as the canvas draws them - a test has no WebGL: a stand-in canvas where they are, its image named for how many are on it)
vi.mock("./render3d", async (real) => {
  const own = await real<typeof import("./render3d")>();
  const { solidsBounds } = await import("../../../lib/chem/layout2d");
  return {
    ...own,
    solidsDrawnInSteps: async (ms: readonly unknown[], layout: { solids?: Parameters<typeof solidsBounds>[0] }) => {
      const bounds = solidsBounds(layout.solids ?? []);
      return bounds && ms.length ? { canvas: { ms: ms.length } as unknown as HTMLCanvasElement, bounds, pxPerWorld: 1 } : null;
    },
    solidsImageOn: async (d: { canvas: { ms: number }; bounds: unknown }, layout: { solidsImage?: unknown }) => {
      layout.solidsImage = { href: `data:molecules,${d.canvas.ms}`, bounds: d.bounds };
      return new Uint8Array([137, 80, 78, 71]);
    },
    solidsPicture: (d: { bounds: unknown }, png: Uint8Array) => ({ png, rgba: new Uint8Array(4), width: 1, height: 1, bounds: d.bounds }),
  };
});
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { emfPlusRecords, emfRecords, layoutEmf } from "../../../lib/chem/emf";
import { levelParts, pictureSvg, svgOfLevels, type PictureLayout } from "../../../lib/chem/levelledPicture";
import type { Layout } from "../../../lib/chem/layout2d";
import { ACS_1996, MENO } from "../../../lib/chem/style";
import { registerEmbeddableFace } from "../../../lib/chem/svgFonts";
import { drawingLayout, drawingSvg } from "./fileActions";
import { seenDrawingSvg, seenDrawingSvgs } from "./exportMade";
import { pictureItems, structurePicture } from "./picture";
import { structureInPicture } from "./structureInPicture";
import "../../../testing/exportingThere";
import type { Drawn } from "./store/types";

const L = NOMINAL_BOND_LENGTH;
const look = { aromaticEnabled: false, aromaticRings: {} };

/** Ethanol, as the drawing has it, on `level`. */
const ethanol = (level?: number) => ({
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: L * 0.866, y: L / 2, r: 0.9, el: "C" },
    { id: 3, x: L * 1.732, y: 0, r: 0.9, el: "O" },
  ].map((a) => (level === undefined ? a : { ...a, level })),
  bonds: [
    { id: 4, a: 2, b: 1, order: 1 as const, stereo: "none" as const },
    { id: 5, a: 2, b: 3, order: 1 as const, stereo: "none" as const },
  ],
});
const box = (id: number, fill: string, level?: number) => ({ id, kind: "rect" as const, x0: -1, y0: -1, x1: 3, y1: 2, fill, stroke: "none" as const, ...(level === undefined ? {} : { level }) });
const water = (x: number, level?: number) => ({
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
  ],
  bonds: [{ a1: 0, a2: 1, order: 1 }],
  at: { x, y: 0 },
  ...(level === undefined ? {} : { level }),
});
const drawn = (part: object) => part as unknown as Drawn;

/** Every kind of thing a picture holds, each in a colour of its own where it can have one, on the level `on` gives its kind. */
const everyKind = (on: Record<string, number>) => {
  const at = (kind: string) => (on[kind] ? { level: on[kind] } : {});
  return drawn({
    ...ethanol(on.structure),
    relations: [
      { id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 3 }], color: "#101010", ...at("relation") },
      { id: 2, kind: "link", ends: [{ atom: 1 }, { atom: 3 }], color: "#111111" },
      { id: 3, kind: "orbital", ends: [{ atom: 1 }], shape: { form: "p" }, color: "#171717", ...at("orbital") },
      { id: 4, kind: "orbital", ends: [], at: { x: 9, y: 0 }, shape: { form: "p", way: 90 }, color: "#181818" },
    ],
    shapes: [{ ...box(1, "#121212"), ...at("shape") }],
    inks: [
      { id: 1, pen: "marker", width: 4, color: "#131313", strokes: [{ points: [0, 5, 0.5, 1, 6, 0.5] }], ...at("marker") },
      { id: 2, pen: "pen", width: 1, color: "#141414", strokes: [{ points: [0, 5, 0.5, 1, 6, 0.5] }], ...at("pen") },
    ],
    cycles: [{ id: 1, x: 20, y: 0, r: 3, color: "#151515", ...at("cycle") }],
    arrows: [{ id: 1, x: 0, y: -4, length: 4, angle: 0, color: "#161616", ...at("arrow") }],
    pluses: [{ id: 1, x: 6, y: -4, ...at("plus") }],
    captions: [{ id: 1, x: 2, y: -6, text: "words", ...at("caption") }],
    molecules3d: [{ ...water(40), ...at("molecule") }],
  });
};
/** How many marks a layout draws, all told. */
const marks = (l: Layout) =>
  [l.shapes, l.inks, l.under, l.lines, l.polys, l.curves, l.texts, l.circles, l.fills, l.solids, l.measures, l.solidsTexts].reduce((n, xs) => n + (xs?.length ?? 0), 0);

describe("a picture of things brought to the front or sent to the back", () => {
  beforeAll(() => registerEmbeddableFace("IBM Plex Sans", {}, new Uint8Array(readFileSync(new URL("../../../../src-tauri/resources/fonts/IBMPlexSans-Regular.ttf", import.meta.url)))));

  it("is as it was where nothing was: one layout, on no level", () => {
    const { layout } = drawingLayout(everyKind({}), look, ACS_1996);
    expect(layout.onLevels).toBeUndefined();
    expect(layout.level).toBeUndefined();
    expect(levelParts(layout)).toEqual([{ level: 0, layout }]);
  });

  it("has each kind of thing on its own level, all of it and nothing else, and is as large as it was", () => {
    const plain = drawingLayout(everyKind({}), look, ACS_1996).layout;
    for (const kind of ["structure", "relation", "orbital", "shape", "marker", "pen", "cycle", "arrow", "plus", "caption", "molecule"]) {
      const { layout } = drawingLayout(everyKind({ [kind]: 2 }), look, ACS_1996);
      const parts = layout.onLevels!;
      expect([kind, parts.map((p) => p.level)]).toEqual([kind, [0, 2]]);
      // (nothing left out or drawn twice, and the whole as it is with nothing moved)
      expect([kind, parts.reduce((n, p) => n + marks(p.layout), 0)]).toEqual([kind, marks(plain)]);
      expect([kind, marks(layout)]).toEqual([kind, marks(plain)]);
      for (const p of parts) expect(p.layout.bounds).toEqual(plain.bounds);
      const up = parts[1].layout;
      const colours = new Set([...(up.shapes ?? []).flatMap((s) => s.fill?.color ?? []), ...[...(up.inks ?? []), ...up.polys, ...(up.curves ?? []), ...up.texts].flatMap((x) => x.color ?? []), ...up.texts.flatMap((t) => (t.text === "words" ? [t.text] : []))]);
      // (what is on a structure goes with it, where it has no level of its own)
      const own: Record<string, string[]> = { structure: ["#101010", "#111111", "#171717"], orbital: ["#171717"], relation: ["#101010"], shape: ["#121212"], marker: ["#131313"], pen: ["#141414"], cycle: ["#151515"], arrow: ["#161616"], plus: [], caption: ["words"], molecule: [] };
      expect([kind, [...colours].sort()]).toEqual([kind, own[kind]]);
      expect([kind, up.lines.length > 0]).toEqual([kind, kind === "structure"]);
      expect([kind, !!up.solids?.length]).toEqual([kind, kind === "molecule"]);
    }
  });

  it("has an arrow's line and its head together, on the level of the one or of its structure", () => {
    const { layout } = drawingLayout(everyKind({ structure: 1, relation: 2 }), look, ACS_1996);
    const [, on, over] = layout.onLevels!;
    const of = (l: Layout, color: string) => [l.curves?.filter((c) => c.color === color).length, l.polys.filter((p) => p.color === color).length];
    // (the arrow between atoms with its structure: a head at each end; the electron arrow over both: one)
    expect(of(on.layout, "#111111")).toEqual([1, 2]);
    expect(of(over.layout, "#101010")).toEqual([1, 1]);
  });

  it("is an SVG with a box over the structure it was brought in front of, and words over that", () => {
    const part = (level?: number) => drawn({ ...ethanol(), shapes: [box(1, "#ffe08a", level)], captions: [{ id: 1, x: 1, y: 0, text: "over", ...(level ? { level: level + 1 } : {}) }] });
    const order = (svg: string) => [...svg.matchAll(/fill="#ffe08a"|<line |>over</g)].map((m) => m[0]);
    expect(order(drawingSvg(part(), look, ACS_1996))).toEqual(['fill="#ffe08a"', "<line ", "<line ", ">over<"]);
    const svg = drawingSvg(part(1), look, ACS_1996);
    expect(order(svg)).toEqual(["<line ", "<line ", 'fill="#ffe08a"', ">over<"]);
    // (one SVG, as large as it was, its parts in it one after another)
    expect(svg.match(/<svg|<\/svg>/g)).toEqual(["<svg", "</svg>"]);
    expect(svg.slice(0, svg.indexOf(">"))).toBe(drawingSvg(part(), look, ACS_1996).slice(0, svg.indexOf(">")));
    // (a structure sent to the back is under the box as one the box was brought in front of is)
    expect(order(drawingSvg(drawn({ ...ethanol(-1), shapes: [box(1, "#ffe08a")] }), look, ACS_1996))).toEqual(["<line ", "<line ", 'fill="#ffe08a"']);
  });

  it("is the same SVG whatever level all of it is on", () => {
    const on = (level?: number) => drawn({ ...ethanol(level), shapes: [box(1, "#ffe08a", level)] });
    expect(drawingSvg(on(3), look, ACS_1996)).toBe(drawingSvg(on(), look, ACS_1996));
    expect(drawingLayout(on(3), look, ACS_1996).layout.level).toBe(3);
  });

  it("carries the letters of all its words once, before any of them", () => {
    const layout = (level?: number) => drawingLayout(drawn({ ...ethanol(), captions: [{ id: 1, x: 1, y: 4, text: "qz", ...(level ? { level } : {}) }] }), look, { ...MENO, fontFamily: "IBM Plex Sans" });
    const [plain, up] = [layout(), layout(1)];
    const fonts = (svg: string) => svg.match(/<(style|defs)\b[\s\S]*?<\/\1>/g) ?? [];
    expect(up.layout.onLevels).toHaveLength(2);
    const svg = pictureSvg(up.layout, up.opts, true);
    expect(svg.match(/@font-face/g)).toHaveLength(1);
    expect(svg.indexOf("@font-face")).toBeLessThan(svg.indexOf("<text"));
    expect(fonts(svg)).toEqual(fonts(pictureSvg(plain.layout, plain.opts, true)));
    // (the same picture but for the letters)
    expect(fonts(svg).reduce((s, f) => s.replace(f, ""), svg)).toBe(pictureSvg(up.layout, up.opts));
  });

  it("shows molecules in 3D as an image of each level's own", async () => {
    const part = drawn({ atoms: [], bonds: [], shapes: [{ ...box(1, "#ffe08a", 1) }], molecules3d: [water(0), water(1, 2), water(8)] });
    const svg = await seenDrawingSvg(part, look, ACS_1996);
    // (two under the box, one over it)
    expect([...svg.matchAll(/fill="#ffe08a"|data:molecules,\d/g)].map((m) => m[0])).toEqual(["data:molecules,2", 'fill="#ffe08a"', "data:molecules,1"]);
    // (and, for what lays other things between them, an SVG for each level)
    const each = await seenDrawingSvgs(part, look, ACS_1996);
    expect(each.map((s) => s.level)).toEqual([0, 1, 2]);
    for (const { svg: one } of each) expect(one).toMatch(/^<svg .*<\/svg>$/s);
    expect((await seenDrawingSvgs(drawn(ethanol(4)), look, ACS_1996)).map((s) => s.level)).toEqual([4]);
  });
});

/** The colours an EMF fills polygons in, and its lines and images, in the order they are drawn: for EMF+, and for GDI. */
function drawnOrder(emf: Uint8Array): { plus: string[]; gdi: string[] } {
  const plus = emfPlusRecords(emf).flatMap((r) => (r.type === 0x400c ? [`fill ${(r.data.getUint32(0, true) & 0xffffff).toString(16)}`] : r.type === 0x400d ? ["line"] : r.type === 0x401a ? ["image"] : []));
  const brushes = new Map<number, string>();
  let brush = "";
  const gdi: string[] = [];
  for (const { type, body } of emfRecords(emf)!) {
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
    // (a COLORREF, 0x00BBGGRR)
    if (type === 39) brushes.set(v.getUint32(0, true), [8, 9, 10].map((i) => v.getUint8(i).toString(16).padStart(2, "0")).join(""));
    if (type === 37 && brushes.has(v.getUint32(0, true))) brush = brushes.get(v.getUint32(0, true))!;
    if (type === 3) gdi.push(`fill ${brush}`);
    if (type === 4) gdi.push("line");
    if (type === 114) gdi.push("image");
  }
  // (the bonds' joins, filled in their ink, aside)
  const seen = (xs: string[]) => xs.filter((x) => !/^fill 0+$/.test(x));
  return { plus: seen(plus), gdi: seen(gdi) };
}

describe("a copied picture of things brought to the front", () => {
  const part = drawn({ ...ethanol(), shapes: [box(1, "#ffe08a", 1), box(2, "#8ac6ff")], molecules3d: [water(0), water(1, 2)] });

  it("is an EMF drawn in the same order, for EMF+ and GDI alike", async () => {
    const { emf } = await structurePicture(part, look, ACS_1996);
    const order = ["fill 8ac6ff", "line", "line", "image", "fill ffe08a", "image"];
    expect(drawnOrder(emf)).toEqual({ plus: order, gdi: order });
  });

  it("lets go of every brush, pen and font it makes, and says how large it is", async () => {
    const { emf } = await structurePicture(part, look, ACS_1996);
    const records = emfRecords(emf)!;
    const handle = (r: { body: Uint8Array }) => new DataView(r.body.buffer, r.body.byteOffset, 4).getUint32(0, true);
    const made = records.filter((r) => [39, 82, 95].includes(r.type)).map(handle);
    const let_ = records.filter((r) => r.type === 40).map(handle);
    expect(made.length).toBeGreaterThan(3);
    expect(new Set(made).size).toBe(made.length);
    expect([...let_].sort((a, b) => a - b)).toEqual([...made].sort((a, b) => a - b));
    const v = new DataView(emf.buffer, emf.byteOffset);
    expect(v.getUint32(48, true)).toBe(emf.length);
    expect(v.getUint32(52, true)).toBe(records.length);
    expect(v.getUint16(56, true)).toBe(made.length + 1);
  });

  it("gives back what was copied, each thing on its level", async () => {
    const items = await pictureItems(part, look, ACS_1996);
    const back = await structureInPicture(items.find((i) => i.flavor === "gvml")!);
    expect(back!.shapes!.map((s) => s.level)).toEqual([1, undefined]);
    expect(back!.molecules3d!.map((m) => m.level)).toEqual([undefined, 2]);
  });

  it("is refused where the molecules of one level were not drawn", () => {
    const { layout, opts } = drawingLayout(part, look, ACS_1996);
    const drawnOn = (l: PictureLayout) => levelParts(l).map((p) => (p.layout.solids?.length ? { png: new Uint8Array([1]), rgba: new Uint8Array(4), width: 1, height: 1, bounds: p.layout.bounds } : undefined));
    const all = drawnOn(layout);
    expect(all.map((x) => !!x)).toEqual([true, false, true]);
    expect(() => layoutEmf(layout, opts, undefined, all)).not.toThrow();
    expect(() => layoutEmf(layout, opts, undefined, [all[0]])).toThrow();
    expect(() => svgOfLevels(layout, opts)).toThrow();
  });
});
