/** A structure's blocks as a plugin is asked about one of its stereoisomers, and whether what came back is that one: against blocks and configurations written by hand. */
import { describe, expect, it } from "vitest";
import { askedAs, isAsAsked, namedBack, unmarked } from "./askedAs";
import type { IsomerConfiguration } from "./perception/stereo/configuration";

type Bond = [order: number, a: number, b: number, mark?: "wavy" | "either" | "up"];
/** A V3000 block of `atoms` in a row, `bonds` between them by number from 1. */
const v3000 = (atoms: string[], bonds: Bond[], name = "") =>
  [
    name,
    "  test",
    "",
    "  0  0  0     0  0            999 V3000",
    "M  V30 BEGIN CTAB",
    `M  V30 COUNTS ${atoms.length} ${bonds.length} 0 0 0`,
    "M  V30 BEGIN ATOM",
    ...atoms.map((el, i) => `M  V30 ${i + 1} ${el} ${i * 1.3} ${i % 2} 0 0`),
    "M  V30 END ATOM",
    "M  V30 BEGIN BOND",
    ...bonds.map(([order, a, b, mark], i) => `M  V30 ${i + 1} ${order} ${a} ${b}${mark ? ` CFG=${mark === "up" ? 1 : 2}` : ""}`),
    "M  V30 END BOND",
    "M  V30 END CTAB",
    "M  END",
  ].join("\n");
/** The same in V2000. */
const v2000 = (atoms: string[], bonds: Bond[], name = "") => {
  const pad = (n: number) => String(n).padStart(3);
  const mark = { wavy: 4, either: 3, up: 1 } as const;
  return [
    name,
    "  test",
    "",
    `${pad(atoms.length)}${pad(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map((el, i) => `${(i * 1.3).toFixed(4).padStart(10)}${(i % 2).toFixed(4).padStart(10)}    0.0000 ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map(([order, a, b, m]) => `${pad(a)}${pad(b)}${pad(order)}${pad(m ? mark[m] : 0)}  0  0  0`),
    "M  END",
  ].join("\n");
};
const given = (doubles: [bond: number, p: number, q: number, cis: boolean][], centres: [atom: number, neighbours: number[], sense: 1 | -1][] = []): IsomerConfiguration => ({
  centres: centres.map(([atom, neighbours, sense]) => ({ atom, neighbours, sense })),
  doubles: doubles.map(([bond, p, q, cis]) => ({ bond, ends: [p, q], cis })),
});

for (const [version, write] of [["V3000", v3000], ["V2000", v2000]] as const) {
  describe(`blocks asked about, ${version}`, () => {
    const DIENE = ["C", "C", "C", "C", "C", "C"];
    const diene = (marks: Record<number, Bond[3]> = {}): Bond[] => ([[1, 1, 2], [2, 2, 3], [1, 3, 4], [2, 4, 5], [1, 5, 6]] as Bond[]).map(([o, a, b], i) => (marks[i] ? [o, a, b, marks[i]] : [o, a, b]));

    it("names the first by the double bonds given that are cis, each by the two atoms it is cis of; none, that all are trans", () => {
      const block = write(DIENE, diene());
      const name = (a: boolean, b: boolean) => write(DIENE, diene(), a && b ? "cis 1-4 3-6" : a ? "cis 1-4" : b ? "cis 3-6" : "all trans");
      for (const a of [true, false]) for (const b of [true, false]) expect(askedAs([block, "other"], given([[1, 0, 3, a], [3, 2, 5, b]]))).toEqual([name(a, b), "other"]);
      // (nothing given of a double bond: the blocks as they are)
      expect(askedAs([block], given([]))).toEqual([block]);
      expect(askedAs([], given([[1, 0, 3, true]]))).toEqual([]);
    });

    it("keeps the name within a line's eighty characters", () => {
      const many = given(Array.from({ length: 40 }, (_, k) => [k, 2 * k, 2 * k + 3, true] as [number, number, number, boolean]));
      expect(askedAs([write(["C"], [])], many)[0].split("\n")[0]).toHaveLength(80);
    });

    it("draws a wavy bond beside a double bond given plain, and the double bond as of either; so beside one of two ways said to be open", () => {
      const between = write(DIENE, diene({ 2: "wavy" }));
      expect(unmarked([between], [given([[1, 0, 3, true]])])).toEqual([write(DIENE, diene({ 1: "either" }))]);
      expect(unmarked([between], [given([[1, 0, 3, true], [3, 2, 5, true]])])).toEqual([write(DIENE, diene({ 1: "either", 3: "either" }))]);
      expect(unmarked([between], [given([[1, 0, 3, true]])], [1, 3])).toEqual([write(DIENE, diene({ 1: "either", 3: "either" }))]);
      // (none given, none open: as drawn)
      expect(unmarked([between], [given([])])).toEqual([between]);
      // (a wavy bond at the far one alone, which nothing is said of: as drawn)
      expect(unmarked([write(DIENE, diene({ 4: "wavy" }))], [given([[1, 0, 3, true]])])).toEqual([write(DIENE, diene({ 4: "wavy" }))]);
    });

    it("marks a C=N whose E/Z is none of its own beside it as of either too, and a C=O never", () => {
      // (CH3-CH=CH-C(NH2)=NH... : the amidine's C=N, on the wavy bond with the alkene)
      const amidine = (w?: "wavy", e?: "either"): Bond[] => [[1, 1, 2], [2, 2, 3, ...(e ? [e] : [])] as Bond, [1, 3, 4, ...(w ? [w] : [])] as Bond, [2, 4, 5, ...(e ? [e] : [])] as Bond, [1, 4, 6]];
      const el = ["C", "C", "C", "C", "N", "N"];
      expect(unmarked([write(el, amidine("wavy"))], [given([[1, 0, 3, true]])])).toEqual([write(el, amidine(undefined, "either"))]);
      const acid = (w?: "wavy", e?: "either"): Bond[] => [[1, 1, 2], [2, 2, 3, ...(e ? [e] : [])] as Bond, [1, 3, 4, ...(w ? [w] : [])] as Bond, [2, 4, 5], [1, 4, 6]];
      expect(unmarked([write(["C", "C", "C", "C", "O", "O"], acid("wavy"))], [given([[1, 0, 3, true]])])).toEqual([write(["C", "C", "C", "C", "O", "O"], acid(undefined, "either"))]);
    });

    it("draws a wavy bond at a centre given plain, its wedges and every other bond as they are - by the places of several blocks read as one", () => {
      const butanol = (m?: "wavy"): Bond[] => [[1, 1, 2], [1, 2, 3, ...(m ? [m] : [])] as Bond, [1, 2, 4], [1, 4, 5, "up"]];
      const el = ["C", "C", "O", "C", "C"];
      const water = write(["O"], []);
      const ethene = write(["C", "C"], [[2, 1, 2]]);
      expect(unmarked([ethene, water, write(el, butanol("wavy"))], [given([], [[4, [3, 5, 6], 1]])])).toEqual([ethene, water, write(el, butanol())]);
      // (another atom given: as drawn)
      expect(unmarked([write(el, butanol("wavy"))], [given([], [[3, [1, 4], 1]])])).toEqual([write(el, butanol("wavy"))]);
    });
  });
}

