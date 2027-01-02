import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CANVAS_RESIZE } from "../../../theme/motion";
import { allKeptBeside, columnAhead, fitCover, PAGE_CANVAS, PAGE_HTML_LAYER, PAGE_RESIZE, pageHtmlLayerStyle, viewBesideColumn } from "./coverLayer";
import { createEditorStore } from "../store";
import { middled } from "./openingFit";
import { viewInRoom } from "../utils/viewRoom";
import { createWorkspaceDocument } from "../document";
import { COLUMN_NARROWEST, COLUMN_WIDTH, columnWidthFor, TABLE_COLUMN_WIDTH } from "../utils/texts";

const size = { width: 1280, height: 800 };

describe("the column's width", () => {
  it("is three quarters of the canvas for a PDF, a text's own for a text, as dragged once dragged - within its least and most", () => {
    expect(columnWidthFor(1280, true, null)).toBe(960);
    expect(columnWidthFor(1280, false, null)).toBe(COLUMN_WIDTH);
    expect(columnWidthFor(1280, true, 500)).toBe(500);
    expect(columnWidthFor(1280, true, 5000)).toBeCloseTo(1280 * 0.85);
    expect(columnWidthFor(1280, false, 10)).toBe(COLUMN_NARROWEST);
    // (a set's table: as wide as its columns, until dragged - and never wider than the canvas lets it)
    expect(columnWidthFor(1280, "table", null)).toBe(TABLE_COLUMN_WIDTH);
    expect(columnWidthFor(600, "table", null)).toBeCloseTo(600 * 0.85);
    // (one whose columns need more opens as wide as they are, to its last - no wider than a PDF does, and as dragged once dragged)
    expect(columnWidthFor(1280, "table", null, 884)).toBe(884);
    expect(columnWidthFor(1280, "table", null, 400)).toBe(TABLE_COLUMN_WIDTH);
    expect(columnWidthFor(1280, "table", null, 5000)).toBe(960);
    expect(columnWidthFor(1280, "table", 700, 884)).toBe(700);
    // (what a table needs is nothing to a text or a PDF read after it)
    expect([columnWidthFor(1280, false, null, 884), columnWidthFor(1280, true, null, 884)]).toEqual([COLUMN_WIDTH, 960]);
    // (the steps of the talk: a list, narrower than a text)
    expect(columnWidthFor(1280, "steps", null)).toBeLessThan(COLUMN_WIDTH);
    expect(columnWidthFor(1280, "steps", 500)).toBe(500);
  });
});

describe("the view as the column opens on a PDF", () => {
  // (the view at zoom 2, its middle at the page's origin: 640 by 400 of the page seen)
  const view = { zoom: 2, x: 0, y: 0 };

  it("is left as it is where the PDF will be all in what is left in view", () => {
    // (the column covering 960 of 1280: 160 of the page left in view, once the view has followed by 240)
    const left = 960 / 2 / 2 - 320;
    expect(viewBesideColumn(view, size, { now: 0, final: 960 }, { x0: left + 30, x1: left + 100, y0: -50, y1: 50 })).toBeNull();
    // (one that will be under the column: brought out)
    expect(viewBesideColumn(view, size, { now: 0, final: 960 }, { x0: left + 200, x1: left + 260, y0: -50, y1: 50 })).not.toBeNull();
  });

  it("is made smaller, never larger, so that the PDF is all in what is left, in its middle once the view has followed", () => {
    const b = { x0: -150, x1: 150, y0: -210, y1: 210 };
    const to = viewBesideColumn(view, size, { now: 0, final: 960 }, b)!;
    expect(to.zoom).toBeLessThan(view.zoom);
    // (what the following adds: half of what the column comes to cover)
    const x = to.x + 960 / 2 / to.zoom;
    // (the middle of what is left in view: 160 pixels right of the canvas's left)
    const middle = x - size.width / 2 / to.zoom + (size.width - 960) / 2 / to.zoom;
    expect(middle).toBeCloseTo(0);
    expect((b.x1 - b.x0) * to.zoom).toBeLessThanOrEqual(size.width - 960);
    // (from a text's column already open, as far as is left to follow)
    const from = viewBesideColumn(view, size, { now: 440, final: 960 }, b)!;
    expect(from.x + (960 - 440) / 2 / from.zoom).toBeCloseTo(x);
    // (a tiny PDF out of view: brought in, not made larger)
    const far = viewBesideColumn(view, size, { now: 0, final: 960 }, { x0: 500, x1: 501, y0: 0, y1: 1 })!;
    expect(far.zoom).toBe(view.zoom);
  });
});

