/** What a drawing given says of its aromatic bonds and its hydrogens, settled: known answers, the molecules named. */
import { describe, expect, it } from "vitest";
import { currentForm, RECORD } from "../fileForms";
import { hydrogenCounts } from "../chem/perception/hydrogens";
import { drawingGiven } from "./drawingGiven";

type Json = Record<string, unknown>;
type A = string | [string, Json];
/** A drawing of `atoms` (ids from 1) and `bonds` (ids from 101), each [atom, atom, order]. */
const drawing = (atoms: A[], bonds: [number, number, number][]) => ({
  format: RECORD,
  version: currentForm(RECORD),
  bondPt: 20,
  atoms: atoms.map((a, i) => ({ id: i + 1, x: 1.8 * (i % 100), y: 2 * Math.floor(i / 100) + (i % 2), ...(typeof a === "string" ? { el: a } : { el: a[0], ...a[1] }) })),
  bonds: bonds.map(([a, b, order], i) => ({ id: 101 + i, a, b, order })),
});
/** A ring of aromatic bonds through these atoms, in turn. */
const ring = (...ids: number[]): [number, number, number][] => ids.map((id, i) => [id, ids[(i + 1) % ids.length], 4]);
const read = (d: object) => {
  const got = drawingGiven(d);
  if ("problem" in got) throw new Error(got.problem);
  const { atoms, bonds } = got.record as { atoms: (Json & { id: number; el: string; valence?: number })[]; bonds: (Json & { a: number; b: number; order: 1 | 2 | 3 })[] };
  return {
    ...got,
    atoms,
    orders: bonds.map((b) => b.order),
    /** The atoms at a double bond, each once for each. */
    doubled: bonds.filter((b) => b.order === 2).flatMap((b) => [b.a, b.b]).sort((p, q) => p - q),
    /** Meno's own count, of the atoms no valence is set of. */
    hs: hydrogenCounts(atoms, bonds.map((b) => ({ ...b, a: b.a - 1, b: b.b - 1 }))),
  };
};
const NONE = { things: {}, details: 0, foreign: 0 };

