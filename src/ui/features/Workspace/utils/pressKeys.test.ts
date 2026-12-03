import { describe, expect, it } from "vitest";
import { addsToSelection, copiesOnDrag } from "../../../../lib/doc/shortcuts";
import { holdsGuidesOff } from "./guiding";
import { keyedPress, waitsToSee } from "./pressKeys";

const keys = (k: Partial<{ shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }>) => ({ shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...k });
const MAC = true;
const WINDOWS = false;

describe("the key held at a press that makes a drag a copy's", () => {
  it("is Option on a Mac and Ctrl elsewhere - never Ctrl on a Mac, whose Ctrl-click is a right-click", () => {
    expect(copiesOnDrag(keys({ altKey: true }), MAC)).toBe(true);
    expect(copiesOnDrag(keys({ ctrlKey: true }), MAC)).toBe(false);
    expect(copiesOnDrag(keys({ metaKey: true }), MAC)).toBe(false);
    expect(copiesOnDrag(keys({ ctrlKey: true }), WINDOWS)).toBe(true);
    expect(copiesOnDrag(keys({ altKey: true }), WINDOWS)).toBe(false);
  });
});

describe("a press with a key held, decided by the pointer", () => {
  it("with Option on a Mac: let go where it was pressed, a click as with no key (on an atom, its bond); moved, a copy dragged", () => {
    expect(waitsToSee(keys({ altKey: true }), MAC)).toBe(true);
    expect(keyedPress(keys({ altKey: true }), false, MAC, true)).toBe("click");
    expect(keyedPress(keys({ altKey: true }), true, MAC, true)).toBe("copy");
  });

  it("with Ctrl elsewhere: let go, added to the selection or taken out as ever; moved, a copy dragged", () => {
    expect(waitsToSee(keys({ ctrlKey: true }), WINDOWS)).toBe(true);
    expect(addsToSelection(keys({ ctrlKey: true }), WINDOWS)).toBe(true);
    expect(keyedPress(keys({ ctrlKey: true }), false, WINDOWS)).toBe("toggle");
    expect(keyedPress(keys({ ctrlKey: true }), true, WINDOWS)).toBe("copy");
  });

  it("with ⌘ on a Mac: let go, added or taken out; moved, a move - no copy", () => {
    expect(keyedPress(keys({ metaKey: true }), false, MAC)).toBe("toggle");
    expect(keyedPress(keys({ metaKey: true }), true, MAC)).toBe("move");
  });

  it("with Shift: let go on a structure, the path along the bonds - before Ctrl's adding - and elsewhere a click as with no key; moved, a move", () => {
    expect(keyedPress(keys({ shiftKey: true }), false, MAC, true)).toBe("path");
    expect(keyedPress(keys({ shiftKey: true, ctrlKey: true }), false, WINDOWS, true)).toBe("path");
    expect(keyedPress(keys({ shiftKey: true }), false, MAC)).toBe("click");
    expect(keyedPress(keys({ shiftKey: true, metaKey: true }), false, MAC)).toBe("toggle");
    expect(keyedPress(keys({ shiftKey: true }), true, MAC, true)).toBe("move");
    expect(keyedPress(keys({ shiftKey: true }), true, WINDOWS)).toBe("move");
  });

  it("waits for Shift only where the thing's own press does not keep its drag on one axis already, and for no key not at all", () => {
    expect(waitsToSee(keys({ shiftKey: true }), MAC)).toBe(true);
    expect(waitsToSee(keys({ shiftKey: true }), MAC, false)).toBe(false);
    expect(waitsToSee(keys({}), MAC)).toBe(false);
    expect(waitsToSee(keys({ altKey: true }), WINDOWS)).toBe(false);
  });
});

describe("the key that holds the guides off as a thing is moved", () => {
  it("is ⌘ on a Mac and Alt elsewhere - Ctrl no longer, which there makes a drag a copy's", () => {
    expect(holdsGuidesOff(keys({ metaKey: true }), MAC)).toBe(true);
    expect(holdsGuidesOff(keys({ altKey: true }), MAC)).toBe(false);
    expect(holdsGuidesOff(keys({ altKey: true }), WINDOWS)).toBe(true);
    expect(holdsGuidesOff(keys({ ctrlKey: true }), WINDOWS)).toBe(false);
    expect(holdsGuidesOff(keys({ metaKey: true }), WINDOWS)).toBe(false);
  });
});