// What is drawn on the page in HTML - a stereo label, a measurement's value,
// a chip, a card - never stands over the panels, cards and menus beside or
// over the page, however high its zIndexRange: it is all in one layer, its
// own stacking context, clipped to the canvas.
describe("the page's HTML, under what is beside and over the page", () => {
  it("is laid in a layer of its own stacking context, clipped to the canvas, cut off at the column", () => {
    expect(pageHtmlLayerStyle(0)).toEqual({ isolation: "isolate" });
    expect(pageHtmlLayerStyle(240)).toEqual({ isolation: "isolate", clipPath: "inset(0 240px 0 0)" });
    const workspace = readFileSync(join(__dirname, "..", "Workspace.tsx"), "utf8");
    expect(workspace).toMatch(/ref=\{setHtmlLayer\}[^>]*className=\{`[^`]*\$\{PAGE_HTML_LAYER\}`\}[^>]*style=\{pageHtmlLayerStyle\(cover\)\}/);
  });

  it("is clipped, not hidden: no box that can be scrolled, so nothing in it is ever moved off where the canvas places it", () => {
    const css = readFileSync(join(__dirname, "..", "..", "..", "..", "App.css"), "utf8");
    const rule = css.match(new RegExp(`\\.${PAGE_HTML_LAYER}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
    // (hidden first, for a WebView without clip; clip after it, which one with it takes)
    expect(rule.replace(/\s+/g, " ").trim()).toBe("overflow: hidden; overflow: clip;");
    // (and nothing laid on the layer itself overrides it)
    expect(JSON.stringify(pageHtmlLayerStyle(240))).not.toContain("overflow");
  });

  it("lies over a canvas whose own box is clipped too, not hidden: the caret of what is typed past its edge scrolls it nowhere", () => {
    const css = readFileSync(join(__dirname, "..", "..", "..", "..", "App.css"), "utf8");
    // (over the canvas's inline style, which hides what is past it)
    expect(css.match(new RegExp(`\\.${PAGE_CANVAS}\\s*\\{([^}]*)\\}`))?.[1].trim()).toBe("overflow: clip !important;");
    const workspace = readFileSync(join(__dirname, "..", "Workspace.tsx"), "utf8");
    expect(workspace).toMatch(/<Canvas\s[^>]*className=\{PAGE_CANVAS\}/);
  });

  it("is put in that layer however it is drawn: drei's Html only through PageHtml, and PageHtml into the layer", () => {
    const ui = join(__dirname, "..", "..", "..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(path);
      }
    };
    walk(ui);
    const htmlUsers = files.filter((f) => /<Html[\s>]/.test(readFileSync(f, "utf8")));
    expect(htmlUsers.map((f) => f.slice(ui.length + 1))).toEqual([join("features", "Workspace", "components", "PageHtml.tsx")]);
    expect(readFileSync(join(__dirname, "PageHtml.tsx"), "utf8")).toMatch(/portal: layer/);
  });
});

describe("the page's canvas as its box changes size", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("follows its box as any canvas does, its watcher the one that has what it tells drawn at once", () => {
    const { polyfill, ...rest } = PAGE_RESIZE;
    expect(rest).toEqual(CANVAS_RESIZE);
    let tell: ((entries: unknown[], seen: unknown) => void) | null = null;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(told: typeof tell) {
          tell = told;
        }
      },
    );
    const heard = vi.fn();
    const seen = new polyfill(heard);
    tell!(["box"], seen);
    expect(heard).toHaveBeenCalledWith(["box"], seen);
  });

  it("is the page's: the canvas that draws itself again at once as its size changes", () => {
    const page = readFileSync(join(__dirname, "../Workspace.tsx"), "utf8");
    expect(page).toContain("resize={PAGE_RESIZE}");
    expect(page).toContain("<FollowCover />");
  });
});

