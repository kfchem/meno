import { describe, expect, it } from "vitest";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import type { Model } from "../store/types";
import { checked, overOf, partFormula, readOf, untoldSaid, type Check } from "./checkStructures";

const none = new Set<Check>();
/** What the step says of a drawing, its options at their defaults but for those kept. */
const ofDrawing = (drawn: Model, keep: ReadonlySet<Check> = none) => checked(readOf(drawn), keep);
const of = (smiles: string, keep: ReadonlySet<Check> = none) => ofDrawing(drawnFromSmiles(smiles), keep);

const at = (id: number, el: string, x = 0, more: object = {}) => ({ id, el, x, y: 0, r: 0.9, ...more });
const bond = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1, more: object = {}) => ({ id, a, b, order, ...more });

describe("Check structures, Meno's", () => {
  it("keeps as drawn a structure with nothing to find", () => {
    for (const s of ["CCO", "c1ccncc1", "CC(=O)[O-]", "[NH3+]CC(=O)[O-]", "C[N+](=O)[O-]", "CS(C)=O", "[Na+]", "[Cl-]", "CB(C)C", "C[Zn]C", "Cl[Sn]Cl", "Cl[Pd](Cl)(<-P(C)(C)C)<-P(C)(C)C"]) {
      expect(of(s), s).toEqual({ as: "drawn" });
    }
  });

  it("finds, in turn, more than one part, an atom with too many bonds, a part with no electrons, a radical", () => {
    expect(of("[Na+].[Cl-]")).toEqual({ aside: "2 parts (a salt, or a mixture)", kind: "parts" });
    // (C with five bonds, an uncharged N with four)
    const five: Model = {
      atoms: [at(1, "C"), at(2, "C", 1.5), at(3, "N", 3), at(4, "C", 4.5), at(5, "C", 6), at(6, "C", 7.5)],
      bonds: [bond(11, 1, 2, 3), bond(12, 2, 3, 2), bond(13, 3, 4), bond(14, 3, 5)],
    };
    const joined = { atoms: five.atoms.slice(0, 5), bonds: five.bonds };
    expect(ofDrawing(joined)).toEqual({ aside: "an atom with more bonds than it can have (C, N)", kind: "valence" });
    expect(of("[H+]")).toEqual({ aside: "a part with no electrons (H+)", kind: "no electrons" });
    expect(of("[CH3]")).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
    expect(of("C[Sn](C)C")).toEqual({ aside: "a radical: unpaired electrons on Sn", kind: "radical" });
    // (the first found: a salt with a radical in it, a salt)
    expect(of("[CH3].[Na+]")).toMatchObject({ kind: "parts" });
    expect(of("[CH3].[Na+]", new Set<Check>(["parts"]))).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
  });

  it("finds an odd number of electrons with no atom to name, and says what the drawing does not say", () => {
    expect(of("C[Hg]")).toEqual({ aside: "a radical: an odd number of electrons, so at least one unpaired", kind: "radical" });
    // (a lone C atom; a carbene marked: a singlet's two a pair, a triplet's not)
    expect(of("[C]")).toEqual({ aside: "electrons in no bond on C: paired or not, the drawing does not say", kind: "radical or not" });
    const carbene = (radical?: "singlet" | "triplet"): Model => ({ atoms: [at(1, "C"), at(2, "C", 1.5, { hCount: 0, ...(radical ? { radical } : {}) }), at(3, "C", 3)], bonds: [bond(11, 1, 2), bond(12, 2, 3)] });
    expect(ofDrawing(carbene("singlet"))).toEqual({ as: "drawn" });
    expect(ofDrawing(carbene("triplet"))).toEqual({ aside: "a radical: unpaired electrons on C", kind: "radical" });
    expect(ofDrawing(carbene())).toMatchObject({ kind: "radical or not" });
  });

  it("keeps one it cannot tell a radical or not, and says so: a metal's own electrons, an R, a label it does not know", () => {
    expect(of("[Cu+2]")).toEqual({ as: "drawn", untold: ["Cu"] });
    expect(of("*c1ccccc1")).toMatchObject({ as: "drawn", untold: [expect.any(String)] });
    const unknown: Model = { atoms: [at(1, "C"), at(2, "Xyz", 1.5)], bonds: [bond(11, 1, 2)] };
    expect(ofDrawing(unknown)).toEqual({ as: "drawn", untold: ["Xyz"] });
    // (an R by its number, as it is drawn)
    expect(ofDrawing({ atoms: [at(1, "C"), at(2, "R#", 1.5, { rgroups: [1] })], bonds: [bond(11, 1, 2)] })).toEqual({ as: "drawn", untold: ["R1"] });
    // (not looked for: nothing said of it)
    expect(of("[Cu+2]", new Set<Check>(["radicals"]))).toEqual({ as: "drawn" });
  });

  it("counts an abbreviation as what it stands for, and says of a label alone there is nothing to check", () => {
    const labelled = (label: string): Model => ({ atoms: [at(1, "C"), at(2, label, 1.5)], bonds: [bond(11, 1, 2)] });
    for (const label of ["OMe", "NO2", "CO2H", "Ph", "SO2Me", "CF3"]) expect(ofDrawing(labelled(label)), label).toEqual({ as: "drawn" });
    expect(ofDrawing({ atoms: [at(1, "R")], bonds: [] })).toEqual({ aside: "no structure to check: R alone", kind: "unreadable" });
    expect(ofDrawing({ atoms: [at(1, "R#", 0, { rgroups: [2] })], bonds: [] })).toEqual({ aside: "no structure to check: R2 alone", kind: "unreadable" });
  });

  it("finds the rings of ferrocene their hydrogens, drawn bond by bond to the iron", () => {
    // (each C of a ring one H: none of them short of a bond)
    const ring = (from: number, y: number) => Array.from({ length: 5 }, (_, i) => ({ id: from + i, el: "C", x: 1.2 * Math.cos((2 * Math.PI * i) / 5), y: y + 0.4 * Math.sin((2 * Math.PI * i) / 5), r: 0.9 }));
    const rings = [1, 6].flatMap((s) => [2, 1, 2, 1, 1].map((order, i) => bond(20 + s + i, s + i, s + ((i + 1) % 5), order as 1 | 2)));
    const atoms = [...ring(1, 1.6), ...ring(6, -1.6), { id: 11, el: "Fe", x: 0, y: 0, r: 0.9 }];
    const spokes: Model = { atoms, bonds: [...rings, ...Array.from({ length: 10 }, (_, i) => bond(40 + i, i + 1, 11))] };
    expect(ofDrawing(spokes)).toEqual({ as: "drawn", untold: ["Fe"] });
    // (26 + 2 x (5 x 6 + 5))
    expect(readOf(spokes).pieces.map((p) => p.electrons)).toEqual([96]);
  });

  it("judges too many bonds by the one rule the page marks atoms by", () => {
    // ([Pd(allyl)Cl]2's bridge drawn with plain bonds: a chloride between two Pd lends a pair to the second)
    expect(of("Cl[Pd]1(<-P(C)(C)C)Cl[Pd](Cl)(<-P(C)(C)C)Cl1")).toEqual({ as: "drawn" });
    const chloronium: Model = { atoms: [at(1, "C"), at(2, "Cl", 1.5), at(3, "C", 3)], bonds: [bond(4, 1, 2), bond(5, 2, 3)] };
    expect(overOf(chloronium)).toEqual([{ el: "Cl" }]);
    expect(ofDrawing(chloronium)).toEqual({ aside: "an atom with more bonds than it can have (Cl)", kind: "valence" });
    const methoxy: Model = { atoms: [at(1, "C"), at(2, "OMe", 1.5)], bonds: [bond(4, 1, 2, 2)] };
    expect(overOf(methoxy)).toEqual([{ el: "O" }]);
    expect(overOf({ atoms: [at(1, "C"), at(2, "O", 1.5)], bonds: [bond(4, 1, 2, 2)] })).toEqual([]);
  });

  it("looks for none of what its options keep", () => {
    const all = "[H+].[CH3]";
    expect(of(all, new Set<Check>(["parts", "valence", "electrons", "radicals"]))).toEqual({ as: "drawn" });
    expect(of(all, new Set<Check>(["parts", "valence", "electrons"]))).toMatchObject({ kind: "radical" });
    expect(of(all, new Set<Check>(["parts", "valence"]))).toMatchObject({ aside: "a part with no electrons (H+)" });
  });

  it("adds to the step's line how many it could not tell radicals of, and what left it open", () => {
    expect(untoldSaid([{ as: "drawn" }, { aside: "2 parts", kind: "parts" }])).toBeNull();
    expect(untoldSaid([{ as: "drawn", untold: ["Fe"] }, { as: "drawn" }, { as: "drawn", untold: ["R", "Fe"] }])).toBe("2 not checked for radicals (Fe, R)");
    expect(untoldSaid([{ as: "drawn", untold: ["Fe", "Co", "Ni", "R"] }])).toBe("1 not checked for radicals (Fe, Co, Ni, others)");
  });

  it("writes a part as its formula: its elements in the order met, how many, and its charge", () => {
    expect(partFormula([{ el: "H", charge: 1 }])).toBe("H+");
    expect(partFormula([{ el: "He", charge: 2 }])).toBe("He2+");
    expect(partFormula([{ el: "C", charge: 0 }, { el: "H", charge: 0 }, { el: "H", charge: 0 }, { el: "O", charge: -1 }])).toBe("CH2O-");
  });
});
