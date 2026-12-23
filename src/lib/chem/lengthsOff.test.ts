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

  it("one bond out by 0.10 angstroms, or two by 0.06: less is what a structure's own uncertainty may be", () => {
    // (a single bond between two saturated carbons is 1.484 or longer)
    expect(off("C C C C", "1-2:1.40 2-3:1.53 3-4:1.53", "1 1 1")).toBeNull();
    expect(off("C C C C", "1-2:1.38 2-3:1.53 3-4:1.53", "1 1 1")).toMatchObject({ bonds: ["1-2 1 as 1.5"] });
    expect(off("C C C C", "1-2:1.42 2-3:1.53 3-4:1.42", "1 1 1")).toMatchObject({ bonds: ["1-2 1 as 1.5", "3-4 1 as 1.5"] });
    expect(off("C C C C", "1-2:1.43 2-3:1.53 3-4:1.43", "1 1 1")).toBeNull();
  });
});
