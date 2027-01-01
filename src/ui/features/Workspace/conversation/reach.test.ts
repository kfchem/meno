/**
 * What a conversation in a frame changes reaches no further than the frame (conversation/reach; docs/CONVERSATIONS.md, *To delete,
 * move and turn*): a change that would move, stretch or take away anything outside it - words tied to a structure, an arrow drawn to
 * an atom outside, an arrow or "+" a move would carry - is refused, the page left as it was to the byte, in the same words each time;
 * one with nothing outside going along is made as before; a conversation of the whole page makes each of them. And what a change
 * moves, turns or makes ends inside the frame, as a move's own room check holds it: else it is refused likewise, in words of its own.
 */
import "../parts/all";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { setConnectionMaker } from "./connections";
import { useNotices } from "../../../notices";
import { tried, triedNow } from "../../../tried";
import { readHolding } from "./change";
import { readsOf } from "./deleteMoveTurn";
import { inScope, placingFrameOf } from "./scope";
import { leftRoom, reachedPast } from "./reach";
import { partsBounds } from "../workflow/parts";
import { refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { scriptedBackend } from "./scriptedBackend";
import { joinSession, outsideIdle, registerOutside, setOutsideBackend, WAITS } from "./outside";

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

/** The refusal where a change would take what it moves, turns or makes past the frame, word for word. */
const PAST = "That would take something outside the frame: nothing was changed. Ask the person to make the frame larger, or choose a place further inside it.";
/** Where what a conversation moves may go: the frame, its card's room aside - x from -10 to 73.35, y from -10 to 40. */
const ROOM = placingFrameOf(FRAME);
/** For ethanol just inside the frame's left edge: a reaction arrow whose middle lies inside the frame, lying across its edge - carried, and so in reach. */
const ACROSS = { arrows: [{ id: 1, x: -9.8, y: 10.2, angle: 0, length: 0.8 }], nextArrowId: 2 };
/** For ethanol a little further in: a "+", or an arrow, inside the frame beside its first carbon - carried. */
const PLUS_IN = { pluses: [{ id: 1, x: -9.7, y: 10 }], nextPlusId: 2 };
const ARROW_IN = { arrows: [{ id: 1, x: -9.7, y: 10.2, angle: Math.PI / 2, length: 0.8 }], nextArrowId: 2 };
/** Words tied to ethanol's middle carbon, inside the frame by its edge. */
const WORDS_EDGE = { captions: [{ id: 1, x: 11.5, y: -9.3, text: "crude", of: { atom: 2 } }], nextCaptionId: 2 };

/** Whom each change comes from: the page's model in a turn, or a session outside Meno joined to the conversation (conversation/outside) - the same cases, the same words, either way. */
const VIA = ["a model's turn", "a session outside Meno"] as const;
let via: (typeof VIA)[number] = VIA[0];

function page(model: Model, more: Partial<WorkspaceDocument> = {}, wholePage = false) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100, ...more });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, wholePage, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer as unknown }] : []));
  // (through a pair: the page registered in its tab, a code asked for and joined with, each change a call of the session's)
  let pair: { b: ReturnType<typeof scriptedBackend>; pair: number; n: number } | null = null;
  const joined = async () => {
    if (pair) return pair;
    const b = scriptedBackend();
    await setOutsideBackend(b.backend);
    registerOutside("reach", store, doc);
    await joinSession(store, id);
    pair = { b, pair: b.join("reach", id), n: 0 };
    return pair;
  };
  const change = async (args: Record<string, unknown>, tool = "change") => {
    if (via === VIA[1]) {
      const p = await joined();
      const depth = doc.history().undoDepth;
      p.b.call(p.pair, "reach", id, ++p.n, tool, args);
      await outsideIdle();
      const got = answers()[answers().length - 1];
      // (given to the session as the page keeps it, a change made with the word that it waits; a refusal leaving no step in the history)
      const kept = typeof got.answer === "string" ? got.answer : JSON.stringify(got.answer);
      expect(p.b.answers().pop()).toEqual({ pair: p.pair, n: p.n, ok: got.ok, text: got.ok ? `${kept}\n\n${WAITS}` : kept });
      if (!got.ok) expect(doc.history().undoDepth).toBe(depth);
      return got;
    }
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool, args }] }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
    return answers()[answers().length - 1];
  };
  // (the page, all of it but the conversations: to the byte)
  const bytes = () => JSON.stringify({ ...doc.getState(), conversations: undefined });
  return { doc, store, change, bytes };
}

