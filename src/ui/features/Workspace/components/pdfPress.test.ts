import { describe, expect, it } from "vitest";
import { keyedClick, selectsOnPdf } from "./pdfPress";
import { copiesOnDrag } from "../../../../lib/doc/shortcuts";
import { holdsGuidesOff } from "../utils/guiding";

const keys = (k: { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean }) => ({ metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...k });

describe("the key that, held before a press on a PDF at full size, makes a drag select", () => {
  it("is ⌘ on a Mac - Option stays the copy key, and ⌃ is no select key", () => {
    expect(selectsOnPdf(keys({ metaKey: true }), true)).toBe(true);
    expect(selectsOnPdf(keys({ metaKey: true, shiftKey: true }), true)).toBe(true);
    expect(selectsOnPdf(keys({ altKey: true }), true)).toBe(false);
    expect(selectsOnPdf(keys({ metaKey: true, altKey: true }), true)).toBe(false);
    expect(selectsOnPdf(keys({ ctrlKey: true }), true)).toBe(false);
    expect(selectsOnPdf(keys({}), true)).toBe(false);
  });
  it("is Alt elsewhere - Ctrl stays the copy key", () => {
    expect(selectsOnPdf(keys({ altKey: true }), false)).toBe(true);
    expect(selectsOnPdf(keys({ altKey: true, shiftKey: true }), false)).toBe(true);
    expect(selectsOnPdf(keys({ ctrlKey: true }), false)).toBe(false);
    expect(selectsOnPdf(keys({ altKey: true, ctrlKey: true }), false)).toBe(false);
    expect(selectsOnPdf(keys({ metaKey: true }), false)).toBe(false);
  });
  it("is the key that holds the guides off, and never the copy key, on both", () => {
    for (const mac of [true, false]) {
      for (const k of [keys({ metaKey: true }), keys({ altKey: true }), keys({ ctrlKey: true })]) {
        if (selectsOnPdf(k, mac)) {
          expect(holdsGuidesOff(k, mac)).toBe(true);
          expect(copiesOnDrag(k, mac)).toBe(false);
        }
      }
    }
  });
  it("let go where it was pressed: ⌘ and a click puts the PDF in the selection or takes it out on a Mac; Alt and a click is a click elsewhere", () => {
    expect(keyedClick(true)).toBe("toggle");
    expect(keyedClick(false)).toBe("click");
  });
});
