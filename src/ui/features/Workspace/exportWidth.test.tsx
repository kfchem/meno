/**
 * Export's pictures as wide as asked (docs/FILE-IO.md, *Save and Export*):
 * an SVG and a PNG of the same drawing, their widths measured in the files.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { parse } from "opentype.js/dist/opentype.mjs";
import { readGlyphs, registerGlyphs, type ReadFont } from "../../../lib/chem/labelFonts";
import { ACS_1996 } from "../../../lib/chem/style";
import { WRITERS } from "../../../lib/io/writers";
import { valuesOf } from "../../../lib/options";
import { mmOfPx, namedSaid } from "../../../lib/picture/askedWidth";
import ExportSize from "./ExportSize";
import { pictureDrawn, seenDrawingSvg } from "./fileActions";
import { drawnPng, PNG_TOO_LARGE } from "./picture";
import type { Drawn } from "./store/types";
import { tooLarge } from "./utils/pictureTooLarge";

// (molecules in 3D drawn by the window: here, a canvas as large as they would be, and the resolution each was asked for at)
const solids = vi.hoisted(() => ({ dpi: [] as number[] }));
vi.mock("./solidsOnLevels", () => ({
  solidsOnLevels: async (ms: readonly unknown[], layout: { bounds: unknown; zoom: number }, _style: unknown, dpi: number) => {
    solids.dpi.push(dpi);
    const canvas = { width: 10, height: 10, toBlob: (done: (b: Blob) => void) => done(new Blob([PIXEL])) };
    return [ms.length ? { canvas, bounds: layout.bounds, pxPerWorld: (layout.zoom * dpi) / 96 } : null];
  },
}));

/** A PNG of one pixel's header, which a canvas is made to write. */
const PIXEL = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0]);

/** The canvases a picture was drawn on, by their size. */
let canvases: { width: number; height: number }[] = [];
beforeAll(() => {
  const b = readFileSync(new URL("../../../assets/fonts/IBMPlexSans-Regular.ttf", import.meta.url));
  registerGlyphs("IBM Plex Sans", readGlyphs(parse(new Uint8Array(b).buffer, { lowMemory: true }) as unknown as ReadFont));
});
beforeEach(() => {
  canvases = [];
  solids.dpi = [];
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => undefined }), toBlob: (done: (b: Blob) => void) => done(new Blob([PIXEL])) };
      canvases.push(canvas);
      return canvas;
    },
  });
  vi.stubGlobal("Image", class { src = ""; decode = async () => undefined; });
  vi.stubGlobal("FileReader", class { result = "data:image/png;base64,"; onload = () => undefined; readAsDataURL() { this.onload(); } });
  vi.stubGlobal("fetch", async () => ({ ok: false }));
});
afterEach(() => vi.unstubAllGlobals());

const STYLE = { ...ACS_1996, fontFamily: "IBM Plex Sans" };
const PAGE = { aromaticEnabled: false, aromaticRings: {} };
/** A row of `n` bonds, an O at its end, and a word of its own size under it, in points, where given one. */
const row = (n: number, word?: number): Drawn => ({
  atoms: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, el: i === n ? "O" : "C", x: i * 2, y: 0 })),
  bonds: Array.from({ length: n }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })),
  ...(word ? { captions: [{ id: 900, x: 4, y: -6, text: "82%", size: word }] } : {}),
}) as unknown as Drawn;
const SOLID = { atoms: [], bonds: [], molecules3d: [{ name: "m", atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.4, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 } }] } as unknown as Drawn;

const head = (svg: string) => /<svg\b[^>]*>/.exec(svg)![0];
const attr = (svg: string, name: string) => new RegExp(` ${name}="([^"]+)"`).exec(head(svg))![1];
const mmWide = (svg: string) => mmOfPx(Number(attr(svg, "width")));
/** The dots to the metre a PNG says it is. */
const perMetre = (png: Uint8Array) => new DataView(png.buffer, png.byteOffset).getUint32(33 + 8);

