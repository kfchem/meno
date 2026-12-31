// A label's counts (docs/EDITOR-2D.md): one that counts more than a formula has is not read, and nothing is written out to find that out.
import { describe, expect, it } from "vitest";
import { ABBREVIATIONS, abbreviationOf, abbreviationStructure } from "./abbreviations";
import { countPastMost, WRITTEN_OUT_MOST } from "./countsWritten";
import { formulaNotReadSaid } from "./formulaNotRead";
import { readOnBonds } from "./labelOnBonds";
import { REAGENTS } from "./reagents";

/** Counts that wrote out millions of parts, or took minutes, each the figures and where they stand. */
const LONG: [string, string, number][] = [
  ["CH299999999", "299999999", 2],
  ["(CH2)99999999CH3", "99999999", 5],
  ["(OCH2CH2)999999OMe", "999999", 9],
  ["O(CH2)9999999OH", "9999999", 6],
  ["BF3\u00b799999H2O", "99999", 4],
  ["CuSO4.99999H2O", "99999", 6],
  ["Ca2+ 9999Cl-", "9999", 5],
  ["Fe99999O3", "99999", 2],
  ["Ni(CO)9999", "9999", 6],
  ["(((CH2)99)99)99CH3", "99", 10],
];

describe("a label's counts", () => {
  it.each(LONG)("%s is not read, alone or on a bond, and the count is named", (label, figures, at) => {
    expect(countPastMost(label)).toEqual({ figures, at });
    expect(abbreviationOf(label)).toBeUndefined();
    expect(abbreviationStructure(label)).toBeNull();
    for (const bonds of [[{ order: 1 }], [{ order: 1, to: { el: "Pd" } }], [{ order: 1 }, { order: 1 }]]) expect(readOnBonds(label, bonds)).toBeNull();
    expect(formulaNotReadSaid(label)).toEqual({ said: `Meno does not read a count as high as ${figures} in a formula.`, place: { at, length: figures.length } });
  });

  it("counts what a bracket holds as often as its count, and what a figure stands before as often as that", () => {
    // (250 CH2 and an end: 1 + 750 atoms; 166 waters: 4 + 498; 167: 4 + 501)
    expect(countPastMost("(CH2)99CH3")).toBeNull();
    expect(countPastMost("(CH2)250CH3")).toEqual({ figures: "250", at: 5 });
    expect(countPastMost("BF3\u00b7165H2O")).toBeNull();
    expect(countPastMost("BF3\u00b7167H2O")).not.toBeNull();
    expect(countPastMost(`C${WRITTEN_OUT_MOST}`)).toBeNull();
    expect(countPastMost(`C${WRITTEN_OUT_MOST + 1}`)).not.toBeNull();
  });

  it("holds back no formula there is, and no name", () => {
    // (the wheel of 48 tungstens, and hydrates and salts as they are sold)
    for (const l of ["[P8W48O184]40-", "CeCl3\u00b77H2O", "Al2(SO4)3\u00b718H2O", "(NH4)6Mo7O24\u00b74H2O", "C60-", "C254H377N65O75S6"]) expect(countPastMost(l), l).toEqual(l.startsWith("C254") ? { figures: "377", at: 5 } : null);
    const names = [...ABBREVIATIONS.map((a) => a.label), ...REAGENTS.map((r) => r.label)];
    expect(names.length).toBeGreaterThan(500);
    expect(names.filter((l) => countPastMost(l))).toEqual([]);
    for (const l of ["CeCl3\u00b77H2O", "BF3\u00b799H2O", "K99[Fe(CN)6]"]) expect(abbreviationOf(l), l).toBeDefined();
  });

  it("reads no more groups on one metal than twelve", () => {
    expect(abbreviationOf("Ni(CO)4")?.kind).toBe("complex");
    expect(abbreviationOf("[ReH9]2-")).toBeDefined();
    expect(abbreviationOf("Ni(CO)12")).toBeDefined();
    expect(abbreviationOf("Ni(CO)13")).toBeUndefined();
    // (a cluster's by its metals: two and more on each)
    expect(abbreviationOf("Rh13(CO)24")).toBeDefined();
    expect(abbreviationOf("Os10(CO)121")).toBeUndefined();
  });

  it("says nothing of the figures that close a SMILES's rings", () => {
    expect(formulaNotReadSaid("C1234CC1CC2CC3CC4(")?.said ?? "").not.toMatch(/count/);
  });
});
