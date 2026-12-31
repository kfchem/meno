/** The numbers MMFF94 gives a molecule's bonds, angles, torsions and pairs: found in the tables, at which level, or made by a rule worked here by hand. */
import { describe, expect, it } from "vitest";
import { moleculeOf } from "./molecules.fixtures";
import { contact, mmffParameters, type Parameters, type Variant } from "./parameters";
import { angleByRule, bendByRule, lengthByRule, shortened, stretchByRule, torsionByRule } from "./rules";
import { numbers } from "./tables";
import { BONDS } from "./tables/text/bonds";
import { mmffTypes } from "./types";

function numbersOf(smiles: string, variant: Variant = "MMFF94"): Parameters & { types: readonly number[] } {
  const typed = mmffTypes(moleculeOf(smiles));
  if ("refused" in typed) throw new Error(typed.refused.join(" "));
  const p = mmffParameters(typed, variant);
  if ("refused" in p) throw new Error(p.refused.join(" "));
  return { ...p, types: typed.types };
}
/** The rows of a kind, each its class, its types and `say`, every one once. */
function rows<K extends "bonds" | "angles" | "stretchBends" | "outOfPlane" | "torsions">(p: Parameters & { types: readonly number[] }, kind: K, say: (t: Parameters[K][number]) => unknown[]): string[] {
  const all = (p[kind] as readonly Parameters[K][number][]).map((t) => [`${"kind" in t ? `${t.kind}:` : ""}${t.atoms.map((i) => p.types[i]).join("-")}`, ...say(t)].join(" "));
  return [...new Set(all)].sort();
}
const torsionsOf = (smiles: string, variant?: Variant) => rows(numbersOf(smiles, variant), "torsions", (t) => [t.v1, t.v2, t.v3, t.from]);

