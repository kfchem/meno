import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readComponent } from "../../../../lib/chem/ccd";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { parseXYZ } from "../../../../utils/structureParsers";
import { ALIKE_WAYS, Sameness, SAME_CONFORMER, turnsTogether, work } from "./sameConformer";
import { acrossOf, add, alkane, allene, benzene, biphenyl, Build, butane, chain, chairOver, dichloroethane, diol, elsewhere, ethane, ferrocene, fourSilyls, fullerene, helices, hexaButylBenzene, hydride, inLine, neopentane, onMetal, phosphine, rad, reflected, ring, type Shape, tetrahedral, triButylPhosphine, twistOver, unit, type V } from "./shapes.fixtures";
import { measured } from "../../../../testing/timeouts";

const same = (s: Shape) => new Sameness(s.atoms, s.bonds, s.xyz.flat());
/** In how many ways a conformer can be turned to lie as it lay. */
const number = (s: Shape) => same(s).ontoItself(s.xyz.flat()).length;

/** But-2-yne, its methyls staggered, its two inner carbons `off` the line of the outer two. */
function butyne(off = 0): Shape {
  const b = inLine(["C", "C", "C", "C"], [1.46, 1.2, 1.46], [1, 3, 1]) as Build;
  for (const k of [1, 2]) b.xyz[k] = [b.xyz[k][0], off, 0];
  const [s, c] = [Math.sin(rad(110.5)), Math.cos(rad(110.5))];
  for (const [on, way, turn] of [[0, 1, 0], [3, -1, 60]] as const)
    for (const t of [0, 120, 240]) b.at("H", [b.xyz[on][0] + way * 1.09 * c, 1.09 * s * Math.cos(rad(t + turn)), 1.09 * s * Math.sin(rad(t + turn))], [on]);
  return b;
}
/** Cyclohexane's boat: two carbons across from each other over the plane of the other four. */
const boat = () => ring((k) => 0.43 * Math.cos(rad(120 * k)));

