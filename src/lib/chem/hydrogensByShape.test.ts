import { describe, expect, it } from "vitest";
import { CLASH, hydrogensByShape, type HydrogenAt, type ShapedAtom, type ShapedBond } from "./hydrogensByShape";
import { valencesAt } from "./perception/hydrogens";

/**
 * Hydrogens placed on molecules built here from their bonds' lengths, angles and torsions, held to what is known of each: its hydride's
 * measured shape, a tetrahedron's and a triangle's angles, which way a group is staggered.
 */
type P = { x: number; y: number; z: number };
const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: P, b: P) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: P, b: P): P => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const size = (a: P) => Math.sqrt(dot(a, a));
const far = (a: P, b: P) => size(sub(a, b));
const DEG = Math.PI / 180;
const angle = (a: P, at: P, b: P) => Math.acos(Math.max(-1, Math.min(1, dot(sub(a, at), sub(b, at)) / (far(a, at) * far(b, at))))) / DEG;
/** The torsion a - b - c - d in degrees, from 0 to 180, whichever way it turns. */
const turn = (a: P, b: P, c: P, d: P) => {
  const [n, m] = [cross(sub(b, a), sub(c, b)), cross(sub(c, b), sub(d, c))];
  return Math.acos(Math.max(-1, Math.min(1, dot(n, m) / (size(n) * size(m))))) / DEG;
};

/** An atom after those before it: its element, the atom it is bonded to, by which order and how far; the angle that bond makes with the one from there to another atom, and the torsion with a third. */
type Row = [el: string, to?: number, order?: number, length?: number, bend?: [number, number], twist?: [number, number]];
function built(rows: readonly Row[], more: readonly ShapedBond[] = []): { atoms: ShapedAtom[]; bonds: ShapedBond[] } {
  const atoms: ShapedAtom[] = [];
  const bonds: ShapedBond[] = [...more];
  rows.forEach(([el, to, order = 1, length = 1.5, bend, twist], i) => {
    if (to == null) return void atoms.push({ el, x: 0, y: 0, z: 0 });
    bonds.push({ a1: to, a2: i, order });
    const at = atoms[to];
    const back: P = bend ? sub(atoms[bend[0]], at) : { x: -1, y: 0, z: 0 };
    const b: P = { x: back.x / size(back), y: back.y / size(back), z: back.z / size(back) };
    const ref: P = twist ? sub(atoms[twist[0]], atoms[bend![0]]) : { x: 0, y: 1, z: 0 };
    const off = dot(ref, b);
    let u: P = { x: ref.x - off * b.x, y: ref.y - off * b.y, z: ref.z - off * b.z };
    u = { x: u.x / size(u), y: u.y / size(u), z: u.z / size(u) };
    const v = cross(b, u);
    const [a, t] = [(bend?.[1] ?? 180) * DEG, (twist?.[1] ?? 0) * DEG];
    const go = (k: "x" | "y" | "z") => at[k] + length * (Math.cos(a) * b[k] + Math.sin(a) * (Math.cos(t) * u[k] + Math.sin(t) * v[k]));
    atoms.push({ el, x: go("x"), y: go("y"), z: go("z") });
  });
  return { atoms, bonds };
}
/** The hydrogens on each atom, by its place. */
const on = (hs: readonly HydrogenAt[], i: number) => hs.filter((h) => h.on === i);
/** The point so far from one atom, towards another. */
const plusOn = (from: P, to: P, length: number): P => {
  const u = sub(to, from);
  return { x: from.x + (u.x / size(u)) * length, y: from.y + (u.y / size(u)) * length, z: from.z + (u.z / size(u)) * length };
};
/** The nearest a hydrogen comes to an atom it is not on, nor shares its atom with. */
const nearest = (atoms: readonly ShapedAtom[], hs: readonly HydrogenAt[]) =>
  Math.min(...hs.flatMap((h, k) => [...atoms.flatMap((a, i) => (i === h.on ? [] : [far(h, a)])), ...hs.flatMap((q, j) => (j === k || q.on === h.on ? [] : [far(h, q)]))]));
