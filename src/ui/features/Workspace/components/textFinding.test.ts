/**
 * Searching the text shown in the column (docs/WORKSPACE.md, *Texts*):
 * without regard to case, across a line's wrap, counted and stepped round,
 * found again as the text changes.
 */
import { describe, expect, it, vi } from "vitest";

// (the type measured by a letter's width of 8: no canvas needed)
vi.mock("../../TextEditor/linePictures", () => ({
  FONT_PX: 14,
  LINE_PX: 20,
  lineWidth: (line: string) => line.length * 8,
  xAt: (line: string, col: number) => Math.min(col, line.length) * 8,
  colAt: (line: string, x: number) => Math.max(0, Math.min(line.length, Math.round(x / 8))),
}));
vi.mock("../../TextEditor/markdownType", () => ({ measureText: (text: string, font: { px: number }) => text.length * font.px * 0.5 }));

import { findInText } from "../../../../lib/text/find";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { escapeLeftForColumn } from "../columnEscape";
import { columnText, setShowsSource } from "../../TextEditor/columnText";
import { foundSaid } from "../../../../lib/text/find";
import { closeTextFind, FIND_PX, openTextFind, shownWords, stepTextFind, textFound, typeTextFind } from "./textFinding";

function reading(text: string, markdown = false) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addTexts([{ name: markdown ? "notes.md" : "run.log", text, ...(markdown ? { markdown: true as const } : {}) }]);
  const t = () => store.getState().texts[0];
  const view = () => {
    const at = shownWords(store, t());
    if (at.kind === "read") at.reader.setView(400, 200);
    else Object.assign(at.ed, { viewW: 400, viewH: 200 });
    return at;
  };
  view();
  const said = () => {
    const { found, now } = textFound(store);
    return foundSaid(found.length, now, store.getState().textFind?.q ?? "");
  };
  return { store, t, view, said };
}

const LINES = Array.from({ length: 60 }, (_, i) => (i % 20 === 10 ? `SCF Done at step ${i}` : `line ${i}`)).join("\n");

describe("the places a text holds what is asked", () => {
  it("are found without regard to case, those overlapping too, a space matching a line's end", () => {
    expect(findInText("Water WATER water", "wAtEr")).toEqual([[0, 5], [6, 11], [12, 17]]);
    expect(findInText("aaaa", "aa")).toEqual([[0, 2], [1, 3], [2, 4]]);
    expect(findInText("the final\n   energy", "final  energy")).toEqual([[4, 19]]);
    expect(findInText("a.b (c) a-b", "A.B (C)")).toEqual([[0, 7]]);
    expect(findInText("abc", "  ")).toEqual([]);
    expect(findInText("abc", "d")).toEqual([]);
  });
});

describe("searching the text shown", () => {
  it("counts the places, steps round them and brings each into view under the field", () => {
    const { store, view, said } = reading(LINES);
    openTextFind_(store);
    // (read at its top: moved down from under the field)
    expect(columnText(store, store.getState().texts[0].id, LINES).ed.scrollTop).toBe(-FIND_PX);
    typeTextFind(store, "scf done");
    expect(said()).toBe("1 of 3");
    const ed = () => (view() as Extract<ReturnType<typeof view>, { kind: "write" }>).ed;
    // (line 10, 200 px down, is under the view's foot: put three tenths down)
    expect(ed().scrollTop).toBe(200 - 0.3 * 200);
    stepTextFind(store, 1);
    expect(said()).toBe("2 of 3");
    expect(ed().scrollTop).toBe(600 - 60);
    stepTextFind(store, 1);
    stepTextFind(store, 1);
    expect(said()).toBe("1 of 3");
    stepTextFind(store, -1);
    expect(said()).toBe("3 of 3");
    // (begun from where the view stands)
    typeTextFind(store, "line");
    expect(textFound(store).found[textFound(store).now][0]).toBeGreaterThanOrEqual(ed().lines.start(Math.floor((ed().scrollTop + FIND_PX) / 20)));
  });

  it("says None where there is nothing, and nothing where nothing is asked", () => {
    const { store, said } = reading(LINES);
    typeTextFind(store, "enthalpy");
    expect(said()).toBe("None");
    typeTextFind(store, "");
    expect(said()).toBe("");
  });

  it("finds again in the text as it has changed", () => {
    const { store, t, said } = reading(LINES);
    typeTextFind(store, "scf");
    stepTextFind(store, 1);
    stepTextFind(store, 1);
    expect(said()).toBe("3 of 3");
    store.getState().editText(t().id, `SCF once\n${t().text.replace("SCF Done at step 50", "")}\n`);
    expect(said()).toBe("3 of 3");
    store.getState().editText(t().id, "one scf only");
    expect(said()).toBe("1 of 1");
  });

  it("searches a Markdown text's words as they read, across its lines' wrap, and its source where that is shown", () => {
    const md = `# Result\n\nThe **barrier** was found to be\nlow, as ${"expected ".repeat(12)}here.`;
    const { store, t, view, said } = reading(md, true);
    typeTextFind(store, "THE barrier was found to be low");
    expect(said()).toBe("1 of 1");
    // (the paragraph is broken into lines as wide as the column: found across where it is)
    const read = view() as Extract<ReturnType<typeof view>, { kind: "read" }>;
    expect(read.reader.layout.rows.filter((r) => r.pieces.length).length).toBeGreaterThan(2);
    typeTextFind(store, "expected expected expected");
    expect(said()).toBe("1 of 10");
    typeTextFind(store, "**barrier**");
    expect(said()).toBe("None");
    setShowsSource(store, t().id, true, t().text);
    expect(said()).toBe("1 of 1");
  });

  it("opens with the words selected, has Escape before the column, and leaves the view where it was once closed", () => {
    const { store, t, view } = reading(LINES);
    const ed = columnText(store, t().id, t().text).ed;
    ed.sel = { anchor: 0, head: 4 };
    openTextFind_(store);
    expect(store.getState().textFind?.q).toBe("line");
    expect(ed.headroom).toBe(FIND_PX);
    const esc = { key: "Escape", target: {}, defaultPrevented: false };
    expect(escapeLeftForColumn(esc, store.getState(), () => false)).toBe(false);
    // (the first line, seen above the field's room)
    view();
    ed.scrollTo(-100);
    expect(ed.scrollTop).toBe(-FIND_PX);
    closeTextFind(store);
    expect(store.getState().textFind).toBeNull();
    expect(ed.scrollTop).toBe(0);
    expect(escapeLeftForColumn(esc, store.getState(), () => false)).toBe(true);
  });
});

/** Opened as by the key: the field's focusing, a page's, left out. */
function openTextFind_(store: Parameters<typeof openTextFind>[0]) {
  vi.stubGlobal("window", { setTimeout: () => 0 });
  openTextFind(store);
  vi.unstubAllGlobals();
}
