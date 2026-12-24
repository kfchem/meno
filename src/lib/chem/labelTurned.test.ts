import { describe, expect, it } from "vitest";
import { abbreviationOf, readsInward } from "./abbreviations";
import { sameGroup, turnedRound, twoWays } from "./labelTurned";

/** What a label is turned into, as what the first of it that reads is, its SMILES. */
const turned = (label: string) => {
  const text = turnedRound(label).find((t) => abbreviationOf(t));
  return text === undefined ? null : { text, smiles: abbreviationOf(text)!.smiles };
};

const Ph = "c1ccccc1";
const Tol = "c1ccc(C)cc1";

describe("a label typed as on a bond's left, turned round by its groups", () => {
  // (each group by hand: what is bonded to what, "*" the bond)
  it.each([
    ["PhSO2", "SO2Ph", `*S(=O)(=O)${Ph}`],
    ["MeSO2", "SO2Me", "*S(=O)(=O)C"],
    ["TolSO2", "SO2Tol", `*S(=O)(=O)${Tol}`],
    ["CF3SO2", "SO2CF3", "*S(=O)(=O)C(F)(F)F"],
    ["PhSO", "SOPh", `*S(=O)${Ph}`],
    ["PhSeO", "SeOPh", `*[Se](=O)${Ph}`],
    ["MeSO3", "OSO2Me", "*OS(=O)(=O)C"],
    ["MeSO2O", "OSO2Me", "*OS(=O)(=O)C"],
    ["O2NO", "ONO2", "*O[N+](=O)[O-]"],
    ["MeSS", "SSMe", "*SSC"],
    ["t-BuSS", "SSt-Bu", "*SSC(C)(C)C"],
    ["PhSO2NH", "NHSO2Ph", `*NS(=O)(=O)${Ph}`],
    ["TsNH", "NHTs", `*NS(=O)(=O)${Tol}`],
    ["MeOCH2", "CH2OMe", "*COC"],
    ["H2NCH2", "CH2NH2", "*CN"],
    ["MeSO2CH2", "CH2SO2Me", "*CS(=O)(=O)C"],
    ["PhSCH2", "CH2SPh", `*CS${Ph}`],
    ["MeC(O)O", "OC(O)Me", "*OC(=O)C"],
    ["(EtO)2P(O)", "P(O)(OEt)2", "*P(=O)(OCC)OCC"],
    ["NCCH2", "CH2CN", "*CC#N"],
    ["NCSCH2", "CH2SCN", "*CSC#N"],
    ["O2NCH2", "CH2NO2", "*C[N+](=O)[O-]"],
  ])("%s is %s", (typed, text, smiles) => {
    const t = turned(typed);
    expect(t?.text).toBe(text);
    expect(sameGroup(t!.smiles, smiles)).toBe(true);
  });

  it("MeO2C, whose O's are its C's, is turned unit by unit as a chemist writes it", () => {
    expect(turned("MeO2C")?.text).toBe("CO2Me");
    expect(turned("AcO")?.text).toBe("OAc");
    // (OOC is an ester's, no peroxide's: a carbonate)
    expect(turned("MeOOC")?.text).toBe("COOMe");
    expect(turned("MeOOCO")).toEqual({ text: "OCOOMe", smiles: "*[O][C](=[O])[O]C" });
    // (a group's name that begins with an S is no S)
    expect(turned("SEMO2C")?.text).toBe("CO2SEM");
    expect(turned("Me2N")?.text).toBe("NMe2");
  });

  it("is turned into no other compound: PhCO, PhCO2 and MeOCO are no phenoxy, no peroxide and no acetate; HSO2 is no SO2H; nor is MeSO2C, a sulfone on a carbon, an ester", () => {
    for (const l of ["PhCO", "PhCO2", "MeCO2", "MeOCO", "HSO2", "HSO3", "SOCN", "MeSO2C"]) expect(turned(l), l).toBeNull();
  });
});

describe("a label that is two compounds", () => {
  it("is both ways of writing it", () => {
    expect(twoWays("(CH3O)2PO")).toEqual(["OP(OMe)2", "P(O)(OMe)2"]);
    expect(twoWays("Ph2AsO")).toEqual(["OAsPh2", "As(O)Ph2"]);
    expect(twoWays("Ph2PO")).toEqual(["OPPh2", "P(O)Ph2"]);
    expect(twoWays("(EtO)2PO")).toEqual(["OP(OEt)2", "P(O)(OEt)2"]);
    expect(twoWays("H2PS")).toEqual(["SPH2", "P(S)H2"]);
    for (const l of ["Ph2PO", "H2PS"]) expect(turnedRound(l)).toEqual([]);
  });

  it("each of them a group, the two not one", () => {
    for (const l of ["Ph2PO", "(EtO)2PO", "Cl2PO"]) {
      const [a, b] = twoWays(l)!.map((w) => abbreviationOf(w)!.smiles);
      expect(sameGroup(a, b), l).toBe(false);
    }
  });

  it("none where Meno reads the label, or the chemistry leaves one: POPh2, POMe, POPh, PhSO", () => {
    for (const l of ["POPh2", "POMe", "POCH3", "POPh", "PSPh", "PONMe2", "POTBS", "POAc", "PhSO", "OMe"]) expect(twoWays(l), l).toBeNull();
  });
});

describe("a label read inward, its last atom at the bond", () => {
  it("is the sulfoxide before the sulfenate, and none for letters that are no chain so", () => {
    const [first, second] = readsInward("PhSO");
    expect(sameGroup(first, `*S(=O)${Ph}`)).toBe(true);
    expect(sameGroup(second, `*OS${Ph}`)).toBe(true);
    expect(readsInward("OOC")).toEqual([]);
  });

  it("a cyanate's and its like's other end is at the bond: NCO a cyanate, SCN an isothiocyanate", () => {
    expect(sameGroup(readsInward("NCO")[0], "*OC#N")).toBe(true);
    expect(sameGroup(readsInward("SCN")[0], "*N=C=S")).toBe(true);
    expect(sameGroup(readsInward("SeCN")[0], "*N=C=[Se]")).toBe(true);
  });
});

describe("whether two groups are one", () => {
  it("is so however the SMILES is written", () => {
    expect(sameGroup("*S(=O)(=O)C", "*S(C)(=O)=O")).toBe(true);
    expect(sameGroup(`*S(=O)(=O)${Ph}`, "*S(c1ccccc1)(=O)=O")).toBe(true);
  });

  it("is not so for the same atoms bonded otherwise, for another atom at the bond, another charge or another isotope", () => {
    expect(sameGroup("*S(=O)(=O)C", "*OS(=O)C")).toBe(false);
    expect(sameGroup("*C(=O)OC", "*OC(C)=O")).toBe(false);
    expect(sameGroup("*c1ccc(C)cc1", "*c1cccc(C)c1")).toBe(false);
    expect(sameGroup("*[NH3+]", "*N")).toBe(false);
    expect(sameGroup("*C([2H])([2H])[2H]", "*C")).toBe(false);
  });
});
