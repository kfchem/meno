/**
 * Export's PDF of what is selected: one page as large as it, or as wide as
 * asked - measured in the file written.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { unzlibSync } from "fflate";
import { parse } from "opentype.js/dist/opentype.mjs";
import { addFallbackGlyphs, readGlyphs, registerGlyphs, type ReadFont } from "../../../../lib/chem/labelFonts";
import { ACS_1996 } from "../../../../lib/chem/style";
import type { PagesDeps } from "../../../../lib/pdf/drawnPages";
import { factorFor, mmOfPx, widthSaid } from "../../../../lib/picture/askedWidth";
import { exportKindOf, exportPxPerWorld, seenDrawingSvg, seenDrawingSvgs } from "../fileActions";
import type { Drawn, PdfItem, PictureItem, WorkspaceText } from "../store/types";
import { PART_DPI, partDrawn, partPdf } from "./partPdf";
import type { PageDeps } from "./printPage";

vi.mock("../solidsOnLevels", () => ({ solidsOnLevels: async (_ms: unknown, _l: unknown, _s: unknown, dpi: number) => (asked.push(dpi), []) }));
/** The resolutions molecules in 3D were asked for at. */
const asked: number[] = [];

const fileOf = (name: string) => {
  const b = readFileSync(new URL(`../../../../assets/fonts/${name}`, import.meta.url));
  return { bytes: new Uint8Array(b), read: async () => parse(new Uint8Array(b).buffer, { lowMemory: true }) as unknown as ReadFont };
};
const PLEX = fileOf("IBMPlexSans-Regular.ttf");
beforeAll(async () => {
  registerGlyphs("IBM Plex Sans", readGlyphs(await PLEX.read()));
  addFallbackGlyphs(readGlyphs(await fileOf("IBMPlexSansJP-Regular.ttf").read()));
});

const STYLE = { ...ACS_1996, fontFamily: "IBM Plex Sans" };
const PAGE = { aromaticEnabled: false, aromaticRings: {} };
const deps: PageDeps & PagesDeps = {
  drawing: (part, dpi) => seenDrawingSvgs(part, PAGE, STYLE, false, dpi),
  allowed: async (sha) => (sha.startsWith("n") ? "no" : "full"),
  pdfPage: async () => new Uint8Array([9]),
  picture: async (p) => (p.sha256.startsWith("0") ? null : { bytes: new Uint8Array([p.id]), media: p.media }),
  hold: (bytes) => `held:${bytes[0]}`,
  font: async (family) => (family === "IBM Plex Sans" ? PLEX : null),
  image: async () => ({ width: 1, height: 1, rgba: new Uint8Array([255, 0, 0, 255]) }),
  bold: 0.035,
  slant: 0.2,
};

/** The PDF's pages: how many, the first one's size in points, its drawing, and its words. */
function read(bytes: Uint8Array) {
  const s = new TextDecoder("latin1").decode(bytes);
  const stream = (id: number) => {
    const from = s.indexOf(`\n${id} 0 obj\n`);
    const m = /\/Length (\d+) >>\nstream\n/.exec(s.slice(from))!;
    const at = from + m.index + m[0].length;
    return new TextDecoder().decode(unzlibSync(bytes.slice(at, at + Number(m[1]))));
  };
  const size = /\/MediaBox \[0 0 (\S+) (\S+)\]/.exec(s)!.slice(1).map(Number);
  const ops = stream(Number(/\/MediaBox[^\n]*?\/Contents (\d+)/.exec(s)![1]));
  // (each letter's code back to what it was written as)
  const back = new Map([...s.matchAll(/\/ToUnicode (\d+)/g)].flatMap((m) => [...stream(Number(m[1])).matchAll(/^<(\w+)> <(\w+)>$/gm)].map((x) => [x[1], String.fromCharCode(parseInt(x[2], 16))] as const)));
  const words = [...ops.matchAll(/.* TJ$/gm)].flatMap(([line]) => [...line.matchAll(/<(\w+)>/g)].map((c) => back.get(c[1]))).join("");
  return { pages: (s.match(/\/Type \/Page\b(?!s)/g) ?? []).length, size, ops, words };
}

/** A row of `n` bonds with an O at its end, with words under it. */
const row = (n: number, more: Partial<Drawn> = {}): Drawn => ({
  atoms: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, el: i === n ? "O" : "C", x: i * 2, y: 0 })),
  bonds: Array.from({ length: n }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })),
  captions: [{ id: 900, x: 4, y: -6, text: "H2SO4" }],
  ...more,
}) as unknown as Drawn;
const pdfItem = (sha: string, x: number): PdfItem => ({ id: 800, name: `${sha}.pdf`, sha256: sha.repeat(64), pages: [[595, 842]], x, y: 0, page: 0, point: 0.02 });

