/**
 * A press on a molecule in 3D that asks for the menu (Molecules3D): on a Mac
 * a Ctrl-click is the system's own right-click, so it leaves the atoms
 * selected in the molecule as they are and turns nothing - the menu it opens
 * measures them - and notes the atom it is on, what the menu is about.
 * Elsewhere a Ctrl-click takes the molecule into the selection, as before.
 * And the clicks of 3D, as they were: each click on an atom selects it or
 * lets it go; a drag turns a molecule not selected whole; a double-click
 * puts the selection back as it was before its first click.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { asksForMenu } from "../../../../lib/doc/shortcuts";
import Molecules3D from "./Molecules3D";

const platform = vi.hoisted(() => ({ mac: true }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return {
    ...real,
    get IS_MAC() {
      return platform.mac;
    },
  };
});
vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Listener = (e: unknown) => void;

/** A renderer that draws nothing, its canvas keeping what listens to it. */
function nothingDrawn(listeners: Map<string, Listener[]>): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = {
    style: {},
    dataset: {},
    addEventListener: (type: string, f: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), f]),
    removeEventListener: none,
    setPointerCapture: none,
    releasePointerCapture: none,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  };
  const own = { render: none, getPixelRatio: () => 1, shadowMap: {}, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  platform.mac = true;
});

/** A chain of three carbons in 3D, its middle atom in the middle of the canvas, its three atoms selected (or `chosen`). */
async function chainChosen(chosen: number[] = [0, 1, 2]) {
  const frame = { requestAnimationFrame: () => 0, cancelAnimationFrame: () => undefined };
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, ...frame });
  for (const [k, f] of Object.entries(frame)) vi.stubGlobal(k, f);
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) =>
    addMolecule3d(d, {
      atoms: [
        { el: "C", x: -1.5, y: 0, z: 0 },
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "C", x: 1.5, y: 0, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
      ],
      at: { x: 0, y: 0 },
    }),
  );
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().molecules3d[0].id;
  for (const atom of chosen) store.getState().chooseAtom3d(id, atom);
  const listeners = new Map<string, Listener[]>();
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(listeners) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Molecules3D style={STYLE_3D} />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  /** A press on the middle atom - of the main button, Ctrl held or not, or of the secondary - dragged `by` px and let go. */
  const press = (by = 0, how: { ctrl?: boolean; button?: number } = {}) => {
    const button = how.button ?? 0;
    const at = (type: string, x: number) => ({ type, button, buttons: type === "pointerup" ? 0 : button === 2 ? 2 : 1, ctrlKey: !!how.ctrl, metaKey: false, shiftKey: false, altKey: false, clientX: x, clientY: 300, pointerId: 1, pointerType: "mouse", timeStamp: 1, stopPropagation: () => undefined, preventDefault: () => undefined });
    const fire = (type: string, x: number) => act(() => void (listeners.get(type) ?? []).forEach((f) => f(at(type, x))));
    fire("pointerdown", 400);
    // (a drag: the first move takes the press up, the next turns or moves)
    if (by) fire("pointermove", 400 + by / 2);
    if (by) fire("pointermove", 400 + by);
    fire("pointerup", 400 + by);
  };
  const ctrlClick = (by = 0) => press(by, { ctrl: true });
  /** The page's double-click, on the middle atom, after its two clicks. */
  const dblclick = () => act(() => void (listeners.get("dblclick") ?? []).forEach((f) => f({ type: "dblclick", button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, clientX: 400, clientY: 300, stopPropagation: () => undefined })));
  return { store, st: () => store.getState(), id, ctrlClick, press, dblclick };
}

describe("a press that asks for the menu", () => {
  it("is the secondary button anywhere, and a Ctrl-click on a Mac only", () => {
    expect(asksForMenu({ button: 2 }, false)).toBe(true);
    expect(asksForMenu({ button: 2 }, true)).toBe(true);
    expect(asksForMenu({ button: 0, ctrlKey: true }, true)).toBe(true);
    expect(asksForMenu({ button: 0, ctrlKey: true }, false)).toBe(false);
    expect(asksForMenu({ button: 0 }, true)).toBe(false);
  });

  it("on a Mac, a Ctrl-click on an atom selected in a molecule in 3D leaves the three selected, the molecule not, turns nothing and notes the atom", async () => {
    const { st, id, ctrlClick } = await chainChosen();
    // (the press is on the molecule: what the menu it asks for is of - on its middle atom)
    ctrlClick();
    expect(st().hovered3d?.id).toBe(id);
    expect(st().pressed3d).toEqual({ id, atom: 1, bond: null });
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
    expect(st().sel3d.size).toBe(0);
    // (dragged, as a Ctrl-press held a little: no turn)
    ctrlClick(60);
    expect(st().turns3d[id]).toBeUndefined();
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
  });

  it("elsewhere, a Ctrl-click on a molecule in 3D takes it into the selection, as before, the atoms selected in it let go", async () => {
    platform.mac = false;
    const { st, id, ctrlClick } = await chainChosen();
    ctrlClick();
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toBeNull();
  });

  it("a right press notes the atom it is on, and changes no selection by itself", async () => {
    platform.mac = false;
    const { st, id, press } = await chainChosen([0, 2]);
    press(0, { button: 2 });
    expect(st().pressed3d).toEqual({ id, atom: 1, bond: null });
    expect(st().chosen3d).toEqual({ id, atoms: [0, 2], bonds: [] });
    expect(st().sel3d.size).toBe(0);
  });
});

describe("the clicks on a molecule in 3D, as they were", () => {
  it("a click on an atom selects it after those clicked before, in their order, and another lets it go - the drawing's selection let go", async () => {
    const { st, id, press } = await chainChosen([2, 0]);
    press();
    expect(st().chosen3d).toEqual({ id, atoms: [2, 0, 1], bonds: [] });
    press();
    expect(st().chosen3d).toEqual({ id, atoms: [2, 0], bonds: [] });
    // (a drawing's atom selected, then a click on the atom in 3D: the drawing's let go)
    const a = st().addAtom(100, 100, "C");
    st().clickSelectAtom(a);
    expect(st().chosen3d).toBeNull();
    press();
    expect(st().chosen3d).toEqual({ id, atoms: [1], bonds: [] });
    expect(st().sel.atoms.size).toBe(0);
  });

  it("a drag turns a molecule not selected whole, with atoms selected in it, and leaves them selected", async () => {
    const { st, id, press } = await chainChosen([0, 2]);
    press(60);
    expect(st().turns3d[id]).toBeDefined();
    expect(st().chosen3d).toEqual({ id, atoms: [0, 2], bonds: [] });
  });

  it("a double-click switches its look and puts the selection back as it was before its first click - the drawing's too", async () => {
    const { st, id, press, dblclick } = await chainChosen([]);
    const a = st().addAtom(100, 100, "C");
    st().clickSelectAtom(a);
    const look = st().molecules3d[0].look ?? "primary";
    press();
    press();
    dblclick();
    expect(st().molecules3d[0].look ?? "primary").not.toBe(look);
    expect([...st().sel.atoms]).toEqual([a]);
    expect(st().chosen3d).toBeNull();
    // (atoms selected in it before: those again)
    st().clearSel();
    st().chooseAtom3d(id, 0);
    press();
    press();
    dblclick();
    expect(st().chosen3d).toEqual({ id, atoms: [0], bonds: [] });
  });
});
