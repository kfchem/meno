import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import { forgetLaidOut, layout2D, type Layout2D } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";

// A peptide's main chain laid as a regular zigzag, level, its N end on the left - every bond along it 30 degrees above or below level
// in turn, 120 degrees at every atom, each C=O and each side chain's first bond straight up or down on its atom's bisector. An amino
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
