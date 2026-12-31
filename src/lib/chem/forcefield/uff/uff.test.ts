/**
 * The Universal Force Field against what its own paper prints (A. K. Rappe et al., J. Am. Chem. Soc. 1992, 114, 10024-10035): its worked
 * numbers, its barriers (Table II) and its geometries (Figures 4 to 6); then what every force field must do.
 */
import { describe, expect, it } from "vitest";
import type { FieldMolecule } from "../field";
import { angleAt, atRest, between, built, made, moleculeOf, scattered, stream, type Step } from "../places.fixtures";
import { ELECTRONEGATIVITY } from "./electronegativities";
import { bending, bendOf, invertingOf, naturalLength, stretching, turningOf } from "./parameters";
import { UFF_TYPES } from "./table";
import { uffTypes } from "./types";
import { uff } from "./index";

const type = (name: string) => UFF_TYPES.get(name)!;
const chi = (a: string, b: string): [number, number] => [ELECTRONEGATIVITY[a], ELECTRONEGATIVITY[b]];
/** A stand-in for a metal's electronegativity, which is not in print: a number of the tests' own. */
const WITH_METALS = { ...ELECTRONEGATIVITY, Pt: 5, Co: 5, Fe: 5, Ti: 5, Zn: 5 };

/** Three hydrogens (or fewer) on atom `on`, seen from `from`, the first turned by `turn` from `past`. */
const hydrogens = (on: number, from: number, past: number | undefined, turn: number, count = 3, length = 1.11): Step[] =>
  Array.from({ length: count }, (_, k): Step => ["H", on, length, from, 109.5, past, turn + 120 * k]);

