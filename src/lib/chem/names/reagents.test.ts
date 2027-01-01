import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity).sort() : [r.stopped.said];
};

describe("names of bottles and experimental parts", () => {
  // (the structures worked out by hand from what the compound is)
  it.each([
    ["triisopropylsilyl triflate", "CC(C)[Si](C(C)C)(C(C)C)OS(=O)(=O)C(F)(F)F"],
    ["hexamethyldisilazane", "C[Si](C)(C)N[Si](C)(C)C"],
    ["phosphorus tribromide", "BrP(Br)Br"],
    ["boron trifluoride diethyl etherate", "F[B-](F)(F)[O+](CC)CC"],
    ["bis(pinacolato)diboron", "CC1(C)OB(OC1(C)C)B1OC(C)(C)C(C)(C)O1"],
    ["triethyl phosphonoacetate", "CCOC(=O)CP(=O)(OCC)OCC"],
    ["5-bromoisatin", "O=C1C(=O)c2cc(Br)ccc2N1"],
    ["1-methyloxindole", "CN1C(=O)Cc2ccccc21"],
    ["7-hydroxy-4-methylcoumarin", "CC1=CC(=O)Oc2cc(O)ccc21"],
    ["alpha-tetralone", "O=C1CCCc2ccccc21"],
    ["\u03b2-tetralone", "O=C1CCc2ccccc2C1"],
    ["gamma-butyrolactone", "O=C1CCCO1"],
    ["2-naphthylamine", "Nc1ccc2ccccc2c1"],
    ["5-methoxyindole-3-acetic acid", "OC(=O)Cc1c[nH]c2ccc(OC)cc12"],
    ["N-Boc-glycine", "CC(C)(C)OC(=O)NCC(=O)O"],
    ["N-Cbz-L-alanine", "O=C(OCc1ccccc1)N[C@@H](C)C(=O)O"],
    ["sodium thiosulfate", "[Na+].[Na+].[O-]S(=O)(=S)[O-]"],
    ["2,2'-azobisisobutyronitrile", "N#CC(C)(C)N=NC(C)(C)C#N"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("gives both compounds a name is used for, and picks neither", () => {
    expect(read("diethyl phosphite")).toEqual([key("CCO[PH](=O)OCC"), key("CCOP(O)OCC")].sort());
    expect(read("triethyl phosphite")).toEqual([key("CCOP(OCC)OCC")]);
    expect(read("diphenylphosphoryl azide")).toEqual([key("O=P(N=[N+]=[N-])(Oc1ccccc1)Oc1ccccc1"), key("O=P(N=[N+]=[N-])(c1ccccc1)c1ccccc1")].sort());
  });

  it("reads an ester with an OH left where two groups are named, and one with one group as the anion and as the acid", () => {
    expect(read("diphenyl phosphate")).toEqual([key("O=P(O)(Oc1ccccc1)Oc1ccccc1")]);
    expect(read("ethyl phosphate")).toEqual(["CCOP(=O)([O-])[O-]", "CCOP(=O)(O)O"].map(key).sort());
  });

  it("puts the hydrogens of cis-decalin on one side and those of trans-decalin on two", () => {
    expect(read("cis-decalin")).toEqual([key("C1CC[C@H]2CCCC[C@H]2C1")]);
    expect(read("trans-decalin")).toEqual([key("C1CC[C@H]2CCCC[C@@H]2C1")]);
  });
});

describe("an ester after its acid or its alcohol, an acetal, a hydrate", () => {
  it.each([
    ["acetic acid ethyl ester", "CCOC(C)=O"],
    ["L-alanine methyl ester", "N[C@@H](C)C(=O)OC"],
    ["L-phenylalanine methyl ester hydrochloride", "COC(=O)[C@@H](N)Cc1ccccc1.Cl"],
    ["L-aspartic acid dimethyl ester", "N[C@@H](CC(=O)OC)C(=O)OC"],
    ["ethylene glycol diacetate", "CC(=O)OCCOC(C)=O"],
    ["benzaldehyde dimethyl acetal", "COC(OC)c1ccccc1"],
    ["copper(II) sulfate pentahydrate", "[Cu+2].[O-]S(=O)(=O)[O-].O.O.O.O.O"],
    ["p-toluenesulfonic acid monohydrate", "Cc1ccc(cc1)S(=O)(=O)O.O"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it.each(["L-aspartic acid methyl ester", "acetone methyl acetal", "glycerol diacetate", "ethylene glycol triacetate", "lactic acid diacetate", "sodium acetate hydrate"])("stops at %s, which does not say where or how many", (name) => {
    expect("stopped" in readName(name)).toBe(true);
  });
});

describe("what a sign or a hand before a name says", () => {
  it("leaves the configuration unsaid after (+)- and (-)-; (\u00b1)- of a compound with one centre is its racemate", () => {
    expect(read("(\u00b1)-butan-2-ol")).toEqual(read("rac-(R)-butan-2-ol"));
    for (const sign of ["(+)-", "(-)-", "(\u2212)-"]) expect(read(`${sign}butan-2-ol`)).toEqual([key("CCC(C)O")]);
    // (leucine's sign in water is not its sign in acid)
    expect(read("(-)-leucine")).toEqual([key("CC(C)CC(N)C(=O)O")]);
  });

  it("keeps what the letters beside the sign say, both hands of them after (\u00b1)-", () => {
    expect(read("(-)-(R)-butan-2-ol")).toEqual(read("(R)-butan-2-ol"));
    expect(read("(\u00b1)-(R)-butan-2-ol")).toEqual(read("rac-(R)-butan-2-ol"));
  });

  it("reads D,L- as DL- (P-103.1.3.1)", () => {
    expect(read("D,L-alanine")).toEqual(read("DL-alanine"));
    expect(read("D,L-alanine")).not.toEqual(read("alanine"));
  });
});
