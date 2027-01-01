/**
 * A session outside Meno joined to a conversation on the page (conversation/outside; docs/CONVERSATIONS.md, *A session outside
 * Meno, on the page*): known answers through a scripted backend - its events handed in as the backend sends them, what the page asks
 * of it kept - and no real plugin. A's frame holds (R,E)-pent-3-en-2-ol, C[C@@H](O)/C=C/C, its mesylate keeping R; B's frame holds
 * benzaldehyde. Each pair reaches its own conversation and no other; each end leaves the others; what a session changes waits for
 * Keep or Discard and outlives its pair; and what a conversation reaches may be changed under a pair, after a caution, from the
 * session's next call on, the session told in the next answer it gets.
 */
import "../parts/all";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import { scriptedBackend } from "./scriptedBackend";
import { callTool, NO_SUCH, LIST_MOST } from "./tools";
import { callLine, exchangeRows } from "./said";
import { SEES, saidToSend, scopeOf, TOLD_REST, toldFor } from "./turn";
import { readConversations } from "./saved";
import { workspaceText } from "../utils/workspace";
import { conversationTabs, statusOf } from "./tabs";
import { entryOf, TOOL_NAMES, toolsFor, type Args } from "./table";
import { NOT_SAID } from "./unread";
import { editMenuState } from "../../../../lib/doc/editMenu";
import {
  cancelSession,
  callScope,
  cautionOf,
  commandLine,
  commandToCopy,
  copiedLine,
  endPairIn,
  endSession,
  heldAlong,
  joinedLine,
  joinedSaid,
  joinSession,
  outsideIdle,
  askFieldShown,
  outsideTools,
  OUTSIDE_TO,
  registerOutside,
  WAITS,
  sentHead,
  setOutsideBackend,
  stateOf,
  SWITCHED,
  type Outside,
} from "./outside";

/** What setting its Python up was asked for: the profile, and how. */
const pythonAsked = vi.hoisted(() => [] as unknown[][]);
vi.mock("../../../../lib/pyEnv", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/pyEnv")>()),
  ensurePyEnv: async (...asked: unknown[]) => {
    pythonAsked.push(asked);
    return "/d/uv/plugin-example-entrance/venv/bin/python";
  },
}));

const TAB = "tab-1";
const FA = { x0: -10, y0: -10, x1: 90, y1: 40 };
const FB = { x0: 200, y0: -10, x1: 300, y1: 40 };
const ALCOHOL = "C[C@@H](O)/C=C/C";
const MESYLATE = "C[C@@H](OS(C)(=O)=O)/C=C/C";
const ALDEHYDE = "O=Cc1ccccc1";
/** The rewrite to the mesylate, by the names of A's atoms: its first six kept, R kept. */
const TO_MESYLATE = "[CH3:1][C@@H:2]([O:3]S(C)(=O)=O)/[CH:4]=[CH:5]/[CH3:6]";
/** Benzaldehyde as Meno reads it back. */
const ALDEHYDE_READ = "O=CC1=CC=CC=C1";
/** A change in B's frame: its O taken away. */
const B_CHANGE = { command: "delete", ids: ["atom:12"] };

afterEach(async () => {
  setConnectionMaker(() => null);
  await setOutsideBackend(null);
});

type Rig = Awaited<ReturnType<typeof rig>>;

/** A page with A and B, each with its structure put by the page's own model and kept, A with an arrow in its frame; registered in its tab, its backend scripted. */
async function rig(o: { wholeA?: boolean; refuse?: string; plugin?: string | null } = {}) {
  const b = scriptedBackend({ refuse: o.refuse, plugin: o.plugin });
  await setOutsideBackend(b.backend);
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const A = store.getState().addConversation(FA)!;
  const B = store.getState().addConversation(FB)!;
  for (const id of [A, B]) store.getState().updateConversation(id, { rights: { read: true, propose: true } });
  for (const [id, smiles] of [
    [A, ALCOHOL],
    [B, ALDEHYDE],
  ] as const) {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "put", args: { what: "structure", smiles } }] }, { text: "There." }]));
    await store.getState().sendToConversation(id, "Put it.");
    store.getState().keepConversationChanges(id);
  }
  setConnectionMaker(() => null);
  // (each structure set down by the person in the middle of its frame, with room round it; an arrow in A's frame)
  doc.edit("placed", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 30, y: a.y + 20 })) } }))
  doc.edit("arrow", (d) => ({ ...d, arrows: [...d.arrows, { id: 1, x: 10, y: 30, angle: 0, length: 5 }], nextArrowId: 2 }));
  if (o.wholeA) store.getState().updateConversation(A, { wholePage: true });
  const close = registerOutside(TAB, store, doc);
  let n = 0;
  const conv = (id: number) => doc.getState().conversations!.find((c) => c.id === id)!;
  const structureOf = (id: number) => (conv(id).said.find((s) => s.by === "tool" && s.tool === "put") as { answer: { id: string } }).answer.id;
  return {
    b,
    close,
    doc,
    store,
    A,
    B,
    conv,
    structureOf,
    join: async (id: number, more: { client?: string; folder?: string } = {}) => {
      await joinSession(store, id);
      return b.join(TAB, id, more);
    },
    /** Call `n` of a pair handed in, and every call served: its answer, if one was given. */
    call: async (pair: number, id: number, tool: string, args: Record<string, unknown> = {}) => {
      const k = ++n;
      b.call(pair, TAB, id, k, tool, args);
      await outsideIdle();
      return b.answers().find((x) => x.n === k && x.pair === pair);
    },
    /** Handed in, not waited on. */
    send: (pair: number, id: number, tool: string, args: Record<string, unknown> = {}) => {
      const k = ++n;
      b.call(pair, TAB, id, k, tool, args);
      return k;
    },
    state: (id: number) => stateOf(TAB, id),
    /** The page, all of it but the conversations and the counters of names - a name is never given twice: to the byte. */
    page: () => JSON.stringify(Object.fromEntries(Object.entries({ ...doc.getState(), conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)))),
    smilesIn: (id: number, ref: string) => {
      const r = callTool(doc.getState(), scopeOf(conv(id)), { tool: "read", args: { id: ref } });
      return r.ok ? (r.value as { smiles: string; atoms: { rs?: string }[] }) : null;
    },
  };
}

const parsed = (t: string | undefined) => JSON.parse(t ?? "null") as unknown;

