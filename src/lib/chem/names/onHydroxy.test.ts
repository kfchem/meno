/** Esters and ethers said after a compound's own name, against structures written by hand and the names of the same compounds made by the rule (P-65.6.3.3.1, P-63.2.2). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const by = (smiles: string) => identity(smilesInput(smiles)).text;
const flavonol = (r3: string, r5: string, r7: string, r3b: string, r4b: string) => `O=C1C(O${r3})=C(c2cc(O${r3b})c(O${r4b})cc2)Oc2cc(O${r7})cc(O${r5})c12`;

describe("by the places of the compound's own name", () => {
  it.each([
    ["morphine 3-acetate", "7,8-didehydro-4,5alpha-epoxy-6alpha-hydroxy-17-methylmorphinan-3-yl acetate"],
    ["morphine-3-acetate", "7,8-didehydro-4,5alpha-epoxy-6alpha-hydroxy-17-methylmorphinan-3-yl acetate"],
    ["morphine 6-acetate", "7,8-didehydro-4,5alpha-epoxy-3-hydroxy-17-methylmorphinan-6alpha-yl acetate"],
    ["morphine 6-sulfate", "7,8-didehydro-4,5alpha-epoxy-3-hydroxy-17-methylmorphinan-6alpha-yl hydrogen sulfate"],
    ["morphine 3-methyl ether", "codeine"],
    ["estradiol 3,17-diacetate", "estra-1,3,5(10)-triene-3,17beta-diyl diacetate"],
    ["estradiol 3,17beta-diacetate", "estra-1,3,5(10)-triene-3,17beta-diyl diacetate"],
    ["podophyllotoxin 4-acetate", "podophyllotoxin acetate"],
    ["propylene glycol 1-methyl ether", "1-methoxypropan-2-ol"],
  ])("%s", (name, same) => expect(all(name)).toEqual(all(same)));
  it.each([
    ["quercetin 3-acetate", flavonol("C(C)=O", "", "", "", "")],
    ["quercetin 3,7,3',4'-tetramethyl ether", flavonol("C", "", "C", "C", "C")],
    // (the two hands of the lignan are alike, and so either end is 9)
    ["secoisolariciresinol 9-acetate", "COc1cc(ccc1O)C[C@@H](CO)[C@H](COC(C)=O)Cc1ccc(O)c(OC)c1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
  it("says which place has no hydroxy group", () => expect(all("morphine 5-acetate")[0]).toBe('Place 5 of "morphine" has no one hydroxy group for the group said to be there.'));
  it("takes the acid's own place for what it is", () => expect(all("17beta-hydroxyandrost-4-en-3-one 3-phenylpropionate")).toEqual(all("3-oxoandrost-4-en-17beta-yl 3-phenylpropanoate")));
});

describe("by their number", () => {
  it.each([
    ["quercetin pentabenzyl ether", flavonol(...(Array(5).fill("Cc3ccccc3") as [string, string, string, string, string]))],
    ["resveratrol trimethyl ether", "COc1ccc(cc1)/C=C/c1cc(OC)cc(OC)c1"],
    ["hydroquinone monomethyl ether", "COc1ccc(O)cc1"],
    ["hydroquinone dimethyl ether", "COc1ccc(OC)cc1"],
    ["resorcinol monoacetate", "CC(=O)Oc1cccc(O)c1"],
    ["ethylene glycol monomethyl ether", "COCCO"],
    ["phenol trimethylsilyl ether", "C[Si](C)(C)Oc1ccccc1"],
    ["salicylic acid acetate", "CC(=O)Oc1ccccc1C(=O)O"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
  it("is all of them where a base has as many", () => expect(all("morphine diacetate")).toEqual(all("heroin")));
  it("leaves one acid on a base its salt", () => expect(all("morphine acetate")[0]).toContain("."));
  it.each([
    ["quercetin dimethyl ether", '"quercetin" has 5 OH groups and the name has 2 groups for them: where they stand is not said.'],
    ["glycerol diacetate", '"glycerol" has 3 OH groups and the name has 2 groups for them: where they stand is not said.'],
    ["quercetin hexamethyl ether", '"quercetin" has 5 OH groups, and the name has 6 groups for them.'],
  ])("%s is no one compound", (name, said) => expect(all(name)).toEqual([said]));
  it("makes a salt of a cation and an acid's word, not its ester (P-72.2.2.2.1)", () => {
    expect(all("2-hydroxyethanaminium 2-phenylacetate")).toEqual([by("OCC[NH3+].[O-]C(=O)Cc1ccccc1")]);
    expect(all("1,3-dihydroxypropan-2-aminium 2-phenylacetate")).toEqual([by("OCC([NH3+])CO.[O-]C(=O)Cc1ccccc1")]);
  });
  it("keeps the acid on a ring where a hyphen stands for no space", () => expect(all("5-hydroxyimidazole-4-acetate")).toEqual([by("Oc1[nH]cnc1CC(=O)[O-]")]));
  it("does not say which where the number may be the acid's own", () => {
    for (const name of ["ethylene glycol dichloroacetate", "morphine 3,6-dichloroacetate"]) expect(all(name)[0], name).not.toContain("|");
    expect(all("glycerol 2-chlorobenzoate")).toEqual(['"glycerol" has 3 OH groups and the name has one group for them: where it stands is not said.']);
    expect(all("ethylene glycol bis(chloroacetate)")).toEqual([by("ClCC(=O)OCCOC(=O)CCl")]);
  });
});
