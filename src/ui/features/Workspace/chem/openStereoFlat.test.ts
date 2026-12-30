/**
 * A structure typed with no configuration at all is drawn flat on every path into the page: placed from its SMILES, after the Clean-up
 * key, and put by a conversation (lib/layout/openSolid.ts; docs/LAYOUT-2D.md, *Cages*). No atom has a depth - none stands in front of
 * the page or behind it - and no bond is wedged. Known answers, the plugin stood in for as chem/oneDoor.test.ts stands in for it.
 */
import { describe, expect, it, vi } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { planStructure } from "../conversation/change";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { apart, same } from "./testdata/oneDrawing";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

const style = styleOf(createWorkspaceDocument().getState().style);
// (a conversation's frame with room for the structure: what is looked at is its drawing, not where it finds room)
const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];
const ACONITINE_OPEN = "CCN1CC2(C(CC(C34C2C(C(C31)C5(C6C4CC(C6OC(=O)C7=CC=CC=C7)(C(C5O)OC)O)OC(=O)C)OC)OC)O)COC";
const GELSEMINE_OPEN = "CN1CC2(C3CC4C5(C2C1C3CO4)C6=CC=CC=C6NC5=O)C=C";

const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const deep = (m: Model) => m.atoms.filter((a) => a.z != null).length;
const wedged = (m: Model) => m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length;

async function keyed(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null);
  return store.getState().model;
}

describe("a structure typed with no configuration: flat on every path", () => {
  it("aconitine and gelsemine typed without their centres: placed, after the key and put by a conversation, no depth and no wedge; one drawing", async () => {
    for (const smiles of [ACONITINE_OPEN, GELSEMINE_OPEN]) {
      const P = await placed(smiles);
      const K = await keyed(P);
      const put = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
      expect(put.ok ? "put" : put.why, smiles).toBe("put");
      const C = put.ok ? put.plan : P;
      for (const [path, m] of [["placed", P], ["key", K], ["conversation", C]] as const) expect([deep(m), wedged(m)], `${smiles}: ${path}`).toEqual([0, 0]);
      expect(same(apart(P, K)), JSON.stringify(apart(P, K))).toBe(true);
      expect(same(apart(P, C)), JSON.stringify(apart(P, C))).toBe(true);
    }
  }, 240000);
});
