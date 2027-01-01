import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
};
const key = (smiles: string) => identity(input(smiles)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).sort();
};

/** Names as they stand on bottles and in papers, each structure written by hand before the program was asked. */
const NAMES: [name: string, smiles: string][] = [
  ["chloroform", "ClC(Cl)Cl"],
  ["carbon tetrachloride", "ClC(Cl)(Cl)Cl"],
  ["isopropanol", "CC(C)O"],
  ["tert-butanol", "CC(C)(C)O"],
  ["n-butanol", "CCCCO"],
  ["n-hexane", "CCCCCC"],
  ["n-heptane", "CCCCCCC"],
  ["o-dichlorobenzene", "Clc1ccccc1Cl"],
  ["N-methyl-2-pyrrolidone", "CN1CCCC1=O"],
  ["hexamethylphosphoramide", "CN(C)P(=O)(N(C)C)N(C)C"],
  ["propylene carbonate", "CC1COC(=O)O1"],
  ["2,6-lutidine", "Cc1cccc(C)n1"],
  ["N-methylmorpholine", "CN1CCOCC1"],
  ["1,1,3,3-tetramethylguanidine", "CN(C)C(=N)N(C)C"],
  ["sodium bis(trimethylsilyl)amide", "C[Si](C)(C)[N-][Si](C)(C)C.[Na+]"],
  ["lithium diisopropylamide", "CC(C)[N-]C(C)C.[Li+]"],
  ["n-butyllithium", "CCCC[Li]"],
  ["N,N,N',N'-tetramethylethylenediamine", "CN(C)CCN(C)C"],
  ["ethylenediamine", "NCCN"],
  ["diethanolamine", "OCCNCCO"],
  ["p-toluenesulfonic acid", "Cc1ccc(cc1)S(O)(=O)=O"],
  ["2-naphthoic acid", "OC(=O)c1ccc2ccccc2c1"],
  ["m-chloroperbenzoic acid", "OOC(=O)c1cccc(Cl)c1"],
  ["3-chloroperoxybenzoic acid", "OOC(=O)c1cccc(Cl)c1"],
  ["p-nitrobenzoic acid", "OC(=O)c1ccc(cc1)[N+](=O)[O-]"],
  ["phenylboronic acid", "OB(O)c1ccccc1"],
  ["4-methoxyphenylboronic acid", "COc1ccc(cc1)B(O)O"],
  ["acetic anhydride", "CC(=O)OC(C)=O"],
  ["trifluoroacetic anhydride", "FC(F)(F)C(=O)OC(=O)C(F)(F)F"],
  ["trifluoromethanesulfonic anhydride", "FC(F)(F)S(=O)(=O)OS(=O)(=O)C(F)(F)F"],
  ["succinic anhydride", "O=C1CCC(=O)O1"],
  ["maleic anhydride", "O=C1C=CC(=O)O1"],
  ["phthalic anhydride", "O=C1OC(=O)c2ccccc12"],
  ["benzoic anhydride", "O=C(OC(=O)c1ccccc1)c1ccccc1"],
  ["oxalyl chloride", "ClC(=O)C(Cl)=O"],
  ["pivaloyl chloride", "CC(C)(C)C(Cl)=O"],
  ["p-toluenesulfonyl chloride", "Cc1ccc(cc1)S(Cl)(=O)=O"],
  ["methyl chloroformate", "COC(Cl)=O"],
  ["benzyl chloroformate", "ClC(=O)OCc1ccccc1"],
  ["isobutyl chloroformate", "CC(C)COC(Cl)=O"],
  ["di-tert-butyl dicarbonate", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C"],
  ["trimethylsilyl chloride", "C[Si](C)(C)Cl"],
  ["chlorotrimethylsilane", "C[Si](C)(C)Cl"],
  ["tert-butyldimethylsilyl chloride", "CC(C)(C)[Si](C)(C)Cl"],
  ["tert-butyldimethylchlorosilane", "CC(C)(C)[Si](C)(C)Cl"],
  ["triisopropylsilyl trifluoromethanesulfonate", "CC(C)[Si](OS(=O)(=O)C(F)(F)F)(C(C)C)C(C)C"],
  ["trimethylsilyl trifluoromethanesulfonate", "C[Si](C)(C)OS(=O)(=O)C(F)(F)F"],
  ["triethylsilane", "CC[SiH](CC)CC"],
  ["trimethylsilyl cyanide", "C[Si](C)(C)C#N"],
  ["trimethylsilyl azide", "C[Si](C)(C)N=[N+]=[N-]"],
  ["trimethylsilylacetylene", "C[Si](C)(C)C#C"],
  ["trimethylsilyldiazomethane", "C[Si](C)(C)C=[N+]=[N-]"],
  ["p-methoxybenzyl alcohol", "COc1ccc(CO)cc1"],
  ["allyl bromide", "C=CCBr"],
  ["propargyl bromide", "C#CCBr"],
  ["dimethyl sulfate", "COS(=O)(=O)OC"],
  ["triethyl orthoformate", "CCOC(OCC)OCC"],
  ["trimethyl orthoacetate", "COC(C)(OC)OC"],
  ["ethyl vinyl ether", "CCOC=C"],
  ["p-anisaldehyde", "COc1ccc(C=O)cc1"],
  ["salicylaldehyde", "Oc1ccccc1C=O"],
  ["cumene", "CC(C)c1ccccc1"],
  ["p-cymene", "Cc1ccc(cc1)C(C)C"],
  ["4-chloro-1-naphthol", "Oc1ccc(Cl)c2ccccc12"],
  ["6-bromo-2-naphthol", "Oc1ccc2cc(Br)ccc2c1"],
  ["1-nitroso-2-naphthol", "O=Nc1c(O)ccc2ccccc12"],
  ["hexamethylenediamine", "NCCCCCCN"],
  ["vanillin", "COc1cc(C=O)ccc1O"],
  ["propionaldehyde", "CCC=O"],
  ["butyraldehyde", "CCCC=O"],
  ["isobutyraldehyde", "CC(C)C=O"],
  ["N-isopropylacrylamide", "CC(C)NC(=O)C=C"],
  ["caprolactam", "O=C1CCCCCN1"],
  ["N-methylcaprolactam", "O=C1CCCCCN1C"],
  ["sodium hydrogencarbonate", "[Na+].OC(=O)[O-]"],
  ["sodium hydrogen carbonate", "[Na+].OC(=O)[O-]"],
  ["sodium bicarbonate", "[Na+].OC(=O)[O-]"],
  ["methyl vinyl ketone", "CC(=O)C=C"],
  ["ethyl acetoacetate", "CCOC(=O)CC(C)=O"],
  ["malononitrile", "N#CCC#N"],
  ["acrylonitrile", "C=CC#N"],
  ["dimethyl acetylenedicarboxylate", "COC(=O)C#CC(=O)OC"],
  ["diethyl azodicarboxylate", "CCOC(=O)N=NC(=O)OCC"],
  ["diisopropyl azodicarboxylate", "CC(C)OC(=O)N=NC(=O)OC(C)C"],
  ["phenylhydrazine", "NNc1ccccc1"],
  ["2,4-dinitrophenylhydrazine", "NNc1ccc(cc1[N+](=O)[O-])[N+](=O)[O-]"],
  ["p-toluenesulfonyl hydrazide", "Cc1ccc(cc1)S(=O)(=O)NN"],
  ["tert-butyl carbazate", "CC(C)(C)OC(=O)NN"],
  ["benzophenone hydrazone", "NN=C(c1ccccc1)c1ccccc1"],
  ["cyclohexanone oxime", "ON=C1CCCCC1"],
  ["acetone oxime", "CC(C)=NO"],
  ["sodium azide", "[Na+].[N-]=[N+]=[N-]"],
  ["p-toluenesulfonyl isocyanate", "Cc1ccc(cc1)S(=O)(=O)N=C=O"],
  ["N,N'-dicyclohexylcarbodiimide", "C1CCCCC1N=C=NC1CCCCC1"],
  ["diisopropylcarbodiimide", "CC(C)N=C=NC(C)C"],
  ["N-hydroxysuccinimide", "ON1C(=O)CCC1=O"],
  ["N-bromosuccinimide", "BrN1C(=O)CCC1=O"],
  ["N-chlorosuccinimide", "ClN1C(=O)CCC1=O"],
  ["phthalimide", "O=C1NC(=O)c2ccccc12"],
  ["potassium phthalimide", "[K+].O=C1[N-]C(=O)c2ccccc12"],
  ["triphenylphosphine", "c1ccc(cc1)P(c1ccccc1)c1ccccc1"],
  ["tri-n-butylphosphine", "CCCCP(CCCC)CCCC"],
  ["tricyclohexylphosphine", "C1CCCCC1P(C1CCCCC1)C1CCCCC1"],
  ["tri-tert-butylphosphine", "CC(C)(C)P(C(C)(C)C)C(C)(C)C"],
  ["tri(o-tolyl)phosphine", "Cc1ccccc1P(c1ccccc1C)c1ccccc1C"],
  ["triphenylphosphine oxide", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["1,2-bis(diphenylphosphino)ethane", "C(CP(c1ccccc1)c1ccccc1)P(c1ccccc1)c1ccccc1"],
  ["triethyl phosphite", "CCOP(OCC)OCC"],
  ["methyltriphenylphosphonium bromide", "C[P+](c1ccccc1)(c1ccccc1)c1ccccc1.[Br-]"],
  ["tert-butyl hydroperoxide", "CC(C)(C)OO"],
  ["sodium borohydride", "[Na+].[BH4-]"],
  ["sodium cyanoborohydride", "[Na+].[BH3-]C#N"],
  ["sodium triacetoxyborohydride", "[Na+].CC(=O)O[BH-](OC(C)=O)OC(C)=O"],
  ["ethyl diazoacetate", "CCOC(=O)C=[N+]=[N-]"],
  ["p-toluidine", "Cc1ccc(N)cc1"],
  ["p-anisidine", "COc1ccc(N)cc1"],
  ["o-phenylenediamine", "Nc1ccccc1N"],
  ["p-bromotoluene", "Cc1ccc(Br)cc1"],
  ["catechol", "Oc1ccccc1O"],
  ["p-benzoquinone", "O=C1C=CC(=O)C=C1"],
  ["thiophenol", "Sc1ccccc1"],
  ["thiourea", "NC(N)=S"],
  ["acetanilide", "CC(=O)Nc1ccccc1"],
  ["propylene oxide", "CC1CO1"],
  ["styrene oxide", "C1OC1c1ccccc1"],
  ["cyclohexene oxide", "C1CCC2OC2C1"],
  ["pyridine-4-carbohydrazide", "NNC(=O)c1ccncc1"],
  ["1-benzyl-4-piperidone", "O=C1CCN(Cc2ccccc2)CC1"],
  ["acetic benzoic anhydride", "CC(=O)OC(=O)c1ccccc1"],
  ["p-toluenesulfonic anhydride", "Cc1ccc(cc1)S(=O)(=O)OS(=O)(=O)c1ccc(C)cc1"],
  ["2-naphthoyl chloride", "ClC(=O)c1ccc2ccccc2c1"],
  ["glutaric anhydride", "O=C1CCCC(=O)O1"],
  ["benzaldehyde semicarbazone", "NC(=O)NN=Cc1ccccc1"],
  ["pyridine N-oxide", "[O-][n+]1ccccc1"],
  ["trimethylamine N-oxide", "C[N+](C)(C)[O-]"],
  ["ethylene oxide", "C1CO1"],
  ["toluene-p-sulfonic acid", "Cc1ccc(cc1)S(O)(=O)=O"],
  ["p-chloronitrobenzene", "Clc1ccc(cc1)[N+](=O)[O-]"],
  ["m-dinitrobenzene", "[O-][N+](=O)c1cccc(c1)[N+](=O)[O-]"],
  ["o,p-dinitrotoluene", "Cc1ccc(cc1[N+](=O)[O-])[N+](=O)[O-]"],
  ["N-methylpyridinium iodide", "C[n+]1ccccc1.[I-]"],
  ["N,N-dimethyl-p-toluidine", "CN(C)c1ccc(C)cc1"],
  ["3-bromo-o-toluidine", "Nc1cccc(Br)c1C"],
  ["5-bromosalicylic acid", "OC(=O)c1cc(Br)ccc1O"],
  ["4-chlorothiophenol", "Sc1ccc(Cl)cc1"],
  ["3-methylthiophenol", "Cc1cccc(S)c1"],
  ["1,3-dimethylurea", "CNC(=O)NC"],
  ["3-(3,4-dichlorophenyl)-1,1-dimethylurea", "CN(C)C(=O)Nc1ccc(Cl)c(Cl)c1"],
  ["di-isopropyl ether", "CC(C)OC(C)C"],
  ["di-n-butyl ether", "CCCCOCCCC"],
  ["trimethyl phosphate", "COP(=O)(OC)OC"],
  ["trimethylsulfonium iodide", "C[S+](C)C.[I-]"],
  ["sodium thiocyanate", "[Na+].[S-]C#N"],
  ["sodium cyanide", "[Na+].[C-]#N"],
  ["4-methylbenzenesulfonohydrazide", "Cc1ccc(cc1)S(=O)(=O)NN"],
];

describe("everyday names", () => {
  it.each(NAMES)("%s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  /** Names of two or more compounds: all given, none chosen. */
  it.each([
    ["dimethylacetamide", ["CC(=O)N(C)C", "CC(C)C(N)=O"]],
    ["phenylacetamide", ["CC(=O)Nc1ccccc1", "NC(=O)Cc1ccccc1"]],
    ["dimethylhydrazine", ["CN(C)N", "CNNC"]],
    ["N-methylpyrrolidone", ["CN1CCCC1=O", "CN1CCC(=O)C1"]],
  ])("%s is given each way", (name, all) => expect(read(name)).toEqual(all.map(key).sort()));

  /** What a word beside them must not swallow. */
  it.each([
    ["2-thiophenol", "Oc1cccs1"],
    ["4-methylthiobenzaldehyde", "CSc1ccc(C=O)cc1"],
    ["chloroacetamide", "NC(=O)CCl"],
    ["chloroformamide", "O=CNCl"],
    ["ethyl chloroacetate", "CCOC(=O)CCl"],
    ["N-methylaniline", "CNc1ccccc1"],
    ["p-xylene", "Cc1ccc(C)cc1"],
    ["benzyl azide", "[N-]=[N+]=NCc1ccccc1"],
  ])("%s stays what it was", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it.each([
    ..."adipic|fumaric|citric|lactic formic acetic|ethanol".split("|").map((w) => `${w} anhydride`),
    ..."acetylacetone|ethyl acetate|acetamide|ethanol".split("|").map((w) => `${w} oxime`),
    ..."benzene|butadiene|dimethyl sulfide|pyridine|phenylphosphine|acetylene|(E)-but-2-ene|N-methyl-N-vinylmethanamine|N,N,N',N'-tetramethylbut-2-ene-1,4-diamine".split("|").map((w) => `${w} oxide`),
    ..."dimethylformamide|piperidine|acetonitrile|pyrazine".split("|").map((w) => `${w} N-oxide`),
    ..."cyclohexanol|pyridine|biphenyl|naphthalene".split("|").map((w) => `p-chloro${w}`),
    ..."p-trichlorobenzene|N-methylpiperazine|N-methylpyridine|lithium|methyl phosphate|diethyl phosphite|dimethylamide|n-pentane-2-ol|n-cyclohexane|n-pent-2-ene".split("|"),
  ])("refuses %s", (name) => expect(typeof read(name)).toBe("string"));

  it("says nothing of how the double bond stands in the ring of an anhydride", () => {
    const r = readName("maleic anhydride");
    expect("readings" in r && r.readings[0].smiles).not.toMatch(/[/\\]/);
  });

  it("is read only: the names written stay those of the rules", () => {
    expect(writeName(input("CC(C)(C)O"))).toMatchObject({ name: "2-methylpropan-2-ol" });
    expect(writeName(input("C=CCBr"))).toMatchObject({ name: "3-bromoprop-1-ene" });
    expect(writeName(input("CNC(=N)N"))).not.toMatchObject({ name: "1-methylguanidine" });
  });
});
