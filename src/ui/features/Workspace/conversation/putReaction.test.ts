// A reaction SMILES a conversation puts down (./change `planStructure`, `makeStructure`): the scheme it is when pasted, on a line of its own.
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { reactionForSmiles } from "../chem/reactionFile";
import { connectStoreToDocument, storeOf } from "../store";
import { makeStructure, planStructure } from "./change";

const talking = () => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const put = async (smiles: string, frame = { x0: -40, y0: -40, x1: 40, y1: 40 }) => {
    const planned = await planStructure(doc.getState(), { frame }, smiles);
    return planned.ok ? makeStructure(() => doc.getState(), store.getState(), planned.plan) : planned;
  };
  return { doc, put };
};

describe("a reaction put down by a conversation", () => {
  it("is the reaction drawn, and gives its arrow and its structures by their sides: one step to undo", async () => {
    const { doc, put } = talking();
    const got = await put("CCBr.[Na+].[I-]>CC(=O)C>CCI.[Na+].[Br-]");
    const { model, arrows, pluses } = doc.getState();
    expect([model.atoms.length, arrows.length, pluses.length]).toEqual([14, 1, 2]);
    // (its atoms' names in the order the text writes them)
    const first = model.atoms[0].id;
    expect(got).toMatchObject({
      ok: true,
      value: {
        id: `structure:${first}`,
        atoms: model.atoms.map((a) => `atom:${a.id}`),
        reaction: {
          arrow: `arrow:${arrows[0].id}`,
          reactants: [0, 3, 4].map((k) => `structure:${first + k}`),
          agents: [`structure:${first + 5}`],
          products: [9, 12, 13].map((k) => `structure:${first + k}`),
        },
      },
    });
    expect(reactionForSmiles({ ...model, arrows, pluses })).toEqual({ smiles: "CCBr.[Na+].[I-]>CC(=O)C>CCI.[Na+].[Br-]" });
    doc.undo();
    expect([doc.getState().model.atoms.length, doc.getState().arrows.length]).toEqual([0, 0]);
  });

  it("stands on a line of its own, no part of the scheme there is", async () => {
    const { doc, put } = talking();
    await put("CCO>>CC=O");
    await put("CC=O.N>>CC=N.O");
    const { arrows, model } = doc.getState();
    expect(Math.abs(arrows[1].y - arrows[0].y)).toBeGreaterThan(3);
    expect(Math.min(...model.atoms.slice(6).map((a) => a.x))).toBeCloseTo(Math.min(...model.atoms.slice(0, 6).map((a) => a.x)), 0);
  });

  it("is refused with why and where, and where the frame has no room for it", async () => {
    const { doc, put } = talking();
    expect(await put("CCO>>CC=")).toEqual({ ok: false, why: "This SMILES could not be read: in its products, the = at character 8 joins no atom (character 8)" });
    expect(await put("CCO>>CC=O", { x0: 0, y0: 0, x1: 8, y1: 8 })).toMatchObject({ ok: false, why: expect.stringMatching(/^The frame has no room/) });
    expect(doc.getState().arrows).toEqual([]);
  });
});
