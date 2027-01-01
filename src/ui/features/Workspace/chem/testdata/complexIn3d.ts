// Complexes of rings bound to a metal face-on in 3D, with their hydrogens, and a stand-in for the plugin that draws them.
import { writeMolfile } from "../../../../../lib/chem/molWriter";

/** By name: atoms beyond the ring's own atom, each by its distance outwards, along the ring's order and up, in angstroms, and what it is bonded to (-1, the ring's atom). */
export const GROUPS: Record<string, [string, number, number, number, number, number][]> = {
  H: [["H", 1.08, 0, 0, -1, 1]],
  CHO: [["C", 1.46, 0, 0, -1, 1], ["O", 2.07, 1.05, 0, 0, 2], ["H", 2, -0.95, 0, 0, 1]],
  CH3: [["C", 1.5, 0, 0, -1, 1], ["H", 1.87, 1.02, 0, 0, 1], ["H", 1.87, -0.51, 0.88, 0, 1], ["H", 1.87, -0.51, -0.88, 0, 1]],
  OCH3: [["O", 1.36, 0, 0, -1, 1], ["C", 2.06, 1.23, 0, 0, 1], ["H", 3.13, 1.03, 0, 1, 1], ["H", 1.8, 1.8, 0.89, 1, 1], ["H", 1.8, 1.8, -0.89, 1, 1]],
};
export type Ring = { n: 5 | 6; up: 1 | -1; way: 1 | -1; groups: Record<number, string> };
/** A complex in 3D: its rings over (`up` 1) or under the metal, each one's atoms against the clock as seen from above (`way` 1) or with it; three carbonyls under it, where asked; turned out of the axes. Its rings bound by a line to each atom, or by their middles. */
export const inSpace = (metal: string, rings: Ring[], lines: boolean, carbonyls = false) => {
  const atoms: { el: string; p: number[] }[] = [];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  const add = (el: string, p: number[]) => atoms.push({ el, p }) - 1;
  const bound: number[][] = [];
  for (const { n, up, way, groups } of rings) {
    const at = (k: number, out: number, along: number, z: number) => {
      const [t, r] = [(way * 2 * Math.PI * k) / n + (up < 0 ? 0.3 : 0), n === 5 ? 1.21 : 1.41];
      return [(r + out) * Math.cos(t) - way * along * Math.sin(t), (r + out) * Math.sin(t) + way * along * Math.cos(t), up * (n === 5 ? 1.65 : 1.72) + z];
    };
    const ring = Array.from({ length: n }, (_, k) => add("C", at(k, 0, 0, 0)));
    ring.forEach((a, k) => bonds.push({ a1: a, a2: ring[(k + 1) % n], order: 1 }));
    ring.forEach((a, k) => {
      const own: number[] = [];
      for (const [el, out, along, z, to, order] of GROUPS[groups[k] ?? "H"]) {
        own.push(add(el, at(k, out, along, z)));
        bonds.push({ a1: to < 0 ? a : own[to], a2: own[own.length - 1], order });
      }
    });
    bound.push(ring);
  }
  const centre = add(metal, [0, 0, 0]);
  for (let k = 0; carbonyls && k < 3; k++) {
    const way = [0.8 * Math.cos(0.5 + (k * 2 * Math.PI) / 3), 0.8 * Math.sin(0.5 + (k * 2 * Math.PI) / 3), -0.6];
    const [c, o] = [1.84, 2.99].map((r, i) => add("CO"[i], way.map((x) => x * r)));
    bonds.push({ a1: centre, a2: c, order: 1 }, { a1: c, a2: o, order: 3 });
  }
  if (lines) bonds.push(...bound.flat().map((a) => ({ a1: centre, a2: a, order: 1 })));
  const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
  const turn = ([x, y, z]: number[]) => ({ x: x * c - z * s, y: y * c - (x * s + z * c) * s, z: y * s + (x * s + z * c) * c });
  return { id: 1, at: { x: 0, y: 0 }, atoms: atoms.map(({ el, p }) => ({ el, charge: 0, ...turn(p) })), bonds, ...(lines ? {} : { centres: bound.map((ring) => ({ metal: centre, atoms: ring })) }) };
};
/** The plugin's answer: the heavy atoms in their order, flat as they are seen, with the bonds it was sent. */
export const plugin = (m: ReturnType<typeof inSpace>) => {
  const heavy = m.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
  return {
    request: async () => ({
      molblock: writeMolfile({ atoms: heavy.map((i) => ({ id: i + 1, x: m.atoms[i].x, y: m.atoms[i].y, el: m.atoms[i].el })), bonds: m.bonds.filter((b) => heavy.includes(b.a1) && heavy.includes(b.a2)).map((b) => ({ a: b.a1 + 1, b: b.a2 + 1, order: b.order as 1 | 2 | 3 })) }),
      perceived: true,
    }),
  };
};
