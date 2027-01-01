import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(fromSmiles(smiles)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => x.identity);
};
/** The compound meant is the first one given. */
const first = (rows: [string, string][]) => it.each(rows)("%s", (name, smiles) => expect(read(name)[0]).toBe(of(smiles)));
/** ... and the only one. */
const alone = (rows: [string, string][]) => it.each(rows)("%s, alone", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

describe("groups right before phosphonoacetate (P-65.6.3.3.2)", () => {
  first([
    ["tert-butyl diethylphosphonoacetate", "CCOP(=O)(CC(=O)OC(C)(C)C)OCC"],
    ["methyl bis(2,2,2-trifluoroethyl)phosphonoacetate", "COC(=O)CP(=O)(OCC(F)(F)F)OCC(F)(F)F"],
    ["diethylphosphonoacetic acid", "OC(=O)CP(=O)(OCC)OCC"],
    ["ethylphosphonoacetic acid", "OC(=O)CP(=O)(O)OCC"],
  ]);
  // (what is no ester's group, and what stands beside a full number of them, is on carbon)
  alone([
    ["triethyl methylphosphonoacetate", "CCOC(=O)C(C)P(=O)(OCC)OCC"],
    ["triethyl fluorophosphonoacetate", "CCOC(=O)C(F)P(=O)(OCC)OCC"],
    ["trimethyl acetylphosphonoacetate", "COC(=O)C(C(C)=O)P(=O)(OC)OC"],
    ["difluorophosphonoacetic acid", "OC(=O)C(F)(F)P(=O)(O)O"],
    ["triethyl phosphonoacetate", "CCOC(=O)CP(=O)(OCC)OCC"],
  ]);
});

describe("N- before an acyl word and an amide", () => {
  first([
    ["N-phenylbenzoylacetamide", "O=C(CC(=O)c1ccccc1)Nc1ccccc1"],
    ["N-(4-chlorophenyl)benzoylacetamide", "O=C(CC(=O)c1ccccc1)Nc1ccc(Cl)cc1"],
    ["N-methylbenzoylacetamide", "CNC(=O)CC(=O)c1ccccc1"],
    ["N-methylbenzoylglycine", "CN(CC(=O)O)C(=O)c1ccccc1"],
    ["N-chloroacetylacetamide", "CC(=O)NC(=O)CCl"],
  ]);
  alone([["N-benzoylacetamide", "CC(=O)NC(=O)c1ccccc1"]]);
});

describe("what is made of acetylsalicylic acid", () => {
  alone([
    ["sodium acetylsalicylate", "[Na+].CC(=O)Oc1ccccc1C(=O)[O-]"],
    ["methyl acetylsalicylate", "COC(=O)c1ccccc1OC(C)=O"],
    ["acetylsalicyloyl chloride", "ClC(=O)c1ccccc1OC(C)=O"],
    ["acetylsalicylamide", "NC(=O)c1ccccc1OC(C)=O"],
    ["methyl 5-acetylsalicylate", "COC(=O)c1cc(C(C)=O)ccc1O"],
    ["methyl 5-bromoacetylsalicylate", "COC(=O)c1cc(C(=O)CBr)ccc1O"],
  ]);
  // (the bromoacetyl compound is meant, by salicylamide's own word: never the bromine on the kept word)
  it("takes no group on its amide", () => expect(read("5-bromoacetylsalicylamide")).toEqual([of("NC(=O)c1cc(C(=O)CBr)ccc1O")]));
});

describe("chloroformyl is one group (P-65.2.1.5)", () => {
  alone([
    ["chloroformylbenzene", "ClC(=O)c1ccccc1"],
    ["methyl 4-chloroformylbenzoate", "COC(=O)c1ccc(C(=O)Cl)cc1"],
    ["1-chloroformylpiperidine", "ClC(=O)N1CCCCC1"],
    ["ethyl chloroformylacetate", "CCOC(=O)CC(=O)Cl"],
    ["ethyl chloroformate", "CCOC(=O)Cl"],
    ["3-chloro-4-formylpyridine", "O=Cc1ccncc1Cl"],
  ]);
});

describe("a group right before methylsulfonyl is on its carbon", () => {
  first([
    ["trifluoromethylsulfonylbenzene", "O=S(=O)(c1ccccc1)C(F)(F)F"],
    ["chloromethylsulfonylacetonitrile", "N#CCS(=O)(=O)CCl"],
    ["chloromethylsulfonylacetone", "CC(=O)CS(=O)(=O)CCl"],
    ["trifluoromethylsulfinylbenzene", "O=S(c1ccccc1)C(F)(F)F"],
    ["2-chloro-methylsulfonylacetonitrile", "N#CC(Cl)S(C)(=O)=O"],
  ]);
  alone([["3-chloro-4-methylsulfonylbenzoic acid", "OC(=O)c1ccc(S(C)(=O)=O)c(Cl)c1"]]);
});

describe("words of bottles", () => {
  alone([
    ["phenylboronic acid neopentyl glycol ester", "CC1(C)COB(c2ccccc2)OC1"],
    ["ethyl 4-chlorobenzoylformate", "CCOC(=O)C(=O)c1ccc(Cl)cc1"],
    ["L-cyclohexylglycine", "N[C@@H](C1CCCCC1)C(=O)O"],
  ]);
});
