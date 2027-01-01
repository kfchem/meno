/**
 * A SMILES a conversation gives Meno, read by Meno's own reader (lib/chem/smiles): one it does not read is said as the person is told,
 * with where - "(character 2)" - on each path that reads one; one with an arrangement the drawing does not show is put down, and said
 * to be so; and a rewrite or a group never drops a metal's arrangement unsaid.
 */
import { describe, expect, it } from "vitest";
import { structureProblem } from "../../../../lib/chem/abbreviations";
import { foundRows } from "./said";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { MENO } from "../../../../lib/chem/style";
import { drawnWritten } from "../chem/drawnSmiles";
import { smilesDrawing } from "../chem/fromSmiles";
import { mappedSmiles } from "./mapped";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { planStructure } from "./change";
import { addConversation, updateConversation } from "./ops";
import { rewritten } from "./rewriteDraft";
import { SEEN_KINDS, type InScope } from "./scope";
import { scriptedModel } from "./scripted";
import { search } from "./search";
import { runTurn } from "./turn";

const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];
const JOINS_NOTHING = "This SMILES could not be read: the = at character 2 joins no atom. (character 2)";

describe("a SMILES a conversation gives that Meno does not read", () => {
  it("is refused when put down, with the person's sentence and the place", async () => {
    expect(await planStructure(emptyWorkspaceDocument(), ROOMY, "C=")).toEqual({ ok: false, why: JOINS_NOTHING });
    expect(await planStructure(emptyWorkspaceDocument(), ROOMY, "CC(C)(C)(C)(C)C")).toEqual({ ok: false, why: "This SMILES could not be read: its 2nd atom, C, has 6 bonds, more than it can take. (character 2)" });
  });

  it("is refused when searched for, in the same words", () => {
    const s = Object.fromEntries(SEEN_KINDS.map((k) => [k, [] as number[]])) as unknown as InScope;
    s.structureAtoms = new Map();
    expect(search({ model: { atoms: [], bonds: [] } } as unknown as WorkspaceDocument, s, "C=", "same")).toEqual({ why: JOINS_NOTHING });
  });

  it("is refused as a rewrite's form, saying where", () => {
    const ethanol = drawnFromSmiles("CCO");
    const d = rewritten(ethanol, 100, ethanol.atoms.map((a) => a.id), "structure:1", "C=", { room: null, roomSaid: "", inFrame: [] });
    expect(d).toMatchObject({ ok: false, said: "Meno does not read that as a SMILES", more: '"C=": the = at character 2 joins no atom (character 2)' });
  });
});

describe("a metal's arrangement, never dropped unsaid", () => {
  it("is refused in a rewrite's form, which does not redraw it", () => {
    const m: Model = drawnFromSmiles("Cl[Pt](Cl)(N)N");
    const d = rewritten(m, 100, m.atoms.map((a) => a.id), "structure:1", "Cl[Pt@SP1](Cl)(N)N", { room: null, roomSaid: "", inFrame: [] });
    expect(d).toMatchObject({ ok: false, said: "A rewrite writes no arrangement at a metal (@SP, @OH or @TB)" });
  });

  it("is kept where the mapped SMILES is given back changed elsewhere, and refused where the change is at a group on the metal", async () => {
    const m = await smilesDrawing("CC[NH2][Pt@SP1]([NH2]CC)(Cl)Cl", MENO);
    const form = mappedSmiles(m);
    const [far, near] = [m.atoms[0].id, m.atoms.find((a) => a.el === "Cl")!.id];
    const give = (smiles: string) => rewritten(m, 100, m.atoms.map((a) => a.id), "structure:1", smiles, { room: null, roomSaid: "", inFrame: m.atoms.map((a) => a.id) });
    const changed = give(form.replace(`[CH3:${far}]`, `[OH:${far}]`)) as { ok: true; edit: { atoms: Model["atoms"]; bonds: Model["bonds"] } };
    expect(changed.ok).toBe(true);
    expect(drawnWritten({ atoms: changed.edit.atoms, bonds: changed.edit.bonds })).toMatchObject({ smiles: "OC[NH2][Pt@SP1]([NH2]CC)(Cl)Cl", left: false });
    expect(give(form.replace(`[Cl:${near}]`, `[Br:${near}]`))).toMatchObject({ ok: false, said: "It would change stereo a SMILES does not write: nothing was changed" });
  });

  it("is refused in a group's SMILES, which does not keep it", () => {
    expect(structureProblem("*[Pt@SP1](Cl)(Cl)N")).toBe("A group keeps no arrangement at a metal (@SP, @OH or @TB): leave the mark out.");
    expect(structureProblem("*[Pt](Cl)(Cl)N")).toBeNull();
  });
});

describe("a SMILES put down whose arrangement the drawing does not show", () => {
  it("is put down, and the conversation is told what is not shown", { timeout: 60000 }, async () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
    doc.edit("let it propose", (d) => updateConversation(d, 1, { rights: { propose: true } }));
    let t = 1000;
    const model = scriptedModel([{ text: "", calls: [{ tool: "put", args: { what: "structure", smiles: "S[As@TB1](F)(Cl)(Br)N" } }] }, { text: "." }] as never);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Draw it.", connection: model, turn: "t1", now: () => t++ });
    const answer = doc.getState().conversations![0].said.find((s) => s.by === "tool");
    expect(answer).toMatchObject({ ok: true, answer: { notShown: ["its 2nd atom, [As@TB1], is marked with the arrangement of a trigonal bipyramid, which the drawing does not show"] } });
    expect(doc.getState().model.atoms.map((a) => a.el).sort()).toEqual(["As", "Br", "Cl", "F", "N", "S"]);
    // (and the person is told it too, in the call's row of the conversation, as the session was)
    expect(foundRows(answer as never)).toContain("Its 2nd atom, [As@TB1], is marked with the arrangement of a trigonal bipyramid, which the drawing does not show");
  });

  it("says nothing more of one the drawing shows", { timeout: 60000 }, async () => {
    const put = await planStructure(emptyWorkspaceDocument(), ROOMY, "F[C@](Cl)(Br)I");
    expect(put.ok).toBe(true);
  });
});
