import { describe, expect, it } from "vitest";
import { checkGives, givesAt, PORT_STEP, PX, setGives } from "./look";
import { onLayer } from "./wireLanes";

describe("a part on the workflow's layer", () => {
  it("lies at its place on the page, its pixels the page's", () => {
    const at = onLayer(10 * PX, -20 * PX);
    expect(at.position).toBe("absolute");
    expect(at.left).toBeCloseTo(10);
    expect(at.top).toBeCloseTo(20);
    expect(at.zIndex).toBeUndefined();
  });

  it("lies over the parts drawn after it where it is a step's card opened - its form over the cards below", () => {
    // (the parts are drawn in the order they come: a card below, drawn later, covered one opened above it)
    const opened = onLayer(0, 0, true);
    const below = onLayer(0, -80 * PX);
    expect(opened.zIndex).toBeGreaterThan(below.zIndex ?? 0);
  });
});

describe("a set of a PDF's compounds' two ports", () => {
  it("gives its own half way down its right side, and To check a port's step below it - a set too low for that, half way to its foot", () => {
    const tall = { x0: 0, x1: 100, y0: -300, y1: 0 };
    expect(givesAt(tall)).toEqual(setGives(tall));
    expect(givesAt(tall)).toEqual({ x: 100, y: -150 });
    expect(givesAt(tall, "check")).toEqual(checkGives(tall));
    expect(checkGives(tall)).toEqual({ x: 100, y: -150 - PORT_STEP });
    // (the page's y runs up: below its own port, inside its frame)
    const low = { x0: 0, x1: 100, y0: -PORT_STEP, y1: 0 };
    expect(checkGives(low)).toEqual({ x: 100, y: -0.75 * PORT_STEP });
    expect(checkGives(low).y).toBeGreaterThan(low.y0);
  });
});
