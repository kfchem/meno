import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { writeClipboard } from "../../../lib/clipboard";
import { withText } from "../../../lib/binary/png";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { ACS_1996, inPoints } from "../../../lib/chem/style";
import { labelFont } from "../../../lib/chem/labelFonts";
import { structureInDrop, structureOnClipboard } from "./chem/fromClipboard";
import { laidOut, onlySolids, pictureDpiFor, pictureItems, rasterFrame, solidsPng, structurePicture } from "./picture";
import { structureInPicture } from "./structureInPicture";
import "../../../testing/exportingThere";
import { useCopiedPicture } from "../../../lib/settings/copiedPicture";
import { SolidsNotDrawn, type Layout } from "../../../lib/chem/layout2d";
import { emfRecords } from "../../../lib/chem/emf";
import { ballSegmentsFor, tilesOf } from "./render3d";
import { PICTURE_CONTEXT } from "./utils/pictureRenderer";
import type { Model } from "./store/types";
import { readRecord, recordText } from "./utils/copyPaste";

// (the molecules in 3D drawn as the canvas draws them - a test has no WebGL: a stand-in canvas where they are, or, `drawn` false, none)
const drawing = vi.hoisted(() => ({ drawn: true, images: 0 }));
vi.mock("./render3d", async (real) => {
  const own = await real<typeof import("./render3d")>();
  const { solidsBounds } = await import("../../../lib/chem/layout2d");
  const drawn = (_ms: unknown, layout: { solids?: Parameters<typeof solidsBounds>[0] }) => {
    const bounds = drawing.drawn ? solidsBounds(layout.solids ?? []) : null;
    return bounds && { canvas: {} as HTMLCanvasElement, bounds, pxPerWorld: 1 };
  };
  return {
    ...own,
    solidsDrawnInSteps: async (ms: unknown, layout: { solids?: Parameters<typeof solidsBounds>[0] }) => drawn(ms, layout),
    solidsImageOn: async (d: { bounds: { min: { x: number; y: number }; max: { x: number; y: number } } }, layout: { solidsImage?: unknown }) => {
      drawing.images++;
      layout.solidsImage = { href: "data:image/png;base64,AAAA", bounds: d.bounds };
      return new Uint8Array([137, 80, 78, 71]);
    },
    solidsPicture: (d: { bounds: unknown }, png: Uint8Array) => ({ png, rgba: new Uint8Array(4), width: 1, height: 1, bounds: d.bounds }),
  };
});
afterEach(() => {
  drawing.drawn = true;
});

const L = NOMINAL_BOND_LENGTH;
const model: Model = {
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: L, y: 0, r: 0.9, el: "N", charge: 1 },
  ],
  bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
};
/** What a picture of `model` carries back: the structure, and the bond as long as ACS 1996 prints it and its labels as large, so that it is converted where pasted into another style. */
const carried = { ...model, bondPt: ACS_1996.bondLengthPt, labelPt: inPoints(ACS_1996.fontSize, ACS_1996) };
const aromatic = { aromaticEnabled: false, aromaticRings: {} };
const PIXEL = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC"),
  (c) => c.charCodeAt(0),
);

