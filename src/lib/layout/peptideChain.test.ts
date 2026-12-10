import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import { forgetLaidOut, layout2D, type Layout2D } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";

// A peptide's main chain laid as a regular zigzag, level, its N end on the left - every bond along it 30 degrees above or below level
// in turn, 120 degrees at every atom, each C=O and each side chain's first bond straight up or down on its atom's bisector - and its
// stereocentres marked off it: on the bond that leaves the chain, a side chain's first or a hanging NH2, else on a drawn H. An amino
// acid alone is drawn as before. Atoms by their index in the SMILES; the page's y runs up.

function laid(smiles: string): { input: ReturnType<typeof fromSmiles>; out: Layout2D } {
  forgetLaidOut();
  const input = fromSmiles(smiles);
  return { input, out: layout2D(input) };
}

const smilesOf = (name: string) => benchmark.molecules.find((m) => m.name === name)!.smiles;

/** The direction of the bond from `a` to `b`, in degrees anticlockwise from the page's right. */
const direction = (out: Layout2D, a: number, b: number) => (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;

/** The atoms each centre's marks go to, as [centre, atom] (-1 for a drawn H). */
const marked = (out: Layout2D) => out.wedges.map((w) => [w.from, w.to]);

describe("a peptide's main chain", () => {
  it("lays a tripeptide's as a regular zigzag, level, N end left, each C=O and side chain straight up or down", () => {
    // (Ala-Ala-Ala: C-alphas 1, 6, 11, their methyls 0, 7, 12; C=O carbons 3, 8, 13, their =O 4, 9, 14; amide N's 5, 10; NH2 2)
    const { out } = laid("C[C@H](N)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)O");
    const chain = [1, 3, 5, 6, 8, 10, 11, 13];
    chain.slice(1).forEach((b, i) => expect(direction(out, chain[i], b)).toBeCloseTo(i % 2 ? -30 : 30, 6));
    // (up from a carbon at a peak of the zigzag, down from one in a trough: on its bisector, 120 degrees from both chain bonds)
    expect(direction(out, 3, 4)).toBeCloseTo(90, 6);
    expect(direction(out, 8, 9)).toBeCloseTo(-90, 6);
    expect(direction(out, 6, 7)).toBeCloseTo(90, 6);
    expect(direction(out, 11, 12)).toBeCloseTo(-90, 6);
    // (the N end's NH2 hangs down from its C-alpha, as a lone amino acid's, its methyl carrying the zigzag on to the left)
    expect(direction(out, 1, 2)).toBeCloseTo(-90, 6);
    expect(direction(out, 0, 1)).toBeCloseTo(-30, 6);
  });

  it("lays aspartame's level through its aspartate's side chain, the NH2 hanging below, the acid's C=O up", () => {
    // (COC(=O)[C@H](CC1=CC=CC=C1)NC(=O)[C@H](CC(=O)O)N: HOOC 17-CH2 16-CH 15(NH2 20)-C(=O) 13-NH 12-CH 4(CH2Ph 5)-C(=O) 2-OMe)
    const { out } = laid(smilesOf("Aspartame"));
    const chain = [17, 16, 15, 13, 12, 4, 2];
    chain.slice(1).forEach((b, i) => expect(Math.abs(direction(out, chain[i], b))).toBeCloseTo(30, 6));
    expect(direction(out, 15, 20)).toBeCloseTo(-90, 6);
    expect(out.y[18]).toBeGreaterThan(out.y[17]);
  });

  it("lays oxytocin's tail as a regular zigzag on from its ring, its proline's N and C-alpha turning it the same way", () => {
    // (the cysteine 6's C=O carbon 38 on the ring's side; the proline's N 40 and C-alpha 44; then C(=O) 45, the leucine's N 47,
    // C-alpha 48, C(=O) 53, the glycine's N 55, C-alpha 56, C(=O)NH2 57)
    const { out } = laid(smilesOf("Oxytocin"));
    const chain = [38, 40, 44, 45, 47, 48, 53, 55, 56, 57];
    const ways = chain.slice(1).map((b, i) => direction(out, chain[i], b));
    const turns = ways.slice(1).map((w, i) => ((w - ways[i] + 540) % 360) - 180);
    // (the proline's pentagon regular: 54 degrees at each, the bonds on along the chain on its bisectors; then 60, the other way each time)
    expect(Math.abs(turns[0])).toBeCloseTo(54, 1);
    expect(turns[1]).toBeCloseTo(turns[0], 1);
    turns.slice(2).forEach((t, i) => expect(t).toBeCloseTo((i % 2 ? 1 : -1) * Math.sign(turns[0]) * 60, 6));
  });
});

describe("a peptide's stereocentres, marked off its main chain", () => {
  it("marks aspartame's phenylalanine on its CH2Ph and its aspartate on the hanging NH2", () => {
    const { out } = laid(smilesOf("Aspartame"));
    expect(marked(out).sort()).toEqual([
      [15, 20],
      [4, 5],
    ].sort());
  });

  it("marks glutathione's cysteine on its CH2SH and its glutamate on its NH2", () => {
    // (C(CC(=O)N[C@@H](CS)C(=O)NCC(=O)O)[C@@H](C(=O)O)N: the cysteine's C-alpha 5, its CH2 6; the glutamate's C-alpha 15, its NH2 19)
    const { out } = laid(smilesOf("Glutathione"));
    expect(marked(out).sort()).toEqual([
      [15, 19],
      [5, 6],
    ].sort());
  });

  it("marks oxytocin's cysteine 6 on its CH2S and its proline on a drawn H, none on a bond along the chain", () => {
    // (the cysteine 6's C-alpha 16, its CH2 17; the proline's C-alpha 44)
    const { input, out } = laid(smilesOf("Oxytocin"));
    const marks = marked(out);
    expect(marks).toContainEqual([16, 17]);
    expect(marks).toContainEqual([44, -1]);
    // (no mark from a C-alpha to its own N or C=O carbon, the bonds along the chain - but at the N end, a hanging NH2's)
    const along: Record<number, number[]> = {};
    for (const b of input.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) (along[p] ??= []).push(q);
    for (const [c, n] of marks) {
      if (n < 0 || input.atoms[c].el !== "C") continue;
      const isCarbonylC = input.atoms[n].el === "C" && (along[n] ?? []).some((o) => input.atoms[o].el === "O" && input.bonds.some((b) => b.order === 2 && [b.a, b.b].includes(n) && [b.a, b.b].includes(o)));
      const isAmideN = input.atoms[n].el === "N" && (along[n] ?? []).filter((v) => input.atoms[v].el !== "H").length > 1;
      expect(isCarbonylC || isAmideN, `mark ${c}-${n}`).toBe(false);
    }
  });
});

describe("an amino acid alone", () => {
  it("is drawn as ruled: side chain left, COOH right with its C=O up, NH2 down, the mark on the side chain", () => {
    // (L-alanine, C[C@@H](C(=O)O)N: methyl 0, C-alpha 1, carboxyl C 2 and its =O 3, N 5)
    const { out } = laid(smilesOf("L-Alanine"));
    expect(out.x[0]).toBeLessThan(out.x[1]);
    expect(out.x[2]).toBeGreaterThan(out.x[1]);
    expect(out.y[3]).toBeGreaterThan(out.y[2]);
    expect(out.y[5]).toBeLessThan(out.y[1]);
    expect(marked(out)).toEqual([[1, 0]]);
  });

  it("marks L-proline on its carboxyl, the bond off its ring", () => {
    // (C1C[C@H](NC1)C(=O)O: C-alpha 2, carboxyl C 5)
    expect(marked(laid(smilesOf("L-Proline")).out)).toEqual([[2, 5]]);
  });
});
