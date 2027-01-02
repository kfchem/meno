import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";
import { writeName } from "./write";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
};
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

/** Each name with its structure, looked up by its rule before the program was asked. */
const NAMES: [name: string, smiles: string][] = [
  ["sodium acetate", "CC(=O)[O-].[Na+]"], // P-65.6.2.1
  ["calcium diacetate", "CC(=O)[O-].CC(=O)[O-].[Ca+2]"], // P-65.6.2.1
  ["potassium benzoate", "[O-]C(=O)c1ccccc1.[K+]"], // P-65.6.2.1
  ["lithium cyclohexanecarboxylate", "[O-]C(=O)C1CCCCC1.[Li+]"], // P-72.2.2.2.1.1
  ["disodium butanedioate", "[O-]C(=O)CCC(=O)[O-].[Na+].[Na+]"], // P-65.6.2.1
  ["potassium hydrogen heptanedioate", "OC(=O)CCCCCC(=O)[O-].[K+]"], // P-65.6.2.3.1
  ["potassium 6-carboxyhexanoate", "OC(=O)CCCCCC(=O)[O-].[K+]"], // P-65.6.2.3.1
  ["ammonium 3-carboxypropanoate", "OC(=O)CCC(=O)[O-].[NH4+]"], // P-65.6.2.3.1
  ["potassium sodium butanedioate", "[O-]C(=O)CCC(=O)[O-].[Na+].[K+]"], // P-65.6.2.1
  ["sodium 4-methylbenzenesulfonate", "Cc1ccc(cc1)S(=O)(=O)[O-].[Na+]"], // P-72.2.2.2.1.1
  ["sodium benzenesulfinate", "[O-]S(=O)c1ccccc1.[Na+]"], // P-72.2.2.2.1.1
  ["sodium methoxide", "C[O-].[Na+]"], // P-72.2.2.2.2
  ["sodium methanolate", "C[O-].[Na+]"], // P-72.2.2.2.2
  ["sodium ethoxide", "CC[O-].[Na+]"], // P-72.2.2.2.2
  ["potassium tert-butoxide", "CC(C)(C)[O-].[K+]"], // P-72.2.2.2.2
  ["sodium isopropoxide", "CC(C)[O-].[Na+]"], // P-72.2.2.2.2
  ["sodium propan-2-olate", "CC(C)[O-].[Na+]"], // P-72.2.2.2.2
  ["magnesium diethoxide", "CC[O-].CC[O-].[Mg+2]"], // P-72.2.2.2.2
  ["sodium phenoxide", "[O-]c1ccccc1.[Na+]"], // P-72.2.2.2.2
  ["potassium 4-nitrophenoxide", "[O-]c1ccc(cc1)[N+](=O)[O-].[K+]"], // P-72.2.2.2.2
  ["disodium benzene-1,2-bis(olate)", "[O-]c1ccccc1[O-].[Na+].[Na+]"], // P-72.2.2.2.2
  ["sodium ethanethiolate", "CC[S-].[Na+]"], // P-72.2.2.2.2
  ["sodium benzenethiolate", "[S-]c1ccccc1.[Na+]"], // P-72.2.2.2.2
  ["triethylammonium chloride", "CC[NH+](CC)CC.[Cl-]"], // P-73.1.1.1
  ["N,N-diethylethanaminium hydrogen sulfate", "CC[NH+](CC)CC.OS(=O)(=O)[O-]"], // P-77.1.1
  ["tetrabutylammonium fluoride", "CCCC[N+](CCCC)(CCCC)CCCC.[F-]"], // P-73.1.1.1
  ["tetrabutylammonium hexafluorophosphate", "CCCC[N+](CCCC)(CCCC)CCCC.F[P-](F)(F)(F)(F)F"], // P-73.1.1.1
  ["N,N,N-trimethylmethanaminium hydroxide", "C[N+](C)(C)C.[OH-]"], // P-73.1.2.1
  ["benzyltrimethylammonium hydroxide", "C[N+](C)(C)Cc1ccccc1.[OH-]"], // P-73.1.1.1
  ["bis(methanaminium) sulfate", "C[NH3+].C[NH3+].[O-]S(=O)(=O)[O-]"], // P-77.1.1
  ["anilinium chloride", "[NH3+]c1ccccc1.[Cl-]"], // P-77.1.1
  ["2-aminoethan-1-aminium chloride", "NCC[NH3+].[Cl-]"], // P-77.1.2
  ["pyridin-1-ium 4-methylbenzenesulfonate", "c1cc[nH+]cc1.Cc1ccc(cc1)S(=O)(=O)[O-]"], // P-73.1.1.2
  ["1-methylpyridin-1-ium iodide", "C[n+]1ccccc1.[I-]"], // P-73.1.1.2
  ["1-butyl-3-methyl-1H-imidazol-3-ium tetrafluoroborate", "CCCCn1cc[n+](C)c1.F[B-](F)(F)F"], // P-73.1.1.2
  ["1,1-dimethylpyrrolidin-1-ium bromide", "C[N+]1(C)CCCC1.[Br-]"], // P-73.1.1.2
  ["morpholin-4-ium perchlorate", "C1COCC[NH2+]1.[O-]Cl(=O)(=O)=O"], // P-73.1.1.2
  ["ethane-1,2-diamine dihydrochloride", "NCCN.Cl.Cl"], // P-77.1.3
  ["triethylamine hydrochloride", "CCN(CC)CC.Cl"], // P-77.1.3
  ["caesium 2,2-dimethylpropanoate", "CC(C)(C)C(=O)[O-].[Cs+]"], // P-65.6.2.1
];

