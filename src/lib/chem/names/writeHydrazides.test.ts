import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const written = (smiles: string) => writeName(fromSmiles(smiles) as never);

/** Names put together by hand from the 2013 rules. */
describe("names built on hydrazides, amidines, guanidine and carbamic acid", () => {
  it.each([
    // (false: not said to be the preferred name, which it may be)
    // (P-66.3.1.1, P-66.3.1.2.1, P-66.3.3.1)
    ["CCCCC(=O)NN", "pentanehydrazide", true],
    ["CC(=O)N(C)N", "N-methylacetohydrazide", false],
    ["CC(=O)NN(C)C", "N',N'-dimethylacetohydrazide", false],
    ["NNC(=O)C1CCCCC1", "cyclohexanecarbohydrazide", true],
    ["CCC(=O)NN=Cc1ccccn1", "N'-[(pyridin-2-yl)methylidene]propanehydrazide", false],
    // (the senior of two hydrazides is not looked for: P-66.3.3.3)
    ["CC(=O)NNC(C)=O", "N'-acetylacetohydrazide", false],
    // (P-66.4.1.1, P-66.4.1.4.1)
    ["CCCCCC(=N)N", "hexanimidamide", true],
    ["CCN=C(NC)C1CCCCC1", "N'-ethyl-N-methylcyclohexanecarboximidamide", false],
    ["CCN=C(N)C1CCCCC1", "N'-ethylcyclohexanecarboximidamide", false],
    // (P-66.4.1.2.1)
    ["CNC(=N)NC", "N,N'-dimethylguanidine", false],
    ["CNC(=N)N(C)C", "N,N,N'-trimethylguanidine", false],
    ["CN=C(N)N", "N''-methylguanidine", false],
    // (urea before guanidine, and guanidine before a hydrazide: P-66.4.1.2.1.3, P-41)
    ["CNC(=O)NC(=N)N", "N-carbamimidoyl-N'-methylurea", true],
    ["NC(=N)NCCCC(=O)NN", "N-(4-hydrazinyl-4-oxobutyl)guanidine", false],
    // (two guanidines on one N, P-66.4.1.2.2, and an N with two of O and S on it, P-67.1.1.1, are of acids whose names are not built)
    ["CCNC(=N)NC(=N)NC(=N)N", "N-(N-carbamimidoylcarbamimidoyl)-N'-ethylguanidine", false],
    ["CCN(O)O", "N,N-dihydroxyethanamine", false],
    ["CCN(S)OC", "N-methoxy-N-sulfanylethanamine", false],
    // (P-65.2.1.1, P-65.6.3.2.1)
    ["CCOC(N)=O", "ethyl carbamate", true],
    ["CCOC(=O)NCCN", "ethyl (2-aminoethyl)carbamate", true],
    ["COC(=O)N(C)CC", "methyl ethyl(methyl)carbamate", true],
    ["OC(=O)N1CCCC1", "pyrrolidine-1-carboxylic acid", true],
  ] as const)("%s is %s", (smiles, name, preferred) => {
    expect(written(smiles)).toMatchObject({ name, preferred });
  });
  // (N is the nitrogen beside the C=O, P-66.3.3.1, though its name without the prime is offered for both)
  it("a second acyl group beside the C=O has the letter N, and on the outer nitrogen N'", () => {
    expect(written("NN(C(C)=O)C(=O)c1ccccc1")).toMatchObject({ name: "N-acetylbenzohydrazide", preferred: false });
    expect(written("CC(=O)NNC(=O)c1ccccc1")).toMatchObject({ name: "N'-acetylbenzohydrazide", preferred: false });
  });
  it("does not take an acyl group on a ring's N for a carbamoyl", () => {
    expect(written("OC(=O)c1ccc(cc1)C(=O)N1CCC1")).toMatchObject({ name: "4-[(azetidin-1-yl)carbonyl]benzoic acid", preferred: false });
  });
});
