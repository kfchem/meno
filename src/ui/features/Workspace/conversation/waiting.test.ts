/**
 * What a conversation changed and nobody kept or discarded waits on while the page changes otherwise (conversation/waiting;
 * docs/CONVERSATIONS.md, *Keep and Discard*): two sessions outside Meno at work, A's frame at the left, B's at the right, and the
 * person. In each order of their changes all that is A's waits, lit and counted; *Keep* keeps it all; *Discard* takes back the newest,
 * then the older as long as A's frame is as each left it, as one step to undo; and both discarded, the page is as it was, to the byte.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_HISTORY_LIMIT } from "../../../../lib/doc/document";
import { addMolecules3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Talking } from "../store/slices/conversationsSlice";
import { goneShown, type GoneShown } from "../components/conversationLit";
import { setConnectionMaker } from "./connections";
import { joinSession, outsideIdle, registerOutside, setOutsideBackend } from "./outside";
import { scriptedModel } from "./scripted";
import { scriptedBackend } from "./scriptedBackend";
import { waitingOf, waitingSaid } from "./waiting";

const closes: (() => void)[] = [];
afterEach(async () => {
  for (const close of closes.splice(0)) close();
  setConnectionMaker(() => null);
  await setOutsideBackend(null);
});

const TAB = "tab-waiting";
const FA = { x0: -100, y0: -60, x1: 100, y1: 60 };
const FB = { x0: 300, y0: -60, x1: 500, y1: 60 };
const PUT = "Put down a structure, as one undo step.";

/** The page, all of it but the conversations and the counters of names. */
const pageOf = (d: WorkspaceDocument) => JSON.stringify(Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k))));

async function rig(before?: (d: WorkspaceDocument) => WorkspaceDocument) {
  const b = scriptedBackend({});
  await setOutsideBackend(b.backend);
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const ids = { A: store.getState().addConversation(FA)!, B: store.getState().addConversation(FB)! };
  for (const id of Object.values(ids)) store.getState().updateConversation(id, { rights: { read: true, propose: true } });
  if (before) doc.edit("before", before);
  closes.push(registerOutside(TAB, store, doc));
  const pair = {} as Record<"A" | "B", number>;
  for (const who of ["A", "B"] as const) {
    await joinSession(store, ids[who]);
    pair[who] = await b.join(TAB, ids[who], {});
  }
  let n = 0;
  let marks = 0;
  const call = async (who: "A" | "B", tool: string, args: Record<string, unknown>) => {
    const k = ++n;
    b.call(pair[who], TAB, ids[who], k, tool, args);
    await outsideIdle();
    const got = b.answers().find((x) => x.n === k && x.pair === pair[who]);
    expect(got?.ok, got?.text).toBe(true);
  };
  const plus = (x: number, y: number) => doc.edit("the person's +", (d) => ({ ...d, pluses: [...d.pluses, { id: 900 + ++marks, x, y }], nextPlusId: 1000 }));
  /** One change: A's or B's a structure put in its frame; the person's a "+", elsewhere on the page or inside A's frame. */
  const step = {
    A: () => call("A", "put", { what: "structure", smiles: "CCN" }),
    B: () => call("B", "put", { what: "structure", smiles: "CCS" }),
    person: async () => void plus(800, 800),
    inside: async () => void plus(-90, 50),
  };
  return {
    doc,
    store,
    ids,
    call,
    page: () => pageOf(doc.getState()),
    does: async (...order: (keyof typeof step)[]) => {
      for (const who of order) await step[who]();
    },
    discard: (who: "A" | "B") => store.getState().discardConversationChanges(ids[who]),
    keep: (who: "A" | "B") => store.getState().keepConversationChanges(ids[who]),
    talking: (who: "A" | "B"): Talking => store.getState().talking[ids[who]],
    atoms: (who: "A" | "B") => doc.getState().model.atoms.filter((a) => (who === "A" ? a.x < 200 : a.x > 200 && a.x < 600)).length,
    drawnBy: (who: "A" | "B") => JSON.stringify(doc.getState().model.atoms.filter((a) => (who === "A" ? a.x < 200 : a.x > 200))),
  };
}

/** Each order with what waits of A's and of B's after it: how many sets, each a structure of three atoms. */
const ORDERS = [
  { order: ["A", "B", "A"], A: 2, B: 1 },
  { order: ["A", "B", "A", "B"], A: 2, B: 2 },
  { order: ["A", "person", "A"], A: 2, B: 0 },
] as const;

