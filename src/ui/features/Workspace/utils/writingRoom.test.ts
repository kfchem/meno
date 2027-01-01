import { describe, expect, it } from "vitest";
import { MENU_MARGIN } from "../menuAt";
import { viewToWriteIn } from "./writingRoom";

// (a canvas 800 by 600 px at 40 px to the page's unit: from -10 to 10 across, from -7.5 to 7.5 up)
const size = { width: 800, height: 600 };
const view = { x: 0, y: 0, zoom: 40 };
const margin = MENU_MARGIN / 40;

describe("the view a caret is seen in", () => {
  it("is the one there is where the caret is seen, to the margin itself", () => {
    expect(viewToWriteIn({ x: 0, y: 0, half: 0.4 }, view, size, 0)).toBeNull();
    expect(viewToWriteIn({ x: 10 - margin, y: 0, half: 0.4 }, view, size, 0)).toBeNull();
  });

  it("is eased along by what the caret lies past the edge, and the margin, the zoom as it is", () => {
    expect(viewToWriteIn({ x: 11, y: 0, half: 0.4 }, view, size, 0)).toEqual({ x: 1 + margin, y: 0, zoom: 40 });
    expect(viewToWriteIn({ x: -11, y: 0, half: 0.4 }, view, size, 0)).toEqual({ x: -1 - margin, y: 0, zoom: 40 });
  });

  it("has the whole height of the caret in it, above and below", () => {
    const under = viewToWriteIn({ x: 0, y: -7.5, half: 0.4 }, view, size, 0)!;
    expect(under.x).toBe(0);
    expect(under.y).toBeCloseTo(-0.4 - margin);
    expect(viewToWriteIn({ x: 0, y: 7.5, half: 0.4 }, view, size, 0)!.y).toBeCloseTo(0.4 + margin);
  });

  it("counts what the column covers on the right as not seen", () => {
    // (the column over 200 px: the page is seen as far as 5)
    expect(viewToWriteIn({ x: 6, y: 0, half: 0.4 }, view, size, 0)).toBeNull();
    expect(viewToWriteIn({ x: 6, y: 0, half: 0.4 }, view, size, 200)!.x).toBeCloseTo(1 + margin);
  });

  it("is counted from where the view is going, given that", () => {
    expect(viewToWriteIn({ x: 11, y: 0, half: 0.4 }, { x: 3, y: 0, zoom: 40 }, size, 0)).toBeNull();
  });
});
