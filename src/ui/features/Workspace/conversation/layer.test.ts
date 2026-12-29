import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { atomLevels, orderedThings, thingsOrdered, underneath } from "../utils/pageOrder";
import { reachedPast } from "./reach";
import { inScope, type Scope } from "./scope";
import { scriptedModel } from "./scripted";
import { setConnectionMaker } from "./connections";
import { listed } from "./tools";

// A conversation's `layer` (docs/CONVERSATIONS.md, *To delete, move and turn*): what is over what, of the things in its frame alone.
// The page: a filled box over the frame's edge, words and a structure in the frame on it, words outside on it too.

const FRAME = { x0: 0, y0: 0, x1: 60, y1: 40 };
const scope: Scope = { frame: FRAME };

afterEach(() => setConnectionMaker(() => null));

function page() {
  const doc = createWorkspaceDocument();
  doc.reset({
    ...doc.getState(),
    model: { atoms: [{ id: 1, el: "C", x: 10, y: 10, r: 0.3 }, { id: 2, el: "O", x: 11.8, y: 10, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] },
    shapes: [{ id: 4, kind: "rect", x0: -20, y0: 5, x1: 30, y1: 30, fill: "#ffe08a" }, { id: 5, kind: "rect", x0: -20, y0: 5, x1: -10, y1: 10, fill: "#cde" }],
    captions: [{ id: 6, x: 10, y: 20, text: "in" }, { id: 7, x: -15, y: 20, text: "out" }],
    nextId: 100,
  } as unknown as WorkspaceDocument);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  const change = async (...args: object[]) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: args.map((a) => ({ tool: "change", args: { command: "layer", ...a } })) }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
    return doc.getState().conversations!.find((c) => c.id === id)!.said.flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer }] : [])).slice(-args.length);
  };
  /** The page's things from the back, by kind and id. */
  const order = () => thingsOrdered(doc.getState()).sort(underneath).map((t) => `${t.kind} ${t.id}`);
  return { doc, store, change, order };
}

describe("a conversation's things over one another", () => {
  it("puts what it names over the rest, or under it, by any of a structure's atoms - and says so in what it lists", async () => {
    const p = page();
    expect(p.order()).toEqual(["shape 4", "shape 5", "structure 1", "caption 6", "caption 7"]);
    expect(await p.change({ ids: ["atom:2"], to: "front" })).toEqual([{ ok: true, answer: { front: ["structure:1"] } }]);
    expect(p.order()).toEqual(["shape 4", "shape 5", "caption 6", "caption 7", "structure 1"]);
    expect(atomLevels(p.doc.getState().model).get(1)).toBe(1);
    await p.change({ ids: ["caption:6"], to: "back" });
    expect(p.order()).toEqual(["caption 6", "shape 4", "shape 5", "caption 7", "structure 1"]);
    const lines = listed(p.doc.getState(), inScope(p.doc.getState(), scope)).map((l) => l.line);
    expect(lines).toEqual([expect.stringMatching(/ · brought to the front$/), "words: in · sent to the back"]);
  });

  it("puts an orbital over its atom, and one free in the frame over the rest: read as moved, one outside not there", async () => {
    const p = page();
    const lobes = (id: number, where: object) => ({ id, kind: "orbital" as const, ends: [], shape: { form: "p" as const, way: 90 }, ...where });
    p.doc.edit("put orbitals there", (d) => ({ ...d, relations: [lobes(1, { ends: [{ atom: 1 }] }), lobes(2, { at: { x: 40, y: 20 } }), lobes(3, { at: { x: -15, y: 20 } })] }));
    expect(await p.change({ ids: ["relation:1", "relation:2"], to: "front" }, { ids: ["relation:3"], to: "front" })).toMatchObject([{ ok: true, answer: { front: ["relation:1", "relation:2"] } }, { ok: false }]);
    expect(p.order()).toEqual(["shape 4", "shape 5", "orbital 3", "structure 1", "caption 6", "caption 7", "orbital 1", "orbital 2"]);
    const lines = listed(p.doc.getState(), inScope(p.doc.getState(), scope)).filter((l) => l.kind === "orbital");
    expect(lines).toEqual([{ id: "relation:2", kind: "orbital", line: "an orbital: p · on no atom or bond · brought to the front" }]);
  });

  it("refuses what is not in its frame, what is no thing, and what lies where it is asked for", async () => {
    const p = page();
    const before = p.doc.getState().captions;
    const said = await p.change({ ids: ["caption:7"], to: "front" }, { ids: ["bond:3"], to: "front" }, { ids: ["shape:4"], to: "front" });
    expect(said.map((a) => a.ok)).toEqual([false, false, false]);
    // (one outside is not there for it, as for every command: not known by another refusal)
    expect(JSON.stringify(said[0].answer)).toMatch(/There is no such object/);
    expect(p.doc.getState().captions).toBe(before);
    expect(await p.change({ ids: ["structure:1"], to: "front" }, { ids: ["structure:1"], to: "front" })).toMatchObject([{ ok: true }, { ok: false, answer: "Nothing lies over it: nothing was changed" }]);
  });

  it("is taken back in one step with the rest of its turn", async () => {
    const p = page();
    await p.change({ ids: ["caption:6"], to: "back" }, { ids: ["structure:1"], to: "front" });
    p.doc.undo();
    expect(p.order()).toEqual(["shape 4", "shape 5", "structure 1", "caption 6", "caption 7"]);
  });
});

