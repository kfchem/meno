/**
 * What a conversation in a frame changes reaches no further than the frame (conversation/reach; docs/CONVERSATIONS.md, *To delete,
 * move and turn*): a change that would move, stretch or take away anything outside it - words tied to a structure, an arrow drawn to
 * an atom outside, an arrow or "+" a move would carry - is refused, the page left as it was to the byte, in the same words each time;
 * one with nothing outside going along is made as before; a conversation of the whole page makes each of them.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { setConnectionMaker } from "./connections";
import { useNotices } from "../../../notices";
import { tried, triedNow } from "../../../tried";
import { readHolding } from "./change";
import { readsOf } from "./deleteMoveTurn";
import { inScope } from "./scope";
import { reachedPast } from "./reach";
import { refusalSaid } from "./said";
import { scriptedModel } from "./scripted";

/** The refusal, word for word: the person reads it whole on the card, as the model is given it. */
const OUTSIDE = "Something outside the frame is tied to this or drawn with it: nothing was changed. Ask the person to do it, or to bring that into the frame first.";

const FRAME = { x0: -10, y0: -10, x1: 90, y1: 40 };
const c = L * Math.cos(Math.PI / 6);
/** Ethanol, zigzag, its first C at (x, y): C 1, C 2, O 3; bonds 4 (C-C) and 5 (C-O) - structure:1. */
const ethanolAt = (x: number, y: number): Model => ({
  atoms: [
    { id: 1, el: "C", x, y, r: 0.3 },
    { id: 2, el: "C", x: x + c, y: y + L / 2, r: 0.3 },
    { id: 3, el: "O", x: x + 2 * c, y, r: 0.3 },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
  ],
});
/** Ethanol in the frame and a carbon far outside it, at x = 120: atom 50. */
const withOutsideAtom = (): Model => {
  const m = ethanolAt(10, 10);
  return { atoms: [...m.atoms, { id: 50, el: "C", x: 120, y: 10, r: 0.3 }], bonds: m.bonds };
};
/** An arrow between ethanol's O and the carbon outside. */
const LINK_OUT = { relations: [{ id: 1, kind: "link" as const, ends: [{ atom: 3 }, { atom: 50 }] }], nextRelationId: 2 };
/** Words tied to one of ethanol's atoms, above the frame. */
const wordsOutside = (atom: number) => ({ captions: [{ id: 1, x: 12, y: -20, text: "crude", of: { atom } }], nextCaptionId: 2 });
/** For ethanol just inside the frame's left edge: an arrow, and a "+", just outside it, within half a bond - what a move carries. */
const ARROW = { arrows: [{ id: 1, x: -10.3, y: 10.45, angle: Math.PI / 2, length: 0.8 }], nextArrowId: 2 };
const PLUS = { pluses: [{ id: 1, x: -10.3, y: 10.2 }], nextPlusId: 2 };

function page(model: Model, more: Partial<WorkspaceDocument> = {}, wholePage = false) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100, ...more });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, wholePage, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer as unknown }] : []));
  const change = async (args: Record<string, unknown>) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args }] }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
    return answers()[answers().length - 1];
  };
  // (the page, all of it but the conversations: to the byte)
  const bytes = () => JSON.stringify({ ...doc.getState(), conversations: undefined });
  return { doc, store, change, bytes };
}

afterEach(() => setConnectionMaker(() => null));

/** `args` refused, the page to the byte as it was, the person shown the refusal whole. */
async function refused(p: ReturnType<typeof page>, args: Record<string, unknown>) {
  const was = p.bytes();
  const got = await p.change(args);
  expect(got).toEqual({ ok: false, answer: OUTSIDE });
  expect(refusalSaid(OUTSIDE)).toBe(OUTSIDE);
  expect(p.bytes()).toBe(was);
}