describe("In how many ways a conformer lies on itself, turned alone: its rotational symmetry number", () => {
  // (each by its point group's turns: Cn n, Dn, Dnh and Dnd 2n, T and Td 12, a mirror plane or a centre alone 1; on a line, 2 where its two ends are alike, else 1)
  const known: [string, () => Shape, number][] = [
    ["one atom", () => inLine(["He"], [], []), 1],
    ["HCl, a line of unlike ends", () => inLine(["H", "Cl"], [1.27], [1]), 1],
    ["H2", () => inLine(["H", "H"], [0.74], [1]), 2],
    ["CO2, a line of like ends", () => inLine(["O", "C", "O"], [1.16, 1.16], [2, 2]), 2],
    ["ethyne", () => inLine(["H", "C", "C", "H"], [1.06, 1.2, 1.06], [1, 3, 1]), 2],
    ["HCN", () => inLine(["H", "C", "N"], [1.07, 1.16], [1, 3]), 1],
    ["water, C2v", () => hydride("O", 2, 52.25, 0.96), 2],
    ["ammonia, C3v", () => hydride("N", 3, 68, 1.01), 3],
    ["methane, Td", () => tetrahedral("C", [["H", 1.09], ["H", 1.09], ["H", 1.09], ["H", 1.09]]), 12],
    ["chloroform, C3v", () => tetrahedral("C", [["H", 1.09], ["Cl", 1.77], ["Cl", 1.77], ["Cl", 1.77]]), 3],
    ["dichloromethane, C2v", () => tetrahedral("C", [["H", 1.09], ["H", 1.09], ["Cl", 1.77], ["Cl", 1.77]]), 2],
    ["ethane staggered, D3d", () => ethane(60), 6],
    ["ethane eclipsed, D3h", () => ethane(0), 6],
    ["ethane between the two, D3", () => ethane(25), 6],
    ["but-2-yne, its carbons on a line, D3d", () => butyne(), 6],
    ["benzene, D6h, drawn as one Kekule structure", benzene, 12],
    ["allene, D2d", allene, 4],
    ["neopentane, Td", neopentane, 12],
    ["cyclohexane's chair, D3d", () => ring(chairOver), 6],
    ["cyclohexane's twist-boat, D2", () => ring(twistOver), 4],
    ["cyclohexane's boat, C2v", boat, 2],
    ["butane anti, C2h", () => butane(180), 2],
    ["butane gauche, C2", () => butane(65), 2],
    ["1,2-dichloroethane anti, C2h", () => dichloroethane(180), 2],
    ["1,2-dichloroethane gauche, C2", () => dichloroethane(65), 2],
    ["pentane tt, C2v", () => alkane(180, 180), 2],
    ["pentane tg, C1", () => alkane(180, 65), 1],
    ["pentane g+g+, C2", () => alkane(65, 65), 2],
    ["pentane g+g-, a mirror plane alone, Cs", () => alkane(65, -65), 1],
    ["hexane g+tg-, a centre alone, Ci", () => alkane(65, 180, -65), 1],
    ["propane-1,3-diol tttt, C2v", () => diol(180, 180, 180, 180), 2],
    ["biphenyl twisted, D2", () => biphenyl(44), 4],
    ["biphenyl flat, D2h", () => biphenyl(0), 4],
    ["ferrocene staggered, D5d", () => ferrocene(36), 10],
    ["ferrocene eclipsed, D5h", () => ferrocene(0), 10],
    ["1,1'-dichloroferrocene, its chlorines eclipsed, C2v", () => ferrocene(0, true), 2],
    ["triphenylphosphine's propeller, C3", () => phosphine(40, 40, 40), 3],
    ["the same, one ring turned the other way", () => phosphine(40, 40, -40), 1],
  ];
  it.each(known)("%s", (_, of, n) => {
    expect(number(of())).toBe(n);
    // (wherever it lies, and of its mirror image the same)
    expect(number(elsewhere(of()))).toBe(n);
    expect(number(reflected(of()))).toBe(n);
  });

  it("tells isotopes apart: CH2D-CH3 has no symmetry, CHD3 three ways", () => {
    const one = ethane(60);
    one.atoms[2] = { el: "H", isotope: 2 } as Shape["atoms"][number];
    expect(number(one)).toBe(1);
    const three = tetrahedral("C", [["H", 1.09], ["H", 1.09], ["H", 1.09], ["H", 1.09]]);
    for (const k of [2, 3, 4]) three.atoms[k] = { el: "H", isotope: 2 } as Shape["atoms"][number];
    expect(number(three)).toBe(3);
  });

  it("gives where each atom is taken, its atoms as they are among them, each way within reach by turning alone", () => {
    const s = biphenyl(44);
    const ways = same(s).ontoItself(s.xyz.flat())!;
    expect(ways[0]).toEqual(s.atoms.map((_, i) => i));
    expect(new Set(ways.map(String)).size).toBe(4);
    for (const to of ways) expect(rmsd(s.xyz.flat(), to.flatMap((j) => s.xyz[j]))).toBeLessThan(1e-6);
  });

  it("holds to the 0.01 A that says two conformers are one: a gauche form settled to within it has its two, one further off has one", () => {
    // (one of its 14 atoms moved by d: laid on itself the other way round, two atoms are d off, so some d x sqrt(2 / 14) = 0.38 d)
    const off = (d: number): Shape => {
      const s = butane(65);
      const xyz = s.xyz.map((p): V => [...p]);
      xyz[4][2] += d;
      return { atoms: s.atoms, bonds: s.bonds, xyz };
    };
    expect(number(off(0.02))).toBe(2);
    expect(number(off(0.04))).toBe(1);
  });

  it("a chain on a line but for a hair is told by its hydrogens, not by which way it is bent", () => {
    expect(number(butyne(0.004))).toBe(6);
  });

  it("is always a symmetry's own number: of three twofold axes, two within reach and their turns one after the other not, one is counted", () => {
    // (ethane, its C-H bonds longer by d cos(t - 60) at the angle t about its axis: turned over at 30 and at 90 degrees the
    //  lengths are off by d, turned over at 150 by 2 d, turned a third by 1.73 d)
    const s = ethane(60);
    const xyz = s.xyz.map((p, i): V => {
      if (i < 2) return [...p];
      const on = s.xyz[i < 5 ? 0 : 1];
      const t = [0, 120, 240, 60, 180, 300][i - 2];
      const k = 1 + (0.014 * Math.cos(rad(t - 60))) / 1.09;
      return [on[0] + (p[0] - on[0]) * k, p[1] * k, p[2] * k];
    });
    const bent = { atoms: s.atoms, bonds: s.bonds, xyz };
    // (its hydrogens at 0, 120, 240 on the one carbon, 60, 180, 300 on the other; over at a: t to 2 a - t, the ends changed)
    const [front, back] = [[0, 120, 240], [60, 180, 300]];
    const at = (t: number, end: 0 | 1) => 2 + 3 * end + [front, back][end].indexOf(((t % 360) + 360) % 360);
    const over = (a: number) => [1, 0, ...front.map((t) => at(2 * a - t, 1)), ...back.map((t) => at(2 * a - t, 0))];
    const third = [0, 1, ...front.map((t) => at(t + 120, 0)), ...back.map((t) => at(t + 120, 1))];
    const apart = (to: number[]) => rmsd(xyz.flat(), to.flatMap((j) => xyz[j]));
    expect([over(30), over(90), over(150), third].map((to) => apart(to) <= 0.01)).toEqual([true, true, false, false]);
    expect(number(bent)).toBe(2);
  });
});

