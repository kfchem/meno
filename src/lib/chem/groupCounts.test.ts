// A label's counts are each set low, on either side of the bond: those within a group's name that is itself a formula (C6H5, C6F5, C5Me5) as
// those of any formula (C6H4OMe). What is no count is not: an isotope's mass, a ring's positions, a residue's or a reagent's name, a charge, an
// Rgroup's number. The answers are the formulas as a chemist writes them; "_" is before what is set low, "^" before what is set raised.
import { afterEach, describe, expect, it } from "vitest";
import { apartAtCounts, labelRuns, labelUnitNames, setCustomAbbreviations } from "./abbreviations";
import { acsWorldOptions } from "./acs";
import { captionRuns } from "./captions";
import { buildTextLabels, type Atom, type Bond, type TextRun } from "./layout2d";
import { LIGAND_UNITS } from "./ligands";

const written = (runs: readonly TextRun[]) => runs.map((r) => (r.sub ? "_" : r.sup || r.mark ? "^" : "") + r.text).join("");
/** A label at the end of one bond as it is set: at the bond's right end (its bond comes in from the left), or at its left end (from the right and down, clear of a charge that ends it). */
const drawn = (label: Partial<Atom> & { el: string }, end: "right" | "left") => {
  const atoms = [{ id: 1, x: 0, y: 0, ...label }, { id: 2, x: end === "right" ? -1.5 : 1.5, y: end === "right" ? 0 : -0.8, el: "C" }] as Atom[];
  const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }];
  const t = buildTextLabels(atoms, acsWorldOptions([], [], { units: "world" }), bonds).find((l) => l.atom === 0)!;
  const runs = t.runs ?? [{ text: t.text }];
  return { set: written(runs), atom: runs[t.anchorRun ?? 0].text };
};

// (each: as typed; at a bond's right end; at its left end, turned round where Meno reads a group bonded by its first atom)
const LABELS: readonly (readonly [string, string, string])[] = [
  // a group's name that is a formula
  ["C6H5", "C_6H_5", "C_6H_5"],
  ["C6F5", "C_6F_5", "C_6F_5"],
  ["C5Me5", "C_5Me_5", "C_5Me_5"],
  ["OC6H5", "OC_6H_5", "C_6H_5O"],
  ["CH2C6H5", "CH_2C_6H_5", "C_6H_5H_2C"],
  ["SiMe2C6H5", "SiMe_2C_6H_5", "C_6H_5Me_2Si"],
  ["P(C6H5)3", "P(C_6H_5)_3", "(C_6H_5)_3P"],
  ["B(C6F5)3", "B(C_6F_5)_3", "(C_6F_5)_3B"],
  ["C6H4C6H5", "C_6H_4C_6H_5", "C_6H_4C_6H_5"],
  // a formula in a ligand's name
  ["dF(CF3)ppy", "dF(CF_3)ppy", "dF(CF_3)ppy"],
  ["dF(CF3)ppy2", "dF(CF_3)ppy_2", "dF(CF_3)ppy_2"],
  ["Ir(dF(CF3)ppy)3", "Ir(dF(CF_3)ppy)_3", "(dF(CF_3)ppy)_3Ir"],
  ["SPhos-SO3Na", "SPhos-SO_3Na", "SPhos-SO_3Na"],
  ["Me4tBuXPhos", "Me_4tBuXPhos", "Me_4tBuXPhos"],
  // a formula with no name in it
  ["C6H4OMe", "C_6H_4OMe", "C_6H_4OMe"],
  ["C6H4-OMe", "C_6H_4-OMe", "C_6H_4-OMe"],
  ["C6H4NO2", "C_6H_4NO_2", "C_6H_4NO_2"],
  ["C6H3Cl2", "C_6H_3Cl_2", "C_6H_3Cl_2"],
  ["C6H2Me3", "C_6H_2Me_3", "C_6H_2Me_3"],
  ["C6D5", "C_6D_5", "C_6D_5"],
  ["C10H7", "C_10H_7", "C_10H_7"],
  ["C2H5", "C_2H_5", "C_2H_5"],
  ["CF3", "CF_3", "F_3C"],
  ["CO2Me", "CO_2Me", "MeO_2C"],
  ["CO2H", "CO_2H", "HO_2C"],
  ["Si(CH3)3", "Si(CH_3)_3", "(H_3C)_3Si"],
  // a charge raised, the counts before it low
  ["C6H5+", "C_6H_5^+", "C_6H_5^+"],
  ["C6H4SO3-", "C_6H_4SO_3^−", "C_6H_4SO_3^−"],
  // what is no count: an isotope's mass, a ring's positions, a residue's name, a reagent's
  ["13CH3", "13CH_3", "13CH_3"],
  ["4-MeOC6H4", "4-MeOC_6H_4", "4-MeOC_6H_4"],
  ["2,6-Me2C6H3", "2,6-Me_2C_6H_3", "2,6-Me_2C_6H_3"],
  ["2-Naph", "2-Naph", "2-Naph"],
  ["2-ClTrt", "2-ClTrt", "2-ClTrt"],
  ["Neu5Ac", "Neu5Ac", "Neu5Ac"],
  ["T3P", "T3P", "T3P"],
  ["Pd G3", "Pd G3", "Pd G3"],
];

