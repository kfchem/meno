/**
 * The rest of a workflow's editing from a conversation (docs/CONVERSATIONS.md, *To change*): a wire taken away, a step or a set
 * deleted, moved, and a procedure the person saved put down - known answers, each through the page's own path, the scripted model
 * calling the command as a model's reply would, nothing sent anywhere. What each changes, what goes with it, what it answers and what
 * its card says; what is the person's alone refused, the page untouched; Discard giving the page back exactly.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { useReaders } from "../../../../lib/calc/workers";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { setConnectionMaker } from "./connections";
import { NO_ROOM } from "./change";
import { callSaid, refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { callTool, NO_SUCH } from "./tools";
import { scopeOf } from "./turn";
import { outsideTools } from "./outside";

const FRAME = { x0: -10, y0: -10, x1: 90, y1: 40 };
const c = L * Math.cos(Math.PI / 6);

/** Ethanol about (2, 2): atoms 1 to 3, bonds 4 and 5. */
const ethanol = (): Model => ({
  atoms: [
    { id: 1, el: "C", x: 2, y: 2, r: 0.3 },
    { id: 2, el: "C", x: 2 + c, y: 2 + L / 2, r: 0.3 },
    { id: 3, el: "O", x: 2 + 2 * c, y: 2, r: 0.3 },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
  ],
});

/**
 * A page holding ethanol, a set round it (`held`), wired into Meno's filter (`filter`) - its two exits' sets made with it - and a set
 * outside the frame (`far`) wired into the same filter; a conversation over FRAME that may read and propose.
 */
function page() {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: ethanol(), nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  const s = store.getState();
  const held = s.addSet({ x0: 0, y0: 0, x1: 8, y1: 6 });
  const filter = s.addStep("filter", "meno", 20, 6);
  const far = s.addSet({ x0: 300, y0: 0, x1: 308, y1: 6 });
  s.connect({ set: held }, filter);
  s.connect({ set: far }, filter);
  const wire = (from: number) => doc.getState().wires!.find((w) => w.from.set === from)!.id;
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const answers = () => conversation().said.flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer as never }] : []));
  const read = (name: string) => callTool(doc.getState(), scopeOf(conversation()), { tool: "read", args: { id: name } });
  /** One turn: one reply calling `tool` with each of `args`, then words. */
  const turn = async (tool: string, ...args: Record<string, unknown>[]) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: args.map((a) => ({ tool, args: a })) }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
  };
  const talking = () => store.getState().talking[id];
  const exits = () => doc.getState().sets!.filter((b) => b.made?.step === filter).map((b) => b.id);
  return { doc, store, id, held, filter, far, wire, answers, read, turn, talking, exits };
}

/** The page as the person sees it: all but what was said, and the counters of names - never given again. */
const pageOf = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));
const said = (p: ReturnType<typeof page>) => p.answers().map((x) => [x.ok, x.ok ? x.answer : refusalSaid(String(x.answer))]);

/** A procedure the person saved: an empty set into Meno's filter, its conditions written and its match set to any. */
const SCREEN = {
  sets: [{ id: 1, x0: 0, y0: -4, x1: 4, y1: 0 }],
  steps: [{ id: 2, kind: "filter", x: 6, y: 0, by: "meno", options: { conditions: "energy < 5", match: "any" } }],
  wires: [{ id: 3, from: { set: 1 }, to: { step: 2, port: "in" } }],
};
/** One that needs a plugin not added: an optimisation by Tightbind. */
const OPTIMISE = {
  sets: [{ id: 1, x0: 0, y0: -4, x1: 4, y1: 0 }],
  steps: [{ id: 2, kind: "optimise", x: 6, y: 0, by: "tightbind", options: { method: "tb2", solvent: "none", level: "normal" } }],
  wires: [{ id: 3, from: { set: 1 }, to: { step: 2, port: "in" } }],
};
const saveAll = (...ps: { name: string; flow: { sets: unknown[]; steps: unknown[]; wires: unknown[] } }[]) =>
  useAppSettings.setState({ procedures: ps.map((p, k) => ({ id: `p-${k}`, name: p.name, saved: k, flow: p.flow })) });

afterEach(() => {
  setConnectionMaker(() => null);
  useAppSettings.setState({ procedures: [] });
  useReaders.setState({ state: {}, problem: {} });
});