/** Turned by 120 degrees `k` times about z. */
const third = (k: number) => ([x, y, z]: V): V => [Math.cos(rad(120 * k)) * x - Math.sin(rad(120 * k)) * y, Math.sin(rad(120 * k)) * x + Math.cos(rad(120 * k)) * y, z];
/** `s`, its atom `k` moved by `d`. */
const nudged = (s: Shape, k: number, d: number): Shape => ({ ...s, atoms: s.atoms, bonds: s.bonds, xyz: s.xyz.map((p, i): V => (i === k ? [p[0], p[1], p[2] + d] : p)) });

describe("The same of a molecule that maps onto itself in more ways than can be tried", () => {
  /** Bis(tri-tert-butylphosphine)platinum, P-Pt-P on a line, the one phosphine the other turned half about a line across it. */
  const twoPhosphines = (w: number) => onMetal("Pt", triButylPhosphine(w, w, w), [([x, y, z]) => [x, y, z - 2.25], ([x, y, z]) => [x, -y, 2.25 - z]]);
  /** Tris(triphenylphosphine)platinum, its three phosphines around it in one plane, each a propeller about its P-Pt bond. */
  const threePhosphines = (...ws: number[]) => onMetal("Pt", phosphine(...ws), [0, 1, 2].map((k) => ([x, y, z]: V): V => third(k)([2.28 - z, y, x])));
  // (each by hand, with the ways its atoms but the hydrogens could be taken: n! for n groups alike, times 3! for each one's three methyls or
  //  rings, times 2 for each phenyl's two sides - and its turns alone)
  const known: [string, () => Shape, number][] = [
    // 3! x 3!^3 = 1,296 ways; one threefold axis, through P
    ["tri-tert-butylphosphine's propeller, C3", () => triButylPhosphine(20, 20, 20), 3],
    ["the same, staggered, C3v", () => triButylPhosphine(60, 60, 60), 3],
    ["the same, one group turned otherwise", () => triButylPhosphine(20, 20, 35), 1],
    // 4! x 3!^4 = 31,104 ways; T: the whole, 8 thirds, 3 halves
    ["tetrakis(trimethylsilyl)methane, staggered, Td", () => fourSilyls("C", 1.92, 60, 60, 60, 60), 12],
    ["tetrakis(trimethylsilyl)silane, each group turned alike, T", () => fourSilyls("Si", 2.35, 45, 45, 45, 45), 12],
    // (the one axis left goes through the group turned otherwise)
    ["the same, one group turned otherwise, C3", () => fourSilyls("Si", 2.35, 45, 45, 45, 20), 3],
    // 3! x (3! x 2^3)^3 = 663,552 ways. Three at most, never six: a halfturn that keeps a planar PtP3 goes along a Pt-P bond, and would have to
    // take one of the three rings on that P onto itself, which stands on no line with it
    ["tris(triphenylphosphine)platinum, C3", () => threePhosphines(40, 40, 40), 3],
    ["the same, a ring on each P turned otherwise, C3 still", () => threePhosphines(40, 40, -40), 3],
    // 2 x 1,296^2 = 3,359,232 ways; the threefold axis along P-Pt-P, and three halfturns across it
    ["bis(tri-tert-butylphosphine)platinum, D3", () => twoPhosphines(20), 6],
    ["the same, staggered, D3d", () => twoPhosphines(60), 6],
    // 12 x 3!^6 = 559,872 ways. The ring's twelve turns are six here: a halfturn through an atom would have to take one of the three methyls on
    // it onto itself
    ["hexa-tert-butylbenzene, its groups turned alike round the ring, C6", () => hexaButylBenzene(20, 20, 20, 20, 20, 20), 6],
    ["the same, turned from the ring's two sides by turns, D3", () => hexaButylBenzene(20, 200, 20, 200, 20, 200), 6],
    ["the same, two across from each other turned otherwise, C2", () => hexaButylBenzene(20, 20, 45, 20, 20, 45), 2],
  ];
  it.each(known)("%s", (_, of, n) => {
    const s = of();
    expect(same(s).capped).toBe(true);
    expect(number(s)).toBe(n);
    expect(number(elsewhere(s))).toBe(n);
    expect(number(reflected(s))).toBe(n);
  });

  it("buckminsterfullerene, Ih: sixty turns - the whole, 24 fifths, 20 thirds, 15 halves", () => {
    const s = fullerene();
    expect([s.atoms.length, s.bonds.length, s.bonds.filter((b) => b.order === 2).length]).toEqual([60, 90, 30]);
    const before = work.turns;
    expect(number(elsewhere(s))).toBe(60);
    // (one atom to any of 60, the other to those as far from it alone: not 60 x 60 turns)
    expect(work.turns - before).toBeLessThanOrEqual(240);
    // (one of its atoms out by 0.1 A, sqrt(2 / 60) x 0.1 = 0.018 A over all: the halfturns, which move every atom, are gone with the rest)
    expect(number(nudged(s, 0, 0.1))).toBe(1);
  });

  it("holds to the same 0.01 A: a methyl carbon of tri-tert-butylphosphine out by d is off by d x sqrt(2 / 40) = 0.22 d", () => {
    const s = triButylPhosphine(20, 20, 20);
    expect(s.atoms).toHaveLength(40);
    // (0.0067 A, and 0.0134 A)
    expect([number(nudged(s, 2, 0.03)), number(nudged(s, 2, 0.06))]).toEqual([3, 1]);
  });

  it("never takes an atom to one of another kind or other bonds: an isotope in one methyl, and a bond more between two groups", () => {
    const s = triButylPhosphine(20, 20, 20);
    const labelled = { ...s, atoms: s.atoms.map((a, i) => (i === 2 ? { ...a, isotope: 13 } : a)), bonds: s.bonds };
    expect(number(labelled)).toBe(1);
    // (methyl carbons 2 and 15, of the first two groups, in one place still: joined by a bond, the third group is another)
    expect([s.atoms[2].el, s.atoms[15].el]).toEqual(["C", "C"]);
    expect(number({ ...s, atoms: s.atoms, bonds: [...s.bonds, { a1: 2, a2: 15, order: 1 }] })).toBe(1);
  });

  it("nor a bond to where there is none, or to one of another order, though every atom stands where one like it stood", () => {
    // (two H2 at the corners of a square, four turns of the eight a square has: a quarter turn takes each bond across the gap)
    const pair = new Build();
    for (const [x, y, on] of [[0, 0, -1], [0.74, 0, 0], [0, 0.74, -1], [0.74, 0.74, 2]]) pair.at("H", [x, y, 0], on < 0 ? [] : [on]);
    expect(number(pair)).toBe(4);
    // (cyclobutadiene, were its bonds all as long: a quarter turn takes each double bond onto a single one)
    const four = new Build();
    const corner = (r: number, k: number): V => [r * Math.cos(rad(90 * k)), r * Math.sin(rad(90 * k)), 0];
    for (let k = 0; k < 4; k++) four.at("C", corner(1.02, k), k ? [k - 1] : [], k % 2 ? 2 : 1);
    four.bonds.push({ a1: 3, a2: 0, order: 1 });
    for (let k = 0; k < 4; k++) four.at("H", corner(2.1, k), [k]);
    expect(number(four)).toBe(4);
  });

  it("one with no symmetry at all is told so: 1", () => {
    // (three silicons in a chain, two arms alike on each, three ends alike on every arm)
    const b = chain(["Si", "Si", "Si"], [2.35, 2.35]);
    const arms: number[] = [];
    for (const on of [0, 1, 2, 0, 1, 2]) arms.push(b.at("C", [on * 2.3 + arms.length * 0.1, 1.9 * Math.cos(arms.length), 1.9 * Math.sin(arms.length)], [on]));
    for (const a of arms)
      for (let k = 0; k < 3; k++) {
        const c = b.at("C", [b.xyz[a][0] + 1.5 * Math.cos(2 * k), b.xyz[a][1] * 1.8, b.xyz[a][2] * 1.8 + k], [a]);
        b.at("C", [b.xyz[c][0], b.xyz[c][1] * 1.4, b.xyz[c][2] * 1.4], [c]);
      }
    expect(same(b).capped).toBe(true);
    expect(number(b)).toBe(1);
  });

  it("one the size of a protein, in few turns tried: a chain of 130 residues, and of 1,000, 1, two of 130 about a halfturn 2; and 500 waters 1", () => {
    const turnsOf = (s: Shape, n: number) => {
      const before = work.turns;
      expect(number(s)).toBe(n);
      return work.turns - before;
    };
    const one = helices(130, [(p) => p]);
    const two = helices(130, [([x, y, z]) => [x + 9, y, z], ([x, y, z]) => [-x - 9, -y, z]]);
    expect([one.atoms.length, two.atoms.length]).toEqual([2470, 4940]);
    expect(turnsOf(one, 1)).toBeLessThan(20);
    expect(turnsOf(two, 2)).toBeLessThan(20);
    expect(turnsOf(helices(1000, [(p) => p]), 1)).toBeLessThan(20);
    // (each alike as a molecule, anywhere in a ball 15 A wide: any of them could go to any other)
    const pool = new Build();
    for (let k = 0; k < 500; k++) {
      const [r, up, a] = [15 * Math.cbrt((k + 0.5) / 500), 1 - (2 * ((k * 0.7548776662) % 1)), 2 * Math.PI * ((k * 0.5698402909) % 1)];
      const flat = Math.sqrt(1 - up * up);
      const at: V = [r * flat * Math.cos(a), r * flat * Math.sin(a), r * up];
      const o = pool.at("O", at);
      const u = unit([Math.cos(k), Math.sin(2 * k), Math.cos(3 * k + 1)]);
      for (const h of [u, acrossOf([Math.sin(k), 1, Math.cos(k)], u)]) pool.at("H", add(at, h, 0.96), [o]);
    }
    expect(turnsOf(pool, 1)).toBeLessThan(20_000);
  }, measured(2300));
});

