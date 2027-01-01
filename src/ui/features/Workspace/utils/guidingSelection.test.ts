import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore, type EditorStore } from "../store";
import { guideMove } from "./guiding";
import { framesSelected } from "./frameAlone";
import { dragSelection } from "./dragSelection";
import { arrowMoves } from "./arrowMove";
import { PAGE_PX } from "./pageScale";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { CARD_W } from "../workflow/look";
import { cardHighOf } from "../workflow/kinds";
import type { EditorState } from "../store/types";

// Steps, sets and conversations take part in the guides of every move (docs/PRESENTING.md, *Guides*). The selection's box counts the
// steps, sets and conversations in it, each as it is when dragged by itself, so a mixed selection lines up as a whole; and whatever is
// moved - a structure, a "+", an arrow, a PDF - lines up with the steps' cards and the sets' and conversations' frames near it, all
// but what moves along, a frame it lies inside as it begins to move, and a set drawn nowhere.
// Known answers by hand. Two carbons selected, 1.56 across and 0.9 up from each other, are drawn 0.0375 past their atoms each way; not
// selected, their box is their atoms'. A filter step's card is 7.8 wide and 2.85 high, its place its bottom left.

const none = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
// (the view at its first zoom: a pixel of the screen a page pixel - the guides take within 6 of them, 0.225 of the page's units)
const world = (cx: number, cy: number) => ({ x: cx * PAGE_PX, y: cy * PAGE_PX });
const HIGH = cardHighOf("filter");
const DRAWN = 0.0375;

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  // (put on the store alone, after any edit of the document - which puts the store's page back as the document has it)
  const put = (part: Partial<EditorState>) => store.setState(part as EditorState);
  return { doc, store, put, st: () => store.getState() };
}

const step = (id: number, x: number, y: number, more: object = {}) => ({ id, kind: "filter" as const, x, y, ...more });
const set = (id: number, x0: number, y0: number, x1: number, y1: number, more: object = {}) => ({ id, x0, y0, x1, y1, ...more });
const conversation = (id: number, x0: number, y0: number, x1: number, y1: number, more: object = {}) => ({ id, x0, y0, x1, y1, rights: {}, said: [], sent: [], ...more });
/** Two carbons and their bond, the first at (x, y): ids `id`, `id` + 1 and the bond `id` + 2. */
const ethane = (id: number, x: number, y: number) => ({
  atoms: [
    { id, el: "C", x, y },
    { id: id + 1, el: "C", x: x + 1.56, y: y + 0.9 },
  ],
  bonds: [{ id: id + 2, a: id, b: id + 1, order: 1 }],
});
/** The two carbons of `ethane(id, ...)` selected. */
const selected = (id: number) => ({ sel: { atoms: new Set([id, id + 1]), bonds: new Set([id + 2]) } });
const flow = (f: { steps?: number[]; sets?: number[] }) => ({ selFlow: { steps: new Set(f.steps ?? []), sets: new Set(f.sets ?? []) } });

