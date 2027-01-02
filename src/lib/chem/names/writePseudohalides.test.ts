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
];

describe("names written of acyl pseudohalides and their kin", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
    expect("readings" in readName(name)).toBe(true);
  });
  it("gives no such name beside a group senior to it, and says an ester of its carbonic acid is not the preferred one", () => {
    for (const smiles of ["OC(=O)CCC(=O)N=[N+]=[N-]", "COC(=O)CCC(=O)N=C=O"]) expect(JSON.stringify(writeName(smilesInput(smiles)))).not.toMatch(/ (azide|isocyanate)"/);
    expect(writeName(smilesInput("CCOC(=O)N=C=S"))).not.toMatchObject({ preferred: true });
  });
});