describe("a set a step gives, its step wired on", () => {
  it("is held off the page with what it holds, and never said to be left empty - nor to have lost a row", async () => {
    // (the filter's first exit holds an ethanol, laid out on the page; the conversation wires it on to a second filter)
    const p = page();
    const [kept] = p.exits();
    const next = p.store.getState().addStep("filter", "meno", 60, 6);
    const b = p.doc.getState().sets!.find((x) => x.id === kept)!;
    p.doc.edit("give", (d) => ({
      ...d,
      model: { atoms: [...d.model.atoms, ...ethanol().atoms.map((a) => ({ ...a, id: a.id + 50, x: a.x + b.x0, y: a.y + b.y0 }))], bonds: [...d.model.bonds, ...ethanol().bonds.map((x) => ({ ...x, id: x.id + 50, a: x.a + 50, b: x.b + 50 }))] },
      sets: d.sets!.map((x) => (x.id === kept ? { ...x, members: [{ structure: [51, 52, 53] }] } : x)),
    }));
    p.store.getState().settleFrames(p.doc.getState());
    await p.turn("put", { what: "wire", from: `set:${kept}`, to: `step:${next}` });
    expect(p.answers()).toMatchObject([{ ok: true }]);
    const now = p.doc.getState().sets!.find((x) => x.id === kept)!;
    expect([now.members, now.drawnCollection?.length]).toEqual([[], 1]);
    expect(p.talking().changes).not.toContain("empty");
    expect(p.talking().changes).not.toContain("row");
  });
});

describe("a conversation reads a workflow's wiring", () => {
  it("gives each step's inputs with the wires into them, its exits' sets, and each set's wires out - those from outside the frame not", () => {
    const p = page();
    const [kept, rest] = p.exits();
    expect(p.read(`step:${p.filter}`)).toEqual({
      ok: true,
      value: {
        ref: `step:${p.filter}`,
        kind: "Filter",
        by: "meno",
        options: { conditions: "", match: "all" },
        box: { x0: 20, y0: 3.15, x1: 27.8, y1: 6 },
        inputs: [{ port: "in", name: "In", wires: [{ id: `wire:${p.wire(p.held)}`, from: `set:${p.held}` }] }],
        exits: [
          { exit: "out", name: "Filtered", set: `set:${kept}` },
          { exit: "rest", name: "The rest", set: `set:${rest}` },
        ],
      },
    });
    expect(p.read(`set:${p.held}`)).toEqual({ ok: true, value: { ref: `set:${p.held}`, rows: ["structure:1"], frame: { x0: 1, y0: 0.6, x1: 7.3, y1: 4.29 }, wires: [{ id: `wire:${p.wire(p.held)}`, to: `step:${p.filter}`, port: "in" }] } });
  });
});

describe("a conversation unwires and deletes", () => {
  it("takes a wire away: the set unwired from the step, both left; its card says so; Discard gives it back", async () => {
    const p = page();
    const before = p.doc.getState();
    const w = p.wire(p.held);
    await p.turn("change", { command: "delete", ids: [`wire:${w}`] });
    expect(said(p)).toEqual([[true, { deleted: [`wire:${w}`] }]]);
    expect(p.doc.getState().wires!.map((x) => x.id)).toEqual([p.wire(p.far)]);
    expect(p.doc.getState().sets!.map((b) => b.id)).toEqual(before.sets!.map((b) => b.id));
    expect(p.talking().changes).toBe("Unwired a set from a step, as one undo step.");
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("deletes a step: its wires and its exits' empty sets go with it, named; the set it took from stays - not while a wire into it comes from outside", async () => {
    const p = page();
    const [kept, rest] = p.exits();
    const before = p.doc.getState();
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] });
    expect(said(p)).toEqual([[false, "Something outside the frame is tied to this or drawn with it: nothing was changed. Ask the person to do it, or to bring that into the frame first."]]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
    // (the wire from outside taken away by the person: then the step goes, with what goes with it)
    p.store.getState().keepConversationChanges(p.id);
    p.store.getState().removeWire(p.wire(p.far));
    const into = p.wire(p.held);
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] });
    expect(said(p)[1]).toEqual([true, { deleted: [`step:${p.filter}`], removed: [`set:${kept}`, `set:${rest}`, `wire:${into}`] }]);
    expect(p.doc.getState().steps).toEqual([]);
    expect(p.doc.getState().wires).toEqual([]);
    expect(p.doc.getState().sets!.map((b) => b.id)).toEqual([p.held, p.far]);
    expect(p.talking().changes).toBe("Removed a step and 2 sets, as one undo step.");
  });

  it("deletes a set: its wires go with it, what it holds stays drawn where it was", async () => {
    const p = page();
    const out = p.wire(p.held);
    await p.turn("change", { command: "delete", ids: [`set:${p.held}`] });
    expect(said(p)).toEqual([[true, { deleted: [`set:${p.held}`], removed: [`wire:${out}`] }]]);
    expect(p.doc.getState().sets!.some((b) => b.id === p.held)).toBe(false);
    expect(p.doc.getState().wires!.map((w) => w.from.set)).toEqual([p.far]);
    expect(p.doc.getState().model).toEqual(ethanol());
  });

  it("leaves to the person what is theirs: a running step, a set holding its molecules itself, a wire from outside - the page untouched", async () => {
    const p = page();
    p.doc.edit("running", (d) => ({ ...d, steps: d.steps!.map((t) => ({ ...t, running: { at: 1, input: "", options: {}, jobs: [] } })), sets: d.sets!.map((b) => (b.id === p.held ? { ...b, collection: [{ id: "w", name: "water", atoms: [], bonds: [] }] as never } : b)) }));
    const before = p.doc.getState();
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] }, { command: "delete", ids: [`set:${p.held}`] }, { command: "delete", ids: [`wire:${p.wire(p.far)}`] }, { command: "delete", ids: [`set:${p.far}`] });
    expect(said(p)).toEqual([
      [false, "A step that is running is deleted only on the person's yes: ask them to delete it"],
      [false, "A set that holds its molecules itself is deleted only on the person's yes, as they go with it: ask them to delete it"],
      [false, NO_SUCH],
      [false, NO_SUCH],
    ]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });
});

