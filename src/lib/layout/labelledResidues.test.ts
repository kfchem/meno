import { describe, expect, it } from "vitest";
import { factsOf } from "../chem/perception/facts";
import { forgetLaidOut, layout2D } from "./engine";
import { residuesDrawn } from "./labelledResidues";
import { fromSmiles } from "./testdata/fromSmiles";

// A peptide whose first residue's N is written with its acyl group as one label (AcHN, BocHN): that residue is one as any other, so the
// main chain is laid level from its N on, the label at its left end. The label is put on the atom the SMILES has its N at.

/** A peptide with a label for its first atom, its N. */
function labelled(smiles: string, label: string) {
  const g = fromSmiles(smiles);
  return { ...g, atoms: g.atoms.map((a, i) => (i ? a : { ...a, el: label, hs: 0 })) };
}

const residuesWith = (smiles: string, label: string) => {
  const g = labelled(smiles, label);
  return [...residuesDrawn(g, factsOf(g)).values()].map((r) => ({ alpha: r.alpha, n: r.n, next: r.next, previous: r.previous }));
};

// (Ala-Phe-Ala: N's 0, 5, 16; C-alphas 1, 6, 17; C=O carbons 3, 14, 19)
const AFA = "N[C@@H](C)C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](C)C(=O)O";

describe("a residue whose N is written in a label", () => {
  it.each(["NHAc", "NHBoc", "NHCbz", "NHFmoc"])("is read as one, joined to the next: %s", (label) => {
    expect(residuesWith(AFA, label)).toEqual([
      { alpha: 1, n: 0, next: 6, previous: -1 },
      { alpha: 6, n: 5, next: 17, previous: 1 },
      { alpha: 17, n: 16, next: -1, previous: 6 },
    ]);
  });

  it.each(["N3", "NO2", "NCO", "NCS", "OAc", "NH"])("is no residue's with a label that is no N with an H and one group: %s", (label) => {
    expect(residuesWith(AFA, label).map((r) => r.alpha)).toEqual([6, 17]);
  });

  it("is no amino acid alone: its N carries the label's group", () => {
    const alone = (g: ReturnType<typeof fromSmiles>) => [...residuesDrawn(g, factsOf(g)).values()].map((r) => r.alone);
    expect(alone(fromSmiles("N[C@@H](C)C(=O)O"))).toEqual([true]);
    expect(alone(labelled("N[C@@H](C)C(=O)O", "NHAc"))).toEqual([false]);
    expect(alone(fromSmiles("CC(=O)N[C@@H](C)C(=O)O"))).toEqual([false]);
  });

  it("leaves the core's residues as they are where no such label is drawn", () => {
    const g = fromSmiles(AFA);
    const facts = factsOf(g);
    expect(residuesDrawn(g, facts)).toBe(facts.residues);
  });

  it("begins the level main chain, the label at its left end", () => {
    const g = labelled(AFA, "NHAc");
    forgetLaidOut();
    const out = layout2D(g);
    const chain = [0, 1, 3, 5, 6, 14, 16, 17, 19];
    chain.slice(1).forEach((b, i) => {
      const a = chain[i];
      const way = (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;
      expect(Math.abs(way), `${a} to ${b}`).toBeCloseTo(30, 6);
    });
  });

  it("counts that residue where the drawing is measured: two residues' chain runs on into its acid's OH, the label or an NH2 at its start", () => {
    // (Gly-Ala: N's 0, 4; C-alphas 1, 5; C=O carbons 2, 7; the acid's OH 9)
    const chain = [0, 1, 2, 4, 5, 7, 9];
    for (const label of ["NHAc", "N"]) {
      const g = label === "N" ? fromSmiles("NCC(=O)N[C@@H](C)C(=O)O") : labelled("NCC(=O)N[C@@H](C)C(=O)O", label);
      forgetLaidOut();
      const out = layout2D(g);
      const ways = chain.slice(1).map((b, i) => Math.round((Math.atan2(out.y[b] - out.y[chain[i]], out.x[b] - out.x[chain[i]]) * 180) / Math.PI));
      expect(ways, label).toEqual([-30, 30, -30, 30, -30, 30]);
    }
  });
});
