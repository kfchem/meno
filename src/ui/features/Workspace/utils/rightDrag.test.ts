/**
 * A right drag from an atom, its charge or a bond draws an electron-pushing arrow
 * (utils/rightDrag): which presses do - and the head they give - and which
 * move the view as before; and the right press held, from its button going
 * down to its coming up: the menu where it never moved, the arrow begun past
 * the drag's threshold, and no menu after a drag.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, storeOf } from "../store";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { partUnder } from "./labelHits";
import { RIGHT_DRAG_PX, rightDragPush, rightPressDown, rightPressMoved, rightPressUp } from "./rightDrag";

const B = NOMINAL_BOND_LENGTH;

/** C-C and an O radical beside them, and a store over them. */
function drawn() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(B, 0, "C");
  const bond = st().addBond(a, b, 1);
  const o = st().addAtom(3 * B, 0, "O");
  st().setRadicals([o], true);
  return { doc, store, st, a, b, bond, o };
}

const right = { button: 2, buttons: 2, ctrlKey: false, pointerType: "mouse" };

describe("which right presses draw an electron-pushing arrow", () => {
  it("on an atom: from it, a full head; on an atom with an unpaired electron: a fishhook; on a bond: from it, a full head", () => {
    const { store, st, a, bond, o } = drawn();
    expect(st().model.atoms.find((x) => x.id === o)?.radical).toBe("doublet");
    store.setState({ hovered: { atomId: a, bondId: null } });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { atom: a }, half: false });
    store.setState({ hovered: { atomId: o, bondId: null } });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { atom: o }, half: true });
    store.setState({ hovered: { atomId: null, bondId: bond } });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { bond }, half: false });
    // (an atom before a bond, as the menu is the atom's)
    store.setState({ hovered: { atomId: a, bondId: bond } });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { atom: a }, half: false });
  });

  it("a triplet's two unpaired electrons give a fishhook too; a singlet's paired ones a full head", () => {
    const { store, st, o } = drawn();
    store.setState((s) => ({ model: { ...s.model, atoms: s.model.atoms.map((x) => (x.id === o ? { ...x, radical: "triplet" as const } : x)) }, hovered: { atomId: o, bondId: null } }));
    expect(rightDragPush(st(), right, false)?.half).toBe(true);
    store.setState((s) => ({ model: { ...s.model, atoms: s.model.atoms.map((x) => (x.id === o ? { ...x, radical: "singlet" as const } : x)) } }));
    expect(rightDragPush(st(), right, false)?.half).toBe(false);
  });

  it("on an atom's charge, its radical's dots with it: from the atom, as from the atom itself - a fishhook where it has an unpaired electron", () => {
    const { store, st, a, b, bond, o } = drawn();
    // (the mark the pointer is on, not the atom or the bond lit before it)
    store.setState({ hovered: { atomId: b, bondId: bond }, hoveredMark: { atom: a, kind: "charge" } });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { atom: a }, half: false });
    store.setState({ hovered: { atomId: null, bondId: null }, hoveredMark: { atom: o, kind: "charge" } });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { atom: o }, half: true });
    // (on a Mac a Ctrl-press on it too)
    expect(rightDragPush(st(), { button: 0, buttons: 1, ctrlKey: true, pointerType: "mouse" }, true)).toEqual({ from: { atom: o }, half: true });
    // (a mark of an atom gone: none)
    store.setState({ hoveredMark: { atom: 999, kind: "charge" } });
    expect(rightDragPush(st(), right, false)).toBeNull();
  });

  it("on the tail of an electron-pushing arrow leaving an atom - its lone pair's dots there - from the atom; not on its line, middle or head, a bond's tail, nor an arrow between atoms", () => {
    const { store, st, a, b, bond, o } = drawn();
    const electrons = { id: 7, kind: "electrons" as const, ends: [{ atom: o }, { bond }] };
    const fromBond = { id: 8, kind: "electrons" as const, ends: [{ bond }, { atom: o }] };
    const link = { id: 9, kind: "link" as const, ends: [{ atom: a }, { atom: b }] };
    store.setState({ relations: [electrons, fromBond, link], hovered: { atomId: null, bondId: null }, hoveredPush: 7, hoveredPushGrip: "from" });
    expect(rightDragPush(st(), right, false)).toEqual({ from: { atom: o }, half: true });
    for (const grip of [null, "middle", "to"] as const) {
      store.setState({ hoveredPushGrip: grip });
      expect(rightDragPush(st(), right, false)).toBeNull();
    }
    store.setState({ hoveredPush: 8, hoveredPushGrip: "from" });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ hoveredPush: 9, hoveredPushGrip: "from" });
    expect(rightDragPush(st(), right, false)).toBeNull();
  });

  it("on a bond or an atom that an arrow's handle, its line or a bracket lies over: from the bond or the atom; beside them, none - the view's drag", () => {
    const { store, st, a, b, bond, o } = drawn();
    const from = (x: number, y: number) => rightDragPush(st(), right, false, () => partUnder(store, { x, y }));
    const push = { id: 7, kind: "electrons" as const, ends: [{ bond }, { atom: a }] };
    const link = { id: 8, kind: "link" as const, ends: [{ atom: a }, { atom: b }] };
    store.setState({ relations: [push, link], shapes: [{ id: 9, kind: "brackets", x0: -B, y0: -B, x1: B / 2, y1: B }], hovered: { atomId: null, bondId: null } });
    const over = [
      { hoveredPush: 7, hoveredPushGrip: "middle" },
      { hoveredPush: 7, hoveredPushGrip: "to" },
      { hoveredPush: 7, hoveredPushGrip: "from" },
      { hoveredPush: 7, hoveredPushGrip: null },
      { hoveredPush: 8, hoveredPushGrip: null },
      { hoveredPush: null, hoveredPushGrip: null, hoveredShape: 9 },
      { hoveredPush: null, hoveredPushGrip: null, hoveredShape: null, hoveredMark: { unit: 1 } },
    ] as const;
    for (const lit of over) {
      store.setState({ ...lit });
      // (on the bond's middle, and as far off its line as it is taken hold of: 0.16 of a bond)
      expect(from(B / 2, 0)).toEqual({ from: { bond }, half: false });
      expect(from(B / 2, 0.15 * B)).toEqual({ from: { bond }, half: false });
      expect(from(B / 2, 0.17 * B)).toBeNull();
      // (an atom before its bond, as far as its ring: 0.26 of a bond; one with an unpaired electron, a fishhook)
      expect(from(0.25 * B, 0)).toEqual({ from: { atom: a }, half: false });
      expect(from(3 * B, 0.25 * B)).toEqual({ from: { atom: o }, half: true });
      expect(from(3 * B, 0.27 * B)).toBeNull();
    }
    // (an R or S over it is no electrons', whatever is under it; and a rectangle, or nothing, takes the view as before)
    store.setState({ hoveredMark: { atom: a, kind: "stereo" } });
    expect(from(0, 0)).toBeNull();
    store.setState({ hoveredMark: null, shapes: [{ id: 9, kind: "rect", x0: -B, y0: -B, x1: B / 2, y1: B }], hoveredShape: 9 });
    expect(from(B / 2, 0)).toBeNull();
  });

  it("none on an R or S, nor on an E or Z - no electrons' marks - even with the atom or the bond lit", () => {
    const { store, st, a, bond } = drawn();
    store.setState({ hovered: { atomId: a, bondId: null }, hoveredMark: { atom: a, kind: "stereo" } });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ hovered: { atomId: null, bondId: bond }, hoveredMark: { bond } });
    expect(rightDragPush(st(), right, false)).toBeNull();
  });

  it("none on empty space, on a reaction arrow, on a molecule in 3D or its value, during a talk or a gesture", () => {
    const { store, st, a } = drawn();
    store.setState({ hovered: { atomId: null, bondId: null } });
    expect(rightDragPush(st(), right, false)).toBeNull();
    const arrow = st().addArrow(0, -3 * B);
    store.setState({ hovered: { atomId: null, bondId: null }, hoveredArrow: arrow });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ hovered: { atomId: a, bondId: null }, hoveredArrow: null });
    expect(rightDragPush(st(), right, false)).not.toBeNull();
    store.setState({ hovered3d: { id: 1 } });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ hovered3d: null, hoveredMeasure3d: { id: 1, measure: 1 } });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ hoveredMeasure3d: null, presenting: {} as never });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ presenting: null, moveDrag: { ...st().moveDrag, active: true } });
    expect(rightDragPush(st(), right, false)).toBeNull();
    store.setState({ moveDrag: { ...st().moveDrag, active: false } });
    expect(rightDragPush(st(), right, false)).not.toBeNull();
  });

  it("none for the main button, the middle one, a pen's button or a press with another button held; on a Mac, a Ctrl-press is a right press", () => {
    const { store, st, a } = drawn();
    store.setState({ hovered: { atomId: a, bondId: null } });
    expect(rightDragPush(st(), { button: 0, buttons: 1 }, false)).toBeNull();
    expect(rightDragPush(st(), { button: 1, buttons: 4 }, false)).toBeNull();
    expect(rightDragPush(st(), { ...right, pointerType: "pen" }, false)).toBeNull();
    expect(rightDragPush(st(), { ...right, buttons: 3 }, false)).toBeNull();
    // (Ctrl and the main button: on a Mac the system's right-click, elsewhere a click that adds to the selection)
    expect(rightDragPush(st(), { button: 0, buttons: 1, ctrlKey: true }, true)).toEqual({ from: { atom: a }, half: false });
    expect(rightDragPush(st(), { button: 0, buttons: 1, ctrlKey: true }, false)).toBeNull();
  });
});

