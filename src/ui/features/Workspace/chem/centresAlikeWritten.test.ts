/**
 * A centre two of whose groups are alike has no mark in the SMILES (chem/drawnSmiles): a tert-butyl drawn with a wedge and a hash is a
 * tert-butyl. Known answers: by hand - which carbons of small molecules are stereocentres - and by the drawing's own: a wedge that says
 * nothing is said (`left`), at its atom.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Model } from "../store/types";
import { smilesToCopy } from "./drawnSmiles";

/** A carbon with four groups, the second on a wedge and the third on a hash; the fourth a CH2Br's carbon. */
function drawn(groups: [string, string, string], hs = false): Model {
  const at = [[-0.87, 0.5], [-0.5, -0.87], [0.5, -0.87], [0.87, 0.5]] as const;
  const four = [...groups, "C"].map((el, i) => ({ id: i + 2, el, x: at[i][0] * L, y: at[i][1] * L }));
  const bond = (b: number, more = {}) => ({ id: 10 + b, a: 1, b, order: 1, ...more });
  return {
    atoms: [{ id: 1, el: "C", x: 0, y: 0 }, ...four, ...(hs ? [] : [{ id: 6, el: "Br", x: 2 * 0.87 * L, y: 0 }])],
    bonds: [bond(2), bond(3, { stereo: "up", narrow: 1 }), bond(4, { stereo: "down", narrow: 1 }), bond(5), ...(hs ? [] : [{ id: 16, a: 5, b: 6, order: 1 }])],
  } as Model;
}
const marked = (smiles: string) => /@/.test(smiles);

describe("a centre drawn with a wedge and a hash whose groups are alike", () => {
  it("is written with no mark, and its atom said", () => {
    // (neopentyl bromide; 1-bromo-2-chloro-2-methylpropane)
    expect(smilesToCopy(drawn(["C", "C", "C"]))).toEqual({ smiles: "C(C)(C)(C)CBr", left: [1] });
    expect(smilesToCopy(drawn(["Cl", "C", "C"]))).toEqual({ smiles: "C(Cl)(C)(C)CBr", left: [1] });
    // (as a CH2's two H drawn so are)
    expect(smilesToCopy(drawn(["O", "H", "H"], true)).left).toEqual([1]);
  });

  it("keeps its mark where the four are four, by an isotope alone too", () => {
    for (const groups of [["Cl", "C", "F"], ["R", "C", "F"]] as [string, string, string][]) {
      const { smiles, left } = smilesToCopy(drawn(groups));
      expect(marked(smiles), smiles).toBe(true);
      expect(left).toEqual([]);
    }
    const labelled = drawn(["Cl", "C", "C"]);
    labelled.atoms[2].isotope = 13;
    expect(marked(smilesToCopy(labelled).smiles)).toBe(true);
  });

  it("says nothing of a ring drawn in perspective, whose two methyl groups stand up and down with no wedge", () => {
    // (3,5-dihydroxy-1,1-dimethylcyclohexane's trans isomer: its two CHOH are centres, its C(CH3)2 none)
    const ring = [[-1, 0], [-0.5, 0.45], [0.5, 0.45], [1, 0], [0.5, -0.45], [-0.5, -0.45]].map(([x, y]) => [1.6 * x * L, 1.6 * y * L]);
    const groups: [number, string, 1 | -1][] = [[0, "C", 1], [0, "C", -1], [2, "O", 1], [4, "O", -1]];
    const model = {
      atoms: [...ring.map(([x, y], i) => ({ id: i + 1, el: "C", x, y })), ...groups.map(([on, el, up], i) => ({ id: 10 + i, el, x: ring[on][0], y: ring[on][1] + 0.9 * up * L }))],
      bonds: [...ring.map((_, i) => ({ id: 20 + i, a: i + 1, b: ((i + 1) % 6) + 1, order: 1 })), ...groups.map(([on], i) => ({ id: 30 + i, a: on + 1, b: 10 + i, order: 1 }))],
    } as Model;
    const { smiles, left } = smilesToCopy(model);
    expect(smiles).toMatch(/^C1\(C\[C@@?H\]\(C\[C@@?H\]\(C1\)O\)O\)\(C\)C$/);
    expect(left).toEqual([]);
  });
});
