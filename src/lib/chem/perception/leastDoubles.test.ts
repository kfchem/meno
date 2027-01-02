import { describe, expect, it } from "vitest";
import { eitherWay, leastDoubles, type PlacedBond } from "./leastDoubles";

/** A ring of `n` with the bonds `across` it, double where `doubles` says so; every bond one of an aromatic ring. */
const placed = (n: number, across: [number, number][], doubles: [number, number][]): PlacedBond[] =>
  [...Array.from({ length: n }, (_, i): [number, number] => [i, (i + 1) % n]), ...across].map(([a, b]) => ({ a, b, order: doubles.some((d) => d.includes(a) && d.includes(b)) ? 2 : 1, either: true }));
const said = (bonds: readonly PlacedBond[]) => leastDoubles(bonds).map((b) => [b.a, b.b].sort((p, q) => p - q).join("=")).sort();

describe("the double bonds of an aromatic ring that a name says", () => {
  it("P-31.1.4.2 (1): those between places that follow one another, whichever are drawn", () => {
    expect(said(placed(6, [], [[1, 2], [3, 4], [5, 0]]))).toEqual(["0=1", "2=3", "4=5"]);
    // (two rings with the bond 4-9 in common, its three arrangements)
    for (const doubles of [[[4, 9], [0, 1], [2, 3], [5, 6], [7, 8]], [[0, 9], [1, 2], [3, 4], [5, 6], [7, 8]], [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]]] as [number, number][][])
      expect(said(placed(10, [[4, 9]], doubles))).toEqual(["0=1", "2=3", "4=5", "6=7", "8=9"]);
  });
  it("(2): then the lowest places, the ones in parentheses ignored", () => {
    // (a ring of the places 0, 10 to 13 and 14, which is between 0 and 10: 1(15),11,13 and not 1(14),11(15),12)
    const ring: [number, number][] = [[0, 13], [13, 12], [12, 11], [11, 10], [10, 14], [14, 0]];
    const drawn = (doubles: number[]) => ring.map(([a, b], i) => ({ a, b, order: doubles.includes(i) ? 2 : 1, either: true }));
    for (const doubles of [[0, 2, 4], [1, 3, 5]]) expect(said(drawn(doubles))).toEqual(["0=14", "10=11", "12=13"]);
  });
  it("leaves a double bond that is no aromatic ring's where it is drawn", () => {
    expect(said([{ a: 0, b: 7, order: 2 }, { a: 1, b: 2, order: 1 }, { a: 3, b: 4, order: 3 }])).toEqual(["0=7", "3=4"]);
  });
  it("knows which bonds are an aromatic ring's: a benzene's, not a cyclooctatetraene's, nor one that says a side", () => {
    const ring = (n: number) => placed(n, [], Array.from({ length: n / 2 }, (_, k): [number, number] => [2 * k, 2 * k + 1]));
    expect(eitherWay(6, ring(6)).size).toBe(6);
    expect(eitherWay(8, ring(8)).size).toBe(0);
    expect(eitherWay(6, ring(6), (i) => i === 0).size).toBe(0);
  });
});
