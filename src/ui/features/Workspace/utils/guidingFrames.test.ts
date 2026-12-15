import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { guideMove } from "./guiding";
import { frameAlone, stepBox } from "./frameAlone";
import { PAGE_PX } from "./pageScale";
import { CARD_W } from "../workflow/look";
import { cardHighOf } from "../workflow/kinds";
import type { EditorState } from "../store/types";

// A step moved by its card, a Repeat, a set or a conversation moved by its tab, by itself: its own box lines up with what is near as
// a "+" moved by itself does - the edges and middles of all else on the page, and of the other steps, sets and conversations - what
// moves with it left out, and a frame round it too (docs/PRESENTING.md, *Guides*).

const none = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
// (the view at its first zoom: a pixel of the screen a page pixel - the guides take within 6 of them, 0.225 of the page's units)
const world = (cx: number, cy: number) => ({ x: cx * PAGE_PX, y: cy * PAGE_PX });
const HIGH = cardHighOf("filter");

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  // (put on the store alone, after any edit of the document - which puts the store's page back as the document has it)
  const put = (part: Partial<EditorState>) => store.setState(part as EditorState);
  return { store, put, st: () => store.getState() };
}

const step = (id: number, x: number, y: number, more: object = {}) => ({ id, kind: "filter" as const, x, y, ...more });
const set = (id: number, x0: number, y0: number, x1: number, y1: number) => ({ id, x0, y0, x1, y1 });
const conversation = (id: number, x0: number, y0: number, x1: number, y1: number, more: object = {}) => ({ id, x0, y0, x1, y1, rights: {}, said: [], sent: [], ...more });
const carbon = (id: number, x: number, y: number) => ({ id, el: "C", x, y });