/** What of B the page holds: its structure's atoms and bonds, and its conversation. */
const bPart = (r: Rig) => {
  const d = r.doc.getState();
  const atoms = d.model.atoms.filter((a) => a.x > 150);
  const ids = new Set(atoms.map((a) => a.id));
  const s = r.smilesIn(r.B, r.structureOf(r.B));
  return JSON.stringify({ s, conv: { ...r.conv(r.B), said: undefined, sent: undefined }, atoms, bonds: d.model.bonds.filter((b) => ids.has(b.a) || ids.has(b.b)) });
};

describe("a session joined to a conversation", () => {
  it("1. reads as the page's model reads: the same answer, byte for byte", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const ref = r.structureOf(r.A);
    const got = await r.call(p, r.A, "read", { id: ref });
    const direct = callTool(r.doc.getState(), scopeOf(r.conv(r.A)), { tool: "read", args: { id: ref } });
    expect(got?.ok).toBe(true);
    expect(got?.text).toBe(JSON.stringify(direct.ok && direct.value));
    expect(parsed(got?.text)).toMatchObject({ smiles: ALCOHOL });
    expect((parsed(got?.text) as { atoms: { rs?: string }[] }).atoms.some((a) => a.rs === "R")).toBe(true);
  });

  it("2. makes its changes in one set: one key, one step, both counted; one Discard gives the page back", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const was = r.page();
    const depth = r.doc.history().undoDepth;
    expect((await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE }))?.ok).toBe(true);
    expect((await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] }))?.ok).toBe(true);
    const t = r.store.getState().talking[r.A]!;
    expect(t.changed).toBe(`conversation:${r.A}:outside:1`);
    expect(r.doc.history()).toMatchObject({ undoDepth: depth + 1, undoBy: "a session outside Meno" });
    expect(t.changes).toMatch(/atoms.*arrow/);
    // (its step called by what it did, as the card counts it)
    expect(`${r.doc.history().undoLabel}, as one undo step.`.toLowerCase()).toBe(t.changes!.toLowerCase());
    expect(editMenuState(r.doc.history(), null).undoName).toMatch(/^(Changed|Added|Removed|Put down) /);
    expect(r.smilesIn(r.A, r.structureOf(r.A))?.smiles).toBe(MESYLATE);
    r.store.getState().discardConversationChanges(r.A);
    expect(r.page()).toBe(was);
  });

  it("3. after Keep, a change opens a set of its own; undo takes back that one only", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE });
    r.store.getState().keepConversationChanges(r.A);
    const kept = r.page();
    await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] });
    expect(r.store.getState().talking[r.A]?.changed).toBe(`conversation:${r.A}:outside:2`);
    r.doc.undo();
    expect(r.page()).toBe(kept);
  });

  it("4. the person's own edit elsewhere, or their undo, between two changes closes the set: the first waits along with the second, unless it was undone", async () => {
    for (const between of ["edit", "undo"] as const) {
      const r = await rig();
      const p = await r.join(r.A);
      const start = r.page();
      await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE });
      expect(r.store.getState().talking[r.A]?.lit).toBeTruthy();
      if (between === "edit") r.doc.edit("the person's", (d) => ({ ...d, pluses: [...d.pluses, { id: 9, x: 400, y: 400 }], nextPlusId: 10 }));
      else r.doc.undo();
      await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] });
      expect(r.store.getState().talking[r.A]?.changed).toBe(`conversation:${r.A}:outside:2`);
      expect(r.store.getState().talking[r.A]?.earlier?.map((w) => w.changed)).toEqual(between === "edit" ? [`conversation:${r.A}:outside:1`] : undefined);
      expect(r.store.getState().discardConversationChanges(r.A)).toBe("dropped");
      // (the person's own stays)
      if (between === "edit") r.doc.edit("the person's away", (d) => ({ ...d, pluses: d.pluses.filter((x) => x.id !== 9) }));
      expect(r.page()).toBe(start);
    }
  });

  it("4b. a switch turned between two changes, or after them, leaves the set open: one step, one Discard, and the switch as it was turned", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const was = r.page();
    const depth = r.doc.history().undoDepth;
    expect((await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE }))?.ok).toBe(true);
    r.store.getState().updateConversation(r.A, { rights: { read: false } });
    expect((await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] }))?.ok).toBe(true);
    expect(r.store.getState().talking[r.A]?.changed).toBe(`conversation:${r.A}:outside:1`);
    expect(r.doc.history()).toMatchObject({ undoDepth: depth + 1, undoBy: "a session outside Meno" });
    r.store.getState().updateConversation(r.A, { rights: { propose: false } });
    r.store.getState().discardConversationChanges(r.A);
    expect(r.page()).toBe(was);
    expect(r.conv(r.A).rights).toEqual({ read: false, propose: false });
  });

  it("4c. with May read off, a change tells the session what was done and nothing of the page it did not write; the card keeps all of it", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const id = r.structureOf(r.A);
    r.store.getState().updateConversation(r.A, { rights: { read: false } });
    const got = await r.call(p, r.A, "change", { command: "rewrite", id, smiles: TO_MESYLATE });
    expect(got?.ok).toBe(true);
    expect(got?.text).toContain(`"rewritten":"${id}"`);
    expect(got?.text).not.toMatch(/smiles|CH3/i);
    const row = r.conv(r.A).said.filter((s) => s.by === "tool").pop() as { answer: unknown };
    expect(JSON.stringify(row.answer)).toMatch(/smiles/i);
    // (refused over what stands there: that it was not done, and no more)
    const no = await r.call(p, r.A, "change", { command: "set", id: "arrow:1", order: "double" });
    expect(no?.ok).toBe(false);
    expect(no?.text).toContain(NOT_SAID);
    r.store.getState().updateConversation(r.A, { rights: { read: true } });
    expect((await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] }))?.text).not.toContain(NOT_SAID);
  });

  it("5. ask gives the atom the person picks by its name; look's picture is handed on as it was given", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const ref = r.structureOf(r.A);
    const k = r.send(p, r.A, "ask", { id: ref, question: "Which atom is the oxygen?" });
    await vi.waitFor(() => expect(r.store.getState().asked).not.toBeNull());
    r.store.getState().answerAsk(3);
    await outsideIdle();
    const got = r.b.answers().find((a) => a.n === k);
    expect(parsed(got?.text)).toEqual({ atom: "atom:3", el: "O" });
    // (look: the picture as look gave it, its bytes as base64 under its type)
    const look = await import("./look");
    const picture = { type: "image/png" as const, data: "iVBORw0KGgo=", width: 2, height: 1 };
    const spy = vi.spyOn(look, "lookAt").mockResolvedValue({ ok: true, answer: { things: [ref] }, things: [ref], picture } as never);
    const seen = await r.call(p, r.A, "look");
    spy.mockRestore();
    expect(seen?.ok).toBe(true);
    expect(seen?.picture).toEqual({ mime: "image/png", base64: "iVBORw0KGgo=" });
    expect(r.conv(r.A).sent[r.conv(r.A).sent.length - 1]).toMatchObject({ to: OUTSIDE_TO, pictures: [{ width: 2, height: 1, bytes: 8, of: [ref] }] });
    // (read in a form: the structure as Export writes its file, handed on as text)
    const written = await r.call(p, r.A, "read", { id: ref, as: "molfile" });
    expect(written?.ok).toBe(true);
    expect(parsed(written?.text)).toMatchObject({ ref, as: "molfile", text: expect.stringContaining(" V2000\n") });
  });

  it("5a. a reading that fails once May read is off: the session is told that it may not read, not over what it failed; with it on, why", async () => {
    for (const read of [false, true]) {
      const r = await rig();
      const p = await r.join(r.A);
      const found = entryOf({ tool: "read", args: { id: r.structureOf(r.A) } }, true);
      if (!("entry" in found)) throw new Error("no such call");
      const plan = vi.spyOn(found.entry as unknown as { plan: () => unknown }, "plan").mockImplementation(async () => {
        r.store.getState().updateConversation(r.A, { rights: { read } });
        throw new Error("atom:7 has no place");
      });
      const got = await r.call(p, r.A, "read", { id: r.structureOf(r.A) });
      plan.mockRestore();
      expect(got).toMatchObject({ ok: false, text: read ? "The call stopped: atom:7 has no place" : "This conversation may not read the page" });
    }
  });

  it("5b. an atom picked once its structure has left the frame is not given: the session is told the structure is there no more", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const k = r.send(p, r.A, "ask", { id: r.structureOf(r.A), question: "Which atom is the oxygen?" });
    await vi.waitFor(() => expect(r.store.getState().asked).not.toBeNull());
    // (all that is drawn, 500 lower: out of A's frame)
    r.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, y: a.y - 500 })) } }));
    r.store.getState().answerAsk(3);
    await outsideIdle();
    expect(r.b.answers().find((a) => a.n === k)).toMatchObject({ ok: false, text: "The structure asked about is no longer in the frame" });
    expect(r.conv(r.A).sent.slice(-1)[0].things).toEqual([]);
  });

  it("6. a name outside its frame is no such object; a call without its right, or not of its form, is refused in a model's words", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const was = r.page();
    const other = r.structureOf(r.B);
    for (const [tool, args] of [
      ["read", { id: other }],
      ["read", { id: other, as: "molfile" }],
      ["look", { id: other }],
      ["ask", { id: other, question: "Which?" }],
      ["change", { command: "move", ids: [other], by: { x: 1, y: 0 } }],
      ["change", { command: "delete", ids: [other] }],
      ["change", { command: "set", id: "bond:20", order: "double" }],
      ["change", { command: "turn", id: other, angle: 90 }],
      ["change", { command: "rewrite", id: other, smiles: "OCc1ccccc1" }],
    ] as const) {
      const got = await r.call(p, r.A, tool, args);
      expect(got?.ok).toBe(false);
      expect(got?.text).toContain(NO_SUCH);
    }
    expect(r.page()).toBe(was);
    r.store.getState().updateConversation(r.A, { rights: { read: false } });
    expect((await r.call(p, r.A, "read", { id: r.structureOf(r.A) }))?.ok).toBe(false);
    expect((await r.call(p, r.A, "change", { command: "move", ids: [r.structureOf(r.A)], by: "far" }))?.ok).toBe(false);
    expect(r.page()).toBe(was);
  });
});