const all = (values: readonly number[], near: number, within: number) => values.forEach((v) => expect(Math.abs(v - near), `${v} by ${near}`).toBeLessThan(within));

describe("an atom's hydrogens with nothing else on it", () => {
  /** Each hydride as measured in the gas: its hydrogens, their distance and the angle between two of them. */
  const HYDRIDES: Record<string, [count: number, length: number, angle?: number]> = {
    B: [3, 1.19, 120],
    C: [4, 1.09, 109.5],
    N: [3, 1.01, 106.7],
    O: [2, 0.96, 104.5],
    F: [1, 0.92],
    Si: [4, 1.48, 109.5],
    P: [3, 1.42, 93.5],
    S: [2, 1.34, 92.1],
    Cl: [1, 1.27],
    Ge: [4, 1.52, 109.5],
    As: [3, 1.52, 92.1],
    Se: [2, 1.46, 91],
    Br: [1, 1.41],
    Sb: [3, 1.7, 91.6],
    Te: [2, 1.65, 90.3],
    I: [1, 1.61],
  };
  it.each(Object.entries(HYDRIDES))("%s's stand as measured in its hydride", (el, [count, length, between]) => {
    const atoms: ShapedAtom[] = [{ el, x: 1, y: 2, z: 3 }];
    const hs = hydrogensByShape(atoms, [], [count]);
    expect(hs).toHaveLength(count);
    all(hs.map((h) => far(h, atoms[0])), length, 0.011);
    all(hs.flatMap((h, i) => hs.slice(i + 1).map((q) => angle(h, atoms[0], q))), between ?? 0, 2.5);
  });

  it("every element that Meno counts hydrogens on is one of these", () => {
    const symbols = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Ga Ge As Se Br Kr Rb Sr In Sn Sb Te I Xe Cs Ba Tl Pb Bi Po At Fe Zn Pt".split(" ");
    expect(symbols.filter((el) => valencesAt(el).length).sort()).toEqual(Object.keys(HYDRIDES).sort());
  });

  it("ions and radicals: ammonium and borohydride tetrahedra, a methyl cation and radical flat, a methanide and a hydronium pyramids", () => {
    const angles = (a: Partial<ShapedAtom> & { el: string }, count: number) => {
      const atoms = [{ x: 0, y: 0, z: 0, ...a }];
      const hs = hydrogensByShape(atoms, [], [count]);
      return hs.flatMap((h, i) => hs.slice(i + 1).map((q) => angle(h, atoms[0], q)));
    };
    for (const [a, count] of [[{ el: "N", charge: 1 }, 4], [{ el: "B", charge: -1 }, 4], [{ el: "C", charge: -1 }, 3], [{ el: "O", charge: 1 }, 3]] as const) all(angles(a, count), 109.5, 0.1);
    for (const a of [{ el: "C", charge: 1 }, { el: "C", radical: "doublet" as const }]) all(angles(a, 3), 120, 0.1);
  });
});

