import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chair, haworth } from "../../../../lib/layout/testdata/projections";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { configurationChanges, readingOf } from "./changes";
import { ringsReadOnlyIn, ringsTurnedWords, turnedAsOne } from "./ringsTurned";
import { watchConfiguration } from "./watch";

// A ring drawn with no depth is read by the way it lies on the page: one drawn aslant and read as no projection there comes to give its
// centres' configuration once it is turned level (docs/EDITOR-2D.md, *When an edit changes a configuration*).

const DEG = Math.PI / 180;

/** `d`, a drawing in perspective, as a chemist draws or scans it: no depth, every bond plain, leaning `lean` degrees, its ids from `from`, `right` along the page, drawn `high` times as high. */
function plain(d: ReturnType<typeof haworth>, lean: number, from = 1, right = 0, high = 1): Model {
  const [c, s] = [Math.cos(lean * DEG), Math.sin(lean * DEG)];
  return {
    atoms: d.atoms.map((a, i) => ({ id: from + i, x: right + 1.2 * (a.x * c - a.y * high * s), y: 1.2 * (a.x * s + a.y * high * c), r: 0.9, el: a.el ?? "C" })),
    bonds: d.bonds.map((b, i) => ({ id: from + 100 + i, a: from + b.a, b: from + b.b, order: b.order as 1 })),
  };
}
const together = (...ms: Model[]): Model => ({ atoms: ms.flatMap((m) => m.atoms), bonds: ms.flatMap((m) => m.bonds) });
const idsOf = (m: Model) => new Set(m.atoms.map((a) => a.id));

/** Glucose drawn as Haworth draws it: five centres. */
const glucose = (lean: number, from?: number, right?: number) => plain(haworth([true, false, true, false, true]), lean, from, right);
/** 2-Methylcyclohexanol as a chair: two centres; and cyclohexanol, whose C-OH is read but sets nothing. */
const methylcyclohexanol = (lean: number) => plain(chair({ 0: { place: "equatorial", el: "O", hs: 1 }, 1: "equatorial" }), lean);
/** 4-Methylcyclohexanol, cis: two centres, each of which sets something only while the other is stated. */
const fourMethylcyclohexanol = (lean: number) => plain(chair({ 0: { place: "equatorial", el: "O", hs: 1 }, 3: "axial" }), lean);
const cyclohexanol = (lean: number) => plain(chair({ 0: { place: "equatorial", el: "O", hs: 1 } }), lean);