describe("a whole-page conversation joined", () => {
  it("8. its code gives the whole page; it reaches all of it, as its own model does; without its right it is refused", async () => {
    const r = await rig({ wholeA: true });
    const p = await r.join(r.A);
    expect(r.b.of("entrance_code")[0]).toEqual({ workspace: TAB, conversation: r.A, scope: "page" });
    expect(r.state(r.A)).toMatchObject({ kind: "joined", scope: "page" });
    const other = r.structureOf(r.B);
    expect((await r.call(p, r.A, "change", { command: "move", ids: [other], by: { x: 5, y: 0 } }))?.ok).toBe(true);
    r.store.getState().updateConversation(r.A, { rights: { propose: false } });
    const no = await r.call(p, r.A, "change", { command: "move", ids: [other], by: { x: 5, y: 0 } });
    expect(no?.ok).toBe(false);
  });
});

describe("a Repeat going round, between two of its passes", () => {
  it("is not deleted by a session: running, and the person's to delete", async () => {
    const r = await rig({ wholeA: true });
    const p = await r.join(r.A);
    const repeat = r.store.getState().addStep("repeat", "meno", 10, 10);
    r.store.setState({ repeatPasses: { [repeat]: { pass: 1 } } });
    const got = await r.call(p, r.A, "change", { command: "delete", ids: [`step:${repeat}`] });
    expect([got?.ok, got?.text]).toEqual([false, expect.stringContaining("A step that is running is deleted only on the person's yes")]);
    expect([r.doc.getState().steps!.length, r.store.getState().askDelete]).toEqual([1, null]);
  });
});

describe("several pairs at once", () => {
  it("9. each reaches its own conversation and no other, even by another's real name", async () => {
    const r = await rig();
    const pa = await r.join(r.A);
    const pb = await r.join(r.B);
    expect([pa, pb]).toEqual([1, 2]);
    expect(parsed((await r.call(pa, r.A, "read", { id: r.structureOf(r.A) }))?.text)).toMatchObject({ smiles: ALCOHOL });
    expect(parsed((await r.call(pb, r.B, "read", { id: r.structureOf(r.B) }))?.text)).toMatchObject({ smiles: ALDEHYDE_READ });
    expect((await r.call(pa, r.A, "read", { id: r.structureOf(r.B) }))?.text).toContain(NO_SUCH);
    expect((await r.call(pb, r.B, "read", { id: r.structureOf(r.A) }))?.text).toContain(NO_SUCH);
    const b = bPart(r);
    expect((await r.call(pa, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE }))?.ok).toBe(true);
    expect(r.smilesIn(r.A, r.structureOf(r.A))?.smiles).toBe(MESYLATE);
    expect(r.smilesIn(r.A, r.structureOf(r.A))?.atoms.some((a) => a.rs === "R")).toBe(true);
    expect(bPart(r)).toBe(b);
    // (and the reverse: B's change leaves A as it is)
    const a = JSON.stringify(r.smilesIn(r.A, r.structureOf(r.A)));
    expect((await r.call(pb, r.B, "change", B_CHANGE))?.ok).toBe(true);
    expect(JSON.stringify(r.smilesIn(r.A, r.structureOf(r.A)))).toBe(a);
    // (a call naming one conversation with the other's pair is dropped: the page's own record decides)
    expect(await r.call(pa, r.B, "read", { id: r.structureOf(r.B) })).toBeUndefined();
  });

  it("10. two chats of one program in one folder: told apart by their codes alone", async () => {
    const r = await rig();
    await r.join(r.A, { client: "Example Client", folder: "/a/b/meno" });
    await r.join(r.B, { client: "Example Client", folder: "/a/b/meno" });
    const [a, b] = [r.state(r.A), r.state(r.B)] as Extract<Outside, { kind: "joined" }>[];
    expect(joinedLine(a)).not.toBe(joinedLine(b));
    expect(joinedLine(a).replace(a.code, "")).toBe(joinedLine(b).replace(b.code, ""));
  });
});

