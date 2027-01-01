import { describe, expect, it } from "vitest";
import { chargedLabel } from "./chargedLabel";

describe("a complete label given a charge by the keys (docs/EDITOR-2D.md)", () => {
  // the acid and its conjugate base, each as a chemist writes them: the H goes from the O, and comes back to it
  it.each([
    ["CO2H", "CO2-"],
    ["COOH", "COO-"],
    ["SO3H", "SO3-"],
    ["OSO3H", "OSO3-"],
    ["PO3H2", "PO3H-"],
    ["PO3H-", "PO32-"],
    ["OPO3H2", "OPO3H-"],
    ["CH2CO2H", "CH2CO2-"],
    ["CH2OH", "CH2O-"],
    ["CONH2", "CONH-"],
    ["SO2NH2", "SO2NH-"],
  ])("%s with a minus is %s, and a plus gives it its H again", (acid, base) => {
    expect(chargedLabel(acid, -1)).toBe(base);
    expect(chargedLabel(base, 1)).toBe(acid);
  });

  it.each([
    ["CH2NH2", "CH2NH3+"],
    ["CH2NMe2", "CH2NHMe2+"],
    ["CH2CH2NH2", "CH2CH2NH3+"],
  ])("%s with a plus is %s, and a minus takes its H again", (base, acid) => {
    expect(chargedLabel(base, 1)).toBe(acid);
    expect(chargedLabel(acid, -1)).toBe(base);
  });

  it("a label read from its right is written from its bond outward", () => {
    expect(chargedLabel("HO2C", -1)).toBe("CO2-");
    expect(chargedLabel("HO3S", -1)).toBe("SO3-");
  });

  it("an acid beside an amine: the minus is the acid's; the plus none, no label saying it", () => {
    expect(chargedLabel("CH(NH2)CO2H", -1)).toBe("CH(NH2)CO2-");
    expect(chargedLabel("CH(NH2)CO2H", 1)).toBeNull();
  });

  it("no acidic or basic atom, or none of its own to tell by: null, the key does as it did", () => {
    for (const label of ["CF3", "Ph", "CO2Me", "NO2", "CN", "Boc", "NMe2", "NHBoc", "X", "C", "N", "OH", "CO2"]) expect(chargedLabel(label, -1), label).toBeNull();
    for (const label of ["CF3", "Ph", "CO2H", "CONH2", "SO2NH2", "NO2", "NMe2", "NHMe", "C", "N"]) expect(chargedLabel(label, 1), label).toBeNull();
  });
});
