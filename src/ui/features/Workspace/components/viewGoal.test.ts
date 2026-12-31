import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { evenWay, movedUnderPointer, pressMovedUnder, setPressMovedUnder, tookMovedUnderPointer } from "./viewGoal";

describe("a view on its way to a goal evenly", () => {
  it("sets off as gently as it comes to rest, a frame late counting as one on time, and is there at the end of it", () => {
    const on = evenWay({ zoom: 60, x: 0, y: 0 }, { zoom: 15, x: 4, y: -2 });
    const ys = [0];
    let at = on(1);
    for (ys.push(at.y); !at.there; ys.push(at.y)) at = on(1 / 60);
    // (220 ms are 13.2 frames of a sixtieth of a second)
    expect(ys).toHaveLength(15);
    expect(at).toEqual({ zoom: 15, x: 4, y: -2, there: true });
    const steps = ys.slice(1).map((y, i) => (ys[i] - y) / 2);
    // (the cubic Bezier 0.45 0 0.55 1 at 1/13.2 of its time)
    expect(steps[0]).toBeCloseTo(0.00993, 4);
    expect(Math.max(...steps)).toBeCloseTo(0.13704, 3);
    // (its zoom by ratio: half the way there, half as large, not half the difference)
    const half = evenWay({ zoom: 60, x: 0, y: 0 }, { zoom: 15, x: 0, y: 1 });
    let h = half(1 / 60);
    while (h.y < 0.4) h = half(1 / 60);
    expect(h.zoom).toBeCloseTo(60 * 4 ** -h.y, 6);
  });
});

describe("something moved under a resting pointer", () => {
  it("is found again once, by the view of the camera it moved under", () => {
    const canvas = new THREE.OrthographicCamera();
    const other = new THREE.OrthographicCamera();
    expect(tookMovedUnderPointer(canvas)).toBe(false);
    // (a molecule turning on after it was let go, frame after frame: found again each frame it turned)
    movedUnderPointer(canvas);
    movedUnderPointer(canvas);
    expect(tookMovedUnderPointer(other)).toBe(false);
    expect(tookMovedUnderPointer(canvas)).toBe(true);
    expect(tookMovedUnderPointer(canvas)).toBe(false);
  });
});

describe("a press the view moved under", () => {
  it("is said of the camera it moved under until a new press starts afresh", () => {
    const canvas = new THREE.OrthographicCamera();
    const other = new THREE.OrthographicCamera();
    expect(pressMovedUnder(canvas)).toBe(false);
    setPressMovedUnder(canvas, true);
    expect(pressMovedUnder(canvas)).toBe(true);
    expect(pressMovedUnder(other)).toBe(false);
    // (asked again - as the button comes up, after the long press's timer - still so)
    expect(pressMovedUnder(canvas)).toBe(true);
    setPressMovedUnder(canvas, false);
    expect(pressMovedUnder(canvas)).toBe(false);
  });
});