describe("ends", () => {
  it("11. a pair's end keeps its waiting changes - and a call under way at its end is not answered, what it changed kept", async () => {
    for (const then of ["discard", "keep"] as const) {
      const r = await rig();
      const was = r.page();
      const p = await r.join(r.A);
      await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE });
      await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] });
      const counted = r.store.getState().talking[r.A]?.changes;
      r.b.ended(p, TAB, r.A, "left");
      expect(r.state(r.A)).toEqual({ kind: "none", last: "left" });
      expect(r.store.getState().talking[r.A]).toMatchObject({ changed: `conversation:${r.A}:outside:1`, changes: counted });
      if (then === "discard") {
        r.store.getState().discardConversationChanges(r.A);
        expect(r.page()).toBe(was);
      } else {
        r.store.getState().keepConversationChanges(r.A);
        expect(r.smilesIn(r.A, r.structureOf(r.A))?.smiles).toBe(MESYLATE);
      }
    }
    const r = await rig();
    const p = await r.join(r.A);
    await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE });
    const k = r.send(p, r.A, "ask", { id: r.structureOf(r.A), question: "Which?" });
    await vi.waitFor(() => expect(r.store.getState().asked).not.toBeNull());
    r.b.ended(p, TAB, r.A, "closed");
    await outsideIdle();
    expect(r.store.getState().asked).toBeNull();
    expect(r.b.answers().some((a) => a.n === k)).toBe(false);
    expect(r.store.getState().talking[r.A]?.changed).toBe(`conversation:${r.A}:outside:1`);
  });

  it("11b. a change still being planned as the person ends the pair, or switches May propose changes off, is not made, and its row says so", async () => {
    for (const how of ["let be", "ended", "switched off"]) {
      const ended = how === "ended";
      const r = await rig();
      const p = await r.join(r.A);
      const was = r.page();
      const found = entryOf({ tool: "put", args: { what: "structure" } }, false);
      if (!("entry" in found)) throw new Error("no such call");
      const plan = found.entry.plan as (c: never, a: Args) => unknown;
      let go!: () => void;
      const gate = new Promise<void>((done) => (go = done));
      const spy = vi.spyOn(found.entry as { plan: (c: never, a: Args) => unknown }, "plan").mockImplementation(async (c, a) => {
        const got = await plan(c, a);
        await gate;
        return got;
      });
      const k = r.send(p, r.A, "put", { what: "structure", smiles: "CCO" });
      await vi.waitFor(() => expect(spy).toHaveBeenCalled());
      if (ended) endPairIn(TAB, r.A);
      if (how === "switched off") r.store.getState().updateConversation(r.A, { rights: { propose: false } });
      go();
      await outsideIdle();
      spy.mockRestore();
      expect(r.page() === was).toBe(how !== "let be");
      expect(r.b.answers().find((a) => a.n === k)).toEqual(ended ? undefined : expect.objectContaining({ ok: how === "let be" }));
      const why = ended ? "Stopped before this was put on the page" : "This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens";
      if (how !== "let be") expect(r.conv(r.A).said.slice(-1)[0]).toMatchObject({ by: "tool", ok: false, answer: why });
    }
  });

  it("12. each of the six ends: the row back, a question answered none; why said for left and closed alone", async () => {
    for (const why of ["left", "ended", "closed", "reset", "window", "quit"]) {
      const r = await rig();
      const p = await r.join(r.A);
      r.send(p, r.A, "ask", { id: r.structureOf(r.A), question: "Which?" });
      await vi.waitFor(() => expect(r.store.getState().asked).not.toBeNull());
      r.b.ended(p, TAB, r.A, why);
      await outsideIdle();
      expect(r.state(r.A)).toEqual(why === "left" || why === "closed" ? { kind: "none", last: why } : { kind: "none" });
      expect(r.store.getState().asked).toBeNull();
    }
  });

  it("13. a connection closed ends each of its pairs, their sets kept; a third pair goes on", async () => {
    const r = await rig();
    const C = r.store.getState().addConversation({ x0: 400, y0: -10, x1: 500, y1: 40 })!;
    r.store.getState().updateConversation(C, { rights: { read: true } });
    const [pa, pb, pc] = [await r.join(r.A), await r.join(r.B), await r.join(C)];
    await r.call(pa, r.A, "change", { command: "delete", ids: ["arrow:1"] });
    await r.call(pb, r.B, "change", B_CHANGE);
    r.b.ended(pa, TAB, r.A, "closed");
    r.b.ended(pb, TAB, r.B, "closed");
    expect([r.state(r.A), r.state(r.B)]).toEqual([
      { kind: "none", last: "closed" },
      { kind: "none", last: "closed" },
    ]);
    expect([r.store.getState().talking[r.A]?.changed, r.store.getState().talking[r.B]?.changed]).toEqual([`conversation:${r.A}:outside:1`, `conversation:${r.B}:outside:1`]);
    expect(r.state(C).kind).toBe("joined");
    expect((await r.call(pc, C, "list"))?.ok).toBe(true);
  });

  it("14. ending A, each way, leaves B as it would be with A never there", async () => {
    for (const how of ["event", "End", "deleted", "undone"] as const) {
      const r = await rig();
      const C = r.store.getState().addConversation({ x0: 400, y0: -10, x1: 500, y1: 40 })!;
      r.store.getState().updateConversation(C, { rights: { read: true, propose: true } });
      const pc = await r.join(C);
      const pb = await r.join(r.B);
      await r.call(pb, r.B, "change", B_CHANGE);
      await r.call(pc, C, "list");
      const kb = r.send(pb, r.B, "list");
      if (how === "event") r.b.ended(pc, TAB, C, "left");
      else if (how === "End") endSession(r.store, C);
      else if (how === "deleted") r.store.getState().removeConversation(C);
      else {
        // (C's making undone: what came after it first)
        while (r.doc.getState().conversations!.some((c) => c.id === C)) r.doc.undo();
      }
      await outsideIdle();
      expect(r.state(C).kind).toBe("none");
      expect(r.state(r.B)).toMatchObject({ kind: "joined", pair: pb });
      expect(r.store.getState().talking[r.B]?.changed).toBe(`conversation:${r.B}:outside:1`);
      expect(r.b.answers().find((a) => a.n === kb)?.ok).toBe(true);
      if (how !== "event") expect(r.b.of("entrance_end")).toEqual([{ workspace: TAB, conversation: C }]);
    }
  });

  it("15. End counts from the press: a call of that pair come after is dropped, nothing answered, nothing kept", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    endSession(r.store, r.A);
    const said = r.conv(r.A).said.length;
    const was = r.page();
    expect(await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] })).toBeUndefined();
    expect(r.b.answers()).toEqual([]);
    expect(r.conv(r.A).said.length).toBe(said);
    expect(r.page()).toBe(was);
    expect(r.state(r.A)).toEqual({ kind: "none" });
  });

  it("16. events are checked against the page's own record", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    expect(await r.call(p + 7, r.A, "list")).toBeUndefined();
    expect(await r.call(p, r.B, "list")).toBeUndefined();
    r.b.call(p, "another-tab", r.A, 99, "list");
    await outsideIdle();
    expect(r.b.answers()).toEqual([]);
    // (a join for a conversation not waiting, or with another scope than the one waiting: ended at once, nothing changed)
    r.b.emit("entrance:joined", { pair: 9, workspace: TAB, conversation: r.B, scope: "frame", client: "", folder: "", code: "K7Q2-XXXX", at: 1 });
    expect(r.b.of("entrance_end")).toEqual([{ workspace: TAB, conversation: r.B }]);
    expect(r.state(r.B)).toEqual({ kind: "none" });
    await joinSession(r.store, r.B);
    r.b.join(TAB, r.B, { scope: "page" } as never);
    expect(r.state(r.B).kind).toBe("waiting");
    expect(r.b.of("entrance_end")).toHaveLength(2);
  });

  it("17. selecting, reading in the column, a code asked and cancelled elsewhere: no pair changes", async () => {
    const r = await rig();
    const [pa, pb] = [await r.join(r.A), await r.join(r.B)];
    const C = r.store.getState().addConversation({ x0: 400, y0: -10, x1: 500, y1: 40 })!;
    const before = [r.state(r.A), r.state(r.B)];
    r.store.getState().readConversation(r.B);
    await joinSession(r.store, C);
    cancelSession(r.store, C);
    expect(r.b.of("entrance_end")).toEqual([]);
    expect([r.state(r.A), r.state(r.B)]).toEqual(before);
    expect((await r.call(pa, r.A, "list"))?.ok).toBe(true);
    expect(pb).toBe(2);
  });
});

