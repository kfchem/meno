import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { gestureUnderWay, hoveredLit, isMadeByMeno, letLostGesturesGo, madeByMeno, watchReleases, wordsUnderWay, type ReleaseInit } from "./gesture";
import { PointerPage, pageEvent, type PageEvent } from "../../../../test/pointerPage";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

describe("brackets coming along under the pointer", () => {
  it("light none of the atoms they pass over, as nothing would be done to them; let go, the one under the pointer is lit", () => {
    const { st, store } = editor();
    const id = st().addAtom(0, 0, "C");
    store.setState({ hovered: { atomId: id, bondId: null } });
    expect(hoveredLit(st())).toEqual({ atomId: id, bondId: null });
    st().setShapeDraft({ kind: "brackets", from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, even: false, pair: { lines: [], key: "" } });
    expect(hoveredLit(st())).toEqual({ atomId: null, bondId: null });
    st().setShapeDraft(null);
    expect(hoveredLit(st())).toEqual({ atomId: id, bondId: null });
  });

  it("have words being typed on the page while their count or word is", () => {
    const { st } = editor();
    expect(wordsUnderWay(st())).toBe(false);
    st().setBracketTyping({ unit: 1 });
    expect(wordsUnderWay(st())).toBe(true);
    st().setBracketTyping(null);
    expect(wordsUnderWay(st())).toBe(false);
  });
});

describe("a gesture under way, which undo lets go as Escape does", () => {
  it("is none on a page at rest", () => {
    expect(gestureUnderWay(editor().st())).toBe(false);
  });

  it("is a chain being drawn, until it is drawn or let go", () => {
    const { st } = editor();
    st().startChainAt(0, 0, true);
    expect(gestureUnderWay(st())).toBe(true);
    st().cancelExtend();
    expect(gestureUnderWay(st())).toBe(false);
  });

  it("is a shape being drawn, an arrow drawn, a box drawn, a drag held", () => {
    const { st } = editor();
    st().setShapeDraft({ kind: "rect", from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, even: false });
    expect(gestureUnderWay(st())).toBe(true);
    st().setShapeDraft(null);
    st().setBoxSelect({ active: true, kind: "box", points: [{ x: 0, y: 0 }] });
    expect(gestureUnderWay(st())).toBe(true);
    st().setBoxSelect({ active: false, kind: "box", points: [] });
    st().beginPanHold(1);
    expect(gestureUnderWay(st())).toBe(true);
    st().endPanHold(1);
    expect(gestureUnderWay(st())).toBe(false);
  });

  it("is an electron-pushing arrow once begun from an atom, not the mode waiting for one", () => {
    const { st } = editor();
    st().setPushDraw({ from: null, half: false, pointer: null, to: null });
    expect(gestureUnderWay(st())).toBe(false);
  });

  it("is a stroke of ink being drawn", () => {
    const { st } = editor();
    st().setInkDraft({ look: { pen: "pen", width: 1 }, stroke: { points: [0, 0, 0.5] } });
    expect(gestureUnderWay(st())).toBe(true);
    st().setInkDraft(null);
    expect(gestureUnderWay(st())).toBe(false);
  });
});

describe("words typed on the page, whose undo is the words' own", () => {
  it("are an atom's label being typed, until it is kept or let go", () => {
    const { st } = editor();
    const id = st().addAtom(0, 0, "C");
    expect(wordsUnderWay(st())).toBe(false);
    st().beginLabelEdit(id);
    expect(wordsUnderWay(st())).toBe(true);
    expect(gestureUnderWay(st())).toBe(false);
    st().cancelLabelEdit();
    expect(wordsUnderWay(st())).toBe(false);
  });

  it("are words on the page being typed", () => {
    const { st } = editor();
    st().setCaptionEdit({ id: null, at: { x: 0, y: 0 }, n: 1 });
    expect(wordsUnderWay(st())).toBe(true);
    st().setCaptionEdit(null);
    expect(wordsUnderWay(st())).toBe(false);
  });
});

