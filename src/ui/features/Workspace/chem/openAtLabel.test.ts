/**
 * The double bond into a label just drawn out (docs/EDITOR-2D.md, *What a label does not say*) is asked about in its own structure alone:
 * the answer known by hand for each, the same whatever stands beside it on the page, and nothing of the rest given to the layout's rule,
 * whose time grows with the square of what it is given (Expand abbreviation beside forty hydrazones took 24 s).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyWorkspaceDocument, expandAbbreviation } from "../document";
import type { Atom, Bond, Model } from "../store/types";
import { openAtLabel } from "../../../../lib/chem/openAtLabel";
import { drawnFromSmiles } from "./testdata/identityCases";

const asked = vi.hoisted(() => [] as number[]);
vi.mock("../../../../lib/layout/drawn", async (own) => {
  const real = await own<typeof import("../../../../lib/layout/drawn")>();
  return {
    ...real,
    openDoubleBonds: (input: Parameters<typeof real.openDoubleBonds>[0]) => {
      asked.push(input.atoms.length);
      return real.openDoubleBonds(input);
    },
  };
});
beforeEach(() => void (asked.length = 0));

const CITRAL = "CC(C)=CCC/C(C)=C/C=O";
const HYDRAZONE = "C/C(=N\\NS(=O)(=O)c1ccc(C)cc1)c1ccccc1";

/** `m` with every id moved on by `by` and `right` to the right: a structure beside another. */
const moved = (m: Model, by: number, right: number): Model => ({
  atoms: m.atoms.map((a) => ({ ...a, id: a.id + by, x: a.x + right })),
  bonds: m.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by, ...(b.narrow != null ? { narrow: b.narrow + by } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map((e) => e + by) } : {}) })),
});
/** The page with these structures side by side, each with ids of its own, a thousand apart. */
const page = (...parts: Model[]): Model => {
  const all = parts.map((p, k) => moved(p, 1000 * k, 40 * k));
  return { atoms: all.flatMap((p) => p.atoms), bonds: all.flatMap((p) => p.bonds) };
};
const drawn = (smiles: string) => drawnFromSmiles(smiles) as Model;
/** The structure's first C=N, as a label just drawn out leaves it: no side stated. */
const imine = (m: Model) => m.bonds.find((b) => b.order === 2 && [b.a, b.b].some((id) => m.atoms.find((a) => a.id === id)!.el === "N"))!.id;
const open = (m: Model) => m.bonds.filter((b) => b.stereo === "either").map((b) => b.id);

