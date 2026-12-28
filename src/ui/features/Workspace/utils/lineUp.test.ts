import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { movedByKeys } from "../components/buttonHeld";
import { addConversation } from "../conversation/ops";
import { selectionMoving } from "./dragSelection";
import { guideMove, movedBox, noneSelected } from "./guiding";
import { LEAST_GAP, LINE_UP_WAYS, linedUp, lineUpOf, thingsSelected, type Lined, type LineUpWay } from "./lineUp";
import { LINE_UP_MS, lineUp, liningUp } from "./lineUpMove";
import { PAGE_PX } from "./pageScale";

// Things on the page lined up with each other (docs/EDITOR-2D.md, *Lining up*): what goes by its edges and middles, what gaps are
// between, what counts as one thing, and the way there - all of it on one clock, one undo step.
// Known answers by hand. A 0 to 10 across, B 30 to 34, C 50 to 70: Left puts all three at 0; Right their right sides at 70; Centres their
// middles at 35; equal gaps are (70 - 34) / 2 = 18, B then from 28 to 32. The page's y is up.

const row = (...spans: [number, number][]): Lined[] => spans.map(([x0, x1]) => ({ box: { x0, y0: 0, x1, y1: 1 }, room: { x0, y0: 0, x1, y1: 1 } }));
const upright = (...spans: [number, number][]): Lined[] => spans.map(([y0, y1]) => ({ box: { x0: 0, y0, x1: 1, y1 }, room: { x0: 0, y0, x1: 1, y1 } }));
const ABC: [number, number][] = [[0, 10], [30, 34], [50, 70]];
const xs = (things: Lined[], way: LineUpWay) => linedUp(things, way).map((d) => d.x);
const ys = (things: Lined[], way: LineUpWay) => linedUp(things, way).map((d) => d.y);

describe("how far each goes", () => {
  it("is to the outermost edge, which stays, or to the middle of all", () => {
    expect(xs(row(...ABC), "left")).toEqual([0, -30, -50]);
    expect(xs(row(...ABC), "right")).toEqual([60, 36, 0]);
    expect(xs(row(...ABC), "centre")).toEqual([30, 3, -25]);
    expect(ys(upright(...ABC), "bottom")).toEqual([0, -30, -50]);
    expect(ys(upright(...ABC), "top")).toEqual([60, 36, 0]);
    expect(ys(upright(...ABC), "middle")).toEqual([30, 3, -25]);
  });

  it("is one way only", () => {
    for (const way of ["left", "centre", "right", "across"] as const) expect(ys(row(...ABC), way)).toEqual([0, 0, 0]);
    for (const way of ["top", "middle", "bottom", "down"] as const) expect(xs(upright(...ABC), way)).toEqual([0, 0, 0]);
  });

  it("makes equal gaps between the two ends, which stay", () => {
    expect(xs(row(...ABC), "across")).toEqual([0, -2, 0]);
    expect(ys(upright(...ABC), "down")).toEqual([0, -2, 0]);
    // (whichever was selected or drawn first)
    expect(xs(row([50, 70], [30, 34], [0, 10]), "across")).toEqual([0, -2, 0]);
  });

  it("moves none of fewer than three for gaps", () => {
    expect(xs(row([0, 10], [5, 15]), "across")).toEqual([0, 0]);
    expect(xs(row([0, 10]), "across")).toEqual([0]);
  });

  it("keeps the order things stand in, by their middles", () => {
    // (0-10, 20-22, 12-40: middles 5, 21, 26; 40 across, 40 filled: no gap; the third from 12)
    expect(xs(row([0, 10], [20, 22], [12, 40]), "across")).toEqual([0, -10, 0]);
  });

  it("gives them a bond's length each, about the same middle, where they have no room for equal gaps", () => {
    // (three of 10, from 0 to 14: 30 and two gaps, about 7)
    const to = xs(row([0, 10], [2, 12], [4, 14]), "across");
    const from = 7 - (30 + 2 * LEAST_GAP) / 2;
    expect(to[0]).toBeCloseTo(from, 12);
    expect(2 + to[1]).toBeCloseTo(from + 10 + LEAST_GAP, 12);
    expect(4 + to[2]).toBeCloseTo(from + 2 * (10 + LEAST_GAP), 12);
  });

  it("counts a thing's words in the gaps, not in its edges and middle", () => {
    // (B's words reach from 26 to 38: filled 10 + 12 + 20, gaps 14: B's words from 24, B from 28)
    const things = row(...ABC);
    things[1] = { box: things[1].box, room: { ...things[1].room, x0: 26, x1: 38 } };
    expect(xs(things, "across")).toEqual([0, -2, 0]);
    things[1] = { box: things[1].box, room: { ...things[1].room, x0: 30, x1: 42 } };
    expect(xs(things, "across")).toEqual([0, -6, 0]);
    expect(xs(things, "centre")).toEqual([30, 3, -25]);
  });

  it("goes to the edges and the middle of what they all lie on", () => {
    const on = { x0: -10, y0: -10, x1: 110, y1: 10 };
    expect(linedUp(row(...ABC), "left", on).map((d) => d.x)).toEqual([-10, -40, -60]);
    expect(linedUp(row([0, 10]), "centre", on)).toEqual([{ x: 45, y: 0 }]);
    expect(linedUp(row(...ABC), "across", on).map((d) => d.x)).toEqual([0, -2, 0]);
  });
});

