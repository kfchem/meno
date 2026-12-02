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
