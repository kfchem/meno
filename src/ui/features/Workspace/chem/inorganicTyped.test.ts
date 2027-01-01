// The mineral acids and the inorganic formulas chemists type, and their names: each drawn as the compound it is, its bonds, charges and H
// written here by hand (docs/EDITOR-2D.md, *Quick Add*; docs/CTFILE.md).
import { describe, expect, it } from "vitest";
import { standardWeight } from "../../../../lib/chem/isotopes";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { implicitHydrogens } from "../../../../lib/chem/perception/hydrogens";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { labelReading } from "../utils/labelTyping";
import { resolve } from "./resolve";

/** Each atom: its element, its H and its charge, then its bonds' orders by the element at the other end, in order. */
const atomsOf = (g: GroupStructure) =>
  g.atoms
    .map((a, i) => {
      const own = g.bonds.filter((b) => b.a1 === i || b.a2 === i);
      // (none said where it is what the bonds leave)
      const hs = a.hs ?? implicitHydrogens(a.el, own.reduce((n, b) => n + b.order, 0), a.charge ?? 0);
      const bonds = own.map((b) => `${g.atoms[b.a1 === i ? b.a2 : b.a1].el}${b.order}`).sort();
      const charge = a.charge ? `${Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}${a.charge > 0 ? "+" : "-"}` : "";
      return [`${a.el}${hs ? `H${hs > 1 ? hs : ""}` : ""}${charge}`, ...bonds].join(" ");
    })
    .sort();
const of = (text: string) => resolve(text, "molecule").readings.find((r) => r.as === "label");
const times = (n: number, atom: string) => Array<string>(n).fill(atom);

/** Formula, its atoms, its molar mass in g/mol, its names. */
const TABLE: [string, string[], number, ...string[]][] = [
  // (an N of four bonds and one +: no N of five)
  ["HNO3", ["N+ O1 O1 O2", "O N2", "O- N1", "OH N1"], 63.01, "nitric acid"],
  ["HNO2", ["N O1 O2", "O N2", "OH N1"], 47.01, "nitrous acid"],
  ["H2SO4", ["O S2", "O S2", "OH S1", "OH S1", "S O1 O1 O2 O2"], 98.07, "sulfuric acid", "sulphuric acid"],
  ["H3PO4", ["O P2", ...times(3, "OH P1"), "P O1 O1 O1 O2"], 97.99, "phosphoric acid", "orthophosphoric acid"],
  ["HClO4", ["Cl O1 O2 O2 O2", ...times(3, "O Cl2"), "OH Cl1"], 100.45, "perchloric acid"],
  ["HF", ["FH"], 20.01, "hydrofluoric acid", "hydrogen fluoride"],
  ["HCl", ["ClH"], 36.46, "hydrochloric acid", "hydrogen chloride"],
  ["HBr", ["BrH"], 80.91, "hydrobromic acid", "hydrogen bromide"],
  ["HI", ["IH"], 127.91, "hydroiodic acid", "hydrogen iodide"],
  // (a proton and a complex anion: no H on a B of four bonds)
  ["HBF4", ["B- F1 F1 F1 F1", ...times(4, "F B1"), "H+"], 87.81, "tetrafluoroboric acid", "fluoroboric acid"],
  ["HPF6", [...times(6, "F P1"), "H+", "P- F1 F1 F1 F1 F1 F1"], 145.97, "hexafluorophosphoric acid"],
  ["H2O2", ["OH O1", "OH O1"], 34.01, "hydrogen peroxide"],
  ["NH4Cl", ["Cl-", "NH4+"], 53.49, "ammonium chloride"],
  ["NaHCO3", ["C O1 O1 O2", "Na+", "O C2", "O- C1", "OH C1"], 84.01, "sodium bicarbonate", "sodium hydrogen carbonate"],
  ["Na2SO4", ["Na+", "Na+", "O S2", "O S2", "O- S1", "O- S1", "S O1 O1 O2 O2"], 142.04, "sodium sulfate", "sodium sulphate"],
  ["MgSO4", ["Mg2+", "O S2", "O S2", "O- S1", "O- S1", "S O1 O1 O2 O2"], 120.36, "magnesium sulfate"],
  ["Na2S2O3", ["Na+", "Na+", "O S2", "O- S1", "O- S1", "S O1 O1 O2 S2", "S S2"], 158.1, "sodium thiosulfate", "sodium thiosulphate"],
  // (manganese +7, chromium +6, osmium +8, iodine +7)
  ["KMnO4", ["K+", "Mn O1 O2 O2 O2", ...times(3, "O Mn2"), "O- Mn1"], 158.03, "potassium permanganate"],
  ["CrO3", ["Cr O2 O2 O2", ...times(3, "O Cr2")], 99.99, "chromium trioxide"],
  ["OsO4", [...times(4, "O Os2"), "Os O2 O2 O2 O2"], 254.23, "osmium tetroxide"],
  ["NaIO4", ["I O1 O2 O2 O2", "Na+", ...times(3, "O I2"), "O- I1"], 213.89, "sodium periodate"],
  ["SOCl2", ["Cl S1", "Cl S1", "O S2", "S Cl1 Cl1 O2"], 118.97, "thionyl chloride"],
  ["POCl3", [...times(3, "Cl P1"), "O P2", "P Cl1 Cl1 Cl1 O2"], 153.32, "phosphoryl chloride", "phosphorus oxychloride"],
  ["PCl5", [...times(5, "Cl P1"), "P Cl1 Cl1 Cl1 Cl1 Cl1"], 208.22, "phosphorus pentachloride"],
  ["BBr3", ["B Br1 Br1 Br1", ...times(3, "Br B1")], 250.52, "boron tribromide"],
];

const massOf = (formula: string) => [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((sum, [, el, n]) => sum + standardWeight(el)! * Number(n || 1), 0);

describe("an inorganic formula typed", () => {
  it.each(TABLE)("%s is the compound it says, and so are its names", (formula, atoms, mass, ...names) => {
    for (const text of [formula, ...names]) {
      const r = of(text);
      expect(r?.as === "label" ? [r.label, atomsOf(r.group)] : null, text).toEqual([formula, atoms]);
      const g = (r as { group: GroupStructure }).group;
      expect(g.atoms.reduce((n, a) => n + (a.charge ?? 0), 0), text).toBe(0);
      expect(massOf((r as { formula: string }).formula), text).toBeCloseTo(mass, 1);
      expect(massOf(formula), text).toBeCloseTo(mass, 1);
    }
  });

  it("is given its case typed in small letters, on the page and on an atom, but for hf and hi, hafnium's symbol and a word", () => {
    for (const [formula, atoms] of TABLE) {
      if (formula === "HF" || formula === "HI") continue;
      const r = of(formula.toLowerCase());
      expect(r?.as === "label" ? [r.label, atomsOf(r.group)] : null, formula).toEqual([formula, atoms]);
      expect(keptLabel(formula.toLowerCase(), labelReading)).toBe(formula);
    }
    expect([of("hf"), of("hi")]).toEqual([undefined, undefined]);
  });
});