const atom = (id: number, x: number, y: number, el = "C") => ({ id, el, x, y });
/** Two carbons and their bond, the first at (x, y), 1.56 across and 0.9 up: ids `id`, `id` + 1 and the bond `id` + 2. */
const ethane = (id: number, x: number, y: number) => ({ atoms: [atom(id, x, y), atom(id + 1, x + 1.56, y + 0.9)], bonds: [{ id: id + 2, a: id, b: id + 1, order: 1 }] });
const drawn = (...parts: ReturnType<typeof ethane>[]) => ({ atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) });
const chosen = (...firsts: number[]) => ({ sel: { atoms: new Set(firsts.flatMap((n) => [n, n + 1])), bonds: new Set(firsts.map((n) => n + 2)) } });
const picture = (id: number, x: number, y: number, w: number, h: number) => ({ id, name: "p.png", sha256: "b".repeat(64), media: "image/png", px: [64, 48], x, y, w, h });
const box = (id: number, x0: number, y0: number, x1: number, y1: number) => ({ id, kind: "rect", x0, y0, x1, y1 });
const line = (id: number, x0: number, y0: number, x1: number, y1: number) => ({ id, kind: "line", x0, y0, x1, y1 });
const words = (id: number, x: number, y: number, more: object = {}) => ({ id, x, y, text: "abc", ...more });
const water = (id: number, x: number, y: number, more: object = {}) => ({
  id,
  at: { x, y },
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.96, y: 0, z: 0 },
    { el: "H", x: -0.24, y: 0.93, z: 0 },
  ],
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
  ...more,
});
const set = (id: number, x0: number, y0: number, x1: number, y1: number, more: object = {}) => ({ id, x0, y0, x1, y1, ...more });
const step = (id: number, x: number, y: number, more: object = {}) => ({ id, kind: "filter", x, y, ...more });

function page(parts: object, selected: object) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), nextId: 900, ...parts } as never);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.setState(selected as Partial<EditorState>);
  const st = () => store.getState();
  const style = () => styleOf(st().docStyle);
  /** The box one thing alone selected has. */
  const boxOf = (part: object) => movedBox({ ...noneSelected(st()), arrows: [], pluses: [], captions: [], selFlow: { sets: new Set(), steps: new Set() }, ...part } as EditorState, style())!;
  return { doc, store, st, boxOf, things: () => thingsSelected(st(), style()), plan: () => lineUpOf(st(), style()) };
}

