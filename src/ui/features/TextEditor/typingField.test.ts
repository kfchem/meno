/** The textarea a text Meno draws is typed through (./typingField): what the system selects in it itself. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { TableEditor } from "../Workspace/utils/tableEditor";
import { WordsEditor } from "../Workspace/utils/wordsEditor";
import { typingField } from "./typingField";

/** A textarea as far as the field uses it: what it holds and has selected, a selection told as the browser tells it. */
class Area extends EventTarget {
  value = "";
  selectionStart = 0;
  selectionEnd = 0;
  style = {} as CSSStyleDeclaration;
  focus(): void {}
  setSelectionRange(a: number, b: number): void {
    this.selectionStart = a;
    this.selectionEnd = b;
    this.dispatchEvent(new Event("select"));
  }
}
afterEach(() => vi.unstubAllGlobals());

/** `ed` typed through a textarea, its caret at `at`. */
function typedThrough<E extends WordsEditor>(ed: E, at: number) {
  vi.stubGlobal("HTMLTextAreaElement", Area);
  vi.spyOn<WordsEditor, "layField">(ed, "layField").mockImplementation(() => {});
  const ta = new Area();
  const field = typingField(ta as unknown as HTMLElement, ed);
  ed.sel = { anchor: at, head: at };
  field.sync();
  return { ed, ta, field, type: (text: string) => ((ta.value = ta.value.slice(0, ta.selectionStart) + text + ta.value.slice(ta.selectionEnd)), (ta.selectionStart = ta.selectionEnd = ta.selectionStart + text.length), ta.dispatchEvent(new Event("input"))) };
}

describe("Select All of a Mac's Edit menu, which the system does in the field", () => {
  it("selects the words written, and in a table what is in the cell: typed over, the other cells stay", () => {
    const words = typedThrough(new WordsEditor("80 C, 2 h"), 3);
    words.ta.setSelectionRange(0, words.ta.value.length);
    expect(words.ed.selectedText()).toBe("80 C, 2 h");
    const table = typedThrough(new TableEditor("one\ttwo\nthree\tfour"), 5);
    table.ta.setSelectionRange(0, table.ta.value.length);
    expect(table.ed.selectedText()).toBe("two");
    table.type("2");
    expect(table.ed.text).toBe("one\t2\nthree\tfour");
  });

  it("is not taken for it where Meno selects, or the IME composes", () => {
    const { ed, ta } = typedThrough(new TableEditor("one\ttwo"), 1);
    const command = vi.spyOn(ed, "command");
    ta.dispatchEvent(new Event("compositionstart"));
    ta.setSelectionRange(0, ta.value.length);
    expect(command).not.toHaveBeenCalled();
    const all = typedThrough(new WordsEditor("rt"), 0);
    const told = vi.spyOn(all.ed, "command");
    all.ed.sel = { anchor: 0, head: 2 };
    all.field.sync();
    expect([all.ta.selectionStart, all.ta.selectionEnd]).toEqual([0, 2]);
    expect(told).not.toHaveBeenCalled();
  });
});
