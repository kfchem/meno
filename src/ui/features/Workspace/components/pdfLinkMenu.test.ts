/**
 * A link in a PDF is followed from its right-click menu alone (docs/PDF.md,
 * *Links*): no click, with a key or without one, follows it - on the page
 * or in the column. Here: the link found under a right-click on the page,
 * at full size and spread, and that nothing but the menu follows a link.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...args: unknown[]) => invoke(...args), isTauri: () => true }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(() => Promise.resolve()) }));

import { appsPdf } from "../../../../test/appsPdf";
import { linkOnPdf } from "./pdfColumnReader";
import { pointOnPage, sheetUnder, type PdfPlace } from "../../../../lib/pdf/layout";
import type { PdfLink } from "../../../../lib/pdf/reader";

appsPdf();
const LETTER: [number, number] = [612, 792];
/** A web link and a link to page 3, on page 1 and page 2 of a PDF of three Letter pages: in points from each page's top left. */
const WEB: PdfLink = { rect: [72, 100, 300, 114], uri: "https://example.com/" };
const INSIDE: PdfLink = { rect: [72, 200, 140, 214], page: 2, y: 90 };

/** A PDF of three Letter pages, its top page's middle at the page's origin, laid at ACS 1996's point (0.125 of the page's units). */
const pdf = (more: Partial<PdfPlace> = {}): PdfPlace & { sha256: string } => ({ sha256: "c".repeat(64), pages: [LETTER, LETTER, LETTER], x: 0, y: 0, page: 0, ...more });

/** Every page's links, as the reader gives them, once asked for. */
async function linksCome(p: PdfPlace & { sha256: string }) {
  invoke.mockImplementation((cmd: string, args: { page: number }) => Promise.resolve(cmd === "pdf_links" ? (args.page === 0 ? [WEB] : args.page === 1 ? [INSIDE] : []) : null));
  for (let page = 0; page < p.pages.length; page++) linkOnPdf({ ...p, page, spread: false }, { x: 0, y: 0 });
  for (let k = 0; k < 4; k++) await Promise.resolve();
}

describe("where a point of the page lies on a PDF", () => {
  it("on its top page: 0.125 of the page's units a point, from its top left (measured: Letter is 76.5 by 99 there, its top left at -38.25, 49.5)", () => {
    const p = pdf();
    expect(sheetUnder(p, { x: 0, y: 0 })).toEqual({ s: { x: 0, y: 0, w: 76.5, h: 99 }, page: 0 });
    expect(pointOnPage(p, { x: -25.75, y: 36.125 })).toEqual({ page: 0, x: 100, y: 107 });
    expect(pointOnPage(p, { x: -38.5, y: 0 })).toBeNull();
    // (an icon: on no page - its pages are not read through it)
    expect(pointOnPage({ ...p, icon: true }, { x: 0, y: 0 })).toBeNull();
  });

  it("on a page spread: the second in its row, 4 units to the right of the first (measured: its middle at 80.5, 0)", () => {
    const p = pdf({ spread: true });
    expect(sheetUnder(p, { x: 80.5, y: 0 })).toEqual({ s: { x: 80.5, y: 0, w: 76.5, h: 99 }, page: 1 });
    expect(pointOnPage(p, { x: 54.75, y: 36.125 })).toEqual({ page: 1, x: 100, y: 107 });
    // (in the gap between them: on none)
    expect(pointOnPage(p, { x: 40.25, y: 0 })).toBeNull();
  });
});

describe("the link under a right-click on a PDF on the page", () => {
  beforeEach(() => invoke.mockReset());

  it("is the one there, on its top page, once its links have come - none beside it", async () => {
    const p = pdf();
    await linksCome(p);
    expect(linkOnPdf(p, { x: -25.75, y: 36.125 })).toEqual(WEB);
    // (a point left of it, and one under it)
    expect(linkOnPdf(p, { x: -38.25 + 71 * 0.125, y: 36.125 })).toBeNull();
    expect(linkOnPdf(p, { x: -25.75, y: 49.5 - 115 * 0.125 })).toBeNull();
    // (its page turned to the second: that page's link, where it lies there)
    expect(linkOnPdf({ ...p, page: 1 }, { x: -38.25 + 100 * 0.125, y: 49.5 - 207 * 0.125 })).toEqual(INSIDE);
  });

  it("is a page's own among its pages spread, and none on an icon", async () => {
    const p = pdf({ spread: true });
    await linksCome(p);
    expect(linkOnPdf(p, { x: 42.25 + 100 * 0.125, y: 49.5 - 207 * 0.125 })).toEqual(INSIDE);
    expect(linkOnPdf(p, { x: -25.75, y: 36.125 })).toEqual(WEB);
    expect(linkOnPdf({ ...p, spread: false, icon: true }, { x: 0, y: 0 })).toBeNull();
  });

  it("is none until its page's links have come, and is asked for once", async () => {
    const p = { ...pdf(), sha256: "d".repeat(64) };
    invoke.mockResolvedValue([WEB]);
    const came = vi.fn();
    expect(linkOnPdf(p, { x: -25.75, y: 36.125 }, came)).toBeNull();
    for (let k = 0; k < 4; k++) await Promise.resolve();
    expect(came).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(linkOnPdf(p, { x: -25.75, y: 36.125 })).toEqual(WEB);
  });
});

describe("a link followed", () => {
  const ui = join(process.cwd(), "src/ui");
  const sources = (readdirSync(ui, { recursive: true }) as string[])
    .map((f) => f.split("\\").join("/"))
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

  it("from its right-click menu alone: the PDF's menu is the one caller, on the page and in the column", () => {
    const callers = sources.filter((f) => /\bfollowLink\(/.test(readFileSync(join(ui, f), "utf8").replace(/export function followLink\(/, "")));
    expect(callers).toEqual(["features/Workspace/Workspace.tsx"]);
    const ws = readFileSync(join(ui, "features/Workspace/Workspace.tsx"), "utf8");
    const menu = ws.indexOf("pdf={(() => {");
    const call = ws.indexOf("followLink(");
    expect(menu).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(menu);
    expect(ws.indexOf("})()}", menu)).toBeGreaterThan(call);
  });

  it("never by the pointing hand over it: neither the page nor the column shows one over a link", () => {
    for (const f of ["features/Workspace/components/Pdfs2D.tsx", "features/Workspace/TextColumn.tsx"]) {
      const src = readFileSync(join(ui, f), "utf8");
      expect(src, f).not.toMatch(/cursor\s*=[^;\n]*"pointer"/);
    }
  });
});