describe("a step dragged by its card", () => {
  it("lines up its card's top with a box beside it, and shows it", () => {
    const { store, put } = page();
    store.getState().addShape({ kind: "rect", x0: 0, y0: -6, x1: 4, y1: 0 });
    // (its card's top 0.1 above the box's: within the guides' reach of 0.225)
    put({ steps: [step(1, 10, 0.1)] } as never);
    const g = guideMove(store, world, { x: 0, y: 0 }, { step: 1 });
    const d = g.step(0, 0, none);
    expect(d.x).toBe(0);
    expect(0.1 + d.y).toBeCloseTo(0, 12);
    expect(store.getState().guides?.lines.length).toBeGreaterThan(0);
    g.end();
    expect(store.getState().guides).toBeNull();
  });

  it("lines up with another step's card", () => {
    const { store, put } = page();
    // (one card 20 below the other, its left 0.12 to the right of the first's)
    put({ steps: [step(1, 0, 0), step(2, 0.12, -20)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { step: 2 }).step(0, 0, none);
    expect(0.12 + d.x).toBeCloseTo(0, 12);
    expect(d.y).toBe(0);
  });

  it("goes as the pointer does with the guides held off", () => {
    const { store, put } = page();
    put({ steps: [step(1, 0, 0), step(2, 0.12, -20)] } as never);
    const g = guideMove(store, world, { x: 0, y: 0 }, { step: 2 });
    expect(g.step(0, 0, { ...none, metaKey: true, altKey: true })).toEqual({ x: 0, y: 0 });
    expect(store.getState().guides).toBeNull();
  });

  it("keeps to one way with Shift, the way it has gone most", () => {
    const { store, put } = page();
    put({ steps: [step(1, 0, 0), step(2, 0.12, -20)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { step: 2 }).step(0.05, 3, { ...none, shiftKey: true });
    // (up and down only: across held where it was, though the other card's left is within reach of it)
    expect(d.x).toBe(0);
    expect(d.y).toBe(3);
  });

  it("is its card's box shut", () => {
    expect(stepBox(step(1, 2, 5))).toEqual({ x0: 2, y0: 5 - HIGH, x1: 2 + CARD_W, y1: 5 });
  });
});

describe("a Repeat dragged by its tab", () => {
  it("is its frame with its card, and the steps it holds move with it - not lined up with", () => {
    const { store, put } = page();
    // (its frame 30 across; the step it holds 0.1 in from its frame's right side - and a box far below, 0.15 to the left of its left)
    store.getState().addShape({ kind: "rect", x0: -0.15, y0: -40, x1: 3, y1: -36 });
    put({ steps: [step(1, 0, 0, { kind: "repeat", frame: { w: 30, h: 10 }, holds: [2] }), step(2, 30 - CARD_W - 0.1, -4)] } as never);
    const f = frameAlone(store.getState(), { step: 1 })!;
    expect(f.box).toEqual({ x0: 0, y0: -10, x1: 30, y1: 0 });
    const d = guideMove(store, world, { x: 0, y: 0 }, { step: 1 }).step(0, 0, none);
    // (onto the box's left; the held card's right, 0.1 off its own, not taken - nor would it be, moving with it)
    expect(d.x).toBeCloseTo(-0.15, 12);
    expect(d.y).toBe(0);
  });

  it("a step it holds is not lined up with the frame round it, but with its card", () => {
    const { store, put } = page();
    const x0 = 30 - CARD_W - 0.1;
    put({ steps: [step(1, 0, 0, { kind: "repeat", frame: { w: 30, h: 10 }, holds: [2] }), step(2, x0, -4)] } as never);
    // (its right 0.1 in from the frame's right: not taken)
    expect(guideMove(store, world, { x: 0, y: 0 }, { step: 2 }).step(0, 0, none)).toEqual({ x: 0, y: 0 });
    // (moved to 0.1 right of the Repeat's card's right: its left taken onto it)
    const d = guideMove(store, world, { x: 0, y: 0 }, { step: 2 }).step(CARD_W + 0.1 - x0, 0, none);
    expect(x0 + d.x).toBeCloseTo(CARD_W, 12);
    expect(d.y).toBe(0);
  });
});

describe("a set dragged by its tab", () => {
  it("lines up by its frame, and what it holds - moving with it - is not lined up with", () => {
    const { store, put, st } = page();
    // (an atom it holds, 0.1 in from its frame's left and 0.1 above its middle; a box away to the right, its top 0.15 above the frame's)
    store.getState().addShape({ kind: "rect", x0: 20, y0: -3, x1: 24, y1: 0.15 });
    put({ model: { ...st().model, atoms: [carbon(1, 0.1, -2.4)], bonds: [] }, sets: [set(1, 0, -5, 6, 0)] } as never);
    const f = frameAlone(st(), { set: 1 })!;
    expect(f.box).toEqual({ x0: 0, y0: -5, x1: 6, y1: 0 });
    expect([...f.carried.atoms]).toEqual([1]);
    const d = guideMove(store, world, { x: 0, y: 0 }, { set: 1 }).step(0, 0, none);
    // (its top onto the box's: not across onto the atom, nor its middle onto it)
    expect(d.x).toBe(0);
    expect(d.y).toBeCloseTo(0.15, 12);
  });

  it("lines up with another set's frame", () => {
    const { store, put } = page();
    // (set 2 beside it, its top 0.2 above set 1's)
    put({ sets: [set(1, 0, -5, 6, 0), set(2, 10, -4, 14, 0.2)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { set: 1 }).step(0, 0, none);
    expect(d.x).toBe(0);
    expect(d.y).toBeCloseTo(0.2, 12);
  });

  it("is not lined up with a frame round it", () => {
    const { store, put } = page();
    // (set 2 inside set 1, 0.1 in from its left and its top)
    put({ sets: [set(1, 0, -5, 6, 0), set(2, 0.1, -3, 3, -0.1)] } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }, { set: 2 }).step(0, 0, none)).toEqual({ x: 0, y: 0 });
  });
});

describe("a set drawn nowhere", () => {
  it("is not lined up with - an exit's set for what a step sets aside, holding nothing, which is only its port on the card", () => {
    const { store, put } = page();
    // (a step's card, 0.1 right of the left of the set of what its first step sets aside - or of the set of what it gives)
    const aside = { ...set(2, 20, -5, 31, -3.5), made: { step: 1, exit: "rest" }, members: [] };
    put({ steps: [step(1, 0, 0), step(3, 20.1, -12)], sets: [aside] } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }, { step: 3 }).step(0, 0, none)).toEqual({ x: 0, y: 0 });
    put({ sets: [{ ...aside, made: { step: 1, exit: "out" } }] } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }, { step: 3 }).step(0, 0, none).x).toBeCloseTo(-0.1, 12);
  });
});

describe("a conversation dragged by its tab", () => {
  it("lines up by its frame, with what lies inside it, which stays where it is", () => {
    const { store, put } = page();
    // (a box inside its frame, its left 0.1 right of the frame's)
    store.getState().addShape({ kind: "rect", x0: 0.1, y0: -8, x1: 3, y1: -6 });
    put({ conversations: [conversation(1, 0, -10, 12, 0)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { conversation: 1 }).step(0, 0, none);
    expect(d.x).toBeCloseTo(0.1, 12);
  });

  it("lines up with a step's card", () => {
    const { store, put } = page();
    // (a card to the right, its top 0.2 below the frame's)
    put({ conversations: [conversation(1, 0, -10, 12, 0)], steps: [step(1, 20, -0.2)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { conversation: 1 }).step(0, 0, none);
    expect(d.y).toBeCloseTo(-0.2, 12);
    expect(d.x).toBe(0);
  });

  it("of the whole page has no frame: it goes as the pointer does", () => {
    const { store, put } = page();
    store.getState().addShape({ kind: "rect", x0: 0.1, y0: -8, x1: 3, y1: -6 });
    put({ conversations: [conversation(1, 0, -10, 12, 0, { wholePage: true })] } as never);
    expect(frameAlone(store.getState(), { conversation: 1 })).toBeNull();
    expect(guideMove(store, world, { x: 0, y: 0 }, { conversation: 1 }).step(0.3, 0, none)).toEqual({ x: 0.3, y: 0 });
  });
});