describe("a gesture lost, the window left or the pointer taken", () => {
  const underWay = (st: () => ReturnType<ReturnType<typeof editor>["st"]>) => {
    st().startChainAt(0, 0, true);
    st().setShapeDraft({ kind: "rect", from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, even: false });
    st().setInkDraft({ look: { pen: "pen", width: 1 }, stroke: { points: [0, 0, 0.5] } });
    st().setBoxSelect({ active: true, kind: "box", points: [{ x: 0, y: 0 }] });
    st().beginPanHold(1);
  };

  it("leaves no flag behind to take every undo after it, and lets the gesture go by its Escape first", () => {
    for (const type of ["blur", "pointercancel"]) {
      const { st } = editor();
      const target = new EventTarget();
      let escaped = 0;
      const stop = letLostGesturesGo(target, st, () => escaped++);
      underWay(st);
      expect(gestureUnderWay(st())).toBe(true);
      target.dispatchEvent(new Event(type));
      expect(escaped).toBe(1);
      expect(gestureUnderWay(st())).toBe(false);
      stop();
    }
  });

  it("keeps what is drawn, being typed, and the electron-pushing mode", () => {
    const { st } = editor();
    const id = st().addAtom(0, 0, "C");
    st().beginLabelEdit(id);
    st().setPushDraw({ from: { atom: id }, half: true, pointer: { x: 1, y: 1 }, to: null });
    st().endGestures();
    expect(st().model.atoms).toHaveLength(1);
    expect(st().labelEdit.active).toBe(true);
    expect(st().pushDraw).toEqual({ from: null, half: true, pointer: null, to: null });
  });

  it("does nothing on a page at rest, nor once it is no longer listened for", () => {
    const { st } = editor();
    const target = new EventTarget();
    let escaped = 0;
    const stop = letLostGesturesGo(target, st, () => escaped++);
    target.dispatchEvent(new Event("blur"));
    expect(escaped).toBe(0);
    stop();
    underWay(st);
    target.dispatchEvent(new Event("pointercancel"));
    expect(escaped).toBe(0);
    expect(gestureUnderWay(st())).toBe(true);
  });
});