describe("the classes", () => {
  it("a single bond between two multiple ones, and what is beside it", () => {
    const p = numbersOf("C=CC(=O)O");
    expect(rows(p, "bonds", (b) => [b.length])).toEqual(["0:2-2 1.333", "0:2-5 1.083", "0:3-6 1.355", "0:3-7 1.222", "0:6-24 0.981", "1:2-3 1.468"]);
    expect(rows(p, "angles", (a) => [a.size])).toContain("1:2-3-7 122.623");
    // beside a single bond it makes a class of turn; beside the double one it does not
    expect(torsionsOf("C=CC(=O)O")).toEqual(expect.arrayContaining(["1:2-2-3-7 0.362 1.978 0 1", "2:2-3-6-24 0.256 4.519 0.258 1", "0:5-2-2-3 0 12 0 1"]));
    expect(torsionsOf("c1ccccc1C=C").filter((t) => t.startsWith("0:37-37-37"))).toEqual(["0:37-37-37-2 0 7 0 1", "0:37-37-37-37 0 7 0 1", "0:37-37-37-5 0 7 0 1"]);
    expect(torsionsOf("c1ccccc1C=C").filter((t) => t.startsWith("2:"))).toEqual([]);
  });

  it("rings of three and four", () => {
    expect(rows(numbersOf("C1CC1"), "angles", (a) => [a.size])).toEqual(["0:22-22-5 117.875", "0:5-22-5 114.938", "3:22-22-22 60"]);
    expect(numbersOf("C1CC1").torsions.filter((t) => t.atoms[0] === t.atoms[3])).toEqual([]);
    expect(rows(numbersOf("C1CCC1"), "angles", (a) => [a.size])).toContain("4:20-20-20 90.294");
    expect(torsionsOf("C1CCC1")).toContain("4:20-20-20-20 0 0 0 1");
    expect(rows(numbersOf("C1CC1=O"), "angles", (a) => [a.from]).filter((a) => /^[35]/.test(a)).length).toBe(2);
    expect(rows(numbersOf("C=C1C(=C)C1"), "angles", (a) => [a.size]).filter((a) => a.startsWith("5:"))).toHaveLength(1);
    expect(rows(numbersOf("C=C1C(=C)CC1"), "angles", (a) => [a.size]).filter((a) => a.startsWith("7:"))).toHaveLength(1);
    // a ring of four with a bond across it is two of three
    expect(torsionsOf("C12CC1C2").every((t) => t.startsWith("0:"))).toBe(true);
  });

  it("a ring of five with a saturated carbon, where no bond has a class of its own", () => {
    expect(torsionsOf("C1CCCC1")).toContain("5:1-1-1-1 0.144 -0.547 1.126 1");
    const ring = torsionsOf("O=C1C=CCC1");
    expect(ring).toEqual(expect.arrayContaining(["1:1-3-2-2 -0.325 1.553 -0.487 1", "5:3-2-2-1 0 12 0 5", "2:2-3-1-1 0 0.5 0.35 5", "5:2-1-1-3 0.2 -0.8 1.5 5"]));
    expect(torsionsOf("c1ccoc1").some((t) => t.startsWith("5:"))).toBe(false);
  });

  it("a stretch-bend's constants belong to their bonds, whichever comes first", () => {
    const p = numbersOf("CC(=O)N");
    const [c, o, n] = [0, 2, 3];
    const at = p.stretchBends.find((s) => s.atoms[1] === 1 && s.atoms.includes(o) && s.atoms.includes(n))!;
    expect(at.atoms[0] === o ? [at.first, at.second] : [at.second, at.first]).toEqual([0.771, 0.353]);
    const back = p.stretchBends.find((s) => s.atoms[1] === 1 && s.atoms.includes(o) && s.atoms.includes(c))!;
    expect(back.atoms[0] === c ? [back.first, back.second] : [back.second, back.first]).toEqual([0.154, 0.856]);
    // and in the classes that come in two: which of the bonds is the single one between multiple ones
    const q = numbersOf("C=CC=C").stretchBends.filter((s) => s.kind === 1 || s.kind === 2);
    const middle = new Set(["1 2", "2 1"]);
    for (const s of q.filter((t) => t.atoms.every((i) => i < 4))) expect(middle.has(`${s.atoms[0]} ${s.atoms[1]}`) ? [s.first, s.second] : [s.second, s.first]).toEqual([0.25, 0.219]);
    expect(q.length).toBeGreaterThan(3);
    // a constant by the rows of the periodic table: the carbon's side of an H-C-C angle 0.3, the hydrogen's 0.1
    const byRow = numbersOf("CC#N").stretchBends.filter((s) => s.from === "rule");
    expect(byRow.map((s) => (s.atoms[0] === 1 ? [s.first, s.second] : [s.second, s.first]))).toEqual([[0.3, 0.1], [0.3, 0.1], [0.3, 0.1]]);
  });
});

