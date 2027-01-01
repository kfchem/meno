// Ctrl/Cmd+B on the page (docs/EDITOR-2D.md, *Label weight*): the words of what is selected bold or regular again, one step.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stylesOf } from "../../../../lib/chem/captions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { isBoldKey } from "../../../../lib/doc/shortcuts";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import { putToUse } from "../store/lookedAt";
import type { Bond, Model } from "../store/types";
import { boldSelected, boldTyped } from "./boldKey";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const L = 1.5;
const atom = (id: number, el: string, x: number, y: number) => ({ id, el, x, y, r: 0.9 }) as Model["atoms"][number];
/** 1-Chloroethanol: OH (3) and Cl (4) are its labels; the carbons 1 and 2 are corners. */
const model: Model = {
  atoms: [atom(1, "C", -L * 0.866, -L / 2), atom(2, "C", 0, 0), atom(3, "O", 0, L), atom(4, "Cl", L * 0.866, -L / 2)],
  bonds: [{ id: 101, a: 1, b: 2, order: 1 }, { id: 102, a: 2, b: 3, order: 1 }, { id: 103, a: 2, b: 4, order: 1 }] as Bond[],
};

function page() {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const at = () => store.getState();
  const select = (atoms: number[], words: number[] = [], bonds: number[] = []) => store.setState({ sel: { atoms: new Set(atoms), bonds: new Set(bonds) }, selCaptions: new Set(words) });
  const bold = () => at().model.atoms.filter((a) => a.weight === "bold").map((a) => a.id);
  const wordsBold = (id: number) => at().captions.filter((c) => c.id === id).every((c) => stylesOf(c.text.length, c.marks).every((s) => s?.bold));
  return { doc, store, at, select, bold, wordsBold, steps: () => doc.history().undoDepth };
}

describe("the key with something selected", () => {
  it("sets a whole structure's labels bold, the selection kept, in one step - and regular again", () => {
    const p = page();
    p.select([1, 2, 3, 4]);
    const was = p.steps();
    expect(boldSelected(p.store, opts)).toBe(true);
    expect(p.bold()).toEqual(expect.arrayContaining([3, 4]));
    expect(p.steps()).toBe(was + 1);
    expect([...p.at().sel.atoms]).toEqual([1, 2, 3, 4]);
    boldSelected(p.store, opts);
    expect(p.bold()).toEqual([]);
    p.doc.undo();
    p.doc.undo();
    expect(p.bold()).toEqual([]);
    expect(p.steps()).toBe(was);
  });

  it("sets one atom's alone", () => {
    const p = page();
    p.select([3]);
    boldSelected(p.store, opts);
    expect(p.bold()).toEqual([3]);
  });

  it("makes all bold where some are, and only then all regular", () => {
    const p = page();
    p.at().setLabelWeight([3], "bold");
    p.select([3, 4]);
    boldSelected(p.store, opts);
    expect(p.bold()).toEqual([3, 4]);
    boldSelected(p.store, opts);
    expect(p.bold()).toEqual([]);
  });

  it("does nothing, and is not used, for a bond alone, a corner alone or nothing", () => {
    const p = page();
    const was = p.steps();
    for (const [atoms, bonds] of [[[], [102]], [[2], []], [[], []]] as const) {
      p.select([...atoms], [], [...bonds]);
      expect(boldSelected(p.store, opts)).toBe(false);
    }
    expect(p.steps()).toBe(was);
  });

  it("sets an arrow's words with the structure's labels, one step, whichever were bold before", () => {
    for (const first of ["neither", "labels", "words"]) {
      const p = page();
      const arrow = p.at().addArrow(4, 0, 8, 0)!;
      const words = p.at().addCaption("NaBH4, MeOH", 6, 0.5, arrow)!;
      if (first === "labels") p.at().setLabelWeight([1, 2, 3, 4], "bold");
      if (first === "words") p.at().styleWords([words], "bold");
      p.select([1, 2, 3, 4], [words]);
      const was = p.steps();
      boldSelected(p.store, opts);
      expect([p.bold().includes(3), p.bold().includes(4), p.wordsBold(words)], first).toEqual([true, true, true]);
      expect(p.steps(), first).toBe(was + 1);
      boldSelected(p.store, opts);
      expect([p.bold(), p.wordsBold(words)], first).toEqual([[], false]);
      p.doc.undo();
      p.doc.undo();
      expect([p.bold().length > 0, p.wordsBold(words)], first).toEqual([first === "labels", first === "words"]);
    }
  });

  it("does nothing on a page looked at only", () => {
    const p = page();
    p.select([3, 4]);
    putToUse(p.store, p.doc, "looked at");
    expect(boldSelected(p.store, opts)).toBe(false);
    expect(p.bold()).toEqual([]);
  });
});

it("sets the label being typed, which goes on being typed and is kept bold", () => {
  const p = page();
  expect(boldTyped(p.store)).toBe(false);
  p.at().beginLabelEdit(3, "");
  p.at().setLabelEditValue("OMe");
  expect(boldTyped(p.store)).toBe(true);
  expect([p.at().labelEdit.active, p.at().labelEdit.value]).toEqual([true, "OMe"]);
  p.at().commitLabelEdit("OMe");
  expect(p.bold()).toEqual([3]);
});

describe("which key it is", () => {
  it("is the letter, whatever place it has: a Japanese and a Dvorak keyboard, Caps Lock", () => {
    // (Dvorak types b with the key marked N, and x with the one marked B)
    for (const e of [{ key: "b", code: "KeyB", ctrlKey: true }, { key: "b", code: "KeyN", ctrlKey: true }, { key: "B", code: "KeyB", metaKey: true }]) expect(isBoldKey(e)).toBe(true);
    expect(isBoldKey({ key: "x", code: "KeyB", ctrlKey: true } as Parameters<typeof isBoldKey>[0])).toBe(false);
  });

  it("is none in a text field, with Shift or Alt, alone, or while an input method has the keys", () => {
    for (const more of [{ target: { tagName: "TEXTAREA" } }, { target: { tagName: "INPUT" } }, { shiftKey: true }, { altKey: true }, { ctrlKey: false }, { isComposing: true }]) expect(isBoldKey({ key: "b", ctrlKey: true, ...more })).toBe(false);
  });

  it("is heard by the page and by a label's field", () => {
    const src = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
    expect(src("../Workspace.tsx")).toMatch(/isBoldKey\(e\) && !busy && !st\.presenting[\s\S]{0,300}boldSelected\(store/);
    expect(src("../components/LabelTyping2D.tsx")).toMatch(/key: \(e\) => isBoldChord\(e\) && boldTyped\(store\)/);
  });
});
