/** The energy of MMFF94: each term against its formula worked by hand, and every gradient against a difference of energies. */
import { describe, expect, it } from "vitest";
import type { ForceField } from "../field";
import { mmff, type MmffOptions, type MmffTerm } from "./index";
import { moleculeOf } from "./molecules.fixtures";
import { mmffParameters, type Parameters } from "./parameters";
import { mmffTypes, type Typed } from "./types";
import { angleEnergy, BEND, bondEnergy, outOfPlaneEnergy, pairEnergy, STRETCH, STRETCH_BEND, torsionEnergy } from "./terms";

const RADIAN = Math.PI / 180;
const none = new Float64Array(1);

function field(smiles: string, options?: MmffOptions): ForceField<MmffTerm> {
  const f = mmff(moleculeOf(smiles), options);
  if ("refused" in f) throw new Error(f.refused.join(" "));
  return f;
}

/** Places for `n` atoms, the same for one seed, none nearer than 1.1 A to another. */
function places(n: number, seed: number): Float64Array {
  let s = seed;
  const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const side = 2.2 * Math.cbrt(n) + 1;
  const x = new Float64Array(3 * n);
  for (let i = 0; i < n; i++)
    do for (let k = 0; k < 3; k++) x[3 * i + k] = side * next();
    while (Array.from({ length: i }, (_, j) => Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2])).some((d) => d < 1.1));
  return x;
}

/** The greatest difference of the gradient from that of the energies a small step to both sides, against the greatest part of the gradient. */
function worst(energy: (x: Float64Array, g: Float64Array | null) => number, x: Float64Array, step = 1e-5): number {
  const g = new Float64Array(x.length);
  energy(x, g);
  const most = Math.max(1, ...g.map(Math.abs));
  return Math.max(...x.map((v, i) => {
    const at = (to: number) => { const y = x.slice(); y[i] = to; return energy(y, null); };
    return Math.abs((at(v + step) - at(v - step)) / (2 * step) - g[i]) / most;
  }));
}

describe("each term, at places where its value is worked by hand", () => {
  const at = (...i: number[]) => Int32Array.from(i, (k) => 3 * k);
  const angle = (degrees: number, a = 1, b = 1) => Float64Array.of(a, 0, 0, 0, 0, 0, b * Math.cos(degrees * RADIAN), b * Math.sin(degrees * RADIAN), 0);

  it("a bond: 143.9325 k/2 d^2 (1 - 2 d + 7/3 d^2)", () => {
    const bond = { at: at(0, 1), of: Float64Array.of((STRETCH * 4.766) / 2, 1.093) };
    expect(bondEnergy(bond, Float64Array.of(0, 0, 0, 0, 1.2, 0), null)).toBeCloseTo(3.1914525, 6);
  });

  it("an angle, the same with its bonds stretched, and one in line", () => {
    const of = Float64Array.of((BEND * 0.516) / 2, 108.836, 1.093, 1.093, STRETCH_BEND * 0.115, STRETCH_BEND * 0.115);
    const both = new Float64Array(1);
    expect(angleEnergy({ at: at(0, 1, 2), line: Uint8Array.of(0), of }, angle(120, 1.2, 1.2), null, both)).toBeCloseTo(1.2999673, 6);
    expect(both[0]).toBeCloseTo(0.6901884, 6);
    const line = { at: at(0, 1, 2), line: Uint8Array.of(1), of: Float64Array.of(STRETCH * 0.463, 180, 1, 1, 0, 0) };
    expect(angleEnergy(line, angle(170), null, both)).toBeCloseTo(1.0124227, 6);
    expect(both[0]).toBe(0);
    // the two constants the paper prints for degrees
    expect([STRETCH_BEND, BEND].map((v) => +v.toPrecision(5))).toEqual([2.5121, 0.043844]);
  });

  it("three bonds of a centre, each out of the plane of the other two", () => {
    // (the fourth atom 20 degrees over the plane of the others; the other two bonds from their own planes by the same rule)
    const x = Float64Array.of(1, 0, 0, 0, 0, 0, -0.5, Math.sqrt(3) / 2, 0, -0.5 * Math.cos(20 * RADIAN), (-Math.sqrt(3) / 2) * Math.cos(20 * RADIAN), Math.sin(20 * RADIAN));
    const others = Math.asin((Math.sin(20 * RADIAN) * (Math.sqrt(3) / 2)) / Math.sqrt(1 - (Math.cos(20 * RADIAN) / 2) ** 2)) / RADIAN;
    expect(outOfPlaneEnergy({ at: at(0, 1, 2, 3), of: Float64Array.of((BEND * 0.129) / 2) }, x, null)).toBeCloseTo((BEND * 0.129 * (400 + 2 * others ** 2)) / 2, 6);
  });

  it("a turn: half of V1 (1 + cos w) + V2 (1 - cos 2w) + V3 (1 + cos 3w)", () => {
    const turn = (w: number) => torsionEnergy({ at: at(0, 1, 2, 3), of: Float64Array.of(0.103 / 2, 0.681 / 2, 0.332 / 2) }, Float64Array.of(1, 1, 0, 0, 0, 0, 0, 0, 1, Math.cos(w * RADIAN + Math.PI / 4), Math.sin(w * RADIAN + Math.PI / 4), 2), null);
    expect([turn(0), turn(60), turn(100), turn(180)].map((e) => +e.toFixed(6))).toEqual([0.435, 0.588, 0.952022, 0]);
  });

  it("two atoms: the buffered 14-7 form and the buffered charges, constant and growing dielectric", () => {
    const pair = (r: number, square: boolean) => {
      const charged = new Float64Array(1);
      const e = pairEnergy({ first: Int32Array.of(0, 1, 1), others: Int32Array.of(3), of: Float64Array.of(1 / 3.9377389919, 0.0677969930, 332.0716 * 0.25), square }, Float64Array.of(0, 0, 0, r, 0, 0), null, charged);
      return [e, charged[0]];
    };
    expect(pair(3, false)[0]).toBeCloseTo(0.8546565, 6);
    expect(pair(3.9377389919, false)[0]).toBeCloseTo(-0.0677970, 7);
    expect(pair(3, false)[1]).toBeCloseTo((332.0716 * 0.25) / 3.05, 10);
    expect(pair(3, true)[1]).toBeCloseTo((332.0716 * 0.25) / 3.05 ** 2, 10);
  });
});