describe("a double bond into a label just drawn out", () => {
  // (by hand: an aldimine has an E and a Z; the N-Boc imine of acetone, of benzophenone and of cyclohexanone has two groups alike on its C)
  const cases: [string, string, boolean][] = [
    ["the N-Boc imine of propanal", "CCC=NC(=O)OC(C)(C)C", true],
    ["the N-Boc imine of acetophenone", "CC(=NC(=O)OC(C)(C)C)c1ccccc1", true],
    ["the N-Boc imine of acetone", "CC(C)=NC(=O)OC(C)(C)C", false],
    ["the N-Boc imine of benzophenone", "c1ccccc1C(=NC(=O)OC(C)(C)C)c1ccccc1", false],
    ["the N-Boc imine of cyclohexanone", "C1CCCCC1=NC(=O)OC(C)(C)C", false],
  ];
  it.each(cases)("is marked open where it has an E and a Z, alone and beside others: %s", (_name, smiles, has) => {
    const m = drawn(smiles);
    const id = imine(m);
    expect(open(openAtLabel(m, [id]))).toEqual(has ? [id] : []);
    // (beside the like of it, and others whose E or Z is stated or open: first on the page and last)
    const others = [drawn(CITRAL), m, drawn(HYDRAZONE), drawn("CC=NC")];
    expect(open(openAtLabel(page(m, ...others), [id]))).toEqual(has ? [id] : []);
    const last = 1000 * others.length + id;
    expect(open(openAtLabel(page(...others, m), [last]))).toEqual(has ? [last] : []);
  });

  it("is asked about in its own structure alone, each structure once, and nothing where none is asked about", () => {
    const [a, b] = [drawn(cases[0][1]), drawn(cases[2][1])];
    const beside = Array.from({ length: 12 }, () => drawn(HYDRAZONE));
    const whole = page(a, b, ...beside);
    asked.length = 0;
    expect(open(openAtLabel(whole, [imine(a), 1000 + imine(b)]))).toEqual([imine(a)]);
    expect(asked).toEqual([a.atoms.length, b.atoms.length]);
    asked.length = 0;
    expect(openAtLabel(whole, [])).toBe(whole);
    expect(openAtLabel(whole, [a.bonds.find((x) => x.order === 1)!.id])).toBe(whole);
    expect(asked).toEqual([]);
  });

  it("two in one structure are both marked, one marked or drawn wavy before stays as it is", () => {
    const m = drawn("CC(=NC(=O)OC)CCC(C)=NC(=O)OC");
    const both = m.bonds.filter((b) => b.order === 2 && [b.a, b.b].some((id) => m.atoms.find((a) => a.id === id)!.el === "N")).map((b) => b.id);
    expect(both).toHaveLength(2);
    expect(open(openAtLabel(m, both))).toEqual(both);
    expect(open(openAtLabel(m, both.slice(0, 1)))).toEqual(both.slice(0, 1));
    const before = { ...m, bonds: m.bonds.map((b) => (b.id === both[0] ? { ...b, stereo: "either" as const } : b)) };
    expect(openAtLabel(before, both.slice(0, 1))).toBe(before);
  });

  it("a ring's haptic bond holds its structure together: the C=N on a cyclopentadienyl is asked with its metal", () => {
    const at = (id: number, el: string, x: number, y: number): Atom => ({ id, el, x, y }) as Atom;
    const tie = (id: number, a: number, b: number, order: 1 | 2, more: Partial<Bond> = {}): Bond => ({ id, a, b, order, stereo: "none", ...more }) as Bond;
    const ring = [0, 1, 2, 3, 4].map((k) => at(k + 1, "C", Math.cos((k * 2 * Math.PI) / 5), Math.sin((k * 2 * Math.PI) / 5)));
    const m: Model = {
      atoms: [...ring, at(6, "Mn", 0, -3), at(7, "C", 2.3, 0), at(8, "C", 3, 1.2), at(9, "N", 3, -1.2), at(10, "C", 4.4, -1.2)],
      bonds: [tie(11, 1, 2, 2), tie(12, 2, 3, 1), tie(13, 3, 4, 2), tie(14, 4, 5, 1), tie(15, 5, 1, 1), tie(16, 6, 1, 1, { endpoints: [1, 2, 3, 4, 5] }), tie(17, 1, 7, 1), tie(18, 7, 8, 1), tie(19, 7, 9, 2), tie(20, 9, 10, 1)],
    };
    const beside = page(m, drawn(CITRAL));
    asked.length = 0;
    expect(open(openAtLabel(beside, [19]))).toEqual([19]);
    expect(asked).toEqual([m.atoms.length]);
  });

  it("Expand abbreviation gives the layout's rule the label's structure and nothing of twenty others", () => {
    const at = (id: number, el: string, x: number, y: number): Atom => ({ id, el, x, y }) as Atom;
    const tie = (id: number, a: number, b: number, order: 1 | 2): Bond => ({ id, a, b, order, stereo: "none" }) as Bond;
    const byHand: Model = { atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, "C", 2.6, 0), at(4, "NBoc", 3.9, 0.75)], bonds: [tie(11, 1, 2, 1), tie(12, 2, 3, 1), tie(13, 3, 4, 2)] };
    const model = page(byHand, ...Array.from({ length: 20 }, (_, k) => drawn(k % 2 ? CITRAL : HYDRAZONE)));
    asked.length = 0;
    const out = expandAbbreviation({ ...emptyWorkspaceDocument(), model, nextId: 30_000 }, 4).model;
    expect(out.bonds.find((b) => b.id === 13)!.stereo).toBe("either");
    // (propanal's three carbons, the N, and Boc's seven)
    expect(asked).toEqual([11]);
  });
});