describe("what a session reaches is read at each call", () => {
  it("18. a structure moved out of A's frame is gone from its next list; the frame sized round another, it is listed", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const ids = (t?: string) => (parsed(t) as { things: { id: string }[] }).things.map((x) => x.id);
    const ref = r.structureOf(r.A);
    expect(ids((await r.call(p, r.A, "list"))?.text)).toContain(ref);
    r.doc.edit("moved", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.x < 100 ? { ...a, x: a.x + 600 } : a)) } }));
    expect(ids((await r.call(p, r.A, "list"))?.text)).not.toContain(ref);
    r.store.getState().resizeConversation(r.A, { x0: -10, y0: -10, x1: 330, y1: 40 });
    expect(ids((await r.call(p, r.A, "list"))?.text)).toContain(r.structureOf(r.B));
  });

  it("19. the whole-page switch under a pair: the pair goes on, the backend told; from the next call the new reach, the session told once", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const other = r.structureOf(r.B);
    expect((await r.call(p, r.A, "read", { id: other }))?.text).toContain(NO_SUCH);
    // (the caution comes before: what the session would reach, from its next call)
    expect(cautionOf(r.state(r.A), true)).toMatch(/all that lies on the page, from its next call on/);
    r.store.getState().updateConversation(r.A, { wholePage: true });
    expect(r.state(r.A)).toMatchObject({ kind: "joined", pair: p, scope: "page" });
    expect(r.b.of("entrance_scope")).toEqual([{ workspace: TAB, conversation: r.A, scope: "page" }]);
    expect(r.b.of("entrance_end")).toEqual([]);
    const next = await r.call(p, r.A, "read", { id: other });
    expect(next?.ok).toBe(true);
    expect(next?.text.startsWith(`${SWITCHED.page}\n\n`)).toBe(true);
    expect(parsed(next?.text.slice(SWITCHED.page.length + 2))).toMatchObject({ smiles: ALDEHYDE_READ });
    // (told once: the call after says nothing of it)
    expect((await r.call(p, r.A, "list"))?.text.startsWith("{")).toBe(true);
    // (and back to its frame: told, and held to it)
    r.store.getState().updateConversation(r.A, { wholePage: false });
    const back = await r.call(p, r.A, "read", { id: other });
    expect(back?.text.startsWith(SWITCHED.frame)).toBe(true);
    expect(back?.text).toContain(NO_SUCH);
    expect(back?.ok).toBe(false);
  });

  it("19. a call under way keeps the reach it began with; the next is told", async () => {
    // (the reach a call is given, by the kind it began with and the frame as it is now)
    const c = { id: 1, x0: 0, y0: 0, x1: 10, y1: 5, rights: { read: true, propose: true }, said: [], sent: [] };
    expect(callScope("frame", { ...c, wholePage: true })).toEqual({ frame: { x0: 0, y0: 0, x1: 10, y1: 5 } });
    expect(callScope("page", c)).toEqual({ page: true });
    for (const to of [true, false]) {
      const r = await rig({ wholeA: !to });
      const p = await r.join(r.A);
      const k = r.send(p, r.A, "ask", { id: r.structureOf(r.A), question: "Which?" });
      await vi.waitFor(() => expect(r.store.getState().asked).not.toBeNull());
      r.store.getState().updateConversation(r.A, { wholePage: to });
      r.store.getState().answerAsk(3);
      await outsideIdle();
      // (the answer to the call under way says nothing of it; the next call's does, once)
      expect(parsed(r.b.answers().find((a) => a.n === k)?.text)).toEqual({ atom: "atom:3", el: "O" });
      expect((await r.call(p, r.A, "list"))?.text.startsWith(to ? SWITCHED.page : SWITCHED.frame)).toBe(true);
      expect((await r.call(p, r.A, "list"))?.text.startsWith("{")).toBe(true);
    }
  });

  it("19. a code waiting: the switch keeps it, its words and the backend's scope follow, and a join with the new scope is taken", async () => {
    const r = await rig();
    await joinSession(r.store, r.A);
    expect(cautionOf(r.state(r.A), true)).toMatch(/code/);
    r.store.getState().updateConversation(r.A, { wholePage: true });
    expect(r.state(r.A)).toMatchObject({ kind: "waiting", scope: "page" });
    expect(r.b.of("entrance_cancel")).toEqual([]);
    expect(r.b.of("entrance_scope")).toEqual([{ workspace: TAB, conversation: r.A, scope: "page" }]);
    const p = r.b.join(TAB, r.A);
    expect(r.state(r.A)).toMatchObject({ kind: "joined", pair: p, scope: "page" });
    // (no switch since the join: nothing to tell)
    expect((await r.call(p, r.A, "list"))?.text.startsWith("{")).toBe(true);
  });

  it("20. rights are read at each call; joined's words follow them", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    r.store.getState().updateConversation(r.A, { rights: { propose: false } });
    const no = await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] });
    expect(no?.ok).toBe(false);
    expect((await r.call(p, r.A, "joined"))?.text).toContain("This session may read here.");
    r.store.getState().updateConversation(r.A, { rights: { propose: true } });
    expect((await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] }))?.ok).toBe(true);
    expect((await r.call(p, r.A, "joined"))?.text).toContain("may read and propose changes");
    // (the line the card says of it)
    const row = exchangeRows(r.conv(r.A).said).filter((x) => x.kind === "call").slice(-1)[0];
    expect(row.kind === "call" && callLine(row.call, row.answer)).toBe("Asked what it may do here · Done");
  });

  it("21. joined again with changes waiting: the open set goes on where nothing came between", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    await r.call(p, r.A, "change", { command: "rewrite", id: r.structureOf(r.A), smiles: TO_MESYLATE });
    r.b.ended(p, TAB, r.A, "left");
    const q = await r.join(r.A);
    await r.call(q, r.A, "change", { command: "delete", ids: ["arrow:1"] });
    expect(r.store.getState().talking[r.A]?.changed).toBe(`conversation:${r.A}:outside:1`);
  });
});