describe("a conversation's delete of a Repeat going round, between two of its passes", () => {
  const RUNNING = [false, "A step that is running is deleted only on the person's yes: ask them to delete it"];
  /** The page's filter a Repeat that holds another step, going round, no step of either's running just now; its wire from outside the frame gone. */
  const goingRound = () => {
    const p = page();
    p.store.getState().removeWire(p.wire(p.far));
    const inner = p.filter + 1000;
    p.doc.edit("repeat", (d) => ({ ...d, steps: d.steps!.flatMap((t) => [{ ...t, kind: "repeat" as const, holds: [inner] }, { ...t, id: inner }]) }));
    p.store.setState({ repeatPasses: { [p.filter]: { pass: 2, of: 5 } } });
    return { ...p, inner };
  };

  it("is refused as a running step's is, alone or with others named, and so is a step it holds: the page untouched, the person asked nothing", async () => {
    const p = goingRound();
    const before = p.doc.getState();
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] }, { command: "delete", ids: [`set:${p.held}`, `step:${p.filter}`] }, { command: "delete", ids: [`step:${p.inner}`] });
    expect(said(p)).toEqual([RUNNING, RUNNING, RUNNING]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
    expect(p.store.getState().askDelete).toBeNull();
    // (its passes done, it goes as any step does)
    p.store.setState({ repeatPasses: {} });
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] });
    expect([said(p)[3][0], p.doc.getState().steps!.map((t) => t.id)]).toEqual([true, [p.inner]]);
  });
});

describe("a conversation's delete of a step with earlier runs", () => {
  const ranTwice = (keep: boolean) => {
    const p = page();
    const run = { at: 1, ok: true, said: "2 kept", input: "k", took: 1, kind: "filter", ...(keep ? { keep: true } : {}) };
    p.doc.edit("ran", (d) => ({ ...d, steps: d.steps!.map((t) => ({ ...t, ran: { ...run, at: 2, keep: undefined }, runs: [run] })) }) as never);
    return p;
  };

  it("is the person's to do where they keep one of them, as by their own Delete; the page is untouched", async () => {
    const p = ranTwice(true);
    const before = p.doc.getState();
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] });
    expect(said(p)).toEqual([[false, "A step with a run the person keeps is deleted only on their yes, as the run goes with it: ask them to delete it"]]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("is done where they keep none", async () => {
    const p = ranTwice(false);
    // (its wire from what the conversation does not see, away: the person's)
    p.store.getState().removeWire(p.wire(p.far));
    await p.turn("change", { command: "delete", ids: [`step:${p.filter}`] });
    expect(said(p)[0][0]).toBe(true);
    expect(p.doc.getState().steps).toEqual([]);
  });
});

