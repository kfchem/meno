/**
 * A picture on the page is in the page's SVG: its own bytes, where it lies,
 * as large and turned as it is, on its level - the whole page exported, a
 * selection of it alone, or a slide it lies on. One whose image cannot be
 * had is left out, and said.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { styleOf } from "../../../lib/chem/style";
import { WRITERS } from "../../../lib/io/writers";
import type { OptionValues } from "../../../lib/options";
import { holdPicture } from "../../../lib/picture/held";
import { useNotices } from "../../notices";
import { createWorkspaceDocument } from "./document";
import { useFileActions, type FileActions } from "./fileActions";
import { textures } from "./components/pictureTextures";
import { slideExport } from "./presenting/printPage";
import { EditorProvider, storeOf } from "./store";
import type { Drawn, PdfItem, PictureItem } from "./store/types";
import { notInSvg, picturesNotHad } from "./utils/pictureShown";
import "../../../testing/slidesThere";
import "../../../testing/exportingThere";

await (await import("../../../test/appsFiles")).appsFiles();

// (the dialog and the writing, as Tauri would have them: each file written kept)
const io = vi.hoisted(() => ({ written: new Map<string, string>() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => "/pages/page.svg" }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists: async () => false }));
vi.mock("../../../lib/io/writeDocument", () => ({ writeDocument: async (path: string, text: string) => (io.written.set(path, text), null) }));
vi.mock("../../fonts/embeddableFaces", () => ({ embeddableFacesReady: async () => {} }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A PNG 4 pixels by 2, of no pixels: its signature, its header and its end. */
const PNG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 2, 8, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0]);

/** The same, its header damaged so that no image is made of it, though it says its size. */
const DAMAGED = PNG.map((b, i) => (i === 24 ? 99 : b));

const mounted: (() => Promise<void>)[] = [];
/** The images the window was asked to make: made of every image's bytes but the damaged one's, as its decoder does. */
let made = 0;
beforeEach(() => {
  made = 0;
  vi.stubGlobal("createImageBitmap", async (blob: Blob) => {
    made++;
    if (new Uint8Array(await blob.arrayBuffer())[24] === 99) throw new Error("no image");
    return { close: () => undefined };
  });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const unmount of mounted.splice(0)) await unmount();
  io.written.clear();
  useNotices.setState({ notices: [] });
});

/** A page with C-C drawn round (0, 0) and these pictures on it, and its Export to SVG: the file's text, or none. */
async function page(pictures: PictureItem[]) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  store.getState().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
  // (put there, then brought to its level, as *Bring to front* does)
  doc.edit("pictures", (d) => ({ ...d, pictures: pictures.map((p) => ({ ...p, level: undefined })) }));
  doc.edit("front", (d) => ({ ...d, pictures }));
  const held: { files?: FileActions } = {};
  function Probe() {
    held.files = useFileActions();
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const events = { addEventListener: none, removeEventListener: none };
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, ...events }, xr: { enabled: false, ...events } } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : none),
  });
  await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
  await act(async () => void root.render(<EditorProvider tabId="t" document={doc}><Probe /></EditorProvider>));
  mounted.push(async () => act(async () => root.unmount()));
  const exported = async (part?: Drawn, options: OptionValues = {}) => {
    await act(async () => held.files!.exportAs(WRITERS.svg, options, [], part));
    expect(held.files!.error).toBeNull();
    return io.written.get("/pages/page.svg")!;
  };
  /** The page exported as a PNG: what the canvas was given to draw, and why no file was written, if none was. */
  const exportedPng = async () => {
    await act(async () => held.files!.exportAs(WRITERS.png, { width: "drawn", dpi: "600" }));
    return { file: io.written.get("/pages/page.svg.png"), error: held.files!.error };
  };
  /** The page exported as a PDF. */
  const exportedPdf = async () => {
    await act(async () => held.files!.exportAs(WRITERS.pdf, { width: "drawn" }));
    return { file: io.written.get("/pages/page.svg.pdf") as unknown as Uint8Array | undefined, error: held.files!.error };
  };
  return { state: () => store.getState(), doc, exported, exportedPng, exportedPdf };
}

const viewOf = (svg: string) => / viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);
const images = (svg: string) => [...svg.matchAll(/<image [^>]*>/g)].map(([tag]) => tag);
const n = (tag: string, name: string) => Number(new RegExp(` ${name}="([-\\d.e]+)"`).exec(tag)![1]);

const PDF: PdfItem = { id: 800, name: "a.pdf", sha256: "a".repeat(64), pages: [[595, 842]], x: 100, y: 0, page: 0, point: 0.02 };
const notInIt = () => useNotices.getState().notices.filter((x) => x.title === "Not in the SVG").map((x) => x.text);

