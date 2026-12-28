/**
 * The step a press on the page makes (./pressStep), over every kind of
 * thing a press can move or size: a drag let go of by Escape, or by undo,
 * leaves the page and its history as they were; one drag is one step,
 * however long the hand rests in it; and a press that changes nothing - a
 * click on an arrow's handle, a drag brought back to where it began -
 * leaves no step. Each kind's drag is the store's own, called as the
 * pointer goes, on a window that sends pointers as a browser does
 * (test/pointerPage).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, addStrokeAt, createWorkspaceDocument } from "../document";
import { holdSteps, takeSteps } from "../../../../lib/doc/takeSteps";
import { PointerPage, pageEvent, type PageEvent } from "../../../../test/pointerPage";
import { releaseHeldPresses, watchReleases } from "./gesture";
import { samePage } from "../utils/samePage";
import { watchPressSteps } from "./pressStep";
import type { EditorState } from "./types";
import { dropOutcome } from "../utils/dropOutcome";
import { drawnFromSmiles } from "../utils/smilesDrawn";

const acid = {
  at: { x: 0, y: 0 },
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};
const box = { x0: -3, y0: -2, x1: 3, y1: 2 };
const moved = (d: number) => ({ x0: -3 + d, y0: -2, x1: 3 + d, y1: 2 });

/** A kind: what puts one on the page, and its drag, `d` to the right of where the press came down (0: back there). */
type Kind = { put: (s: EditorState) => void; drag: (s: EditorState, d: number, gesture: string) => void };
const kinds: Record<string, Kind> = {
  "an arrow": { put: (s) => s.addArrow(0, 0, 0, 4), drag: (s, d, g) => s.moveArrowAlone(1, { x: d, y: 0 }, new Map(), g) },
  "an arrow's end": { put: (s) => s.addArrow(0, 0, 0, 4), drag: (s, d, g) => s.updateArrow(1, { x: d / 2, length: 4 + d }, g) },
  "an arrow's corner": {
    put: (s) => s.addArrow(0, 0, 0, 4),
    // (put in as the press comes down, and none left where it is let go in line)
    drag: (s, d, g) => {
      s.updateArrow(1, { corners: [{ along: 0.5, across: d }] }, g);
      if (!d) s.updateArrow(1, { corners: undefined }, g);
    },
  },
  "a plus": { put: (s) => s.addPlus(0, 0), drag: (s, d, g) => s.movePlus(1, d, 0, g) },
  words: { put: (s) => s.addCaption("reflux", 0, 0), drag: (s, d, g) => s.updateCaption(1, { x: d, y: 0 }, g) },
  "a picture": {
    put: (s) => s.addPictures([{ name: "a.png", sha256: "a".repeat(64), media: "image/png", width: 600, height: 400 }], { x: 0, y: 0 }),
    drag: (s, d, g) => s.updatePicture(1, { x: d, y: 0 }, g),
  },
  "a PDF": {
    put: (s) => s.addPdfs([{ name: "a.pdf", sha256: "b".repeat(64), pages: [[595, 842]] }], { x: 0, y: 0 }),
    drag: (s, d, g) => s.movePdf(1, from(s, "pdfs").x + d, from(s, "pdfs").y, g),
  },
  "a text": {
    put: (s) => s.addTexts([{ name: "a.txt", text: "one" }], { x: 0, y: 0 }),
    drag: (s, d, g) => s.moveAtoms([], g, { texts: [{ id: 1, x: from(s, "texts").at!.x + d, y: from(s, "texts").at!.y }] }),
  },
  "a slide's corner": { put: (s) => void s.addSlide({ x: 0, y: 0, w: 8, h: 4.5 }), drag: (s, d, g) => s.updateSlide(1, { x: d / 2, w: 8 + d }, g) },
  "a shape": {
    put: (s) => void s.addShape({ kind: "rect", ...box }),
    drag: (s, d, g) => s.updateShape(1, moved(d), g),
  },
  writing: {
    put: (s) => void s.writeStroke({ pen: "pen", width: 0, color: null } as never, { points: [0, 0, 1, 1, 0, 1] }),
    drag: (s, d, g) => s.moveAtoms([], g, { inks: [{ id: 1, strokes: [{ points: [d, 0, 1, 1 + d, 0, 1] }] }] }),
  },
  "a cycle": { put: (s) => void s.addCycle({ x: 0, y: 0, r: 3 }), drag: (s, d, g) => s.moveAtoms([], g, { cycles: [{ id: 1, x: d, y: 0, r: 3 + d }] }) },
  "a molecule in 3D": { put: () => {}, drag: (s, d, g) => s.moveMolecules3d([{ id: 1, at: { x: d, y: 0 } }], g) },
  "a set": {
    put: (s) => void s.addSet(box),
    drag: (s, d, g) => s.moveSet(1, d - (s.sets[0].x0 - from(s, "sets").x0), 0, g),
  },
  "a set's side": {
    // (sized once already: an empty set's own room is wider than the box it was drawn as)
    put: (s) => (s.addSet(box), s.sizeSet(1, "e", { ...box, x1: 6 })),
    drag: (s, d, g) => s.sizeSet(1, "e", { ...from(s, "sets"), x1: 6 + d }, g),
  },
  "a step": { put: (s) => void s.addStep("conformers", "meno", 0, 0), drag: (s, d, g) => s.moveStep(1, from(s, "steps").x + d, from(s, "steps").y, g) },
  "a conversation": {
    put: (s) => void s.addConversation(box),
    drag: (s, d, g) => s.moveConversation(1, d - (s.conversations[0].x0 - from(s, "conversations").x0), 0, g),
  },
  "a bond of a drawing": {
    put: () => {},
    drag: (s, d, g) => {
      const { atoms } = began.model;
      s.moveAtoms(atoms.slice(0, 2).map((a) => ({ id: a.id, x: a.x + d, y: a.y })), g);
      s.settleMove(g, atoms.slice(0, 2).map((a) => a.id));
    },
  },
  "words put down free": {
    put: (s) => s.addCaption("reflux", 0, 0),
    drag: (s, d, g) => (s.updateCaption(1, { x: d, y: 0, arrow: null }, g), s.updateCaption(1, { x: d, y: 0, arrow: null, branch: null }, g)),
  },
  "a drawing, a molecule in 3D and a step together": {
    put: (s) => void s.addStep("conformers", "meno", 0, 0),
    drag: (s, d, g) =>
      s.moveAtoms(began.model.atoms.map((a) => ({ id: a.id, x: a.x + d, y: a.y })), g, {
        molecules3d: [{ id: 1, at: { x: d, y: 0 } }],
        steps: [{ id: 1, x: from(s, "steps").x + d, y: from(s, "steps").y }],
      }),
  },
  "a conversation's side": {
    put: (s) => void s.addConversation(box),
    drag: (s, d, g) => {
      const { x0, y0, x1, y1 } = from(s, "conversations");
      s.resizeConversation(1, { x0, y0, x1: x1 + d, y1 }, g);
    },
  },
};

