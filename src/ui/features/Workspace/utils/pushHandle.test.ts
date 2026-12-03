import { describe, expect, it } from "vitest";
import { handleTakes } from "./pushHandle";

describe("an arrow's middle handle and an atom sharing a place", () => {
  const handle = { x: 0, y: 0 };
  const atom = { x: 8, y: 0 };
  const reach = 6;

  it("is the handle's nearer the handle's centre", () => {
    expect(handleTakes({ x: 3, y: 0 }, handle, [atom], reach)).toBe(true);
  });

  it("is the atom's nearer the atom's centre", () => {
    expect(handleTakes({ x: 5, y: 0 }, handle, [atom], reach)).toBe(false);
  });

  it("is the handle's on the line midway between the two", () => {
    expect(handleTakes({ x: 4, y: 0 }, handle, [atom], reach)).toBe(true);
    expect(handleTakes({ x: 4, y: 3 }, handle, [atom], reach)).toBe(true);
  });

  it("is split by distance alone, not by which way the pointer lies", () => {
    expect(handleTakes({ x: 4.01, y: 2 }, handle, [atom], reach)).toBe(false);
    expect(handleTakes({ x: 3.99, y: -2 }, handle, [atom], reach)).toBe(true);
  });

  it("is the handle's where no atom is within reach", () => {
    expect(handleTakes({ x: 3, y: 0 }, handle, [], reach)).toBe(true);
    // (an atom nearer than the handle, but too far to be taken hold of there)
    expect(handleTakes({ x: 3, y: 0 }, { x: -10, y: 0 }, [{ x: 10, y: 0 }], reach)).toBe(true);
  });

  it("is the nearer atom's where two are within reach", () => {
    const two = [atom, { x: -3, y: 4 }];
    // (nearer the second atom than the handle: the atom's)
    expect(handleTakes({ x: -2, y: 3 }, handle, two, reach)).toBe(false);
    // (nearer the handle than either)
    expect(handleTakes({ x: 1, y: 0 }, handle, two, reach)).toBe(true);
    // (the first atom too far, the second nearer than the handle)
    expect(handleTakes({ x: -2, y: 2 }, handle, two, reach)).toBe(false);
  });
});

describe("an arrow's end handle and an atom sharing a place", () => {
  // (on a page of 37 pixels to a unit: an atom's reach about 17 pixels, the end's handle 26 pixels from the atom)
  const PX = 37;
  const reach = 0.468;
  const end = { x: 0, y: 0 };
  const atom = { x: 26 / PX, y: 0 };
  const at = (px: number) => ({ x: px / PX, y: 0 });

  it("is the end's on its handle, the atom's midway and on the atom, where the end is not on that atom", () => {
    expect(handleTakes(end, end, [atom], reach)).toBe(true);
    // (the handle's edge, within the atom's reach, nearer the handle)
    expect(handleTakes(at(10.5), end, [atom], reach)).toBe(true);
    // (just past midway: the atom's)
    expect(handleTakes(at(13.5), end, [atom], reach)).toBe(false);
    expect(handleTakes(atom, end, [atom], reach)).toBe(false);
  });

  it("is the end's, as the middle's is, where no atom is within reach", () => {
    expect(handleTakes(end, end, [{ x: 2, y: 0 }], reach)).toBe(true);
    expect(handleTakes(at(10.5), end, [], reach)).toBe(true);
    expect(handleTakes(at(10.5), end, [], reach, [{ x: 2, y: 0 }])).toBe(true);
  });

  it("beside the atom it is on, is shared as the middle's while the arrow is lit, and leaves the atom its whole disc while it is not", () => {
    // (lit: shared, the nearer centre taking it)
    expect(handleTakes(end, end, [atom], reach)).toBe(true);
    expect(handleTakes(at(10.5), end, [atom], reach)).toBe(true);
    expect(handleTakes(at(13.5), end, [atom], reach)).toBe(false);
    // (unlit: the atom's wherever its disc reaches - the handle's centre, past it, still the end's)
    expect(handleTakes(at(10.5), end, [atom], reach, [atom])).toBe(false);
    expect(handleTakes(at(13.5), end, [atom], reach, [atom])).toBe(false);
    expect(handleTakes(end, end, [atom], reach, [atom])).toBe(true);
  });

  it("on the atom it is on, is the end's only once the arrow is lit", () => {
    const on = { x: 2 / PX, y: 0 };
    // (lit: its centre and the side away from the atom the end's, the atom's other side the atom's)
    expect(handleTakes(end, end, [on], reach)).toBe(true);
    expect(handleTakes(at(-6), end, [on], reach)).toBe(true);
    expect(handleTakes(at(8), end, [on], reach)).toBe(false);
    // (unlit: the atom's, its centre too)
    expect(handleTakes(end, end, [on], reach, [on])).toBe(false);
    expect(handleTakes(at(-6), end, [on], reach, [on])).toBe(false);
  });
});
