/**
 * What is put down for a SMILES of a complex, and what the Clean-up key makes of it, are one drawing: its groups written by name or not,
 * each atom left lies where it lay. A metal's four bonds, as they grow among large ligands, lie between the X and the upright cross; the
 * key lays them in the nearer one, so the structure put down is laid out so too (chem/cleanUp `laidOut`).
 */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";

const PPH3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";

/** Each complex, and which of its groups the key writes by name. */
const TEXTS: [smiles: string, named: string[]][] = [
  ["CN[Pt+2](NC)(NCC)NCC", []],
  ["N#C[Pt-2](C#N)(C#N)C#N", []],
  ["Cl[Ti](Cl)(Cl)O[Ti](Cl)(Cl)Cl", []],
  ["CC(=O[Rh](Cl)(Cl)Cl)O[Ir](Cl)(Cl)Cl", []],
  ["Cl[Co]123(Cl)Cl.N1CCN2CCN3", []],
  ["[NH3]->[Pt](Cl)(Cl)<-[NH3]", []],
  ["Cl[Fe](Cl)(Cl)Cl", []],
  [`Cl[Pd](Cl)(${PPH3})${PPH3}`, ["PPh3", "PPh3"]],
  ["Cl[Pt](Cl)(P(C(C)C)(C(C)C)C(C)C)P(C(C)C)(C(C)C)C(C)C", ["PiPr3", "PiPr3"]],
];

async function keyPressed(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: { atoms: m.atoms, bonds: m.bonds }, nextId: 5000 }));
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
}

describe("a complex put down for its SMILES, and cleaned up", () => {
  for (const [smiles, named] of TEXTS)
    it(smiles, async () => {
      const put = withoutStereoOpen(await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as Model;
      const was = new Map(put.atoms.map((a) => [a.id, a]));
      const after = await keyPressed(put);
      expect(after.atoms.filter((a) => /^P.*3$/.test(a.el ?? "")).map((a) => a.el)).toEqual(named);
      expect(after.atoms.length < put.atoms.length).toBe(named.length > 0);
      for (const a of after.atoms) {
        expect(a.x).toBeCloseTo(was.get(a.id)!.x, 3);
        expect(a.y).toBeCloseTo(was.get(a.id)!.y, 3);
      }
    });
});