/** The thing dragged, as it was when the press came down. */
let began: EditorState;
const from = <K extends "pdfs" | "texts" | "sets" | "steps" | "conversations">(_: EditorState, of: K) => began[of][0] as EditorState[K][number];

const gone: (() => void)[] = [];
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const f of gone.splice(0).reverse()) f();
  vi.useRealTimers();
});

/** A page with one of `kind` on it, watched as Workspace watches it, and a drag of it as a drag is: led by the window's moves, ended by its release. */
function page(kind: Kind, { quiet = false, atEnd }: { quiet?: boolean; atEnd?: (s: EditorState) => void } = {}) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, acid as never));
  doc.edit("draw", (d) => addStrokeAt(d, { x: 0, y: 0 }, [{ x: 1.8, y: 0 }, { x: 2.7, y: 1.5588 }]));
  const store = createEditorStore(doc);
  gone.push(connectStoreToDocument(store, doc) as unknown as () => void);
  kind.put(store.getState());
  // (a step of the chemist's own under it, and nothing to go on with)
  doc.edit("before", (d) => ({ ...d }));
  const win = new PointerPage();
  const g = globalThis as Record<string, unknown>;
  const was = g.window;
  g.window = win;
  gone.push(() => void (g.window = was));
  const html = win.part();
  const canvas = win.part(html);
  gone.push(watchReleases(win as never, (init) => pageEvent("pointerup", init as never) as never));
  const press = watchPressSteps(doc, { win: win as never, page: html as never, onPage: (t) => canvas.contains(t), quiet: () => quiet });
  gone.push(press.off);
  gone.push(holdSteps(doc, () => press.letGo()));
  let led = 0;
  const ends: number[] = [];
  canvas.addEventListener("pointerdown", (e: PageEvent) => {
    began = store.getState();
    const gesture = `${e.timeStamp}`;
    const x0 = e.clientX as number;
    const onMove = (m: PageEvent) => {
      led++;
      kind.drag(store.getState(), ((m.clientX as number) - x0) / 20, gesture);
    };
    const onUp = (u: PageEvent) => {
      ends.push(u.clientX as number);
      win.removeEventListener("pointermove", onMove);
      win.removeEventListener("pointerup", onUp, true);
      atEnd?.(store.getState());
    };
    win.addEventListener("pointermove", onMove);
    win.addEventListener("pointerup", onUp, true);
  });
  const heard: string[] = [];
  for (const type of ["pointerup", "click"]) canvas.addEventListener(type, () => heard.push(type));
  win.addEventListener("keydown", () => heard.push("key"));
  const start = doc.getState();
  const depth = doc.history().undoDepth;
  return {
    doc,
    store,
    win,
    canvas,
    ends,
    heard,
    led: () => led,
    start,
    send: (type: string, x: number, more: Record<string, unknown> = {}) => win.pointer(type, canvas, x, 100, more),
    escape: () => {
      const e = pageEvent("keydown", { key: "Escape" });
      canvas.dispatchEvent(e);
      return e;
    },
    steps: () => doc.history().undoDepth - depth,
  };
}