describe("the start and the codes", () => {
  it("22. reset at the start; a press asks for the command then a code; refusals, Cancel and the code's end", async () => {
    const r = await rig();
    expect(r.b.asked[0]).toEqual({ cmd: "entrance_reset" });
    await joinSession(r.store, r.A);
    expect(r.b.asked.slice(-2).map((a) => a.cmd)).toEqual(["entrance_command", "entrance_code"]);
    expect(r.b.of("entrance_command")[0]).toEqual({ plugin: "example-entrance", tools: outsideTools() });
    expect(r.b.of("entrance_code")[0]).toEqual({ workspace: TAB, conversation: r.A, scope: "frame" });
    const w = r.state(r.A) as Extract<Outside, { kind: "waiting" }>;
    expect(w).toMatchObject({ kind: "waiting", code: "K7Q2-M9X1", until: r.b.now() + 300_000 });
    cancelSession(r.store, r.A);
    expect(r.state(r.A)).toEqual({ kind: "none" });
    expect(r.b.of("entrance_cancel")).toEqual([{ workspace: TAB, conversation: r.A }]);
    // (timed out: before its time - an older code's, come late - and replaced change nothing; at its time the row comes back, said)
    await joinSession(r.store, r.A);
    r.b.codeEnded(TAB, r.A, "timed out");
    r.b.codeEnded(TAB, r.A, "replaced");
    expect(r.state(r.A).kind).toBe("waiting");
    r.b.later(300_000);
    r.b.codeEnded(TAB, r.A, "timed out");
    expect(r.state(r.A)).toEqual({ kind: "none", last: "timed out" });
    const f = await rig({ refuse: "Meno could not start listening here" });
    await joinSession(f.store, f.A);
    expect(f.state(f.A)).toEqual({ kind: "failed", why: "Meno could not start listening here" });
  });

  it("23. the tools: join first, ten in all, each but join keyed; nothing names a conversation, card, workspace, pair or frame", () => {
    const t = outsideTools();
    expect(Object.keys(t)).toEqual(["greeting", "tools"]);
    expect(t.tools.map((x) => x.name)).toEqual(["join", "joined", "leave", ...TOOL_NAMES]);
    const table = new Map(toolsFor({ rights: { read: true, propose: true } }, true).map((x) => [x.name, x.takes]));
    const added = new Set<string>();
    for (const x of t.tools) {
      if (x.name !== "join") expect(x.inputSchema.required).toContain("key");
      const own = Object.keys(table.get(x.name as never)?.properties ?? {});
      for (const k of Object.keys(x.inputSchema.properties ?? {})) if (!own.includes(k)) added.add(k);
    }
    expect([...added].sort()).toEqual(["code", "key"]);
    const words = JSON.stringify(t.tools.map((x) => [x.name, Object.keys(x.inputSchema.properties ?? {})]));
    for (const w of ["conversation", "card", "workspace", "pair", "frame"]) expect(words).not.toContain(w);
    // (all seven given, whatever any conversation's rights - held to at each call)
    expect(t.tools.filter((x) => (TOOL_NAMES as readonly string[]).includes(x.name))).toHaveLength(7);
  });

  it("24. the log counts calls from a session; a model is never sent a session's rows; saved and read back they keep their mark", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    await r.call(p, r.A, "list");
    await r.call(p, r.A, "read", { id: r.structureOf(r.A) });
    const sent = r.conv(r.A).sent;
    expect(sent.filter((s) => s.to === OUTSIDE_TO)).toHaveLength(2);
    expect(sentHead(sent.filter((s) => s.to === OUTSIDE_TO))).toBe("2 calls from a session outside Meno");
    expect(sentHead(sent)).toBe("2 requests to the model · 2 calls from a session outside Meno");
    const outside = r.conv(r.A).said.filter((s) => "outside" in s && s.outside);
    expect(outside).toHaveLength(4);
    expect(JSON.stringify(saidToSend(r.doc.getState(), r.conv(r.A)))).not.toContain('"list"');
    const back = readConversations(JSON.parse(JSON.stringify(r.doc.getState().conversations)))[r.A - 1];
    expect(back.said.filter((s) => "outside" in s && s.outside)).toHaveLength(4);
  });

  it("what is kept of a session has neither its folder nor its code nor its key: not in the page, nor in its file read as text; the row shows them while it is joined", async () => {
    const r = await rig();
    const KEY = "QF7M-3XKD-9T2P-R4WC";
    const p = await r.join(r.A, { client: "A client", folder: "/a/b/A project not told" });
    const { code } = r.state(r.A) as Extract<Outside, { kind: "joined" }>;
    const told = await r.call(p, r.A, "joined");
    // (the session is told them, as ever)
    expect(told?.text).toContain("/a/b/A project not told");
    expect(told?.text).toContain(code);
    // (a call that gives the code, or a key, where it is not asked for: neither kept)
    await r.call(p, r.A, "list", { code, key: KEY });
    await r.call(p, r.A, "read", { id: r.structureOf(r.A), key: KEY });
    await r.call(p, r.A, "joined");
    for (const text of [JSON.stringify(r.doc.getState()), workspaceText(r.store.getState())]) {
      for (const own of ["/a/b", "A project not told", code, KEY, "A client"]) expect(text).not.toContain(own);
      expect(text).toContain("This session may read and propose changes here.");
    }
    expect(joinedLine(r.state(r.A) as Extract<Outside, { kind: "joined" }>)).toContain(`A project not told · since`);
  });

  it("a change that waits is said to wait, for the person to be told; nothing said of one refused, of a reading, or where none waits", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const change = (o: Record<string, unknown>) => r.call(p, r.A, "change", o);
    expect((await change({ command: "delete", ids: ["arrow:1"] }))?.text.endsWith(`\n\n${WAITS}`)).toBe(true);
    expect((await r.call(p, r.A, "list"))?.text).not.toContain(WAITS);
    expect((await change({ command: "delete", ids: ["arrow:77"] }))?.text).not.toContain(WAITS);
    r.store.getState().updateConversation(r.A, { rights: { propose: false } });
    const off = await change({ command: "turn", id: r.structureOf(r.A), angle: 90 });
    expect(off?.ok).toBe(false);
    expect(off?.text).toContain('"May propose changes there" is off');
    expect(off?.text).not.toContain(WAITS);
    // (none of it is kept with what was said)
    expect(JSON.stringify(r.conv(r.A).said)).not.toContain(WAITS);
  });

  it("a session's reading leaves a saved page saved, what it read kept; its change does not", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    r.doc.markSaved();
    const said = r.conv(r.A).said.length;
    await r.call(p, r.A, "list");
    await r.call(p, r.A, "joined");
    expect(r.conv(r.A).said.length).toBe(said + 4);
    expect(r.doc.history().dirty).toBe(false);
    await r.call(p, r.A, "change", { command: "delete", ids: ["arrow:1"] });
    expect(r.doc.history().dirty).toBe(true);
    // (a reading does not make an unsaved page a saved one)
    await r.call(p, r.A, "list");
    expect(r.doc.history().dirty).toBe(true);
  });

  it("a page closed tells the backend so: its session is not told that the person ended the join", async () => {
    const r = await rig();
    await r.join(r.A);
    r.close();
    expect(r.b.of("entrance_end")).toEqual([{ workspace: TAB, conversation: r.A, closed: true }]);
  });

  it("the log names what each call held: a list's first things alone, though more lie there, and what a change told", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const id = r.structureOf(r.A);
    r.doc.edit("many", (d) => ({ ...d, pluses: Array.from({ length: LIST_MOST + 7 }, (_, k) => ({ id: 1000 + k, x: 5, y: 5 })) }));
    const listed = parsed((await r.call(p, r.A, "list"))?.text) as { things: { id: string }[]; more: number };
    const lastSent = () => r.conv(r.A).sent.slice(-1)[0].things.map((t) => t.id);
    expect([listed.things.length, listed.more]).toEqual([LIST_MOST, 9]);
    expect(lastSent()).toEqual(listed.things.map((t) => t.id));
    const row = r.conv(r.A).said.slice(-1)[0] as { things: string[] };
    expect(row.things).toEqual(lastSent());
    // (what is selected of the rest is named in it as well)
    r.store.setState({ selPluses: new Set([1003, 1000 + LIST_MOST + 3]) });
    expect(parsed((await r.call(p, r.A, "list"))?.text)).toMatchObject({ selected: ["plus:1003", `plus:${1000 + LIST_MOST + 3}`] });
    expect(lastSent()).toEqual([...listed.things.map((t) => t.id), `plus:${1000 + LIST_MOST + 3}`]);
    r.doc.edit("few", (d) => ({ ...d, pluses: [] }));
    const turned = await r.call(p, r.A, "change", { command: "turn", id, angle: 90 });
    expect(turned?.ok).toBe(true);
    expect(r.conv(r.A).sent.slice(-1)[0].things).toEqual([{ id, chars: turned!.text.split("\n\n")[0].length }]);
    // (May read off: what it is told of a change is what it asked, and nothing of the page)
    r.store.getState().updateConversation(r.A, { rights: { read: false } });
    const rewritten = await r.call(p, r.A, "change", { command: "rewrite", id, smiles: TO_MESYLATE });
    expect([rewritten?.ok, lastSent()]).toEqual([true, []]);
  });

  it("a conversation joined to a session takes no turn of its model; ended, it does again", async () => {
    const r = await rig();
    const p = await r.join(r.A);
    const model = scriptedModel([{ text: "Seen." }]);
    setConnectionMaker(() => model);
    const said = r.conv(r.A).said.length;
    await r.store.getState().sendToConversation(r.A, "What is there?");
    expect(model.asked).toHaveLength(0);
    expect(r.conv(r.A).said).toHaveLength(said);
    r.b.ended(p, TAB, r.A, "left");
    await outsideIdle();
    await r.store.getState().sendToConversation(r.A, "What is there?");
    expect(model.asked).toHaveLength(1);
  });
});

