/**
 * The quadruple bond: held as a bond of order 3 that is said to be one (perception/graph `isQuadruple`), counted as four, and read and
 * written as OpenSMILES's `$` - never as an aromatic bond, whose order inside is 4. The known answers: octachlorodirhenate(III),
 * [Re2Cl8]2-, and the tetraacetates of dimolybdenum and dichromium.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { smilesGroup, structureProblem } from "./abbreviations";
import { identityText, type IdentityInput } from "./identity";
import { bondChem } from "./molecule";
import { bondingPairs, isQuadruple } from "./perception/graph";
import { hydrogenCounts, valenceOrder } from "./perception/hydrogens";
import { overBonded } from "./perception/overBonded";
import { symmetryClasses } from "./perception/symmetry";
import { readSmiles, SmilesError, writeSmiles } from "./smiles";

/** Octachlorodirhenate(III), each Re of oxidation state III with four chlorides: one minus to each. */
const RE2CL8 = "Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl";
/** A tetraacetate of two metals of oxidation state II, each acetate bridging them: bonded to one by an O, its other O lending the other a pair. */
const tetraacetate = (m: string) => `[${m}]12(OC(C)=O->3)(OC(C)=O->4)$[${m}]34(OC(C)=O->1)OC(C)=O->2`;

/** A SMILES read, its formula in Hill's order and its charge. */
function whatItIs(smiles: string): { formula: string; charge: number } {
  const s = readSmiles(smiles);
  const n = new Map<string, number>();
  s.atoms.forEach((a, i) => {
    n.set(a.el, (n.get(a.el) ?? 0) + 1);
    if (s.hydrogens[i]) n.set("H", (n.get("H") ?? 0) + s.hydrogens[i]);
  });
  const els = [...n.keys()].sort();
  const order = n.has("C") ? ["C", ...(n.has("H") ? ["H"] : []), ...els.filter((e) => e !== "C" && e !== "H")] : els;
  return { formula: order.map((e) => `${e}${n.get(e)! > 1 ? n.get(e) : ""}`).join(""), charge: s.atoms.reduce((q, a) => q + (a.charge ?? 0), 0) };
}

/** `smiles` read and written again. */
function again(smiles: string): string {
  const s = readSmiles(smiles);
  return writeSmiles(
    s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })),
    s.bonds.map((b, k) => ({ ...b, order: s.orders[k] })),
  );
}

/** What identity writes of a SMILES. */
function sameAs(smiles: string): string {
  const s = readSmiles(smiles);
  const input: IdentityInput = {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: s.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: s.orders[k], ...(b.quadruple ? { quadruple: true } : {}) })),
  };
  return identityText(input);
}

describe("a quadruple bond in the core", () => {
  it("is a bond of order 3 that is said to be one: four pairs; the word says nothing on a bond of another order, 4 least of all", () => {
    expect(isQuadruple({ order: 3, quadruple: true })).toBe(true);
    for (const order of [1, 2, 4]) expect(isQuadruple({ order, quadruple: true })).toBe(false);
    expect(isQuadruple({ order: 3 })).toBe(false);
    expect([{ order: 3, quadruple: true }, { order: 3 }, { order: 2, quadruple: true }].map(bondingPairs)).toEqual([4, 3, 2]);
  });

  it("is handed on with what else a bond is", () => {
    expect(bondChem({ quadruple: true })).toEqual({ quadruple: true });
    expect(bondChem({})).toEqual({});
  });

  it("takes four of a valence: two carbons joined by one have no hydrogen, joined by a triple bond one each; no metal is given any", () => {
    expect(valenceOrder({ order: 3, quadruple: true })).toBe(4);
    expect(hydrogenCounts([{ el: "C" }, { el: "C" }], [{ a: 0, b: 1, order: 3, quadruple: true }])).toEqual([0, 0]);
    expect(hydrogenCounts([{ el: "C" }, { el: "C" }], [{ a: 0, b: 1, order: 3 }])).toEqual([1, 1]);
    expect(hydrogenCounts([{ el: "Re" }, { el: "Re" }], [{ a: 0, b: 1, order: 3, quadruple: true }])).toEqual([0, 0]);
  });

  it("is one bond too many for a nitrogen, and none for a metal, whose bonds are counted against no valence", () => {
    const four = [{ a: 0, b: 1, order: 3, quadruple: true }];
    expect([...overBonded([{ el: "N" }, { el: "N" }], four)]).toEqual([
      [0, { valence: 4, most: 3 }],
      [1, { valence: 4, most: 3 }],
    ]);
    expect(overBonded([{ el: "N" }, { el: "N" }], [{ a: 0, b: 1, order: 3 }]).size).toBe(0);
    expect(overBonded([{ el: "Mo" }, { el: "Mo" }], four).size).toBe(0);
  });
});

