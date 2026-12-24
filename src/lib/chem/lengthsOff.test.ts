import { describe, expect, it } from "vitest";
import { byLengths } from "../../testing/byLengths";
import { disagreement, lengthsOff } from "./lengthsOff";

/** How the bonds of a structure (testing/byLengths) stand to orders written by hand, one for each bond: 1, 2, 3, or 4 for a ring's bond that is single in one Kekulé structure and double in the other. */
function off(atoms: string, bonds: string, orders: string, more: { charges?: string; radical?: number } = {}) {
  const f = byLengths(atoms, bonds);
  const charges = more.charges?.split(" ").map(Number);
  const given = orders.split(" ").map(Number);
  const l = lengthsOff(f.atoms.map((a, i) => ({ ...a, ...(charges?.[i] ? { charge: charges[i] } : {}), ...(more.radical === i + 1 ? { radical: "doublet" } : {}) })), f.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: given[k] })));
  const d = disagreement(l);
  return d && { bonds: d.bonds.map((x) => `${l.bonds[x.bond].a + 1}-${l.bonds[x.bond].b + 1} ${x.given} as ${x.fits}`).sort(), rings: d.rings.map((r) => r.atoms.length), most: d.most };
}

describe("bond lengths against bond orders", () => {
  const ring = (d: number) => `1-2:${d} 2-3:${d} 3-4:${d} 4-5:${d} 5-6:${d} 6-1:${d}`;

  it("the usual lengths of the usual orders say nothing", () => {
    // (cyclohexane, benzene, ethanol, acetone, acetonitrile, thioether, thione)
    expect(off("C C C C C C", ring(1.53), "1 1 1 1 1 1")).toBeNull();
    expect(off("C C C C C C", ring(1.39), "4 4 4 4 4 4")).toBeNull();
    expect(off("C C O", "1-2:1.51 2-3:1.43", "1 1")).toBeNull();
    expect(off("C C O C", "1-2:1.50 2-3:1.21 2-4:1.50", "1 2 1")).toBeNull();
    expect(off("C C N", "1-2:1.46 2-3:1.14", "1 3")).toBeNull();
    expect(off("C S C", "1-2:1.81 2-3:1.81", "1 1")).toBeNull();
  });

  it("nor do those between two orders, where what stands beside them makes them so", () => {
    // (an amide's C-N, 1.33; an acetate's two C-O alike; a guanidinium's three C-N; a para-benzoquinone's C-C)
    expect(off("C C O N C", "1-2:1.51 2-3:1.23 2-4:1.33 4-5:1.45", "1 2 1 1")).toBeNull();
    expect(off("C C O O", "1-2:1.51 2-3:1.26 2-4:1.26", "1 2 1", { charges: "0 0 0 -1" })).toBeNull();
    expect(off("N C N N", "1-2:1.33 2-3:1.33 2-4:1.33", "2 1 1", { charges: "1 0 0 0" })).toBeNull();
    expect(off("C C C C C C O O", "1-2:1.48 2-3:1.34 3-4:1.48 4-5:1.48 5-6:1.34 6-1:1.48 1-7:1.22 4-8:1.22", "1 2 1 1 2 1 2 2")).toBeNull();
    // (butadiene; an allene; carbon dioxide; a nitroxide's N-O, short by its unpaired electron)
    expect(off("C C C C", "1-2:1.34 2-3:1.46 3-4:1.34", "2 1 2")).toBeNull();
    expect(off("C C C", "1-2:1.31 2-3:1.31", "2 2")).toBeNull();
    expect(off("O C O", "1-2:1.16 2-3:1.16", "2 2")).toBeNull();
    expect(off("C N C O", "1-2:1.49 2-3:1.49 2-4:1.28", "1 1 1", { radical: 4 })).toBeNull();
  });

  it("the shortest a single bond may be, and the longest a double one, by what stands at its ends", () => {
    /** How far outside its order's lengths the first bond lies at `length`, in hundredths of an angstrom; 0 within them. */
    const out = (atoms: string, first: string, rest: string, orders: string, length: number, charges?: string) => {
      const f = byLengths(atoms, `${first}:${length} ${rest}`);
      const q = charges?.split(" ").map(Number);
      const l = lengthsOff(f.atoms.map((a, i) => (q?.[i] ? { ...a, charge: q[i] } : a)), f.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: +orders.split(" ")[k] })));
      return Math.round((l.off.find((x) => x.bond === 0)?.off ?? 0) * 100);
    };
    // C-C, single 1.52 and double 1.34: ethane's no shorter than 1.48, propene's 1.45, butadiene's 1.42, propyne's 1.38
    expect([1.49, 1.44, 1.4].map((d) => out("C C C", "1-2", "2-3:1.53", "1 1", d))).toEqual([0, 4, 8]);
    expect([1.46, 1.41, 1.37].map((d) => out("C C C", "1-2", "2-3:1.34", "1 2", d))).toEqual([0, 4, 8]);
    expect([1.43, 1.38].map((d) => out("C C C C", "1-2", "2-3:1.34 1-4:1.34", "1 2 2", d))).toEqual([0, 4]);
    expect([1.38, 1.34].map((d) => out("C C C", "1-2", "2-3:1.20", "1 3", d))).toEqual([0, 4]);
    // C-N, 1.47 and 1.28: an amide's no shorter than 1.33; C-O, 1.42 and 1.21: an acetate's as short as its C=O
    expect([1.33, 1.29].map((d) => out("N C O", "1-2", "2-3:1.23", "1 2", d))).toEqual([0, 4]);
    expect([1.22, 1.17].map((d) => out("O C O", "1-2", "2-3:1.26", "1 2", d, "-1 0 0"))).toEqual([0, 4]);
    expect([1.27, 1.22].map((d) => out("O C O", "1-2", "2-3:1.21", "1 2", d))).toEqual([0, 4]);
    // C=C no longer than 1.39, an enamine's 1.41; C=N 1.33, an iminium's 1.36; an aromatic C-C from 1.32 to 1.47; a triple C-N to 1.20
    expect([1.38, 1.425].map((d) => out("C C C", "1-2", "2-3:1.50", "2 1", d))).toEqual([0, 4]);
    expect([1.41, 1.45].map((d) => out("C C N", "1-2", "2-3:1.38", "2 1", d))).toEqual([0, 4]);
    expect([1.35, 1.4].map((d) => out("C N C", "1-2", "2-3:1.46", "2 1", d, "0 1 0"))).toEqual([0, 4]);
    expect([1.46, 1.51, 1.28].map((d) => out("C C C", "1-2", "2-3:1.40", "4 4", d))).toEqual([0, 4, 4]);
    expect([1.19, 1.24].map((d) => out("C N C", "1-2", "1-3:1.46", "3 1", d))).toEqual([0, 4]);
    // (and no shorter: C=C 1.29, between two others 1.15)
    expect([1.3, 1.25].map((d) => out("C C C", "1-2", "2-3:1.50", "2 1", d))).toEqual([0, 4]);
    expect(out("C C C", "1-2", "2-3:1.30", "2 2", 1.25)).toBe(0);
    // C-S, 1.80 and 1.64: a sulfone's as a thioether's, no shorter than 1.77; one a ring's or a C=O's carbon is bonded to, 1.68
    expect([1.77, 1.72].map((d) => out("C S O O", "1-2", "2-3:1.44 2-4:1.44", "1 2 2", d))).toEqual([0, 5]);
    expect([1.69, 1.64].map((d) => out("S C O", "1-2", "2-3:1.21", "1 2", d))).toEqual([0, 4]);
  });

  it("two bonds are not most of a molecule, even where it has no more", () => {
    expect(off("C C C", "1-2:1.53 2-3:1.53", "2 2")).toMatchObject({ bonds: ["1-2 2 as 1", "2-3 2 as 1"], most: false });
  });

  it("a longer single bond, or one to a metal, a halogen or phosphorus, says nothing", () => {
    expect(off("C C C", "1-2:1.62 2-3:1.53", "1 1")).toBeNull();
    expect(off("Fe N C Cl C P O", "1-2:1.80 3-4:1.60 5-6:1.60 6-7:1.40", "1 1 1 1")).toBeNull();
  });

  it("another order's length does: a ring's as a whole, a bond's by itself", () => {
    expect(off("C C C C C C", ring(1.53), "4 4 4 4 4 4")).toEqual({ bonds: ["1-2 1.5 as 1", "2-3 1.5 as 1", "3-4 1.5 as 1", "4-5 1.5 as 1", "5-6 1.5 as 1", "6-1 1.5 as 1"], rings: [6], most: true });
    expect(off("C C C C C C", ring(1.39), "1 1 1 1 1 1")).toEqual({ bonds: ["1-2 1 as 1.5", "2-3 1 as 1.5", "3-4 1 as 1.5", "4-5 1 as 1.5", "5-6 1 as 1.5", "6-1 1 as 1.5"], rings: [6], most: true });
    expect(off("C C N", "1-2:1.52 2-3:1.47", "1 3")).toEqual({ bonds: ["2-3 3 as 1"], rings: [], most: false });
    expect(off("C C N", "1-2:1.46 2-3:1.14", "1 1")).toEqual({ bonds: ["2-3 1 as 3"], rings: [], most: false });
    expect(off("C C O C", "1-2:1.52 2-3:1.43 2-4:1.52", "1 2 1")).toEqual({ bonds: ["2-3 2 as 1"], rings: [], most: false });
    expect(off("C C O C", "1-2:1.50 2-3:1.21 2-4:1.50", "1 1 1")).toEqual({ bonds: ["2-3 1 as 2"], rings: [], most: false });
  });

  it("a double bond nearer a triple one's length, between atoms that could have one: by that alone", () => {
    // (phenylacetylene's as styrene's, acetonitrile's as an imine's, carbon monoxide's as formaldehyde's; and each at its own length)
    expect(off("C C C", "1-2:1.21 2-3:1.45", "2 1")).toMatchObject({ bonds: ["1-2 2 as 3"] });
    expect(off("N C C", "1-2:1.15 2-3:1.46", "2 1")).toMatchObject({ bonds: ["1-2 2 as 3"] });
    expect(off("C O", "1-2:1.14", "2")).toMatchObject({ bonds: ["1-2 2 as 3"] });
    expect(off("C C C", "1-2:1.29 2-3:1.45", "2 1")).toBeNull();
    expect(off("N C C", "1-2:1.24 2-3:1.46", "2 1")).toBeNull();
    expect(off("C O", "1-2:1.18", "2")).toBeNull();
    // (atoms with no room for one: acetone's C=O, a formamide's, isobutene's, short as rough coordinates have them; and carbon dioxide's)
    expect(off("O C C C", "1-2:1.15 2-3:1.50 2-4:1.50", "2 1 1")).toBeNull();
    expect(off("O C N", "1-2:1.15 2-3:1.32", "2 1")).toBeNull();
    expect(off("C C C C", "1-2:1.26 2-3:1.50 2-4:1.50", "2 1 1")).toBeNull();
    expect(off("O C O", "1-2:1.14 2-3:1.18", "2 2")).toBeNull();
    // (nor the short bond in the middle of a run of double bonds)
    expect(off("C C C C", "1-2:1.32 2-3:1.23 3-4:1.32", "2 2 2")).toBeNull();
  });

  it("one bond out by 0.10 angstroms, or two by 0.06: less is what a structure's own uncertainty may be", () => {
    // (a single bond between two saturated carbons is 1.484 or longer)
    expect(off("C C C C", "1-2:1.40 2-3:1.53 3-4:1.53", "1 1 1")).toBeNull();
    expect(off("C C C C", "1-2:1.38 2-3:1.53 3-4:1.53", "1 1 1")).toMatchObject({ bonds: ["1-2 1 as 1.5"] });
    expect(off("C C C C", "1-2:1.42 2-3:1.53 3-4:1.42", "1 1 1")).toMatchObject({ bonds: ["1-2 1 as 1.5", "3-4 1 as 1.5"] });
    expect(off("C C C C", "1-2:1.43 2-3:1.53 3-4:1.43", "1 1 1")).toBeNull();
  });
});