afterEach(async () => {
  setConnectionMaker(() => null);
  await setOutsideBackend(null);
});

/** `args` refused, the page to the byte as it was, the person shown the refusal whole. */
async function refused(p: ReturnType<typeof page>, args: Record<string, unknown>) {
  const was = p.bytes();
  const got = await p.change(args);
  expect(got).toEqual({ ok: false, answer: OUTSIDE });
  expect(refusalSaid(OUTSIDE)).toBe(OUTSIDE);
  expect(p.bytes()).toBe(was);
}

/** `args` refused as taking something past the frame, the page to the byte as it was, the person shown the refusal whole. */
async function pastFrame(p: ReturnType<typeof page>, args: Record<string, unknown>) {
  const was = p.bytes();
  expect(await p.change(args)).toEqual({ ok: false, answer: PAST });
  expect(refusalSaid(PAST)).toBe(PAST);
  expect(p.bytes()).toBe(was);
}

describe.each(VIA)("through %s", (v) => {
  beforeAll(() => {
    via = v;
  });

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

  it("a structure of a slide's step changed, that keeps its step while any of it is there, and the step gone with it", async () => {
    const step = { id: 1, motion: "in" as const, things: [{ structure: 1 }], start: "click" as const, seconds: 0.5 };
    const p = page(ethanolAt(10, 10), { slides: [{ id: 1, x: 12, y: 10, w: 32, h: 18, steps: [step] }], nextSlideId: 2 });
    const named = () => p.doc.getState().slides![0].steps?.map((s) => s.things);
    expect((await p.change({ command: "rewrite", id: "structure:1", smiles: "[CH3:1][CH2:2][O:3]C(C)=O" })).ok).toBe(true);
    expect(named()).toEqual([[{ structure: 1 }]]);
    // (the atom that named it gone: named by one of those left)
    expect((await p.change({ command: "delete", ids: ["atom:1"] })).ok).toBe(true);
    const [[now]] = named() as [[{ structure: number }]];
    expect(p.doc.getState().model.atoms.some((a) => a.id === now.structure)).toBe(true);
    expect((await p.change({ command: "delete", ids: p.doc.getState().model.atoms.map((a) => `atom:${a.id}`) })).ok).toBe(true);
    expect(p.doc.getState().slides).toEqual([{ id: 1, x: 12, y: 10, w: 32, h: 18 }]);
  });

  it("a bond's order set where its structure's words lie outside the frame: they do not move", async () => {
    const p = page(ethanolAt(10, 10), wordsOutside(3));
    expect((await p.change({ command: "set", id: "bond:4", order: "double" })).ok).toBe(true);
    expect(p.doc.getState().captions).toEqual(wordsOutside(3).captions);
  });
});

describe("a conversation in a frame refuses, nothing changed, what would end outside the frame", () => {
  it("a turn over that would take an atom past the frame's edge: a reaction arrow it carries lies across that edge", async () => {
    // (known: about the middle of the atoms and the arrow, its O would go to x = -10.2, the arrow's far end; the frame begins at -10)
    await pastFrame(page(ethanolAt(-9.5, 10), ACROSS), { command: "turn", id: "structure:1", over: "left to right" });
  });

  it("a turn over that would take an atom under the frame's card, as a turn by an angle is refused", async () => {
    const p = page(ethanolAt(ROOM.x1 - 2, 10));
    const was = p.bytes();
    const byAngle = await p.change({ command: "turn", id: "structure:1", angle: 180 });
    expect(byAngle.ok).toBe(false);
    expect(String(byAngle.answer)).toMatch(/^It would reach outside the frame, or under its card: nothing was turned/);
    await pastFrame(p, { command: "turn", id: "structure:1", over: "left to right" });
    expect(p.bytes()).toBe(was);
  });

  it("a move that would carry a \"+\", or a reaction arrow, from inside the frame out of it, its atoms staying inside", async () => {
    await pastFrame(page(ethanolAt(-8.9, 10), PLUS_IN), { command: "move", ids: ["structure:1"], by: { x: -1, y: 0 } });
    await pastFrame(page(ethanolAt(-8.9, 10), ARROW_IN), { command: "move", ids: ["structure:1"], by: { x: -1, y: 0 } });
  });

  it("a move that would carry its words out of the frame, its atoms staying inside", async () => {
    await pastFrame(page(ethanolAt(10, -8), WORDS_EDGE), { command: "move", ids: ["structure:1"], by: { x: 0, y: -1.5 } });
  });
});

