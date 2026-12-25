import { describe, expect, it } from "vitest";
import { LEVEL_MOST, levelOf, levelRead, onLevel } from "./level";

describe("a thing's level", () => {
  it("is 0 where it has none, and where what it says is no whole number near 0", () => {
    expect(levelOf({})).toBe(0);
    expect(levelOf(null)).toBe(0);
    expect(levelOf({ level: 3 })).toBe(3);
    expect(levelOf({ level: -2 })).toBe(-2);
    for (const level of [1.5, NaN, Infinity, "2", null, LEVEL_MOST + 1]) expect(levelOf({ level })).toBe(0);
  });

  it("is not said on 0, and is the same object where it is there already", () => {
    const plain: { id: number; level?: number } = { id: 1 };
    expect(onLevel(plain, 0)).toBe(plain);
    const up = onLevel(plain, 2);
    expect(up).toEqual({ id: 1, level: 2 });
    expect(onLevel(up, 2)).toBe(up);
    expect(onLevel(up, 0)).toEqual({ id: 1 });
    expect("level" in onLevel(up, 0)).toBe(false);
  });

  it("is read from a file's item where it reads, and says nothing where it is 0", () => {
    expect(levelRead({ level: -1 })).toEqual({ level: -1 });
    expect(levelRead({ level: 0 })).toEqual({});
    expect(levelRead({ level: "up" })).toEqual({});
    expect(levelRead(null)).toEqual({});
  });
});
