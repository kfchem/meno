import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

/** The name written, which is read back to the same compound. */
function written(smiles: string): string {
  const input = smilesInput(smiles)!;
  const made = writeName(input);
  if (!("name" in made)) return made.none;
  const back = readName(made.name)!;
  expect("readings" in back && back.readings.map((r) => r.identity)).toEqual([identity(input).text]);
  return made.name;
}

describe("the two nitrogens of carbamimidoyl, N with its hydrogens and N' with the double bond (P-66.4.1.3.1)", () => {
  it.each([
    ["CNC(=N)c1ccc(cc1)C(=O)O", "4-(N-methylcarbamimidoyl)benzoic acid"],
    ["CN(C)C(=N)c1ccc(cc1)C(=O)O", "4-(N,N-dimethylcarbamimidoyl)benzoic acid"],
    ["CCCN=C(N(C)C)c1ccc(cc1)C(=O)O", "4-(N,N-dimethyl-N'-propylcarbamimidoyl)benzoic acid"],
    ["CNC(=N)NCCCCC(=O)O", "5-[(N-methylcarbamimidoyl)amino]pentanoic acid"],
    ["CN=C(N)NCCCCC(=O)O", "5-[(N'-methylcarbamimidoyl)amino]pentanoic acid"],
    ["CNC(=NC)NCCCCC(=O)O", "5-[(N,N'-dimethylcarbamimidoyl)amino]pentanoic acid"],
    ["OC(=O)CCCCNC(=N)N[N+](=O)[O-]", "5-[(N-nitrocarbamimidoyl)amino]pentanoic acid"],
  ])("%s is %s", (smiles, name) => expect(written(smiles)).toBe(name));

  // (every hydrogen of both the same group: P-14.3.4.5)
  it("leaves the places out where all are alike", () => {
    expect(written("CN=C(N(C)C)c1ccc(cc1)C(=O)O")).toBe("4-(trimethylcarbamimidoyl)benzoic acid");
  });

  it("is not read where the place could be either", () => {
    const back = readName("4-(methylcarbamimidoyl)benzoic acid")!;
    expect("readings" in back && back.readings.length).toBe(2);
  });
});

describe("amidines and hydrazides below another class", () => {
  it.each([
    // (at the end of a chain amino and imino, P-66.4.1.3.2; hydrazinyl and oxo, P-66.3.2.2)
    ["CNC(=N)CCCCC(=O)O", "6-imino-6-(methylamino)hexanoic acid"],
    ["NNC(=O)CCC(=O)O", "4-hydrazinyl-4-oxobutanoic acid"],
    ["NNC(=O)CCCC(=O)Nc1ccccc1", "5-hydrazinyl-5-oxo-N-phenylpentanamide"],
    // (the acyl group on hydrazinyl, P-66.3.2.3 (2); on hydrazinylidene)
    ["CC(=O)NNCCCC(=O)O", "4-(2-acetylhydrazin-1-yl)butanoic acid"],
    ["CC(=O)NN=C(C)CC(=O)O", "3-(acetylhydrazinylidene)butanoic acid"],
  ])("%s is %s", (smiles, name) => expect(written(smiles)).toBe(name));

  // (preferred: P-66.4.1.3.1, P-66.4.1.3.2, P-66.4.1.2.1.3; not where the rule has another word, "acetohydrazido", "ethanimidamido", P-66.3.2.3, P-66.4.1.3.5)
  it.each([
    ["NC(=N)c1ccc(cc1)C(=O)O", "4-carbamimidoylbenzoic acid", true],
    ["NC(=N)CCCCC(=O)O", "6-amino-6-iminohexanoic acid", true],
    ["NC(=N)NCCCCC(=O)O", "5-(carbamimidoylamino)pentanoic acid", true],
    ["CC(=N)NCCCCC(=O)O", "5-[(1-iminoethyl)amino]pentanoic acid", false],
    ["CC(=O)NNCCCC(=O)O", "4-(2-acetylhydrazin-1-yl)butanoic acid", false],
  ])("%s: %s, preferred %s", (smiles, name, preferred) => expect(writeName(smilesInput(smiles)!)).toEqual({ name, preferred }));
});