describe("a molecule", () => {
  it("water, stretched and opened: 0:6-31 and 31-70-31 by hand", () => {
    // O-H 0.969 A of 7.880 md/A, H-O-H 103.978 degrees of 0.658, its stretch-bends 0.210, all as listed
    const [r, w] = [1.05, 110];
    const x = Float64Array.of(0, 0, 0, r, 0, 0, r * Math.cos(w * RADIAN), r * Math.sin(w * RADIAN), 0);
    const p = field("O").parts(x);
    const d = r - 0.969;
    const open = w - 103.978;
    expect(p.bonds).toBeCloseTo(143.9325 * 7.88 * d * d * (1 - 2 * d + (7 / 3) * d * d), 8);
    expect(p.angles).toBeCloseTo((BEND / 2) * 0.658 * open * open * (1 - 0.4 * RADIAN * open), 8);
    expect(p["stretch-bends"]).toBeCloseTo(STRETCH_BEND * 2 * 0.21 * d * open, 8);
    expect([p["out of plane"], p.torsions, p["van der Waals"], p.charges]).toEqual([0, 0, 0, 0]);
  });

  it("hydrogen cyanide, bent: the form for an atom whose bonds lie in line", () => {
    const w = 170 * RADIAN;
    // (C, N and H; the force constant by the rule, from bonds of 1.160 and 1.065 A)
    const x = Float64Array.of(0, 0, 0, 1.16, 0, 0, 1.065 * Math.cos(w), 1.065 * Math.sin(w), 0);
    const constant = ((1.75 * 2.711 * 1.016 * 1.395) / (2.225 * Math.PI ** 2)) * Math.exp(-2 * (0.095 / 2.225) ** 2);
    expect(field("C#N").parts(x).angles).toBeCloseTo(143.9325 * constant * (1 + Math.cos(w)), 6);
  });

  it("the stretch-bends and the turns of acetamide, summed over its numbers", () => {
    const typed = mmffTypes(moleculeOf("CC(=O)N")) as Typed;
    const { bonds, angles, stretchBends, torsions } = mmffParameters(typed, "MMFF94") as Parameters;
    const x = places(9, 11);
    const from = (i: number, j: number) => [0, 1, 2].map((k) => x[3 * j + k] - x[3 * i + k]);
    const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const cosine = (p: number[], q: number[]) => dot(p, q) / Math.sqrt(dot(p, p) * dot(q, q));
    const out = (i: number, j: number) => Math.sqrt(dot(from(i, j), from(i, j))) - bonds.find((b) => b.atoms.includes(i) && b.atoms.includes(j))!.length;
    const coupled = stretchBends.map(({ atoms: [i, j, k], first, second }) => {
      const size = angles.find((a) => a.atoms.join() === [i, j, k].join())!.size;
      return 2.5121 * (first * out(i, j) + second * out(k, j)) * (Math.acos(cosine(from(j, i), from(j, k))) / RADIAN - size);
    });
    const turned = torsions.map(({ atoms: [i, j, k, l], v1, v2, v3 }) => {
      const w = Math.acos(cosine(cross(from(i, j), from(j, k)), cross(from(j, k), from(k, l))));
      return (v1 * (1 + Math.cos(w)) + v2 * (1 - Math.cos(2 * w)) + v3 * (1 + Math.cos(3 * w))) / 2;
    });
    const sum = (all: number[]) => all.reduce((p, q) => p + q, 0);
    const parts = field("CC(=O)N").parts(x);
    expect(parts["stretch-bends"] / sum(coupled)).toBeCloseTo(1, 5);
    expect(parts.torsions).toBeCloseTo(sum(turned), 8);
  });

  it("ethylene turned to a right angle: four turns of V2 alone, 12 each", () => {
    const x = Float64Array.of(0, 0, 0, 0, 0, 1.333, 0.9, 0, -0.5, -0.9, 0, -0.5, 0, 0.9, 1.833, 0, -0.9, 1.833);
    expect(field("C=C").parts(x).torsions).toBeCloseTo(48, 8);
  });

  it("charges three bonds apart count three quarters, further ones whole; and a dielectric divides them", () => {
    // sodium and chloride ions: no bond, whole
    const x = Float64Array.of(0, 0, 0, 0, 0, 3);
    expect(field("[Na+].[Cl-]").parts(x).charges).toBeCloseTo(-332.0716 / 3.05, 8);
    expect(field("[Na+].[Cl-]", { dielectric: 4 }).parts(x).charges).toBeCloseTo(-332.0716 / 3.05 / 4, 8);
    expect(field("[Na+].[Cl-]", { growing: true }).parts(x).charges).toBeCloseTo(-332.0716 / 3.05 ** 2, 8);
    // FC-CF with its fluorines 3 A apart (0.34 less on each, 0.34 more on its carbon), its atoms but these so far away as to say nothing
    const far = Float64Array.from({ length: 24 }, (_, i) => 1e6 * (1 + i) * (1 + (i % 3)));
    far.set([0, 0, 0], 0);
    far.set([0, 0, 3], 9);
    expect(field("FCCF").parts(far).charges).toBeCloseTo((0.75 * 332.0716 * 0.34 ** 2) / 3.05, 2);
  });

  it("its energy is its parts', and does not change where it is moved, turned or its atoms are listed otherwise", () => {
    const f = field("CC(=O)Nc1ccccc1");
    const x = places(19, 7);
    const parts = Object.values(f.parts(x)).reduce((s, v) => s + v, 0);
    expect(f.energy(x, new Float64Array(57))).toBeCloseTo(parts, 8);
    // (a gradient's array is written anew, whatever it held)
    const [g, h] = [new Float64Array(57), new Float64Array(57).fill(1)];
    f.energy(x, g);
    f.energy(x, h);
    expect(h).toEqual(g);
    const [c, s] = [Math.cos(1), Math.sin(1)];
    const turned = x.map((_, i) => { const k = i - (i % 3); return [c * x[k] - s * x[k + 1] + 5, s * x[k] + c * x[k + 1] - 3, x[k + 2] + 1][i % 3]; });
    expect(f.energy(turned, new Float64Array(57)) / parts).toBeCloseTo(1, 10);
    const [m, n] = [moleculeOf("CC(=O)N"), 9];
    const back = mmff({ atoms: [...m.atoms].reverse(), bonds: m.bonds.map((b) => ({ a: n - 1 - b.b, b: n - 1 - b.a, order: b.order })) }) as ForceField<MmffTerm>;
    const y = places(n, 3);
    const z = Float64Array.from(y, (_, i) => y[3 * (n - 1 - Math.floor(i / 3)) + (i % 3)]);
    expect(back.energy(z, new Float64Array(27)) / field("CC(=O)N").energy(y, new Float64Array(27))).toBeCloseTo(1, 10);
  });

  it("says what a rule made, and refuses in words", () => {
    expect(field("CC(=O)N").told).toEqual([]);
    expect(field("C1CC1=S").told).toEqual(["The size and strength of the angle C2-C3-C1 are made by the rule of MMFF94: its tables have none."]);
    expect(field("C1COSC1", { variant: "MMFF94s" }).told).toEqual(["The turn C2-O3-S4-C5 is made by the rule of MMFF94s: its tables have none."]);
    expect([field("CC").name, field("CC", { variant: "MMFF94s" }).name]).toEqual(["MMFF94", "MMFF94s"]);
    expect(field("[OH-]").told).toContain("The length and strength of the bond O1-H2 are made by the rule of MMFF94: its tables have none.");
    expect(mmff(moleculeOf("BrCl"))).toEqual({ refused: ["MMFF94 has no published strength for the bond Br1-Cl2."], atoms: [0, 1] });
    expect(mmff(moleculeOf("CB(C)C"))).toMatchObject({ refused: ["MMFF94 has no atom type for boron with a bond."] });
  });
});