/** The turns of a conformer by its atoms' own ways, every one of them laid on it: what its turns found from its places must be, wherever the ways are few enough to list. */
function byEveryWay(s: Shape): number {
  const xyz = s.xyz.flat();
  type Listed = Pick<Sameness, "apart" | "n" | "capped"> & { ways: number[][]; hanging: Map<number, unknown>; core: number[] };
  const listed = (all?: true): Listed => new Sameness(s.atoms, s.bonds, xyz, all) as unknown as Listed;
  let by = listed();
  const [p, q] = [by.core[0], by.core[by.core.length - 1]].map((i) => s.xyz[i]);
  const u = by.core.length > 1 ? unit(add(q, p, -1)) : p;
  const off = Math.max(...by.core.map((i) => Math.hypot(...add(add(s.xyz[i], p, -1), u, -add(s.xyz[i], p, -1).reduce((t, v, d) => t + v * u[d], 0)))));
  // (its atoms but the hydrogens in a line: by the hydrogens too)
  if (by.hanging.size && off < 0.1) by = listed(true);
  expect(by.capped).toBe(false);
  expect(by.ways.length).toBeLessThanOrEqual(ALIKE_WAYS);
  const found = by.ways.flatMap((w) => by.apart(xyz, xyz, SAME_CONFORMER, [w]) ?? []);
  return turnsTogether(found.sort((a, b) => a.rmsd - b.rmsd).map((l) => l.to), by.n).length;
}

