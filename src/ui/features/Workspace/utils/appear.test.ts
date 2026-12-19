// What is put on the page comes into view, grown from its middle (utils/appear): known answers for the size at each time, which structures
// grow and which stay, and what a put-down marks.
import { describe, expect, it } from "vitest";
import { APPEAR_FROM, APPEAR_MOST, APPEAR_MS, appearLevel, appearedNow, grownIn, levelsOf, lettersAt, stillAppearing } from "./appear";

const atom = (id: number, x: number, y: number, magnified?: number) => ({ id, x, y, ...(magnified != null ? { magnified } : {}) });
const bond = (a: number, b: number) => ({ a, b });

describe("how large a structure is as it comes into view", () => {
  it("takes the drawing's own time to go to a new shape, and starts at a twentieth", () => {
    expect(APPEAR_MS).toBeCloseTo(220, 6);
    expect(APPEAR_FROM).toBe(0.05);
  });
  it("is a twentieth at the start, 0.88125 halfway (eased out: 1 - 0.5^3 of the way), and whole once the time is up", () => {
    expect(appearLevel(1000, 1000)).toBeCloseTo(0.05, 10);
    expect(appearLevel(1000, 1000 + APPEAR_MS / 2)).toBeCloseTo(0.05 + 0.95 * 0.875, 10);
    expect(appearLevel(1000, 1000 + APPEAR_MS)).toBe(1);
    expect(appearLevel(1000, 99999)).toBe(1);
  });
  it("never goes down as time goes on", () => {
    let last = 0;
    for (let t = 0; t <= APPEAR_MS + 10; t += 5) {
      const k = appearLevel(0, t);
      expect(k).toBeGreaterThanOrEqual(last);
      last = k;
    }
  });
});

describe("what a put-down marks", () => {
  it("marks the atoms numbered from where it began, each at the time it came", () => {
    expect(appearedNow({}, 7, 3, 500)).toEqual({ 7: 500, 8: 500, 9: 500 });
  });
  it("drops those whose time is up, and keeps those still coming", () => {
    const was = { 1: 0, 2: 400 };
    expect(appearedNow(was, 10, 1, 500)).toEqual({ 2: 400, 10: 500 });
  });
  it("marks nothing of a put-down of more atoms than are laid out afresh at each frame", () => {
    expect(appearedNow({}, 1, APPEAR_MOST, 0)).not.toEqual({});
    expect(appearedNow({}, 1, APPEAR_MOST + 1, 0)).toEqual({});
  });
  it("says whether any is still coming", () => {
    expect(stillAppearing({ 1: 100 }, 100 + APPEAR_MS - 1)).toBe(true);
    expect(stillAppearing({ 1: 100 }, 100 + APPEAR_MS)).toBe(false);
    expect(stillAppearing({}, 0)).toBe(false);
  });
});

describe("grownIn: each structure wholly new, about its middle", () => {
  const two = [atom(1, 0, 0), atom(2, 2, 0)];
  it("is nothing where none is on its way in", () => {
    expect(grownIn(two, [bond(1, 2)], {}, 0)).toBeNull();
    expect(grownIn(two, [bond(1, 2)], { 1: 0, 2: 0 }, APPEAR_MS)).toBeNull();
  });
  it("draws a structure at its first moment a twentieth of its size about its middle, its letters and lines as small (magnified)", () => {
    const out = grownIn(two, [bond(1, 2)], { 1: 0, 2: 0 }, 0)!;
    expect(out[0]).toMatchObject({ id: 1, y: 0, magnified: 0.05 });
    expect(out[0].x).toBeCloseTo(0.95, 10);
    expect(out[1].x).toBeCloseTo(1.05, 10);
    expect(out[1].magnified).toBeCloseTo(0.05, 10);
  });
  it("multiplies a magnification it was shown at", () => {
    const out = grownIn([atom(1, 0, 0, 2), atom(2, 2, 0, 2)], [bond(1, 2)], { 1: 0, 2: 0 }, 0)!;
    expect(out[0].magnified).toBeCloseTo(0.1, 10);
  });
  it("leaves the structures put down earlier, and those the pointer has hold of, as they are - each its own", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 10, 0), atom(4, 12, 0), atom(5, 20, 0), atom(6, 22, 0)];
    const bonds = [bond(1, 2), bond(3, 4), bond(5, 6)];
    const out = grownIn(atoms, bonds, { 1: 0, 2: 0, 5: 0, 6: 0 }, 0, new Set([5]))!;
    expect(out[0].magnified).toBeCloseTo(0.05, 10);
    // (3 and 4 came earlier; 5 and 6 are held)
    expect(out[2]).toBe(atoms[2]);
    expect(out[3]).toBe(atoms[3]);
    expect(out[4]).toBe(atoms[4]);
    expect(out[5]).toBe(atoms[5]);
  });
  it("does not grow a structure that is not wholly new: an atom drawn out of one that was there", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 4, 0)];
    expect(grownIn(atoms, [bond(1, 2), bond(2, 3)], { 3: 0 }, 0)).toBeNull();
  });
  it("brings a lone atom and a structure of several each in about its own middle", () => {
    const atoms = [atom(1, 0, 0), atom(2, 10, 0), atom(3, 12, 0), atom(4, 11, 2)];
    const out = grownIn(atoms, [bond(2, 3), bond(3, 4)], { 1: 0, 2: 0, 3: 0, 4: 0 }, 0)!;
    expect(out[0]).toMatchObject({ x: 0, y: 0 });
    // (the three: their middle is (11, 2/3); the first of them a twentieth of the way from it)
    expect(out[1].x).toBeCloseTo(11 + (10 - 11) * 0.05, 10);
    expect(out[1].y).toBeCloseTo(2 / 3 + (0 - 2 / 3) * 0.05, 10);
  });
  it("is the whole size, at the same atoms, once the time is up", () => {
    const born = { 1: 0, 2: 0 };
    const mid = grownIn(two, [bond(1, 2)], born, APPEAR_MS / 2)!;
    expect(mid[0].x).toBeCloseTo(1 - 0.88125, 10);
    expect(grownIn(two, [bond(1, 2)], born, APPEAR_MS)).toBeNull();
  });
});

describe("the letters of a structure coming into view", () => {
  it("show nothing while it is under half its size, half strength at three quarters, all of it once it is whole", () => {
    expect(lettersAt(0.05)).toBe(0);
    expect(lettersAt(0.5)).toBe(0);
    expect(lettersAt(0.75)).toBeCloseTo(0.5, 10);
    expect(lettersAt(1)).toBe(1);
  });
  it("are given the size of the structure each atom is in, by id, for those that are not at their size", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 10, 0, 2)];
    const grown = grownIn(atoms, [bond(1, 2)], { 1: 0, 2: 0 }, 0)!;
    const levels = levelsOf(atoms, grown);
    expect([...levels.keys()]).toEqual([1, 2]);
    expect(levels.get(1)).toBeCloseTo(0.05, 10);
    expect(levelsOf(atoms, null).size).toBe(0);
  });
});