describe("pictures of a structure", () => {
  it("are Office's clip format and an EMF (and a PNG where there is a page to draw it in), each carrying the structure", async () => {
    const items = await pictureItems(model, aromatic, ACS_1996);
    expect(items.map((i) => i.flavor)).toEqual(["gvml", "emf", "embed"]);
    expect(await structureInPicture(items[0])).toEqual(carried);
    // the record, for the app to make an object for Office out of on Windows
    expect(readRecord(items[2].text!)).toEqual(carried);
  });

  it("of molecules in 3D alone show them, and give them back - turned as they were - when pasted", async () => {
    const solid = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.76, y: 0.59, z: 0 },
        { el: "H", x: -0.76, y: 0.59, z: 0.3 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      at: { x: 0, y: 0 },
      turn: [0, 0, Math.SQRT1_2, Math.SQRT1_2] as [number, number, number, number],
    };
    const part = { atoms: [], bonds: [], molecules3d: [solid] };
    const items = await pictureItems(part, aromatic, ACS_1996);
    expect(items.map((i) => i.flavor)).toEqual(["gvml", "emf", "embed"]);
    expect((await structureInPicture(items[0]))?.molecules3d).toEqual([solid]);
    // (the EMF has them as they were drawn: their pixels blended in for GDI, no ellipse)
    const records = emfRecords(items[1].bytes!)!;
    expect(records.filter((r) => r.type === 114)).toHaveLength(1);
    expect(records.filter((r) => r.type === 42)).toHaveLength(0);
  });

  it("draw the PNG with its letters as shapes, Japanese ones too, whole at the first drawing: a web view reads a typeface an image carries only later", async () => {
    // (Meno's own files, which the page has its letters from; Arial is not to be had here, and is drawn in Meno's)
    vi.stubGlobal("fetch", async (url: string) => {
      const b = readFileSync(new URL(`../../../../${/(?:src|src-tauri)\/(?:assets|resources)\/.*$/.exec(url)![0]}`, import.meta.url));
      return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
    });
    const drawn: Blob[] = [];
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => ({ drawImage: () => undefined }), toBlob: (done: (b: Blob) => void) => done(new Blob([PIXEL])) }),
    });
    vi.stubGlobal("Image", class { src = ""; decode = async () => undefined; });
    const made = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (drawn.push(b as Blob), "blob:one"));
    try {
      const words = (font?: string) => ({ ...model, captions: [{ id: 5, x: 0, y: 3, text: "\u6C34 (aq.)", ...(font ? { font } : {}) }] });
      for (const font of [undefined, "Arial", "Times New Roman"]) {
        drawn.length = 0;
        const items = await pictureItems(words(font), aromatic, { ...ACS_1996, fontFamily: "IBM Plex Sans" }, new Set(["png"] as const));
        expect(items.map((i) => i.flavor)).toEqual(["png"]);
        const svgs = drawn.filter((b) => b.type === "image/svg+xml");
        expect(svgs).toHaveLength(1);
        const svg = await svgs[0].text();
        // (no text, so no typeface to wait for: the letters of the nitrogen's label and of the words, the Japanese one's among them)
        expect(svg).not.toMatch(/<text|@font-face|font-family/);
        const outline = labelFont("IBM Plex Sans").outline("\u6C34")!;
        expect(outline.length).toBeGreaterThan(10);
        const commands = [...svg.matchAll(/ d="([^"]*Q[^"]*)"/g)].map((m) => m[1].replace(/[^A-Z]/g, ""));
        expect(commands.some((c) => c.startsWith(outline.map((o) => o.type).join("")))).toBe(true);
      }
      // (and what is written over molecules in 3D, laid on their own drawing)
      const { layout, opts } = laidOut(words("Arial"), aromatic, ACS_1996);
      drawn.length = 0;
      const canvas = { width: 10, height: 10 } as HTMLCanvasElement;
      await solidsPng({ ...layout, solidsTexts: layout.texts }, opts, [{ canvas, bounds: { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } }, pxPerWorld: 1 }], 300);
      const [over] = drawn.filter((b) => b.type === "image/svg+xml");
      expect(await over.text()).toContain("<path");
      expect(await over.text()).not.toMatch(/<text|@font-face|font-family/);
    } finally {
      made.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("of molecules in 3D that could not be drawn are none - alone or beside a drawing - and the copy is told why (SolidsNotDrawn)", async () => {
    const solid = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.76, y: 0.59, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 6 * L, y: 0 },
    };
    drawing.drawn = false;
    await expect(pictureItems({ atoms: [], bonds: [], molecules3d: [solid] }, aromatic, ACS_1996)).rejects.toThrow(SolidsNotDrawn);
    await expect(pictureItems({ ...model, molecules3d: [solid] }, aromatic, ACS_1996)).rejects.toThrow(SolidsNotDrawn);
    // (nor a picture for a document's object: it keeps the one it has)
    await expect(structurePicture({ ...model, molecules3d: [solid] }, aromatic, ACS_1996)).rejects.toThrow(SolidsNotDrawn);
    // a drawing with no molecule in 3D: its pictures as ever
    expect((await pictureItems(model, aromatic, ACS_1996)).map((i) => i.flavor)).toEqual(["gvml", "emf", "embed"]);
    expect((await structurePicture(model, aromatic, ACS_1996)).emf.length).toBeGreaterThan(0);
  });

  it("are only those the platform's clipboard takes: no Windows bitmap or object on a Mac", async () => {
    const mac = new Set(["meno", "mol", "text", "gvml", "png"] as const);
    const items = await pictureItems(model, aromatic, ACS_1996, mac);
    expect(items.map((i) => i.flavor)).toEqual(["gvml"]);
  });

  it("never hold a bitmap: the app makes Windows' from the PNG (src-tauri/src/dib.rs)", async () => {
    const windows = new Set(["meno", "mol", "text", "gvml", "emf", "png", "dib", "embed"] as const);
    const items = await pictureItems(model, aromatic, ACS_1996, windows);
    expect(items.map((i) => i.flavor)).not.toContain("dib");
  });

  it("give the structure back when pasted, as Office hands the clip format back", async () => {
    const items = await pictureItems(model, aromatic, ACS_1996);
    // only the picture: as Word or PowerPoint put it on the clipboard
    await writeClipboard([items[0]]);
    expect(await structureOnClipboard()).toEqual(carried);
  });

  it("read the structure out of a PNG that carries it, and nothing out of one that does not", async () => {
    const png = withText(PIXEL, "meno-structure", recordText(model));
    expect(await structureInPicture({ flavor: "png", bytes: png })).toEqual(model);
    expect(await structureInPicture({ flavor: "png", bytes: PIXEL })).toBeNull();
    expect(await structureInPicture({ flavor: "gvml", bytes: new Uint8Array(8) })).toBeNull();
  });
});