describe("what is no block, and a name put back", () => {
  it("is left as it is", () => {
    expect(unmarked(["no block", ""], [given([[0, 0, 1, true]])])).toEqual(["no block", ""]);
  });
  it("gives a block that has the name we gave the name of the one asked about, its other lines as they are; one of another name is left", () => {
    expect(namedBack("cis 1-4\r\n  test\r\n", ["cis 1-4\n  test\n"], ["mine\n  test\n"])).toBe("mine\r\n  test\r\n");
    expect(namedBack("own\nx", ["cis 1-4\n"], ["mine\n"])).toBe("own\nx");
    expect(namedBack("own\nx", [], [])).toBe("own\nx");
  });
});

describe("whether what came back is what was asked", () => {
  const OPEN = { atoms: [1], bonds: [4] };
  const NONE = { atoms: [], bonds: [] };
  const asked = given([[4, 3, 6, true]], [[1, [0, 2, 3], 1]]);
  it("takes the same said another way: a centre's neighbours in another order, a double bond by the other atom at one end or at both, its ends turned", () => {
    for (const [doubles, centre] of [
      [[4, 3, 6, true], [1, [0, 2, 3], 1]],
      [[4, 6, 3, true], [1, [2, 3, 0], 1]],
      [[4, 3, 7, false], [1, [2, 0, 3], -1]],
      [[4, 8, 6, false], [1, [3, 2, 0], -1]],
      [[4, 8, 7, true], [1, [0, 2, 3], 1]],
    ] as const) expect(isAsAsked(given([[...doubles]], [[centre[0], [...centre[1]], centre[2]]]), asked, OPEN)).toBe(true);
  });
  it("refuses trans for cis, the other sense, and an open place with none; one the drawing does not leave open may have none", () => {
    expect(isAsAsked(given([[4, 3, 6, false]], [[1, [0, 2, 3], 1]]), asked, NONE)).toBe(false);
    expect(isAsAsked(given([[4, 3, 7, true]], [[1, [0, 2, 3], 1]]), asked, NONE)).toBe(false);
    expect(isAsAsked(given([[4, 3, 6, true]], [[1, [0, 2, 3], -1]]), asked, NONE)).toBe(false);
    expect(isAsAsked(given([[4, 3, 6, true]]), asked, OPEN)).toBe(false);
    expect(isAsAsked(given([], [[1, [0, 2, 3], 1]]), asked, OPEN)).toBe(false);
    expect(isAsAsked(given([]), asked, NONE)).toBe(true);
  });
});
