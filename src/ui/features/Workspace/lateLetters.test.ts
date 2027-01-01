import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WordsMark } from "../../../lib/chem/captions";
import { ACS_1996 } from "../../../lib/chem/style";
import "../../../testing/exportingThere";

/*
 * A picture whose words need a typeface's file that comes late, or never: every letter is in it all the same - as a shape or, where the
 * file is not to be had, as text for the reader's own typefaces - and it is made, whatever becomes of the file. The first picture each
 * time: every module new, nothing read.
 */
vi.mock("troika-three-text", async (real) => ({ ...(await real<object>()), preloadFont: (_: unknown, done: () => void) => done() }));
// (a typeface of the computer's own that has no Japanese letters: Plex Sans's file, under a name Meno does not ship; its bold and italic too)
vi.mock("@tauri-apps/api/core", async (real) => ({
  ...(await real<object>()),
  invoke: (command: string, of: { family: string; weight?: number; italic?: boolean }) =>
    command === "font_file" && of.family === "Own" ? held(of.weight === 700 ? "OwnBold" : of.italic ? "OwnItalic" : "Own", of.weight === 700 ? "Bold" : of.italic ? "Italic" : "Regular") : Promise.reject(new Error(command)),
}));

const bytesOf = (path: string) => {
  const b = readFileSync(new URL(path, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
/** The files that do not come until let go of, by a part of their name; and what lets go of them. */
let late: string[] = [];
let letGo: (() => void)[] = [];
async function held(name: string, as: string): Promise<ArrayBuffer> {
  if (late.some((l) => name === l)) await new Promise<void>((done) => letGo.push(done));
  return bytesOf(`../../../../src-tauri/resources/fonts/IBMPlexSans-${as}.ttf`);
}

const JAPANESE = "IBMPlexSansJP-Regular.ttf";
const WATER = "\u6C34";
const aromatic = { aromaticEnabled: false, aromaticRings: {} };
const style = { ...ACS_1996, fontFamily: "IBM Plex Sans" };
const all = (text: string, as: Partial<WordsMark>) => ({ text, marks: [{ from: 0, to: text.length, ...as }] });
const words = {
  "a typeface of the computer's own": { text: `${WATER} aq.`, font: "Own" },
  "Meno's own": { text: `${WATER} aq.` },
  "in bold": { ...all(`${WATER} aq.`, { bold: true }), font: "Own" },
  "in italic": { ...all(`${WATER} aq.`, { italic: true }), font: "Own" },
};
const part = (of: { text: string; font?: string; marks?: WordsMark[] }) => ({ atoms: [], bonds: [], captions: [{ id: 5, x: 0, y: 3, ...of }] });

/** The pictures handed to the web view to draw, as SVG. */
let drawn: Blob[] = [];
let shapesOf: (family: string) => string;
let copied: (of: { text: string; font?: string }) => Promise<string[]>;
let written: (of: { text: string; font?: string }) => Promise<string>;
beforeEach(async () => {
  [late, letGo, drawn] = [[], [], []];
  vi.stubGlobal("fetch", async (url: string) => {
    const path = /(?:src|src-tauri)\/(?:assets|resources)\/.*$/.exec(url)![0];
    if (late.some((l) => path.endsWith(l))) await new Promise<void>((done) => letGo.push(done));
    return { ok: true, arrayBuffer: async () => bytesOf(`../../../../${path}`) };
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ drawImage: () => undefined }), toBlob: (done: (b: Blob) => void) => done(new Blob([])) }) });
  vi.stubGlobal("Image", class { src = ""; decode = async () => undefined; });
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => ((b as Blob).type === "image/svg+xml" && drawn.push(b as Blob), "blob:one"));
  vi.resetModules();
  const [{ setPlatform }, { none }, own, { desktop }] = await Promise.all([import("../../../lib/platform"), import("../../../lib/platform/none"), import("../../../lib/platform/app/typefaces"), import("../../../lib/platform/app/transport")]);
  setPlatform({ ...none, typefaces: own.typefaces(desktop) });
  const [{ pictureItems }, { seenDrawingSvg }, { embeddableFacesReady }, { labelFont }] = await Promise.all([
    import("./picture"), import("./exportMade"), import("../../fonts/embeddableFaces"), import("../../../lib/chem/labelFonts"),
  ]);
  shapesOf = (family) => labelFont(family).outline(WATER)!.map((o) => o.type).join("");
  copied = async (of) => {
    drawn = [];
    // (an empty blob is no PNG: what is looked at is what it was to be drawn from)
    await pictureItems(part(of), aromatic, style, new Set(["png"] as const), 600).catch(() => []);
    return Promise.all(drawn.map((b) => b.text()));
  };
  // (as Export writes an SVG: useFileActions)
  written = async (of) => {
    await embeddableFacesReady();
    return seenDrawingSvg(part(of), aromatic, style, true);
  };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}, 60_000);
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Whether `made` has come to an end by now. */
const over = async (made: Promise<unknown>) => {
  let yes = false;
  void made.then(() => (yes = true));
  await new Promise((done) => setImmediate(done));
  return yes;
};
/** Once `n` files that do not come have been asked for. */
const askedFor = (n: number) => vi.waitFor(() => expect(letGo.length).toBeGreaterThanOrEqual(n), { timeout: 8000, interval: 20 });
const asShapes = (svg: string) => [...svg.matchAll(/ d="([^"]*Q[^"]*)"/g)].map((m) => m[1].replace(/[^A-Z]/g, "")).join(" ");
const TEXT_WITH_WATER = new RegExp(`<text [^>]*>[^<]*${WATER}`);