describe("what turns about a single bond", () => {
  it("ethane: a tetrahedron at each carbon, the one staggered on the other", () => {
    const { atoms, bonds } = built([["C"], ["C", 0, 1, 1.53]]);
    const hs = hydrogensByShape(atoms, bonds, [3, 3]);
    const [a, b] = [on(hs, 0), on(hs, 1)];
    all(a.map((h) => angle(h, atoms[0], atoms[1])), 109.5, 0.1);
    for (const h of a) expect(b.map((q) => Math.round(turn(h, atoms[0], atoms[1], q))).sort((p, q) => p - q)).toEqual([60, 60, 180]);
  });

  it("butane: its methyls staggered with the chain, its CH2's hydrogens across it", () => {
    const { atoms, bonds } = built([["C"], ["C", 0, 1, 1.53], ["C", 1, 1, 1.53, [0, 112]], ["C", 2, 1, 1.53, [1, 112], [0, 180]]]);
    const hs = hydrogensByShape(atoms, bonds, [3, 2, 2, 3]);
    expect(on(hs, 0).map((h) => Math.round(turn(h, atoms[0], atoms[1], atoms[2]))).sort((p, q) => p - q)).toEqual([60, 60, 180]);
    const [p, q] = on(hs, 1);
    expect(angle(p, atoms[1], q)).toBeCloseTo(109.5, 1);
    expect(Math.abs(far(p, atoms[0]) - far(p, atoms[2]))).toBeLessThan(1e-6);
    // (the nearest two hydrogens of neighbours, staggered: 2.4 to 2.5 angstroms, as in any alkane)
    expect(nearest(atoms, hs)).toBeGreaterThan(2);
  });

  it("propene: a methyl's hydrogen over the double bond; toluene's methyl staggered as it can be", () => {
    const { atoms, bonds } = built([["C"], ["C", 0, 2, 1.34], ["C", 1, 1, 1.5, [0, 124]]]);
    const hs = hydrogensByShape(atoms, bonds, [2, 1, 3]);
    expect(on(hs, 2).map((h) => Math.round(turn(h, atoms[2], atoms[1], atoms[0]))).sort((p, q) => p - q)).toEqual([0, 120, 120]);
    all(on(hs, 0).map((h) => Math.min(turn(h, atoms[0], atoms[1], atoms[2]), 180 - turn(h, atoms[0], atoms[1], atoms[2]))), 0, 0.01);
  });

  it("an acid's O-H lies over its C=O, a phenol's in the ring's plane, an oxime's away from its C=N, a methanol's staggered", () => {
    const acid = built([["C"], ["O", 0, 2, 1.21], ["O", 0, 1, 1.35, [1, 123]], ["C", 0, 1, 1.5, [1, 125], [2, 180]]]);
    const h = on(hydrogensByShape(acid.atoms, acid.bonds, [0, 0, 1, 3]), 2)[0];
    expect(turn(h, acid.atoms[2], acid.atoms[0], acid.atoms[1])).toBeLessThan(0.01);
    expect(angle(h, acid.atoms[2], acid.atoms[0])).toBeCloseTo(109.5, 1);
    const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ el: "C", x: 1.39 * Math.cos((k * Math.PI) / 3), y: 1.39 * Math.sin((k * Math.PI) / 3), z: 0 }));
    const phenol = hydrogensByShape([...ring, { el: "O", x: 2.75, y: 0, z: 0 }], [...ring.map((_, k) => ({ a1: k, a2: (k + 1) % 6, order: k % 2 ? 1 : 2 })), { a1: 0, a2: 6, order: 1 }], [0, 1, 1, 1, 1, 1, 1]);
    all(phenol.map((p) => p.z), 0, 1e-6);
    all(phenol.slice(0, 5).map((p) => Math.hypot(p.x, p.y)), 1.39 + 1.08, 1e-6);
    const oxime = built([["C"], ["C", 0, 1, 1.5], ["N", 0, 2, 1.28, [1, 118]], ["O", 2, 1, 1.4, [0, 111], [1, 180]]]);
    expect(turn(on(hydrogensByShape(oxime.atoms, oxime.bonds, [1, 3, 0, 1]), 3)[0], oxime.atoms[3], oxime.atoms[2], oxime.atoms[0])).toBeGreaterThan(179.9);
    const methanol = built([["C"], ["O", 0, 1, 1.42]]);
    const its = hydrogensByShape(methanol.atoms, methanol.bonds, [3, 1]);
    expect(on(its, 0).map((q) => Math.round(turn(on(its, 1)[0], methanol.atoms[1], methanol.atoms[0], q))).sort((p, q) => p - q)).toEqual([60, 60, 180]);
  });

  it("a thiol's hydrogen near a right angle; a peroxide's and a disulfide's turned out of the plane", () => {
    const thiol = built([["C"], ["S", 0, 1, 1.82]]);
    expect(angle(on(hydrogensByShape(thiol.atoms, thiol.bonds, [3, 1]), 1)[0], thiol.atoms[1], thiol.atoms[0])).toBeCloseTo(96.5, 1);
    for (const [el, length, turned] of [["O", 1.47, 115], ["S", 2.05, 90]] as const) {
      const two = built([["C"], [el, 0, 1, 1.45], [el, 1, 1, length, [0, 106]]]);
      expect(turn(on(hydrogensByShape(two.atoms, two.bonds, [3, 0, 1]), 2)[0], two.atoms[2], two.atoms[1], two.atoms[0]), el).toBeCloseTo(turned, 0);
    }
  });

  it("an ammonium's three hydrogens, staggered on its carbon", () => {
    const { atoms, bonds } = built([["N"], ["C", 0, 1, 1.49], ["C", 1, 1, 1.53, [0, 110]]]);
    atoms[0].charge = 1;
    const hs = on(hydrogensByShape(atoms, bonds, [3, 2, 3]), 0);
    expect(hs.map((h) => Math.round(turn(h, atoms[0], atoms[1], atoms[2]))).sort((p, q) => p - q)).toEqual([60, 60, 180]);
    all(hs.map((h) => far(h, atoms[0])), 1.01, 1e-9);
  });
});