describe("an SVG as wide as asked", () => {
  it("is, as drawn, the file it was before there was a width to ask, byte for byte", async () => {
    const before = await seenDrawingSvg(row(8), PAGE, STYLE, true);
    expect(await seenDrawingSvg(row(8), PAGE, STYLE, true, undefined, [], null)).toBe(before);
    // (and asked for wider than it is: at its own size)
    expect(await seenDrawingSvg(row(8), PAGE, STYLE, true, undefined, [], 178)).toBe(before);
  });

  it("is as wide as asked where the drawing is wider, its view and all in it as they were", async () => {
    const before = await seenDrawingSvg(row(40), PAGE, STYLE, true);
    expect(mmWide(before)).toBeGreaterThan(178);
    const made = await seenDrawingSvg(row(40), PAGE, STYLE, true, undefined, [], 178);
    expect(mmWide(made)).toBeCloseTo(178, 9);
    expect(attr(made, "viewBox")).toBe(attr(before, "viewBox"));
    expect(Number(attr(made, "height")) / Number(attr(before, "height"))).toBeCloseTo(178 / mmWide(before), 12);
    expect(made.slice(made.indexOf(">"))).toBe(before.slice(before.indexOf(">")));
  });

  it("has its molecules in 3D drawn for the size it is written at, not shrunk", async () => {
    const own = mmWide(await seenDrawingSvg(SOLID, PAGE, STYLE, true, 600));
    await seenDrawingSvg(SOLID, PAGE, STYLE, true, 600, [], own / 2);
    expect(solids.dpi).toEqual([600, expect.closeTo(300, 9)]);
  });
});

describe("a PNG as wide as asked", () => {
  it("has as many pixels as its width is dots at the resolution, and says that resolution", async () => {
    const png = await drawnPng(row(40), PAGE, STYLE, 600, [], 178);
    // (178 / 25.4 x 600 = 4204.7)
    expect(canvases[canvases.length - 1].width).toBe(4205);
    expect(perMetre(png)).toBe(23622);
    // (a whole number of them, an inch at 600, is that number and not one more)
    await drawnPng(row(40), PAGE, STYLE, 600, [], 25.4);
    expect(canvases[canvases.length - 1].width).toBe(600);
  });

  it("is, as drawn, its own size at the resolution, and carries no record of the structure", async () => {
    const own = Number(attr(await seenDrawingSvg(row(8), PAGE, STYLE), "width"));
    const png = await drawnPng(row(8), PAGE, STYLE, 1200, [], null);
    expect(canvases[canvases.length - 1].width).toBe(Math.ceil((own * 1200) / 96));
    expect(perMetre(png)).toBe(47244);
    expect(new TextDecoder("latin1").decode(png)).not.toContain("meno-structure");
  });

  it("is refused where it is too large to draw, never made at a lower resolution", async () => {
    // (300 bonds in a row are 1.5 m wide: at 1200 dpi, more than a canvas has)
    await expect(drawnPng(row(300), PAGE, STYLE, 1200, [], null)).rejects.toThrow(PNG_TOO_LARGE);
    await expect(drawnPng(row(300), PAGE, STYLE, 1200, [], 178)).resolves.toBeInstanceOf(Uint8Array);
  });

  it("of molecules in 3D alone is the canvas they are drawn on, at the resolution of the size it is written at", async () => {
    const own = mmWide(await seenDrawingSvg(SOLID, PAGE, STYLE, true, 600));
    solids.dpi = [];
    await drawnPng(SOLID, PAGE, STYLE, 600, [], own / 2);
    expect(solids.dpi).toEqual([expect.closeTo(300, 9)]);
  });

  it("of molecules in 3D and a picture on the page holds both", async () => {
    const drawn: Blob[] = [];
    const made = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (drawn.push(b as Blob), "blob:one"));
    try {
      await drawnPng(SOLID, PAGE, STYLE, 600, [{ href: "data:image/png;base64,PAGE", x: 0, y: 3, w: 2, h: 1, level: 0 }], null);
      const svg = await drawn[0].text();
      expect(svg).toContain("base64,PAGE");
      // (and the molecules, their own image over it)
      expect(svg.match(/<image /g)).toHaveLength(2);
    } finally {
      made.mockRestore();
    }
  });
});