describe("a change neither kept nor discarded, the page changed otherwise since", () => {
  it.each(ORDERS)("waits along with the next: $order", async ({ order, A, B }) => {
    const r = await rig();
    await r.does(...order);
    for (const [who, sets] of [["A", A], ["B", B]] as const) {
      const waits = waitingOf(r.talking(who));
      expect(waits.map((w) => w.changes)).toEqual(Array.from({ length: sets }, () => PUT));
      expect(waits.flatMap((w) => w.lit!.atoms)).toHaveLength(3 * sets);
      expect(new Set(waits.map((w) => w.changed)).size).toBe(sets);
      if (sets === 2) expect(waitingSaid(r.talking(who))).toBe(`${PUT} Waiting from before: ${PUT}`);
    }
  });

  it.each(ORDERS)("Discard takes all of it back as one step, undone and redone as one: $order", async ({ order, A }) => {
    const r = await rig();
    await r.does(...order);
    const [all, b, depth] = [r.page(), r.drawnBy("B"), r.doc.history().undoDepth];
    expect(r.atoms("A")).toBe(3 * A);
    expect(r.discard("A")).toBe("dropped");
    const without = r.page();
    expect(r.atoms("A")).toBe(0);
    expect(r.drawnBy("B")).toBe(b);
    expect(r.talking("A").changed).toBeUndefined();
    expect(r.doc.history().undoDepth).toBe(depth + 1);
    r.doc.undo();
    expect(r.page()).toBe(all);
    r.doc.redo();
    expect(r.page()).toBe(without);
  });

  it.each(ORDERS)("both discarded, whichever first, the page is as it was, to the byte: $order", async ({ order }) => {
    for (const first of ["A", "B"] as const) {
      const r = await rig();
      const empty = r.page();
      await r.does(...order);
      r.discard(first);
      r.discard(first === "A" ? "B" : "A");
      // (the person's own stays, and is taken away by the person)
      r.doc.edit("away", (d) => (d.pluses.length ? { ...d, pluses: [] } : d));
      expect(r.page(), first).toBe(empty);
    }
  });

  it.each(ORDERS)("Keep keeps all of it, and the page as it is; undo then takes back the last alone, and redo puts it back: $order", async ({ order }) => {
    const r = await rig();
    await r.does(...order);
    const all = r.page();
    r.keep("A");
    expect(waitingOf(r.talking("A"))).toEqual([]);
    expect(r.page()).toBe(all);
    expect(r.discard("A")).toBe("none");
    r.doc.undo();
    expect(r.atoms("A") + r.atoms("B")).toBe(3 * order.filter((x) => x !== "person").length - 3);
    r.doc.redo();
    expect(r.page()).toBe(all);
  });

  it("the person's own change inside the frame: the older waits too, and its Discard is refused, with why, never taken as kept", async () => {
    const r = await rig();
    await r.does("A");
    await r.does("inside");
    const mid = r.page();
    await r.does("A");
    expect(waitingOf(r.talking("A"))).toHaveLength(2);
    // (the newer goes; the older stays, offered yet)
    expect(r.discard("A")).toBe("since");
    expect(r.page()).toBe(mid);
    expect(r.talking("A")).toMatchObject({ changes: PUT, refused: "since" });
    expect(r.talking("A").lit!.atoms).toHaveLength(3);
    expect(r.talking("A").earlier).toBeUndefined();
    // (the "+" taken away again: it goes too, and undo and redo as ever)
    r.doc.edit("away", (d) => ({ ...d, pluses: [] }));
    const alone = r.page();
    expect(r.discard("A")).toBe("dropped");
    expect(r.atoms("A")).toBe(0);
    r.doc.undo();
    expect(r.page()).toBe(alone);
    r.doc.redo();
    expect(r.atoms("A")).toBe(0);
    // (or kept, both)
    const k = await rig();
    await k.does("A", "inside", "A");
    k.keep("A");
    expect([k.atoms("A"), waitingOf(k.talking("A")).length]).toEqual([6, 0]);
  });

  it("A's changes taken back by an edit: what B had waiting waits on beside its next", async () => {
    const r = await rig();
    await r.does("A", "B");
    expect(r.discard("A")).toBe("dropped");
    await r.does("B");
    expect(waitingOf(r.talking("B"))).toHaveLength(2);
    expect(r.discard("B")).toBe("dropped");
    expect([r.atoms("A"), r.atoms("B")]).toEqual([0, 0]);
  });

  it("one the person undid waits no more; put back by redo, it waits as before", async () => {
    const r = await rig();
    await r.does("A");
    r.doc.undo();
    r.doc.redo();
    await r.does("B", "A");
    expect(waitingOf(r.talking("A"))).toHaveLength(2);
    // (the newer undone, and Discard pressed: the older goes, and nothing is refused)
    r.doc.undo();
    expect(r.discard("A")).toBe("dropped");
    expect([r.atoms("A"), r.atoms("B")]).toEqual([0, 3]);
    // (undone, and another change made since: nothing of it is there to wait)
    const u = await rig();
    await u.does("A");
    u.doc.undo();
    await u.does("person", "A");
    expect(waitingOf(u.talking("A"))).toHaveLength(1);
  });

  it("discarded with something of the person's undone after it: no redo brings it back", async () => {
    const r = await rig();
    r.doc.edit("the person's own", (d) => ({ ...d, pluses: [{ id: 800, x: 700, y: 700 }] }));
    const before = r.page();
    await r.does("A", "person");
    r.doc.undo();
    expect(r.discard("A")).toBe("dropped");
    expect(r.page()).toBe(before);
    expect(r.doc.redo()).toBe(false);
    expect([r.atoms("A"), waitingOf(r.talking("A")).length]).toEqual([0, 0]);
    // (the person's own from before it, undone and redone as ever)
    r.doc.undo();
    expect(r.doc.getState().pluses).toHaveLength(0);
    r.doc.redo();
    expect(r.page()).toBe(before);
  });

  it.each(ORDERS)("a Discard undone: what it took back waits again, lit and counted, to be kept or discarded; redone, it waits no more: $order", async ({ order, A }) => {
    const r = await rig();
    await r.does(...order);
    const [had, page, b] = [waitingOf(r.talking("A")), r.page(), waitingOf(r.talking("B"))];
    expect(r.discard("A")).toBe("dropped");
    const without = r.page();
    for (const end of ["discard", "keep"] as const) {
      r.doc.undo();
      expect(r.page()).toBe(page);
      expect(waitingOf(r.talking("A"))).toEqual(had);
      expect(r.talking("A").running).toBe(false);
      // (further back, and there again: it waits as it did)
      r.doc.undo();
      r.doc.redo();
      expect(waitingOf(r.talking("A"))).toEqual(had);
      r.doc.redo();
      expect(r.page()).toBe(without);
      expect(waitingOf(r.talking("A"))).toEqual([]);
      r.doc.undo();
      if (end === "discard") {
        expect(r.discard("A")).toBe("dropped");
        expect(r.page()).toBe(without);
        expect(r.atoms("A")).toBe(0);
      } else {
        r.keep("A");
        expect([r.page(), r.atoms("A")]).toEqual([page, 3 * A]);
        expect(waitingOf(r.talking("A"))).toEqual([]);
        // (kept: no undo or redo makes it wait again, the Discard's own among them)
        for (const go of [r.doc.undo, r.doc.redo, r.doc.redo, r.doc.undo]) {
          expect(go()).toBe(true);
          expect(waitingOf(r.talking("A"))).toEqual([]);
        }
        expect(r.page()).toBe(page);
      }
      expect(waitingOf(r.talking("B"))).toEqual(b);
    }
  });

  it("a Discard undone, and the page changed since: what it took back waits on, beside what comes next", async () => {
    const r = await rig();
    await r.does("A", "B");
    r.discard("A");
    r.doc.undo();
    await r.does("person", "A");
    expect(waitingOf(r.talking("A"))).toHaveLength(2);
    // (nothing of the Discard is left to redo, and undo of the rest leaves it waiting)
    r.doc.undo();
    r.doc.undo();
    expect(waitingOf(r.talking("A")).filter((w) => r.doc.getState().model.atoms.some((a) => w.lit!.atoms.includes(a.id)))).toHaveLength(1);
    expect(r.discard("A")).toBe("dropped");
    expect([r.atoms("A"), r.atoms("B")]).toEqual([0, 3]);
  });

  it("a Discard that took the newer alone, undone: both wait again, in their order, and nothing says it was refused", async () => {
    const r = await rig();
    await r.does("A", "inside", "A", "person");
    const had = waitingOf(r.talking("A"));
    expect(r.discard("A")).toBe("since");
    expect(waitingOf(r.talking("A"))).toHaveLength(1);
    r.doc.undo();
    expect(waitingOf(r.talking("A"))).toEqual(had);
    r.doc.redo();
    expect(waitingOf(r.talking("A")).map((w) => [w.changed, w.refused])).toEqual([[had[0].changed, "since"]]);
  });

  it("one whose step a full history has let go waits as any other", async () => {
    const r = await rig();
    await r.does("A", "person");
    for (let k = 0; k < DEFAULT_HISTORY_LIMIT + 1; k++) r.doc.edit("move plus", (d) => ({ ...d, pluses: d.pluses.map((p) => ({ ...p, x: 800 + k / 10 })) }));
    await r.does("A");
    expect(waitingOf(r.talking("A"))).toHaveLength(2);
    expect(r.discard("A")).toBe("dropped");
    expect(r.atoms("A")).toBe(0);
  });

  it("one changed twice, B's between: Discard gives back what it was first", async () => {
    const words = (d: WorkspaceDocument): WorkspaceDocument => ({ ...d, captions: [{ id: 1, x: 0, y: 0, text: "rt" }], nextCaptionId: 2 }) as WorkspaceDocument;
    const r = await rig(words);
    const was = r.page();
    await r.call("A", "change", { command: "set", id: "caption:1", text: "50 °C" });
    await r.does("B");
    await r.call("A", "change", { command: "set", id: "caption:1", text: "reflux" });
    expect(r.doc.getState().captions![0].text).toBe("reflux");
    expect(r.discard("A")).toBe("dropped");
    expect(r.doc.getState().captions![0].text).toBe("rt");
    expect(r.discard("B")).toBe("dropped");
    expect(r.page()).toBe(was);
  });

  it("a molecule in 3D turned twice and its frame shown, the person's change between: Discard turns it back, and undo and redo turn it with the page", async () => {
    const atoms = [0, 1.5].map((x) => ({ el: "C", x, y: 0, z: 0 }));
    const r = await rig((d) => addMolecules3d(d, [{ atoms, bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 }, conformerSet: true, frames: [[0, 0, 0, 1.6, 0, 0]], energies: [-1, -0.9] }]));
    const seen = () => JSON.stringify([r.store.getState().turns3d[1] ?? null, r.store.getState().frames3d[1] ?? 0]);
    const start = seen();
    await r.call("A", "change", { command: "set", id: "molecule:1", turn: { y: 90 } });
    const once = seen();
    await r.does("person");
    await r.call("A", "change", { command: "set", id: "molecule:1", turn: { x: 90 } });
    await r.call("A", "change", { command: "set", id: "molecule:1", show: 2 });
    const twice = seen();
    expect(new Set([start, once, twice]).size).toBe(3);
    expect(waitingOf(r.talking("A"))).toHaveLength(2);
    expect(r.discard("A")).toBe("dropped");
    expect(seen()).toBe(start);
    r.doc.undo();
    expect(seen()).toBe(twice);
    r.doc.redo();
    expect(seen()).toBe(start);
  });

  it("three and more are counted together, by what each thing is, never a sentence for each", async () => {
    const r = await rig();
    await r.does("A", "B", "A", "B", "A", "B");
    await r.call("A", "put", { what: "arrow" });
    await r.does("B");
    await r.call("A", "put", { what: "words", text: "rt", at: { x: 0, y: -50 } });
    expect(waitingSaid(r.talking("A"))).toBe("Put down words, as one undo step. Waiting from before: Put down 3 structures and an arrow, as 4 undo steps.");
    expect(waitingSaid(r.talking("B"))).toBe(`${PUT} Waiting from before: Put down 3 structures, as 3 undo steps.`);
    expect(r.discard("A")).toBe("dropped");
    expect([r.atoms("A"), r.atoms("B"), r.doc.getState().arrows.length]).toEqual([0, 12, 0]);
  });

  it("a new message of the person's takes what waits as kept, whatever came between, as before", async () => {
    const r = await rig();
    await r.does("A", "B", "A");
    setConnectionMaker(() => scriptedModel([{ text: "There." }]));
    // (the session ended first: the field is off while it is joined)
    closes.splice(0).forEach((close) => close());
    await r.store.getState().sendToConversation(r.ids.A, "Go on.");
    expect(r.doc.getState().conversations![0].said.slice(-1)[0]).toMatchObject({ by: "model", text: "There." });
    expect(waitingOf(r.talking("A"))).toEqual([]);
    expect(r.atoms("A")).toBe(6);
  });
});