describe("a conversation in a frame still makes what ends inside the frame", () => {
  it("a turn over and a move that carry a \"+\" inside the frame", async () => {
    const p = page(ethanolAt(-8.9, 10), PLUS_IN);
    expect((await p.change({ command: "turn", id: "structure:1", over: "left to right" })).ok).toBe(true);
    // (known: turned over about the middle of all it moves, x from -9.7 to -8.9 + 2c: the "+" and the O change places)
    expect(p.doc.getState().pluses[0].x).toBeCloseTo(-8.9 + 2 * c, 9);
    expect(p.doc.getState().model.atoms.find((a) => a.id === 3)!.x).toBeCloseTo(-9.7, 9);
    expect((await p.change({ command: "move", ids: ["structure:1"], by: { x: 1, y: 0 } })).ok).toBe(true);
    expect(p.doc.getState().pluses[0].x).toBeCloseTo(-7.9 + 2 * c, 9);
  });

  it("a step put down: its card, and its exits' sets beside it, all inside the frame", async () => {
    const p = page(ethanolAt(10, 10));
    expect((await p.change({ what: "step", kind: "Energy window", by: "meno" }, "put")).ok).toBe(true);
    const d = p.doc.getState();
    expect(d.steps).toHaveLength(1);
    expect(d.sets!.length).toBeGreaterThan(0);
    const all = partsBounds({ sets: d.sets!, steps: d.steps!, wires: [] })!;
    expect([all.x0 >= ROOM.x0, all.x1 <= ROOM.x1, all.y0 >= ROOM.y0, all.y1 <= ROOM.y1]).toEqual([true, true, true, true]);
  });

  it("a colour set on a structure reaching under the frame's card: what is set where it is stays as it was", async () => {
    const p = page(ethanolAt(ROOM.x1 - 2, 10));
    expect((await p.change({ command: "set", id: "structure:1", colour: "#cc0000" })).ok).toBe(true);
    expect(p.doc.getState().model.atoms.map((a) => a.x)).toEqual(ethanolAt(ROOM.x1 - 2, 10).atoms.map((a) => a.x));
  });
});

describe("a conversation of the whole page", () => {
  it("turns over and moves what would end outside a frame: it holds to none", async () => {
    const p = page(ethanolAt(-9.5, 10), ACROSS, true);
    expect((await p.change({ command: "turn", id: "structure:1", over: "left to right" })).ok).toBe(true);
    expect(p.doc.getState().model.atoms.find((a) => a.id === 3)!.x).toBeCloseTo(-10.2, 9);
    const q = page(ethanolAt(-8.9, 10), PLUS_IN, true);
    expect((await q.change({ command: "move", ids: ["structure:1"], by: { x: -1, y: 0 } })).ok).toBe(true);
    expect(q.doc.getState().pluses[0].x).toBeCloseTo(-10.7, 9);
  });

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
    // (an orbital on no atom: outside the frame, moved or gone; in it, neither)
    const lying = (x: number) => ({ ...d, relations: [{ id: 5, kind: "orbital" as const, ends: [], at: { x, y: 10 }, shape: { form: "p" as const, way: 90 } }] });
    for (const [was, now] of [[lying(200), lying(201)], [lying(200), { ...d, relations: [] }]]) expect(reachedPast(was, now, FRAMED)).toBe(true);
    for (const [was, now] of [[lying(20), lying(21)], [lying(20), { ...d, relations: [] }]]) expect(reachedPast(was, now, FRAMED)).toBe(false);
  });

  it("is not past it for the steps of a slide that go with a thing in the frame taken away; past it, for the slide itself", () => {
    const step = { id: 1, motion: "in" as const, things: [{ structure: 1 }], start: "click" as const, seconds: 0.5 };
    const slide = { id: 1, x: 10, y: 10, w: 32, h: 18 };
    const d = { ...base(), slides: [{ ...slide, steps: [step] }] };
    expect(reachedPast(d, { ...d, slides: [slide] }, FRAMED)).toBe(false);
    expect(reachedPast(d, { ...d, slides: [{ ...slide, w: 24, steps: [step] }] }, FRAMED)).toBe(true);
    expect(reachedPast(d, { ...d, slides: [] }, FRAMED)).toBe(true);
  });

  it("is never past the whole page", () => {
    const d = base();
    expect(reachedPast(d, { ...d, captions: [], relations: [], slides: [] }, { page: true })).toBe(false);
  });
});