describe("a PDF and a text's sheet on the page, which its SVG has no drawing of", () => {
  it("are said not to be in it, with a picture that cannot be read; a text in the column alone is none of them", async () => {
    const p = await page([{ id: 700, name: "p", sha256: "0".repeat(64), media: "image/png", px: [4, 2], x: 10, y: 5, w: 8, h: 4 }]);
    p.state().addTexts([{ name: "column.txt", text: "in the column" }]);
    p.state().addTexts([{ name: "a.txt", text: "one" }], { x: 100, y: 0 });
    p.state().addTexts([{ name: "b.txt", text: "two" }], { x: 200, y: 0 });
    p.doc.edit("a PDF", (d) => ({ ...d, pdfs: [PDF] }));
    expect(await p.exported()).toContain("<line ");
    expect(notInIt()).toEqual(["A PDF and 2 texts on the page. A picture could not be read."]);
  });

  it("are said not to be in a PDF either, a text alone of the two: a PDF's pages are drawn in it", async () => {
    const p = await page([]);
    p.state().addTexts([{ name: "a.txt", text: "one" }], { x: 100, y: 0 });
    const { file, error } = await p.exportedPdf();
    expect(error).toBeNull();
    expect(new TextDecoder("latin1").decode(file!.slice(0, 8))).toBe("%PDF-1.7");
    expect(useNotices.getState().notices.map((x) => [x.title, x.text])).toEqual([["Not in the PDF", "A text on the page."]]);
  });

  it("are said of a selection's SVG where they are selected, and of a slide's where they lie on it", async () => {
    const p = await page([]);
    p.state().addTexts([{ name: "a.txt", text: "one" }], { x: 0, y: 4 });
    p.doc.edit("a PDF", (d) => ({ ...d, pdfs: [PDF] }));
    const { atoms, bonds } = p.state().model;
    await p.exported({ atoms, bonds });
    expect(notInIt()).toEqual([]);
    p.state().addSlide({ x: 0, y: 0, w: 32, h: 18 });
    await p.exported(slideExport(p.state(), p.state().slides[0], styleOf(p.state().docStyle))!.part);
    expect(notInIt()).toEqual(["A text on the page."]);
    await p.exported({ atoms, bonds, pdfs: [PDF] });
    expect(notInIt()).toEqual(["A PDF on the page."]);
  });
});

