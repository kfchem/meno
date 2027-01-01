/** Names of compounds built on a row of nitrogen, silicon or another element of their kind, of azides and of peroxides. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

const written = (smiles: string) => writeName(smilesInput(smiles));

describe("names written of rows of like atoms", () => {
  it.each([
    // (P-68.3.1.3.1, P-68.3.1.3.2: no place is said, each nitrogen has one)
    ["CCN=NCC", "diethyldiazene"],
    ["N=Nc1ccccc1", "phenyldiazene"],
    ["Cc1ccccc1N=Nc1ccc(Cl)cc1", "(4-chlorophenyl)(2-methylphenyl)diazene"],
    ["C=CN=NCC", "ethenyl(ethyl)diazene"],
    ["CC/N=N/c1ccccc1", "(E)-ethyl(phenyl)diazene"],
    ["c1ccccc1/N=N\\c1ccccc1", "(Z)-diphenyldiazene"],
    // (P-68.3.1.4.1, P-68.3.1.4.2)
    ["CCNNN", "1-ethyltriazane"],
    ["CNNNNC", "1,4-dimethyltetraazane"],
    ["CCN(C)N=Nc1ccccc1", "3-ethyl-3-methyl-1-phenyltriaz-1-ene"],
    ["CNN=NC", "1,3-dimethyltriaz-1-ene"],
    // (P-21.2.2, P-68.2.1.1)
    ["C[SiH2][SiH2]CC", "1-ethyl-2-methyldisilane"],
    ["C[Si](C)(C)[Si](C)(C)C", "hexamethyldisilane"],
    ["C[SiH2][SiH](C)[SiH3]", "1,2-dimethyltrisilane"],
    ["CC[Sn](CC)(CC)[Sn](CC)(CC)CC", "hexaethyldistannane"],
    ["CP(C)P(C)C", "tetramethyldiphosphane"],
    // (P-61.7: a group alone)
    ["CCN=[N+]=[N-]", "azidoethane"],
    ["[N-]=[N+]=NCCc1ccc(Cl)cc1", "1-(2-azidoethyl)-4-chlorobenzene"],
    ["[N-]=[N+]=NCc1ccccc1", "(azidomethyl)benzene"],
    // (P-63.3.1)
    ["CCOOCC", "(ethylperoxy)ethane"],
    ["CCOOc1ccccc1", "(ethylperoxy)benzene"],
    ["CCOOCC(=O)O", "(ethylperoxy)acetic acid"],
    // (P-68.3.3)
    ["CC[AsH2]", "ethylarsane"],
    ["C[Sb](C)C", "trimethylstibane"],
    ["CC[Pb](CC)(CC)CC", "tetraethylplumbane"],
    ["CC(C)SSC", "2-(methyldisulfanyl)propane"],
  ])("%s is %s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));

  it.each([
    // (two rings alike: a multiplied name, P-63.3.1 (3); a halide of an arsinous acid, P-67.1.2.5; a ketone, P-64.1.2.1; two places for the parent, P-51.3)
    ["c1ccccc1OOc1ccccc1", "(phenylperoxy)benzene"],
    ["CC[As](C)Cl", "chloro(ethyl)(methyl)arsane"],
    ["CN=NCCCN=NC", "methyl[3-(methyldiazenyl)propyl]diazene"],
    ["C[SiH2]CC[SiH2][SiH3]", "[2-(methylsilyl)ethyl]disilane"],
    ["CCC(=O)P(C)P(C)C", null],
  ])("%s is not said to be preferred", (smiles, name) => {
    const w = written(smiles);
    expect("name" in w && w.preferred).toBe(false);
    if (name) expect(w).toHaveProperty("name", name);
  });

  it("gives a hydrazine its own word", () => {
    expect(written("CNNC")).toEqual({ name: "1,2-dimethylhydrazine", preferred: true });
  });

  it("gives no such name where a nitroso group or an oxide is in the row", () => {
    for (const smiles of ["CN(C)N(C)N=O", "CN=[N+]([O-])C", "CN(C)N=O"]) expect(written(smiles)).toHaveProperty("none");
  });
});
