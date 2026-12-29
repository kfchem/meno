/**
 * What a formula's square brackets say (docs/CTFILE.md): a hydroxide in them is on the metal, a nitrate may be; and an anion with its charge
 * left out is no neutral compound. Each formula, charge and neighbour is written by hand.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import type { Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
import { partFormula } from "./formulasWritten";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";

const STYLE = STYLE_PRESETS[0].style;

async function typed(text: string): Promise<Model> {
  const [first] = resolve(text, "molecule").readings;
  if (first?.as !== "label") throw new Error(`${text}: ${first?.as ?? "nothing"}`);
  return labelsDrawnOut(await namedArriving(first.label, STYLE));
}

const charges = (m: Model) => m.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.charge}`] : [])).sort().join(" ");

/** What is bonded to the atom of `el`, each with its bond's order where it is no single one. */
function round(m: Model, el: string): string {
  const at = m.atoms.find((a) => a.el === el)!.id;
  const els = new Map(m.atoms.map((a) => [a.id, a.el]));
  return m.bonds.flatMap((b) => (b.a === at || b.b === at ? [`${els.get(b.a === at ? b.b : b.a)}${b.order === 1 ? "" : b.order}`] : [])).sort().join(" ");
}

describe("a complex ion with hydroxides or nitrates in its brackets", () => {
  // (by hand: osmium(VI) with two oxo and four hydroxides, two charges; the dihydrate as it is written: an osmate, OsO4 2-, and two waters)
  it.each([
    ["K2[OsO2(OH)4]", "H4K2O6Os", "K1 K1 Os-2", "Os", "O O O O O2 O2"],
    ["[OsO2(OH)4]2-", "H4O6Os 2-", "Os-2", "Os", "O O O O O2 O2"],
    ["K2OsO4.2H2O", "H4K2O6Os", "K1 K1 O-1 O-1", "Os", "O O O2 O2"],
    ["[Pt(OH)6]2-", "H6O6Pt 2-", "Pt-2", "Pt", "O O O O O O"],
    ["[Co(NH3)5(OH)]2+", "CoH16N5O 2+", "Co2", "Co", "N N N N N O"],
    ["(NH4)2[Ce(NO3)6]", "CeH8N8O18", "Ce4 N1 N1 N1 N1 N1 N1 N1 N1 O-1 O-1 O-1 O-1 O-1 O-1 O-1 O-1 O-1 O-1 O-1 O-1", "Ce", ""],
    ["[Cu(py)4](NO3)2", "C20H20CuN6O6", "Cu2 N1 N1 O-1 O-1 O-1 O-1", "Cu", "N N N N"],
  ])("%s", async (text, formula, charged, el, on) => {
    const m = await typed(text);
    expect(partFormula(m)).toBe(formula);
    expect(charges(m)).toBe(charged);
    expect(round(m, el)).toBe(on);
  }, 30000);

  it("two rhodiums share two hydroxides, as they share two methoxides", async () => {
    const m = await typed("[Rh(cod)(OH)]2");
    expect(partFormula(m)).toBe("C16H26O2Rh2");
    expect(m.atoms.filter((a) => a.el === "O").map((o) => m.bonds.filter((b) => b.a === o.id || b.b === o.id).length)).toEqual([2, 2]);
  }, 30000);

  it("the cerium salt by its formula is the compound its short name is", async () => {
    expect(identityOfDrawn(await typed("(NH4)2[Ce(NO3)6]")).text).toBe(identityOfDrawn(await typed("CAN")).text);
  }, 30000);

  it("a nitrate in the brackets may be on the metal or beside it: the label stays, its atoms known", async () => {
    const s = abbreviationStructure("[Cu(phen)(NO3)2]")!;
    expect(s.untold).toBe(true);
    // (by hand: copper, phenanthroline's C12H8N2 and two NO3)
    const count = (el: string) => s.atoms.filter((a) => a.el === el).length;
    expect([count("Cu"), count("C"), count("N"), count("O")]).toEqual([1, 12, 4, 6]);
    const put = await namedArriving("[Cu(phen)(NO3)2]", STYLE);
    expect([put.atoms.map((a) => a.el), put.bonds]).toEqual([["[Cu(phen)(NO3)2]"], []]);
  });

  it("an anion with its charge left out is words, no aluminium with four chlorides", () => {
    for (const el of ["[AlCl4]", "AlCl4", "[Al(OH)4]", "[BF4]", "[PF6]"]) {
      expect(resolve(el, "molecule").readings, el).toEqual([]);
      const label = { atoms: [{ id: 1, x: 0, y: 0, el, r: 0 }], bonds: [] };
      expect(labelsDrawnOut(label), el).toEqual(label);
    }
  });

  it("a hydroxide beside other groups with no brackets about them, and nitrosyls, are read as before", async () => {
    expect(resolve("Cu(OH)Cl", "molecule").readings).toEqual([]);
    expect(round(await typed("[Fe(CN)5(NO)]2-"), "Fe")).toBe("C C C C C N");
    expect(round(await typed("Co(CO)3(NO)"), "Co")).toBe("C C C N");
  }, 30000);
});
