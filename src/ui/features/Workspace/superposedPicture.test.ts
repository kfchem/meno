/** What of a page's molecules in 3D a picture draws in one scene (render3d `bodiesOf`): structures superposed go through each other. */
import { describe, expect, it } from "vitest";
import { bodiesOf } from "./render3d";
import type { Carried3D } from "./store/types";
import { ALIKE } from "./utils/together3d";

const at = (x: number, superposed?: Carried3D["superposed"]) => ({ name: `at ${x}`, atoms: [], bonds: [], at: { x, y: 0, z: 90 }, ...(superposed ? { superposed } : {}) }) as unknown as Carried3D;
const of = (ms: Carried3D[]) => ms.map((m) => ({ m, bounds: { min: { x: m.at.x - 1, y: -1 }, max: { x: m.at.x + 1, y: 1 } } }));
const said = (ms: Carried3D[]) => bodiesOf(of(ms), ms).map((b) => ({ of: b.of.map((e) => ms.indexOf(e.m)), over: b.over.x, reach: [b.bounds.min.x, b.bounds.max.x], strength: b.strength }));

describe("a picture of structures superposed", () => {
  it("draws them in one scene, seen from above the first of them; every other molecule in its own", () => {
    const laid = (n: number) => ({ id: 4, n, colour: "#d98a4b" });
    expect(said([at(0), at(10, laid(2)), at(30), at(12, laid(1))])).toEqual([
      { of: [0], over: 0, reach: [-1, 1], strength: 1 },
      { of: [1, 3], over: 12, reach: [9, 13], strength: 1 },
      { of: [2], over: 30, reach: [29, 31], strength: 1 },
    ]);
  });

  it("told apart by paleness, draws the others first, paler, and the first of them over them", () => {
    const laid = (n: number) => ({ id: 4, n, colour: "#d98a4b", pale: true as const });
    expect(said([at(10, laid(1)), at(12, laid(2)), at(14, laid(3))])).toEqual([
      { of: [1, 2], over: 10, reach: [11, 15], strength: ALIKE },
      { of: [0], over: 10, reach: [9, 11], strength: 1 },
    ]);
  });

  it("draws one copied without the others by itself, as strong as any", () => {
    expect(said([at(10, { id: 4, n: 2, colour: "#d98a4b", pale: true })])).toEqual([{ of: [0], over: 10, reach: [9, 11], strength: 1 }]);
  });
});