describe("a quadruple bond in a SMILES", () => {
  it("is read from $: between two atoms, at a ring's closing and opening digit", () => {
    const quad = (text: string) => readSmiles(text).bonds.map((b) => (isQuadruple(b) ? "$" : b.order));
    expect(quad("[Mo]$[Mo]")).toEqual(["$"]);
    expect(quad("[Mo]$1CC[Mo]1").filter((b) => b === "$")).toHaveLength(1);
    expect(quad("[Mo]1CC[Mo]$1").filter((b) => b === "$")).toHaveLength(1);
    expect(quad("C-C=C-C#C")).toEqual([1, 2, 1, 3]);
    expect(quad("c1ccccc1").every((b) => b === 4)).toBe(true);
    expect(() => readSmiles("[Mo]$1CC[Mo]#1")).toThrow("ring 1 is opened with $ and closed with #");
  });

  it("is never an aromatic bond: dicarbon has no aromatic atom, no hydrogen, and is C2", () => {
    expect(whatItIs("C$C")).toEqual({ formula: "C2", charge: 0 });
    expect(whatItIs("C#C")).toEqual({ formula: "C2H2", charge: 0 });
    expect(readSmiles("C$C").orders).toEqual([3]);
  });

  it("is refused where an atom has more bonds than it takes with it, as any bond is", () => {
    const why = (text: string) => {
      try {
        readSmiles(text);
        return "read";
      } catch (e) {
        return e instanceof SmilesError ? e.code : "other";
      }
    };
    expect(why("N$N")).toBe("too-many-bonds");
    expect(why("CC$C")).toBe("too-many-bonds");
    // (no diazo group, whose end N a triple bond holds, and no carbonyl ligand)
    expect(why("CN$N")).toBe("too-many-bonds");
    expect(why("[Ni]C$O")).toBe("too-many-bonds");
    expect(why("[Ni]C#O")).toBe("read");
  });

  it.each([
    ["octachlorodirhenate(III)", RE2CL8, "Cl8Re2", -2],
    ["dimolybdenum tetraacetate", tetraacetate("Mo"), "C8H12Mo2O8", 0],
    ["dichromium tetraacetate", tetraacetate("Cr"), "C8H12Cr2O8", 0],
  ])("%s: its formula, its charge, no hydrogen on a metal; written, it reads back the same", (_, smiles, formula, charge) => {
    expect(whatItIs(smiles)).toEqual({ formula, charge });
    const s = readSmiles(smiles);
    s.atoms.forEach((a, i) => /^(Re|Mo|Cr)$/.test(a.el) && expect(s.hydrogens[i]).toBe(0));
    const written = again(smiles);
    expect(written.match(/\$/g)).toHaveLength(1);
    expect(written).not.toContain("#");
    expect(sameAs(written)).toBe(sameAs(smiles));
    expect(whatItIs(written)).toEqual({ formula, charge });
  });

  it("is told from a triple bond by a structure's identity, and is the same whichever end it is written from", () => {
    expect(sameAs(RE2CL8)).not.toBe(sameAs(RE2CL8.replace("$", "#")));
    expect(sameAs("Cl[Re]$[Re]Br")).toBe(sameAs("Br[Re]$[Re]Cl"));
    // (which of two bonds it is: two molecules)
    expect(sameAs("Cl[Mo]$[Mo]#[Mo]Br")).not.toBe(sameAs("Cl[Mo]#[Mo]$[Mo]Br"));
    // (and the two ends of one apart: Mo#Mo-Mo$Mo, which with either bond at both ends is the same turned about)
    const ends = (left?: true, right?: true) => {
      const four = (q?: true) => (q ? { quadruple: q } : {});
      const [a, , , d] = symmetryClasses({ atoms: Array.from({ length: 4 }, () => ({ el: "Mo" })), bonds: [{ a: 0, b: 1, order: 3, ...four(left) }, { a: 1, b: 2, order: 1 }, { a: 2, b: 3, order: 3, ...four(right) }] });
      return a === d;
    };
    expect([ends(), ends(true, true), ends(undefined, true)]).toEqual([true, true, false]);
  });

  it("is laid out as the triple bond it is held as, and kept in a group's structure", () => {
    expect(smilesInput("[Re]$[Re]").bonds).toEqual([{ a: 0, b: 1, order: 3 }]);
    expect(structureProblem("*[Mo]$[Mo]")).toBeNull();
    expect(smilesGroup("*[Mo]$[Mo]").bonds).toEqual([{ a1: 0, a2: 1, order: 3, quadruple: true }]);
  });
});