describe("a label's counts, each set low", () => {
  it.each(LABELS)("%s: %s at a bond's right end, %s at its left end", (label, right, left) => {
    expect(drawn({ el: label }, "right").set).toBe(right);
    expect(drawn({ el: label }, "left").set).toBe(left);
  });

  it("the atom bonded sits on the bond at a right end: the C of C6H5, C6F5 and C5Me5 alone, its count beside it", () => {
    for (const label of ["C6H5", "C6F5", "C5Me5", "C6H4OMe"]) expect(drawn({ el: label }, "right").atom, label).toBe("C");
  });

  it("an Rgroup's number stays raised: R with 1", () => {
    for (const end of ["right", "left"] as const) expect(drawn({ el: "R#", rgroups: [1] }, end).set).toBe("R^1");
  });

  it("the same in words as on an atom", () => {
    for (const w of ["C6H5", "C6F5", "C5Me5", "CH2C6H5", "P(C6H5)3", "C6H4OMe", "dF(CF3)ppy", "Ir(dF(CF3)ppy)3", "SPhos-SO3Na", "Me4tBuXPhos"]) expect(written(captionRuns(w)), w).toBe(LABELS.find(([l]) => l === w)![1]);
  });
});

describe("a name split at its counts", () => {
  afterEach(() => setCustomAbbreviations([]));

  it("of the names Meno knows, only those that are formulas, C6H5, C6F5 and C5Me5, and a deuterated solvent's before its hyphen", () => {
    const split = labelUnitNames().filter((n) => apartAtCounts(n).length > 1).sort();
    expect(split.filter((n) => !/-d\d+$/.test(n))).toEqual(["C5Me5", "C6F5", "C6H5"]);
    expect(split.filter((n) => /-d\d+$/.test(n)).map((n) => written(labelRuns(n)))).toEqual(["DCE-d_4", "DMF-d_7", "DMSO-d_6", "THF-d_8", "acetone-d_6", "dioxane-d_8"]);
  });

  it("of the ligands' names, these hold a count: every other digit in one is set as it is written", () => {
    const set = LIGAND_UNITS.filter((n) => /\d/.test(n)).map((n) => written(labelRuns(n)));
    expect(set.filter((n) => n.includes("_")).sort()).toEqual(["C_5Me_5", "Me_4t-BuXPhos", "Me_4tBuXPhos", "P(2-furyl)_3", "SPhos-SO_3Na", "dF(CF_3)ppy"]);
  });

  it("a name of the chemist's own that is a formula too, and one that is none whole", () => {
    setCustomAbbreviations([{ label: "C6H4Br", smiles: "*c1ccc(Br)cc1", name: "4-bromophenyl" }, { label: "Zq1Ab2", smiles: "*CCO", name: "2-hydroxyethyl" }]);
    expect(drawn({ el: "C6H4Br" }, "right").set).toBe("C_6H_4Br");
    expect(apartAtCounts("Zq1Ab2")).toEqual(["Zq1Ab2"]);
  });
});