describe("salts read by their names", () => {
  it.each(NAMES)("%s", (name, smiles) => expect(read(name)).toEqual([identity(input(smiles)).text]));

  it("keeps a base with its acid apart from the salt of its ions", () => expect(read("ethanamine hydrochloride")).not.toEqual(read("ethanaminium chloride")));

  it("takes the numbers of the ions from their charges only where none is given", () => {
    expect(read("calcium acetate")).toEqual(read("calcium diacetate"));
    expect(read("disodium acetate")).toMatch(/do not cancel/);
    expect(read("sodium butanedioate")).toEqual(read("disodium butanedioate"));
  });

  it("puts a hydron without a place on the nitrogen that has no hydrogen", () => expect(read("imidazolium chloride")).toEqual([identity(input("C1=C[NH+]=CN1.[Cl-]")).text]));

  it("reads an ion of a ring without the place of its hydron", () => expect(read("pyridinium chloride")).toEqual([identity(input("c1cc[nH+]cc1.[Cl-]")).text]));

  it("reads a ring with its hydron on oxygen", () => expect(read("oxolan-1-ium chloride")).toEqual([identity(input("C1CC[OH+]C1.[Cl-]")).text]));

  it("says of a word that it is not the ion that stands there", () => expect(read("sodium potassium")).toMatch(/"potassium"/));

  // (a number before groups is "bis", and "disulfate" is another ion: P-16.3.6; a place has one hydron)
  it.each(["tetraammonium disulfate", "calcium ditrichloroacetate", "sodium methyl ketone", "pyrazine-1,1-diium chloride"])("refuses %s too", (name) => expect(typeof read(name)).toBe("string"));

  it.each(["sodium diacetate", "triethylammonium sodium chloride", "calcium dichloride chloride", "gold acetate", "sodium methyl acetate", "sodium chloride sodium", "sodium ethanol", "methyl ethanolate", "sodium dimethyl sulfide", "ammonium disulfate", "sodium triethylammonium"])("refuses %s", (name) =>
    expect(typeof read(name)).toBe("string"));
});