describe("a selection holding steps, sets and conversations", () => {
  it("is boxed with a step's card: the card's top lines up with a box beside it", () => {
    const { store, put } = page();
    // (a box far to the left, its top at 0; the card's top 0.1 above it; the two carbons, from -2.0375 to -1.0625 up, near no line)
    store.getState().addShape({ kind: "rect", x0: -20, y0: -6, x1: -16, y1: 0 });
    put({ model: ethane(1, 0, -2), steps: [step(9, 3, 0.1)], ...selected(1), ...flow({ steps: [9] }) } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none);
    expect(d.x).toBe(0);
    expect(0.1 + d.y).toBeCloseTo(0, 12);
  });

  it("lines up as a whole: the middle of a structure and a card together on a box's middle", () => {
    const { store, put } = page();
    // (the carbons drawn from x -0.0375; the card from 3 to 10.8: together, their middle across at 5.38125. A box far below, its middle
    //  0.1 to the right of that, its sides far from every side of either)
    const middle = (-DRAWN + 3 + CARD_W) / 2;
    store.getState().addShape({ kind: "rect", x0: middle + 0.1 - 1, y0: -12, x1: middle + 0.1 + 1, y1: -10 });
    put({ model: ethane(1, 0, -2), steps: [step(9, 3, 0.1)], ...selected(1), ...flow({ steps: [9] }) } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none);
    expect(d.x).toBeCloseTo(0.1, 12);
    expect(d.y).toBe(0);
  });

  it("is not lined up with where what it moves was: a card moved 0.1 goes 0.1", () => {
    const { store, put } = page();
    put({ steps: [step(9, 3, 0.1)], ...flow({ steps: [9] }) } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0.1, 0, none)).toEqual({ x: 0.1, y: 0 });
  });

  it("is not lined up with where what it moves was: a card, a set and a conversation moved 0.1 go 0.1", () => {
    const { store, put } = page();
    // (together from -10 to 32 across: the set's left and the conversation's right are the whole's, each 0.1 off where it was)
    put({ steps: [step(9, 3, 0.1)], sets: [set(5, -10, -5, -4, 0)], conversations: [conversation(7, 20, -10, 32, 0)], ...flow({ steps: [9], sets: [5] }), selConversations: new Set([7]) } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0.1, 0, none)).toEqual({ x: 0.1, y: 0 });
  });

  it("is boxed with a set's frame, and what the set holds - moving with it - is not lined up with", () => {
    const { store, put } = page();
    // (an atom it holds - 0.1 in from its frame's left - and a box away to the right, its top 0.15 above the frame's)
    store.getState().addShape({ kind: "rect", x0: 20, y0: -3, x1: 24, y1: 0.15 });
    put({ model: ethane(1, 0.1, -2.4), sets: [set(5, 0, -5, 6, 0, { members: [{ structure: [1, 2] }] })], ...flow({ sets: [5] }) } as never);
    const f = framesSelected(store.getState());
    expect(f.boxes).toEqual([{ x0: 0, y0: -5, x1: 6, y1: 0 }]);
    expect([...f.moving.carried.atoms].sort()).toEqual([1, 2]);
    const d = guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none);
    // (its top onto the box's: not across onto the atom it holds)
    expect(d.x).toBe(0);
    expect(d.y).toBeCloseTo(0.15, 12);
  });

  it("is boxed with a conversation's frame, which leaves what lies inside it to line up with", () => {
    const { store, put } = page();
    // (a box inside its frame, its left 0.1 right of the frame's)
    store.getState().addShape({ kind: "rect", x0: 0.1, y0: -8, x1: 3, y1: -6 });
    put({ conversations: [conversation(7, 0, -10, 12, 0)], selConversations: new Set([7]) } as never);
    expect(framesSelected(store.getState()).boxes).toEqual([{ x0: 0, y0: -10, x1: 12, y1: 0 }]);
    const d = guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none);
    expect(d.x).toBeCloseTo(0.1, 12);
    expect(d.y).toBe(0);
  });

  it("boxes a Repeat by its frame with its card", () => {
    const { store, put } = page();
    put({ steps: [step(9, 0, 0, { kind: "repeat", frame: { w: 30, h: 10 }, holds: [] })], ...flow({ steps: [9] }) } as never);
    expect(framesSelected(store.getState()).boxes).toEqual([{ x0: 0, y0: -10, x1: 30, y1: 0 }]);
  });

  it("has no box for a set drawn nowhere, nor a conversation of the whole page, which stays", () => {
    const { store, put } = page();
    // (an exit's set for what a step sets aside, holding nothing - only its port on the card - and a conversation of the whole page;
    //  a box 0.1 to the left of each's left)
    store.getState().addShape({ kind: "rect", x0: 19.9, y0: -30, x1: 22, y1: -28 });
    const aside = set(5, 20, -5, 31, -3.5, { made: { step: 1, exit: "rest" }, members: [] });
    put({ steps: [step(1, 0, 0)], sets: [aside], conversations: [conversation(7, 20, -12, 40, -8, { wholePage: true })], ...flow({ sets: [5] }), selConversations: new Set([7]) } as never);
    expect(framesSelected(store.getState()).boxes).toEqual([]);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none)).toEqual({ x: 0, y: 0 });
    // (the same set drawn - what a step gives - is boxed, and lines up)
    put({ sets: [{ ...aside, made: { step: 1, exit: "out" } }] } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none).x).toBeCloseTo(-0.1, 12);
  });
});