describe("what Export's card says of a picture's size", () => {
  const values = (more = {}) => ({ ...valuesOf(WRITERS.png.options), ...more });
  const card = (drawn: Awaited<ReturnType<typeof pictureDrawn>>, more = {}) =>
    renderToString(<ExportSize writer={WRITERS.png} values={values(more)} drawn={drawn} onChange={() => {}} />).replace(/<!-- -->/g, "");

  it("is measured as the file is made: as wide, its style's bonds, letters and lines, and its smallest words", async () => {
    const drawn = await pictureDrawn(row(40, 6), PAGE, STYLE);
    const svg = await seenDrawingSvg(row(40, 6), PAGE, STYLE, true);
    expect([drawn.width, drawn.height]).toEqual([Number(attr(svg, "width")), Number(attr(svg, "height"))]);
    expect(drawn).toMatchObject({ bond: 14.4, letters: 10, line: 0.6 });
    expect(drawn.smallest).toBeCloseTo(6, 9);
    // (no letters, no bonds: none said)
    expect(await pictureDrawn(SOLID, PAGE, STYLE)).toMatchObject({ bond: null, letters: null, line: null });
  });

  it("is one row for the width and one for the resolution, the choice each has at its right, and what the width makes of the drawing", async () => {
    const drawn = await pictureDrawn(row(40), PAGE, STYLE);
    const asDrawn = card(drawn);
    expect(asDrawn).toContain('aria-label="Width: As drawn"');
    expect(asDrawn).toContain('aria-label="Resolution: 600 dpi"');
    expect(asDrawn).toContain(`As drawn: ${Number(mmOfPx(drawn.width).toFixed(1))} mm wide.`);
    expect(asDrawn).not.toContain("radio");
    const k = 84 / mmOfPx(drawn.width);
    expect(card(drawn, { width: "84" })).toContain(`mm made 84 mm: bonds ${Number((14.4 * k).toFixed(1))} pt, letters ${Number((10 * k).toFixed(1))} pt, lines ${Number((0.6 * k).toFixed(2))} pt.`);
    expect(card(drawn, { width: "typed", typedWidth: "4.5 in" })).toContain('aria-label="Width: 4.5 in"');
  });

  it("names the typefaces of the computer's own that an SVG names and carries no letter of: not Meno's, nor one every reader has, nor one whose letters here are all Meno's own", async () => {
    const words = (...fonts: (string | undefined)[]): Drawn => ({ ...row(1), captions: fonts.map((font, i) => ({ id: i + 1, x: 0, y: -3 * (i + 1), text: "in water", ...(font ? { font } : {}) })) }) as Drawn;
    const named = async (part: Drawn, style = STYLE) => (await pictureDrawn(part, PAGE, style)).named;
    expect(await named(words(undefined))).toEqual([]);
    expect(await named(words("Hiragino Mincho ProN", undefined, "Hiragino Mincho ProN", "Didot"))).toEqual(["Hiragino Mincho ProN", "Didot"]);
    expect(await named(words("Arial", "Helvetica"))).toEqual([]);
    // (the labels' own, too: its O)
    expect(await named(row(1), { ...STYLE, fontFamily: "Didot" })).toEqual(["Didot"]);
    // (what the file has: the name alone, and no letters)
    const svg = await seenDrawingSvg(words("Didot"), PAGE, STYLE, true);
    expect(svg).toContain("Didot");
    expect(svg).not.toMatch(/@font-face\{font-family:'Didot'/);
    // (a typeface read, that has none of the letters: Meno's own carries them)
    const latin = parse(new Uint8Array(readFileSync(new URL("../../../assets/fonts/IBMPlexSans-Regular.ttf", import.meta.url))).buffer, { lowMemory: true }) as unknown as ReadFont;
    registerGlyphs("Latin Alone", readGlyphs(latin, () => 0));
    const japanese = (font: string): Drawn => ({ ...row(1), captions: [{ id: 1, x: 0, y: -3, text: "\u6c34\u4e2d", font }] }) as Drawn;
    expect(await named(japanese("Latin Alone"))).toEqual([]);
    expect(await named(japanese("Hiragino Mincho ProN"))).toEqual(["Hiragino Mincho ProN"]);
  });

  it("says so of an SVG alone, in one line on Export's card", () => {
    expect(namedSaid([])).toBeNull();
    expect(namedSaid(["Didot"])).toBe("The SVG only names Didot: on a computer without it, its words are drawn in another typeface.");
    expect(namedSaid(["Didot", "Optima", "Futura"])).toBe("The SVG only names Didot, Optima and Futura: on a computer without them, their words are drawn in another typeface.");
    const source = readFileSync(new URL("./ExportCard.tsx", import.meta.url), "utf8");
    expect(source).toMatch(/writer\.id === "svg" \? namedSaid\(drawn\?\.named \?\? \[\]\) : null/);
    expect(source).toMatch(/\.\.\.\(named \? \[named\] : \[\]\)\]/);
  });

  it("is that it is too large, where it is, for a picture of pixels alone", async () => {
    const drawn = await pictureDrawn(row(300), PAGE, STYLE);
    expect(tooLarge(WRITERS.png, values({ dpi: "1200" }), drawn)).toMatch(/^Too large at 1200 dpi\./);
    expect(card(drawn, { dpi: "1200" })).toContain('role="alert"');
    expect(tooLarge(WRITERS.png, values({ dpi: "1200", width: "178" }), drawn)).toBeNull();
    expect(tooLarge(WRITERS.svg, valuesOf(WRITERS.svg.options), drawn)).toBeNull();
  });
});