describe("what opens in the column, already beside where it will be", () => {
  const st = (cover = 0) => ({ ...createEditorStore(createWorkspaceDocument()).getState(), cover });
  // (1280 by 800 of the page seen, a pixel to a unit)
  const view = { zoom: 1, x: 0, y: 0 };

  it("is where the column goes, told before it is there", () => {
    const open = { ...st(), textsOpen: true, textShown: 1, columnWidth: 440 };
    expect(columnAhead(open, 1280)).toBe(440);
    expect(columnAhead({ ...open, columnFilled: true }, 1280)).toBe(1280);
    expect(columnAhead({ ...open, textShown: null }, 1280)).toBe(0);
    // (the list of the slides' steps, open there with nothing else)
    expect(columnAhead({ ...open, textShown: null, stepListShown: true }, 1280)).toBe(440);
    expect(columnAhead({ ...open, textsOpen: false }, 1280)).toBe(0);
  });

  it("is brought out by nothing of its own where it is seen whole and can stay so", () => {
    expect(allKeptBeside(st(), view, size, 440, { x0: 200, x1: 500, y0: -50, y1: 50 })).toBe(true);
    // (cut already, though all else is seen whole; or too wide for what the column leaves at half the size)
    const frame = { ...st(), slides: [{ id: 1, x: 0, y: 0, w: 100, h: 60 }] } as unknown as ReturnType<typeof st>;
    expect(allKeptBeside(frame, view, size, 440, { x0: 200, x1: 500, y0: -50, y1: 50 })).toBe(true);
    expect(allKeptBeside(frame, view, size, 440, { x0: 500, x1: 700, y0: -50, y1: 50 })).toBe(false);
    expect(allKeptBeside(st(), view, size, 960, { x0: -600, x1: 600, y0: -50, y1: 50 })).toBe(false);
  });
});

describe("a page fitted under a column that fills the workspace", () => {
  it.each([["a PDF", 1], ["a text", null]])("has what it shows in the middle of what %s leaves, once back beside the canvas", (_, pdfShown) => {
    const width = 1200;
    const beside = columnWidthFor(width, pdfShown != null, null);
    const { cover, along } = fitCover({ cover: width, textsOpen: true, columnFilled: true, pdfShown, pdfColumnWidth: null }, width);
    const seen = { zoom: 40, cx: 3, cy: 1 };
    const fitted = middled(seen as never, { w: width, h: 800, cover, lift: 0 } as never);
    const back = viewInRoom({ ...fitted, x: fitted.x + along / fitted.zoom }, { w: width, h: 800, cover: width }, { w: width, h: 800, cover: beside }, null);
    // (where it then is on the canvas, from its left)
    expect(width / 2 + (seen.cx - back.x) * back.zoom).toBeCloseTo((width - beside) / 2, 6);
  });

  it("is fitted beside a column that does not fill it as it always was", () => {
    expect(fitCover({ cover: 440, textsOpen: true, columnFilled: false, pdfShown: null, pdfColumnWidth: null }, 1200)).toEqual({ cover: 440, along: 0 });
    expect(fitCover({ cover: 1000, textsOpen: true, columnFilled: false, pdfShown: 1, pdfColumnWidth: null }, 1200)).toEqual({ cover: 960, along: 0 });
  });

  it("is fitted in the whole canvas once the column is shut, and beside a text by the text's width, whatever a PDF's was dragged to", () => {
    expect(fitCover({ cover: 0, textsOpen: false, columnFilled: true, pdfShown: null, pdfColumnWidth: null }, 1200)).toEqual({ cover: 0, along: 0 });
    expect(fitCover({ cover: 1200, textsOpen: true, columnFilled: true, pdfShown: null, pdfColumnWidth: 700 }, 1200).cover).toBe(COLUMN_WIDTH);
    expect(fitCover({ cover: 1200, textsOpen: true, columnFilled: true, pdfShown: 1, pdfColumnWidth: 700 }, 1200).cover).toBe(700);
  });
});