describe("an object Meno served for Office, as Word or PowerPoint for Mac hand it over", () => {
  // Word for Mac's copy of a structure a Windows Meno served (lib/binary/testdata)
  const storage = new Uint8Array(
    readFileSync(fileURLToPath(new URL("../../../lib/binary/testdata/word-mac-object.cfb", import.meta.url))),
  );

  it("gives the structure back: its record, from the object's storage", async () => {
    const found = (await structureInPicture({ flavor: "object", bytes: storage }))!;
    expect([found.atoms.length, found.bonds.length]).toEqual([8, 6]);
    expect(found.atoms.filter((a) => a.charge).map((a) => [a.el, a.charge])).toEqual([
      ["N", 1],
      ["O", -1],
    ]);
    expect(found.bonds.filter((b) => b.stereo === "up")).toHaveLength(1);
  });

  it("is read from the clipboard before any picture beside it", async () => {
    await writeClipboard([{ flavor: "object", bytes: storage }]);
    const found = (await structureOnClipboard())!;
    expect(found.atoms).toHaveLength(8);
  });

  it("gives nothing back out of storage that holds no structure", async () => {
    expect(await structureInPicture({ flavor: "object", bytes: new Uint8Array(1024) })).toBeNull();
  });
});

describe("a drop", () => {
  it("reads nothing outside the app, where nothing is dragged in", async () => {
    expect(await structureInDrop()).toBeNull();
  });
});

