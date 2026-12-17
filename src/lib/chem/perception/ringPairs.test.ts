import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import type { ChemGraph } from "./graph";
import { ringPairsOf } from "./ringPairs";

// Two ring systems on one bond and the principal one (./ringPairs): known answers worked out by hand from the four steps of GR-3.4.1 -
// more rings, larger rings, more multiple bonds, more heteroatoms - atoms by their place in the SMILES.

/** Each pair of a structure as [the principal system's atoms, the other's, the bond's two atoms], atoms sorted. */
function pairsIn(g: ChemGraph) {
  const f = factsOf(g);
  return ringPairsOf(g, f).map((p) => [
    [...f.ringSystems[p.principal].atoms].sort((a, b) => a - b),
    [...f.ringSystems[p.other].atoms].sort((a, b) => a - b),
    [g.bonds[p.bond].a, g.bonds[p.bond].b].sort((a, b) => a - b),
  ]);
}
const pairs = (smiles: string) => pairsIn(fromSmiles(smiles));

describe("two ring systems on one bond, the principal one first", () => {
  it("nicotine: the pyridine, its ring the larger (six to five)", () => {
    // CN1CCC[C@H]1C2=CN=CC=C2: 1 to 5 the pyrrolidine, 6 to 11 the pyridine, bonded 5-6
    expect(pairs("CN1CCC[C@H]1C2=CN=CC=C2")).toEqual([[[6, 7, 8, 9, 10, 11], [1, 2, 3, 4, 5], [5, 6]]]);
  });

  it("phenylcyclohexane: the benzene, as large and more unsaturated", () => {
    expect(pairs("C1CCC(CC1)C2=CC=CC=C2")).toEqual([[[6, 7, 8, 9, 10, 11], [0, 1, 2, 3, 4, 5], [3, 6]]]);
  });

  it("2-phenylpyridine: the pyridine, as large and as unsaturated, with a heteroatom", () => {
    expect(pairs("C1=CC=C(C=C1)C2=CC=CC=N2")).toEqual([[[6, 7, 8, 9, 10, 11], [0, 1, 2, 3, 4, 5], [3, 6]]]);
  });

  it("2-cyclohexylfuran: the cyclohexane, its ring the larger, before the furan's unsaturation and its O", () => {
    // C1CCC(CC1)C2=CC=CO2: 0 to 5 the cyclohexane, 6 to 10 the furan, bonded 3-6
    expect(pairs("C1CCC(CC1)C2=CC=CO2")).toEqual([[[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [3, 6]]]);
  });

  it("a benzodiazepine with its phenyl: the two fused rings, more rings than one", () => {
    // diazepam, CN1C(=O)CN=C(C2=C1C=CC(=C2)Cl)C3=CC=CC=C3: 1 to 12 the fused system (3 its O, out of it), 13 the Cl, 14 to 19
    // the phenyl on 6
    const [[principal, other, bond]] = pairs("CN1C(=O)CN=C(C2=C1C=CC(=C2)Cl)C3=CC=CC=C3");
    expect(principal).toEqual([1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(other).toEqual([14, 15, 16, 17, 18, 19]);
    expect(bond).toEqual([6, 14]);
  });

  it("none where the two are alike in all four (biphenyl), joined through a chain (bibenzyl), or three systems (p-terphenyl)", () => {
    expect(pairs("C1=CC=C(C=C1)C2=CC=CC=C2")).toEqual([]);
    expect(pairs("C1=CC=C(C=C1)CCC2=CC=CC=C2")).toEqual([]);
    expect(pairs("C1=CC=C(C=C1)C2=CC=C(C=C2)C3=CC=CC=C3")).toEqual([]);
    // (three unlike: a cyclohexyl, a benzene and a pyridine, each on one bond to the next)
    expect(pairs("C1CCC(CC1)C2=CC=C(C=C2)C3=CC=CC=N3")).toEqual([]);
  });

  it("whatever the order of the atoms: the same pair", () => {
    const g = fromSmiles("CN1CCC[C@H]1C2=CN=CC=C2");
    const n = g.atoms.length;
    const to = (a: number) => n - 1 - a;
    const reversed: ChemGraph = {
      atoms: [...g.atoms].reverse().map(({ el, charge, hs }) => ({ el, charge, hs })),
      bonds: g.bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })),
    };
    const sort = (list: number[]) => list.map(to).sort((a, b) => a - b);
    expect(pairsIn(reversed)).toEqual(pairsIn(g).map(([p, o, b]) => [sort(p), sort(o), sort(b)]));
  });
});