describe("a picture whose letters come late", () => {
  it("is not made before they are there, then whole: the Japanese ones, 2 s late, in each typeface, bold and italic", async () => {
    late = [JAPANESE];
    const made = Promise.all(Object.values(words).map((of) => copied(of)));
    const file = written(words["a typeface of the computer's own"]);
    await askedFor(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await over(made)).toBe(false);
    expect(await over(file)).toBe(false);
    expect(drawn).toEqual([]);
    letGo.forEach((go) => go());
    await made;
    expect(await file).toContain("@font-face{font-family:'IBM Plex Sans JP'");
    for (const [name, of] of Object.entries(words)) {
      const [svg, ...others] = await copied(of);
      expect(others, name).toEqual([]);
      expect(svg, name).not.toMatch(/<text|@font-face/);
      expect(asShapes(svg), name).toContain(shapesOf(of === words["Meno's own"] ? "IBM Plex Sans" : "Own"));
    }
  }, 60_000);

  it("is not made before a bold or an italic is there", async () => {
    late = ["OwnBold", "OwnItalic"];
    const made = Promise.all([copied(words["in bold"]), copied(words["in italic"])]);
    await askedFor(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await over(made)).toBe(false);
    expect(drawn).toEqual([]);
    letGo.forEach((go) => go());
    await made;
    expect(drawn).toHaveLength(2);
  }, 60_000);
});

describe("a typeface of the computer's own whose file comes last", () => {
  it("is waited for by an SVG that carries its letters, which are Meno's where that typeface has none", async () => {
    late = ["Own"];
    const file = written(words["a typeface of the computer's own"]);
    await askedFor(1);
    expect(await over(file)).toBe(false);
    letGo.forEach((go) => go());
    expect(await file).toContain("@font-face{font-family:'IBM Plex Sans JP'");
  }, 60_000);
});

describe("a picture whose letters never come", () => {
  it("is made all the same, its words text: copied in each typeface, bold and italic, and exported", async () => {
    late = [JAPANESE];
    for (const [name, of] of Object.entries(words)) {
      const made = copied(of);
      await askedFor(1);
      expect(await over(made), name).toBe(false);
      await vi.advanceTimersByTimeAsync(10_000);
      const [svg] = await made;
      expect(svg, name).toMatch(TEXT_WITH_WATER);
      expect(svg, name).not.toContain("@font-face");
    }
    const file = written(words["a typeface of the computer's own"]);
    await askedFor(2);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await file).toMatch(TEXT_WITH_WATER);
  }, 60_000);

  it("is made with a bold or an italic that never comes in the typeface's upright letters, none left out", async () => {
    late = ["OwnBold", "OwnItalic"];
    for (const name of ["in bold", "in italic"] as const) {
      const made = copied(words[name]);
      await askedFor(name === "in bold" ? 1 : 2);
      await vi.advanceTimersByTimeAsync(10_000);
      const [svg] = await made;
      expect(svg, name).not.toMatch(/<text/);
      expect(asShapes(svg), name).toContain(shapesOf("Own"));
    }
  }, 60_000);

  it("is made though the page's own typeface, which its words are measured in, never comes", async () => {
    vi.stubGlobal("document", { ...document, fonts: { load: () => new Promise(() => undefined) } });
    vi.stubGlobal("FontFace", class {});
    const made = copied(words["Meno's own"]);
    expect(await over(made)).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(asShapes((await made)[0])).toContain(shapesOf("IBM Plex Sans"));
  }, 60_000);

  it("waits for nothing where the file is refused: its words are text at once", async () => {
    const come = fetch;
    vi.stubGlobal("fetch", (url: string) => (url.endsWith(JAPANESE) ? Promise.reject(new TypeError("refused")) : come(url)));
    for (const [name, of] of Object.entries(words)) expect((await copied(of))[0], name).toMatch(TEXT_WITH_WATER);
    expect(await written(words["Meno's own"])).toMatch(TEXT_WITH_WATER);
  }, 60_000);
});
