import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { rewriteSelectedWords, rewritesWords, seenWithWordsAlone, withWordsAlone, wordsClick, wordsDrag, wordsFound, wordsSelectedAlone } from "./wordsPress";

// Words on the page pressed as any thing is (docs/EDITOR-2D.md, *Text*): what a press finds them, what its click and its drag do, the key
// that writes them anew, and the page as a move of them by themselves lines them up.

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  // (a structure of two atoms with its number under it; free words beside; an arrow with words over it)
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(1.5, 0, "O");
  st().addBond(a, b);
  const number = st().addCaption("1", 0.75, -2, undefined, undefined, undefined, undefined, { of: { atom: a } });
  const free = st().addCaption("heat", 10, 0);
  const other = st().addCaption("then", 10, 5);
  const arrow = st().addArrow(20, 0);
  return { doc, store, st, a, b, number, free, other, arrow };
}

describe("what a press finds words, and what its click and its drag do", () => {
  it("selected alone: the whole selection - a click writes them anew, a drag moves them alone", () => {
    const { st, free } = editor();
    st().selectAlone("caption", free);
    expect(wordsSelectedAlone(st())).toBe(free);
    expect(wordsFound(st(), free)).toBe("alone");
    expect(wordsClick("alone")).toBe("rewrite");
    expect(wordsDrag("alone")).toBe("alone");
  });

  it("not selected - nothing selected, or something else - a click selects them, a drag moves them alone", () => {
    const { st, free, other, a } = editor();
    st().clearSel();
    expect(wordsSelectedAlone(st())).toBeNull();
    expect(wordsFound(st(), free)).toBe("free");
    st().selectAlone("caption", other);
    expect(wordsFound(st(), free)).toBe("free");
    st().selectAlone("atom", a);
    expect(wordsFound(st(), free)).toBe("free");
    expect(wordsClick("free")).toBe("select");
    expect(wordsDrag("free")).toBe("alone");
  });

  it("selected with more - other words, an arrow, an atom, a step - a click selects them alone, a drag moves the selection", () => {
    const { st, free, other, arrow, a } = editor();
    st().selectCaptions([free, other]);
    expect(wordsSelectedAlone(st())).toBeNull();
    expect(wordsFound(st(), free)).toBe("withMore");
    st().selectAlone("caption", free);
    st().selectArrows([arrow], true);
    expect(wordsSelectedAlone(st())).toBeNull();
    expect(wordsFound(st(), free)).toBe("withMore");
    st().selectAlone("caption", free);
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    st().selectCaptions([free], true);
    expect(wordsFound(st(), free)).toBe("withMore");
    expect(wordsClick("withMore")).toBe("select");
    expect(wordsDrag("withMore")).toBe("selection");
  });

  it("a structure's number among its atoms selected is in the selection with more, though not selected for itself", () => {
    const { st, a, b, number } = editor();
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    expect(st().selCaptions.has(number)).toBe(false);
    expect(wordsFound(st(), number)).toBe("withMore");
  });
});

describe("the key that writes words anew", () => {
  const enter = { key: "Enter" };
  it("is Enter alone, the page having the keys", () => {
    expect(rewritesWords(enter)).toBe(true);
    expect(rewritesWords({ ...enter, target: { closest: () => null } })).toBe(true);
    for (const held of ["shiftKey", "ctrlKey", "metaKey", "altKey", "repeat", "isComposing"]) expect(rewritesWords({ ...enter, [held]: true })).toBe(false);
    expect(rewritesWords({ key: "a" })).toBe(false);
    expect(rewritesWords({ key: " " })).toBe(false);
  });

  it("is nothing while a field, a button or words being written have the keys", () => {
    // (what has the keys: whatever `closest` finds among what takes them - utils/spaceTwice)
    expect(rewritesWords({ ...enter, target: { closest: () => ({}) } })).toBe(false);
  });

  it("writes the words selected alone anew, the caret at their end, the selection let go; with anything else selected, nothing", () => {
    const { st, free, other } = editor();
    st().selectCaptions([free, other]);
    expect(rewriteSelectedWords(st())).toBe(false);
    expect(st().captionEdit).toBeNull();
    st().clearSel();
    expect(rewriteSelectedWords(st())).toBe(false);
    st().selectAlone("caption", free);
    expect(rewriteSelectedWords(st())).toBe(true);
    const c = st().captions.find((x) => x.id === free)!;
    // (no press: the caret at their end, as *Edit text* puts it)
    expect(st().captionEdit).toMatchObject({ id: free, at: { x: c.x, y: c.y } });
    expect(st().captionEdit?.press).toBeUndefined();
    expect(st().selCaptions.size).toBe(0);
  });
});

describe("the page as a move of words by themselves sees it", () => {
  it("they alone selected, all else as it is - the store's own selection untouched", () => {
    const { store, st, a, free, arrow } = editor();
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    st().selectArrows([arrow], true);
    const seen = seenWithWordsAlone(store, free).getState();
    expect([...seen.selCaptions]).toEqual([free]);
    expect(seen.sel.atoms.size + seen.sel.bonds.size + seen.selArrows.size).toBe(0);
    expect(seen.captions).toBe(st().captions);
    expect([...st().sel.atoms]).toEqual([a]);
    expect([...st().selArrows]).toEqual([arrow]);
    expect(withWordsAlone(st(), free).selFlow.steps.size).toBe(0);
  });

  it("read afresh as the page changes, and what it is told to show shown on the page", () => {
    const { store, st, free } = editor();
    const view = seenWithWordsAlone(store, free);
    const was = view.getState();
    expect(view.getState()).toBe(was);
    st().updateCaption(free, { x: 12 });
    expect(view.getState()).not.toBe(was);
    expect(view.getState().captions.find((c) => c.id === free)!.x).toBe(12);
    // (guides shown through it are the page's)
    const lines = { lines: [{ x0: 0, y0: 0, x1: 1, y1: 0 }], marks: [] } as never;
    view.getState().setGuides(lines);
    expect(st().guides).toBe(lines);
    expect(view.getState().guides).toBe(lines);
  });
});
