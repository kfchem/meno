import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

/** Acyl groups with a pseudohalogen, and the kin left beside them: each name worked out by the rule at its left. */
const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-65.5.2.1", "[N-]=[N+]=NC(=O)c1ccc(F)cc1", "4-fluorobenzoyl azide", true],
  ["P-65.5.2.1", "CCC(=O)N=C=O", "propanoyl isocyanate", true],
  ["P-65.5.2.1", "O=C(N=C=S)C1CCCC1", "cyclopentanecarbonyl isothiocyanate", true],
  ["P-65.5.2.1", "CC(C)C(=O)C#N", "2-methylpropanoyl cyanide", true],
  ["P-65.5.2.1", "CCS(=O)(=O)N=[N+]=[N-]", "ethanesulfonyl azide", true],
  ["P-65.5.2.1", "Clc1ccc(cc1)S(=O)(=O)N=C=O", "4-chlorobenzene-1-sulfonyl isocyanate", true],
  ["P-65.5.2.1", "CS(=O)N=[N+]=[N-]", "methanesulfinyl azide", true],
  ["P-65.5.2.1", "CC[C@H](C)C(=O)N=[N+]=[N-]", "(2S)-2-methylbutanoyl azide", true],
  // (before an amide, a nitrile and a ketone: P-41)
  ["P-41", "NC(=O)c1ccc(cc1)C(=O)N=[N+]=[N-]", "4-carbamoylbenzoyl azide", true],
  ["P-41", "CC(=O)CCC(=O)N=[N+]=[N-]", "4-oxopentanoyl azide", true],
  // (two on one acid: alike, or two halogens or two pseudohalogens that differ, by the alphabet)
  ["P-65.5.2.1", "[N-]=[N+]=NC(=O)CCCC(=O)N=[N+]=[N-]", "pentanedioyl diazide", true],
  ["P-65.5.2.1", "S=C=NC(=O)c1cccc(c1)C(=O)N=C=S", "benzene-1,3-dicarbonyl diisothiocyanate", true],
  ["P-65.5.2.1", "N#CC(=O)CCCC(=O)N=C=O", "pentanedioyl cyanide isocyanate", true],
  ["P-65.5.2.1", "[C-]#[N+]C(=O)CC(=O)N=[N+]=[N-]", "propanedioyl azide isocyanide", true],
  ["P-65.5.1", "FC(=O)CCCC(=O)Br", "pentanedioyl bromide fluoride", true],
  ["P-65.5.1", "ClS(=O)(=O)CCS(=O)(=O)F", "ethane-1,2-disulfonyl chloride fluoride", true],
  ["P-65.5.1", "ClC(=O)[C@H](CC)[C@@H](CC)C(=O)F", "(2R,3R)-2,3-diethylbutanedioyl chloride fluoride", true],
];

describe("names written of acyl pseudohalides and their kin", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
    expect("readings" in readName(name)).toBe(true);
  });
  it("gives no such name beside a group senior to it, and says an ester of its carbonic acid is not the preferred one", () => {
    for (const smiles of ["OC(=O)CCC(=O)N=[N+]=[N-]", "COC(=O)CCC(=O)N=C=O", "CC(=O)OC(=O)CCC(=O)N=[N+]=[N-]", "ClS(=O)(=O)c1ccc(cc1)C(=O)N=[N+]=[N-]", "OP(=O)(O)CCC(=O)N=[N+]=[N-]", "OB(O)CCC(=O)N=[N+]=[N-]"]) expect(JSON.stringify(writeName(smilesInput(smiles)))).not.toMatch(/ (azide|isocyanate)"/);
    expect(writeName(smilesInput("CCOC(=O)N=C=S"))).not.toMatchObject({ preferred: true });
  });
  it("gives no name of two halides where the acid's two groups are not alike, and none of a halogen and a pseudohalogen", () => {
    for (const smiles of ["ClC(=O)CC(CC)C(=O)Br", "N#CC(=O)CC(CC)C(=O)N=C=O", "ClC(=O)[C@H](CC)[C@H](CC)C(=O)F", "[N-]=[N+]=NC(=O)CCCC(=O)Cl", "[N-]=[N+]=NC(=O)CCCC(=O)Br", "O=C=NC(=O)CCCC(=O)F"]) expect(writeName(smilesInput(smiles))).not.toHaveProperty("name");
  });
  it("reads two halides in either order, both compounds where the acid's groups are not alike, and no word twice", () => {
    const count = (name: string) => { const r = readName(name); return "readings" in r ? r.readings.length : 0; };
    expect(["succinyl bromide chloride", "succinyl chloride bromide", "ethylbutanedioyl bromide chloride", "butanedioyl azide chloride", "succinyl chloride chloride", "succinyl chloride dibromide"].map(count)).toEqual([1, 1, 2, 1, 0, 0]);
  });
});
