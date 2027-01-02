import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;

// (an ester has its group as a word of its own, P-65.6.3.2.1)
describe("an ester's name whose space is left out", () => {
  it.each([
    ["methylbenzoate", ["COC(=O)c1ccccc1"]],
    ["ethylacetate", ["CCOC(C)=O", "CCCC(=O)[O-]"]],
    ["butylbutyrate", ["CCCCOC(=O)CCC"]],
    ["benzylnicotinate", ["O=C(OCc1ccccc1)c1cccnc1"]],
    ["methylcarbamate", ["COC(N)=O", "CNC(=O)[O-]"]],
    ["ethylcyanoacetate", ["CCOC(=O)CC#N", "CCC(C#N)C(=O)[O-]"]],
    ["ethylphenylacetate", ["CCOC(=O)Cc1ccccc1"]],
    ["vinylacetate", ["C=COC(C)=O", "C=CCC(=O)[O-]"]],
    // a group with places of its own
    ["2-chloroethylbenzoate", ["O=C(OCCCl)c1ccccc1"]],
    ["4-nitrobenzylacetate", ["CC(=O)OCc1ccc([N+](=O)[O-])cc1", "O=C([O-])CCc1ccc([N+](=O)[O-])cc1"]],
    // the group whole on the chain, and a methyl of it there, which is not what the name says
    ["3-methylbenzylsuccinate", ["O=C([O-])CC(Cc1cccc(C)c1)C(=O)[O-]", "O=C([O-])CCC(=O)OCc1cccc(C)c1"]],
    ["(carbamoylamino)methylcarbamate", ["NC(=O)NCOC(N)=O", "NC(=O)NCNC(=O)[O-]"]],
    // a number right after a bracket, and letters or words for the whole before the group
    ["(Z)-[2-methylcyclohexyl]2-methylbut-2-enoate", ["C/C=C(/C)C(=O)OC1CCCCC1C"]],
    // a bracket, and a hyphen, for the space
    ["(2-chloroethyl)benzoate", ["O=C(OCCCl)c1ccccc1"]],
    ["propyl-3-hydroxybenzoate", ["CCCOC(=O)c1cccc(O)c1"]],
    ["propyl-p-nitrobenzoate", ["CCCOC(=O)c1ccc([N+](=O)[O-])cc1"]],
    ["ethyl-N-phenylcarbamate", ["CCOC(=O)Nc1ccccc1", "CCN(c1ccccc1)C(=O)[O-]"]],
    ["ethyl-2,5-dimethyl-1H-pyrrole-3-carboxylate", ["CCOC(=O)c1cc(C)[nH]c1C"]],
    ["phenyl-acetate", ["CC(=O)Oc1ccccc1", "O=C([O-])Cc1ccccc1"]],
    ["(S)-methylmandelate", ["COC(=O)[C@@H](O)c1ccccc1"]],
    // as many groups as the acid has places
    ["diethylphthalate", ["CCOC(=O)c1ccccc1C(=O)OCC"]],
    ["bis(2-methoxyethyl)phthalate", ["COCCOC(=O)c1ccccc1C(=O)OCCOC"]],
    ["dimethylmalonate", ["COC(=O)CC(=O)OC", "CC(C)(C(=O)[O-])C(=O)[O-]"]],
    ["benzylbutylphthalate", ["CCCCOC(=O)c1ccccc1C(=O)OCc1ccccc1"]],
    ["triethylcitrate", ["CCOC(=O)CC(O)(CC(=O)OCC)C(=O)OCC"]],
    ["methylphthalate", ["COC(=O)c1ccccc1C(=O)[O-]"]],
    ["trimethylphosphate", ["COP(=O)(OC)OC"]],
    // an aryl group on an acid whose group is on a ring
    ["phenylnicotinate", ["O=C(Oc1ccccc1)c1cccnc1"]],
  ])("%s is the ester first", (name, all) => {
    expect(read(name)).toEqual(all.map(of));
  });

  it.each([
    ["ethylmalonate", ["CCC(C(=O)[O-])C(=O)[O-]", "CCOC(=O)CC(=O)[O-]"]],
    ["butylsuccinate", ["CCCCC(CC(=O)[O-])C(=O)[O-]", "CCCCOC(=O)CCC(=O)[O-]"]],
    // (the brackets are the group's on the acid, P-16.5.1)
    ["(2-oxocyclopentyl)acetate", ["O=C1CCCC1CC(=O)[O-]", "CC(=O)OC1CCCC1=O"]],
    ["(2-hydroxyethyl)acetate", ["OCCCC(=O)[O-]", "CC(=O)OCCO"]],
  ])("%s is the acid's anion first, as it has one place for the group, and the ester after it", (name, all) => {
    expect(read(name)).toEqual(all.map(of));
  });

  it.each([
    ["2-ethylbutanoate", "CCC(CC)C(=O)[O-]"],
    ["4-methylbenzoate", "Cc1ccc(C(=O)[O-])cc1"],
    // (the acid's own atom has the group)
    ["phenylphosphinate", "O=P([O-])c1ccccc1"],
    ["diphenylphosphinate", "O=P([O-])(c1ccccc1)c1ccccc1"],
    ["diethylcarbamodithioate", "CCN(CC)C(=S)[S-]"],
    ["4-tert-butylbenzoate", "CC(C)(C)c1ccc(C(=O)[O-])cc1"],
    ["2,2-dimethylsuccinate", "CC(C)(CC(=O)[O-])C(=O)[O-]"],
    ["2-propylpentanoate", "CCCC(CCC)C(=O)[O-]"],
    ["2-hydroxy-6-pentylbenzoate", "CCCCCc1cccc(O)c1C(=O)[O-]"],
    ["2-propyl-4-hydroxybenzoate", "CCCc1cc(O)ccc1C(=O)[O-]"],
    ["N-methylglycinate", "CNCC(=O)[O-]"],
    ["phenylacetate", "O=C([O-])Cc1ccccc1"],
    ["(4-chlorophenyl)acetate", "O=C([O-])Cc1ccc(Cl)cc1"],
    ["3-(4-chlorophenyl)propanoate", "O=C([O-])CCc1ccc(Cl)cc1"],
    ["trimethylacetate", "CC(C)(C)C(=O)[O-]"],
  ])("%s stays the anion alone", (name, smiles) => {
    expect(read(name)).toEqual([of(smiles)]);
  });

  it.each([
    ["aminobenzoate", "Nc1ccccc1C(=O)[O-]", 3],
    ["methylaminoacetate", "CNCC(=O)[O-]", 2],
    ["dodecylbenzenesulfonate", "CCCCCCCCCCCCc1ccccc1S(=O)(=O)[O-]", 3],
  ])("%s stays an anion, at each place", (name, smiles, n) => {
    expect(read(name)).toContain(of(smiles));
    expect(read(name)).toHaveLength(n);
  });
});

