import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import { readName } from "./read";

const input = (smiles: string): IdentityInput => {
  const s = readSmiles(smiles);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
};
const key = (smiles: string) => identity(input(smiles)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).sort();
};

/** Two to four like parents about one centre, each structure written by hand from the name's rule before the program was asked. */
const NAMES: [name: string, smiles: string][] = [
  ["1,1'-methylenedibenzene", "c1ccccc1Cc1ccccc1"],
  ["4,4'-methylenedianiline", "Nc1ccc(cc1)Cc1ccc(N)cc1"],
  ["4,4'-methylenebis(2-chloroaniline)", "Nc1c(Cl)cc(cc1)Cc1cc(Cl)c(N)cc1"],
  ["4,4'-(propane-2,2-diyl)diphenol", "CC(C)(c1ccc(O)cc1)c1ccc(O)cc1"],
  ["1,1'-oxydibenzene", "c1ccccc1Oc1ccccc1"],
  ["4,4'-oxydianiline", "Nc1ccc(cc1)Oc1ccc(N)cc1"],
  ["4,4'-sulfonyldianiline", "Nc1ccc(cc1)S(=O)(=O)c1ccc(N)cc1"],
  ["1,1'-sulfonyldibenzene", "O=S(=O)(c1ccccc1)c1ccccc1"],
  ["2,2'-oxydi(ethan-1-ol)", "OCCOCCO"],
  ["2,2'-sulfanediyldi(ethan-1-ol)", "OCCSCCO"],
  ["2,2'-azanediyldi(ethan-1-ol)", "OCCNCCO"],
  ["2,2',2''-nitrilotri(ethan-1-ol)", "OCCN(CCO)CCO"],
  ["2,2',2''-nitrilotriacetic acid", "OC(=O)CN(CC(=O)O)CC(=O)O"],
  ["2,2',2'',2'''-(ethane-1,2-diyldinitrilo)tetraacetic acid", "OC(=O)CN(CC(=O)O)CCN(CC(=O)O)CC(=O)O"],
  ["2,2'-[ethane-1,2-diylbis(oxy)]di(ethan-1-ol)", "OCCOCCOCCO"],
  ["3,3'-disulfanediyldipropanoic acid", "OC(=O)CCSSCCC(=O)O"],
  ["ethane-1,2-diyl diacetate", "CC(=O)OCCOC(C)=O"],
  ["ethane-1,2-diyl bis(4-methylbenzenesulfonate)", "Cc1ccc(cc1)S(=O)(=O)OCCOS(=O)(=O)c1ccc(C)cc1"],
  ["butane-1,4-diyl dimethanesulfonate", "CS(=O)(=O)OCCCCOS(C)(=O)=O"],
  ["propane-1,2,3-triyl triacetate", "CC(=O)OCC(OC(C)=O)COC(C)=O"],
  ["methylene diacetate", "CC(=O)OCOC(C)=O"],
  ["ethane-1,2-diyl bis(2-methylprop-2-enoate)", "CC(=C)C(=O)OCCOC(=O)C(C)=C"],
  ["ethane-1,2-diylbis(diphenylphosphane)", "c1ccccc1P(c1ccccc1)CCP(c1ccccc1)c1ccccc1"],
  ["N,N'-methylenediprop-2-enamide", "C=CC(=O)NCNC(=O)C=C"],
  ["N,N'-(ethane-1,2-diyl)diacetamide", "CC(=O)NCCNC(C)=O"],
  ["1,1'-carbonyldi(1H-imidazole)", "O=C(n1ccnc1)n1ccnc1"],
  ["1,1'-(ethane-1,2-diyl)dibenzene", "c1ccccc1CCc1ccccc1"],
  ["4,4'-(1,4-phenylene)dibutanoic acid", "OC(=O)CCCc1ccc(cc1)CCCC(=O)O"],
  ["1,3-benzodioxole", "C1Oc2ccccc2O1"],
  ["1,2-bis(diphenylphosphanyl)ethane", "c1ccccc1P(c1ccccc1)CCP(c1ccccc1)c1ccccc1"],
];

describe("like parts joined (P-15.3.2.1)", () => {
  it.each(NAMES)("%s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("takes the place of each from its own locant", () => {
    expect(read("2,4'-methylenedianiline")).toEqual([key("Nc1ccccc1Cc1ccc(N)cc1")]);
    expect(read("4,4-methylenedianiline")).toBe('Locant 4 is not on "aniline".');
    expect(read("methylenedianiline")).toBe('There is no place for "methylene" on "aniline".');
  });

  it("puts parents that differ in their place on an unlike centre both ways", () => {
    expect(read("2,4'-(propane-1,2-diyl)dianiline")).toEqual([key("Nc1ccccc1CC(C)c1ccc(N)cc1"), key("Nc1ccccc1C(C)Cc1ccc(N)cc1")].sort());
  });

  it("asks for as many parents as the centre has free valences", () => {
    expect(read("4,4',4''-methylenetrianiline")).toBe('3 groups are named for 2 places on "methylene".');
    expect(read("ethane-1,2-diyl triacetate")).toBe('3 groups are named for 2 places on "ethane-1,2-diyl".');
  });

  it("does not read a group with two free valences on one parent", () => {
    expect(read("1-(ethane-1,2-diyl)benzene")).toBe('"1-(ethane-1,2-diyl)" is attached at more than one place, which Meno does not read yet.');
    expect(read("(ethane-1,2-diyl)benzene")).toBe('"(ethane-1,2-diyl)" is attached at more than one place, which Meno does not read yet.');
    expect(read("ethane-1,2-diyl methyl phosphate")).toMatch(/^"ethane-1,2-diyl" is attached at more than one place|^2 groups/);
  });
});