describe("double and triple bonds, and the lone pairs beside them", () => {
  it("ethene is flat, allene's two ends stand at right angles, butatriene is flat again, propyne's hydrogen is in its line", () => {
    const chain = (orders: number[]) => built([["C"], ...orders.map((o, k): Row => ["C", k, o, 1.32, ...((k ? [[k - 1, 180]] : []) as [[number, number]?])])]);
    const planes = (orders: number[]) => {
      const { atoms, bonds } = chain(orders);
      const n = orders.length;
      const hs = hydrogensByShape(atoms, bonds, atoms.map((_, i) => (i === 0 || i === n ? 2 : 0)));
      const normal = (i: number, next: number) => cross(sub(on(hs, i)[0], atoms[i]), sub(atoms[next], atoms[i]));
      const [p, q] = [normal(0, 1), normal(n, n - 1)];
      all(on(hs, 0).map((h) => angle(h, atoms[0], atoms[1])), 120, 0.1);
      return Math.round((Math.acos(Math.min(1, Math.abs(dot(p, q)) / (size(p) * size(q)))) / Math.PI) * 180);
    };
    expect([planes([2]), planes([2, 2]), planes([2, 2, 2])]).toEqual([0, 90, 0]);
    const { atoms, bonds } = chain([3, 1]);
    expect(angle(on(hydrogensByShape(atoms, bonds, [1, 0, 3]), 0)[0], atoms[0], atoms[1])).toBeGreaterThan(179.9);
  });

  it("an amide's nitrogen is flat, an amine's a pyramid; a guanidinium's nitrogens are alike", () => {
    const amide = built([["C"], ["O", 0, 2, 1.23], ["N", 0, 1, 1.34, [1, 123]]]);
    const flat = on(hydrogensByShape(amide.atoms, amide.bonds, [1, 0, 2]), 2);
    expect(flat.map((h) => Math.round(turn(h, amide.atoms[2], amide.atoms[0], amide.atoms[1]))).sort((p, q) => p - q)).toEqual([0, 180]);
    const amine = built([["C"], ["N", 0, 1, 1.47]]);
    const [p, q] = on(hydrogensByShape(amine.atoms, amine.bonds, [3, 2]), 1);
    all([angle(p, amine.atoms[1], q), angle(p, amine.atoms[1], amine.atoms[0]), angle(q, amine.atoms[1], amine.atoms[0])], 109.5, 0.1);
    const guanidinium = built([["C"], ["N", 0, 2, 1.33], ["N", 0, 1, 1.33, [1, 120]], ["N", 0, 1, 1.33, [1, 120], [2, 180]]]);
    guanidinium.atoms[1].charge = 1;
    const six = hydrogensByShape(guanidinium.atoms, guanidinium.bonds, [0, 2, 2, 2]);
    all(six.map((h) => far(h, guanidinium.atoms[h.on])), 1.02, 1e-9);
    const normal = cross(sub(guanidinium.atoms[1], guanidinium.atoms[0]), sub(guanidinium.atoms[2], guanidinium.atoms[0]));
    all(six.map((h) => dot(h, normal) / size(normal)), 0, 1e-6);
  });
});