describe("words", () => {
  it("25. the command: four parts, each path quoted, and what a shell reads in quotes escaped", () => {
    expect(commandLine("/a b/python", "/a b/entrance/x/bridge.py", "/t/meno-entrance-501")).toBe('"/a b/python" -I "/a b/entrance/x/bridge.py" "/t/meno-entrance-501"');
    expect(commandLine('/q"$r', "/x`y\\z", "/r")).toBe('"/q\\"\\$r" -I "/x\\`y\\\\z" "/r"');
  });

  it("is copied with its Python made of what is here already, where that is all it needs: no download asked for then", async () => {
    await setOutsideBackend(scriptedBackend().backend);
    pythonAsked.length = 0;
    const line = await commandToCopy({ profile: "plugin-example-entrance" } as never);
    expect(line).toBe('"/d/uv/plugin-example-entrance/venv/bin/python" -I "/b/entrance/x/bridge.py" "/t/meno-entrance-501"');
    expect(pythonAsked).toEqual([["plugin-example-entrance", { fromHere: true }]]);
  });

  it("the line Copy gives, for each scope; the joined line; the tab, which alone says it, and the field away while joined", () => {
    expect(copiedLine("frame", "K7Q2-M9XD")).toBe("Join this chat to a conversation in Meno that works inside its frame: call Meno's join tool with the code K7Q2-M9XD");
    expect(copiedLine("page", "K7Q2-M9XD")).toBe("Join this chat to a conversation in Meno that works over the whole page: call Meno's join tool with the code K7Q2-M9XD");
    const at = new Date(2030, 0, 1, 21, 3).getTime();
    const j: Extract<Outside, { kind: "joined" }> = { kind: "joined", pair: 1, scope: "frame", client: "Example Client", folder: "/a/b/meno", code: "K7Q2-M9XD", at };
    expect(joinedLine(j)).toBe("Example Client · meno · since 21:03 · K7Q2-M9XD");
    expect(joinedLine({ ...j, client: "" })).toBe("A session · meno · since 21:03 · K7Q2-M9XD");
    expect(joinedSaid(j, "page", { read: true, propose: false })).toBe("Joined with the code K7Q2-M9XD since 21:03, started in /a/b/meno. This conversation works over the whole page. This session may read here.");
    const c = { id: 1, x0: 0, y0: 0, x1: 1, y1: 1, rights: { read: true, propose: false }, said: [], sent: [] } as never;
    expect(statusOf(c, false, { kind: "waiting", code: "K", until: 0, scope: "frame" })).toBe("Waiting for a session");
    expect(statusOf(c, false, j)).toBe("Joined to Example Client");
    expect(statusOf(c, false, { ...j, client: "" })).toBe("Joined to a session");
    const tab = (s?: Outside) => conversationTabs([c], { hovered: null, shown: null, talking: {}, ...(s ? { outside: { 1: s } } : {}) })[0].tab;
    expect(tab(j)).toEqual({ icon: "this-computer", status: "Joined to Example Client" });
    expect(tab({ kind: "waiting", code: "K", until: 0, scope: "frame" })).toEqual({ icon: "this-computer", status: "Waiting for a session" });
    expect(tab({ kind: "none", last: "left" })).toEqual(tab());
    // (the ask field, the card's and the column's: away while joined alone - a code waiting, it is there)
    expect([askFieldShown(j), askFieldShown({ kind: "waiting", code: "K", until: 0, scope: "frame" }), askFieldShown({ kind: "none" }), askFieldShown(undefined)]).toEqual([0, 1, 1, 1]);
  });

  it("a list's row gone stays, shut, to ease away, and opens again where it comes back", () => {
    const held = new Map<string, { k: string }>();
    const rows = (...ks: string[]) => heldAlong(held, ks.map((k) => ({ k })), (x) => x.k).map((r) => `${r.key}${r.open ? "+" : "-"}`);
    expect(rows("a", "b")).toEqual(["a+", "b+"]);
    expect(rows("a")).toEqual(["a+", "b-"]);
    expect(rows()).toEqual(["a-", "b-"]);
    expect(rows("b", "c")).toEqual(["a-", "b+", "c+"]);
  });

  it("Settings' End ends that pair alone", async () => {
    const r = await rig();
    await r.join(r.A, { client: "Example Client", folder: "/a/b/meno" });
    await r.join(r.B, { client: "Example Client", folder: "/a/b/meno" });
    endPairIn(TAB, r.B);
    expect([r.state(r.A).kind, r.state(r.B).kind]).toEqual(["joined", "none"]);
  });
});