describe("what a waiting set deleted, drawn faint", () => {
  it("is drawn on as it was where a newer set comes beside it, and where that one goes: never come anew", () => {
    const gone = (atom: number) => ({ was: {}, atoms: [atom], bonds: [], arrows: [], pluses: [], captions: [], relations: [] }) as unknown as GoneShown["gone"];
    const [first, second] = [gone(1), gone(2)];
    const list = new Map<string, GoneShown>();
    const at = (now: number, t: Partial<Talking>) => {
      goneShown(list, { 1: { running: false, ...t } }, now);
      return [...list.values()].map(({ gone: g, came, key, out }) => ({ atom: g.atoms[0], came, key, out }));
    };
    const [{ key }] = at(0, { changed: "a", gone: first });
    expect(at(5000, { changed: "b", earlier: [{ changed: "a", gone: first }] })).toEqual([{ atom: 1, came: 0, key, out: undefined }]);
    expect(at(6000, { changed: "b", gone: second, earlier: [{ changed: "a", gone: first }] })).toEqual([
      { atom: 1, came: 0, key, out: undefined },
      { atom: 2, came: 6000, key: "1-6000", out: undefined },
    ]);
    expect(at(9000, { changed: "a", gone: first })).toEqual([{ atom: 1, came: 0, key, out: undefined }]);
    expect(at(9500, {})).toEqual([{ atom: 1, came: 0, key, out: 9500 }]);
  });
});
