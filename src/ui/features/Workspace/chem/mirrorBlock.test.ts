// The MOL block a structure's mirror image is asked for by is its own block with every wedge turned over: the same atoms and bonds in the
// same places, the hydrogens added to carry a wedge among them, and every centre stated. A cage drawn in perspective has its centres by
// its depth alone, and a block written of its mirror image without the wedges that say them stated none: conformers of any of its
// diastereomers were then an answer to it.
import { describe, expect, it } from "vitest";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { measured } from "../../../../testing/timeouts";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { blocksOf, mirrorBlockOf } from "./blocks3d";
import { HANDED, mirrorSmiles } from "./testdata/handedMolecules";

/** What a block says: its atoms, its bonds, and each wedge by its bond and the atom it starts at. */
function said(molblock: string) {
  const ct = readMolfile(molblock)!;
  return {
    atoms: ct.atoms.map((a) => a.symbol),
    bonds: ct.bonds.map((b) => [Math.min(b.a1, b.a2), Math.max(b.a1, b.a2), b.order]),
    wedges: ct.bonds.flatMap((b, k) => (b.stereo === "up" || b.stereo === "down" ? [{ bond: k, from: b.a1, up: b.stereo === "up" }] : [])),
  };
}
const drawn = (smiles: string) => {
  const m = drawnFromSmiles(smiles);
  return blocksOf(m, m.atoms.map((a) => a.id))[0];
};

describe("the block a mirror image is asked for by", () => {
  it("is the drawing's own with each wedge turned over, for 65 molecules and their mirror images: no centre lost", () => {
    expect(HANDED.length).toBe(65);
    const [wrong, unsaid] = [[] as string[], [] as string[]];
    let byDepth = 0;
    for (const [name, smiles] of HANDED)
      for (const s of [smiles, mirrorSmiles(smiles)]) {
        const block = drawn(s);
        const [own, mirror] = [said(block.molblock), said(mirrorBlockOf(block.part))];
        if (block.part.atoms.some((a) => a.z != null)) byDepth++;
        if (!own.wedges.length) unsaid.push(name);
        const turned = { ...own, wedges: own.wedges.map((w) => ({ ...w, up: !w.up })) };
        if (JSON.stringify(mirror) !== JSON.stringify(turned)) wrong.push(name);
      }
    expect(wrong).toEqual([]);
    // (each of them states a centre, and enough of them state it by depth alone for this to be asked at all)
    expect(unsaid).toEqual([]);
    expect(byDepth).toBeGreaterThanOrEqual(30);
  }, measured(8000));
});