describe("the gradient against a difference of energies", () => {
  const atoms = (n: number) => Int32Array.from({ length: n }, (_, i) => 3 * i);
  const numbers = Float64Array.of(3, 105, 1.4, 1.5, 0.7, -0.4);

  it("every term alone", () => {
    for (const seed of [1, 2, 3, 4]) {
      const x = places(4, seed);
      const three = x.slice(0, 9);
      expect(worst((y, g) => (g?.fill(0), bondEnergy({ at: atoms(2), of: Float64Array.of(300, 1.4) }, y, g)), x.slice(0, 6))).toBeLessThan(1e-7);
      expect(worst((y, g) => (g?.fill(0), angleEnergy({ at: atoms(3), line: Uint8Array.of(0), of: numbers }, y, g, none) + none[0]), three)).toBeLessThan(1e-7);
      expect(worst((y, g) => (g?.fill(0), angleEnergy({ at: atoms(3), line: Uint8Array.of(1), of: numbers }, y, g, none)), three)).toBeLessThan(1e-7);
      expect(worst((y, g) => (g?.fill(0), outOfPlaneEnergy({ at: atoms(4), of: Float64Array.of(0.01) }, y, g)), x)).toBeLessThan(1e-7);
      expect(worst((y, g) => (g?.fill(0), torsionEnergy({ at: atoms(4), of: Float64Array.of(0.7, -1.3, 2.1) }, y, g)), x)).toBeLessThan(1e-7);
      for (const square of [false, true]) expect(worst((y, g) => (g?.fill(0), pairEnergy({ first: Int32Array.of(0, 1, 1), others: Int32Array.of(3), of: Float64Array.of(0.4, 0.07, 50), square }, y, g, none) + none[0]), x.slice(0, 6))).toBeLessThan(1e-7);
    }
  });

  it("an angle close to a line, three bonds close to a plane and in it", () => {
    const near = (bend: number) => Float64Array.of(1.2, 0, 0, 0, 0, 0, -1.3 * Math.cos(bend), 1.3 * Math.sin(bend), 0.001);
    for (const bend of [0.02, 0.1]) for (const line of [0, 1]) expect(worst((y, g) => (g?.fill(0), angleEnergy({ at: atoms(3), line: Uint8Array.of(line), of: numbers }, y, g, none) + none[0]), near(bend), 1e-6)).toBeLessThan(1e-5);
    const line = new Float64Array(9);
    angleEnergy({ at: atoms(3), line: Uint8Array.of(1), of: numbers }, Float64Array.of(1, 0, 0, 0, 0, 0, -1, 0, 0), line, none);
    angleEnergy({ at: atoms(3), line: Uint8Array.of(0), of: Float64Array.of(3, 105, 1, 1, 0, 0) }, Float64Array.of(1, 0, 0, 0, 0, 0, -1, 0, 0), line, none);
    expect(line.every((v) => Math.abs(v) < 1e-9)).toBe(true);
    for (const up of [0, 1e-4, 0.05]) expect(worst((y, g) => (g?.fill(0), outOfPlaneEnergy({ at: atoms(4), of: Float64Array.of(0.01) }, y, g)), Float64Array.of(1, 0, 0, 0, 0, up, -0.5, 0.9, 0, -0.5, -0.8, 0))).toBeLessThan(1e-7);
    // (a bond square to the plane of the others, where the angle has an edge, and two atoms in one place: numbers all the same)
    const g = new Float64Array(12);
    outOfPlaneEnergy({ at: atoms(4), of: Float64Array.of(0.01) }, Float64Array.of(1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1), g);
    pairEnergy({ first: Int32Array.of(0, 1, 1), others: Int32Array.of(3), of: Float64Array.of(0.4, 0.07, 50), square: false }, new Float64Array(6), g, none);
    expect(g.every(Number.isFinite)).toBe(true);
  });

  it("whole molecules", () => {
    for (const [smiles, n, seed] of [["CC(=O)NC", 12, 5], ["CC#N", 6, 2], ["OC1CC1", 10, 4], ["CS(=O)(=O)c1ccco1", 15, 9], ["C[NH3+].[O-]C=O", 12, 6]] as const)
      for (const options of [{}, { variant: "MMFF94s", growing: true }] as const) {
        const f = field(smiles, options);
        const spare = new Float64Array(3 * n);
        expect(worst((y, g) => f.energy(y, g ?? spare), places(n, seed)), smiles).toBeLessThan(2e-6);
      }
  });
});