describe("what is one thing", () => {
  it("is each structure, each picture, each molecule in 3D, each shape: any kinds together", () => {
    const p = page(
      { model: drawn(ethane(1, 0, 0), ethane(11, 20, 5)), pictures: [picture(30, 40, 0, 8, 6)], molecules3d: [water(40, 60, 0)], shapes: [line(50, 70, 0, 80, 3)] },
      { ...chosen(1, 11), selPictures: new Set([30]), sel3d: new Set([40]), selShapes: new Set([50]) },
    );
    expect(p.things()).toHaveLength(5);
    expect(p.plan()!.ways.map((w) => w.way)).toEqual([...LINE_UP_WAYS]);
  });

  it("is nothing to line up, one thing alone: and two have no equal gaps", () => {
    const one = page({ model: ethane(1, 0, 0) }, chosen(1));
    expect(one.things()).toHaveLength(1);
    expect(one.plan()).toBeNull();
    const two = page({ model: drawn(ethane(1, 0, 0), ethane(11, 20, 5)) }, chosen(1, 11));
    expect(two.plan()!.ways.map((w) => w.way)).toEqual(LINE_UP_WAYS.slice(0, 6));
  });

  it("is no part of a structure: with one selected in part, nothing is lined up", () => {
    const p = page({ model: drawn(ethane(1, 0, 0), ethane(11, 20, 5)) }, { sel: { atoms: new Set([1, 2, 11]), bonds: new Set([3]) } });
    expect(p.things()).toEqual([]);
    expect(p.plan()).toBeNull();
  });

  it("is a structure of several parts whole, and one held together by a hydrogen bond", () => {
    const held = drawn(ethane(1, 0, 0), ethane(11, 4, 0));
    held.bonds.push({ id: 99, a: 2, b: 11, order: 1, hydrogen: true } as never);
    expect(page({ model: held }, chosen(1, 11)).things()).toHaveLength(1);
    const parts = drawn(ethane(1, 0, 0), ethane(11, 9, 0));
    expect(page({ model: { ...parts, atoms: parts.atoms.map((a) => ({ ...a, joined: 5 })) } }, chosen(1, 11)).things()).toHaveLength(1);
    expect(page({ model: parts }, chosen(1, 11)).things()).toHaveLength(2);
  });

  it("is a structure with its words: its edges are the drawing's, its room the words' too", () => {
    const p = page({ model: ethane(1, 0, 0), captions: [words(20, 0.78, -3, { of: { atom: 1 }, text: "a compound's long name" })], pictures: [picture(30, 40, 0, 8, 6)] }, { ...chosen(1), selCaptions: new Set([20]), selPictures: new Set([30]) });
    const [structure, ...rest] = p.things();
    expect(rest).toHaveLength(1);
    expect(structure.box).toEqual(p.boxOf(chosen(1)));
    expect(structure.box.y0).toBeGreaterThan(-0.1);
    expect(structure.room.y0).toBeLessThan(-3);
    expect(structure.room.x1).toBeGreaterThan(structure.box.x1);
  });

  it("is an arrow, with its words where they are selected too, and without them where they are not", () => {
    const parts = { arrows: [{ id: 20, x: 0, y: 0, angle: 0, length: 6 }], captions: [words(21, 0, 1.2, { arrow: 20 })], pictures: [picture(30, 40, 0, 8, 6)] };
    const both = page(parts, { selArrows: new Set([20]), selCaptions: new Set([21]), selPictures: new Set([30]) });
    expect(both.things()).toHaveLength(2);
    expect(both.plan()!.by("top")[0].only.selCaptions).toEqual(new Set([21]));
    const alone = page(parts, { selArrows: new Set([20]), selPictures: new Set([30]) });
    expect(alone.things()).toHaveLength(2);
    expect(alone.plan()!.by("top")[0].only.selCaptions).toEqual(new Set());
    // (other words selected with them are a thing of their own)
    const more = page({ ...parts, captions: [...parts.captions, words(22, 0, 30)] }, { selArrows: new Set([20]), selCaptions: new Set([21, 22]), selPictures: new Set([30]) });
    expect(more.things()).toHaveLength(3);
    // (the arrow's middle is its line's, words or none)
    expect(both.things()[0].box).toEqual(alone.things()[0].box);
  });

  it("is a set with the molecules it holds, and a catalytic cycle with what lies on it", () => {
    const sets = page({ molecules3d: [water(40, 5, 5), water(41, 40, 5)], sets: [set(60, 0, 0, 10, 10)] }, { selFlow: { sets: new Set([60]), steps: new Set() }, sel3d: new Set([40, 41]) });
    expect(sets.things()).toHaveLength(2);
    const cycle = page({ model: drawn(ethane(1, -0.78, 9.55), ethane(11, 30, 0)), cycles: [{ id: 33, x: 0, y: 0, r: 10 }] }, { ...chosen(1, 11), selCycles: new Set([33]) });
    expect(cycle.things()).toHaveLength(2);
  });

  it("is a Repeat with the steps in it, and each other step by itself", () => {
    const p = page({ steps: [step(1, 2, 2), step(2, 40, 2), { ...step(3, 0, 0), kind: "repeat", holds: [1] }] }, { selFlow: { sets: new Set(), steps: new Set([1, 2, 3]) } });
    expect(p.things()).toHaveLength(2);
  });

  it("is a stack of molecules, all in one place", () => {
    const stack = { id: 7, spread: false };
    const p = page({ molecules3d: [water(40, 0, 0, { stack }), water(41, 0, 0, { stack }), water(42, 30, 0)] }, { sel3d: new Set([40, 41, 42]) });
    expect(p.things()).toHaveLength(2);
  });

  it("goes with what it lies on, where that is lined up with others", () => {
    const p = page(
      { model: drawn(ethane(1, 5, 5), ethane(11, 45, 9)), shapes: [box(50, 0, 0, 20, 20), box(51, 40, 4, 60, 24)] },
      { ...chosen(1, 11), selShapes: new Set([50, 51]) },
    );
    const by = p.plan()!.by("bottom");
    expect(by).toHaveLength(4);
    // (the second box and what is on it 4 down; the first and what is on it still)
    expect(by.map((g) => +g.by.y.toFixed(9)).sort((a, b) => a - b)).toEqual([-4, -4, 0, 0]);
  });

  it("is lined up in what all of it lies on, which stays: a structure to the middle of its slide", () => {
    const p = page({ model: ethane(1, 5, 5), slides: [{ id: 27, x: 0, y: 0, w: 160, h: 90 }] }, { ...chosen(1), selSlides: new Set([27]) });
    const by = p.plan()!.by("centre");
    expect(by).toHaveLength(1);
    const at = p.boxOf(chosen(1));
    const slide = p.boxOf({ selSlides: new Set([27]) });
    expect((at.x0 + at.x1) / 2 + by[0].by.x).toBeCloseTo((slide.x0 + slide.x1) / 2, 9);
    expect(p.plan()!.ways.map((w) => w.way)).toEqual(LINE_UP_WAYS.slice(0, 6));
  });

  it("lies on no line, and on nothing as large as itself", () => {
    const over = page({ shapes: [line(50, 0, 0, 20, 20), box(51, 5, 5, 8, 8)] }, { selShapes: new Set([50, 51]) });
    expect(over.plan()!.by("left")).toHaveLength(2);
    const same = page({ shapes: [box(50, 0, 0, 20, 20), box(51, 0, 0, 20, 20)] }, { selShapes: new Set([50, 51]) });
    expect(same.plan()!.by("left")).toHaveLength(2);
  });

  it("holds each way it is lined up already", () => {
    const p = page({ shapes: [box(50, 0, 0, 4, 4), box(51, 0, 10, 8, 14), box(52, 0, 20, 2, 24)] }, { selShapes: new Set([50, 51, 52]) });
    expect(p.plan()!.ways.filter((w) => w.on).map((w) => w.way)).toEqual(["left", "down"]);
  });
});

