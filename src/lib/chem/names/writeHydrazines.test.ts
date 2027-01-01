/** Hydrazine as a parent, its two nitrogens numbered 1 and 2 (P-68.3.1.2). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

const written = (smiles: string) => writeName(smilesInput(smiles));

describe("names written of hydrazines", () => {
  it.each([
    // (P-68.3.1.2.1)
    ["CNN", "methylhydrazine"],
    ["CN(C)N", "1,1-dimethylhydrazine"],
    ["CNNCC", "1-ethyl-2-methylhydrazine"],
    ["NNc1ccccc1", "phenylhydrazine"],
    ["CN(C)N(C)C", "tetramethylhydrazine"],
    // (hydrazones and azines, P-68.3.1.2.2, P-68.3.1.2.3)
    ["CC(C)=NN(C)C", "1,1-dimethyl-2-(propan-2-ylidene)hydrazine"],
    ["CC(C)=NN=C(C)C", "di(propan-2-ylidene)hydrazine"],
    ["CC(C)=NN=C1CCCCC1", "cyclohexylidene(propan-2-ylidene)hydrazine"],
    // (P-68.3.1.2.4, P-68.3.1.2.5)
    ["NNC(N)=O", "hydrazinecarboxamide"],
    ["CCNC(=O)NN", "N-ethylhydrazinecarboxamide"],
    ["CCNC(=O)N(C)N", "N-ethyl-1-methylhydrazine-1-carboxamide"],
    ["CC(C)=NNC(N)=S", "2-(propan-2-ylidene)hydrazine-1-carbothioamide"],
    ["NC(=O)NNC(N)=O", "hydrazine-1,2-dicarboxamide"],
    ["NNC(N)=N", "hydrazinecarboximidamide"],
  ])("%s is %s", (smiles, name) => expect(written(smiles)).toMatchObject({ name }));

  it("leaves a senior parent its name (P-44.1.2, P-62)", () => {
    expect(written("NNc1ccccn1")).toMatchObject({ name: "2-hydrazinylpyridine" });
    expect(written("NNCCN")).toMatchObject({ name: "2-hydrazinylethan-1-amine" });
  });
  it("gives a nitrosamine no name on hydrazine", () => expect(JSON.stringify(written("CN(C)N=O"))).not.toMatch(/hydrazin/));
});
