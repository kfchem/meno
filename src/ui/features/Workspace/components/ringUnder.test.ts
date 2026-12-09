import { describe, expect, it } from "vitest";
import { ringRested, ringUnder } from "./ringUnder";

// (a view zoomed out: 10 pixels to the page's unit, the page's y up and the screen's down)
const onScreen = (c: { x: number; y: number }) => ({ x: 400 + c.x * 10, y: 300 - c.y * 10 });
const benzene = { x: 0, y: 0, r: 1.2, key: "1,2,3,4,5,6" };
const other = { x: 6, y: 0, r: 1.2, key: "7,8,9,10,11,12" };

describe("the ring whose circle a press is for", () => {
  it("is the nearest whose middle is within reach on the screen", () => {
    expect(ringUnder([benzene, other], { x: 405, y: 300 }, onScreen, false)).toBe(benzene);
    expect(ringUnder([benzene, other], { x: 445, y: 300 }, onScreen, false)).toBe(other);
    expect(ringUnder([benzene, other], { x: 400, y: 200 }, onScreen, false)).toBeNull();
  });

  it("is none while an atom or a bond is under the pointer - zoomed out, a ring's atoms lie within reach of its middle, and a press on one is the atom's", () => {
    // (a ring atom 1.8 units from the middle: 18 pixels, within 40)
    expect(ringUnder([benzene], { x: 418, y: 300 }, onScreen, true)).toBeNull();
    expect(ringUnder([benzene], { x: 418, y: 300 }, onScreen, false)).toBe(benzene);
  });
});

describe("the ring the pointer rests on after the drawing changes", () => {
  const at = { x: 402, y: 300 };

  it("is the same ring, with no new wait, while it is still there", () => {
    expect(ringRested(benzene, [benzene, other], at, onScreen, false)).toEqual({ found: benzene, changed: false });
  });

  it("is none once its ring is taken away - the mark goes", () => {
    expect(ringRested(benzene, [], at, onScreen, false)).toEqual({ found: null, changed: false });
    expect(ringRested(benzene, [other], at, onScreen, false)).toEqual({ found: null, changed: false });
  });

  it("is none once the ring has moved out of reach, and the ring that moved under the pointer is new to it", () => {
    const moved = { ...benzene, x: 10 };
    expect(ringRested(benzene, [moved], at, onScreen, false).found).toBeNull();
    const arrived = { ...other, x: 0.2 };
    expect(ringRested(benzene, [arrived], at, onScreen, false)).toEqual({ found: arrived, changed: true });
  });

  it("is new to the pointer when a ring is brought back under it with none before", () => {
    expect(ringRested(null, [benzene], at, onScreen, false)).toEqual({ found: benzene, changed: true });
  });

  it("is none where an atom has come under the pointer", () => {
    expect(ringRested(benzene, [benzene], at, onScreen, true).found).toBeNull();
  });
});