describe("the hand and the side the other atoms leave", () => {
  it("a CH of three others: opposite them all, at one angle to each, whichever hand they have", () => {
    for (const s of [1, -1]) {
      const { atoms, bonds } = built([["C"], ["F", 0, 1, 1.36], ["Cl", 0, 1, 1.77, [1, 109.5]], ["Br", 0, 1, 1.94, [1, 109.5], [2, s * 120]]]);
      const [h] = hydrogensByShape(atoms, bonds, [1, 0, 0, 0]);
      all([1, 2, 3].map((i) => angle(h, atoms[0], atoms[i])), 109.5, 0.5);
      const hand = (a: P, b: P, c: P) => Math.sign(dot(sub(a, atoms[0]), cross(sub(b, atoms[0]), sub(c, atoms[0]))));
      // (seen from the hydrogen the three turn one way for one hand, the other way for the other)
      expect(hand(atoms[1], atoms[2], atoms[3])).toBe(-hand(h, atoms[2], atoms[3]));
    }
  });

  it("a chair of cyclohexane: six hydrogens along its axis, six about its rim", () => {
    const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ el: "C", x: 1.44 * Math.cos((k * Math.PI) / 3), y: 1.44 * Math.sin((k * Math.PI) / 3), z: k % 2 ? 0.255 : -0.255 }));
    const hs = hydrogensByShape(ring, ring.map((_, k) => ({ a1: k, a2: (k + 1) % 6, order: 1 })), ring.map(() => 2));
    const lean = hs.map((h) => (Math.acos(Math.abs(h.z - ring[h.on].z) / far(h, ring[h.on])) / Math.PI) * 180).sort((p, q) => p - q);
    all(lean.slice(0, 6), 0, 2);
    all(lean.slice(6), 70.5, 2);
    for (const i of [0, 1, 2, 3, 4, 5]) expect(on(hs, i).filter((h) => Math.sign(h.z - ring[i].z) === Math.sign(ring[i].z) && Math.abs(h.z - ring[i].z) > 1)).toHaveLength(1);
  });

  it("an atom of five bonds: in the corner of the bipyramid the others leave", () => {
    const r = 1.55;
    const at = (deg: number): P => ({ x: r * Math.cos(deg * DEG), y: r * Math.sin(deg * DEG), z: 0 });
    const atoms = [{ el: "P", x: 0, y: 0, z: 0 }, { el: "F", ...at(120) }, { el: "F", ...at(240) }, { el: "F", x: 0, y: 0, z: r }, { el: "F", x: 0, y: 0, z: -r }];
    const [h] = hydrogensByShape(atoms, [1, 2, 3, 4].map((k) => ({ a1: 0, a2: k, order: 1 })), [1, 0, 0, 0, 0]);
    expect(angle(h, atoms[0], { x: 1, y: 0, z: 0 })).toBeLessThan(0.5);
  });
});