describe("the paper's own numbers", () => {
  it("gives the lengths and constants worked in its text", () => {
    // Si-O in (Cl3Si)2O 1.592 A, its electronegativity's correction 0.0533; an amide's C-N 1293 kcal/mol/A^2
    const siO = naturalLength(type("Si3"), type("O_3_z"), 1, chi("Si", "O"));
    expect(siO).toBeCloseTo(1.592, 3);
    expect(1.117 + 0.528 - siO).toBeCloseTo(0.0533, 4);
    const amide = naturalLength(type("C_R"), type("N_R"), 1.41, chi("C", "N"));
    expect(stretching(type("C_R"), type("N_R"), amide)).toBeCloseTo(1293, 0);
    // (an amide's C-N-C is printed as 105.5: half of what equation 13 gives, and the geometries below come out by the whole of it)
    expect(bending(type("C_R"), type("N_R"), type("C_3"), amide, naturalLength(type("N_R"), type("C_3"), 1, chi("N", "C"))) / 2).toBeCloseTo(105.5, 1);
  });

  it("has an angle's lowest energy, 0, at its natural angle, curved by its constant, whatever its form", () => {
    for (const name of ["C_3", "O_3", "C_R", "C_1", "Pt4+2", "Fe6+2", "Bi3+3", "O_3_z", "P_3+3"]) {
      const at = (degrees: number) => bendOf(type(name)).reduce((s, c, k) => s + c * Math.cos((degrees * Math.PI) / 180) ** k, 0);
      const [best, by] = [type(name).angle, 0.01];
      expect(at(best), name).toBeCloseTo(0, 12);
      expect((at(best + by) + at(best - by)) / ((by * Math.PI) / 180) ** 2, name).toBeCloseTo(1, 4);
    }
  });

  it("lets a square or octahedral metal's bonds lie across from each other", () => {
    for (const name of ["Pt4+2", "Fe6+2"]) expect(bendOf(type(name)).reduce((s, c, k) => s + c * (-1) ** k, 0)).toBeCloseTo(0, 12);
  });

  it("gives a turn its barrier by the two atoms and their bond's order", () => {
    const [c3, c2, cR, s4, zn] = ["C_3", "C_2", "C_R", "S_3+4", "Zn3+2"].map(type);
    // (equation 17: 5 sqrt(2 x 2) = 10 for a single bond, and 1 + 4.18 ln 2 of it for a double one)
    expect(turningOf(c3, c2, c2, c3, 1, true)).toEqual({ barrier: 10, fold: 2, best: 1 });
    expect(turningOf(c3, c2, c2, c3, 2, false)!.barrier).toBeCloseTo(38.97, 2);
    // (an atom of oxygen's column beside a trigonal one: square to its plane)
    expect(turningOf(c3, s4, cR, cR, 1, true)).toEqual({ barrier: 5 * Math.sqrt(1.25 * 2), fold: 2, best: -1 });
    expect(turningOf(c3, c3, c2, c2, 1, false)).toEqual({ barrier: 1, fold: 6, best: 1 });
    expect(turningOf(c3, c3, zn, c3, 1, false)).toBeNull();
    expect(turningOf(c3, c3, type("C_1"), type("N_1"), 1, false)).toBeNull();
  });

  it("shares an atom's inversion among its three bonds, a carbonyl's stiffer", () => {
    // (three bonds alike, each at one angle to the plane of the other two: K (1 - cos w) in all)
    for (const [far, order, constant] of [["O", 2, 50], ["C", 2, 6]] as const) {
      const { molecule, x } = built([["C"], [far, 0, 1.2, undefined, 0, undefined, 0, order], ["H", 0, 1.2, 1, 110], ["H", 0, 1.2, 1, 110, 2, 121.32]]);
      const cos = -Math.cos((110 * Math.PI) / 180) / Math.cos((55 * Math.PI) / 180);
      expect(made(uff(molecule)).parts(x).inversions).toBeCloseTo(constant * (1 - cos), 2);
    }
    expect("refused" in uff(moleculeOf("[c-]1ccccc1"))).toBe(false);
  });

  it("has phosphine climb 22 kcal/mol to its plane", () => {
    const { constant, c0, c1, c2 } = invertingOf(type("P_3+3"), false)!;
    expect(constant * (c0 + c1 + c2)).toBeCloseTo(22, 10);
    expect(invertingOf(type("N_3"), false)).toBeNull();
  });

  // (each barrier the least energy with the turn held by the molecule's own symmetry, over the least of all)
  it.each<[string, number, number, (turn: number) => Step[], number, number]>([
    ["CH3-CH3", 2.9, 0.01, (t) => [["C"], ["C", 0, 1.53], ...hydrogens(0, 1, undefined, 0), ...hydrogens(1, 0, 2, t)], 60, 0],
    ["CH3-SiH3", 1.7, 0.06, (t) => [["C"], ["Si", 0, 1.86], ...hydrogens(0, 1, undefined, 0), ...hydrogens(1, 0, 2, t, 3, 1.47)], 60, 0],
    ["CH3-OH", 1.0, 0.05, (t) => [["C"], ["O", 0, 1.41], ["H", 1, 0.99, 0, 106], ...hydrogens(0, 1, 2, t)], 60, 0],
    ["CH3-SH", 1.3, 0.05, (t) => [["C"], ["S", 0, 1.8], ["H", 1, 1.4, 0, 95], ...hydrogens(0, 1, 2, t)], 60, 0],
    ["trans HS-SH", 6.8, 0.05, (t) => [["S"], ["S", 0, 2.1], ["H", 0, 1.4, 1, 95], ["H", 1, 1.4, 0, 95, 2, t]], 90, 180],
    ["cis HS-SH", 7.2, 0.05, (t) => [["S"], ["S", 0, 2.1], ["H", 0, 1.4, 1, 95], ["H", 1, 1.4, 0, 95, 2, t]], 90, 0],
    ["trans HO-OH", 1.7, 0.1, (t) => [["O"], ["O", 0, 1.3], ["H", 0, 0.99, 1, 106], ["H", 1, 0.99, 0, 106, 2, t]], 100, 180],
    ["cis HO-OH", 6.6, 0.1, (t) => [["O"], ["O", 0, 1.3], ["H", 0, 0.99, 1, 106], ["H", 1, 0.99, 0, 106, 2, t]], 100, 0],
    ["acetaldehyde", 0.83, 0.01, (t) => [["C"], ["C", 0, 1.49], ["O", 1, 1.22, 0, 120, undefined, 0, 2], ["H", 1, 1.09, 0, 120, 2, 180], ...hydrogens(0, 1, 2, t)], 0, 60],
  ])("%s turns over %f kcal/mol", (_, printed, within, steps, low, high) => {
    const at = (turn: number) => {
      const { molecule, x } = built(steps(turn));
      return atRest(made(uff(molecule)), x);
    };
    expect(Math.abs(at(high) - at(low) - printed)).toBeLessThan(within);
  });

  it.each<[string, Step[], [number, number, number][], [number, number, number, number][]]>([
    ["propane", [["C"], ["C", 0, 1.53], ["C", 1, 1.53, 0, 112], ...hydrogens(0, 1, 2, 60), ...hydrogens(1, 0, 2, 120, 2), ...hydrogens(2, 1, 0, 60)], [[0, 1, 1.526]], [[0, 1, 2, 111.3]]],
    ["dimethylamine", [["C"], ["N", 0, 1.46], ["C", 1, 1.46, 0, 110], ["H", 1, 1.05, 0, 108, 2, 120], ...hydrogens(0, 1, 2, 60), ...hydrogens(2, 1, 0, 60)], [[0, 1, 1.464]], [[0, 1, 2, 110.2]]],
    ["trimethylamine", [["C"], ["N", 0, 1.46], ["C", 1, 1.46, 0, 110], ["C", 1, 1.46, 0, 110, 2, 120], ...hydrogens(0, 1, 2, 60), ...hydrogens(2, 1, 0, 60), ...hydrogens(3, 1, 0, 60)], [[0, 1, 1.471]], [[0, 1, 2, 110]]],
    ["dimethyl ether", [["C"], ["O", 0, 1.41], ["C", 1, 1.41, 0, 110], ...hydrogens(0, 1, 2, 60), ...hydrogens(2, 1, 0, 60)], [[0, 1, 1.41]], [[0, 1, 2, 109.2]]],
    ["propene", [["C"], ["C", 0, 1.34, undefined, 0, undefined, 0, 2], ["C", 1, 1.5, 0, 122], ["H", 0, 1.09, 1, 120, 2, 0], ["H", 0, 1.09, 1, 120, 2, 180], ["H", 1, 1.09, 0, 120, 2, 180], ...hydrogens(2, 1, 0, 0)], [[0, 1, 1.336], [1, 2, 1.5]], [[0, 1, 2, 122]]],
    ["butadiene", [["C"], ["C", 0, 1.33, undefined, 0, undefined, 0, 2], ["C", 1, 1.47, 0, 121], ["C", 2, 1.33, 1, 121, 0, 180, 2], ["H", 0, 1.09, 1, 120, 2, 0], ["H", 0, 1.09, 1, 120, 2, 180], ["H", 1, 1.09, 0, 120, 2, 180], ["H", 2, 1.09, 3, 120, 1, 180], ["H", 3, 1.09, 2, 120, 1, 0], ["H", 3, 1.09, 2, 120, 1, 180]], [[0, 1, 1.33], [1, 2, 1.471]], [[0, 1, 2, 121.1]]],
    ["acrolein", [["C"], ["C", 0, 1.33, undefined, 0, undefined, 0, 2], ["C", 1, 1.47, 0, 121], ["O", 2, 1.22, 1, 121, 0, 180, 2], ["H", 0, 1.09, 1, 120, 2, 0], ["H", 0, 1.09, 1, 120, 2, 180], ["H", 1, 1.09, 0, 120, 2, 180], ["H", 2, 1.09, 3, 120, 1, 180]], [[0, 1, 1.335], [1, 2, 1.472], [2, 3, 1.22]], [[0, 1, 2, 121.2]]],
  ])("%s has the paper's lengths and angle", (_, steps, lengths, angles) => {
    const { molecule, x } = built(steps);
    atRest(made(uff(molecule)), x);
    for (const [i, j, d] of lengths) expect(Math.abs(between(x, i, j) - d)).toBeLessThan(0.001);
    for (const [i, j, k, a] of angles) expect(Math.abs(angleAt(x, i, j, k) - a)).toBeLessThan(0.06);
  });
});

