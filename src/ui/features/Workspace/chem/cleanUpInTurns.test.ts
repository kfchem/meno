import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";

// A layout taken on (./cleanUp `takenOn`) is work of up to half a second for a large structure: it is written as steps, and Clean up
// goes through them in turns (utils/inTurns), so that the page draws between them; never at once on the page's thread.
const turns = vi.hoisted(() => ({ steps: 0 }));
vi.mock("../utils/inTurns", async (own) => {
  const real = await own<typeof import("../utils/inTurns")>();
  return {
    ...real,
    stepsInTurns: (...asked: Parameters<typeof real.stepsInTurns>) => {
      turns.steps++;
      return real.stepsInTurns(...asked);
    },
  };
});

beforeEach(() => {
  turns.steps = 0;
});

describe("Clean up takes a layout on in turns", () => {
  it.each([
    ["ibuprofen", "CC(C)Cc1ccc(C(C)C(=O)O)cc1"],
    ["cholesterol", "CC(C)CCC[C@@H](C)[C@H]1CC[C@H]2[C@@H]3CC=C4C[C@@H](O)CC[C@]4(C)[C@H]3CC[C@]12C"],
  ])("%s", async (_, smiles) => {
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: drawnFromSmiles(smiles), nextId: 1000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    await cleanUp(store, null);
    expect(turns.steps).toBeGreaterThan(0);
  });
});