// P-91.2.1.1, P-93.1.3: "rel-" and "rac-" are said of the whole, whatever word comes first
describe("rel- and rac- before an ester's name whose space is left out", () => {
  const smiles = (name: string) => {
    const r = readName(name);
    return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.smiles);
  };
  it.each([["rel-(Z)-[(1S,2S)-2-ethenylcyclohexyl]2-methylbut-2-enoate", "o1"], ["rac-[(1S,2S)-2-ethenylcyclohexyl]2-methylbutanoate", "&1"]])("%s", (name, mark) => {
    const all = smiles(name);
    expect(all).toHaveLength(1);
    expect(all[0]).toContain(`|${mark}:`);
    expect(all[0]).not.toContain("[O-]");
  });
});

describe("a number right after a group, with no hyphen", () => {
  it.each([["methyl4-hydroxybenzoate", "COC(=O)c1ccc(O)cc1"], ["ethyl2-chloroacetate", "CCOC(=O)CCl"], ["ethyl3-oxobutanoate", "CCOC(=O)CC(C)=O"]])("%s has lost the space of an ester: that one compound", (name, smiles) => {
    expect(read(name)).toEqual([of(smiles)]);
  });
  it("2-methyl3-hydroxybenzoate has places of its own before the group: the acid's anion", () => expect(read("2-methyl3-hydroxybenzoate")[0]).toBe(of("Cc1c(O)cccc1C(=O)[O-]")));
});