describe("aromatic bonds of a drawing given", () => {
  it("benzene: three double bonds, no two at an atom", () => {
    const got = read(drawing(["C", "C", "C", "C", "C", "C"], ring(1, 2, 3, 4, 5, 6)));
    expect(got.doubled).toEqual([1, 2, 3, 4, 5, 6]);
    expect(got.hs).toEqual([1, 1, 1, 1, 1, 1]);
    expect([got.dropped, got.nearly, got.chosen]).toEqual([NONE, [], []]);
  });

  it("pyridine: the N at a double bond too, with no H", () => {
    const got = read(drawing(["N", "C", "C", "C", "C", "C"], ring(1, 2, 3, 4, 5, 6)));
    expect(got.doubled).toEqual([1, 2, 3, 4, 5, 6]);
    expect(got.hs).toEqual([0, 1, 1, 1, 1, 1]);
    expect(got.nearly).toEqual([]);
  });

  it("pyrrole: the N keeps its H, stated, written in its label or not said, its carbons two double bonds", () => {
    for (const n of [["N", { hydrogens: 1 }], "NH", "N"] as A[]) {
      const got = read(drawing([n, "C", "C", "C", "C"], ring(1, 2, 3, 4, 5)));
      expect(got.doubled, JSON.stringify(n)).toEqual([2, 3, 4, 5]);
      expect(got.nearly).toEqual([]);
      expect(got.atoms[0].valence).toBeUndefined();
      if (n !== "NH") expect(got.hs).toEqual([1, 1, 1, 1, 1]);
    }
  });

  it("naphthalene: five double bonds, one at each of its ten carbons, none with an H too many", () => {
    const got = read(drawing(new Array(10).fill("C"), [...ring(1, 2, 3, 4, 5, 6), [6, 7, 4], [7, 8, 4], [8, 9, 4], [9, 10, 4], [10, 5, 4]]));
    expect(got.doubled).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(got.hs).toEqual([1, 1, 1, 1, 0, 0, 1, 1, 1, 1]);
  });

  it("imidazole: the H where the file states it; where it does not, on one N, said with the other", () => {
    const at = (a: A, b: A) => read(drawing([a, "C", b, "C", "C"], ring(1, 2, 3, 4, 5)));
    expect(at(["N", { hydrogens: 0 }], ["N", { hydrogens: 1 }])).toMatchObject({ doubled: [1, 2, 4, 5], hs: [0, 1, 1, 1, 1], chosen: [] });
    expect(at(["N", { hydrogens: 1 }], ["N", { hydrogens: 0 }])).toMatchObject({ doubled: [2, 3, 4, 5], hs: [1, 1, 0, 1, 1], chosen: [] });
    expect(at("N", "NH")).toMatchObject({ doubled: [1, 2, 4, 5], chosen: [] });
    const { chosen, hs } = at("N", "N");
    expect(hs[0] + hs[2]).toBe(1);
    expect(chosen).toEqual([hs[0] ? { atom: 1, or: [3] } : { atom: 3, or: [1] }]);
  });

  it("five carbons alone cannot: every bond of the ring single and said, a benzene beside it settled", () => {
    const got = read(drawing(new Array(11).fill("C"), [...ring(1, 2, 3, 4, 5), [5, 6, 1], ...ring(6, 7, 8, 9, 10, 11)]));
    expect(got.orders.slice(0, 6)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(got.doubled).toEqual([6, 7, 8, 9, 10, 11]);
    expect(got.nearly).toEqual([{ what: "aromatic bonds", count: 5, how: "nearly", as: "single bonds", on: { bonds: [101, 102, 103, 104, 105] } }]);
  });

  it("a cyclopentadienide, its charge drawn on a carbon: two double bonds, nothing said", () => {
    const got = read(drawing([["C", { charge: -1 }], "C", "C", "C", "C"], ring(1, 2, 3, 4, 5)));
    expect(got.doubled).toEqual([2, 3, 4, 5]);
    expect(got.hs).toEqual([1, 1, 1, 1, 1]);
    expect(got.nearly).toEqual([]);
  });

  it("the group of an abbreviation: phenyl has three double bonds, imidazol-1-yl none at the N it is bonded by", () => {
    const group = (els: string[]) => {
      const d = drawing(["C", ["Grp", { abbrev: { atoms: els.map((el, i) => ({ el, x: i, y: i % 2 })), bonds: els.map((_, i) => ({ a1: i, a2: (i + 1) % els.length, order: 4 })), attach: [0] } }]], [[1, 2, 1]]);
      const got = read(d);
      expect([got.dropped, got.nearly]).toEqual([NONE, []]);
      const g = got.atoms[1].abbrev as { atoms: Json[]; bonds: { a1: number; a2: number; order: number }[] };
      expect(g.atoms).toHaveLength(els.length);
      return g.bonds.filter((b) => b.order === 2).flatMap((b) => [b.a1, b.a2]).sort((p, q) => p - q);
    };
    expect(group(["C", "C", "C", "C", "C", "C"])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(group(["N", "C", "N", "C", "C"])).toEqual([1, 2, 3, 4]);
  });

  it("a page of many rings is settled each by itself", () => {
    const n = 3000;
    const got = read(drawing(new Array(6 * n).fill("C"), Array.from({ length: n }, (_, k) => ring(...[1, 2, 3, 4, 5, 6].map((i) => 6 * k + i))).flat()));
    expect(got.orders.filter((o) => o === 2)).toHaveLength(3 * n);
  }, 30_000);
});

describe("hydrogens a drawing given states", () => {
  const stated = (a: A, ...neighbours: string[]) => {
    const got = read(drawing([a, ...neighbours], neighbours.map((_, i) => [1, i + 2, 1])));
    expect(got.atoms.every((x) => !("hydrogens" in x))).toBe(true);
    expect([got.dropped, got.nearly]).toEqual([NONE, []]);
    return got.atoms[0].valence;
  };
  it("where Meno counts as many, the atom is as it was: methanol's O with 1, a CH2 with 2, an ammonium's N with 4, chloride with 0", () => {
    expect(stated(["O", { hydrogens: 1 }], "C")).toBeUndefined();
    expect(stated(["C", { hydrogens: 2 }], "C", "C")).toBeUndefined();
    expect(stated(["N", { hydrogens: 4, charge: 1 }])).toBeUndefined();
    expect(stated(["Cl", { hydrogens: 0, charge: -1 }])).toBeUndefined();
  });

  it("where it does not, the atom has the file's: a carbon of two bonds with 1 is of valence 3, a neutral N with 4 of valence 4, an O with 0 of its one bond", () => {
    expect(stated(["C", { hydrogens: 1 }], "C", "C")).toBe(3);
    expect(stated(["N", { hydrogens: 4 }])).toBe(4);
    expect(stated(["O", { hydrogens: 0 }], "C")).toBe(1);
    expect(stated(["Pd", { hydrogens: 1 }], "Cl")).toBe(2);
  });

  it("goes with an element alone: on a group's label, which writes its own, it is dropped and counted", () => {
    const got = read(drawing([["NHBoc", { hydrogens: 1 }], "C"], [[1, 2, 1]]));
    expect(got.dropped.details).toBe(1);
    expect(got.atoms[0]).toEqual({ id: 1, x: 0, y: 0, el: "NHBoc" });
  });
});
