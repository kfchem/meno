import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { junctionsEased } from "./junctions";
import { perceive } from "./perceive";
import { placeRingSystem } from "./ringSystem";
import benchmark from "../../../scripts/layout/molecules.json";
import heldOut from "../../../scripts/layout/heldout.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

/**
 * Where a large ring or a bridge runs through an atom small rings hold (docs/LAYOUT-2D.md, *Junctions drawn in*): the small rings
 * regular, the large ring taking the strain (IUPAC 2008, GR-3.3.4), and a junction left a T - two bonds nearly in
 * line - drawn in to a Y, no two of its bonds more than 150 degrees apart, where that can be done within bounds. The known answers are those of the construction: a regular six-membered ring's angles are 120
 * degrees, a five-membered one's 108; three bonds no two more than 150 apart. Atoms by their index in the SMILES.
 */

const smilesOf = (name: string) => [...benchmark.molecules, ...heldOut.molecules].find((m) => m.name === name)!.smiles!;
const deg = (r: number) => (r * 180) / Math.PI;

function laid(name: string) {
  const input = fromSmiles(smilesOf(name));
  const out = layout2D(input);
  const heavy = (a: number) =>
    input.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((v) => input.atoms[v].el !== "H");
  const way = (a: number, b: number) => Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]);
  // (the angle at b between its bonds to a and c)
  const angle = (a: number, b: number, c: number) => Math.abs(deg(Math.atan2(Math.sin(way(b, a) - way(b, c)), Math.cos(way(b, a) - way(b, c)))));
  // (the widest angle between two of an atom's bonds to heavy atoms, the shorter way round)
  const widest = (a: number) => {
    const n = heavy(a);
    return Math.max(...n.flatMap((b, i) => n.slice(i + 1).map((c) => angle(b, a, c))));
  };
  const length = (a: number, b: number) => Math.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b]);
  // (each angle of a ring given in order round it)
  const angles = (ring: readonly number[]) => ring.map((a, k) => angle(ring[(k + ring.length - 1) % ring.length], a, ring[(k + 1) % ring.length]));
  return { widest, angle, angles, length };
}

describe("a junction where a large ring or a bridge meets small rings, drawn in", () => {
  it("vinblastine: C4 and N11 no more than 150 degrees between two bonds, the piperidine's own angles within 10 of 120, the benzene rings regular", () => {
    const { widest, angle, angles } = laid("Vinblastine");
    expect(widest(4)).toBeLessThanOrEqual(150);
    expect(widest(11)).toBeLessThanOrEqual(150);
    // (the piperidine C2-C3-C4-C12-N11-C13: its bridge C12 drawn inside it, the angles at C4 and N11 its own)
    for (const [a, b, c] of [
      [13, 2, 3],
      [2, 3, 4],
      [4, 12, 11],
      [11, 13, 2],
    ])
      expect(Math.abs(angle(a, b, c) - 120)).toBeLessThanOrEqual(10);
    for (const t of angles([14, 15, 16, 17, 18, 19])) expect(Math.abs(t - 120)).toBeLessThanOrEqual(1);
  }, measured(4_000));

  it("strychnine: N2 kept as drawn - drawn in to a Y, its bond to its CH would be about 0.6 of a bond - its bonds whole", () => {
    const { widest, length } = laid("Strychnine");
    expect(widest(2)).toBeGreaterThan(150);
    for (const b of [1, 3, 17]) expect(length(2, b)).toBeGreaterThanOrEqual(0.8 * length(0, 1));
  }, measured(2_000));

  // (ingenol's C8, at 154 degrees, is drawn in only by opening C4 of its three-membered ring past the 171 it is drawn at, and
  // cytochalasin D's C27, at 162, only with its lactam's bonds, a quarter of a bond long as its eleven-membered ring leaves them: left)
  it.each(["Morphine", "Codeine", "Quinine", "Artemisinin", "Reserpine", "Ingenol", "Cytochalasin D"])("%s: no junction drawn in, nothing moved", (name) => {
    const mol = perceive(fromSmiles(smilesOf(name)));
    for (const sys of mol.systems) {
      const placed = placeRingSystem(mol, sys, 0);
      expect(junctionsEased(mol, sys, placed)).toBe(placed);
    }
  });
});