describe("leftRoom", () => {
  it("lets a set's frame that lay past the room already be fitted, where no side of it goes further out - never one put or grown past it", () => {
    // (the room from -10 along x; a set's frame from -10.5, only its margin past it)
    const set = { id: 1, name: "Set 1", x0: -10.5, y0: 5, x1: 10, y1: 15, members: [] };
    const d = { ...createWorkspaceDocument().getState(), sets: [set] };
    const fitted = (to: Partial<typeof set>) => leftRoom(d, { ...d, sets: [{ ...set, ...to }] }, FRAMED);
    expect([fitted({ x1: 12 }), fitted({ x0: -10.2 }), fitted({ x0: -5, y1: 14 })]).toEqual([false, false, false]);
    expect([fitted({ x0: -10.6 }), fitted({ x1: ROOM.x1 + 0.1 }), fitted({ y1: 40.1 })]).toEqual([true, true, true]);
    expect(leftRoom({ ...d, sets: [] }, d, FRAMED)).toBe(true);
  });

  const FRAMED = { frame: FRAME };
  const base = (): WorkspaceDocument => ({ ...createWorkspaceDocument().getState(), model: ethanolAt(10, 10) });
  /** A p orbital on no atom, lying rightward. */
  const orbital = (d: WorkspaceDocument, x: number, color?: string) => ({ ...d, relations: [{ id: 5, kind: "orbital" as const, ends: [], at: { x, y: 20 }, ...(color ? { color } : {}), shape: { form: "p" as const, way: 0 } }] });
  const putAtom = (d: WorkspaceDocument, x: number, y: number) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 9, el: "C", x, y, r: 0.3 }] } });

  it("is not past the frame for what is moved or put inside it, or set where it is", () => {
    const d = base();
    expect(leftRoom(d, { ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 1 })) } }, FRAMED)).toBe(false);
    expect(leftRoom(d, { ...putAtom(d, 20, 20), pluses: [{ id: 1, x: 20, y: 25 }], arrows: [{ id: 1, x: 30, y: 20, angle: 0, length: 5 }] }, FRAMED)).toBe(false);
    const out = putAtom(d, 80, 10);
    expect(leftRoom(out, { ...out, model: { ...out.model, atoms: out.model.atoms.map((a) => (a.id === 9 ? { ...a, el: "N" } : a)) } }, FRAMED)).toBe(false);
    expect(leftRoom(orbital(d, 20), orbital(d, 21), FRAMED)).toBe(false);
    expect(leftRoom(orbital(d, 200), orbital(d, 200, "#317689"), FRAMED)).toBe(false);
  });

  it("is past it for an atom, a bond, a \"+\", an arrow, words, a text's sheet or a set put even partly outside it, or under its card", () => {
    const d = base();
    expect(leftRoom(d, putAtom(d, ROOM.x1 + 1, 10), FRAMED)).toBe(true);
    // (an orbital on no atom, put or moved with a lobe past the edge)
    expect(leftRoom(d, orbital(d, ROOM.x1 - 0.2), FRAMED)).toBe(true);
    expect(leftRoom(orbital(d, 20), orbital(d, ROOM.x1 - 0.2), FRAMED)).toBe(true);
    const out = putAtom(d, 80, 10);
    expect(leftRoom(out, { ...out, model: { ...out.model, bonds: [...out.model.bonds, { id: 10, a: 3, b: 9, order: 1 }] } }, FRAMED)).toBe(true);
    expect(leftRoom(d, { ...d, pluses: [{ id: 1, x: -11, y: 20 }] }, FRAMED)).toBe(true);
    expect(leftRoom(d, { ...d, arrows: [{ id: 1, x: -9.8, y: 20, angle: 0, length: 0.8 }] }, FRAMED)).toBe(true);
    expect(leftRoom(d, { ...d, captions: [{ id: 1, x: -9.9, y: 20, text: "crude" }] }, FRAMED)).toBe(true);
    expect(leftRoom(d, { ...d, texts: [{ id: 1, name: "Notes", text: "Notes", at: { x: ROOM.x1 - 0.5, y: 20 } }] }, FRAMED)).toBe(true);
    expect(leftRoom(d, { ...d, sets: [{ id: 1, x0: 0, y0: 38, x1: 8, y1: 41 }] }, FRAMED)).toBe(true);
  });

  it("is never past the whole page", () => {
    const d = base();
    expect(leftRoom(d, { ...putAtom(d, 500, 500), pluses: [{ id: 1, x: -500, y: 0 }] }, { page: true })).toBe(false);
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