describe("a right press held", () => {
  const at = (x: number, y: number) => ({ clientX: x, clientY: y });
  const toWorld = (x: number, y: number) => ({ x: x / 10, y: -y / 10 });

  it("let go where it came down: the menu, and no arrow", () => {
    const { store, st, a } = drawn();
    store.setState({ hovered: { atomId: a, bondId: null } });
    const r = rightPressDown<string>({ ...right, ...at(100, 100) }, st(), true, false);
    expect(r).toMatchObject({ button: 2, down: true, moved: false, push: { from: { atom: a }, half: false } });
    r!.pending = () => "the atom's menu";
    // (a wobble no larger than the threshold is no drag)
    rightPressMoved(r, at(100 + RIGHT_DRAG_PX, 100), store, toWorld);
    expect(r!.moved).toBe(false);
    expect(st().pushDraw).toBeNull();
    const open = rightPressUp(r, { button: 2 }, store);
    expect(open?.()).toBe("the atom's menu");
    expect(st().pushDraw).toBeNull();
  });

  it("moved past the threshold from an atom: its arrow begun, once, the button held - and no menu as it comes up", () => {
    const { store, st, a } = drawn();
    store.setState({ hovered: { atomId: a, bondId: null } });
    const r = rightPressDown<string>({ ...right, ...at(100, 100) }, st(), true, false);
    r!.pending = () => "the atom's menu";
    rightPressMoved(r, at(100 + RIGHT_DRAG_PX + 1, 100), store, toWorld);
    expect(r!.moved).toBe(true);
    expect(st().pushDraw).toEqual({ from: { atom: a }, half: false, pointer: { x: 10.5, y: -10 }, to: null, held: 2 });
    // (once: later moves are the drawing's own)
    st().setPushDraw({ ...st().pushDraw!, pointer: { x: 20, y: -10 }, to: { atom: a } });
    rightPressMoved(r, at(300, 140), store, toWorld);
    expect(st().pushDraw).toMatchObject({ pointer: { x: 20, y: -10 }, to: { atom: a } });
    expect(rightPressUp(r, { button: 2 }, store)).toBeNull();
  });

  it("from empty space, moved: no arrow, and no menu - the view's drag", () => {
    const { store, st } = drawn();
    store.setState({ hovered: { atomId: null, bondId: null } });
    const r = rightPressDown<string>({ ...right, ...at(100, 100) }, st(), true, false);
    expect(r?.push).toBeNull();
    r!.pending = () => "the page's menu";
    rightPressMoved(r, at(130, 100), store, toWorld);
    expect(st().pushDraw).toBeNull();
    expect(rightPressUp(r, { button: 2 }, store)).toBeNull();
  });

  it("off the canvas - over a card - an atom lit under it draws nothing", () => {
    const { store, st, a } = drawn();
    store.setState({ hovered: { atomId: a, bondId: null } });
    expect(rightPressDown<string>({ ...right, ...at(100, 100) }, st(), false, false)?.push).toBeNull();
  });

  it("a Ctrl-press on a Mac: held as a right press where it draws, its menu as it comes up; elsewhere none held", () => {
    const { store, st, a } = drawn();
    const ctrl = { button: 0, buttons: 1, ctrlKey: true, pointerType: "mouse", ...at(100, 100) };
    store.setState({ hovered: { atomId: a, bondId: null } });
    const r = rightPressDown<string>(ctrl, st(), true, true);
    expect(r).toMatchObject({ button: 0, push: { from: { atom: a } } });
    r!.pending = () => "the atom's menu";
    expect(rightPressUp(r, { button: 2 }, store)).toBeNull();
    expect(rightPressUp(r, { button: 0 }, store)?.()).toBe("the atom's menu");
    store.setState({ hovered: { atomId: null, bondId: null } });
    expect(rightPressDown<string>(ctrl, st(), true, true)).toBeNull();
    // (and a main press is never one, nor on Windows a Ctrl-click)
    store.setState({ hovered: { atomId: a, bondId: null } });
    expect(rightPressDown<string>({ ...ctrl, ctrlKey: false }, st(), true, true)).toBeNull();
    expect(rightPressDown<string>(ctrl, st(), true, false)).toBeNull();
  });

  it("its arrow still drawn as the button comes up - the drawing never heard it: put down where it last found an end, one step; or let go", () => {
    const { doc, store, st, a, o } = drawn();
    store.setState({ hovered: { atomId: a, bondId: null } });
    const r = rightPressDown<string>({ ...right, ...at(100, 100) }, st(), true, false);
    rightPressMoved(r, at(120, 100), store, toWorld);
    st().setPushDraw({ ...st().pushDraw!, to: { atom: o } });
    rightPressUp(r, { button: 2 }, store);
    expect(st().pushDraw).toBeNull();
    expect(st().relations).toHaveLength(1);
    expect(st().relations[0]).toMatchObject({ kind: "electrons", ends: [{ atom: a }, { atom: o }] });
    doc.undo();
    expect(st().relations).toHaveLength(0);
    const again = rightPressDown<string>({ ...right, ...at(100, 100) }, st(), true, false);
    rightPressMoved(again, at(120, 100), store, toWorld);
    rightPressUp(again, { button: 2 }, store);
    expect(st().pushDraw).toBeNull();
    expect(st().relations).toHaveLength(0);
  });
});
