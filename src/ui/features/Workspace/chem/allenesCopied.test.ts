/**
 * An allene's hand and a butatriene's cis or trans, by every way out and in: copied as SMILES, typed and pasted again, saved and opened,
 * made from 3D (docs/FILE-IO.md, *Copy as SMILES*). The answers by hand: from the drawing's own places, a wedge toward the reader, and the
 * turn OpenSMILES gives an @ (*Tetrahedral Allene-like Systems*), never by Meno's own reading.
 */
import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D, Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { drawnWritten } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";
import { formulaOf } from "./make3d";

type Wedge = { stereo?: "up" | "down"; narrow?: number };
/** 4-methylhexa-2,3-diene drawn flat, the bond from its C4 to its lower methyl as given; `flip` seen in a mirror, `turn` turned over about the upright line, its wedge with it. */
function drawn({ stereo }: Wedge, flip = false, over = false): Model {
  const c = (id: number, x: number, y: number) => ({ id, x: flip || over ? -x : x, y, el: "C" });
  const turned = over && stereo ? (stereo === "up" ? "down" : "up") : stereo;
  return {
    atoms: [c(1, 0, 0), c(2, 1.3, 0.75), c(3, 2.6, 0.75), c(4, 3.9, 0.75), c(5, 5.2, 0), c(6, 5.2, 1.5), c(7, 6.5, 2.25)],
    bonds: [
      { id: 10, a: 1, b: 2, order: 1 }, { id: 11, a: 2, b: 3, order: 2 }, { id: 12, a: 3, b: 4, order: 2 },
      { id: 13, a: 4, b: 5, order: 1, ...(turned ? { stereo: turned, narrow: 4 } : {}) }, { id: 14, a: 4, b: 6, order: 1 }, { id: 15, a: 6, b: 7, order: 1 },
    ],
  } as Model;
}
const style = styleOf(createWorkspaceDocument().getState().style);
const typed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const opened = async (m: Model) => editorModelOf((await processFileContent("a.mol", writeMolfile(m))).model) as Model;
const WHOLE = { left: false, unwritten: { atoms: [], bonds: [] } };

