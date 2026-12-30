import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

/** The least distance, in bonds, between the atoms of a ring and the atoms bonded neither to them nor to a neighbour of theirs; and how far the ring's middle lies right of `alpha`. */
function ringAt(smiles: string, ring: readonly number[], alpha: number): { room: number; right: number } {
  const input = fromSmiles(smiles);
  const { x, y } = layout2D(input);
  const near = input.atoms.map((_, i) => new Set(input.bonds.flatMap(({ a, b }) => (a === i ? [b] : b === i ? [a] : []))));
  const far = (a: number, b: number) => !near[a].has(b) && ![...near[a]].some((c) => near[b].has(c));
  const room = Math.min(...ring.flatMap((a) => input.atoms.flatMap((_, b) => (!ring.includes(b) && far(a, b) ? [Math.hypot(x[a] - x[b], y[a] - y[b])] : []))));
  return { room, right: ring.reduce((t, a) => t + x[a], 0) / ring.length - x[alpha] };
}

const TYR = "N[C@@H](Cc1ccc(O)cc1)C(=O)";
const PHE = "N[C@@H](Cc1ccccc1)C(=O)";
const GLY = "NCC(=O)";
const LEU = "N[C@@H](CC(C)C)C(=O)";

describe("a side chain's ring on a peptide's main chain stands where it has room", () => {
  // (toward the C end it stood a bond from the next residue's N, 1.00; histidine's 1.09)
  it.each([
    ["Tyr-Gly", `${TYR}${GLY}O`, [3, 4, 5, 6, 8, 9], 1, 1.73],
    ["Leu-enkephalin's tyrosine", `${TYR}${GLY}${GLY}${PHE}${LEU}O`, [3, 4, 5, 6, 8, 9], 1, 1.73],
    ["Phe-Gly", `${PHE}${GLY}O`, [3, 4, 5, 6, 7, 8], 1, 1.73],
    ["His-Gly", `N[C@@H](Cc1c[nH]cn1)C(=O)${GLY}O`, [3, 4, 5, 6, 7], 1, 1.84],
    ["Tyr-Gly amide", `${TYR}${GLY}N`, [3, 4, 5, 6, 8, 9], 1, 1.73],
  ])("%s: at the N end, turned toward it", (_, smiles, ring, alpha, least) => {
    const { room, right } = ringAt(smiles, ring, alpha);
    expect(room).toBeGreaterThan(least - 0.01);
    expect(right).toBeLessThan(-0.5);
    const input = fromSmiles(smiles);
    for (const seed of SHUFFLE_SEEDS.slice(0, 3)) {
      const other = shuffled(input, seed);
      expect(asSeen(other, layout2D(other))).toEqual(asSeen(input, layout2D(input)));
    }
  }, 60000);

  it("with a C=O or an N-methyl before it, as it was, toward the C end: neither side is freer (Ala-Phe-Leu, N-acetyl- and N-methyl-Phe-Gly)", () => {
    const inside = ringAt(`N[C@@H](C)C(=O)${PHE}${LEU}O`, [8, 9, 10, 11, 12, 13], 6);
    expect(inside.room).toBeCloseTo(1, 2);
    expect(inside.right).toBeGreaterThan(0.5);
    const acetyl = ringAt(`CC(=O)${PHE}${GLY}O`, [6, 7, 8, 9, 10, 11], 4);
    expect(acetyl.room).toBeCloseTo(1, 2);
    expect(acetyl.right).toBeGreaterThan(0.5);
    const methyl = ringAt(`C${PHE}${GLY}O`, [4, 5, 6, 7, 8, 9], 2);
    expect(methyl.room).toBeCloseTo(1, 2);
    expect(methyl.right).toBeGreaterThan(0.5);
  }, 60000);

  // (the ring of the third residue had been sent toward the N end by the fifth's, its CH2 opened to 140 degrees: 0.60 of a bond from the O
  // of the C=O before it)
  it.each([
    ["Tyr-D-Ala-Phe-Gly-Tyr-Pro-Ser amide", `${TYR}N[C@H](C)C(=O)${PHE}${GLY}${TYR}N1CCC[C@H]1C(=O)N[C@@H](CO)C(=O)N`],
    ["Tyr-D-Ala-Phe-Val-Phe-Pro", `${TYR}N[C@H](C)C(=O)${PHE}N[C@@H](C(C)C)C(=O)${PHE}N1CCC[C@H]1C(=O)O`],
  ])("%s: the third residue's ring goes over from the C=O before it to the N-H after it, its angles as they were", (_, smiles) => {
    const input = fromSmiles(smiles);
    const { x, y } = layout2D(input);
    const [n, alpha, beta, ring] = [17, 18, 19, 20];
    expect(input.atoms[n].el).toBe("N");
    const { room, right } = ringAt(smiles, [20, 21, 22, 23, 24, 25], alpha);
    expect(room).toBeCloseTo(1, 1);
    expect(right).toBeGreaterThan(0.5);
    const at = (a: number, b: number, c: number) => {
      const turn = Math.abs(Math.atan2(y[a] - y[b], x[a] - x[b]) - Math.atan2(y[c] - y[b], x[c] - x[b])) * (180 / Math.PI);
      return Math.min(turn, 360 - turn);
    };
    expect(at(alpha, beta, ring)).toBeCloseTo(140, 0);
    // the H of the next N-H, written two thirds of a bond below its N
    const next = 28;
    expect(input.atoms[next].el).toBe("N");
    const h = { x: x[next], y: y[next] - 0.67 * Math.sign(y[alpha] - y[beta]) };
    expect(Math.min(...[20, 21, 22, 23, 24, 25].map((a) => Math.hypot(x[a] - h.x, y[a] - h.y)))).toBeGreaterThan(0.9);
  }, 60000);

  it("before a proline it stays toward the N end: the proline's ring is in the way on the other side (Tyr-Pro-Phe-Pro-Gly)", () => {
    const { room, right } = ringAt(`${TYR}N1CCC[C@H]1C(=O)${PHE}N1CCC[C@H]1C(=O)${GLY}O`, [22, 23, 24, 25, 26, 27], 20);
    expect(room).toBeCloseTo(0.6, 1);
    expect(right).toBeLessThan(-0.5);
  }, 60000);
});
