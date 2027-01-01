/** Where a thing is on its way to being another (./placing; docs/PRESENTING.md, *One thing becoming another*). */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AS_IT_LIES, movedTo, placeBetween, sizedTo, type Place } from "./placing";

const place = (x: number, y: number, w: number, h: number, more: Partial<Place> = {}): Place => ({ x, y, w, h, turn: 0, fills: true, ...more });
const moved = (m: THREE.Matrix4, x: number, y: number, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray().map((v) => Math.round(v * 1e9) / 1e9 + 0);

describe("the place between two", () => {
  it("is each one's own at its end, and evenly between them on the way", () => {
    const [a, b] = [place(0, 0, 10, 4), place(20, 10, 2, 8)];
    expect(placeBetween(a, b, 0)).toBe(a);
    expect(placeBetween(a, b, 1)).toMatchObject({ x: 20, y: 10, w: 2, h: 8, turn: 0 });
    expect(placeBetween(a, b, 0.25)).toEqual({ x: 5, y: 2.5, w: 8, h: 5, turn: 0 });
    // (to the last figure: 7.3 with 0.1 - 7.3 added is not 0.1)
    expect(placeBetween(place(7.3, 1000, 7.3, 1000), place(0.1, 0.1, 0.1, 0.1), 1)).toMatchObject({ x: 0.1, y: 0.1, w: 0.1, h: 0.1 });
  });

  it("turns the shorter way round", () => {
    const [a, b] = [place(0, 0, 1, 1, { turn: 3 }), place(0, 0, 1, 1, { turn: -3 })];
    expect(placeBetween(a, b, 0.5).turn).toBeCloseTo(Math.PI, 9);
    expect(placeBetween(b, a, 0.5).turn).toBeCloseTo(-Math.PI, 9);
  });
});

describe("a thing in a place", () => {
  it("fills it each way, or keeps its shape within it", () => {
    expect(sizedTo(place(0, 0, 10, 5), { w: 20, h: 5 })).toEqual({ x: 2, y: 1 });
    expect(sizedTo(place(0, 0, 10, 5, { fills: false }), { w: 20, h: 5 })).toEqual({ x: 1, y: 1 });
    expect(sizedTo(place(0, 0, 10, 5, { fills: false }), { w: 5, h: 20 })).toEqual({ x: 0.5, y: 0.5 });
  });

  it("with next to no height, as a line's, is sized by its length", () => {
    expect(sizedTo(place(0, 0, 10, 0), { w: 20, h: 30 })).toEqual({ x: 2, y: 2 });
    // (however thick it is drawn)
    expect(sizedTo(place(0, 0, 10, 0.2), { w: 20, h: 30 })).toEqual({ x: 2, y: 2 });
    expect(sizedTo(place(0, 0, 0, 0), { w: 20, h: 30 })).toEqual({ x: 1, y: 1 });
    expect(sizedTo(place(0, 0, 0, 0, { fills: false }), { w: 20, h: 30 })).toEqual({ x: 1, y: 1 });
  });

  it("is there with its middle, its corners at the place's, turned with it - at its own height, but for what stands on the page", () => {
    const own = place(10, 10, 4, 2);
    const m = movedTo(own, { x: 0, y: 0, w: 8, h: 2, turn: Math.PI / 2 }, AS_IT_LIES, false);
    expect([moved(m, 10, 10, 3), moved(m, 12, 11)]).toEqual([[0, 0, 3], [-1, 4, 0]]);
    expect(moved(movedTo({ ...own, fills: false }, { x: 0, y: 0, w: 8, h: 4, turn: 0 }, AS_IT_LIES, true), 12, 11, 3)).toEqual([4, 2, 6]);
    // (its own turn taken off first: turned as the place is)
    expect(moved(movedTo({ ...own, turn: Math.PI / 2 }, { x: 0, y: 0, w: 4, h: 2, turn: 0 }, AS_IT_LIES, false), 9, 12)).toEqual([2, 1, 0]);
  });
});
