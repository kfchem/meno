/**
 * Two square-planar metals joined by two halides, typed as SMILES (docs/EDITOR-2D.md, *Typing a name*): cis and trans are two compounds,
 * each drawn as its text marks both metals and read back so. Known answers: by hand - in Cl[M]1(P)Cl[M](Cl)(P)Cl1 the two P are on one
 * side of the line of the metals in the cis isomer, on two in the trans; and SP1, SP2 and SP3 put the first donor written across the
 * third, the second and the fourth, so each isomer can be written two ways.
 */
import { describe, expect, it, vi } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { drawnSmiles } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({ chemAtHand: async () => false, chemWorker: async () => { throw new Error("no worker"); } }));

const style = styleOf(createWorkspaceDocument().getState().style);
const drawn = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const identity = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
/** The bridged dimer with the marks `first` and `second` at its metals. */
const dimer = (M: string, L: string, X: string, first: string, second: string) => `${X}[${M}@${first}]1(${L})${X}[${M}@${second}](${X})(${L})${X}1`;
/** Whether the two donors `el` are on one side of the line through the two metals. */
function oneSide(named: Model, M: string, el: string): boolean {
  const m = labelsDrawnOut(named) as Model; // (a phosphine that would come near a halide is written by its name)
  const [p, q] = m.atoms.filter((a) => a.el === M);
  const side = m.atoms.filter((a) => a.el === el).map((a) => Math.sign((q.x - p.x) * (a.y - p.y) - (q.y - p.y) * (a.x - p.x)));
  expect(side).toHaveLength(2);
  return side[0] === side[1];
}

describe("two square metals with two bridges", () => {
  it.each([
    ["Pt", "P(C)(C)C", "Cl", "P"],
    ["Pd", "P(C)(C)C", "Cl", "P"],
    ["Pd", "P(C)(C)C", "Br", "P"],
    ["Pt", "[NH3]", "Cl", "N"],
  ])("%s with %s and %s: each isomer drawn as marked, one structure however it is written, and never the other", async (M, L, X, el) => {
    const trans = [await drawn(dimer(M, L, X, "SP2", "SP2")), await drawn(dimer(M, L, X, "SP3", "SP1"))];
    const cis = [await drawn(dimer(M, L, X, "SP2", "SP1")), await drawn(dimer(M, L, X, "SP3", "SP2"))];
    for (const m of trans) expect(oneSide(m, M, el)).toBe(false);
    for (const m of cis) expect(oneSide(m, M, el)).toBe(true);
    expect(identity(trans[1])).toBe(identity(trans[0]));
    expect(identity(cis[1])).toBe(identity(cis[0]));
    expect(identity(cis[0])).not.toBe(identity(trans[0]));
    for (const m of [...trans, ...cis]) {
      expect(m.atoms.filter((a) => a.unsure)).toEqual([]);
      // (written with a mark at both, and read back the same)
      const text = drawnSmiles(m)!;
      expect(text.match(/@SP/g)).toHaveLength(2);
      expect(identity(await drawn(text))).toBe(identity(m));
    }
  }, measured(1_400));

  it("with no mark in the text says that the arrangement is not given", async () => {
    const m = await drawn("Cl[Pt]1(P(C)(C)C)Cl[Pt](Cl)(P(C)(C)C)Cl1");
    expect(m.atoms.flatMap((a) => a.unsure?.said ?? [])).toContain("Which donors are next to each other is not given.");
    expect(drawnSmiles(m)).not.toContain("@SP");
  });
});