describe("a thing on the page dragged by itself", () => {
  for (const [name, kind] of Object.entries(kinds)) {
    it(`goes back by Escape - ${name} - with no step left and nothing to redo, and does not follow the pointer on`, () => {
      const p = page(kind);
      p.send("pointerdown", 100);
      p.send("pointermove", 140);
      p.send("pointermove", 180);
      expect(samePage(p.doc.getState(), p.start)).toBe(false);
      expect(p.steps()).toBe(1);
      expect(p.escape().defaultPrevented).toBe(true);
      expect(p.doc.getState()).toEqual(p.start);
      expect(p.steps()).toBe(0);
      expect(p.doc.history().redoDepth).toBe(0);
      expect(p.ends).toEqual([180]);
      // (the button still down, then let go: the page hears neither its release nor its click, and Escape has not let the selection go)
      p.send("pointermove", 260);
      p.send("pointerup", 260);
      p.canvas.dispatchEvent(pageEvent("click"));
      vi.runAllTimers();
      expect(p.doc.getState()).toEqual(p.start);
      expect(p.heard).toEqual(["pointerup"]);
      // (and the next press is one like any other)
      p.send("pointerdown", 100);
      p.send("pointermove", 140);
      p.send("pointerup", 140);
      vi.runAllTimers();
      expect(p.steps()).toBe(1);
    });

    it(`goes back by undo, and nothing more is undone - ${name}`, () => {
      const p = page(kind);
      p.send("pointerdown", 100);
      p.send("pointermove", 180);
      takeSteps(p.doc, -1);
      expect(p.doc.getState()).toEqual(p.start);
      p.send("pointermove", 260);
      p.send("pointerup", 260);
      vi.runAllTimers();
      expect(p.doc.getState()).toEqual(p.start);
      expect(p.steps()).toBe(0);
    });

    it(`is one step, however long the hand rests in it - ${name}`, () => {
      const p = page(kind);
      p.send("pointerdown", 100);
      p.send("pointermove", 140);
      vi.setSystemTime(Date.now() + 60_000);
      p.send("pointermove", 180);
      p.send("pointerup", 180);
      vi.runAllTimers();
      expect(p.steps()).toBe(1);
      takeSteps(p.doc, -1);
      expect(p.doc.getState()).toEqual(p.start);
    });

    it(`leaves no step where the press changed nothing - ${name}`, () => {
      const p = page(kind);
      p.send("pointerdown", 100);
      p.send("pointermove", 180);
      p.send("pointermove", 100);
      expect(p.led()).toBe(2);
      p.send("pointerup", 100);
      vi.runAllTimers();
      expect(samePage(p.doc.getState(), p.start)).toBe(true);
      expect(p.steps()).toBe(0);
    });

    // (a corner is put in as the press comes down, and taken out as it is let go in line: two edits, taken back by the rule above)
    if (name !== "an arrow's corner") it(`is no edit where it lies as it did, but for the last digit - ${name}: nothing to undo or to save, and what there was to redo still there`, () => {
      const p = page(kind);
      p.doc.edit("one more", (d) => ({ ...d }));
      p.doc.undo();
      p.doc.markSaved();
      p.send("pointerdown", 100);
      p.send("pointermove", 100);
      p.send("pointermove", 100 + 2e-12);
      expect(p.doc.getState()).toBe(p.start);
      expect(p.doc.history().dirty).toBe(false);
      p.send("pointerup", 100);
      vi.runAllTimers();
      expect(p.steps()).toBe(0);
      expect(p.doc.history()).toMatchObject({ dirty: false, redoDepth: 1 });
    });
  }
});