describe("the resolution a copied picture is made at", () => {
  it("is noted for Settings where the molecules in 3D were too large for the one asked for, and not where they were not", async () => {
    const solid = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 6, y: 0 } };
    const part = { ...model, molecules3d: [solid] };
    const { layout } = laidOut(part, aromatic, ACS_1996);
    // (the stand-in canvas has one pixel to the page's unit: this many to the inch)
    const at = Math.floor(96 / layout.zoom + 1e-6);
    // (Settings offers three; any may be asked for)
    const asked = (dpi: number) => dpi as 300;
    await pictureItems(part, aromatic, ACS_1996, undefined, asked(at));
    expect(useCopiedPicture.getState().lowered).toBeNull();
    await pictureItems(part, aromatic, ACS_1996, undefined, asked(at + 200));
    expect(useCopiedPicture.getState().lowered).toEqual({ asked: at + 200, made: at });
    // (a copy begun since the picture was drawn: what is said is that one's)
    useCopiedPicture.setState({ lowered: null });
    const before = drawing.images;
    await pictureItems(part, aromatic, ACS_1996, undefined, asked(at + 200), () => drawing.images > before);
    expect(drawing.images).toBe(before + 1);
    expect(useCopiedPicture.getState().lowered).toBeNull();
    // (a drawing alone, made as asked: the last copy's no longer said)
    useCopiedPicture.setState({ lowered: { asked: 1200, made: 605 } });
    await pictureItems(model, aromatic, ACS_1996, undefined, asked(at + 200));
    expect(useCopiedPicture.getState().lowered).toBeNull();
  });

  it("is the one asked for, or lower for a picture so large it would come to more than 48 million pixels", () => {
    // (a structure two by one and a half inches: 600 dpi is 1200 by 900 pixels)
    expect(pictureDpiFor(192, 144, 600)).toBe(600);
    expect(pictureDpiFor(192, 144, 1200)).toBe(1200);
    // (a scheme twenty by ten inches at 1200 dpi would be 288 million: lowered, to fit)
    const dpi = pictureDpiFor(1920, 960, 1200);
    expect(dpi).toBeLessThan(1200);
    expect(1920 * 960 * (dpi / 96) ** 2).toBeLessThanOrEqual(48_000_000);
    expect(1920 * 960 * ((dpi + 1) / 96) ** 2).toBeGreaterThan(48_000_000);
  });

  it("is drawn at the drawing's own scale: its pixels whole, the view widened to them, not the drawing squeezed", () => {
    // (Wiley's size of a drawing 278.888 by 145.26 CSS pixels, as createSVG writes it)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.4 -2.2 17.4305 9.07875" width="278.888" height="145.26" fill="none"><line x1="0" y1="0" x2="1" y2="0" /></svg>`;
    const frame = rasterFrame(svg, 600);
    expect(frame).toMatchObject({ width: 1744, height: 908, dpi: 600 });
    const head = /<svg[^>]*>/.exec(frame.svg)![0];
    expect(head).toContain(' width="1744" height="908"');
    const view = / viewBox="([^"]+)"/.exec(head)![1].split(" ").map(Number);
    // (as many pixels to the unit as at 600 dpi, across and down alike, from the same corner)
    const perUnit = (278.888 / 17.4305) * (600 / 96);
    expect(view.slice(0, 2)).toEqual([-0.4, -2.2]);
    expect(1744 / view[2]).toBeCloseTo(perUnit, 9);
    expect(908 / view[3]).toBeCloseTo(perUnit, 9);
    // (what is left over, less than a pixel)
    expect((view[2] - 17.4305) * perUnit).toBeLessThan(1);
    expect((view[3] - 9.07875) * perUnit).toBeLessThan(1);
    expect(frame.svg.endsWith("<line x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\" /></svg>")).toBe(true);
    // (one so large it is made at a lower resolution, to fit)
    const big = rasterFrame(svg.replace('width="278.888" height="145.26"', 'width="1920" height="960"'), 1200);
    expect(big.dpi).toBe(pictureDpiFor(1920, 960, 1200));
    expect(big.width).toBe(Math.ceil(1920 * (big.dpi / 96)));
  });
});

