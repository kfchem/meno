/** One key for a stereoisomer in 3D however it is turned and bent, and another for each other of the same atoms and bonds. */
import { describe, expect, it } from "vitest";
import type { In3d } from "./cip/in3d";
import { configurationIn3d } from "./configurationIn3d";

type At = [string, number, number, number];
const made = (atoms: At[], bonds: [number, number, number?][]): In3d => ({ atoms: atoms.map(([el]) => ({ el })), bonds: bonds.map(([a1, a2, order = 1]) => ({ a1, a2, order })), xyz: atoms.flatMap(([, x, y, z]) => [x, y, z]) });
const mirrored = (m: In3d): In3d => ({ ...m, xyz: m.xyz.map((v, i) => (i % 3 === 2 ? -v : v)) });
/** Turned about an axis of its own and every place a little off, the same each time. */
const moved = (m: In3d): In3d => {
  const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
  const off = (i: number) => 0.04 * Math.sin(7 * i);
  return { ...m, xyz: m.xyz.flatMap((_, i) => (i % 3 ? [] : [[m.xyz[i], m.xyz[i + 1], m.xyz[i + 2]]])).flatMap(([x, y, z], i) => [c * x - s * z + 3 + off(3 * i), y - 1 + off(3 * i + 1), s * x + c * z + off(3 * i + 2)]) };
};

/** CHFClBr. */
const centre = made([["C", 0, 0, 0], ["F", 1, 0, -0.4], ["Cl", -0.5, 0.9, -0.4], ["Br", -0.5, -0.9, -0.4], ["H", 0, 0, 1]], [[0, 1], [0, 2], [0, 3], [0, 4]]);
/** PFClBr, its fourth place a lone pair's. */
const pyramid = made([["P", 0, 0, 0.6], ["F", 1.2, 0, -0.2], ["Cl", -0.6, 1.1, -0.2], ["Br", -0.6, -1.1, -0.2]], [[0, 1], [0, 2], [0, 3]]);
/** 1,3-difluoroallene, its two ends' planes square to each other. */
const allene = made(
  [["C", -1.3, 0, 0], ["C", 0, 0, 0], ["C", 1.3, 0, 0], ["F", -1.9, 1.1, 0], ["H", -1.8, -0.9, 0], ["F", 1.9, 0, 1.1], ["H", 1.8, 0, -0.9]],
  [[0, 1, 2], [1, 2, 2], [0, 3], [0, 4], [2, 5], [2, 6]],
);
/** 1,2-difluoroethene, its second F on the side of its first (Z) or across (E). */
const alkene = (side: 1 | -1) => made([["C", -0.67, 0, 0], ["C", 0.67, 0, 0], ["F", -1.3, 1.1, 0], ["H", -1.2, -0.9, 0], ["F", 1.3, side * 1.1, 0], ["H", 1.2, side * -0.9, 0]], [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]]);
/** Two benzene rings joined at their first atoms along x, the second turned by `turn` degrees, with `on` their second atoms: a Cl each, or an H. */
function biaryl(turn: number, on: "Cl" | "H"): In3d {
  const t = (turn * Math.PI) / 180;
  const atoms: At[] = [];
  const bonds: [number, number, number?][] = [];
  for (const [side, angle] of [[-1, 0], [1, t]] as const) {
    const first = atoms.length;
    const place = (r: number, k: number): [number, number, number] => {
      const a = Math.PI + (k * Math.PI) / 3;
      const [x, y] = [2.14 + r * Math.cos(a), r * Math.sin(a)];
      return [side * x, y * Math.cos(angle), y * Math.sin(angle)];
    };
    for (let k = 0; k < 6; k++) atoms.push(["C", ...place(1.4, k)]);
    for (let k = 1; k < 6; k++) atoms.push([k === 1 ? on : "H", ...place(k === 1 && on === "Cl" ? 3.1 : 2.5, k)]);
    for (let k = 0; k < 6; k++) bonds.push([first + k, first + ((k + 1) % 6), 1 + (k % 2)]);
    for (let k = 1; k < 6; k++) bonds.push([first + k, first + 5 + k]);
  }
  return made(atoms, [...bonds, [0, 11]]);
}
/** A platinum with two Cl and two N round it in a square, in this order. */
const square = (els: string) => made([["Pt", 0, 0, 0], ...[[2, 0], [0, 2], [-2, 0], [0, -2]].map(([x, y], i): At => [els[i] === "C" ? "Cl" : "N", x, y, 0])], [[0, 1], [0, 2], [0, 3], [0, 4]]);
/** A cobalt of six different places taken in turn by the ends of three pairs. */
const octahedral = made(
  [["Co", 0, 0, 0], ["N", 2, 0, 0], ["N", 0, 2, 0], ["N", -2, 0, 0], ["N", 0, 0, 2], ["N", 0, -2, 0], ["N", 0, 0, -2]],
  [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 2], [3, 4], [5, 6]],
);

describe("the configuration of a molecule in 3D, as one key", () => {
  it.each([
    ["a centre", centre],
    ["a centre with a lone pair", pyramid],
    ["an allene's axis", allene],
    ["a crowded biaryl's axis", biaryl(80, "Cl")],
    ["a complex of three chelates", octahedral],
  ])("of %s: the same turned and a little moved, another for its mirror image", (_, m) => {
    const key = configurationIn3d(m);
    expect(key).not.toBeNull();
    expect(configurationIn3d(moved(m))).toBe(key);
    expect(configurationIn3d(moved(mirrored(m)))).not.toBe(key);
    expect(configurationIn3d(moved(mirrored(m)))).toBe(configurationIn3d(mirrored(m)));
  });

  it("tells E from Z, and which groups of a metal are across from each other", () => {
    expect(configurationIn3d(moved(alkene(1)))).toBe(configurationIn3d(alkene(1)));
    expect(configurationIn3d(alkene(1))).not.toBe(configurationIn3d(alkene(-1)));
    // (the same atoms in the same order, two of them having changed places)
    const [trans, cis] = [square("CNCN"), { ...square("CNCN"), xyz: [0, 0, 0, 2, 0, 0, -2, 0, 0, 0, 2, 0, 0, -2, 0] }];
    expect(configurationIn3d(moved(trans))).toBe(configurationIn3d(trans));
    expect(configurationIn3d(cis)).not.toBe(configurationIn3d(trans));
  });

  it("says nothing of a bond that is not crowded, however it is turned", () => {
    expect(configurationIn3d(biaryl(40, "H"))).toBe(configurationIn3d(biaryl(-40, "H")));
    expect(configurationIn3d(biaryl(40, "Cl"))).not.toBe(configurationIn3d(biaryl(-40, "Cl")));
  });

  it("is none where the places do not say: a centre lying flat, more groups round an atom than are read, a molecule too large", () => {
    expect(configurationIn3d({ ...centre, xyz: centre.xyz.map((v, i) => (i % 3 === 2 ? 0 : v)) })).toBeNull();
    const seven = made([["Fe", 0, 0, 0], ...Array.from({ length: 7 }, (_, k): At => ["N", 2 * Math.cos(k), 2 * Math.sin(k), k / 7])], Array.from({ length: 7 }, (_, k) => [0, k + 1]));
    expect(configurationIn3d(seven)).toBeNull();
    const long = Array.from({ length: 401 }, (_, k): At => ["C", 1.5 * k, k % 2, 0]);
    expect(configurationIn3d(made(long, long.slice(1).map((_, k) => [k, k + 1])))).toBeNull();
  });
});
