import { describe, expect, it } from "vitest";
import { besideDrawing, besidePlace, numbersBeside } from "./besideDrawing";
import { litLeft } from "./litShade";
import type { Left } from "../utils/appear";
import type { Atom, Bond } from "../store/types";

// How what stands by a selection is drawn while its structures come or go: as strong as they are, and as near their middle as they are small.

const row = (...ids: number[]) => ({ atoms: ids.map((id) => ({ id, x: 2 * id, y: id % 2 })) });
const sizes = (k: number, ...ids: number[]) => new Map(ids.map((id) => [id, k]));

describe("besideDrawing", () => {
  it("is nothing where nothing is selected, nothing comes or goes, or any of those selected is in view for good", () => {
    expect(besideDrawing(row(1, 2), new Set(), { growing: sizes(0.25, 1, 2) })).toBeNull();
    expect(besideDrawing(row(1, 2), new Set([1, 2]), {})).toBeNull();
    expect(besideDrawing(row(1, 2, 3), new Set([1, 2, 3]), { growing: sizes(0.25, 1, 2) })).toBeNull();
    // (atoms selected that are not drawn: none to stand by)
    expect(besideDrawing(row(1), new Set([9]), { growing: sizes(0.25, 1) })).toBeNull();
  });
  it("is as strong and as small as they are, about their middle", () => {
    expect(besideDrawing(row(1, 2, 3), new Set([1, 3]), { growing: sizes(0.25, 1, 2, 3) })).toEqual({ strength: 0.5, k: 0.25, mid: { x: 4, y: 1 }, left: false });
  });
  it("goes by the least of several on their way, and at no strength by one held for its letters", () => {
    const growing = new Map([...sizes(0.81, 1), ...sizes(0.25, 2)]);
    expect(besideDrawing(row(1, 2), new Set([1, 2]), { growing })).toMatchObject({ strength: 0.5, k: 0.25 });
    expect(besideDrawing(row(1, 2), new Set([1, 2]), { growing, held: new Set([2]) })!.strength).toBe(0);
  });
  it("stands where it is by one coming at its size, by strength alone", () => {
    expect(besideDrawing(row(1), new Set([1]), { growing: sizes(0.25, 1), faded: new Set([1]) })).toMatchObject({ strength: 0.5, k: 1 });
  });
  it("tells those that have left the page, and is nothing where some come as others go", () => {
    const growing = sizes(0.25, 1, 2);
    expect(besideDrawing(row(1, 2), new Set([1, 2]), { growing, leaving: new Set([1, 2]) })!.left).toBe(true);
    expect(besideDrawing(row(1, 2), new Set([1, 2]), { growing, leaving: new Set([1]) })).toBeNull();
  });
});

describe("besidePlace", () => {
  it("draws a place in toward the middle by the size, and leaves it at the full one", () => {
    expect(besidePlace({ x: 10, y: 4 }, { mid: { x: 2, y: 0 }, k: 0.25 })).toEqual({ x: 4, y: 1 });
    expect(besidePlace({ x: 10, y: 4 }, { mid: { x: 2, y: 0 }, k: 1 })).toEqual({ x: 10, y: 4 });
  });
});

describe("numbersBeside", () => {
  const n = (atom: number) => ({ key: `1:${atom}`, atom });
  it("gives each number as strong as its structure, not started while that is held for its letters", () => {
    const drawn = { growing: new Map([...sizes(0.25, 1), ...sizes(0.81, 3), ...sizes(0.05, 5)]), held: new Set([5]) };
    expect(numbersBeside([n(1), n(3), n(5), n(7)], [], drawn).map((x) => x.strength)).toEqual([0.5, 0.9, 0, 1]);
  });
  it("keeps the number of a structure leaving the page as it was, as strong as that is, and of no other gone", () => {
    const drawn = { growing: sizes(0.25, 1, 2), leaving: new Set([1, 2]) };
    expect(numbersBeside([n(3)], [n(1), n(3), n(5)], drawn)).toEqual([
      { item: n(3), strength: 1, left: false },
      { item: n(1), strength: 0.5, left: true },
    ]);
    // (back while it was leaving: once)
    expect(numbersBeside([n(1)], [n(1)], drawn)).toEqual([{ item: n(1), strength: 0.5, left: false }]);
    // (left: nothing of it)
    expect(numbersBeside([n(3)], [n(3), n(1)], {})).toEqual([{ item: n(3), strength: 1, left: false }]);
  });
});

describe("litLeft", () => {
  it("gives each structure that left what was lit of it as it did, not what was selected", () => {
    const one = { atoms: [{ id: 1 }, { id: 2 }], bonds: [{ id: 5, a: 1, b: 2 }], selected: { atoms: [1], bonds: [] } } as unknown as Left<Atom, Bond>;
    const two = { atoms: [{ id: 3 }], bonds: [], selected: { atoms: [3], bonds: [] } } as unknown as Left<Atom, Bond>;
    const lit = (l: Left<Atom, Bond>) => (l === one ? { atoms: new Set([2, 3]), bonds: new Set([5]) } : { atoms: new Set<number>(), bonds: new Set<number>() });
    expect(litLeft([one, two], lit).map((l) => l.selected)).toEqual([{ atoms: [2], bonds: [5] }, { atoms: [], bonds: [] }]);
    expect(one.selected).toEqual({ atoms: [1], bonds: [] });
  });
});