describe("the look-up", () => {
  it("goes down by levels, and says at which it found", () => {
    expect(numbersOf("CP=C").angles.filter((a) => a.from === 3).map((a) => a.size)).toEqual([111.172, 111.172, 111.172]);
    expect(rows(numbersOf("C=S(=O)=O"), "outOfPlane", (o) => [o.constant, o.from])).toEqual(["18-3-5-5 0.13 5"]);
    expect(rows(numbersOf("CC(=O)N"), "outOfPlane", (o) => [o.constant, o.from])).toEqual(["1-3-7-10 0.129 1", "3-10-28-28 -0.019 1"]);
    // one end anything, the other its element's kind: first the later end, then the earlier
    expect(torsionsOf("C1C=CCC1")).toContain("5:2-2-1-1 0 0 -0.65 4");
    expect(torsionsOf("CSN(C)C")).toContain("0:1-15-8-1 0 0 0.424 5");
    expect(numbersOf("O=C1OCC1").torsions.some((t) => t.from === 5)).toBe(true);
  });

  it("an angle whose size alone is listed has its force constant by the rule", () => {
    const a = numbersOf("CSN(C)C").angles.find((t) => t.from === "constant by rule")!;
    expect([a.size, a.constant.toFixed(4)]).toEqual([97.9, "1.4585"]);
    // 1.75 Z(C) C(S) Z(N) / ((1.805 + 1.652) (97.9 degrees)^2) exp(-2 (0.153 / 3.457)^2)
    expect(a.constant).toBeCloseTo((1.75 * 2.494 * 1.249 * 2.711 * Math.exp(-2 * (0.153 / 3.457) ** 2)) / (3.457 * ((97.9 * Math.PI) / 180) ** 2), 10);
  });

  it("MMFF94s has its own out-of-plane and torsion numbers, and no others of its own", () => {
    const [p, s] = [numbersOf("CC(=O)N"), numbersOf("CC(=O)N", "MMFF94s")];
    expect(rows(s, "outOfPlane", (o) => [o.constant])).toEqual(["1-3-7-10 0.129", "3-10-28-28 0.015"]);
    expect(s.torsions).not.toEqual(p.torsions);
    expect([s.bonds, s.angles, s.stretchBends, s.pairs]).toEqual([p.bonds, p.angles, p.stretchBends, p.pairs]);
  });

  it("no out-of-plane term at a type with four neighbours that has three, no turn about a bond in line", () => {
    expect(numbersOf("C=S(=O)=O").outOfPlane).toHaveLength(1);
    const p = numbersOf("CC#N");
    expect([p.torsions.length, p.angles.filter((a) => a.linear).length, p.stretchBends.length]).toEqual([0, 1, 6]);
  });

  it("says which atoms have no number", () => {
    const typed = mmffTypes(moleculeOf("BrCl"));
    expect(mmffParameters(typed as never, "MMFF94")).toEqual({ refused: ["MMFF94 has no published strength for the bond Br1-Cl2."], atoms: [0, 1] });
  });

  it("makes a bond that is in no table by the rule, from both elements' radii and electronegativities", () => {
    // 1.15 + 1.09 - 0.085 (2.06 - 1.74)^1.4; 0.73 + 0.74 - 0.085 (4.10 - 3.07)^1.4; 0.33 + 0.72 - 0.05 (3.50 - 2.20)^1.4
    for (const [smiles, i, j, length] of [["C[Si](C)(C)P", 1, 4, 2.2228], ["CN(C)F", 1, 3, 1.3814], ["[OH-]", 0, 1, 0.9778]] as const) {
      const bond = numbersOf(smiles).bonds.find(({ atoms: [p, q] }) => p === i && q === j)!;
      expect([bond.from, +bond.length.toFixed(4)]).toEqual(["rule", length]);
    }
  });
});

