import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { massesOfDrawn } from "./massesOfDrawn";

const of = (part: Model) => {
  const m = massesOfDrawn(part);
  if ("why" in m) return [m.why];
  return [m.formula, "text" in m.weight ? m.weight.text : m.weight.why, "text" in m.exactMass ? m.exactMass.text : m.exactMass.why, ...m.ions.map((r) => `${r.ion} ${r.mz}${r.of ? ` of ${r.of}` : ""}`)];
};
const smiles = (s: string) => of(smilesUnplaced(s).model);
const atom = (id: number, el: string, more: object = {}) => ({ id, el, x: id, y: 0, ...more });
const drawn = (atoms: object[], bonds: object[] = []) => ({ atoms, bonds }) as unknown as Model;

describe("the masses of a structure drawn", () => {
  it("counts the hydrogens not drawn, and a zwitterion as a molecule", () => {
    // 2 x 1.00782503223 + 15.99491461957 = 18.01056468403
    expect(smiles("O")).toEqual(["H2O", "18.02", "18.0106", "[M+H]+ 19.0178", "[M+Na]+ 40.9998", "[M-H]- 17.0033"]);
    // 24 + 5.03912516115 + 14.00307400443 + 31.98982923914 = 75.03202840472
    expect(smiles("[NH3+]CC(=O)[O-]")).toEqual(["C2H5NO2", "75.07", "75.0320", "[M+H]+ 76.0393", "[M+Na]+ 98.0212", "[M-H]- 74.0248"]);
  });
  it("a salt by its ions of more than one atom, its exact mass the neutral compound's", () => {
    expect(smiles("[Na+].[Cl-]")).toEqual(["ClNa", "58.44", "57.9586"]);
    // 59.01330433583 + 22.9897692820 = 82.00307361783
    expect(smiles("CC(=O)[O-].[Na+]")).toEqual(["C2H3NaO2", "82.03", "82.0031", "M- 59.0139 of C2H3O2-"]);
    // 144 + 10 x 1.00782503223 + 126.9044719 = 280.9827222223 - electron
    expect(smiles("c1ccc(cc1)[I+]c1ccccc1.[Cl-]").slice(3)).toEqual(["M+ 280.9822 of C12H10I+"]);
  });
  it("a hydrochloride by its amine", () => {
    // C6H15N: 72 + 15.11737548345 + 14.00307400443 = 101.12044948788
    expect(smiles("CCN(CC)CC.Cl").slice(0, 1).concat(smiles("CCN(CC)CC.Cl").slice(3))).toEqual(["C6H16ClN", "[M+H]+ 102.1277 of C6H15N", "[M+Na]+ 124.1097 of C6H15N", "[M-H]- 100.1132 of C6H15N"]);
  });
  it("bromides, a boronic acid, tin and platinum by the isotope there is most of", () => {
    // 72 + 5.03912516115 + 78.9183376 = 155.95746276115; 72 + 4.03130012892 + 157.8366752 = 233.86797532892
    expect(smiles("Brc1ccccc1").slice(0, 3)).toEqual(["C6H5Br", "157.01", "155.9575"]);
    expect(smiles("Brc1ccc(Br)cc1").slice(0, 3)).toEqual(["C6H4Br2", "235.91", "233.8680"]);
    // 72 + 7.05477522561 + 11.00930536 + 31.98982923914 = 122.05390982475
    expect(smiles("OB(O)c1ccccc1").slice(0, 3)).toEqual(["C6H7BO2", "121.93", "122.0539"]);
    // 144 + 28.21910090244 + 119.90220163 = 292.12130253244
    expect(smiles("CCCC[SnH](CCCC)CCCC").slice(0, 3)).toEqual(["C12H28Sn", "291.07", "292.1213"]);
    // 6.04695019338 + 28.00614800886 + 69.937705364 + 194.9647917 = 298.95559526624
    expect(smiles("[NH3]->[Pt](<-[NH3])(Cl)Cl").slice(0, 3)).toEqual(["Cl2H6N2Pt", "300.05", "298.9556"]);
    expect(smiles("[O-][Tc](=O)(=O)=O.[Na+]")).toEqual(["NaO4Tc", "Tc has no standard atomic weight", "Tc has no most abundant isotope"]);
  });
  it("labels as the groups they name, and a ligand bound by its face without the star at its middle", () => {
    expect(of(drawn([atom(1, "C"), atom(2, "OTBS")], [{ id: 1, a: 1, b: 2, order: 1 }]))[0]).toBe("C7H18OSi");
    // ferrocene: 120 + 10.0782503223 + 55.93493633 = 186.01318665
    expect(of(drawn([atom(1, "Cp"), atom(2, "Fe"), atom(3, "Cp")], [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }])).slice(0, 3)).toEqual(["C10H10Fe", "186.04", "186.0132"]);
  });
  it("a repeat unit as often as it says, labels in it too; five waters are five of one", () => {
    const unit = (count: string) => ({ sgroups: [{ id: 9, type: "SRU", label: count }] });
    const chain = (count: string, el = "C") => drawn([atom(1, "C"), atom(2, el, unit(count)), atom(3, "C")], [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }]);
    expect(of(chain("4"))[0]).toBe("C6H14");
    expect(of(chain("3", "SiMe2"))[0]).toBe("C8H24Si3");
    expect(of(chain("n"))).toEqual(["How many times its repeat unit comes is not stated"]);
    const hydrate = of(drawn([atom(1, "C"), atom(2, "O"), atom(3, "O", unit("5"))], [{ id: 1, a: 1, b: 2, order: 1 }]));
    expect([hydrate[0], hydrate[3]]).toEqual(["CH14O6", "[M+H]+ 33.0335 of CH4O"]);
  });
  it("a radical, a dianion, nuclides named, and a complex drawn with its ions, by hand", () => {
    // 108 + 18 x 1.00782503223 + 14.00307400443 + 15.99491461957 = 156.13883920414
    expect(smiles("CC1(C)CCCC(C)(C)N1[O]").slice(0, 4)).toEqual(["C9H18NO", "156.25", "156.1388", "[M+H]+ 157.1461"]);
    // 31.9720711744 + 4 x 15.99491461957 = 95.95172965268, two electrons more, over two
    expect(smiles("[O-]S(=O)(=O)[O-]")).toEqual(["O4S-2", "96.06", "95.9528", "M2- 47.9764"]);
    // 12 + 13.00335483507 + 1.00782503223 + 3 x 2.01410177812 + 31.98982923914 = 64.0433144408
    expect(smiles("[2H]C([2H])([2H])[13C](=O)O").slice(0, 4)).toEqual(["C[13C]HD3O2", "64.06", "64.0433", "[M+H]+ 65.0506"]);
    // 120 + 14.10955045122 + 62.92959772 + 63.97965847828 = 261.0188066495
    expect(smiles("[Cu+2].CC([O-])=CC(C)=O.CC([O-])=CC(C)=O")).toEqual(["C10H14CuO4", "261.76", "261.0188"]);
    // (tris(bipyridine)ruthenium drawn as ions with no bond to the metal: no row for bipyridine alone; beside sodium an acid's ion has its own)
    expect(smiles("[Ru+2].[Cl-].[Cl-].c1ccc(nc1)-c1ccccn1.c1ccc(nc1)-c1ccccn1.c1ccc(nc1)-c1ccccn1").filter((row) => /^(M|\[M)/.test(row))).toEqual([]);
    expect(smiles("[Na+].CC(=O)[O-]").filter((row) => /^(M|\[M)/.test(row))).toEqual(["M- 59.0139 of C2H3O2-"]);
  });
  it("a metal's ion and two rings with a charge each, bound by their faces, as one molecule", () => {
    const at = [0, 1, 2, 3, 4];
    const ring = (f: number) => at.map((i) => ({ id: 100 + f + i, a: f + i, b: f + ((i + 1) % 5), order: i === 1 || i === 3 ? 2 : 1 }));
    const carbons = (f: number) => at.map((i) => atom(f + i, "C", i ? {} : { charge: -1 }));
    const face = (star: number, f: number) => ({ id: star, a: star, b: 20, order: 1, attach: "all", endpoints: at.map((i) => f + i) });
    const sandwich = drawn([...carbons(1), ...carbons(6), atom(11, "*"), atom(12, "*"), atom(20, "Fe", { charge: 2 })], [...ring(1), ...ring(6), face(11, 1), face(12, 6)]);
    // 186.0131866523 + 1.00782503223 - 0.00054857991 = 187.02046310462
    expect(of(sandwich).slice(0, 4)).toEqual(["C10H10Fe", "186.04", "186.0132", "[M+H]+ 187.0205"]);
  });
  it("says in one sentence why there is none", () => {
    expect(smiles("*C")).toEqual(["R has no formula"]);
    expect(of(drawn([atom(1, "C"), atom(2, "R#", { rgroups: [1] })], [{ id: 1, a: 1, b: 2, order: 1 }]))).toEqual(["R1 has no formula"]);
    expect(of(drawn([atom(1, "C"), atom(2, "X")], [{ id: 1, a: 1, b: 2, order: 1 }]))).toEqual(["X has no formula"]);
    const ring = [1, 2, 3, 4, 5, 6];
    const anyOf = drawn([...ring.map((id) => atom(id, "C")), atom(7, "*"), atom(8, "C")], [...ring.map((a) => ({ id: a, a, b: (a % 6) + 1, order: a % 2 ? 2 : 1 })), { id: 9, a: 7, b: 8, order: 1, endpoints: ring, attach: "any" }]);
    expect(of(anyOf)).toEqual(["A bond goes to any of several atoms, so the hydrogens are not known"]);
    expect(of(drawn([atom(1, "C"), atom(2, "L", { list: { elements: ["N", "O"] } })], [{ id: 1, a: 1, b: 2, order: 1 }]))).toEqual(["A query has no one formula"]);
  });
});