function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const stop = watchConfiguration(store, doc);
  const st = () => store.getState();
  return {
    doc,
    st,
    stop,
    said: async () => {
      await vi.runAllTimersAsync();
      return st().configurationNotes.filter((n) => !n.tie.hidden).map((n) => n.text);
    },
    centres: () => readingOf(st().model).said.centres.size,
    /** As the handle turns a selection: every frame a move of one gesture, the depth of a ring already read held as it begins. */
    byHandle: (ids: ReadonlySet<number>, deg: number) => {
      const from = st().model.atoms.filter((a) => ids.has(a.id));
      const [x, y] = [from.reduce((n, a) => n + a.x, 0) / from.length, from.reduce((n, a) => n + a.y, 0) / from.length];
      st().beginPanHold(1);
      st().holdRecognisedDepth(ids, "turn-1");
      for (const part of [0.3, 0.7, 1]) {
        const [c, s] = [Math.cos(part * deg * DEG), Math.sin(part * deg * DEG)];
        st().moveAtoms(from.map((a) => ({ id: a.id, x: x + (a.x - x) * c - (a.y - y) * s, y: y + (a.x - x) * s + (a.y - y) * c })), "turn-1");
      }
      st().settleMove("turn-1", ids);
      st().endPanHold(1);
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const HAWORTH = "This ring is now read as a Haworth ring: 5 stereocentres are given by it.";

describe("a turn that changes what a ring drawn in perspective says is said", () => {
  it("says it where the handle turns a slanted Haworth ring level: once, as the turn ends, in one line, and the step keeps its name", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const q = page(glucose(25));
    expect(q.centres()).toBe(0);
    q.byHandle(idsOf(q.st().model), -25);
    expect(await q.said()).toEqual([HAWORTH]);
    expect(q.centres()).toBe(5);
    expect(q.doc.history().undoLabel).toBe("turn");
    expect(warned).not.toHaveBeenCalled();
    // (undone, the ring says nothing again, nor does the mark; redone, both do)
    q.doc.undo();
    expect(await q.said()).toEqual([]);
    expect(q.centres()).toBe(0);
    q.doc.redo();
    expect(await q.said()).toEqual([HAWORTH]);
    q.stop();
  });

  it("says it of a ring moved along first, which says nothing: what the page keeps of it is that it gives no centre", async () => {
    const q = page(glucose(25));
    const ids = idsOf(q.st().model);
    q.st().moveDrawn(ids, { x: 4, y: 1 });
    expect(await q.said()).toEqual([]);
    q.byHandle(ids, -25);
    expect(await q.said()).toEqual([HAWORTH]);
    q.stop();
  });

  it("says it of a chair, and of a conversation's turn", async () => {
    const q = page(methylcyclohexanol(40));
    expect(q.centres()).toBe(0);
    q.st().turnDrawn(idsOf(q.st().model), -40 * DEG);
    expect(await q.said()).toEqual(["This ring is now read as drawn in perspective: 2 stereocentres are given by it."]);
    expect(q.centres()).toBe(2);
    q.stop();
  });

  it("says it of two centres each of which sets something only by the other, and says it where that reading is lost", async () => {
    const q = page(fourMethylcyclohexanol(40));
    expect(q.centres()).toBe(0);
    q.byHandle(idsOf(q.st().model), -40);
    expect(await q.said()).toEqual(["This ring is now read as drawn in perspective: 2 stereocentres are given by it."]);
    expect(q.centres()).toBe(2);
    q.stop();
    const rings = { rings: 1, haworth: false, centres: 2 };
    expect(configurationChanges(fourMethylcyclohexanol(0), fourMethylcyclohexanol(40)).map((c) => [c.how, c.rings])).toEqual([["ringsUnread", rings]]);
  });

  it.each(["vertical", "horizontal"] as const)("says it of Turn over (%s), as no fault of that move's", async (axis) => {
    // (the chair leaning 30 degrees and drawn a third higher than it is: read as no projection there, and read once turned over)
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const m = plain(chair({ 0: { place: "equatorial", el: "O", hs: 1 }, 1: "equatorial" }), 30, 1, 0, 1.3);
    const q = page(m);
    expect(q.centres()).toBe(0);
    q.st().turnOver(idsOf(m), axis);
    expect(await q.said()).toEqual(["This ring is now read as drawn in perspective: 2 stereocentres are given by it."]);
    expect(q.centres()).toBe(2);
    expect(q.doc.history().undoLabel).toBe("turn over");
    expect(warned).not.toHaveBeenCalled();
    q.stop();
  });

  it("says nothing where the turn changed nothing: a ring read before it, one read neither before nor after, one whose groups set no configuration", async () => {
    for (const [m, deg, centres] of [
      [glucose(0), 30, 5],
      [glucose(0), 180, 5],
      [glucose(25), 20, 0],
      [cyclohexanol(40), -40, 1],
      [fourMethylcyclohexanol(0), 30, 2],
      [fourMethylcyclohexanol(40), 5, 0],
    ] as const) {
      const q = page(m);
      q.byHandle(idsOf(m), deg);
      expect(await q.said()).toEqual([]);
      expect(q.centres()).toBe(centres);
      q.stop();
    }
  });

  it("says nothing of a turn back: the ring keeps what it was read as, its depth stored, until the turn is undone", async () => {
    const q = page(glucose(25));
    const ids = idsOf(q.st().model);
    q.byHandle(ids, -25);
    await q.said();
    q.st().turnDrawn(ids, 25 * DEG);
    expect(await q.said()).toEqual([]);
    expect(q.centres()).toBe(5);
    q.stop();
  });

  it("counts the centres of each structure turned, its own mark to each, and leaves one not turned alone", async () => {
    const m = together(glucose(25), glucose(25, 1001, 20), glucose(25, 2001, 40));
    const q = page(m);
    const turned = new Set([...idsOf(m)].filter((id) => id < 2000));
    q.st().turnDrawn(turned, -25 * DEG);
    expect(await q.said()).toEqual([HAWORTH, HAWORTH]);
    expect(q.st().configurationNotes.map((n) => Math.min(...n.tie.ids))).toEqual([1, 1001]);
    q.stop();
  });

  it("says a reading lost to a turn in the same words, one line for the ring's centres", () => {
    // (no turn of the page's does it: each stores the depth first. The bare places turned, as an outside edit might)
    expect(configurationChanges(glucose(0), glucose(25)).map((c) => [c.how, c.rings])).toEqual([["ringsUnread", { rings: 1, haworth: true, centres: 5 }]]);
    expect(configurationChanges(glucose(25), glucose(0)).map((c) => [c.how, c.rings])).toEqual([["ringsRead", { rings: 1, haworth: true, centres: 5 }]]);
  });

  it("words: one ring or several, one centre or several, read now or no longer", () => {
    expect(ringsTurnedWords({ rings: 1, haworth: false, centres: 3 })).toBe("This ring is now read as drawn in perspective: 3 stereocentres are given by it.");
    expect(ringsTurnedWords({ rings: 2, haworth: false, centres: 1 })).toBe("These rings are now read as drawn in perspective: 1 stereocentre is given by them.");
    expect(ringsTurnedWords({ rings: 2, haworth: true, centres: 10 })).toBe("These rings are now read as Haworth rings: 10 stereocentres are given by them.");
    expect(ringsTurnedWords({ rings: 1, haworth: false, centres: 3 }, true)).toBe("This ring is no longer read as drawn in perspective: 3 stereocentres are no longer given.");
  });

  it("takes atoms for turned as one only where they are: not where they stand, moved along, or drawn to another shape", () => {
    const m = glucose(25);
    const ring = [1, 2, 3, 4, 5, 6];
    const moved = (f: (a: Model["atoms"][number]) => { x: number; y: number }): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, ...f(a) })) });
    expect(turnedAsOne(m, m, ring)).toBe(false);
    expect(turnedAsOne(m, moved((a) => ({ x: a.x + 3, y: a.y - 1 })), ring)).toBe(false);
    expect(turnedAsOne(m, moved((a) => ({ x: a.x, y: a.id === 2 ? a.y + 0.2 : a.y })), ring)).toBe(false);
    expect(turnedAsOne(m, glucose(0), ring)).toBe(true);
    expect(turnedAsOne(m, moved((a) => ({ x: -a.x, y: a.y })), ring)).toBe(true);
    expect(ringsReadOnlyIn(glucose(0), m).map((r) => r.atoms.length)).toEqual([6]);
    expect(ringsReadOnlyIn(m, glucose(0))).toEqual([]);
    // (read before it and after it: turned over left to right, a Haworth ring still lies as one is read)
    const level = glucose(0);
    expect(ringsReadOnlyIn({ ...level, atoms: level.atoms.map((x) => ({ ...x, x: -x.x })) }, level)).toEqual([]);
  });
});