describe("a picture on the page, in the page's SVG", () => {
  it("is there with its own bytes, at its place and size, the view as wide as it reaches, under the drawing of its level", async () => {
    const { sha256 } = (await holdPicture(PNG))!;
    const at: PictureItem = { id: 700, name: "p", sha256, media: "image/png", px: [4, 2], x: 10, y: 5, w: 8, h: 4 };
    const p = await page([at]); const svg = await p.exported();
    const [image] = images(svg);
    expect(image).toContain(`href="data:image/png;base64,${btoa(String.fromCharCode(...PNG))}"`);
    // (its top left corner: 10 - 4, and 5 + 2 up, which is -7 in an SVG)
    expect([n(image, "x"), n(image, "y"), n(image, "width"), n(image, "height")]).toEqual([6, -7, 8, 4]);
    expect(image).not.toContain("transform");
    const [x, y, w] = viewOf(svg);
    expect(x + w).toBeGreaterThanOrEqual(14);
    expect(x).toBeLessThan(-1);
    expect(y).toBeLessThanOrEqual(-7);
    expect(svg.indexOf("<image ")).toBeLessThan(svg.indexOf("<line "));
    expect(notInIt()).toEqual([]);
  });

  it("is turned as it lies, and over the drawing where its level is", async () => {
    const { sha256 } = (await holdPicture(PNG))!;
    // (a quarter turn anticlockwise: -90 degrees in an SVG, whose y is down; 4 wide and 8 high as it lies, over the bond)
    const at: PictureItem = { id: 700, name: "p", sha256, media: "image/png", px: [4, 2], x: 0, y: 1, w: 8, h: 4, turn: Math.PI / 2, level: 1 };
    const svg = await (await page([at])).exported();
    expect(images(svg)[0]).toContain('transform="rotate(-90 0 -1)"');
    expect(svg.indexOf("<image ")).toBeGreaterThan(svg.lastIndexOf("<line "));
    const [x, y, w, h] = viewOf(svg);
    expect(x).toBeCloseTo(-2.375, 6);
    expect(w).toBeCloseTo(4.75, 6);
    expect(y).toBeCloseTo(-5.375, 6);
    expect(h).toBeCloseTo(8.75, 6);
  });

  it("is in a selection's only where it is selected, and alone where nothing else is", async () => {
    const { sha256 } = (await holdPicture(PNG))!;
    const at = (id: number, x: number): PictureItem => ({ id, name: "p", sha256, media: "image/png", px: [4, 2], x, y: 0, w: 8, h: 4 });
    const p = await page([at(700, 10), at(701, 30)]);
    expect(images(await p.exported({ atoms: [], bonds: [], pictures: [at(701, 30)] })).map((i) => n(i, "x"))).toEqual([26]);
    expect(images(await p.exported({ atoms: p.state().model.atoms, bonds: p.state().model.bonds }))).toEqual([]);
    expect(images(await p.exported()).map((i) => n(i, "x"))).toEqual([6, 26]);
  });

  it("goes with a slide it lies on, the slide's own Export: there too where nothing else lies on it", async () => {
    const { sha256 } = (await holdPicture(PNG))!;
    const p = await page([{ id: 700, name: "p", sha256, media: "image/png", px: [4, 2], x: 100, y: 0, w: 8, h: 4 }]);
    p.state().addSlide({ x: 100, y: 0, w: 32, h: 18 });
    const got = slideExport(p.state(), p.state().slides[0], styleOf(p.state().docStyle))!;
    expect(got.part.pictures!.map((x) => x.id)).toEqual([700]);
    expect(images(await p.exported(got.part))).toHaveLength(1);
  });

  it("is left out, and said, where no image can be made of its bytes: as the page found, or by trying", async () => {
    const { sha256 } = (await holdPicture(DAMAGED))!;
    const p = await page([{ id: 700, name: "p", sha256, media: "image/png", px: [4, 2], x: 10, y: 5, w: 8, h: 4 }]);
    expect(images(await p.exported())).toEqual([]);
    expect(notInIt()).toEqual(["A picture could not be read."]);
    expect(made).toBe(1);
    // (on the page, crossed there: nothing to try)
    textures.set(sha256, { texture: null, unread: true, users: 1, waiting: new Set() });
    expect(images(await p.exported())).toEqual([]);
    textures.set(sha256, { texture: new THREE.Texture(), users: 1, waiting: new Set() });
    expect(images(await p.exported())).toHaveLength(1);
    textures.delete(sha256);
    expect(made).toBe(1);
  });

  it("is said where its image cannot be had, the rest written", async () => {
    const svg = await (await page([{ id: 700, name: "p", sha256: "0".repeat(64), media: "image/png", px: [4, 2], x: 10, y: 5, w: 8, h: 4 }])).exported();
    expect(images(svg)).toEqual([]);
    expect(svg).toContain("<line ");
    expect(JSON.stringify(useNotices.getState())).toContain("A picture could not be read.");
    expect(notInSvg({ left: [], missing: [] })).toBeNull();
    expect(picturesNotHad([{ media: "image/png" }, { media: "video/mp4" }, { media: "video/mp4" }])).toBe("A picture and 2 films could not be read.");
  });

  it("is in it as wide as asked with the rest, all of them smaller alike", async () => {
    const { sha256 } = (await holdPicture(PNG))!;
    const p = await page([{ id: 700, name: "p", sha256, media: "image/png", px: [4, 2], x: 100, y: 0, w: 8, h: 4 }]);
    const own = await p.exported();
    // (as it was before there was a width to ask for)
    expect(await p.exported(undefined, { width: "drawn", typedWidth: "50 mm" })).toBe(own);
    const made = await p.exported(undefined, { width: "typed", typedWidth: "50 mm" });
    // (its size in the file with its unit, in points, to a ten-thousandth)
    const size = (svg: string) => / width="([\d.]+)pt" height="([\d.]+)pt"/.exec(svg)!.slice(1).map(Number);
    expect((size(made)[0] * 25.4) / 72).toBeCloseTo(50, 4);
    expect(made.replace(/ width="[^"]+" height="[^"]+"/, "")).toBe(own.replace(/ width="[^"]+" height="[^"]+"/, ""));
  });

  it("is in a PNG too, under the drawing, and what is not in it said as of an SVG", async () => {
    const drawnOn: string[] = [];
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => ({ drawImage: () => undefined }), toBlob: (done: (b: Blob) => void) => done(new Blob([PNG])) }),
    });
    vi.stubGlobal("Image", class { src = ""; decode = async () => undefined; });
    const url = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (void (b as Blob).text().then((t) => drawnOn.push(t)), "blob:one"));
    try {
      const { sha256 } = (await holdPicture(PNG))!;
      const p = await page([{ id: 700, name: "p", sha256, media: "image/png", px: [4, 2], x: 10, y: 5, w: 8, h: 4 }]);
      p.doc.edit("a PDF", (d) => ({ ...d, pdfs: [PDF] }));
      const { file, error } = await p.exportedPng();
      expect(error).toBeNull();
      expect(file).toBeDefined();
      expect(images(drawnOn[0])).toHaveLength(1);
      expect(drawnOn[0].indexOf("<image ")).toBeLessThan(drawnOn[0].indexOf("<line "));
      expect(useNotices.getState().notices.map((x) => [x.title, x.text])).toEqual([["Not in the PNG", "A PDF on the page."]]);
    } finally {
      url.mockRestore();
    }
  });
});
