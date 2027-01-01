/**
 * Generate, a step that takes nothing in (docs/PLUGINS.md, *Generate*): each SMILES the model made read as one pasted is - by Meno's own
 * reader, laid out by its engine (chem/fromSmiles `smilesMadeDrawn`), its stereo as written - no plugin asked to read it. Nothing of
 * the reading or the drawing stood in for: only the model's run, and the roles' worker, which is asked nothing of a SMILES.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { identity } from "../../../../lib/chem/identity";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import type { Model } from "./types";

/** What the plugin was asked, and what it answers, by the test. */
const run = vi.fn<(step: string, entries: unknown[], options: Record<string, unknown>, holds: string, ms?: number) => Promise<unknown>>();
vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => ({ run, version: "4.8.24" }),
}));

/** The roles' worker: whatever it is asked, kept - and answered with nothing it could draw. */
const asked: string[] = [];
vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: () => ({ id: "sketchkit", version: "0.1.8", name: "Sketchkit" }),
  chemAtHand: async () => false,
  chemWorker: async () => ({
    request: async (op: string) => {
      asked.push(op);
      throw new Error(`no ${op} here`);
    },
  }),
}));

import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { useReaders } from "../../../../lib/calc/workers";
import { setMembers } from "../workflow/entries";
import { resultOf } from "../workflow/flow";
import { identityOfDrawn } from "../chem/identityOf";
import "../../../../testing/runsThere";

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  return { doc, st };
}

/** The part of the page a set's structure is, by its atoms. */
function partOf(model: Model, ids: readonly number[]): Model {
  const own = new Set(ids);
  return { ...model, atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
}

describe("a step that makes SMILES has each read by Meno itself", () => {
  beforeEach(() => {
    run.mockReset();
    asked.length = 0;
    useReaders.setState({ state: { molgen: "added", sketchkit: "added" }, problem: {} });
  });

  it("Generate: each SMILES drawn as its own text says - a centre's hand, a name after it ignored - one Meno refuses not read, in its words", async () => {
    const { st } = page();
    const step = st().addStep("generate", "molgen", 0, 0);
    st().updateStep(step, { options: { count: 4, seed: 7 } });
    run.mockResolvedValueOnce({
      outputs: [
        { smiles: "C[C@H](O)CC", properties: {} },
        { smiles: "C[C@@H](O)CC", properties: {} },
        { smiles: "CCO ethanol", properties: {} },
        { smiles: "CC(C", properties: {} },
      ],
      said: "4 sampled",
      by: { program: "Molgen" },
    });
    await st().runStep(step);
    const ran = st().steps.find((s) => s.id === step)!.ran!;
    expect(ran).toMatchObject({ ok: true, named: "CC(C: a ( is not closed" });
    expect(ran.said).toMatch(/^4 sampled · 3 made · .*1 not read$/);
    const held = setMembers(st(), resultOf(st(), step)!);
    const own = (smiles: string) => identity(smilesInput(smiles)).text;
    expect(held.structures.map((ids) => identityOfDrawn(partOf(st().model, ids)).text)).toEqual([own("C[C@H](O)CC"), own("C[C@@H](O)CC"), own("CCO")]);
    // (each kept with its SMILES as the model gave it)
    expect(held.records.map((r) => r?.properties?.smiles?.value)).toEqual(["C[C@H](O)CC", "C[C@@H](O)CC", "CCO ethanol"]);
    expect(asked).not.toContain("from_smiles");
  });
});