const KINDS = ["CC(=O)NC", "c1ccccc1", "CP(C)C", "CS(=O)(=O)c1ccsc1", "C[Si](C)(C)O[Si](C)(C)C", "OO", "SS", "CSc1ccccc1", "CC#N", "C=C=C", "CC([O-])=O", "C[N+](=O)[O-]", "BrCC(F)(Cl)I"];

/** The most the gradient is off a central difference, over the largest of either. */
function gradientOff(energy: (x: Float64Array, g: Float64Array) => number, x: Float64Array): number {
  const [g, unused] = [new Float64Array(x.length), new Float64Array(x.length)];
  energy(x, g);
  const step = 1e-5;
  return x.reduce((most, v, i) => {
    x[i] = v + step;
    const up = energy(x, unused);
    x[i] = v - step;
    const down = energy(x, unused);
    x[i] = v;
    return Math.max(most, Math.abs((up - down) / (2 * step) - g[i]) / Math.max(1, Math.abs(g[i])));
  }, 0);
}

describe("what every force field must do", () => {
  it("has the gradient of its energy, of every kind of term", () => {
    for (const smiles of KINDS) {
      const molecule = moleculeOf(smiles);
      const f = made(uff(molecule));
      for (const seed of [1, 2]) expect(gradientOff(f.energy, scattered(molecule.atoms.length, seed)), smiles).toBeLessThan(1e-6);
    }
    const complex: FieldMolecule = { atoms: ["Pt", "Cl", "Cl", "Cl", "Cl"].map((el) => ({ el })), bonds: [1, 2, 3, 4].map((b) => ({ a: 0, b, order: 1 })) };
    expect(gradientOff(made(uff(complex, WITH_METALS)).energy, scattered(5, 3))).toBeLessThan(1e-6);
  });

  it("gives the energy its parts add up to, each kind there where the molecule has it", () => {
    for (const smiles of KINDS) {
      const molecule = moleculeOf(smiles);
      const [f, x] = [made(uff(molecule)), scattered(molecule.atoms.length, 5)];
      const parts = Object.values(f.parts(x));
      expect(parts).toHaveLength(5);
      expect(parts.reduce((s, e) => s + e, 0) / f.energy(x, new Float64Array(x.length))).toBeCloseTo(1, 12);
    }
  });

  it("is the same turned, moved and renumbered", () => {
    const molecule = moleculeOf("CC(=O)Nc1ccccc1");
    const n = molecule.atoms.length;
    const x = scattered(n, 7);
    const e = made(uff(molecule)).energy(x, new Float64Array(3 * n));
    const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
    const moved = x.map((_, i) => [c * x[i] - s * x[i + 1], s * x[i - 1] + c * x[i], x[i]][i % 3] + 3);
    expect(made(uff(molecule)).energy(moved, new Float64Array(3 * n)) / e).toBeCloseTo(1, 11);
    const next = stream(11);
    const order = molecule.atoms.map((_, i) => [next(), i]).sort((p, q) => p[0] - q[0]).map(([, i]) => i);
    const to = order.map((_, i) => order.indexOf(i));
    const other: FieldMolecule = { atoms: order.map((i) => molecule.atoms[i]), bonds: [...molecule.bonds].reverse().map((b) => ({ a: to[b.b], b: to[b.a], order: b.order })) };
    const y = Float64Array.from(order.flatMap((i) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]]));
    expect(made(uff(other)).energy(y, new Float64Array(3 * n)) / e).toBeCloseTo(1, 11);
  });

  it("has ethane's energy three-fold in its turn", () => {
    const at = (turn: number) => {
      const { molecule, x } = built([["C"], ["C", 0, 1.53], ...hydrogens(0, 1, undefined, 0), ...hydrogens(1, 0, 2, turn)]);
      return made(uff(molecule)).energy(x, new Float64Array(x.length));
    };
    for (const turn of [0, 17, 45, 60]) for (const third of [120, 240]) expect(at(turn + third)).toBeCloseTo(at(turn), 9);
    expect(at(0) - at(60)).toBeGreaterThan(2);
  });

  it("holds benzene flat and its bonds alike, ammonia a pyramid", () => {
    const benzene = moleculeOf("c1ccccc1");
    const x = new Float64Array(36);
    const next = stream(3);
    for (let i = 0; i < 12; i++) x.set([(i < 6 ? 1.4 : 2.5) * Math.cos((i * Math.PI) / 3), (i < 6 ? 1.4 : 2.5) * Math.sin((i * Math.PI) / 3), 0.6 * next() - 0.3], 3 * i);
    atRest(made(uff(benzene)), x);
    // (flat: the turn about every ring bond comes to its angle sum)
    for (let i = 0; i < 6; i++) {
      expect(between(x, i, (i + 1) % 6)).toBeCloseTo(1.399, 2);
      expect(angleAt(x, i, (i + 1) % 6, (i + 2) % 6)).toBeCloseTo(120, 3);
    }
    const ammonia = built([["N"], ["H", 0, 1.04], ["H", 0, 1.04, 1, 119], ["H", 0, 1.04, 1, 119, 2, 170]]);
    atRest(made(uff(ammonia.molecule)), ammonia.x);
    expect(angleAt(ammonia.x, 1, 0, 2)).toBeCloseTo(106.7, 1);
  });

  it("holds a square planar and an octahedral metal at their angles", () => {
    const platinum: FieldMolecule = { atoms: [{ el: "Pt" }, ...["Cl", "Cl", "F", "F"].map((el) => ({ el }))], bonds: [1, 2, 3, 4].map((b) => ({ a: 0, b, order: 1 })) };
    const square = Float64Array.from([0, 0, 0, 2.3, 0.3, 0.2, 0.2, 2.2, -0.3, -2, 0.1, 0.3, 0.3, -2, 0.1]);
    atRest(made(uff(platinum, WITH_METALS)), square);
    for (const [i, j, a] of [[1, 2, 90], [2, 3, 90], [3, 4, 90], [4, 1, 90], [1, 3, 180], [2, 4, 180]]) expect(Math.abs(angleAt(square, i, 0, j) - a)).toBeLessThan(0.01);
    const cobalt: FieldMolecule = { atoms: [{ el: "Co", charge: -3 }, ...Array.from({ length: 6 }, () => ({ el: "F" }))], bonds: [1, 2, 3, 4, 5, 6].map((b) => ({ a: 0, b, order: 1 })) };
    const eight = Float64Array.from([0, 0, 0, 1.9, 0.2, 0.1, -1.8, 0.1, 0.2, 0.2, 1.9, -0.1, 0.1, -1.9, 0.3, 0.2, -0.1, 1.9, -0.2, 0.2, -1.9]);
    atRest(made(uff(cobalt, WITH_METALS)), eight);
    for (let i = 1; i <= 6; i++) for (let j = i + 1; j <= 6; j++) expect(Math.abs(angleAt(eight, i, 0, j) - (j === i + 1 && i % 2 ? 180 : 90))).toBeLessThan(0.01);
  });

  it("gives two molecules far apart the sum of each, and two near each other their van der Waals well", () => {
    const one = built([["C"], ["C", 0, 1.53], ...hydrogens(0, 1, undefined, 0), ...hydrogens(1, 0, 2, 60)]);
    const n = one.molecule.atoms.length;
    const both: FieldMolecule = { atoms: [...one.molecule.atoms, ...one.molecule.atoms], bonds: [...one.molecule.bonds, ...one.molecule.bonds.map((b) => ({ ...b, a: b.a + n, b: b.b + n }))] };
    const at = (away: number) => made(uff(both)).energy(Float64Array.from([...one.x, ...one.x.map((v, i) => (i % 3 === 2 ? v + away : v))]), new Float64Array(6 * n));
    const alone = made(uff(one.molecule)).energy(one.x, new Float64Array(3 * n));
    expect(at(1000)).toBeCloseTo(2 * alone, 9);
    expect(at(4.2)).toBeLessThan(2 * alone);
    // (two argon atoms: the well of the table, at its distance)
    const argon = made(uff({ atoms: [{ el: "Ar" }, { el: "Ar" }], bonds: [] }));
    expect(argon.energy(Float64Array.from([0, 0, 0, 3.868, 0, 0]), new Float64Array(6))).toBeCloseTo(-0.185, 12);
  });
});

