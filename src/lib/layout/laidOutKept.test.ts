import { afterEach, describe, expect, it } from "vitest";
import { forgetLaidOut, LAID_OUT_ATOMS, laidOutHeld, layout2D, oldestLetGo } from "./engine";
import type { LayoutInput } from "./perceive";
import { measured } from "../../testing/timeouts";

/** A chain of `n` atoms, a nitrogen the `at`-th from its end among carbons. */
function chain(n: number, at: number): LayoutInput {
  return {
    atoms: Array.from({ length: n }, (_, i) => ({ el: i === n - 1 - at ? "N" : "C" })),
    bonds: Array.from({ length: n - 1 }, (_, i) => ({ a: i, b: i + 1, order: 1 })),
  } as unknown as LayoutInput;
}

/** What is left of drawings of so many atoms each, kept one after another: their places in the order they came. */
function left(sizes: readonly number[]): number[] {
  const kept = new Map<string, { x: number[] }>();
  sizes.forEach((n, i) => {
    kept.set(String(i), { x: Array(n).fill(0) });
    oldestLetGo(kept);
  });
  return [...kept.keys()].map(Number);
}
const last = (n: number, of: number) => Array.from({ length: n }, (_, i) => of - n + i);

describe("the molecules kept laid out", () => {
  afterEach(forgetLaidOut);

  it("are the last 64 where they are small", () => {
    expect(left(Array(80).fill(30))).toEqual(last(64, 80));
    expect(left(Array(80).fill(100))).toEqual(last(64, 80));
  });

  it("are fewer where they are large, by the atoms they have in all", () => {
    expect(LAID_OUT_ATOMS).toBe(6400);
    // (twelve of 493 atoms are 5916, thirteen 6409)
    expect(left(Array(40).fill(493))).toEqual(last(12, 40));
    // (one large one takes the place of the small ones that came first, not of all)
    expect(left([...Array(40).fill(100), 5000])).toEqual([...last(14, 40), 40]);
  });

  it("are the last two however large they are", () => {
    expect(left([9000, 9000, 9000])).toEqual([1, 2]);
  });

  it("are let go of as molecules are laid out", () => {
    forgetLaidOut();
    for (let n = 3; n < 25; n++) for (let at = 0; at < 3 && at < (n + 1) / 2; at++) layout2D(chain(n, at));
    expect(laidOutHeld()).toBe(64);
  }, measured(3_050));
});
