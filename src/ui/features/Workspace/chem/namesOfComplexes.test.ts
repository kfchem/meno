/**
 * Complexes chemists call by a name of their own - ferrocene, cisplatin, Vaska's complex - and two silanes by their letters, read with no
 * service asked (lib/chem/reagents, lib/chem/labelOnBonds `nameAlone`). Known answers: each one's formula, and which donors are side by side
 * and which across the metal, as the name says it.
 */
import { describe, expect, it } from "vitest";
import { labelRead } from "../../../../lib/chem/abbreviationPlace";
import { MENO } from "../../../../lib/chem/style";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { templateFormula } from "../utils/templates";
import { complexPlaced } from "./cleanUp";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "./cipMarks";
import { identityOfStructure } from "./identityOf";
import { labelsReadOtherwise } from "./labelsSince";
import { resolve } from "./resolve";
import { allExpanded, atom, docOf, read, tie } from "./testdata/labelPlaces";
import { smilesDrawing } from "./fromSmiles";
import { measured } from "../../../../testing/timeouts";

const put = async (name: string): Promise<Model> => (await complexPlaced(namedDrawn(name)!, MENO)) as Model;
/** The donors across from each other round the metal as it is drawn, each pair by its elements: "Cl-N". */
function across(m: Model, metal: string): string[] {
  const at = m.atoms.find((a) => a.el === metal)!;
  const donors = m.bonds.flatMap((b) => (b.a === at.id ? [b.b] : b.b === at.id ? [b.a] : [])).map((id) => m.atoms.find((a) => a.id === id)!);
  const way = (a: { x: number; y: number }) => Math.atan2(a.y - at.y, a.x - at.x);
  return donors.flatMap((p, i) => donors.slice(i + 1).flatMap((q) => (Math.cos(way(p) - way(q)) < -0.9 ? [[p.el, q.el].sort().join("-")] : []))).sort();
}
const letters = (m: Model) => {
  const jobs = cipJobsOf(m, { atoms: m.atoms.map((a) => a.id), bonds: [] });
  return [...cipMarksFrom(jobs, jobs.map(cipAnswersOf)).centres.values()];
};

describe("a complex by its own name", () => {
  it.each([
    ["cisplatin", "Pt", "Cl2H6N2Pt", ["Cl-N", "Cl-N"]],
    ["transplatin", "Pt", "Cl2H6N2Pt", ["Cl-Cl", "N-N"]],
    ["carboplatin", "Pt", "C6H12N2O4Pt", ["N-O", "N-O"]],
    ["oxaliplatin", "Pt", "C8H14N2O4Pt", ["N-O", "N-O"]],
    // (its phosphines by name: its CO would stand between their phenyls)
    ["Vaska's complex", "Ir", "C37H30ClIrOP2", ["C-Cl", "PPh3-PPh3"]],
  ] as const)("%s has the donors its name says across the metal", async (name, metal, formula, pairs) => {
    const m = await put(name);
    expect([resolve(name, "molecule").readings[0].as, templateFormula(m), across(m, metal)]).toEqual(["label", formula, pairs]);
  }, measured(1_450));

  it("cisplatin and transplatin are two compounds, and neither is the formula alone, whose arrangement nobody said", async () => {
    const [cis, trans, bare] = (await Promise.all(["cisplatin", "transplatin"].map(put))).map((m) => identityOfStructure(m).text).concat(JSON.stringify(labelRead("PtCl2(NH3)2", [])!.arrangements ?? null));
    expect(cis).not.toBe(trans);
    expect(bare).toBe("null");
    // (and the formula with the word before it is each)
    expect([identityOfStructure(await put("cis-PtCl2(NH3)2")).text, identityOfStructure(await put("trans-PtCl2(NH3)2")).text]).toEqual([cis, trans]);
  });

  it("oxaliplatin's diamine is the (1R,2R) one", async () => {
    expect(letters(await put("oxaliplatin"))).toEqual(["R", "R"]);
    expect(letters((await smilesDrawing("N[C@@H]1CCCC[C@H]1N", MENO)) as Model)).toEqual(["R", "R"]);
  });

  it("ferrocene is iron bound by the middle of each ring, as Cp typed on both ends of an iron is", async () => {
    expect(resolve("Ferrocene", "molecule").readings[0]).toMatchObject({ label: "ferrocene", formula: "C10H10Fe" });
    const m = await put("ferrocene");
    expect([templateFormula(m), m.bonds.filter((b) => b.endpoints).map((b) => b.endpoints!.length)]).toEqual(["C10H10Fe", [5, 5]]);
    const typed: Model = { atoms: [atom(1, "Fe", 0, 0), atom(2, "Cp", 0, 1.8), atom(3, "Cp", 0, -1.8)], bonds: [tie(10, 1, 2), tie(11, 1, 3)] };
    expect(identityOfStructure(m).text).toBe(identityOfStructure(typed).text);
  });

  it("Wilkinson's catalyst says nothing of an arrangement: three alike and a chloride have one", () => {
    expect(resolve("Wilkinson's catalyst", "molecule").readings[0]).toMatchObject({ formula: "C54H45ClP3Rh" });
  });
});

describe("a silane by its letters", () => {
  it("TIS alone is triisopropylsilane first and the peptide of those letters after it; TiS is titanium's, no silane", () => {
    expect(resolve("TIS", "molecule").readings.map((r) => [r.as, r.formula])).toEqual([["label", "C9H22Si"], ["peptide", "C13H25N3O6"]]);
    expect(resolve("tis", "molecule").readings[0]).toMatchObject({ name: "triisopropylsilane" });
    for (const text of ["TiS", "NiS"]) expect(resolve(text, "molecule").readings).toEqual([]);
  });

  it("TMS alone on the page is tetramethylsilane in every place, as Quick Add has it, and the trimethylsilyl group on a bond", () => {
    const alone: Model = { atoms: [atom(1, "TMS", 0, 0)], bonds: [] };
    const drawn: Model = { atoms: [atom(1, "Si", 0, 0), atom(2, "C", 1.8, 0), atom(3, "C", -1.8, 0), atom(4, "C", 0, 1.8), atom(5, "C", 0, -1.8)], bonds: [tie(10, 1, 2), tie(11, 1, 3), tie(12, 1, 4), tie(13, 1, 5)] };
    expect(read(alone)).toEqual(read(drawn));
    expect(read(alone).formula).toBe("C4H12Si");
    expect(allExpanded(alone).atoms).toHaveLength(5);
    const on: Model = { atoms: [atom(1, "TMS", 0, 0), atom(2, "C", 1.8, 0)], bonds: [tie(10, 1, 2)] };
    expect([read(on).formula, read({ atoms: [atom(1, "TES", 0, 0)], bonds: [] }).formula]).toEqual(["C4H12Si", "C6H16Si"]);
    // (a page of an earlier version, where it was trimethylsilane, has it marked to be checked)
    expect([labelsReadOtherwise(docOf(alone).model)(alone.atoms[0]), labelsReadOtherwise(on)(on.atoms[0])]).toEqual([true, false]);
  });
});
