import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

const written = (smiles: string) => {
  const w = writeName(smilesInput(smiles)!);
  return "name" in w ? [w.name, w.preferred] : [w.none, false];
};

describe("salts of metals, and of acids without carbon", () => {
  it.each([
    // (a metal whose ion has one charge only: its name, and the anions counted, P-65.6.2.1)
    ["[Zn+2].CC(=O)[O-].CC(=O)[O-]", "zinc diacetate"],
    ["[Al+3].CC(=O)CC(=O)[O-].CC(=O)CC(=O)[O-].CC(=O)CC(=O)[O-]", "aluminium tris(3-oxobutanoate)"],
    ["[Ag+].CC(=O)[O-]", "silver acetate"],
    ["[Rb+].CC(=O)[O-]", "rubidium acetate"],
    // (every other with its charge, IR-5.4.2.2)
    ["[Cu+2].CC(=O)[O-].CC(=O)[O-]", "copper(2+) diacetate"],
    ["[Cu+].CC(=O)[O-]", "copper(1+) acetate"],
    ["[Fe+3].[Cl-].[Cl-].[Cl-]", "iron(3+) trichloride"],
    ["[Co+2].[Cl-].[Cl-].O.O.O.O.O.O", "cobalt(2+) dichloride hexahydrate"],
    // (IR-8, table IR-8.1: the anions of the acids without carbon)
    ["[Na+].[O-]N=O", "sodium nitrite"],
    ["[Na+].[Na+].[O-][Se](=O)(=O)[O-]", "disodium selenate"],
    ["[Na+].[Na+].[O-][Se](=O)[O-]", "disodium selenite"],
    ["[Na+].O[As](=O)(O)[O-]", "sodium dihydrogen arsenate"],
    ["[Ca+2].[S-2]", "calcium sulfide"],
    ["C[NH3+].OP(=O)(O)[O-]", "methanaminium dihydrogen phosphate"],
    ["[Mg+2].[NH4+].[O-]P(=O)([O-])[O-].O", "ammonium magnesium phosphate monohydrate"],
  ])("%s: %s", (smiles, name) => expect(written(smiles)).toEqual([name, false]));
});

describe("salts of anions with their charge on nitrogen, or on groups of two kinds", () => {
  it.each([
    // (P-72.2.2.1: a ring with "ide"; P-72.2.2.2.3: azanide)
    ["[K+].CCc1nnn[n-]1", "potassium 5-ethyl-1H-tetrazol-1-ide"],
    ["[Na+].CC(=O)[N-]S(=O)(=O)C", "sodium acetyl(methanesulfonyl)azanide"],
    // (P-72.6.1: the senior anion is the ending, the other a prefix)
    ["[Na+].[Na+].[O-]c1ccc(cc1)C(=O)[O-]", "disodium 4-oxidobenzoate"],
    // (P-74.2: an anion with a cation of its own; one place only for it, P-31.1.4.3.4)
    ["[Na+].[O-]C(=O)CC([NH3+])C(=O)[O-]", "sodium azaniumylbutanedioate"],
  ])("%s: %s", (smiles, name) => expect(written(smiles)).toEqual([name, false]));
});

describe("cations with an oxime on them", () => {
  // (the cation is the parent, P-41; the oxime a prefix of it, P-68.3.1.1.2)
  it.each([
    ["C[n+]1ccccc1C=NO", "2-[(hydroxyimino)methyl]-1-methylpyridin-1-ium"],
    ["C[n+]1ccccc1/C=N/O.[I-]", "2-[(E)-(hydroxyimino)methyl]-1-methylpyridin-1-ium iodide"],
    ["C[N+](C)(C)CC(C)=NO", "2-(hydroxyimino)-N,N,N-trimethylpropan-1-aminium"],
  ])("%s: %s", (smiles, name) => expect(written(smiles)[0]).toBe(name));
  it("does not say that the prefix of a hydroxamic acid is the preferred one", () => expect(written("C[n+]1ccc(C(=O)NO)cc1")).toEqual(["4-(hydroxycarbamoyl)-1-methylpyridin-1-ium", false]));
});
