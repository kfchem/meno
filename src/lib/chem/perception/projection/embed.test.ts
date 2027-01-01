import { describe, expect, it } from "vitest";
import { embed, solidOf, orderBetween, type Order, type SolidMolecule } from "./embed";
import { ringShape } from "./ringShape";

/** A structure of single-bonded carbons joined by `bonds`, its rings as given: all the solid is found from. */
function carbons(n: number, bonds: [number, number][], rings: number[][]): SolidMolecule {
  const neighbours: number[][] = Array.from({ length: n }, () => []);
  bonds.forEach(([a, b]) => (neighbours[a].push(b), neighbours[b].push(a)));
  return {
    el: Array(n).fill("C"),
    bonds: bonds.map(([a, b]) => ({ a, b, order: 1 })),
    neighbours,
    bondIndex: new Map(bonds.map(([a, b], i) => [a < b ? `${a},${b}` : `${b},${a}`, i])),
    rings,
    ringsOf: Array.from({ length: n }, (_, a) => rings.flatMap((r, i) => (r.includes(a) ? [i] : []))),
    tetra: new Map(),
    straight: new Set(),
  };
}

const byIndex: Order = (p, q) => p - q;
const dist = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

const cyclohexane = carbons(6, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]], [[0, 1, 2, 3, 4, 5]]);
// bicyclo[2.2.2]octane: bridgeheads 0 and 3, three two-carbon bridges
const bco = carbons(8, [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 3], [0, 6], [6, 7], [7, 3]], [[0, 1, 2, 3, 5, 4], [0, 1, 2, 3, 7, 6], [0, 4, 5, 3, 7, 6]]);

describe("the solid of a structure's rings, in the core", () => {
  it("keeps every bond at 1 and the ring of cyclohexane a chair (the textbook's)", () => {
    const X = embed(cyclohexane, [0, 1, 2, 3, 4, 5], false, byIndex);
    for (let i = 0; i < 6; i++) expect(dist(X[i], X[(i + 1) % 6])).toBeCloseTo(1, 1);
    expect(ringShape(cyclohexane, [0, 1, 2, 3, 4, 5], (a) => X[a]).kind).toBe("chair");
  });

  it("reads each six-ring of bicyclo[2.2.2]octane as a boat", () => {
    const S = solidOf(bco, [0, 1, 2, 3, 4, 5, 6, 7], false, byIndex);
    for (const ring of bco.rings) expect(ringShape(bco, ring, (a) => S.get(a)!).kind).toBe("boat");
  });

  it("gives an atom the same place in any order the atoms are listed in", () => {
    const here = solidOf(bco, [0, 1, 2, 3, 4, 5, 6, 7], false, byIndex);
    const there = solidOf(bco, [7, 6, 5, 4, 3, 2, 1, 0], false, byIndex);
    for (const a of [0, 1, 2, 3, 4, 5, 6, 7]) expect(there.get(a)).toEqual(here.get(a));
  });

  it("reads a ring with a double bond in it as flat, and a bond's order as 0 between atoms not bonded", () => {
    const ene = { ...cyclohexane, bonds: cyclohexane.bonds.map((b, i) => (i === 0 ? { ...b, order: 2 } : b)) };
    expect(ringShape(ene, [0, 1, 2, 3, 4, 5], () => [0, 0, 0]).kind).toBe("flat");
    expect(orderBetween(cyclohexane, 0, 3)).toBe(0);
    expect(orderBetween(ene, 1, 0)).toBe(2);
  });
});