describe("a press let go where the window never heard it - outside the window", () => {
  /** What the canvas heard, in order: each event's kind, where, the buttons held, and whether Meno made it. */
  type Heard = { type: string; x: number; y: number; button: number; buttons: number; ours: boolean };
  const make = (init: ReleaseInit) => pageEvent("pointerup", { ...init }) as unknown as Event;
  function page() {
    const win = new PointerPage();
    const column = win.part();
    const canvas = win.part(win.part());
    const stop = watchReleases(win as unknown as EventTarget, make);
    const heard: Heard[] = [];
    for (const type of ["pointerup", "pointermove", "pointerover", "pointerenter"])
      canvas.addEventListener(type, (e: PageEvent) =>
        heard.push({ type, x: e.clientX as number, y: e.clientY as number, button: e.button as number, buttons: e.buttons as number, ours: isMadeByMeno(e) }),
      );
    // (a press on the canvas, led along with the button held)
    const pressAndLead = () => {
      win.pointer("pointerdown", canvas, 100, 100);
      win.pointer("pointermove", canvas, 150, 120);
      win.pointer("pointermove", canvas, 5, 300);
    };
    const ups = () => heard.filter((h) => h.type === "pointerup");
    return { win, column, canvas, stop, heard, pressAndLead, ups };
  }

  it("ends as its button had come up where it was last seen held - its pointerup sent before the pointer back with none held is heard", () => {
    const { win, canvas, heard, pressAndLead, ups, stop } = page();
    pressAndLead();
    heard.length = 0;
    win.pointer("pointermove", canvas, 600, 500, { buttons: 0 });
    expect(heard.map((h) => h.type)).toEqual(["pointerup", "pointermove"]);
    expect(heard[0]).toEqual({ type: "pointerup", x: 5, y: 300, button: 0, buttons: 0, ours: true });
    // (once: the moves after it are a hover's)
    win.pointer("pointermove", canvas, 610, 500, { buttons: 0 });
    expect(ups()).toHaveLength(1);
    stop();
  });

  it("ends likewise as the pointer comes over the page, or into it, with no button down", () => {
    for (const type of ["pointerover", "pointerenter"]) {
      const { win, canvas, heard, pressAndLead, stop } = page();
      pressAndLead();
      heard.length = 0;
      win.pointer(type, canvas, 600, 500, { buttons: 0 });
      expect(heard.map((h) => h.type)).toEqual(["pointerup", type]);
      expect(heard[0]).toMatchObject({ x: 5, y: 300, ours: true });
      stop();
    }
  });

  it("ends as the same pointer comes down again with no other button held - not as another button joins it", () => {
    const { win, canvas, pressAndLead, ups, stop } = page();
    pressAndLead();
    win.pointer("pointerdown", canvas, 300, 300, { button: 2, buttons: 3 });
    expect(ups()).toHaveLength(0);
    win.pointer("pointerdown", canvas, 400, 400);
    expect(ups()).toEqual([{ type: "pointerup", x: 5, y: 300, button: 0, buttons: 0, ours: true }]);
    stop();
  });

  // (the turn the window is in, over)
  const turn = () => new Promise((r) => setTimeout(r, 0));

  it("ends as its capture is lost with no pointerup, sent to what held it, once that turn is over - not a finger's, nor one lost as what held it left the page", async () => {
    const { win, canvas, pressAndLead, ups, stop } = page();
    pressAndLead();
    canvas.dispatchEvent(pageEvent("gotpointercapture", { pointerId: 1, pointerType: "mouse" }));
    canvas.dispatchEvent(pageEvent("lostpointercapture", { pointerId: 1, pointerType: "mouse" }));
    expect(ups()).toHaveLength(0);
    await turn();
    expect(ups()).toEqual([{ type: "pointerup", x: 5, y: 300, button: 0, buttons: 0, ours: true }]);
    // (a finger's capture let go by a pinch: the finger is still down)
    win.pointer("pointerdown", canvas, 100, 100, { pointerId: 7, pointerType: "touch" });
    canvas.dispatchEvent(pageEvent("gotpointercapture", { pointerId: 7, pointerType: "touch" }));
    canvas.dispatchEvent(pageEvent("lostpointercapture", { pointerId: 7, pointerType: "touch" }));
    // (what held it gone from the page: the button is not up for that)
    win.pointer("pointerdown", canvas, 100, 100, { pointerId: 2 });
    canvas.dispatchEvent(pageEvent("gotpointercapture", { pointerId: 2, pointerType: "mouse" }));
    canvas.isConnected = false;
    canvas.dispatchEvent(pageEvent("lostpointercapture", { pointerId: 2, pointerType: "mouse" }));
    await turn();
    expect(ups()).toHaveLength(1);
    stop();
  });

  it("goes on as its capture is taken by another element, or as the pointer is seen with the button still down", async () => {
    const { win, column, canvas, pressAndLead, ups, stop } = page();
    pressAndLead();
    canvas.setPointerCapture(1);
    // (taken from the canvas by the column, in the same turn)
    column.setPointerCapture(1);
    await turn();
    expect(ups()).toHaveLength(0);
    // (let go by the column - its own doing - and the pointer seen held before the turn is over)
    column.releasePointerCapture(1);
    win.pointer("pointermove", null, 50, 50);
    await turn();
    expect(ups()).toHaveLength(0);
    // (its release: the column's, as it holds no capture now: the window's)
    const onWindow: string[] = [];
    win.addEventListener("pointerup", () => onWindow.push("up"), true);
    win.pointer("pointerup", null, 50, 50);
    expect(onWindow).toEqual(["up"]);
    expect(ups()).toHaveLength(0);
    stop();
  });

  it("sends nothing for a press let go where the window heard it, for moves with the button held, for Meno's own moves, or for a finger's", () => {
    const { win, column, canvas, heard, pressAndLead, ups, stop } = page();
    pressAndLead();
    // (a move of Meno's own with no button - the view moved under a still pointer: not the window's word that it is up)
    canvas.dispatchEvent(madeByMeno(pageEvent("pointermove", { pointerId: 1, pointerType: "mouse", buttons: 0, clientX: 9, clientY: 9 })));
    expect(ups()).toHaveLength(0);
    // (let go over the column, beside the canvas)
    win.pointer("pointerup", column, 700, 300);
    win.pointer("pointermove", canvas, 600, 500, { buttons: 0 });
    expect(ups()).toHaveLength(0);
    // (nor once the press is cancelled)
    win.pointer("pointerdown", canvas, 100, 100);
    win.pointer("pointercancel", canvas, 100, 100);
    win.pointer("pointermove", canvas, 600, 500, { buttons: 0 });
    expect(ups()).toHaveLength(0);
    // (nor for a finger, whose lift is always heard)
    win.pointer("pointerdown", canvas, 100, 100, { pointerId: 9, pointerType: "touch" });
    win.pointer("pointermove", canvas, 120, 100, { pointerId: 9, pointerType: "touch", buttons: 0 });
    expect(ups()).toHaveLength(0);
    expect(heard.some((h) => h.ours)).toBe(true);
    stop();
  });

  it("sends its pointerup to the window where what it came down on has left the page, and nothing once no longer watched", () => {
    const { win, canvas, pressAndLead, ups, stop } = page();
    const onWindow: PageEvent[] = [];
    win.addEventListener("pointerup", (e: PageEvent) => onWindow.push(e), true);
    pressAndLead();
    canvas.isConnected = false;
    win.pointer("pointermove", null, 600, 500, { buttons: 0 });
    expect(onWindow).toHaveLength(1);
    expect(onWindow[0].target).toBe(win);
    expect(ups()).toHaveLength(0);
    stop();
    canvas.isConnected = true;
    pressAndLead();
    win.pointer("pointermove", canvas, 600, 500, { buttons: 0 });
    expect(ups()).toHaveLength(0);
  });

  it("is ended where it was last seen as the window is left, after the gesture is let go by its own Escape", () => {
    const { win, canvas, pressAndLead, ups, stop } = page();
    const { st } = editor();
    const order: string[] = [];
    canvas.addEventListener("pointerup", () => order.push("pointerup"));
    const lost = letLostGesturesGo(win as unknown as EventTarget, st, () => order.push("escape"));
    pressAndLead();
    st().setBoxSelect({ active: true, kind: "box", points: [{ x: 0, y: 0 }] });
    st().beginPanHold(1);
    win.dispatchEvent(pageEvent("blur", { bubbles: false }));
    expect(order).toEqual(["escape", "pointerup"]);
    expect(gestureUnderWay(st())).toBe(false);
    expect(ups()).toEqual([{ type: "pointerup", x: 5, y: 300, button: 0, buttons: 0, ours: true }]);
    // (nothing held, nothing under way: the window left again does nothing)
    win.dispatchEvent(pageEvent("blur", { bubbles: false }));
    expect(order).toEqual(["escape", "pointerup"]);
    lost();
    stop();
  });
});
