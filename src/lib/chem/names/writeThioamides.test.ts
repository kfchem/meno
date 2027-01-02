import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const written = (smiles: string) => writeName(fromSmiles(smiles) as never);

/** Names put together by hand from the 2013 rules. */
describe("names of thioamides, thioureas and thiones beside a ring's nitrogen", () => {
  it.each([
    // (P-66.1.4.1.1)
    ["CCCCC(N)=S", "pentanethioamide"],
    ["NC(=S)CCC(N)=S", "butanedithioamide"],
    ["NC(=S)c1ccncc1", "pyridine-4-carbothioamide"],
    // (P-66.1.4.2, and on the N of a ring as P-66.1.1.3.1.1 has it)
    ["CNC(=S)CCC", "N-methylbutanethioamide"],
    ["CCNC(=S)N1CCOCC1", "N-ethylmorpholine-4-carbothioamide"],
    // (P-66.1.6.1.3.1)
    ["CCC(C)NC(N)=S", "N-(butan-2-yl)thiourea"],
    ["CCNC(=S)NC", "N-ethyl-N'-methylthiourea"],
    // (P-66.1.4.4, P-66.1.6.1.3.3)
    ["NC(=S)NCCC(=O)O", "3-(carbamothioylamino)propanoic acid"],
    ["NC(=S)CC(=O)O", "3-amino-3-sulfanylidenepropanoic acid"],
    ["CC(=O)NC(=S)NC", "N-(methylcarbamothioyl)acetamide"],
    // (P-66.1.4.3, and in the ring P-64.6.1)
    ["CC(=S)N1CCCC1", "1-(pyrrolidin-1-yl)ethane-1-thione"],
    ["S=C1NCCN1", "imidazolidine-2-thione"],
    ["O=C1CSC(=S)N1", "2-sulfanylidene-1,3-thiazolidin-4-one"],
  ])("%s is %s", (smiles, name) => {
    expect(written(smiles)).toMatchObject({ name });
  });

  it.each([
    // (hydrazinecarboxamide is the preferred name of semicarbazide, and so for its kin: P-68.3.1.2.4)
    ["NNC(N)=S", "hydrazinecarbothioamide", true],
    ["CC(C)=NNC(N)=S", "2-(propan-2-ylidene)hydrazine-1-carbothioamide", true],
    ["NNC(=O)Nc1ccccc1", "N-phenylhydrazinecarboxamide", true],
    ["CN(N)C(=S)N(C)C", "N,N,1-trimethylhydrazine-1-carbothioamide", true],
  ])("names a semicarbazide on hydrazine: %s is %s", (smiles, name, preferred) => expect(written(smiles)).toEqual({ name, preferred }));
});
