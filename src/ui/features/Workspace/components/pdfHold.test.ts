import { describe, expect, it } from "vitest";
import { pdfHold } from "./pdfHold";

describe("a press held still on a PDF", () => {
  it("takes hold of an icon anywhere, as of any other thing on the page", () => {
    expect(pdfHold({ icon: true }, { selected: false })).toBe("take");
  });
  it("leaves an icon selected with the rest: a drag on it moves the selection", () => {
    expect(pdfHold({ icon: true }, { selected: true })).toBeNull();
  });
  it("takes hold of a PDF at full size whole, wherever it is held - selected or not, stacked or spread", () => {
    expect(pdfHold({}, { selected: false })).toBe("take");
    expect(pdfHold({ icon: false }, { selected: false })).toBe("take");
    expect(pdfHold({}, { selected: true })).toBe("take");
  });
});
