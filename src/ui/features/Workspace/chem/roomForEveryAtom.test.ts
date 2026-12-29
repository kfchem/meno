/**
 * Drawings where an atom stood too near another (lib/layout/ringsClearOfChain) or a long chain folded at one (lib/layout/mainChain `endsOnChain`), by the page's own Clean up: a structure drawn from a SMILES and one
 * cleaned up are one drawing, and the same compound.
 */
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { identityOfDrawn } from "./identityOf";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

async function cleaned(model: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 1 + Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null);
  return doc.getState().model;
}

/** Each atom's place from the first's, to a thousandth of a bond. */
function shape(m: Model): string[] {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const bond = m.bonds.reduce((t, b) => t + Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y), 0) / m.bonds.length;
  return m.atoms.map((a) => [a.x - m.atoms[0].x, a.y - m.atoms[0].y].map((v) => (v / bond + 0).toFixed(3).replace("-0.000", "0.000")).join(" "));
}

describe("a drawing with room for every atom is the same from a SMILES and by Clean up", () => {
  it.each([
    ["Tyr-Gly", "N[C@@H](Cc1ccc(O)cc1)C(=O)NCC(=O)O"],
    ["Leu-enkephalin", "N[C@@H](Cc1ccc(O)cc1)C(=O)NCC(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CC(C)C)C(=O)O"],
    ["didodecyldimethylammonium", "CCCCCCCCCCCC[N+](C)(C)CCCCCCCCCCCC"],
    ["2-methyl-2-octyldecan-1-ol", "CCCCCCCCC(C)(CO)CCCCCCCC"],
  ])("%s", async (_, smiles) => {
    const typed = drawnFromSmiles(smiles) as Model;
    // (cleaned up from another drawing of it, each atom a little off its place)
    const moved = { ...typed, atoms: typed.atoms.map((a, i) => ({ ...a, x: a.x + 0.13 * Math.sin(i), y: a.y + 0.13 * Math.cos(2 * i) })) };
    for (const from of [typed, moved]) {
      const once = await cleaned(from);
      expect(shape(once)).toEqual(shape(typed));
      expect(identityOfDrawn(once).text).toBe(identityOfDrawn(typed).text);
    }
  }, 60000);
});
