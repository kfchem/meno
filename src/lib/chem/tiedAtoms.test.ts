import { describe, expect, it } from "vitest";
import { tiedAtoms } from "./tiedAtoms";

// Which atom of a formula each atom of its molecule in 3D is: known by hand, the formula's atoms named as the molecule's are ("H2" the
// hydrogen numbered 2, "D1" a deuterium).

type Bond = [string, string];
const el = (name: string) => name.replace(/\d+$/, "");
const molecule = (names: string[], bonds: Bond[]) => ({ atoms: names.map((n) => ({ el: el(n) })), bonds: bonds.map(([p, q]) => ({ a1: names.indexOf(p), a2: names.indexOf(q) })) });
/** A formula of some of a molecule's atoms, its ids no places: a deuterium an H of mass 2, as a file is read. */
const formula = (names: string[], bonds: Bond[]) => ({
  atoms: names.map((n, k) => ({ id: 40 + 3 * k, ...(el(n) === "D" ? { el: "H", isotope: 2 } : el(n) === "T" ? { el: "H", isotope: 3 } : { el: el(n) }) })),
  bonds: bonds.filter(([p, q]) => names.includes(p) && names.includes(q)).map(([p, q]) => ({ a: 40 + 3 * names.indexOf(p), b: 40 + 3 * names.indexOf(q) })),
});
/** For each atom of the molecule, the name of the formula's it is tied to. */
const tied = (names: string[], bonds: Bond[], drawn: string[], drawnBonds = bonds) => tiedAtoms(molecule(names, bonds), formula(drawn, drawnBonds)).map((k) => (k == null ? null : drawn[k]));
/** As it is known to be: each atom the formula has to itself, any other to none. */
const own = (names: string[], drawn: string[]) => names.map((n) => (drawn.includes(n) ? n : null));

/** Ethanimine, CH3-CH=NH: the hydrogen on its nitrogen says which side its methyl is on, and is drawn. */
const IMINE: Bond[] = [["C1", "C2"], ["C2", "N1"], ["C1", "H1"], ["C1", "H2"], ["C1", "H3"], ["C2", "H4"], ["N1", "H5"]];

describe("the atoms of a molecule in 3D, tied to its formula's", () => {
  it("are each their own where the formula has no hydrogen, wherever the molecule has its own", () => {
    const bonds: Bond[] = [["C1", "O1"], ["C1", "H1"], ["C1", "H2"], ["C1", "H3"], ["O1", "H4"]];
    for (const names of [["C1", "O1", "H1", "H2", "H3", "H4"], ["H4", "O1", "C1", "H1", "H2", "H3"], ["H1", "H2", "H3", "C1", "H4", "O1"]]) {
      const drawn = names.filter((n) => el(n) !== "H");
      expect(tied(names, bonds, drawn), names.join(" ")).toEqual(own(names, drawn));
    }
  });

  it("are each their own in an imine, the hydrogen on its nitrogen too and no other: in every order of its atoms", () => {
    const names = ["C1", "C2", "N1", "H1", "H4", "H5"];
    const orders = (left: string[]): string[][] => (left.length ? left.flatMap((n, i) => orders([...left.slice(0, i), ...left.slice(i + 1)]).map((o) => [n, ...o])) : [[]]);
    const all = orders(names);
    expect(all).toHaveLength(720);
    for (const order of all) {
      const drawn = order.filter((n) => el(n) !== "H" || n === "H5");
      expect(tied(order, IMINE.filter((b) => b.every((n) => names.includes(n))), drawn), order.join(" ")).toEqual(own(order, drawn));
    }
  });

  it.each<[string, string[], Bond[], string[]]>([
    ["H2 first", ["H1", "H2", "C1", "C2", "O1"], [["H1", "H2"], ["C1", "C2"], ["C2", "O1"]], ["H1", "H2", "C1", "C2", "O1"]],
    ["H2 last", ["C1", "C2", "O1", "H1", "H2"], [["H1", "H2"], ["C1", "C2"], ["C2", "O1"]], ["C1", "C2", "O1", "H1", "H2"]],
    ["two H2, one apart, beside water", ["H1", "O1", "H2", "H3", "H4", "H5", "H6"], [["H1", "H5"], ["H2", "H3"], ["O1", "H4"], ["O1", "H6"]], ["H1", "O1", "H2", "H3", "H5"]],
    ["a proton beside an acetate", ["H1", "O1", "C1", "H2", "O2", "C2"], [["C1", "O1"], ["C1", "O2"], ["C1", "C2"], ["C2", "H2"]], ["H1", "O1", "C1", "O2", "C2"]],
    ["a hydride on a metal beside its ammonia", ["H1", "H2", "Pt1", "N1", "Cl1"], [["H1", "N1"], ["H2", "Pt1"], ["Pt1", "N1"], ["Pt1", "Cl1"]], ["H2", "Pt1", "N1", "Cl1"]],
    ["one between two metals and one on each", ["H1", "Mo1", "H2", "Mo2", "H3"], [["H1", "Mo1"], ["H2", "Mo1"], ["H2", "Mo2"], ["H3", "Mo2"], ["Mo1", "Mo2"]], ["H1", "Mo1", "H2", "Mo2", "H3"]],
    ["HD beside ethene", ["D1", "C1", "H1", "H2", "C2"], [["D1", "H1"], ["C1", "C2"], ["C1", "H2"]], ["D1", "C1", "H1", "C2"]],
    ["deuterium and tritium beside a hydrogen of the same carbon", ["H1", "D1", "T1", "C1", "Cl1"], [["C1", "H1"], ["C1", "D1"], ["C1", "T1"], ["C1", "Cl1"]], ["D1", "T1", "C1", "Cl1"]],
  ])("are each their own with the hydrogens a formula keeps: %s", (_, names, bonds, drawn) => {
    expect(tied(names, bonds, drawn)).toEqual(own(names, drawn));
    // (and whichever way round, and in whichever order, the formula lists its bonds)
    expect(tied(names, bonds, drawn, bonds.map(([p, q]): Bond => [q, p]).reverse())).toEqual(own(names, drawn));
  });

  it("are tied to none where the formula has other heavy atoms: one fewer, one more, or another element", () => {
    const names = ["H1", "C1", "O1", "N1"];
    const bonds: Bond[] = [["C1", "O1"], ["C1", "N1"], ["N1", "H1"]];
    expect(tied(names, bonds, ["C1", "O1", "N1"])).toEqual([null, "C1", "O1", "N1"]);
    for (const drawn of [["C1", "O1"], ["C1", "O1", "N1", "N2"], ["C1", "N1", "O1"], ["C1", "O1", "S1"], []]) expect(tied(names, bonds, drawn), drawn.join(" ")).toEqual([null, null, null, null]);
  });

  it("leave a hydrogen untied where the formula has one of two alike: which it is, is not known", () => {
    const names = ["H1", "H2", "N1", "C1"];
    const bonds: Bond[] = [["N1", "H1"], ["N1", "H2"], ["N1", "C1"]];
    expect(tied(names, bonds, ["H2", "N1", "C1"])).toEqual([null, null, "N1", "C1"]);
    expect(tied(names, bonds, ["H1", "H2", "N1", "C1"])).toEqual(["H1", "H2", "N1", "C1"]);
  });
});
