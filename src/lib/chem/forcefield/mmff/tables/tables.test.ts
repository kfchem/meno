/** The tables of MMFF94: how many rows each has and of how many numbers, a few of them, and that they hold together. */
import { describe, expect, it } from "vitest";
import { aromaticTypes, hydrogenTypes, increment, levels, numbers, numericTypes, partialIncrements, properties } from "./index";
import { ANGLES } from "./text/angles";
import { BOND_RULE } from "./text/bondRule";
import { BONDS } from "./text/bonds";
import { INCREMENTS } from "./text/increments";
import { OUT_OF_PLANE } from "./text/outOfPlane";
import { OUT_OF_PLANE_STATIC } from "./text/outOfPlaneStatic";
import { STRETCH_BEND_RULE } from "./text/stretchBendRule";
import { STRETCH_BENDS } from "./text/stretchBends";
import { TORSIONS } from "./text/torsions";
import { TORSIONS_STATIC } from "./text/torsionsStatic";
import { VAN_DER_WAALS } from "./text/vanDerWaals";
import { VAN_DER_WAALS_RULE } from "./text/vanDerWaalsRule";

describe("the tables", () => {
  it("have their rows, each of as many numbers", () => {
    const TABLES: readonly (readonly [string, rows: number, wide: number])[] = [
      [BONDS, 493, 5], [BOND_RULE, 58, 4], [ANGLES, 2342, 6], [STRETCH_BENDS, 282, 6], [STRETCH_BEND_RULE, 30, 5], [OUT_OF_PLANE, 117, 5], [OUT_OF_PLANE_STATIC, 117, 5],
      [TORSIONS, 926, 8], [TORSIONS_STATIC, 926, 8], [VAN_DER_WAALS, 95, 6], [VAN_DER_WAALS_RULE, 1, 5], [INCREMENTS, 498, 4],
    ];
    for (const [text, rows, wide] of TABLES) {
      const read = numbers(text);
      expect(read.length).toBe(rows);
      expect(read.every((r) => r.length === wide && r.every(Number.isFinite)), text.slice(0, 30)).toBe(true);
    }
    expect([numericTypes().size, new Set(numericTypes().values()).size, hydrogenTypes().size, aromaticTypes().length, properties().size, levels().size, partialIncrements().size]).toEqual([212, 95, 101, 45, 95, 95, 95]);
  });

  it("read as they are printed", () => {
    expect(numbers(BONDS)[0]).toEqual([0, 1, 1, 4.258, 1.508]);
    expect(numbers(VAN_DER_WAALS_RULE)).toEqual([[0.25, 0.2, 12, 0.8, 0.5]]);
    expect(numbers(TORSIONS)[2]).toEqual([0, 1, 1, 1, 1, 0.103, 0.681, 0.332]);
    expect([numericTypes().get("CB"), numericTypes().get("NC=O"), hydrogenTypes().get("OC=O")]).toEqual([37, 10, "HOCO"]);
    expect(properties().get(37)).toEqual({ element: 6, neighbours: 3, valence: 4, piPair: false, multiple: 2, aromatic: true, linear: false, betweenMultiple: true });
    expect(levels().get(1)).toEqual([1, 1, 1, 1, 0]);
    expect(partialIncrements().get(32)).toEqual({ part: -0.732, given: 0.5 });
  });

  it("gives an increment the sign of the atom asked for", () => {
    expect([increment(0, 1, 6), increment(0, 6, 1), increment(0, 1, 1), increment(1, 1, 1)]).toEqual([-0.28, 0.28, 0, undefined]);
  });

  it("name in every row a type that has a number", () => {
    for (const [was, , rows] of [[INCREMENTS, 0, [1, 2]], [BONDS, 0, [1, 2]], [ANGLES, 0, [1, 2, 3]], [TORSIONS, 0, [1, 2, 3, 4]]] as const) for (const r of numbers(was)) for (const k of rows) expect(r[k] === 0 || properties().has(r[k]), `${r}`).toBe(true);
    for (const row of aromaticTypes()) expect([numericTypes().has(row.is), row.was.endsWith("*") || numericTypes().has(row.was)], row.was).toEqual([true, true]);
  });
});