describe("a PDF of what is selected", () => {
  it("is one page exactly as large as its picture, its words found as they were typed", async () => {
    const svg = await seenDrawingSvg(row(8), PAGE, STYLE);
    const [w, h] = / width="([^"]+)" height="([^"]+)"/.exec(svg)!.slice(1).map(Number);
    const { bytes, said } = await partPdf(row(8), PAGE, STYLE, null, deps, "/work/acid.pdf");
    const page = read(bytes);
    expect(page.pages).toBe(1);
    // (a pixel is 0.75 pt)
    expect(page.size[0]).toBeCloseTo(w * 0.75, 2);
    expect(page.size[1]).toBeCloseTo(h * 0.75, 2);
    expect(page.words).toContain("H2SO4");
    expect(said).toBeNull();
    // (a unit of the page is as many points on paper as the style prints it)
    const scale = Number(/^(\S+) 0 0 \S+ \S+ \S+ cm$/m.exec(page.ops.split("\n").slice(1).join("\n"))![1]);
    expect(scale).toBeCloseTo(exportPxPerWorld(STYLE) * 0.75, 4);
  });

  it("is as wide as asked where it is wider, all of it smaller alike; and at its own size where it is not", async () => {
    const { size } = read((await partPdf(row(40), PAGE, STYLE, 178, deps, "a.pdf")).bytes);
    // (178 / 25.4 x 72)
    expect(size[0]).toBeCloseTo(504.57, 2);
    const own = read((await partPdf(row(40), PAGE, STYLE, null, deps, "a.pdf")).bytes).size;
    expect(size[1] / own[1]).toBeCloseTo(size[0] / own[0], 4);
    expect(read((await partPdf(row(2), PAGE, STYLE, 178, deps, "a.pdf")).bytes).size).toEqual(read((await partPdf(row(2), PAGE, STYLE, null, deps, "a.pdf")).bytes).size);
  });

  it("draws molecules in 3D at 600 dots an inch of the page it makes", async () => {
    asked.length = 0;
    const d = await partDrawn(row(40), PAGE, STYLE, deps.allowed);
    await partPdf(row(40), PAGE, STYLE, 89, deps, "a.pdf");
    expect(PART_DPI).toBe(600);
    expect(asked).toEqual([expect.closeTo(600 * factorFor(89, mmOfPx(d.width)), 6)]);
  });

  it("holds the pages of PDFs in it that may be printed, and reaches as far; one that may not is left out of both, and said by name", async () => {
    // (a page 595 pt wide at 0.02 of the page's units a point: 11.9, from 100)
    const drawn = await partDrawn(row(2, { pdfs: [pdfItem("a", 100)] }), PAGE, STYLE, deps.allowed);
    expect(drawn.box.x1).toBeCloseTo(105.95, 9);
    expect(drawn.width).toBeCloseTo((drawn.box.x1 - drawn.box.x0) * exportPxPerWorld(STYLE), 6);
    const { bytes, said } = await partPdf(row(2, { pdfs: [pdfItem("a", 100), pdfItem("n", 300)] }), PAGE, STYLE, null, deps, "a.pdf");
    const page = read(bytes);
    expect(page.size[0]).toBeCloseTo(drawn.width * 0.75, 2);
    expect(page.ops.match(/ Do$/gm)).toHaveLength(1);
    expect(said).toBe(`Left out of the PDF, as its author does not allow printing: n.pdf.`);
  });

  it("holds the pictures among it, and says what it has no form for on paper and what could not be read", async () => {
    const at = (id: number, sha: string, media: PictureItem["media"] = "image/png") => ({ id, name: "p", sha256: sha.repeat(64), media, px: [4, 2], x: 4, y: 0, w: 4, h: 2 }) as PictureItem;
    const part = row(2, {
      pictures: [at(1, "a"), at(2, "0"), at(3, "0", "video/mp4")],
      sheets: [{}, {}] as WorkspaceText[],
      flow: { sets: [], steps: [{}], wires: [] } as unknown as Drawn["flow"],
    });
    const { bytes, said } = await partPdf(part, PAGE, STYLE, null, deps, "a.pdf");
    expect(read(bytes).ops.match(/ Do$/gm)).toHaveLength(1);
    expect(said).toBe("Left out of the PDF: 2 texts, a workflow, a picture, a film.");
  });

  it("is told of before it is written as an SVG is, by the same sizes", async () => {
    const d = await partDrawn(row(40), PAGE, STYLE, deps.allowed);
    const svg = await seenDrawingSvg(row(40), PAGE, STYLE);
    expect(d.width).toBeCloseTo(Number(/ width="([^"]+)"/.exec(svg)![1]), 9);
    expect(widthSaid(d, 178)).toMatch(/ mm made 178 mm: bonds [\d.]+ pt, letters [\d.]+ pt, lines [\d.]+ pt\.$/);
  });
});

it("a page a PDF or a PNG was opened on is not offered as that kind first: they lie on it", () => {
  const drawn = { solid: false, reaction: false, drawn: true };
  expect(exportKindOf({ savedPath: null, openedName: "/in/paper.pdf" }, drawn)).toBeUndefined();
  expect(exportKindOf({ savedPath: null, openedName: "/in/scheme.png" }, drawn)).toBeUndefined();
  expect(exportKindOf({ savedPath: null, openedName: "/in/a.mol" }, drawn)).toBe("mol");
});
