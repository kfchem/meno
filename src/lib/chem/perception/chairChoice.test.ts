import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { shuffled } from "../../layout/testdata/shuffled";
import { knownChair } from "./chairChoice";
import { factsOf } from "./facts";
import type { ChemGraph } from "./graph";

// Which chair a sugar unit is drawn in, and whether that is known (`knownChair`): known answers worked out by hand from the rule (./chairChoice)
// and textbook carbohydrate chemistry, each written here as its SMILES (the methyl glycoside, or the pyranoside its natural product holds).

/**
 * A chair's name in the usual words: 4C1 where C4 lies above the plane of C2, C3, C5 and the ring O and C1 below it, as the ring is seen from
 * the face it is numbered clockwise from - C1's axial bond then points away from that face (`side` 1); 1C4 the other.
 */
const named = (side: 0 | 1) => (side === 1 ? "4C1" : "1C4");

const chairOf = (g: ChemGraph, pick: (units: ReturnType<typeof factsOf>["sugars"]["units"]) => number = () => 0) => {
  const units = factsOf(g).sugars.units;
  const known = knownChair(g, units[pick(units)]);
  return known ? named(known.way.side) : null;
};
const chairOfSmiles = (smiles: string) => chairOf(fromSmiles(smiles));

describe("the chair a sugar unit is drawn in, where it is known", () => {
  it.each([
    ["beta-D-glucopyranose", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O", "4C1"],
    ["alpha-D-glucopyranose", "OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O", "4C1"],
    ["methyl beta-D-galactopyranoside", "OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@H]1O", "4C1"],
    ["methyl alpha-D-mannopyranoside", "OC[C@H]1O[C@H](OC)[C@@H](O)[C@@H](O)[C@@H]1O", "4C1"],
    ["methyl alpha-L-rhamnopyranoside", "C[C@@H]1O[C@@H](OC)[C@H](O)[C@H](O)[C@H]1O", "1C4"],
    ["methyl beta-D-digitoxopyranoside", "CO[C@H]1C[C@H](O)[C@H](O)[C@@H](C)O1", "4C1"],
    ["methyl alpha-L-oleandropyranoside", "C[C@@H]1O[C@@H](OC)C[C@H](OC)[C@H]1O", "1C4"],
    ["methyl beta-D-mycosaminide", "C[C@H]1O[C@@H](OC)[C@@H](O)[C@@H](N)[C@@H]1O", "4C1"],
    ["D-glucopyranose, C1 not given", "OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O", "4C1"],
  ])("%s: %s", (_, smiles, chair) => {
    expect(chairOfSmiles(smiles)).toBe(chair);
  });

  it("desosamine and cladinose as erythromycin holds them: 4C1 and 1C4", () => {
    const g = fromSmiles(
      "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O",
    );
    const f = factsOf(g);
    const amino = (u: { atoms: readonly number[] }) => u.atoms.some((a) => f.around[a].some((b) => g.atoms[b].el === "N"));
    expect(chairOf(g, (units) => units.findIndex(amino))).toBe("4C1");
    expect(chairOf(g, (units) => units.findIndex((u) => !amino(u)))).toBe("1C4");
  });

  it("C1 not given: its group equatorial, on a wavy bond", () => {
    const g = fromSmiles("OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O");
    const [unit] = factsOf(g).sugars.units;
    const known = knownChair(g, unit)!;
    expect(known.open).toBe(unit.c1);
    const o1 = factsOf(g).around[unit.c1].find((b) => !unit.atoms.includes(b))!;
    expect(known.way.places.get(unit.c1)!.eq).toBe(o1);
    expect(known.way.wavy).toEqual([o1]);
  });

  it("beta-D-glucose has no group axial; alpha-D-glucose only C1's O", () => {
    const beta = fromSmiles("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O");
    const alpha = fromSmiles("OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O");
    const axialHeavy = (g: ChemGraph) => {
      const [unit] = factsOf(g).sugars.units;
      return [...knownChair(g, unit)!.way.axial].filter((a) => g.atoms[a].el !== "H").map((a) => factsOf(g).around[a].includes(unit.c1));
    };
    expect(axialHeavy(beta)).toEqual([]);
    expect(axialHeavy(alpha)).toEqual([true]);
  });
});

describe("where it is not known which chair", () => {
  it.each([
    // (K4: the chair the rule names has C5's carbon axial)
    ["alpha-D-idopyranose", "OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@H]1O"],
    ["alpha-D-altropyranose", "OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@@H]1O"],
    ["methyl alpha-L-vancosaminide", "C[C@H]1[C@H]([C@@](C[C@@H](O1)OC)(C)N)O"],
    // (K3: two hydroxyls axial either way, alike)
    ["alpha-D-lyxopyranose", "C1O[C@H](O)[C@@H](O)[C@@H](O)[C@@H]1O"],
    // (K2: a centre other than C1 not given, or none)
    ["D-glucopyranose, C3 not given", "OC[C@H]1O[C@@H](O)[C@H](O)C(O)[C@@H]1O"],
    ["D-glucopyranose, no centre given", "OCC1OC(O)C(O)C(O)C1O"],
    // (K1: a furanose)
    ["adenosine's ribofuranose", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N"],
  ])("%s", (_, smiles) => {
    expect(chairOfSmiles(smiles)).toBeNull();
  });
});

describe("in any order", () => {
  it.each([
    ["OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
    ["C[C@@H]1O[C@@H](OC)[C@H](O)[C@H](O)[C@H]1O"],
    ["OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O"],
    ["OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@H]1O"],
  ])("%s: the same answer in thirty orders", (smiles) => {
    const own = chairOfSmiles(smiles);
    for (let k = 1; k <= 30; k++) expect(chairOf(shuffled(fromSmiles(smiles), k * 7919))).toBe(own);
  });
});