describe("the rules for what is not listed, worked by hand", () => {
  it("a bond's length: both rows the published table has from the rule", () => {
    for (const [p, q] of [[23, 67], [36, 58]]) expect([lengthByRule(p, q, 1, false)!.toFixed(3), new Map(numbers(BONDS).map((r) => [r.slice(0, 3).join(" "), r[4]])).get(`0 ${p} ${q}`)]).toEqual(["1.019", 1.019]);
  });

  it("a bond's length and strength between carbons", () => {
    const lengths = ([[1, 1, 1], [2, 2, 2], [37, 37, 1, true], [4, 4, 3], [1, 4, 1], [2, 2, 1], [55, 1, 1], [1, 5, 1]] as const).map(([p, q, order, ring]) => lengthByRule(p, q, order, ring ?? false)?.toFixed(3));
    expect(lengths).toEqual(["1.540", "1.340", "1.390", "1.200", "1.460", "1.480", "1.431", "1.091"]);
    // each radius by the kind of bond: aromatic, without and with a lone pair; two half bonds, a half and a whole one; a single one to a doubly and to a triply bonded atom
    expect(([[37, 37, 1, true], [39, 63, 2, true], [10, 10, 1, false], [10, 2, 1, false], [2, 1, 1, false], [1, 4, 1, false]] as const).map(([p, q, order, ring]) => shortened(p, q, order, ring))).toEqual([[0.075, 0.075], [0.04, 0.04], [0.075, 0.075], [0.04, 0.04], [0.03, 0], [0, 0.08]]);
    // 3.80 (1.512 / 1.532)^6
    expect(stretchByRule(1, 1, 1.532)).toBeCloseTo(3.5119, 4);
    expect(stretchByRule(6, 1, 1.4)).toBeCloseTo(5.4 * (1.393 / 1.4) ** 6, 10);
  });

  it("an angle's size by its middle atom, and strength", () => {
    expect([[1, 3], [20, 4], [1, 0], [2, 0], [6, 0], [15, 0], [4, 0], [9, 0], [8, 0], [26, 0], [10, 0]].map(([type, ring]) => angleByRule(type, ring))).toEqual([60, 90, 109.45, 120, 105, 95, 180, 120, 107, 92, 120]);
    expect(bendByRule(1, 1, 1, 109.45, 1.532, 1.532, 0)).toBeCloseTo(0.98912, 5);
    expect(bendByRule(1, 8, 6, 107, 1.5, 1.8, 0)).toBeCloseTo(1.26416, 5);
    expect(bendByRule(1, 1, 1, 109.45, 1.532, 1.532, 4)).toBeCloseTo(0.98912 * 0.85, 5);
    expect(bendByRule(1, 1, 1, 109.45, 1.532, 1.532, 3)).toBeCloseTo(0.98912 * 0.05, 5);
    expect(bendByRule(1, 5, 1, 109.45, 1, 1, 0)).toBeUndefined();
  });

  it("a turn by its two middle atoms, one of each step", () => {
    const by = (j: number, k: number, order = 1, ring = false) => torsionByRule(j, k, order, ring)?.map((v) => +v.toFixed(4));
    // a: in line; b: an aromatic ring, without and with a lone pair, and of a trivalent atom with a tetravalent one
    expect([by(4, 4), by(37, 37, 1, true), by(39, 39, 1, true), by(39, 63, 1, true), by(38, 37, 1, true)]).toEqual([[0, 0, 0], [0, 6, 0], [0, 3.6, 0], [0, 1.8, 0], [0, 3, 0]]);
    // c: a double bond, a half one; d: two tetrahedral atoms, 2.12 / 9 and (2.12 0.48)^(1/2) / 9
    expect([by(2, 2, 2), by(57, 55, 2), by(1, 1), by(1, 18)]).toEqual([[0, 12, 0], [0, 4.8, 0], [0, 0, 0.2356], [0, 0, 0.1121]]);
    // e, f: a tetrahedral atom and another: flat, bent and unsaturated, saturated
    expect([by(1, 2), by(2, 1), by(1, 9), by(1, 8), by(6, 1), by(1, 10)]).toEqual([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0.2972], [0, 0, 0.2171], [0, 0, 0]]);
    // g: two lone pairs; a lone pair beside a multiple bond, by its kind and its row; a half double bond; two multiple ones
    expect([by(10, 10), by(10, 2), by(2, 10), by(6, 2), by(2, 15), by(55, 57), by(2, 2)]).toEqual([[0, 0, 0], [0, 6, 0], [0, 6, 0], [0, 3.6, 0], [0, 1.4230, 0], [0, 4.8, 0], [0, 1.8, 0]]);
    // h: oxygen and sulfur, whose best angle is a square one; other saturated atoms
    expect([by(6, 6), by(6, 15), by(15, 15), by(8, 8), by(8, 15)]).toEqual([[0, -2, 0], [0, -4, 0], [0, -8, 0], [0, 0, 0.375], [0, 0, 0.4243]]);
    expect(by(1, 11)).toBeUndefined();
  });
});

it("two atoms' van der Waals distance and depth: like, unlike, a hydrogen that is given, and one on an atom that takes it", () => {
  const near = (p: number, q: number) => Object.values(contact(p, q)).map((v) => +v.toFixed(5));
  expect([near(1, 1), near(1, 5), near(1, 21), near(21, 1), near(6, 21)]).toEqual([[3.93774, 0.0678], [3.59879, 0.02808], [3.27577, 0.03307], [3.27577, 0.03307], [2.46878, 0.01887]]);
});

it("pairs three bonds or more apart, and those of another molecule", () => {
  const { pairs } = numbersOf("CCCC.O");
  const has = (i: number, j: number) => pairs.find(({ atoms: [p, q] }) => p === i && q === j);
  expect([has(0, 1), has(0, 2), has(0, 3)?.near, has(0, 4)?.near]).toEqual([undefined, undefined, true, false]);
  // (in a ring the shorter way counts)
  expect(numbersOf("C1CCCC1").pairs.some(({ atoms: [i, j] }) => i < 5 && j < 5)).toBe(false);
});
