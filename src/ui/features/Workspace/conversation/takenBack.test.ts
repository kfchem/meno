/**
 * A conversation's *Discard* where the page has changed since (conversation/takenBack; docs/CONVERSATIONS.md, *Discard*): two
 * conversations at once, A's frame at the left, B's at the right, each with a change of its own waiting. A set is taken back by itself,
 * whatever another conversation or the person did elsewhere since, which stays to the byte; it is one step, undone and redone as one;
 * and it is refused, the page untouched, where its own frame is otherwise than it was left, or something made since hangs on it.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import type { ToolCall } from "./types";

afterEach(() => setConnectionMaker(() => null));

const FA = { x0: -100, y0: -60, x1: 100, y1: 60 };
const FB = { x0: 300, y0: -60, x1: 500, y1: 60 };
const put = (smiles: string): ToolCall => ({ tool: "put", args: { what: "structure", smiles } });
const change = (args: Record<string, unknown>): ToolCall => ({ tool: "change", args });

/** The page, all of it but the conversations and the counters of names. */
const pageOf = (d: WorkspaceDocument) => JSON.stringify(Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k))));

function rig(before?: (d: WorkspaceDocument) => WorkspaceDocument) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const A = store.getState().addConversation(FA)!;
  const B = store.getState().addConversation(FB)!;
  for (const id of [A, B]) store.getState().updateConversation(id, { rights: { read: true, propose: true } });
  if (before) doc.edit("before", before);
  return {
    doc,
    store,
    A,
    B,
    page: () => pageOf(doc.getState()),
    does: async (id: number, ...calls: ToolCall[]) => {
      setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "There." }]));
      await store.getState().sendToConversation(id, "Go on.");
      expect(store.getState().talking[id].changed, JSON.stringify(doc.getState().conversations!.find((c) => c.id === id)!.said)).toBeTruthy();
    },
    discard: (id: number) => store.getState().discardConversationChanges(id),
    talking: (id: number) => store.getState().talking[id],
  };
}

/** The atoms of the page in each frame. */
const inA = (d: WorkspaceDocument) => d.model.atoms.filter((a) => a.x < 200);
const inB = (d: WorkspaceDocument) => d.model.atoms.filter((a) => a.x > 200);

/** Ethanol, C901-C902-O903, in A's frame. */
const ETHANOL = (d: WorkspaceDocument): WorkspaceDocument => ({
  ...d,
  model: {
    atoms: [
      { id: 901, el: "C", x: -40, y: 0, r: 0.3 },
      { id: 902, el: "C", x: -27, y: 7.5, r: 0.3 },
      { id: 903, el: "O", x: -14, y: 0, r: 0.3 },
    ],
    bonds: [
      { id: 904, a: 901, b: 902, order: 1 },
      { id: 905, a: 902, b: 903, order: 1 },
    ],
  },
  nextId: 1000,
});