describe("a conversation in a frame refuses, nothing changed,", () => {
  it("a move of a structure whose words lie outside the frame", async () => {
    await refused(page(ethanolAt(10, 10), wordsOutside(2)), { command: "move", ids: ["structure:1"], by: { x: 5, y: -2 } });
  });

  it("a move that would bring words tied to it in from outside the frame", async () => {
    // (the words just above the frame, its structure moved down: they would follow it in - and be read, edited, as never before)
    await refused(page(ethanolAt(10, 10), { captions: [{ id: 1, x: 12, y: -11, text: "crude", of: { atom: 2 } }], nextCaptionId: 2 }), {
      command: "move",
      ids: ["structure:1"],
      by: { x: 0, y: 4 },
    });
  });

  it("a move of a structure with an arrow drawn to an atom outside the frame: the arrow never stretched", async () => {
    await refused(page(withOutsideAtom(), LINK_OUT), { command: "move", ids: ["structure:1"], by: { x: 5, y: -2 } });
  });

  it("a move that would carry an arrow, or a \"+\", from outside the frame", async () => {
    await refused(page(ethanolAt(-9.5, 10), ARROW), { command: "move", ids: ["structure:1"], by: { x: 5, y: 0 } });
    await refused(page(ethanolAt(-9.5, 10), PLUS), { command: "move", ids: ["structure:1"], by: { x: 5, y: 0 } });
  });

  it("a turn, by an angle and over, of a structure whose words lie outside the frame", async () => {
    await refused(page(ethanolAt(10, 10), wordsOutside(2)), { command: "turn", id: "structure:1", angle: 90 });
    await refused(page(ethanolAt(10, 10), wordsOutside(2)), { command: "turn", id: "structure:1", over: "top to bottom" });
  });

  it("a turn, by an angle and over, of a structure with an arrow drawn to an atom outside the frame", async () => {
    await refused(page(withOutsideAtom(), LINK_OUT), { command: "turn", id: "structure:1", angle: 90 });
    await refused(page(withOutsideAtom(), LINK_OUT), { command: "turn", id: "structure:1", over: "top to bottom" });
  });

  it("a turn, by an angle and over, that would carry an arrow, or a \"+\", from outside the frame", async () => {
    await refused(page(ethanolAt(-9.5, 10), ARROW), { command: "turn", id: "structure:1", angle: 180 });
    await refused(page(ethanolAt(-9.5, 10), ARROW), { command: "turn", id: "structure:1", over: "left to right" });
    await refused(page(ethanolAt(-9.5, 10), PLUS), { command: "turn", id: "structure:1", angle: 180 });
  });

  it("a delete of an atom with an arrow drawn from it to an atom outside the frame", async () => {
    await refused(page(withOutsideAtom(), LINK_OUT), { command: "delete", ids: ["atom:3"] });
  });

  it("a delete of an atom, or a structure, whose words lie outside the frame", async () => {
    await refused(page(ethanolAt(10, 10), wordsOutside(3)), { command: "delete", ids: ["atom:3"] });
    await refused(page(ethanolAt(10, 10), wordsOutside(3)), { command: "delete", ids: ["structure:1"] });
  });

  it("a label set where the words tied to its structure lie outside the frame, and would move", async () => {
    await refused(page(ethanolAt(10, 10), wordsOutside(3)), { command: "set", id: "atom:1", label: "NMe2" });
  });

  it("a rewrite that leaves out an atom an arrow is drawn to from outside the frame", async () => {
    await refused(page(withOutsideAtom(), LINK_OUT), { command: "rewrite", id: "structure:1", smiles: "[CH3:1][CH3:2]" });
  });
});

describe("a conversation in a frame still makes", () => {
  it("a move whose words lie inside the frame: they go with it", async () => {
    const p = page(ethanolAt(10, 10), { captions: [{ id: 1, x: 12, y: 20, text: "crude", of: { atom: 2 } }], nextCaptionId: 2 });
    expect((await p.change({ command: "move", ids: ["structure:1"], by: { x: 5, y: 0 } })).ok).toBe(true);
    expect(p.doc.getState().model.atoms.find((a) => a.id === 1)!.x).toBeCloseTo(15, 9);
    expect(p.doc.getState().captions![0].x).toBeCloseTo(17, 9);
  });

  it("a delete of an atom an arrow inside the frame is drawn to: the arrow goes with it, as for the person", async () => {
    const m = ethanolAt(10, 10);
    const p = page({ atoms: [...m.atoms, { id: 50, el: "C", x: 40, y: 10, r: 0.3 }], bonds: m.bonds }, LINK_OUT);
    expect((await p.change({ command: "delete", ids: ["atom:3"] })).ok).toBe(true);
    expect(p.doc.getState().relations ?? []).toEqual([]);
  });

  it("a change with things outside the frame that nothing ties to it: they stay as they were", async () => {
    const m = withOutsideAtom();
    const p = page(m, { ...wordsOutside(50), arrows: [{ id: 1, x: 120, y: 30, angle: 0, length: 5 }], nextArrowId: 2 });
    const outside = () => JSON.stringify([p.doc.getState().captions, p.doc.getState().arrows, p.doc.getState().model.atoms.find((a) => a.id === 50)]);
    const was = outside();
    expect((await p.change({ command: "move", ids: ["structure:1"], by: { x: 5, y: 0 } })).ok).toBe(true);
    expect((await p.change({ command: "turn", id: "structure:1", angle: 90 })).ok).toBe(true);
    expect((await p.change({ command: "set", id: "bond:4", order: "double" })).ok).toBe(true);
    expect((await p.change({ command: "delete", ids: ["atom:3"] })).ok).toBe(true);
    expect(outside()).toBe(was);
  });

  it("a bond's order set where its structure's words lie outside the frame: they do not move", async () => {
    const p = page(ethanolAt(10, 10), wordsOutside(3));
    expect((await p.change({ command: "set", id: "bond:4", order: "double" })).ok).toBe(true);
    expect(p.doc.getState().captions).toEqual(wordsOutside(3).captions);
  });
});