describe("what a change reaches, of what lies over what", () => {
  const over = (from: WorkspaceDocument, more: object) => ({ ...from, ...more }) as WorkspaceDocument;
  it("is not the numbers of others' levels, where they lie over one another as they did", () => {
    const d = page().doc.getState();
    const [words, out] = d.captions!;
    // (closed up, or put apart: the others in the same order)
    const was = over(d, { captions: [words, { ...out, level: 3 }] });
    expect(reachedPast(was, over(was, { captions: [{ ...words, level: 2 }, { ...out, level: 1 }] }), scope)).toBe(false);
    expect(reachedPast(d, over(d, { captions: [{ ...words, level: 1 }, out] }), scope)).toBe(false);
  });

  it("is the order of any two not in the frame: refused", () => {
    const d = page().doc.getState();
    const [words, out] = d.captions!;
    const [a, b] = d.shapes!;
    expect(reachedPast(d, over(d, { captions: [words, { ...out, level: -1 }] }), scope)).toBe(true);
    expect(reachedPast(d, over(d, { shapes: [b, a] }), scope)).toBe(true);
    // (and what is otherwise about them, their level left out of it)
    expect(reachedPast(d, over(d, { captions: [words, { ...out, text: "other" }] }), scope)).toBe(true);
    expect(reachedPast(d, over(d, { shapes: [a, { ...b, fill: "#fff" }] }), scope)).toBe(true);
  });
});

describe("structures that one group's brackets stand round, one of them outside the frame", () => {
  it("are not taken over what is outside it, whichever is listed first", () => {
    const atom = (id: number, x: number) => ({ id, el: "C", x, y: 10, r: 0.3, sgroups: [{ id: 1, type: "GEN" }] });
    const past = (first: number, then: number, mine: number) => {
      const model = { atoms: [atom(1, first), atom(2, first + 1.8), atom(3, then), atom(4, then + 1.8)], bonds: [{ id: 5, a: 1, b: 2, order: 1 }, { id: 6, a: 3, b: 4, order: 1 }] };
      const was = { ...createWorkspaceDocument().getState(), model, captions: [{ id: 7, x: 100, y: 10, text: "out" }] } as unknown as WorkspaceDocument;
      expect(inScope(was, scope).structure).toEqual([mine]);
      return reachedPast(was, orderedThings(was, { atoms: [mine] }, true), scope);
    };
    expect(past(10, 100, 1)).toBe(true);
    expect(past(100, 10, 3)).toBe(true);
  });
});
