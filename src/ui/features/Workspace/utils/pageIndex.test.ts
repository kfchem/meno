import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { INDEXED_MOST, pageIndex } from "./drawnLink";

/** A chain of `n` carbons, its ids from 1. */
function chain(n: number): Model {
  const atoms = Array.from({ length: n }, (_, i) => ({ id: i + 1, x: i, y: 0, r: 0.9, el: "C" }));
  const bonds = Array.from({ length: n - 1 }, (_, i) => ({ id: n + i + 1, a: i + 1, b: i + 2, order: 1, stereo: "none" }));
  return { atoms, bonds } as unknown as Model;
}

describe("a drawing's index", () => {
  it("finds each atom by its id, and each atom's bonds in the order drawn", () => {
    const m = chain(4);
    const { byId, bondsOf } = pageIndex(m);
    expect([...byId.keys()]).toEqual([1, 2, 3, 4]);
    expect(byId.get(3)).toBe(m.atoms[2]);
    expect(bondsOf.get(1)).toEqual([m.bonds[0]]);
    expect(bondsOf.get(2)).toEqual([m.bonds[0], m.bonds[1]]);
    expect(pageIndex(m)).toBe(pageIndex(m));
  });

  it("is let go of once larger drawings than are kept have been asked about since, and made again alike", () => {
    // (as an edit makes them: each step of a page of this many atoms and bonds a drawing of its own)
    const steps = Array.from({ length: 12 }, () => chain(5000));
    const first = steps.map(pageIndex);
    // (9999 atoms and bonds each, and 50 for each one kept: nine of them)
    const kept = Math.floor(INDEXED_MOST / (9999 + 50));
    expect(kept).toBe(9);
    // (the oldest asked first, so that what is asked for here lets none of the later go)
    expect(steps.slice(-kept).map((m, i) => pageIndex(m) === first[steps.length - kept + i])).toEqual(Array(kept).fill(true));
    expect(pageIndex(steps[0])).not.toBe(first[0]);
    expect(pageIndex(steps[0])).toEqual(first[0]);
  });
});