describe("an allene's hand copied as SMILES", () => {
  // (from its first CH3, at the left and below: its H above, the methyl toward the reader, the ethyl away - clockwise: @@)
  it("a wedge and a hash, each in a mirror and turned over", () => {
    const [toward, away] = ["CC=[C@@]=C(C)CC", "CC=[C@]=C(C)CC"];
    expect(drawnWritten(drawn({ stereo: "up" }))).toMatchObject({ smiles: toward, ...WHOLE });
    expect(drawnWritten(drawn({ stereo: "down" }))).toMatchObject({ smiles: away, ...WHOLE });
    expect(drawnWritten(drawn({ stereo: "up" }, true)).smiles).toBe(away);
    expect(drawnWritten(drawn({ stereo: "down" }, true)).smiles).toBe(toward);
    expect(drawnWritten(drawn({ stereo: "up" }, false, true)).smiles).toBe(toward);
    expect(drawnWritten(drawn({}))).toMatchObject({ smiles: "CC=C=C(C)CC", ...WHOLE });
  });

  it("typed, copied, saved and opened: the same text and the same compound, its mirror image another", async () => {
    const pairs = [["CC=[C@]=CC", "CC=[C@@]=CC"], ["NC(Br)=[C@]=C(O)C", "NC(Br)=[C@@]=C(O)C"], ["CC=C=[C@]=C=CC", "CC=C=[C@@]=C=CC"], ["C/C=C=C=C/C", "C/C=C=C=C\\C"], ["C/C(F)=C=C=C(/C)F", "C/C(F)=C=C=C(\\C)F"], ["OC(=O)C=[C@]=CCO", "OC(=O)C=[C@@]=CCO"]];
    for (const pair of pairs) {
      const ids: string[] = [];
      for (const smiles of pair) {
        const m = await typed(smiles);
        expect(drawnWritten(m), smiles).toMatchObject({ smiles, ...WHOLE });
        const file = await opened(m);
        const again = drawnWritten(file);
        expect(again, `${smiles} in a file`).toMatchObject(WHOLE);
        ids.push(identityOfDrawn(m).text);
        expect(identityOfDrawn(file).text).toBe(ids[ids.length - 1]);
        expect(identityOfDrawn(await typed(again.smiles)).text).toBe(ids[ids.length - 1]);
      }
      expect(ids[0], pair[0]).not.toBe(ids[1]);
    }
  });

  it("says still what it does not write: a wedge where two groups at an end are alike, an axis in an AND group, a biaryl's", () => {
    const alike = drawn({ stereo: "up" });
    const two = { atoms: alike.atoms.filter((a) => a.id !== 7), bonds: alike.bonds.filter((b) => b.id !== 15) } as Model;
    expect(drawnWritten(two)).toMatchObject({ smiles: "CC=C=C(C)C", left: true, unwritten: { atoms: [4], bonds: [] } });
    const and = { ...alike, atoms: alike.atoms.map((a) => (a.id === 4 ? { ...a, stereoGroup: { kind: "and", n: 1 } } : a)) } as Model;
    expect(drawnWritten(and)).toMatchObject({ smiles: "CC=C=C(C)CC", left: true, unwritten: { bonds: [11, 12] } });
    // (what a conversation rewrites a structure by: the axis is left out, and named, since a rewrite does not draw it again)
    expect(drawnWritten(alike, "as drawn")).toMatchObject({ smiles: "CC=C=C(C)CC", left: true, unwritten: { bonds: [11, 12] } });
    // (2,2'-dimethyl-6,6'-dichlorobiphenyl, its rings' bond upright, one ring's bond at the axis a wedge)
    const ring = (from: number, y: number, up: 1 | -1) => [[0, 0], [1.3, 0.75], [1.3, 2.25], [0, 3], [-1.3, 2.25], [-1.3, 0.75]].map(([x, h], k) => ({ id: from + k, x, y: y + up * h, el: "C" }));
    const sides = [{ id: 13, x: 2.6, y: 0.75, el: "C" }, { id: 14, x: -2.6, y: 0.75, el: "Cl" }, { id: 15, x: 2.6, y: -2.25, el: "C" }, { id: 16, x: -2.6, y: -2.25, el: "Cl" }];
    const round = (from: number, id: number, wedge = {}) => [0, 1, 2, 3, 4, 5].map((k) => ({ id: id + k, a: from + k, b: from + ((k + 1) % 6), order: k % 2 ? 2 : 1, ...(k === 0 ? wedge : {}) }));
    const biaryl = {
      atoms: [...ring(1, 0, 1), ...ring(7, -1.5, -1), ...sides],
      bonds: [...round(1, 20, { stereo: "up", narrow: 1 }), ...round(7, 30), { id: 40, a: 1, b: 7, order: 1 }, { id: 41, a: 2, b: 13, order: 1 }, { id: 42, a: 6, b: 14, order: 1 }, { id: 43, a: 8, b: 15, order: 1 }, { id: 44, a: 12, b: 16, order: 1 }],
    } as Model;
    expect(drawnWritten(biaryl)).toMatchObject({ left: true, unwritten: { atoms: [], bonds: [40] } });
    expect(drawnWritten(biaryl).smiles).not.toContain("@");
  });

  it("from 3D: penta-2,3-diene by its places, both hands", async () => {
    // (C=C=C along x; the methyl of the one end up, its H down; of the other toward the reader for one hand, away for the other, its H opposite)
    const at = (hand: 1 | -1): Molecule3D => {
      const atoms = [["C", -2.05, 1.27, 0], ["C", -1.31, 0, 0], ["C", 0, 0, 0], ["C", 1.31, 0, 0], ["C", 2.05, 0, 1.27 * hand], ["H", -1.86, -0.94, 0], ["H", 1.86, 0, -0.94 * hand]] as const;
      const ch3 = [["H", -1.4, 2.13, 0], ["H", -2.68, 1.31, 0.89], ["H", -2.68, 1.31, -0.89], ["H", 1.4, 0, 2.13 * hand], ["H", 2.68, 0.89, 1.31 * hand], ["H", 2.68, -0.89, 1.31 * hand]] as const;
      const bonds = [[0, 1, 1], [1, 2, 2], [2, 3, 2], [3, 4, 1], [1, 5, 1], [3, 6, 1], [0, 7, 1], [0, 8, 1], [0, 9, 1], [4, 10, 1], [4, 11, 1], [4, 12, 1]];
      return { id: 1, at: { x: 0, y: 0 }, atoms: [...atoms, ...ch3].map(([el, x, y, z]) => ({ el, x, y, z })), bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })) } as unknown as Molecule3D;
    };
    // (from the first CH3, up at the left: its H below, the other end's H away from the reader, its CH3 toward - looked at along +x and down,
    //  the reader's side at the right hand: H below, then away at the left, then toward at the right: clockwise, @@)
    expect(drawnWritten((await formulaOf(async () => null, at(1), 0)).model)).toMatchObject({ smiles: "CC=[C@@]=CC", ...WHOLE });
    expect(drawnWritten((await formulaOf(async () => null, at(-1), 0)).model)).toMatchObject({ smiles: "CC=[C@]=CC", ...WHOLE });
  });
});