describe("on a metal", () => {
  it("a bound ring's hydrogens stand in its plane, out from it, though each carbon is bonded to the metal", () => {
    const ring = [0, 1, 2, 3, 4].map((k) => ({ el: "C", x: 1.21 * Math.cos(k * 72 * DEG), y: 1.21 * Math.sin(k * 72 * DEG), z: 1.65 }));
    const atoms = [...ring, { el: "Fe", x: 0, y: 0, z: 0 }];
    const bonds = [...ring.map((_, k) => ({ a1: k, a2: (k + 1) % 5, order: k === 1 || k === 3 ? 2 : 1 })), ...ring.map((_, k) => ({ a1: k, a2: 5, order: 9 }))];
    const hs = hydrogensByShape(atoms, bonds, [1, 1, 1, 1, 1, 0]);
    all(hs.map((h) => h.z), 1.65, 0.01);
    all(hs.map((h) => Math.hypot(h.x, h.y)), 1.21 + 1.08, 0.01);
  });

  it("an ammonia's three hydrogens point away from its metal, a water's two as well, none near it", () => {
    for (const [el, count] of [["N", 3], ["O", 2]] as const) {
      const { atoms, bonds } = built([["Pt"], [el, 0, 9, 2.05]]);
      const hs = hydrogensByShape(atoms, bonds, [0, count]);
      all(hs.map((h) => angle(h, atoms[1], atoms[0])), 109.5, 0.1);
      expect(nearest(atoms, hs)).toBeGreaterThan(2.5);
    }
  });

  it("an ethene on a metal: its hydrogens on both sides of the plane the metal and its carbons are in", () => {
    const atoms = [{ el: "C", x: 0.7, y: 0, z: 2.05 }, { el: "C", x: -0.7, y: 0, z: 2.05 }, { el: "Pt", x: 0, y: 0, z: 0 }];
    const hs = hydrogensByShape(atoms, [{ a1: 0, a2: 1, order: 2 }, { a1: 0, a2: 2, order: 1 }, { a1: 1, a2: 2, order: 1 }], [2, 2, 0]);
    all(hs.map((h) => Math.abs(h.y)), 1.08 * Math.sin(60 * DEG), 0.01);
    all(hs.map((h) => h.z), 2.05, 0.01);
  });
});

describe("room for them", () => {
  it("a hydroxyl's goes to another staggered place where an atom of another molecule stands in the first", () => {
    const { atoms, bonds } = built([["C"], ["C", 0, 1, 1.53], ["O", 0, 1, 1.42, [1, 109.5]]]);
    const free = on(hydrogensByShape(atoms, bonds, [2, 3, 1]), 2)[0];
    // (2.2 angstroms from the oxygen, where that hydrogen points)
    const out = plusOn(atoms[2], free, 2.2);
    const [there] = on(hydrogensByShape(atoms, bonds, [2, 3, 1], [{ el: "C", ...out }]), 2);
    expect(far(there, free)).toBeGreaterThan(1.4);
    expect(far(there, out)).toBeGreaterThan(CLASH);
    expect(Math.round(turn(there, atoms[2], atoms[0], atoms[1])) % 60).toBe(0);
  });

  it("a methyl turns off its staggered place where one of its hydrogens would stand on another atom, and only there", () => {
    const { atoms, bonds } = built([["C"], ["C", 0, 1, 1.53]]);
    const [h] = on(hydrogensByShape(atoms, bonds, [3, 3]), 0);
    const out = { el: "O", ...plusOn(atoms[0], h, 2.55) };
    const hs = on(hydrogensByShape(atoms, bonds, [3, 3], [out]), 0);
    expect(Math.min(...hs.map((q) => far(q, out)))).toBeGreaterThanOrEqual(CLASH);
    expect(on(hydrogensByShape(atoms, bonds, [3, 3], [{ el: "O", ...plusOn(atoms[0], h, 3.9) }]), 0)[0]).toEqual(h);
  });

  it("sixty-four waters, 2.8 angstroms apart: no hydrogen nearer another molecule than that", () => {
    const atoms = Array.from({ length: 64 }, (_, i) => ({ el: "O", x: 2.8 * (i % 4), y: 2.8 * (Math.floor(i / 4) % 4), z: 2.8 * Math.floor(i / 16) }));
    const hs = hydrogensByShape(atoms, [], atoms.map(() => 2));
    expect(hs).toHaveLength(128);
    expect(nearest(atoms, hs)).toBeGreaterThan(CLASH);
  });

  it("in the atoms' order, as many as told, and nothing there is moved or changed", () => {
    const { atoms, bonds } = built([["O"], ["C", 0, 1, 1.42], ["C", 1, 1, 1.53, [0, 109.5]], ["N", 2, 1, 1.47, [1, 109.5], [0, 60]]]);
    const before = JSON.stringify([atoms, bonds]);
    const hs = hydrogensByShape(atoms, bonds, [1, 2, 2, 2]);
    expect(hs.map((h) => h.on)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(JSON.stringify([atoms, bonds])).toBe(before);
    expect(hydrogensByShape(atoms, bonds, [0, 0, 0, 0])).toEqual([]);
  });
});
