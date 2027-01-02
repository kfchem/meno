import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

/** Hydroxylamines with an acyl group on O, thioanhydrides, and OH and SH on Si, Ge, Sn and Pb: each name worked out by the rule at its left. */
const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  // (the preferred name is a ketone's, "(aminooxy)(phenyl)methanone", and is not written)
  ["P-68.3.1.1.1.2", "NOC(=O)c1ccc(Cl)cc1", "O-(4-chlorobenzoyl)hydroxylamine", false],
  ["P-68.3.1.1.1.2", "NOC(=O)CC", "O-propanoylhydroxylamine", false],
  ["P-68.3.1.1.1.2", "NOS(=O)CC", "O-(ethanesulfinyl)hydroxylamine", false],
  ["P-68.3.1.1.1.2", "NOS(=O)(=O)CC", "O-(ethanesulfonyl)hydroxylamine", false],
  ["P-65.7.3", "CCC(=O)SC(=O)CC", "propanoic thioanhydride", true],
  ["P-65.7.3", "CC(=O)SC(=O)c1ccccc1", "acetic benzoic thioanhydride", true],
  ["P-68.2.5", "CC[Ge](CC)(CC)O", "triethylgermanol", false],
  ["P-68.2.5", "CCC[Sn](CCC)(CCC)S", "tripropylstannanethiol", false],
  ["P-68.2.5", "CC[Sn](CC)(O)O", "diethylstannanediol", false],
  ["P-68.2.5", "CC[Si](CC)(CC)S", "triethylsilanethiol", false],
];

describe("names written of acyl groups on hydroxylamine and sulfur, and of OH and SH beside carbon", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
    expect("readings" in readName(name)).toBe(true);
  });
  it("leaves the hydroxylamine a group beside an acid, and the SH one beside a carbon's", () => {
    for (const smiles of ["OC(=O)CCC(=O)ON", "NOS(=O)(=O)CCC(=O)O"]) expect(JSON.stringify(writeName(smilesInput(smiles)))).not.toContain("hydroxylamine\"");
    expect(writeName(smilesInput("OC(=O)C[Sn](C)(C)S"))).toMatchObject({ name: "[dimethyl(sulfanyl)stannyl]acetic acid" });
  });
});
