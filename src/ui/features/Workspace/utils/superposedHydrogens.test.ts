import { describe, expect, it } from "vitest";
import { inventedChain } from "../../../../testing/inventedChain";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { addChainHydrogens, chainsAsked } from "../chem/chainProtonation";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { poseOf, seenOnPage, solidOf } from "./molecule3d";

// The hydrogens of an entry's chains (docs/WORKSPACE.md, *A protein's hydrogens*) given to one of two entries laid on each other: the
// hydrogens are none of what they were laid by, so the two stay as they lie, and the RMSD is as it was.
describe("two entries superposed, and one's chains given their hydrogens", () => {
  it("both lie where they lay, by the same atoms, with the same RMSD", async () => {
    const chain = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "ASP" }, { name: "LYS" }, { name: "SER" }, { name: "ALA", end: true }]);
    const doc = createWorkspaceDocument();
    // (the other turned about z and shifted)
    doc.edit("add", (d) => addMolecules3d(d, [chain, { ...chain, atoms: chain.atoms.map((a) => ({ ...a, x: -a.y + 3, y: a.x, z: a.z - 5 })) }].map((m, k) => ({ ...m, at: { x: 300 * k, y: 20 * k } }) as Omit<Molecule3D, "id">)));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    expect(await st().superpose3d(1, [2])).toBeNull();
    const seen = (id: number, n: number) => {
      const m = st().molecules3d.find((x) => x.id === id)!;
      return seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", st().turns3d[id])).slice(0, n);
    };
    const n = chain.atoms.length;
    const fit = st().molecules3d[1].superposed!.fit;
    const before = [seen(1, n), seen(2, n)];
    for (const id of [2, 1]) {
      const p = chainsAsked(st().molecules3d.find((m) => m.id === id)!)!;
      addChainHydrogens(store, p, p.survey.sites.map((s) => s.start ?? "delta"));
      expect(st().molecules3d.find((m) => m.id === id)!.atoms.length).toBeGreaterThan(n);
      // (higher above the page, the two of them alike, where the hydrogens need the room)
      const [mine, others] = [seen(1, n), seen(2, n)];
      const up = mine[0].z - before[0][0].z;
      [mine, others].forEach((ps, k) => ps.forEach((q, i) => expect(Math.hypot(q.x - before[k][i].x, q.y - before[k][i].y, q.z - before[k][i].z - up)).toBeLessThan(1e-6)));
      expect(st().molecules3d[1].superposed!.fit).toEqual(fit);
    }
  });
});