describe("a conversation moves a workflow's parts", () => {
  it("moves a step's card by how far, its wires following it; the set it takes from stays", async () => {
    const p = page();
    const was = p.doc.getState();
    await p.turn("change", { command: "move", ids: [`step:${p.filter}`], by: { x: 10, y: 4 } });
    expect(said(p)).toEqual([[true, { moved: [`step:${p.filter}`], by: { x: 10, y: 4 } }]]);
    expect(p.doc.getState().steps!.map((t) => [t.id, t.x, t.y])).toEqual([[p.filter, 30, 10]]);
    expect(p.doc.getState().wires).toEqual(was.wires);
    expect(p.doc.getState().sets!.find((b) => b.id === p.held)).toEqual(was.sets!.find((b) => b.id === p.held));
    expect(p.talking().changes).toBe("Moved a step, as one undo step.");
  });

  it("moves a set with the structure it holds, once - named with it or not - the structure lit, its frame fitted as the person's drag fits it", async () => {
    // (the person's drag of its tab, let go)
    const q = page();
    const down = q.doc.getState();
    q.store.getState().moveSet(q.held, 3, -2, "drag");
    q.store.getState().settleFrames(down);
    const dragged = q.doc.getState().sets!.find((x) => x.id === q.held)!;
    for (const ids of [["set"], ["set", "structure:1"]]) {
      const p = page();
      await p.turn("change", { command: "move", ids: ids.map((n) => (n === "set" ? `set:${p.held}` : n)), by: { x: 3, y: -2 } });
      expect(p.answers()[0].ok).toBe(true);
      expect(p.doc.getState().model.atoms.map((a) => [a.id, a.x, a.y])).toEqual(ethanol().atoms.map((a) => [a.id, a.x + 3, a.y - 2]));
      expect(p.doc.getState().sets!.find((x) => x.id === p.held)).toEqual(dragged);
      expect(p.talking().lit).toEqual({ atoms: [1, 2, 3], bonds: [4, 5] });
      expect(p.talking().changes).toBe("Moved a structure and a set, as one undo step.");
    }
    // (fitted round the ethanol it holds, measured: from its atoms' place, with the frame's margin)
    expect([dragged.x0, dragged.y0, dragged.x1, dragged.y1].map((v) => Math.round(v * 1000) / 1000)).toEqual([3.995, -1.4, 10.295, 2.287]);
  });

  it("moves the only structure of a set out of it: the answer names the set that is empty now and the step that takes it, the card says so", async () => {
    const p = page();
    await p.turn("change", { command: "move", ids: ["structure:1"], by: { x: 0, y: 15 } });
    expect(p.answers()[0]).toMatchObject({ ok: true, answer: { leftSet: [{ id: "structure:1", set: `set:${p.held}` }], emptied: [{ id: `set:${p.held}`, takenBy: [`step:${p.filter}`] }] } });
    expect(p.doc.getState().wires!.map((w) => w.from.set)).toEqual([p.held, p.far]);
    expect(p.talking().changes).toBe("Moved a structure out of a set and left it empty, though a step runs on it, as one undo step.");
    // (moved back into it: its row again, and the step has it)
    await p.turn("change", { command: "move", ids: ["structure:1"], by: { x: 0, y: -15 } });
    expect(p.answers()[1]).toMatchObject({ ok: true, answer: { joinedSet: [{ id: "structure:1", set: `set:${p.held}` }] } });
    expect(p.answers()[1].answer).not.toHaveProperty("emptied");
  });

  it("moves a Repeat with the steps it holds and the sets they give, each once", async () => {
    const p = page();
    p.doc.edit("repeat", (d) => {
      const n = d.nextWorkflowId!;
      return { ...d, nextWorkflowId: n + 1, steps: [...d.steps!, { id: n, kind: "repeat", by: "meno", x: 16, y: 12, options: {}, holds: [p.filter] }] };
    });
    const repeat = p.doc.getState().steps!.find((t) => t.kind === "repeat")!.id;
    const was = p.doc.getState();
    await p.turn("change", { command: "move", ids: [`step:${repeat}`, `step:${p.filter}`, ...p.exits().map((x) => `set:${x}`)], by: { x: 2, y: 1 } });
    expect(p.answers()[0].ok).toBe(true);
    const now = p.doc.getState();
    for (const t of was.steps!) expect([t.id, now.steps!.find((x) => x.id === t.id)!.x, now.steps!.find((x) => x.id === t.id)!.y]).toEqual([t.id, t.x + 2, t.y + 1]);
    for (const id of p.exits()) {
      const [b0, b1] = [was.sets!.find((b) => b.id === id)!, now.sets!.find((b) => b.id === id)!];
      expect([b1.x0, b1.y0]).toEqual([b0.x0 + 2, b0.y0 + 1]);
    }
  });

  it("never past the frame: refused, saying the room there is - the page untouched", async () => {
    const p = page();
    const before = p.doc.getState();
    await p.turn("change", { command: "move", ids: [`step:${p.filter}`], by: { x: 0, y: 40 } }, { command: "move", ids: [`set:${p.far}`], by: { x: -300, y: 0 } });
    expect(p.answers().map((x) => x.ok)).toEqual([false, false]);
    expect(String(p.answers()[0].answer)).toMatch(/^It would reach outside the frame, or under its card: nothing was moved\. Room in the frame: x from -10 to /);
    expect(refusalSaid(String(p.answers()[1].answer))).toBe(NO_SUCH);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });
});