describe("26. structure", () => {
  const src = (f: string) => readFileSync(join(__dirname, f), "utf8");
  it("outside.ts calls nothing that moves, sizes or rights a frame, and never answers a call untried", () => {
    const s = src("outside.ts");
    for (const no of ["moveConversation", "resizeConversation", "updateConversation", "sizeSet", "setFrame"]) expect(s).not.toContain(no);
    expect(s).not.toMatch(/from "\.\.\/store"/);
  });

  it("the page says a session waited for or joined on the conversation's tab alone: no mark at its card's corner, no words in its field", () => {
    const frames = src("ConversationFrames.tsx");
    for (const no of ["NoticeAt", "NotesMark3D", "closed"]) expect(frames).not.toContain(no);
    expect(frames).toMatch(/askFieldShown\(outside\[c\.id\]\)/);
    // (the card's field, eased away: its room as present as it is - the history taking the card - and the field itself as present)
    expect(frames).toMatch(/askArea\([^;]*\)\.heightPx \* field;/);
    expect(frames).toMatch(/opacity=\{it\.opacity \* field\}/);
    expect(src("ConversationBody.tsx")).toMatch(/<Eased open=\{!joined\}>\s*<div[^>]*>\s*<textarea/);
  });

  it("every caller of answer outside a test passes the trial, never left out", () => {
    for (const f of ["turn.ts", "outside.ts"]) {
      const calls = src(f).match(/\banswer\((?:ctx|c)[^;]*?\);/gs) ?? [];
      expect(calls.length).toBeGreaterThan(0);
      for (const c of calls) expect(c).toMatch(/tryOn/);
    }
  });
});

describe("what a model is told it sees", () => {
  it("says the frame for a conversation in its frame, the whole page for one of the whole page", () => {
    expect(toldFor({ frame: FA })).toBe([SEES.frame, ...TOLD_REST].join("\n"));
    expect(toldFor({ page: true })).toBe([SEES.page, ...TOLD_REST].join("\n"));
    expect(SEES.page).not.toMatch(/frame/);
    expect(SEES.frame).toMatch(/inside this conversation's frame/);
  });

  it("is sent so in a turn, by the scope the conversation has as the turn starts", async () => {
    for (const wholePage of [false, true]) {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const id = store.getState().addConversation(FA)!;
      store.getState().updateConversation(id, { wholePage, rights: { read: true } });
      const model = scriptedModel([{ text: "Seen." }]);
      setConnectionMaker(() => model);
      await store.getState().sendToConversation(id, "What is there?");
      expect(model.asked[0].told).toBe(toldFor(wholePage ? { page: true } : { frame: FA }));
      expect(model.asked[0].told.split("\n")[0]).toBe(wholePage ? SEES.page : SEES.frame);
    }
  });
});
