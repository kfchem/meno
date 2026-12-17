import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { newmanDrawing, newmansIn } from "../projections/newman";
import { connectStoreToDocument, createEditorStore } from "../store";
import { centredAt } from "./copyPaste";
import { DOUBLE_CLICK_MS } from "../constants";
import { keyEndsLabelWait, labelOpensOnClick, labelWaitMs } from "./clickAgain";

// What decides a click again on an atom (docs/EDITOR-2D.md, *Labels typed in place*): how long it waits, which keys let the wait go,
// and whether its label opens once the wait is over.

const was = (globalThis as { window?: unknown }).window;
afterEach(() => void ((globalThis as { window?: unknown }).window = was));

function page() {
  (globalThis as { window?: unknown }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { store, st: () => store.getState() };
}

describe("a click again on an atom", () => {
  it("waits until DOUBLE_CLICK_MS has passed since its press: 500 ms pressed at 1000 and let go at 1080 is 420 ms more; let go late, none", () => {
    expect(DOUBLE_CLICK_MS).toBe(500);
    expect(labelWaitMs(1000, 1080)).toBe(420);
    expect(labelWaitMs(1000, 1000)).toBe(500);
    expect(labelWaitMs(1000, 1600)).toBe(0);
  });

  it("lets its wait go at every key that acts - a letter, a digit, Delete, Space, Escape, an arrow - and at none that does nothing alone", () => {
    for (const key of ["o", "1", "Delete", "Backspace", " ", "Escape", "Enter", "ArrowLeft", "+"]) expect(keyEndsLabelWait({ key }), key).toBe(true);
    for (const key of ["Shift", "Control", "Alt", "Meta", "CapsLock"]) expect(keyEndsLabelWait({ key }), key).toBe(false);
  });

  it("opens the label of an atom that is the whole selection, and of no other", () => {
    const { st } = page();
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(1.5, 0, "O");
    st().addBond(a, b, 1);
    st().setSel({ atoms: new Set([a]), bonds: new Set() }, a);
    expect(labelOpensOnClick(st(), a)).toBe(true);
    expect(labelOpensOnClick(st(), b)).toBe(false);
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() }, a);
    expect(labelOpensOnClick(st(), a)).toBe(false);
    st().setSel({ atoms: new Set([a]), bonds: new Set() }, a);
    st().beginLabelEdit(b, "N");
    expect(labelOpensOnClick(st(), a)).toBe(false);
  });

  it("opens no label on an atom of a Newman pair, which has none of its own", () => {
    const { st } = page();
    st().pasteModel(centredAt(newmanDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 }), { x: 0, y: 0 }));
    const pair = newmansIn(st().model)[0];
    for (const id of [pair.front, pair.back]) {
      st().setSel({ atoms: new Set([id]), bonds: new Set() }, id);
      expect(labelOpensOnClick(st(), id)).toBe(false);
    }
  });
});
