import { describe, expect, it } from "vitest";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { Sameness } from "./sameConformer";
import { alkane, allene, benzene, biphenyl, Build, butane, chain, chairOver, dichloroethane, diol, elsewhere, ethane, ferrocene, hydride, inLine, neopentane, phosphine, rad, reflected, ring, type Shape, tetrahedral, twistOver, type V } from "./shapes.fixtures";

const same = (s: Shape) => new Sameness(s.atoms, s.bonds, s.xyz.flat());
/** In how many ways a conformer can be turned to lie as it lay. */
const number = (s: Shape) => same(s).ontoItself(s.xyz.flat())?.length ?? null;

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

  it("is not told where the ways a molecule maps onto itself are too many to try: none, never 1", () => {
    // (three silicons in a chain, two arms alike on each, three ends alike on every arm: far more than the 1,000 ways that are tried)
    const b = chain(["Si", "Si", "Si"], [2.35, 2.35]);
    const arms: number[] = [];
    for (const on of [0, 1, 2, 0, 1, 2]) arms.push(b.at("C", [on * 2.3 + arms.length * 0.1, 1.9 * Math.cos(arms.length), 1.9 * Math.sin(arms.length)], [on]));
    for (const a of arms)
      for (let k = 0; k < 3; k++) {
        const c = b.at("C", [b.xyz[a][0] + 1.5 * Math.cos(2 * k), b.xyz[a][1] * 1.8, b.xyz[a][2] * 1.8 + k], [a]);
        b.at("C", [b.xyz[c][0], b.xyz[c][1] * 1.4, b.xyz[c][2] * 1.4], [c]);
      }
    expect(same(b).capped).toBe(true);
    expect(number(b)).toBeNull();
  });
});