describe("a conversation of the whole page", () => {
  it("moves, turns and deletes what goes with what it names, as the person's own move, turn and delete do", async () => {
    const p = page(ethanolAt(10, 10), wordsOutside(2), true);
    expect((await p.change({ command: "move", ids: ["structure:1"], by: { x: 5, y: -2 } })).ok).toBe(true);
    expect(p.doc.getState().captions![0]).toMatchObject({ x: 17, y: -22 });
    const q = page(withOutsideAtom(), LINK_OUT, true);
    expect((await q.change({ command: "turn", id: "structure:1", angle: 90 })).ok).toBe(true);
    expect((await q.change({ command: "delete", ids: ["atom:3"] })).ok).toBe(true);
    expect(q.doc.getState().relations ?? []).toEqual([]);
  });
});

describe("reachedPast", () => {
  const FRAMED = { frame: FRAME };
  const base = (): WorkspaceDocument => ({ ...createWorkspaceDocument().getState(), model: withOutsideAtom(), ...wordsOutside(1), ...LINK_OUT });

  it("is not past the frame for what lies in it, a counter of ids, or the conversations", () => {
    const d = base();
    const atoms = d.model.atoms.map((a) => (a.id === 2 ? { ...a, x: a.x + 1 } : a));
    expect(reachedPast(d, { ...d, model: { ...d.model, atoms } }, FRAMED)).toBe(false);
    expect(reachedPast(d, { ...d, nextId: 999, conversations: [] }, FRAMED)).toBe(false);
  });

  it("is past it for an atom outside moved, words outside moved, an arrow drawn to an atom outside stretched or gone, and what no conversation reaches", () => {
    const d = base();
    const moved = (id: number) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === id ? { ...a, y: a.y + 1 } : a)) } });
    expect(reachedPast(d, moved(50), FRAMED)).toBe(true);
    expect(reachedPast(d, moved(3), FRAMED)).toBe(true);
    expect(reachedPast(d, { ...d, captions: [{ ...d.captions![0], x: 13 }] }, FRAMED)).toBe(true);
    expect(reachedPast(d, { ...d, relations: [] }, FRAMED)).toBe(true);
    expect(reachedPast(d, { ...d, slides: [] }, FRAMED)).toBe(true);
  });

  it("is never past the whole page", () => {
    const d = base();
    expect(reachedPast(d, { ...d, captions: [], relations: [], slides: [] }, { page: true })).toBe(false);
  });
});

