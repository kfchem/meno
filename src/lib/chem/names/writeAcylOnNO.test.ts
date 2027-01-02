/**
 * Acyl and sulfonyl groups on the oxygen of N-O. On the N of a ring they make an ester; on any other N the compound is a pseudoketone by the
 * preferred name (P-65.6.3.4.1). Alone it has the names for general use, on hydroxylamine or on an oxime; beside a senior class it is a group;
 * and beside a ketone, an alcohol, an amine or another such group it is named as the ketone it is (P-41, P-64.7.1, P-64.7.2).
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const named = (smiles: string) => writeName(smilesInput(smiles)!);
const readsAs = (name: string) => { const read = readName(name); return "readings" in read ? read.readings[0].identity : null; };
const ROWS: [string, string, boolean, string][] = [
  ["CC(=O)ON(C)C", "O-acetyl-N,N-dimethylhydroxylamine", false, "P-65.6.3.4.1"],
  ["CNOC(=O)CC", "N-methyl-O-propanoylhydroxylamine", false, "P-65.6.3.4.1"],
  ["CS(=O)(=O)ONC", "O-(methanesulfonyl)-N-methylhydroxylamine", false, "P-68.3.1.1.1.2"],
  // (with any other group on the O an amine)
  ["CCON(C)C", "N-ethoxy-N-methylmethanamine", true, "P-68.3.1.1.1.3"],
  ["CC(C)=NOC(C)=O", "propan-2-one O-acetyloxime", false, "P-68.3.1.1.2"],
  ["CC(C)=NOS(C)(=O)=O", "propan-2-one O-(methanesulfonyl)oxime", false, "P-68.3.1.1.2"],
  ["CC/C=N/OC(C)=O", "(E)-propanal O-acetyloxime", false, "P-68.3.1.1.2"],
  ["CC/C=N\\OC(C)=O", "(Z)-propanal O-acetyloxime", false, "P-68.3.1.1.2"],
  ["CC(=O)NOC(=O)CC", "N-(propanoyloxy)acetamide", false, "P-41"],
  ["COC(=O)NOC(C)=O", "methyl (acetyloxy)carbamate", false, "P-41"],
  ["CC(=O)NOS(C)(=O)=O", "N-[(methanesulfonyl)oxy]acetamide", false, "P-41"],
  ["CC(=O)ON=C(C)CC(=O)O", "3-[(acetyloxy)imino]butanoic acid", false, "P-41"],
  // (a ketone beside it is of the same class: the longer chain, or the ring, P-44.2, P-44.3)
  ["CC(=NOC(C)=O)C(C)=O", "3-[(acetyloxy)imino]butan-2-one", false, "P-64.7.2"],
  ["CC(=O)O/N=C(\\C)C(C)=O", "(3E)-3-[(acetyloxy)imino]butan-2-one", false, "P-64.7.2"],
  ["CC(=O)ON=C1CCC(=O)CC1", "4-[(acetyloxy)imino]cyclohexan-1-one", false, "P-64.7.2"],
  ["CN(C)OC(=O)CCC(C)=O", "1-[(dimethylamino)oxy]pentane-1,4-dione", false, "P-64.7.2"],
  ["CC(=O)ONCC(C)=O", "1-[(acetyloxy)amino]propan-2-one", false, "P-64.7.2"],
  // (an alcohol and an amine are junior to it)
  ["CC(=O)ON(C)CCO", "1-{[(2-hydroxyethyl)(methyl)amino]oxy}ethan-1-one", false, "P-64.7.1"],
  ["CN(C)OC(=O)CCO", "1-[(dimethylamino)oxy]-3-hydroxypropan-1-one", false, "P-64.7.1"],
  ["CN(C)OC(=O)c1ccc(N)cc1", "(4-aminophenyl)[(dimethylamino)oxy]methanone", false, "P-64.7.1"],
  ["CC(=O)ON(C)OC(C)=O", "1-{[(acetyloxy)(methyl)amino]oxy}ethan-1-one", false, "P-65.6.3.4.1"],
  // (two oximes)
  ["CC(C)=NOC(=O)CCC(=O)ON=C(C)C", "1,4-bis{[(propan-2-ylidene)amino]oxy}butane-1,4-dione", false, "P-65.6.3.4.1"],
  ["CC(=NOC(C)=O)C(C)=NOC(C)=O", "butane-2,3-dione bis(O-acetyloxime)", false, "P-68.3.1.1.2"],
  ["CC(=NOS(C)(=O)=O)CC(C)=NOS(C)(=O)=O", "pentane-2,4-dione bis[O-(methanesulfonyl)oxime]", false, "P-68.3.1.1.2"],
  ["CC(=NOC(C)=O)C(=O)C(C)=NOC(C)=O", "2,4-bis[(acetyloxy)imino]pentan-3-one", false, "P-64.7.2"],
  ["CC(=NOC(C)=O)C(C)=NOC(=O)CC", "1-[({3-[(acetyloxy)imino]butan-2-ylidene}amino)oxy]propan-1-one", false, "P-65.6.3.4.1"],
  ["CS(=O)(=O)ON1C(=O)CCC1=O", "2,5-dioxopyrrolidin-1-yl methanesulfonate", true, "P-65.6.3.4.1"],
];

describe("acyl groups on the oxygen of N-O", () => {
  it.each(ROWS)("%s is %s (preferred: %s, %s)", (smiles, name, preferred) => {
    expect(named(smiles)).toMatchObject({ name, preferred });
    expect(readsAs(name)).toBe(identity(smilesInput(smiles)!).text);
  });

  it("is no ester of an amino acid, as it is none of another acid", () => {
    // ("not azanyl benzoate", P-68.3.1.1.1.2; on an N of a ring it is one, P-65.6.3.4.1)
    const names = (smiles: string) => { const made = writeNames(smilesInput(smiles)!); return JSON.stringify(made); };
    expect(names("NOC(=O)CCN")).toContain("3-amino-1-(aminooxy)propan-1-one");
    for (const smiles of ["NOC(=O)CCN", "CC(C)=NOC(=O)[C@@H](N)C"]) expect(names(smiles)).not.toMatch(/alaninate/);
    expect(names("N[C@@H](C)C(=O)ON1C(=O)CCC1=O")).toContain("2,5-dioxopyrrolidin-1-yl L-alaninate");
  });

  it.each([
    ["butane-2,3-dione dioxime", "CC(=NO)C(C)=NO", "P-68.3.1.1.2"],
    ["pentane-2,4-dione bis(O-phenyloxime)", "CC(=NOc1ccccc1)CC(C)=NOc1ccccc1", "P-68.3.1.1.2"],
    ["propan-2-one O,O'-ethanedioyldioxime", "CC(C)=NOC(=O)C(=O)ON=C(C)C", "P-68.3.1.1.1.2"],
    ["di(propan-2-one) O,O'-[(2R)-2-methylbutanedioyl]dioxime", "CC(C)=NOC(=O)C[C@@H](C)C(=O)ON=C(C)C", "P-68.3.1.1.1.2"],
    ["benzaldehyde O,O'-(benzene-1,4-dicarbonyl)dioxime", "c1ccccc1C=NOC(=O)c1ccc(cc1)C(=O)ON=Cc1ccccc1", "P-68.3.1.1.1.2"],
    ["propan-2-one O,O'-(ethane-1,2-diyl)dioxime", "CC(C)=NOCCON=C(C)C", "P-68.3.1.1.1.2"],
  ])("reads %s", (name, smiles) => {
    expect(readsAs(name)).toBe(identity(smilesInput(smiles)!).text);
  });

  it("reads no two oximes where there are not two places for them", () => {
    for (const name of ["pentane-2,3,4-trione dioxime", "propan-2-one dioxime", "propan-2-one bis(O-acetyloxime)", "pentane-2,4-dione O,O'-ethanedioyldioxime"]) expect(readsAs(name)).toBeNull();
  });

  it("reads the letter of an oxime's double bond with a group on its oxygen", () => {
    expect(readsAs("(E)-butanal O-methyloxime")).toBe(identity(smilesInput("CCC/C=N/OC")!).text);
    expect(readsAs("(Z)-butanal O-methyloxime")).toBe(identity(smilesInput("CCC/C=N\\OC")!).text);
  });
});
