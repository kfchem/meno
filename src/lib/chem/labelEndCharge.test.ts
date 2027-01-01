import { describe, expect, it } from "vitest";
import { smilesGroup } from "./abbreviations";
import { chargedEnd, readOnBonds } from "./labelOnBonds";
import { turnedWithSign } from "./labelTurned";
import { sameStructure } from "./ligands";

/** Groups a charge is written after, each with its SMILES by hand, from the bond on. */
const ENDS: [string, string][] = [
  ["CO2-", "C(=O)[O-]"],
  ["COO-", "C(=O)[O-]"],
  ["C(O)O-", "C(=O)[O-]"],
  ["SO3-", "S(=O)(=O)[O-]"],
  ["S(O)2O-", "S(=O)(=O)[O-]"],
  ["SO2-", "S(=O)[O-]"],
  ["OSO3-", "OS(=O)(=O)[O-]"],
  ["PO3H-", "P(=O)(O)[O-]"],
  ["PO3(2-)", "P(=O)([O-])[O-]"],
  ["P(O)(OH)O-", "P(=O)(O)[O-]"],
  ["OPO3H-", "OP(=O)(O)[O-]"],
  ["OPO3(2-)", "OP(=O)([O-])[O-]"],
  ["OCO2-", "OC(=O)[O-]"],
  ["NHCO2-", "NC(=O)[O-]"],
  ["NHSO3-", "NS(=O)(=O)[O-]"],
  ["CONHO-", "C(=O)N[O-]"],
  ["COS-", "C(=O)[S-]"],
  ["CS2-", "C(=S)[S-]"],
  ["O-", "[O-]"],
  ["S-", "[S-]"],
  ["NH-", "[NH-]"],
  ["NMe-", "[N-]C"],
  ["SO2NH-", "S(=O)(=O)[NH-]"],
  ["BF3-", "[B-](F)(F)F"],
  ["B(OH)3-", "[B-](O)(O)O"],
  ["NH3+", "[NH3+]"],
  ["NH2Me+", "[NH2+]C"],
  ["NHMe2+", "[NH+](C)C"],
  ["NMe3+", "[N+](C)(C)C"],
  ["PPh3+", "[P+](c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["SMe2+", "[S+](C)C"],
  ["N2+", "[N+]#N"],
];

/** What stands before them, by hand: the text, and the SMILES the end goes on from. */
const LEADS: [string, string][] = [
  ["CH2", "*C"],
  ["CH2CH2", "*CC"],
  ["CH(OH)", "*C(O)"],
  ["CH2CH(OH)", "*CC(O)"],
  ["CH(CH2OH)", "*C(CO)"],
  ["C(OH)2", "*C(O)(O)"],
  ["CH(NH2)", "*C(N)"],
  ["CH(NH3+)", "*C([NH3+])"],
  ["CH(CO2-)", "*C(C(=O)[O-])"],
];
const ON_CARBON = [{ order: 1, to: { el: "C" } }];
const asWritten = (label: string) => readOnBonds(label, ON_CARBON)?.s ?? null;

describe("a charge at the end of a label is on the group it is written after", () => {
  it.each(ENDS)("%s, whatever of a chain stands before it", (end, smiles) => {
    for (const [lead, from] of LEADS) {
      const s = asWritten(lead + end);
      expect(s, lead + end).not.toBeNull();
      expect(sameStructure(s!, smilesGroup(from + smiles)), lead + end).toBe(true);
    }
  });

  it.each([
    ["CH(OH)CO2", -1, "*C(O)C(=O)[O-]"],
    ["CH(OH)PO3", -2, "*C(O)P(=O)([O-])[O-]"],
    ["CH(OH)PO3H", -1, "*C(O)P(=O)(O)[O-]"],
    ["CH(OH)CH2NH3", 1, "*C(O)C[NH3+]"],
  ])("%s with its charge set at it (%i) is the same", (el, charge, smiles) => {
    expect(sameStructure(readOnBonds({ el, charge }, ON_CARBON)!.s, smilesGroup(smiles))).toBe(true);
  });

  it.each([
    ["CH(OH)SO3Na", "*C(O)S(=O)(=O)[O-].[Na+]"],
    ["CH(OH)PO3Na2", "*C(O)P(=O)([O-])[O-].[Na+].[Na+]"],
    ["CH(OH)OSO3K", "*C(O)OS(=O)(=O)[O-].[K+]"],
    ["CH(NH3+)CO2Na", "*C([NH3+])C(=O)[O-].[Na+]"],
  ])("%s, an acid's salt, has its O- where the metal is written", (label, smiles) => {
    expect(sameStructure(asWritten(label)!, smilesGroup(smiles))).toBe(true);
  });

  it("puts no O on an O the label does not: SOO- and CH2COO- are a sulfinate and a carboxylate, OO- and CH2OO- the peroxides they say", () => {
    for (const [label, smiles] of [["SOO-", "*S(=O)[O-]"], ["CH2SOO-", "*CS(=O)[O-]"], ["CH2COO-", "*CC(=O)[O-]"], ["OO-", "*O[O-]"], ["CH2OO-", "*CO[O-]"]]) expect(sameStructure(asWritten(label)!, smilesGroup(smiles)), label).toBe(true);
  });

  it("is words where what stands before is none of a chain's, or the group takes no such charge", () => {
    // (three O in a row, whose acid is none; an N+ or a B- with one bond too few; which carbon of C6H4 is not said; a - with no atom to have it)
    for (const label of ["OOO-", "CH2OOO-", "CH2NH2+", "CH2BH2-", "C6H4CO2-", "(CH2)2CO2-", "CH2NMe3-", "CH2CO2+", "CH2OAc-", "CH2OTs-", "CH2NMe2+", "CH2NMe2O-", "CHO-", "CH2CHO-", "CHNMe3+", "CH(OH)2-", "CH2CH2-"]) expect(asWritten(label), label).toBeNull();
    // (between two atoms the sign is a dash, or nothing's)
    for (const label of ["CH2NMe3+", "CH(OH)CO2-", { el: "CH2NMe3", charge: 1 }]) expect(readOnBonds(label, [...ON_CARBON, ...ON_CARBON]), JSON.stringify(label)).toBeNull();
  });

  it("says where in the label the group with the charge begins", () => {
    expect(["CH2NMe3", "CH2CH(OH)NH3", "OPPh3"].map((text) => chargedEnd(text, 1)?.at)).toEqual([3, 9, 1]);
    expect(["NMe3", "PPh3", "NH3"].map((text) => chargedEnd(text, 1))).toEqual([null, null, null]);
    expect(["CH(OH)CO2", "OSO3", "CO2"].map((text) => chargedEnd(text, -1)?.at)).toEqual([6, 1, undefined]);
  });

  it("is moved to its end as a label drawn right to left is written from its bond", () => {
    for (const [typed, label] of [["-O2CCH2", "CH2CO2-"], ["-O2C(HO)CH", "CH(OH)CO2-"], ["Me3N+CH2", "CH2NMe3+"], ["H3N+H2C", "CH2NH3+"], ["-O3SCH2", "CH2SO3-"], ["-O2C", "CO2-"], ["-HO3P", "PO3H-"], ["(2-)O3P", "PO3(2-)"], ["(2-)O3PH2C", "CH2PO3(2-)"]]) expect(turnedWithSign(typed), typed).toContain(label);
    for (const typed of ["CH2CO2-", "O2N-CH2", "CO2", "NMe3+", "2-Py", "(2)O3P"]) expect(turnedWithSign(typed), typed).toEqual([]);
  });
});