describe("a structure moved", () => {
  // (the carbons selected, drawn from x 10.1 - 0.1 right of the left of a card or a frame at 10, or of a Repeat's frame's right there -
  //  and from y -5.0375 to -4.0625, far from all their other lines)
  const AT = { x: 10.1 + DRAWN, y: -5 };
  const FRAMES: Record<string, Partial<EditorState>> = {
    "a step's card": { steps: [step(9, 10, 5)] } as never,
    "a set's frame": { sets: [set(5, 10, 0, 16, 6)] } as never,
    "a conversation's frame": { conversations: [conversation(7, 10, 0, 22, 8)] } as never,
    // (its frame from -20 to 10 across, 0 to 9 up; its card from -20 to -12.2)
    "a Repeat's frame": { steps: [step(9, -20, 9, { kind: "repeat", frame: { w: 30, h: 9 }, holds: [] })] } as never,
  };
  it.each(Object.keys(FRAMES))("lines up with %s", (name) => {
    const { store, put } = page();
    put({ model: ethane(1, AT.x, AT.y), ...selected(1), ...FRAMES[name] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none);
    expect(d.x).toBeCloseTo(-0.1, 12);
    expect(d.y).toBe(0);
  });

  // (the carbons inside a frame from 10 to 20 across and -25 to -15 up, drawn to 19.9: 0.1 in from its right, far from its other lines.
  //  A Repeat's card is at its frame's top left: from -10 to -2.2 across, its frame from -10 to 20)
  const IN = { x: 19.9 - 1.56 - DRAWN, y: -20 };
  const ROUND: Record<string, Partial<EditorState>> = {
    "a set's frame": { sets: [set(5, 10, -25, 20, -15)] } as never,
    "a conversation's frame": { conversations: [conversation(7, 10, -25, 20, -15)] } as never,
    "a Repeat's frame": { steps: [step(9, -10, -15, { kind: "repeat", frame: { w: 30, h: 10 }, holds: [] })] } as never,
  };
  it.each(Object.keys(ROUND))("is not lined up with %s round it as it begins to move", (name) => {
    const { store, put } = page();
    put({ model: ethane(1, IN.x, IN.y), ...selected(1), ...ROUND[name] } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none)).toEqual({ x: 0, y: 0 });
    // (the same frame, the carbons just outside it - drawn to 20.1 - lines up)
    put({ model: ethane(1, IN.x + 0.2, IN.y) } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none).x).toBeCloseTo(-0.1, 12);
  });

  it("is not lined up with a set drawn nowhere", () => {
    const { store, put } = page();
    const aside = set(5, 10, 0, 16, 6, { made: { step: 1, exit: "rest" }, members: [] });
    put({ model: ethane(1, AT.x, AT.y), ...selected(1), steps: [step(1, 40, 40)], sets: [aside] } as never);
    expect(guideMove(store, world, { x: 0, y: 0 }).step(0, 0, none)).toEqual({ x: 0, y: 0 });
  });
});