describe("salts written", () => {
  it.each([
    ["CC(=O)[O-].[Na+]", "sodium acetate", true],
    ["CC(=O)[O-].CC(=O)[O-].[Ca+2]", "calcium diacetate", true],
    ["Cc1ccc(cc1)S(=O)(=O)[O-].c1cc[nH+]cc1", "pyridin-1-ium 4-methylbenzene-1-sulfonate", true],
    ["CC(C)(C)[O-].[K+]", "potassium tert-butoxide", true],
    ["CC[NH+](CC)CC.[Cl-]", "N,N-diethylethanaminium chloride", true],
    ["[O-]C(=O)CCC(=O)[O-].[Na+].[K+]", "potassium sodium butanedioate", true],
    ["NCCN.Cl.Cl", "ethane-1,2-diamine dihydrochloride", false],
    ["CCCC[N+](CCCC)(CCCC)CCCC.[F-]", "N,N,N-tributylbutan-1-aminium fluoride", false], // (no fluoride is marked as preferred)
    ["CC(C)[O-].[Na+]", "sodium propan-2-olate", false],
    ["OC(=O)CCC(=O)[O-].[K+]", "potassium 3-carboxypropanoate", true], // P-77.3.2
    ["NCCC(=O)[O-].[Ag+]", "silver 3-aminopropanoate", false],
  ])("%s", (smiles, name, preferred) => expect(writeName(input(smiles))).toEqual({ name, preferred }));

  it("does not call a multiplied organic ion's name the preferred one", () => expect(writeName(input("CCC(=O)[O-].CCC(=O)[O-].[Ca+2]"))).toMatchObject({ preferred: false }));

  it("has no name for a salt of which part is racemic", () => expect(writeName({ ...input("CC(=O)[O-].[Na+]"), groups: [{ kind: "and", atoms: [0] }] })).toHaveProperty("none"));

  it.each(["[Na+].[Na+].[Cl-].CC(=O)[O-]"])("has no name for %s either", (smiles) => expect(writeName(input(smiles))).toHaveProperty("none"));

  it.each(["CC(=O)[O-].[Ca+2]"])("has no name for %s", (smiles) => expect(writeName(input(smiles))).toHaveProperty("none"));
});

describe("salts and esters by older words", () => {
  const first = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings[0].identity; };
  const same = (smiles: string) => identity(input(smiles)).text;
  it.each([
    ["barium acetate", "[Ba+2].CC(=O)[O-].CC(=O)[O-]"],
    ["cadmium chloride", "[Cd+2].[Cl-].[Cl-]"],
    ["ferric chloride", "[Fe+3].[Cl-].[Cl-].[Cl-]"],
    ["ferrous sulfate", "[Fe+2].[O-]S(=O)(=O)[O-]"],
    ["sodium sulfite", "[Na+].[Na+].[O-]S(=O)[O-]"],
    ["sodium bisulphite", "[Na+].OS(=O)[O-]"],
    ["potassium metabisulfite", "[K+].[K+].[O-]S(=O)S(=O)(=O)[O-]"],
    ["ammonium persulfate", "[NH4+].[NH4+].[O-]S(=O)(=O)OOS(=O)(=O)[O-]"],
    ["potassium chromate", "[K+].[K+].[O-][Cr](=O)(=O)[O-]"],
    ["potassium permanganate", "[K+].[O-][Mn](=O)(=O)=O"],
    ["calcium hypochlorite", "[Ca+2].[O-]Cl.[O-]Cl"],
    ["tetrasodium edetate", "[Na+].[Na+].[Na+].[Na+].[O-]C(=O)CN(CC(=O)[O-])CCN(CC(=O)[O-])CC(=O)[O-]"],
    ["diethyl sulfite", "CCOS(=O)OCC"],
    ["benzyl thiocyanate", "N#CSCc1ccccc1"],
    ["phenyl cyanate", "N#COc1ccccc1"],
    // (an alcohol's name and an acid's: the ester; a base's: the salt)
    ["cyclohexanol acetate", "CC(=O)OC1CCCCC1"],
    ["4-nitrophenol benzoate", "O=C(Oc1ccc(cc1)[N+](=O)[O-])c1ccccc1"],
    ["guanidine acetate", "NC(N)=N.CC(=O)O"],
    ["benzylamine benzoate", "NCc1ccccc1.OC(=O)c1ccccc1"],
  ])("%s", (name, smiles) => expect(first(name)).toBe(same(smiles)));
  // (an ester or a salt, which oxygen, no base; the structure of "perborate" is not one thing)
  it.each(["2-aminoethanol acetate", "ethane-1,2-diol acetate", "urea acetate", "sodium perborate"])("%s is refused", (name) => expect(readName(name)).toHaveProperty("stopped"));
});