describe("molecules in 3D drawn for a picture, in tiles", () => {
  it("cuts a picture into tiles that cover it once, none larger than asked", () => {
    const tiles = tilesOf(5000, 2100, 2048);
    expect(tiles).toEqual([
      { x: 0, y: 0, w: 2048, h: 2048 },
      { x: 2048, y: 0, w: 2048, h: 2048 },
      { x: 4096, y: 0, w: 904, h: 2048 },
      { x: 0, y: 2048, w: 2048, h: 52 },
      { x: 2048, y: 2048, w: 2048, h: 52 },
      { x: 4096, y: 2048, w: 904, h: 52 },
    ]);
    expect(tiles.reduce((a, t) => a + t.w * t.h, 0)).toBe(5000 * 2100);
    // (one that fits is one tile)
    expect(tilesOf(300, 200, 2048)).toEqual([{ x: 0, y: 0, w: 300, h: 200 }]);
  });
});

describe("a ball in a picture", () => {
  it("has as many sides as keep its outline a circle to the eye, within a budget", () => {
    // (small, as before)
    expect(ballSegmentsFor(20, 100)).toBe(48);
    // (hundreds of pixels across - a 1200 dpi picture - finer)
    const n = ballSegmentsFor(240, 100);
    expect(n).toBeGreaterThan(80);
    expect(240 * (1 - Math.cos(Math.PI / n))).toBeLessThanOrEqual(0.15);
    // (never past the most, and coarser for very many balls - but never coarser than before)
    expect(ballSegmentsFor(1e6, 1)).toBe(256);
    expect(ballSegmentsFor(240, 30_000)).toBe(48);
    expect(ballSegmentsFor(240, 2000) ** 2 * 2000).toBeLessThanOrEqual(20_000_000 + 2 * 2000 * 100);
  });
});

describe("a picture of molecules in 3D alone", () => {
  const solid = { kind: "ball" } as unknown as NonNullable<Layout["solids"]>[number];
  const bare: Layout = { lines: [], polys: [], texts: [], circles: [], fills: [], solids: [solid], bounds: { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } }, zoom: 1, reach: [] };

  it("is one with molecules in 3D and nothing drawn flat; what is written over them does not count", () => {
    expect(onlySolids(bare)).toBe(true);
    expect(onlySolids({ ...bare, solidsTexts: [{} as Layout["texts"][number]], measures: [{} as NonNullable<Layout["measures"]>[number]] })).toBe(true);
  });

  it("is not one with no molecules in 3D, or with a bond, a label, a shape, an arrow or a pen's stroke beside them", () => {
    expect(onlySolids({ ...bare, solids: [] })).toBe(false);
    expect(onlySolids({ ...bare, solids: undefined })).toBe(false);
    const some = [{}] as never[];
    for (const flat of ["lines", "polys", "texts", "circles", "fills", "curves", "under", "shapes", "inks"] as const) {
      expect(onlySolids({ ...bare, [flat]: some }), flat).toBe(false);
    }
  });
});

describe("a picture's frame", () => {
  it("says its view and its pixels to the view's unit, where its SVG says them", () => {
    const frame = rasterFrame('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -3 10 5" width="100" height="50"></svg>', 192);
    expect(frame.view).toEqual([-2, -3, 10, 5]);
    // (10 px to the unit at 96 dpi, twice that at 192)
    expect(frame.perUnit).toBe(20);
    expect([frame.width, frame.height]).toEqual([200, 100]);
  });
});

describe("the context a picture of molecules in 3D is drawn in", () => {
  it("holds its colours premultiplied by their alpha, so a smoothed edge is read as its own colour, part clear, not as a darker one", () => {
    // (a pixel half covered by a light ball leaves the GPU as half its colour with half the alpha:
    // read as not premultiplied, that is a grey twice as dark, a line round the ball on a white slide)
    expect(PICTURE_CONTEXT.premultipliedAlpha).toBe(true);
    // (clear round the molecules, smoothed, and kept to be read into the picture)
    expect(PICTURE_CONTEXT).toMatchObject({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  });
});