describe("Discard, with another conversation at work on the page", () => {
  it("takes back the first set, or the second, or both, whichever was made first: the other's stays to the byte", async () => {
    for (const order of [["A", "B"], ["B", "A"]] as const)
      for (const discards of [["A"], ["B"], ["A", "B"], ["B", "A"]] as const) {
        const r = rig();
        const empty = r.page();
        const side = { A: inA, B: inB };
        for (const who of order) await r.does(r[who], put(who === "A" ? "CCN" : "CCS"));
        const [a, b] = [JSON.stringify(inA(r.doc.getState())), JSON.stringify(inB(r.doc.getState()))];
        for (const who of discards) {
          expect(r.discard(r[who]), `${order} ${who}`).toBe("dropped");
          expect(side[who](r.doc.getState())).toHaveLength(0);
          expect(r.talking(r[who]).changed).toBeUndefined();
        }
        if (discards.length === 2) expect(r.page()).toBe(empty);
        else if (discards[0] === "A") expect(JSON.stringify(inB(r.doc.getState()))).toBe(b);
        else expect(JSON.stringify(inA(r.doc.getState()))).toBe(a);
      }
  });

  it("is one step: one undo brings the set back, one redo takes it again, the other's changes there throughout", async () => {
    const r = rig();
    await r.does(r.A, put("CCN"));
    await r.does(r.B, put("CCS"));
    const both = r.page();
    const { undoDepth } = r.doc.history();
    expect(r.discard(r.A)).toBe("dropped");
    const alone = r.page();
    expect(r.doc.history().undoDepth).toBe(undoDepth + 1);
    r.doc.undo();
    expect(r.page()).toBe(both);
    r.doc.redo();
    expect(r.page()).toBe(alone);
    // (and what B did is a step of its own yet)
    r.doc.undo();
    r.doc.undo();
    expect(inA(r.doc.getState())).toHaveLength(3);
    expect(inB(r.doc.getState())).toHaveLength(0);
  });

  it("puts back a structure changed in place, an atom taken away and its bond, and takes away an arrow and words", async () => {
    const r = rig(ETHANOL);
    const was = r.page();
    await r.does(r.A, change({ command: "delete", ids: ["atom:903"] }), { tool: "put", args: { what: "arrow" } }, { tool: "put", args: { what: "words", text: "rt, 2 h", at: { x: 40, y: -40 } } });
    expect(r.doc.getState().captions).toHaveLength(1);
    await r.does(r.B, put("CCS"));
    const b = JSON.stringify(inB(r.doc.getState()));
    expect(r.discard(r.A)).toBe("dropped");
    expect(JSON.stringify(inB(r.doc.getState()))).toBe(b);
    expect(r.discard(r.B)).toBe("dropped");
    expect(r.page()).toBe(was);
  });

  it("takes back a step with its sets and its wire, and a table's words as they were written", async () => {
    const wide = { x0: -300, y0: -300, x1: 260, y1: 300 };
    const r = rig((d) => ({ ...ETHANOL(d), sets: [{ id: 1, x0: -50, y0: -20, x1: -5, y1: 20 }], nextWorkflowId: 2, captions: [{ id: 1, x: -100, y: 100, text: "Entry\tYield\n1\t82", grid: { widths: [30, 30] } }], nextCaptionId: 2 }) as unknown as WorkspaceDocument);
    r.store.getState().resizeConversation(r.A, wide);
    const was = r.page();
    await r.does(r.A, { tool: "put", args: { what: "step", kind: "Filter", by: "meno" } }, { tool: "put", args: { what: "wire", from: "set:1", to: "step:2" } }, change({ command: "set", id: "caption:1", text: "Entry\tYield\n1\t91" }));
    expect(r.doc.getState().steps).toHaveLength(1);
    expect(r.doc.getState().wires, JSON.stringify(r.doc.getState().conversations![0].said)).toHaveLength(1);
    expect(r.doc.getState().captions![0].text).toContain("91");
    await r.does(r.B, put("CCS"));
    expect(r.discard(r.A)).toBe("dropped");
    expect(r.doc.getState().captions![0].text).toContain("82");
    expect(r.discard(r.B)).toBe("dropped");
    expect(r.page()).toBe(was);
  });

  it("the person's change elsewhere on the page is no reason to refuse, and stays", async () => {
    const r = rig();
    await r.does(r.A, put("CCN"));
    r.store.getState().addPlus(800, 800);
    expect(r.discard(r.A)).toBe("dropped");
    expect(inA(r.doc.getState())).toHaveLength(0);
    expect(r.doc.getState().pluses).toHaveLength(1);
  });

  it("is refused, the page untouched, where its own frame is no longer as it was left, or something hangs on what it made", async () => {
    const since: Record<string, (d: WorkspaceDocument) => WorkspaceDocument> = {
      "moved out of the frame": (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.x < 200 ? { ...a, y: a.y + 900 } : a)) } }),
      "another thing in the frame": (d) => ({ ...d, pluses: [...d.pluses, { id: 7, x: 0, y: -50 }], nextPlusId: 8 }),
      "a shape reaching into it": (d) => ({ ...d, shapes: [{ id: 1, kind: "rect", x0: 90, y0: 50, x1: 250, y1: 250 }], nextShapeId: 2 }) as unknown as WorkspaceDocument,
      "a bond to an atom outside": (d) => ({ ...d, model: { atoms: [...d.model.atoms, { id: 5000, el: "C", x: 240, y: 200, r: 0.3 }], bonds: [...d.model.bonds, { id: 5001, a: inA(d)[0].id, b: 5000, order: 1 }] }, nextId: 5002 }),
      "words outside that belong to it": (d) => ({ ...d, captions: [{ id: 70, x: 0, y: 300, text: "1a", of: { atom: inA(d)[0].id } }], nextCaptionId: 71 }) as WorkspaceDocument,
    };
    for (const [what, edit] of Object.entries(since)) {
      const r = rig();
      await r.does(r.A, put("CCN"));
      await r.does(r.B, put("CCS"));
      r.doc.edit(what, edit);
      const [page, depth] = [r.page(), r.doc.history().undoDepth];
      expect(r.discard(r.A), what).toBe("since");
      expect(r.page(), what).toBe(page);
      expect(r.doc.history().undoDepth, what).toBe(depth);
      // (still offered, lit, with why)
      expect(r.talking(r.A), what).toMatchObject({ refused: "since", changes: "Put down a structure, as one undo step." });
      expect(r.talking(r.A).lit!.atoms, what).toHaveLength(3);
      // (and taken back once the page allows it)
      r.doc.undo();
      expect(r.discard(r.A), what).toBe("dropped");
      expect(inA(r.doc.getState()), what).toHaveLength(0);
      expect(inB(r.doc.getState()), what).toHaveLength(3);
    }
  });

  it("is refused where the other conversation built on what it made", async () => {
    const r = rig();
    await r.does(r.A, put("CCN"));
    r.store.getState().updateConversation(r.B, { wholePage: true });
    await r.does(r.B, change({ command: "delete", ids: [`atom:${inA(r.doc.getState())[2].id}`] }));
    const page = r.page();
    expect(r.discard(r.A)).toBe("since");
    expect(r.page()).toBe(page);
  });

  it("a refused set waits along with the conversation's next: both told, both taken back once the page allows it, or both kept", async () => {
    for (const how of ["discard", "keep"] as const) {
      const r = rig();
      await r.does(r.A, put("CCN"));
      await r.does(r.B, put("CCS"));
      r.store.getState().addPlus(0, -50);
      expect(r.discard(r.A)).toBe("since");
      await r.does(r.A, { tool: "put", args: { what: "arrow" } });
      const t = r.talking(r.A);
      expect(t.refused).toBeUndefined();
      expect(t.earlier).toMatchObject([{ changes: "Put down a structure, as one undo step.", refused: "since" }]);
      expect(t.earlier![0].lit!.atoms).toHaveLength(3);
      if (how === "keep") {
        r.store.getState().keepConversationChanges(r.A);
        expect(r.talking(r.A).changed).toBeUndefined();
        expect(r.talking(r.A).earlier).toBeUndefined();
        expect(r.doc.getState().arrows).toHaveLength(1);
        continue;
      }
      // (the new one goes; the one before it is offered yet, with why)
      expect(r.discard(r.A)).toBe("since");
      expect(r.doc.getState().arrows).toHaveLength(0);
      expect(r.talking(r.A)).toMatchObject({ changes: "Put down a structure, as one undo step.", refused: "since" });
      expect(r.talking(r.A).earlier).toBeUndefined();
      r.doc.edit("away", (d) => ({ ...d, pluses: [] }));
      expect(r.discard(r.A)).toBe("dropped");
      expect(inA(r.doc.getState())).toHaveLength(0);
      expect(inB(r.doc.getState())).toHaveLength(3);
    }
  });

  it("asks of a running step only where the set made it", async () => {
    const r = rig();
    await r.does(r.A, put("CCN"));
    await r.does(r.B, put("CCS"));
    r.doc.edit("the person's step", (d) => ({ ...d, steps: [{ id: 50, kind: "filter", x: 900, y: 900, options: {}, running: true }], nextWorkflowId: 51 }) as unknown as WorkspaceDocument);
    expect(r.discard(r.A)).toBe("dropped");
    expect(r.doc.getState().steps).toHaveLength(1);
  });
});