describe("one thing moved by itself", () => {
  it('a "+": its middle onto a step\'s card\'s middle', () => {
    const { store, put } = page();
    // (the card's middle up and down at 5 - 1.425 = 3.575; the "+" 0.1 above it)
    const plus = store.getState().addPlus(5, 3.675);
    put({ steps: [step(9, 10, 5)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { plus }).step(0, 0, none);
    expect(d.x).toBe(0);
    expect(3.675 + d.y).toBeCloseTo(5 - HIGH / 2, 12);
  });

  it("an arrow: its line onto a set's frame's top", () => {
    const { store, put } = page();
    // (an arrow across at 0.1 above the top of a set's frame beside it)
    store.getState().addArrow(0, 6.1, 0, 4);
    const arrow = store.getState().arrows[0].id;
    put({ sets: [set(5, 8, 0, 14, 6)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { arrow }).step(0, 0, none);
    expect(d.x).toBe(0);
    expect(d.y).toBeCloseTo(-0.1, 12);
  });

  it("a PDF: lined up with a conversation's frame", () => {
    const { store, put } = page();
    // (its room 2.5 square about its place; a conversation whose frame's left lies 0.1 left of the room's left, 4 below it)
    const pdf = { id: 26, name: "a.pdf", sha256: "0".repeat(64), pages: [[20, 20]] as const, x: 0, y: 0, page: 0 };
    const r = pdfRoom(pdf as never);
    put({ pdfs: [pdf], conversations: [conversation(7, r.x0 - 0.1, r.y0 - 12, r.x0 + 10, r.y0 - 4)] } as never);
    const d = guideMove(store, world, { x: 0, y: 0 }, { pdf: 26 }).step(0, 0, none);
    expect(d.x).toBeCloseTo(-0.1, 12);
    expect(d.y).toBe(0);
  });
});

// (a window to drag on: pointer events, keys and frames as the page has them - each frame asked for run once the event is heard)
let gone: (() => void) | null = null;
afterEach(() => {
  gone?.();
  gone = null;
});
function withWindow() {
  const w = new EventTarget() as EventTarget & { requestAnimationFrame: (f: () => void) => number; cancelAnimationFrame: (n: number) => void };
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k) => void frames.delete(k);
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => add(type, f, opts(o));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => take(type, f, opts(o));
  (globalThis as { window?: unknown }).window = w;
  gone = () => delete (globalThis as { window?: unknown }).window;
  return (type: string, x: number, y: number) => {
    w.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0, pointerId: 1 }));
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
}

/** A structure and a step's card, selected together; another structure, not selected, below and to the right. */
function mixed(store: EditorStore) {
  const s = store.getState();
  // (the other: its atoms from 30 to 31.56 across and 0 to 0.9 up - its box theirs)
  s.pasteModel(ethane(1, 30, 0) as never);
  s.clearSel();
  // (the card from 20 to 27.8 across, 2.25 to 5.1 up; the carbons selected with it drawn from 2.9625 to 3.9375 up, inside it)
  s.pasteModel(ethane(11, 21, 3) as never);
  const step = s.addStep("filter", "meno", 20, 5.1);
  // (put there: put down, a card goes lower where something is)
  store.getState().moveStep(step, 20, 5.1, "place");
  const atoms = store.getState().model.atoms.filter((a) => a.x < 25).map((a) => a.id);
  store.setState({ sel: { atoms: new Set(atoms), bonds: new Set() }, selFlow: { steps: new Set([step]), sets: new Set() } } as Partial<EditorState>);
  return { step, atoms };
}

describe("a structure and a step's card dragged together", () => {
  it("line up as a whole with another structure - the card's bottom on its top - and one undo puts both back", () => {
    const fire = withWindow();
    const { doc, store, st } = page();
    const { step: id, atoms } = mixed(store);
    const card = () => st().steps.find((s) => s.id === id)!;
    const first = () => st().model.atoms.find((a) => a.id === atoms[0])!;
    const was = { card: { x: card().x, y: card().y }, atom: { x: first().x, y: first().y } };
    expect(was.card).toEqual({ x: 20, y: 5.1 });
    const depth = doc.history().undoDepth;
    let moved: boolean | null = null;
    dragSelection(store, world, { x: 0, y: 0 }, (_ev, m) => (moved = m));
    // (32 pixels down the page: 1.2 - the card's bottom from 2.25 to 1.05, 0.15 above the other's top at 0.9: taken onto it. The
    //  carbons' own bottom comes to 1.7625, 0.86 above it: alone they would not be)
    fire("pointermove", 0, -32);
    fire("pointerup", 0, -32);
    expect(moved).toBe(true);
    expect(card().x).toBe(20);
    expect(card().y - HIGH).toBeCloseTo(0.9, 12);
    expect(first().y - was.atom.y).toBeCloseTo(-1.35, 12);
    expect(first().x).toBe(was.atom.x);
    expect(st().guides).toBeNull();
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect({ x: card().x, y: card().y }).toEqual(was.card);
    expect({ x: first().x, y: first().y }).toEqual(was.atom);
  });

  it("go by the arrow keys a step at a time, lined up with nothing - as before", () => {
    const { store, st } = page();
    const { step: id } = mixed(store);
    // (one press down at the first zoom: 1 pixel, 0.0375 - the card's bottom from 2.25 to 2.2125; again from 1.0875, 0.1875 above the
    //  other's top, to 1.05: within the guides' reach, gone by the step all the same - the card alone put there first)
    const keys = arrowMoves(store, world);
    keys.press("ArrowDown", { x: 0, y: -1 });
    keys.up("ArrowDown");
    expect(st().steps.find((s) => s.id === id)!.y).toBeCloseTo(5.1 - PAGE_PX, 12);
    store.getState().moveStep(id, 20, 0.9 + HIGH + 0.1875, "near");
    keys.press("ArrowDown", { x: 0, y: -1 });
    keys.up("ArrowDown");
    expect(st().steps.find((s) => s.id === id)!.y - HIGH).toBeCloseTo(0.9 + 0.1875 - PAGE_PX, 12);
  });
});
