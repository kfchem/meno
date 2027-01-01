import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * What a letter set bold or italic asks for: the typeface's own file of it, from Meno's own or the system's, read as the first letter
 * is set so and never before.
 */
const app = vi.hoisted(() => ({ asked: [] as { family: string; weight?: number; italic?: boolean }[], fetched: [] as string[], preloaded: [] as string[], has: new Map<string, ArrayBuffer>() }));
vi.mock("troika-three-text", () => ({
  configureTextBuilder: () => undefined,
  preloadFont: ({ font }: { font: string }, done: () => void) => {
    app.preloaded.push(font);
    done();
  },
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, of: { family: string; weight?: number; italic?: boolean }) => {
    const face = (weight = 400, italic = false) => app.has.get(`${of.family}${weight === 400 ? "" : weight === 700 ? " bold" : ` ${weight}`}${italic ? " italic" : ""}`);
    if (command === "font_weights") return [400, 700].filter((w) => face(w));
    app.asked.push(of);
    const bytes = face(of.weight, of.italic);
    if (!bytes) throw new Error("no such face");
    return bytes;
  },
}));

const bytesOf = (path: string) => {
  const b = readFileSync(new URL(path, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const PLEX = bytesOf("../../assets/fonts/IBMPlexSans-Regular.ttf");
const BOLD = bytesOf("../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf");
const ITALIC = bytesOf("../../../src-tauri/resources/fonts/IBMPlexSans-Italic.ttf");

let typefaces: typeof import("./typefaces");
let letters: typeof import("../../lib/chem/labelFonts");
beforeEach(async () => {
  Object.assign(app, { asked: [], fetched: [], preloaded: [], has: new Map() });
  vi.stubGlobal("fetch", async (url: string) => {
    app.fetched.push(url);
    const bytes = /Bold\.ttf/.test(url) ? BOLD : /-Italic\.ttf/.test(url) ? ITALIC : PLEX;
    return { ok: true, arrayBuffer: async () => bytes };
  });
  let n = 0;
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => `blob:${n++}` }));
  vi.resetModules();
  const [{ setPlatform }, { none }, own, { desktop }] = await Promise.all([import("../../lib/platform"), import("../../lib/platform/none"), import("../../lib/platform/app/typefaces"), import("../../lib/platform/app/transport")]);
  setPlatform({ ...none, typefaces: own.typefaces(desktop) });
  typefaces = await import("./typefaces");
  letters = await import("../../lib/chem/labelFonts");
});
const known = () => typefaces.useLabelFonts.getState();

describe("a file of Meno's own that cannot be had", () => {
  const answers: [string, () => unknown][] = [
    ["a request that throws", () => { throw new TypeError("refused"); }],
    ["a request refused", () => Promise.reject(new TypeError("refused"))],
    ["nothing given", () => undefined],
    ["an answer that says no", async () => ({ ok: false, arrayBuffer: async () => PLEX })],
    ["an answer broken off", async () => ({ ok: true, arrayBuffer: () => Promise.reject(new TypeError("broken off")) })],
  ];
  it.each(answers)("is missing, and what waits for it goes on, its bold too: %s", async (_, answer) => {
    vi.stubGlobal("fetch", answer);
    await typefaces.typefaceRead("IBM Plex Sans");
    await typefaces.cutRead("IBM Plex Sans", { bold: true });
    expect(known().state).toEqual({ "IBM Plex Sans": "missing", [typefaces.cutName("IBM Plex Sans", { bold: true })]: "missing" });
  });

  it("is missing alone: its bold broken off, the typeface itself is ready", async () => {
    const whole = fetch;
    vi.stubGlobal("fetch", async (url: string) => (/Bold/.test(url) ? { ok: true, arrayBuffer: () => Promise.reject(new TypeError("broken off")) } : whole(url)));
    await typefaces.cutRead("IBM Plex Sans", { bold: true });
    expect(known().state).toEqual({ "IBM Plex Sans": "ready", [typefaces.cutName("IBM Plex Sans", { bold: true })]: "missing" });
  });
});

describe("a typeface's own bold and italic", () => {
  it("are read as they are first asked for, never with the typeface itself", async () => {
    await typefaces.typefaceRead("IBM Plex Sans");
    expect(app.fetched).toHaveLength(1);
    await typefaces.cutRead("IBM Plex Sans", { bold: true });
    expect(app.fetched).toHaveLength(2);
    expect(app.fetched[1]).toMatch(/IBMPlexSans-Bold\.ttf/);
    const name = typefaces.cutName("IBM Plex Sans", { bold: true });
    expect(known().state[name]).toBe("ready");
    // (the canvas has it too, before it is said to be there)
    expect(app.preloaded).toEqual([known().urls[name]]);
    expect(letters.labelFont("IBM Plex Sans").cut({ bold: true }).advance("m")).not.toBe(letters.labelFont("IBM Plex Sans").advance("m"));
    await typefaces.cutRead("IBM Plex Sans", { bold: true });
    expect(app.fetched).toHaveLength(2);
  });

  it("are the system's for one of the system's: asked for by the name it was found under", async () => {
    app.has.set("Liberation Sans", PLEX).set("Liberation Sans italic", ITALIC).set("Arial italic", BOLD);
    await typefaces.cutRead("Arial", { italic: true });
    expect(app.asked.filter((a) => a.italic)).toEqual([{ family: "Liberation Sans", weight: 400, italic: true }]);
    const name = typefaces.cutName("Arial", { italic: true });
    expect(known().state[name]).toBe("ready");
    expect(known().urls[name]).toMatch(/^blob:/);
  });

  it("are said to be missing where it has none: its upright letters stay what they are measured and drawn by", async () => {
    app.has.set("Some Sans", PLEX);
    await typefaces.cutRead("Some Sans", { bold: true, italic: true });
    expect(known().state[typefaces.cutName("Some Sans", { bold: true, italic: true })]).toBe("missing");
    expect(letters.labelFont("Some Sans").cut({ bold: true, italic: true })).toBe(letters.labelFont("Some Sans"));
    // (a Japanese typeface of Meno's own comes with none)
    await typefaces.cutRead("IBM Plex Sans JP", { bold: true });
    expect(known().state[typefaces.cutName("IBM Plex Sans JP", { bold: true })]).toBe("missing");
  });

  it("cannot be drawn from a file the canvas cannot read", async () => {
    app.has.set("Some Sans", PLEX).set("Some Sans bold", new ArrayBuffer(8));
    await typefaces.cutRead("Some Sans", { bold: true });
    expect(known().state[typefaces.cutName("Some Sans", { bold: true })]).toBe("unreadable");
  });

  it("are the default typeface's for one that cannot be had, as its upright letters are", async () => {
    await typefaces.cutRead("No Such Sans", { bold: true });
    const own = typefaces.cutName("IBM Plex Sans", { bold: true });
    expect(known().urls[typefaces.cutName("No Such Sans", { bold: true })]).toBe(known().urls[own]);
    expect(known().state[typefaces.cutName("No Such Sans", { bold: true })]).toBe("ready");
  });
});
