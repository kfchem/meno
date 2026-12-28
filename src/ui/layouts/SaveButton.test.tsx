import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import SaveButton, { SaveMenu } from "./SaveButton";
import { saveMenuRows } from "./saveMenu";
import TopBar from "./TopBar";
import { setSlidesPdf, slidesPdfOf } from "../../lib/doc/savers";

const none = () => {};

describe("the save icon's menu, at the top right", () => {
  it("holds Save, Save As… and Open…, in that order, each with the keys that do the same", () => {
    const rows = saveMenuRows({ save: none, saveAs: none, open: none }, true);
    expect(rows.map((r) => [r.name, r.keys, r.disabled])).toEqual([
      ["Save", "⌘S", false],
      ["Save As…", "⇧⌘S", false],
      ["Open…", "⌘O", false],
    ]);
    expect(saveMenuRows({ save: none, saveAs: none, open: none }, false).map((r) => r.keys)).toEqual(["Ctrl+S", "Ctrl+Shift+S", "Ctrl+O"]);
  });

  it("holds the slides as a PDF between them, for a workspace that has slides", () => {
    const made: string[] = [];
    const rows = saveMenuRows({ save: none, saveAs: none, slidesPdf: () => made.push("pdf"), open: none }, true);
    expect(rows.map((r) => r.name)).toEqual(["Save", "Save As…", "Slides as PDF…", "Open…"]);
    expect(rows[2]).toMatchObject({ keys: "", disabled: false });
    rows[2].run();
    expect(made).toEqual(["pdf"]);
    // (asked for as the menu opens, by the tab: a slide made since is seen, one gone too - and nothing once the tab's view is gone)
    let slides = 0;
    const gone = setSlidesPdf("t", () => (slides ? none : undefined));
    expect(slidesPdfOf("t")).toBeUndefined();
    slides = 1;
    expect(slidesPdfOf("t")).toBe(none);
    gone();
    expect(slidesPdfOf("t")).toBeUndefined();
  });

  it("with no workspace in front, shows Save and Save As… not to be chosen, and Open… as ever", () => {
    expect(saveMenuRows({ open: none }, true).map((r) => [r.name, r.disabled])).toEqual([
      ["Save", true],
      ["Save As…", true],
      ["Open…", false],
    ]);
  });

  it("is a small menu of those three rows, eased as the app's menus are", () => {
    const html = renderToStaticMarkup(<SaveMenu rows={saveMenuRows({ open: none, save: none }, true)} under={null} onClose={none} />);
    expect(html).toMatch(/^<div[^>]*role="menu"[^>]*aria-label="Save"/);
    expect([...html.matchAll(/role="menuitem"[^>]*><span>([^<]+)<\/span>/g)].map((m) => m[1])).toEqual(["Save", "Save As…", "Open…"]);
    expect(html).toMatch(/disabled=""[^>]*><span>Save As…<\/span>/);
    expect(html).not.toMatch(/disabled=""[^>]*><span>Open…<\/span>/);
  });

  it("opens from the save icon, which says it holds a menu; the icon faint, still to be right-clicked, with no workspace in front", () => {
    const off = renderToStaticMarkup(<SaveButton open={none} />);
    expect(off).toMatch(/aria-label="Save" aria-disabled="true" aria-haspopup="menu" aria-expanded="false"/);
    // (not the button's own disabled: that would take its right-click and its long press, and Open… with them)
    expect(off).not.toMatch(/<button[^>]* disabled=""/);
    expect(renderToStaticMarkup(<SaveButton open={none} save={none} saveAs={none} />)).toMatch(/aria-label="Save" aria-disabled="false"/);
    const ctl = { tabOrder: [], tabsById: {}, activeId: null, reorder() {}, select() {}, close() {}, add() {}, openFiles() {} };
    expect(renderToStaticMarkup(<TopBar ctl={ctl} mac />)).toMatch(/aria-label="Save"[^>]*aria-haspopup="menu"/);
  });
});