describe("what a press's step is not", () => {
  const plus = kinds["a plus"];

  it("another's come in while the press is held: the drag's stays, and so does it", () => {
    const p = page(plus);
    p.send("pointerdown", 100);
    p.send("pointermove", 180);
    p.doc.edit("run", (d) => ({ ...d, pluses: [...(d.pluses ?? []), { id: 9, x: 5, y: 5 }] }));
    p.escape();
    expect(p.store.getState().pluses).toHaveLength(2);
    expect(p.steps()).toBe(2);
  });

  it("one from before the press: Escape in a press that has made none is the page's own", () => {
    const p = page(plus);
    p.store.getState().movePlus(1, 2, 0, "before");
    p.send("pointerdown", 100);
    expect(p.escape().defaultPrevented).toBe(false);
    expect(p.heard).toEqual(["key"]);
    p.send("pointerup", 100);
    vi.runAllTimers();
    expect(p.steps()).toBe(1);
  });

  it("a drag of before, put back by redo with the button down: never lost, whatever is asked for next", () => {
    for (const next of ["Escape", "undo", "redo", "the button let go"]) {
      const p = page(plus);
      p.store.getState().movePlus(1, 7, 0, "one drag");
      p.store.getState().movePlus(1, 9, 0, "another");
      takeSteps(p.doc, -2);
      const at = () => p.doc.getState().pluses[0].x;
      p.send("pointerdown", 100);
      expect(takeSteps(p.doc, 1)).toBe("taken");
      expect(at()).toBe(7);
      if (next === "Escape") p.escape();
      if (next === "undo") takeSteps(p.doc, -1);
      if (next === "redo") takeSteps(p.doc, 1);
      expect([next, at()]).toEqual([next, { Escape: 7, undo: 0, redo: 9, "the button let go": 7 }[next]]);
      p.send("pointerup", 100);
      vi.runAllTimers();
      // (both drags there still, to undo or to redo)
      expect([next, p.steps(), p.doc.history().redoDepth]).toEqual([next, ...{ Escape: [1, 1], undo: [0, 2], redo: [2, 0], "the button let go": [1, 1] }[next]!]);
      while (p.doc.redo());
      expect(at()).toBe(9);
    }
  });

  it("a press's off the page - a card's, the column's", () => {
    const p = page(plus);
    p.win.pointer("pointerdown", null, 100, 100);
    p.store.getState().movePlus(1, 2, 0, "slider");
    expect(p.escape().defaultPrevented).toBe(false);
    expect(p.steps()).toBe(1);
  });

  it("a last press's, its release never heard: the next press on or off the page is another", () => {
    const p = page(plus);
    p.send("pointerdown", 100);
    p.send("pointermove", 180);
    // (put down in the column: the step is the page's as any other)
    p.win.pointer("pointerdown", null, 400, 400);
    expect(p.escape().defaultPrevented).toBe(false);
    expect(p.steps()).toBe(1);
  });

  it("a second finger's: the first one's drag goes back whole", () => {
    const p = page(plus);
    p.send("pointerdown", 100);
    p.send("pointermove", 180);
    p.win.pointer("pointerdown", p.canvas, 300, 300, { pointerId: 2, isPrimary: false });
    p.escape();
    expect(p.doc.getState()).toEqual(p.start);
    expect(p.steps()).toBe(0);
  });

  it("Escape's in a talk, which ends the talk", () => {
    const p = page(plus, { quiet: true });
    p.send("pointerdown", 100);
    p.send("pointermove", 180);
    expect(p.escape().defaultPrevented).toBe(false);
    expect(p.steps()).toBe(1);
  });

  it("only the drag's: a step more its release makes goes back with it", () => {
    const p = page(plus, { atEnd: (s) => void s.addPlus(4, 4) });
    p.send("pointerdown", 100);
    p.send("pointermove", 180);
    p.escape();
    expect(p.doc.getState().pluses).toEqual(p.start.pluses);
    expect(p.steps()).toBe(0);
  });

  it("one that leaves the page as it was but turns a molecule in 3D: kept, to be undone", () => {
    const p = page(plus);
    p.send("pointerdown", 100);
    // (a molecule turned about its own middle: where it stands is as it was)
    p.store.getState().turnMolecules3d([{ id: 1, at: { x: 0.5, y: 0 }, turn: [0, 0, 0, 1] }], "turn");
    p.store.getState().turnMolecules3d([{ id: 1, at: { x: 0, y: 0 }, turn: [0, 1, 0, 0] }], "turn");
    p.send("pointerup", 100);
    vi.runAllTimers();
    expect(p.steps()).toBe(1);
  });

  it("the window left: a drag held is ended where it was last seen, its step kept", () => {
    const p = page(plus);
    p.send("pointerdown", 100);
    p.send("pointermove", 180);
    releaseHeldPresses();
    vi.runAllTimers();
    expect(p.steps()).toBe(1);
  });
});