describe("The turns found from a conformer's places are those its atoms' own ways give, wherever these are few enough to try", () => {
  const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
  type Place = { el: string; charge?: number; x: number; y: number; z: number };
  const shapeOf = (m: { atoms: readonly Place[]; bonds: readonly { a1: number; a2: number; order: number }[] }): Shape => ({ atoms: m.atoms.map(({ el, charge }) => ({ el, ...(charge ? { charge } : {}) })), bonds: m.bonds.map(({ a1, a2, order }) => ({ a1, a2, order })), xyz: m.atoms.map((a): V => [a.x, a.y, a.z]) });
  /** Every molecule in what a file holds, however deep. */
  const within = (of: unknown): Shape[] => {
    if (!of || typeof of !== "object") return [];
    const m = of as { atoms?: Place[]; bonds?: [number, number, number][] };
    return m.atoms && m.bonds ? [shapeOf({ atoms: m.atoms, bonds: m.bonds.map(([a1, a2, order]) => ({ a1, a2, order })) })] : Object.values(of).flatMap(within);
  };
  const component = (id: string): Shape => {
    const c = readComponent(read(`../../../../lib/chem/testdata/ccd/${id}.cif`))!;
    const at = new Map(c.atoms.map((a, i) => [a.name, i]));
    return shapeOf({ atoms: c.atoms.map((a) => ({ el: a.element, ...(a.charge ? { charge: a.charge } : {}), ...a.at! })), bonds: c.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order ?? 1 })) });
  };
  const made: [string, () => Shape][] = [
    ["methane", () => tetrahedral("C", [["H", 1.09], ["H", 1.09], ["H", 1.09], ["H", 1.09]])],
    ["dichloromethane", () => tetrahedral("C", [["H", 1.09], ["H", 1.09], ["Cl", 1.77], ["Cl", 1.77]])],
    ["water", () => hydride("O", 2, 52.25, 0.96)],
    ["ammonia", () => hydride("N", 3, 68, 1.01)],
    ["ethane", () => ethane(60)],
    ["but-2-yne", () => butyne()],
    ["ethyne", () => inLine(["H", "C", "C", "H"], [1.06, 1.2, 1.06], [1, 3, 1])],
    ["benzene", benzene],
    ["allene", allene],
    ["neopentane", neopentane],
    ["cyclohexane's chair", () => ring(chairOver)],
    ["cyclohexane's twist-boat", () => ring(twistOver)],
    ["butane gauche", () => butane(65)],
    ["butane anti", () => butane(180)],
    ["pentane tt", () => alkane(180, 180)],
    ["pentane g+g-", () => alkane(65, -65)],
    ["propane-1,3-diol tttt", () => diol(180, 180, 180, 180)],
    ["biphenyl", () => biphenyl(44)],
    ["ferrocene", () => ferrocene(36)],
    ["triphenylphosphine", () => phosphine(40, 40, 40)],
    ["buckminsterfullerene", fullerene],
  ];

  it("in every 3D molecule of the repository", () => {
    const files: Shape[] = [
      ...["ACT", "ATP", "GLY", "HEM", "STI"].map(component),
      ...parseXYZ(read("../../../../samples/cholesterol.xyz")).map(shapeOf),
      ...["shape-change", "diels-alder-acrolein"].flatMap((n) => within(JSON.parse(read(`../../../../lib/chem/testdata/${n}.json`)))),
    ];
    expect(files.length).toBeGreaterThan(8);
    for (const s of files) expect(number(s)).toBe(byEveryWay(s));
  });

  it.each(made)("%s, as made and shaken: every atom out by up to d, d from 0.001 to 0.03 A about the limit", (_, of) => {
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
    const s = of();
    expect(number(s)).toBe(byEveryWay(s));
    for (const d of [0.001, 0.005, 0.008, 0.01, 0.012, 0.015, 0.02, 0.03])
      for (let k = 0; k < 3; k++) {
        const shaken: Shape = { ...s, atoms: s.atoms, bonds: s.bonds, xyz: s.xyz.map(([x, y, z]): V => [x + 2 * d * next(), y + 2 * d * next(), z + 2 * d * next()]) };
        expect(number(shaken)).toBe(byEveryWay(shaken));
      }
  }, measured(1_050));
});