describe("the atom types", () => {
  const typesOf = (smiles: string) => {
    const t = uffTypes(moleculeOf(smiles));
    if ("refused" in t) throw new Error(t.refused.join(" "));
    return t;
  };
  it.each([
    ["CC(=O)NC", "C_3 C_R O_2 N_R C_3"],
    ["C=COC", "C_2 C_2 O_R C_3"],
    ["COC", "C_3 O_3 C_3"],
    ["C=CC=C", "C_R C_R C_R C_R"],
    ["C=CC=O", "C_2 C_2 C_2 O_2"],
    ["CN=NC", "C_3 N_2 N_2 C_3"],
    ["CC#N", "C_3 C_1 N_1"],
    ["C=C=C", "C_2 C_1 C_2"],
    ["[C-]#[O+]", "C_1 O_1"],
    ["c1ccoc1", "C_R C_R C_R O_R C_R"],
    ["c1ccsc1", "C_R C_R C_R S_R C_R"],
    ["c1ccncc1", "C_R C_R C_R N_R C_R C_R"],
    ["CSC", "C_3 S_3+2 C_3"],
    ["CSC=C", "C_3 S_R C_2 C_2"],
    ["CS(=O)C", "C_3 S_3+4 O_2 C_3"],
    ["CS(=O)(=O)C", "C_3 S_3+6 O_2 O_2 C_3"],
    ["CP(C)C", "C_3 P_3+3 C_3 C_3"],
    ["CP(=O)(C)C", "C_3 P_3+5 O_2 C_3 C_3"],
    ["C[Si](C)(C)O[Si](C)(C)C", "C_3 Si3 C_3 C_3 O_3_z Si3 C_3 C_3 C_3"],
    ["C[N+](C)(C)C", "C_3 N_3 C_3 C_3 C_3"],
    ["C[N+](=O)[O-]", "C_3 N_R O_R O_R"],
    ["ClB(Cl)Cl", "Cl B_2 Cl Cl"],
  ])("%s: %s", (smiles, names) => {
    expect(typesOf(smiles).types.filter((t) => t.el !== "H").map((t) => t.name).join(" ")).toBe(names);
  });

  it("gives an amide's C-N, an aromatic ring's bonds and a carboxylate's their orders", () => {
    expect(typesOf("CC(=O)N").orders.slice(0, 3)).toEqual([1, 2, 1.41]);
    expect(typesOf("c1ccccc1").orders.slice(0, 6)).toEqual([1.5, 1.5, 1.5, 1.5, 1.5, 1.5]);
    // (biphenylene: the two bonds between its rings are drawn single)
    expect(typesOf("c1ccc2c(c1)-c1ccccc1-2").orders.slice(0, 14).filter((o) => o === 1.5)).toHaveLength(12);
    // (sulfur with more bonds than its valence: a sulfone's S=O 3 each, a sulfonate's three (3 + 3 + 1) / 3; a thioketone's C=S as drawn)
    expect(typesOf("CS(=O)(=O)C").orders.slice(0, 4)).toEqual([1, 3, 3, 1]);
    expect(typesOf("CS(=O)(=O)[O-]").orders.slice(1, 4)).toEqual([7 / 3, 7 / 3, 7 / 3]);
    expect(typesOf("CC(C)=S").orders.slice(0, 3)).toEqual([1, 1, 2]);
    const { orders, told } = typesOf("CC(=O)[O-]");
    expect(orders.slice(0, 3)).toEqual([1, 1.5, 1.5]);
    expect(told).toHaveLength(1);
  });

  it("refuses what the paper has nothing for, in words", () => {
    const refusal = (m: FieldMolecule) => {
      const f = uff(m);
      return "refused" in f ? f.refused.join(" ") : null;
    };
    expect(refusal(moleculeOf("ClB(Cl)Cl"))).toMatch(/no complete numbers for B/);
    expect(refusal({ atoms: [{ el: "Rf" }], bonds: [] })).toMatch(/no atom type for Rf/);
    expect(refusal({ atoms: [{ el: "Fe" }, { el: "*" }], bonds: [{ a: 0, b: 1, order: 1, endpoints: [2] }] })).toMatch(/bound through all its atoms/);
    expect(refusal({ atoms: ["C", "H", "H", "H", "H", "H"].map((el) => ({ el })), bonds: [1, 2, 3, 4, 5].map((b) => ({ a: 0, b, order: 1 })) })).toMatch(/no atom type for C with 5 bonds/);
    expect(refusal(moleculeOf("CCO"))).toBeNull();
  });

  it("takes the metal's type by its bonds, and tells where it is another's", () => {
    const at = (el: string, n: number, charge = 0) => {
      const t = uffTypes({ atoms: [{ el, charge }, ...Array.from({ length: n }, () => ({ el: "Cl" }))], bonds: Array.from({ length: n }, (_, k) => ({ a: 0, b: k + 1, order: 1 })) });
      return "refused" in t ? null : [t.types[0].name, t.told.length];
    };
    expect(at("Ti", 4)).toEqual(["Ti3+4", 0]);
    expect(at("Ti", 6, -2)).toEqual(["Ti6+4", 0]);
    expect(at("Pt", 4, -2)).toEqual(["Pt4+2", 0]);
    expect(at("Fe", 4, -1)).toEqual(["Fe3+2", 1]);
    expect(at("Zn", 6, -4)).toEqual(["Zn3+2", 1]);
  });
});