describe("a conversation puts down a procedure", () => {
  it("puts down the one saved by that name, in any case, where there is room: what is the person's left at its default, the selection as it was", async () => {
    saveAll({ name: "Screen", flow: SCREEN });
    const p = page();
    const was = p.doc.getState();
    const sel = p.store.getState().selFlow;
    await p.turn("put", { what: "procedure", name: "screen" });
    const now = p.doc.getState();
    const [step] = now.steps!.filter((t) => !was.steps!.some((x) => x.id === t.id));
    const sets = now.sets!.filter((b) => !was.sets!.some((x) => x.id === b.id)).map((b) => `set:${b.id}`);
    expect(said(p)).toEqual([[true, { put: "Screen", steps: [{ id: `step:${step.id}`, kind: "Filter" }], sets, leftToPerson: [{ step: `step:${step.id}`, options: ["Conditions"] }] }]]);
    // (its match as saved, its conditions the person's to write: none of its own, so Settings' default)
    expect(step.options).toEqual({ match: "any" });
    expect(sets).toHaveLength(3);
    expect(now.wires!.filter((w) => w.to.step === step.id)).toHaveLength(1);
    expect(p.store.getState().selFlow).toBe(sel);
    // (all of it inside the frame)
    for (const b of now.sets!.filter((x) => sets.includes(`set:${x.id}`))) expect(b.x0 >= FRAME.x0 && b.x1 <= FRAME.x1 && b.y0 >= FRAME.y0 && b.y1 <= FRAME.y1).toBe(true);
    expect(callSaid({ tool: "put", args: { what: "procedure", name: "screen" } })).toBe("Put down a procedure: screen");
  });

  it("refuses one not saved, one of two by a name, and one needing a plugin not added - the page untouched", async () => {
    saveAll({ name: "Screen", flow: SCREEN }, { name: "Twice", flow: SCREEN }, { name: "Twice", flow: SCREEN }, { name: "Optimise", flow: OPTIMISE });
    const p = page();
    const before = p.doc.getState();
    await p.turn("put", { what: "procedure", name: "Sieve" }, { what: "procedure", name: "Twice" }, { what: "procedure", name: "Optimise" });
    expect(p.answers().map((x) => [x.ok, String(x.answer)])).toEqual([
      [false, 'No procedure is saved by that name. Those saved: "Screen", "Twice", "Twice", "Optimise": {"what": "procedure", "name": "Screen"}'],
      [false, "More than one procedure is saved by that name: ask the person which to put down."],
      [false, "It needs Tightbind, not added: ask the person to add it in Settings, Plugins."],
    ]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("refuses where the frame has no room for it", async () => {
    saveAll({ name: "Screen", flow: SCREEN });
    const p = page();
    p.store.getState().updateConversation(p.id, { frame: { x0: -1, y0: -1, x1: 9, y1: 7 } });
    const before = p.doc.getState();
    await p.turn("put", { what: "procedure", name: "Screen" });
    expect(p.answers().map((x) => [x.ok, String(x.answer)])).toEqual([[false, NO_ROOM]]);
    expect(pageOf(p.doc.getState())).toEqual(pageOf(before));
  });

  it("reaches a session outside Meno through the same table: a procedure put, a step, a set or a wire named", () => {
    const { tools } = outsideTools();
    expect(JSON.stringify(tools.find((t) => t.name === "put")!.inputSchema)).toContain('"procedure"');
    expect(tools.find((t) => t.name === "put")!.description).toContain('"procedure": a procedure the person saved');
    expect(JSON.stringify(tools.find((t) => t.name === "change")!.inputSchema)).toContain("wire:14");
  });
});