describe("an atom dropped where it lies", () => {
  it("an O of a five-membered ring on phosphorus, pulled a little: no step, nothing to save, what there was to redo still there - and pulled to another place, one", () => {
    // (it snaps only where its ring is regular, and lies there already: worked out anew, its place differs in the last digit)
    const drawn = drawnFromSmiles("C1=CC=C2C(=C1)OP(O2)(c1ccccc1)(c1ccccc1)c1ccccc1");
    const doc = createWorkspaceDocument();
    doc.edit("drawn", (d) => ({ ...d, model: drawn }));
    const store = createEditorStore(doc);
    doc.edit("one more", (d) => ({ ...d }));
    doc.undo();
    doc.markSaved();
    const was = doc.getState();
    const put: number[] = [];
    for (const o of drawn.atoms.filter((a) => a.el === "O"))
      for (let k = 0; k < 8; k++) {
        const out = dropOutcome(store.getState().model, o.id, { x: o.x + 0.4 * Math.cos(k), y: o.y + 0.4 * Math.sin(k) }, { x: 0, y: 0 }, false);
        if (!("move" in out)) throw new Error("not moved");
        put.push(Math.hypot(out.move.x - o.x, out.move.y - o.y));
        store.getState().moveAtom(o.id, out.move.x, out.move.y);
      }
    expect(put.some((d) => d > 0)).toBe(true);
    expect(Math.max(...put)).toBeLessThan(1e-12);
    expect(doc.getState()).toBe(was);
    expect(doc.history()).toMatchObject({ dirty: false, undoDepth: 1, redoDepth: 1 });
    const [o] = drawn.atoms.filter((a) => a.el === "O");
    store.getState().moveAtom(o.id, o.x + 0.001, o.y);
    expect(doc.history()).toMatchObject({ dirty: true, undoDepth: 2, redoDepth: 0 });
  });

  it("molecules in 3D turned where they stand: a step all the same, for their turns to go with", () => {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, acid as never));
    const store = createEditorStore(doc);
    const [m] = doc.getState().molecules3d!;
    const depth = doc.history().undoDepth;
    store.getState().turnMolecules3d([{ id: m.id, at: m.at, turn: { x: 0, y: 0, z: 1, w: 0 } as never }], "turn-1");
    expect(doc.history().undoDepth).toBe(depth + 1);
  });
});

describe("two states of a page the same", () => {
  const doc = createWorkspaceDocument().getState();
  it("but for the ids given out, a rounding, and what is not there or undefined", () => {
    const a = { ...doc, pluses: [{ id: 1, x: 0.3, y: 0 }] };
    const b = { ...doc, nextId: 99, pluses: [{ id: 1, x: 0.1 + 0.2, y: 0, color: undefined }] };
    expect(samePage(a as never, b as never)).toBe(true);
  });
  it("not where a thing is moved, added, or gives way to another", () => {
    const a = { ...doc, pluses: [{ id: 1, x: 0, y: 0 }] };
    for (const pluses of [[{ id: 1, x: 1e-6, y: 0 }], [], [{ id: 1, x: 0, y: 0 }, { id: 2, x: 0, y: 0 }], [{ id: 1, x: 0, y: null }]])
      expect(samePage(a as never, { ...doc, pluses } as never)).toBe(false);
  });
});
