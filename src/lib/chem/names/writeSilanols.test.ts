/**
 * Names with a suffix on silicon, each worked out by the rule beside it: OH and N on an acyclic silicon atom are suffixes as on carbon
 * (P-63.1.3, P-68.2.5, P-62.2.1.2), the silicon stands before a carbon chain as the parent and after a ring with nitrogen (P-44.1.2).
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const named = (smiles: string) => writeName(smilesInput(smiles)!);

describe("a suffix on silicon", () => {
  const SURE: [string, string, string][] = [
    ["C[Si](C)(C)O", "trimethylsilanol", "P-63.1.3"],
    ["C[Si](C)(O)O", "dimethylsilanediol", "P-68.2.5"],
    ["CC[Si](O)(O)O", "ethylsilanetriol", "P-68.2.5"],
    ["CN[Si](O)(O)O", "(methylamino)silanetriol", "P-68.2.5"],
    // (more OH on silicon than on carbon, then as many on both: silicon, P-44.1.1, P-44.1.2)
    ["C[Si](O)(O)CCO", "(2-hydroxyethyl)(methyl)silanediol", "P-44.1.1"],
    ["CC[Si](C)(O)CCO", "ethyl(2-hydroxyethyl)(methyl)silanol", "P-44.1.2"],
    ["C[Si](C)(C)N", "1,1,1-trimethylsilanamine", "P-62.2.1.2"],
    ["CC(C)(C)[Si](C)(C)NC", "1-tert-butyl-N,1,1-trimethylsilanamine", "P-62.2.1.2"],
  ];
  it.each(SURE)("%s is %s (%s)", (smiles, name) => expect(named(smiles)).toEqual({ name, preferred: true }));

  const GIVEN: [string, string][] = [
    ["C[Si](C)(C)N[Si](C)(C)C", "1,1,1-trimethyl-N-(trimethylsilyl)silanamine"],
    ["CC[Si](CC)(CC)N(C)C", "1,1,1-triethyl-N,N-dimethylsilanamine"],
  ];
  it.each(GIVEN)("%s is %s", (smiles, name) => expect(named(smiles)).toMatchObject({ name }));

  it("leaves the suffix to a ring with nitrogen, which is senior to silicon (P-44.1.2)", () => {
    expect(named("C[Si](C)(O)c1ccc(O)nc1")).toMatchObject({ name: "5-[hydroxydi(methyl)silyl]pyridin-2-ol" });
  });

  it("finds the silicon that has the OH beside a senior element that has none (P-44.1.1)", () => {
    expect(named("CP(C)CC[Si](C)(C)O")).toMatchObject({ name: "[2-(dimethylphosphanyl)ethyl]di(methyl)silanol" });
  });

  it("gives no name to a siloxane's OH or N, to silicic acid's esters or to a halide, whose parents are others", () => {
    for (const smiles of ["C[Si](C)(O)O[Si](C)(C)C", "C[Si](C)(NC)O[Si](C)(C)C", "CO[Si](OC)(OC)O", "C[Si](C)(Cl)O"]) expect(named(smiles)).toHaveProperty("none");
  });

  it("reads the silicon atom as place 1 beside the places of a suffix", () => {
    for (const [name, smiles] of [["1,1,1-trimethylsilanamine", "C[Si](C)(C)N"], ["1-methyl-N,N'-disilylsilanediamine", "C[SiH](N[SiH3])N[SiH3]"]]) {
      const read = readName(name);
      expect("readings" in read && read.readings[0].identity).toBe(identity(smilesInput(smiles)!).text);
    }
  });

  it("has the amine's ending on germanium, tin and lead too, and does not say that name is preferred (P-68.2.5)", () => {
    for (const [smiles, name] of [["C[GeH2]N", "1-methylgermanamine"], ["C[Sn](C)(C)N", "1,1,1-trimethylstannanamine"], ["C[Pb](C)(C)N", "1,1,1-trimethylplumbanamine"]]) expect(named(smiles)).toEqual({ name, preferred: false });
  });
});