describe("a change tried on a copy of the page", () => {
  /** Words tied to ethanol's middle carbon, just below the frame: what a label written on that carbon moves on with its structure's box. */
  const WORDS_BELOW = { captions: [{ id: 1, x: 12, y: 45, text: "crude", of: { atom: 2 } }], nextCaptionId: 2 };
  /** The same words, inside the frame. */
  const WORDS_IN = { captions: [{ id: 1, x: 12, y: 20, text: "crude", of: { atom: 2 } }], nextCaptionId: 2 };
  /** CH3 written on a carbon whose bonds leave it two H's: drawn CH2, and a notice says so. */
  const CH3 = { command: "set", id: "atom:2", label: "CH3" };
  const shown = () => useNotices.getState().notices.map((n) => n.id);

  /**
   * What a trial could reach outside its copy, watched while it runs (`triedNow`): a timer, a request, the console - and,
   * once it is let go of, a listener left on the copy it was made on. A window or a document it could hear from is none here: the
   * tests run with neither, so that one added would fail the change.
   */
  function watched(p: ReturnType<typeof page>) {
    const during: string[] = [];
    const g = globalThis as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const name of ["setTimeout", "setInterval", "queueMicrotask", "fetch"]) {
      const was = g[name].bind(globalThis);
      vi.spyOn(g, name).mockImplementation((...a: unknown[]) => {
        if (triedNow()) during.push(name);
        return was(...a);
      });
    }
    const out = console as unknown as Record<string, (...a: unknown[]) => void>;
    for (const name of ["log", "info", "warn", "error", "debug"]) {
      const was = out[name].bind(console);
      vi.spyOn(out, name).mockImplementation((...a: unknown[]) => {
        if (triedNow()) during.push(`console.${name}`);
        was(...a);
      });
    }
    const copies = { made: 0, listening: 0 };
    const fork = p.doc.fork.bind(p.doc);
    vi.spyOn(p.doc, "fork").mockImplementation(() => {
      const copy = fork();
      copies.made++;
      const subscribe = copy.subscribe.bind(copy);
      copy.subscribe = (l) => {
        copies.listening++;
        const off = subscribe(l);
        return () => {
          copies.listening--;
          off();
        };
      };
      return copy;
    });
    return { during, copies };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    for (const id of shown()) useNotices.getState().dismiss(id);
  });

  it("refused, shows no notice, leaves the history, the saved state and the selection as they were", async () => {
    expect(typeof window).toBe("undefined");
    expect(typeof document).toBe("undefined");
    const p = page(ethanolAt(10, 10), WORDS_BELOW);
    const history = p.doc.history();
    const sel = p.store.getState().sel;
    await refused(p, CH3);
    expect(shown()).toEqual([]);
    expect(p.doc.history()).toEqual(history);
    expect(p.store.getState().sel).toBe(sel);
  });

  it("made, its notice is shown once, by the making, and it is one step to undo", async () => {
    const p = page(ethanolAt(10, 10), WORDS_IN);
    const history = p.doc.history();
    expect((await p.change(CH3)).ok).toBe(true);
    expect(shown()).toEqual(["carbon-written-hydrogens"]);
    expect(p.doc.history().undoDepth).toBe(history.undoDepth + 1);
  });

  it("made or refused, sets no timer, asks nothing of the network, writes nothing to the console, and leaves no listener on its copy", async () => {
    const tried = [
      [page(ethanolAt(10, 10), WORDS_BELOW), CH3],
      [page(ethanolAt(10, 10), WORDS_IN), CH3],
      [page(ethanolAt(10, 10), wordsOutside(2)), { command: "move", ids: ["structure:1"], by: { x: 5, y: -2 } }],
      [page(ethanolAt(10, 10), WORDS_IN), { command: "move", ids: ["structure:1"], by: { x: 5, y: 0 } }],
      [page(withOutsideAtom(), LINK_OUT), { command: "delete", ids: ["atom:3"] }],
      [page(ethanolAt(10, 10)), { command: "turn", id: "structure:1", over: "left to right" }],
      [page(withOutsideAtom(), LINK_OUT), { command: "rewrite", id: "structure:1", smiles: "[CH3:1][CH3:2]" }],
    ] as const;
    const oks: boolean[] = [];
    for (const [p, args] of tried) {
      const w = watched(p);
      oks.push((await p.change(args)).ok);
      expect(w.during).toEqual([]);
      expect(w.copies).toEqual({ made: 1, listening: 0 });
      vi.restoreAllMocks();
    }
    expect(oks).toEqual([false, true, false, true, false, true, false]);
  });

  it("only tried, works out nothing of its answer: the structure it changed is read as nothing, and read again once made", () => {
    const d: WorkspaceDocument = { ...createWorkspaceDocument().getState(), model: ethanolAt(10, 10) };
    const s = inScope(d, { frame: FRAME });
    expect(tried(() => readsOf(d, s, [1, 2, 3]))).toEqual({ atoms: [], bonds: [], relations: [] });
    expect(tried(() => readHolding(d, { frame: FRAME }, 1))).toBeNull();
    expect((readsOf(d, s, [1, 2, 3])?.atoms ?? []).map((a) => a.ref)).toEqual(["atom:1", "atom:2", "atom:3"]);
    expect(readHolding(d, { frame: FRAME }, 1)!.ref).toBe("structure:1");
  });
});