/** The screen's frames, given by hand: `to(ms)` is the clock there and one frame drawn. */
function frames() {
  let clock = 1000;
  let asked: { id: number; run: () => void }[] = [];
  let next = 1;
  const heard = new Map<string, Set<(e: unknown) => void>>();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  (globalThis as { window?: unknown }).window = {
    requestAnimationFrame: (run: () => void) => (asked.push({ id: next, run }), next++),
    cancelAnimationFrame: (id: number) => (asked = asked.filter((a) => a.id !== id)),
    addEventListener: (type: string, run: (e: unknown) => void) => void heard.set(type, (heard.get(type) ?? new Set()).add(run)),
    removeEventListener: (type: string, run: (e: unknown) => void) => void heard.get(type)?.delete(run),
  };
  const frame = () => {
    const now = asked;
    asked = [];
    for (const a of now) a.run();
  };
  return {
    to: (ms: number) => {
      clock = 1000 + ms;
      frame();
    },
    frame,
    press: (type: string) => [...(heard.get(type) ?? [])].forEach((run) => run({})),
    waiting: () => asked.length + [...heard.values()].reduce((n, s) => n + s.size, 0),
  };
}

describe("lined up", () => {
  // (a thing of each kind, each a hundred across and a hundred up from the last: lined up any way, none comes to lie on another)
  const mixed = () =>
    page(
      {
        model: ethane(1, 0, 0),
        captions: [words(20, 0.78, -3, { of: { atom: 1 } }), words(21, 100, 100)],
        pictures: [picture(30, 200, 200, 8, 6)],
        molecules3d: [water(40, 300, 300)],
        shapes: [box(50, 400, 400, 410, 403)],
        slides: [{ id: 27, x: 500, y: 500, w: 16, h: 9 }],
        texts: [{ id: 28, name: "run.log", text: "x", at: { x: 600, y: 600 }, point: 0.3 }],
        inks: [{ id: 29, pen: "pen", width: 1, strokes: [{ points: [700, 700, 0.5, 703, 702, 0.5] }] }],
        cycles: [{ id: 33, x: 800, y: 800, r: 3 }],
        steps: [step(34, 900, 900)],
        sets: [set(35, 1000, 1000, 1010, 1010)],
        conversations: addConversation(createWorkspaceDocument().getState(), { x0: 1100, y0: 1100, x1: 1130, y1: 1130 }).conversations!.map((c) => ({ ...c, id: 36 })),
      },
      {
        ...chosen(1),
        selCaptions: new Set([20, 21]),
        selPictures: new Set([30]),
        sel3d: new Set([40]),
        selShapes: new Set([50]),
        selSlides: new Set([27]),
        selTexts: new Set([28]),
        selInks: new Set([29]),
        selCycles: new Set([33]),
        selFlow: { steps: new Set([34]), sets: new Set([35]) },
        selConversations: new Set([36]),
      },
    );
  let clock: ReturnType<typeof frames>;
  beforeEach(() => void (clock = frames()));
  afterEach(() => {
    clock.press("keydown");
    vi.restoreAllMocks();
    delete (globalThis as { window?: unknown }).window;
  });
  /** One lined up is there; one begun as that was, at the clock it left, is by `at`. */
  const finish = (at = LINE_UP_MS) => {
    clock.to(at);
    clock.frame();
    clock.frame();
  };

  it.each(LINE_UP_WAYS)("puts a structure, words, a picture, 3D, a shape, a slide, a text, ink, a cycle, a step, a set and a conversation in line: %s", (way) => {
    const p = mixed();
    const before = p.things();
    expect(before).toHaveLength(12);
    lineUp(p.store, way);
    finish();
    const after = p.things();
    const all = { x0: Math.min(...before.map((t) => t.box.x0)), x1: Math.max(...before.map((t) => t.box.x1)), y0: Math.min(...before.map((t) => t.box.y0)), y1: Math.max(...before.map((t) => t.box.y1)) };
    after.forEach(({ box: b, room }, i) => {
      if (way === "left") expect(b.x0).toBeCloseTo(all.x0, 4);
      if (way === "right") expect(b.x1).toBeCloseTo(all.x1, 4);
      if (way === "centre") expect((b.x0 + b.x1) / 2).toBeCloseTo((all.x0 + all.x1) / 2, 4);
      if (way === "bottom") expect(b.y0).toBeCloseTo(all.y0, 4);
      if (way === "top") expect(b.y1).toBeCloseTo(all.y1, 4);
      if (way === "middle") expect((b.y0 + b.y1) / 2).toBeCloseTo((all.y0 + all.y1) / 2, 4);
      // (as large as it was: nothing turned, scaled or left behind)
      expect(b.x1 - b.x0).toBeCloseTo(before[i].box.x1 - before[i].box.x0, 6);
      expect(room.y1 - room.y0).toBeCloseTo(before[i].room.y1 - before[i].room.y0, 6);
    });
    if (way === "across" || way === "down") {
      const spans = after.map(({ room: r }) => (way === "across" ? [r.x0, r.x1] : [r.y0, r.y1])).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
      const gaps = spans.slice(1).map((s, i) => s[0] - spans[i][1]);
      for (const g of gaps) expect(g).toBeCloseTo(gaps[0], 4);
    }
    expect(p.plan()!.ways.find((w) => w.way === way)!.on).toBe(true);
  });

  it("goes there by one clock, every kind as far along as the others, and is one undo step", () => {
    const p = mixed();
    const was = p.st();
    const steps = p.doc.history().undoDepth;
    lineUp(p.store, "centre");
    expect(liningUp()).toBe(true);
    expect(movedByKeys()).toBe(true);
    expect(selectionMoving.active).toBe(true);
    clock.to(LINE_UP_MS / 3);
    const part = p.st();
    clock.to(LINE_UP_MS);
    const end = p.st();
    const share = (at: (s: EditorState) => number) => (at(part) - at(was)) / (at(end) - at(was));
    const shares = [
      share((s) => s.pictures[0].x),
      share((s) => s.molecules3d[0].at.x),
      share((s) => s.shapes[0].x0),
      share((s) => s.slides[0].x),
      share((s) => s.captions.find((c) => c.id === 21)!.x),
      share((s) => s.cycles[0].x),
      share((s) => s.steps[0].x),
      share((s) => s.sets[0].x0),
      share((s) => s.inks[0].strokes[0].points[0]),
      share((s) => s.texts[0].at!.x),
      share((s) => s.conversations![0].x0),
    ];
    for (const n of shares) expect(n).toBeCloseTo(shares[0], 9);
    expect(shares[0]).toBeGreaterThan(1 / 3);
    expect(shares[0]).toBeLessThan(1);
    // (drawn there before anything eases by itself again)
    expect(movedByKeys()).toBe(true);
    clock.frame();
    clock.frame();
    expect(movedByKeys()).toBe(false);
    expect(selectionMoving.active).toBe(false);
    expect(liningUp()).toBe(false);
    expect(clock.waiting()).toBe(0);
    expect(p.doc.history().undoDepth).toBe(steps + 1);
    p.doc.undo();
    expect(p.st().pictures).toEqual(was.pictures);
    expect(p.st().model.atoms.map((a) => [a.x, a.y])).toEqual(was.model.atoms.map((a) => [a.x, a.y]));
    expect(p.st().captions).toEqual(was.captions);
    p.doc.redo();
    expect(p.st().pictures[0].x).toBeCloseTo(end.pictures[0].x, 9);
  });

  it("takes a structure's words along", () => {
    const p = mixed();
    const apart = (s: EditorState) => s.captions.find((c) => c.id === 20)!.y - s.model.atoms[0].y;
    const was = apart(p.st());
    lineUp(p.store, "top");
    finish();
    expect(p.st().model.atoms[0].y).toBeGreaterThan(100);
    expect(apart(p.st())).toBeCloseTo(was, 9);
  });

  it.each(["keydown", "pointerdown"])("is there at once on a %s, before what that does", (type) => {
    const p = mixed();
    const done = vi.fn();
    lineUp(p.store, "left", done);
    clock.to(40);
    clock.press(type);
    expect(p.plan()!.ways[0].on).toBe(true);
    expect(liningUp()).toBe(false);
    expect(movedByKeys()).toBe(false);
    expect(done).toHaveBeenCalledTimes(1);
    expect(clock.waiting()).toBe(0);
    expect(p.doc.history().undoDepth).toBe(1);
  });

  it("is no step where it is lined up so already", () => {
    const p = mixed();
    lineUp(p.store, "left");
    finish();
    const steps = p.doc.history().undoDepth;
    lineUp(p.store, "left");
    expect(liningUp()).toBe(false);
    expect(p.doc.history().undoDepth).toBe(steps);
  });

  it("is a step of its own each time", () => {
    const p = mixed();
    lineUp(p.store, "left");
    finish();
    lineUp(p.store, "right");
    finish(2 * LINE_UP_MS);
    expect(p.plan()!.ways.find((w) => w.way === "right")!.on).toBe(true);
    expect(p.doc.history().undoDepth).toBe(2);
  });

  it("lies as the guides have it: a drag that follows is pulled nowhere", () => {
    const world = (cx: number, cy: number) => ({ x: cx * PAGE_PX, y: cy * PAGE_PX });
    const none = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
    const p = page({ model: ethane(1, 0, 0), pictures: [picture(30, 12, 0.6, 8, 6)] }, { ...chosen(1), selPictures: new Set([30]) });
    const one = () => p.store.setState({ selPictures: new Set() } as never);
    const both = () => p.store.setState({ ...chosen(1), selPictures: new Set([30]) } as never);
    one();
    expect(guideMove(p.store, world, { x: 0, y: 0 }).step(0, 0, none).y).not.toBe(0);
    both();
    lineUp(p.store, "middle");
    finish();
    one();
    const d = guideMove(p.store, world, { x: 0, y: 0 }).step(0, 0, none);
    expect(d.y).toBeCloseTo(0, 9);
  });

  it("is lined up at once where no frames are drawn", () => {
    delete (globalThis as { window?: unknown }).window;
    const p = mixed();
    const done = vi.fn();
    lineUp(p.store, "bottom", done);
    expect(p.plan()!.ways.find((w) => w.way === "bottom")!.on).toBe(true);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
