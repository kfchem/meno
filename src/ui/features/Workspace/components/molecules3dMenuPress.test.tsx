/**
 * A press on a molecule in 3D that asks for the menu (Molecules3D): on a Mac
 * a Ctrl-click is the system's own right-click, so it leaves the atoms
 * chosen in the molecule as they are and turns nothing - the menu it opens
 * measures them. Elsewhere a Ctrl-click takes the molecule into the
 * selection, as before.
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

/** A chain of three carbons in 3D, its middle atom in the middle of the canvas, its three atoms chosen. */
async function chainChosen() {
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
  for (const atom of [0, 1, 2]) store.getState().chooseAtom3d(id, atom);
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
  /** A press of the main button on the middle atom, with Ctrl held, dragged `by` px and let go. */
  const ctrlClick = (by = 0) => {
    const at = (type: string, x: number) => ({ type, button: 0, buttons: type === "pointerup" ? 0 : 1, ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, clientX: x, clientY: 300, pointerId: 1, pointerType: "mouse", timeStamp: 1, stopPropagation: () => undefined, preventDefault: () => undefined });
    const fire = (type: string, x: number) => act(() => void (listeners.get(type) ?? []).forEach((f) => f(at(type, x))));
    fire("pointerdown", 400);
    if (by) fire("pointermove", 400 + by);
    fire("pointerup", 400 + by);
  };
  return { st: () => store.getState(), id, ctrlClick };
}

describe("a press that asks for the menu", () => {
  it("is the secondary button anywhere, and a Ctrl-click on a Mac only", () => {
    expect(asksForMenu({ button: 2 }, false)).toBe(true);
    expect(asksForMenu({ button: 2 }, true)).toBe(true);
    expect(asksForMenu({ button: 0, ctrlKey: true }, true)).toBe(true);
    expect(asksForMenu({ button: 0, ctrlKey: true }, false)).toBe(false);
    expect(asksForMenu({ button: 0 }, true)).toBe(false);
  });

  it("on a Mac, a Ctrl-click on an atom chosen in a molecule in 3D leaves the three chosen, selects nothing and turns nothing", async () => {
    const { st, id, ctrlClick } = await chainChosen();
    // (the press is on the molecule: what the menu it asks for is of)
    ctrlClick();
    expect(st().hovered3d?.id).toBe(id);
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
    expect(st().sel3d.size).toBe(0);
    // (dragged, as a Ctrl-press held a little: no turn)
    ctrlClick(60);
    expect(st().turns3d[id]).toBeUndefined();
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
  });

  it("elsewhere, a Ctrl-click on a molecule in 3D takes it into the selection, as before, the atoms chosen in it as they were", async () => {
    platform.mac = false;
    const { st, id, ctrlClick } = await chainChosen();
    ctrlClick();
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
  });
});
