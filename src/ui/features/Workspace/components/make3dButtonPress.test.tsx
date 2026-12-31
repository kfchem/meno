/**
 * A press on the 3D button of a selection (Make3dButton2D): let go on it, it
 * makes the selection in 3D as the menu's *3D structure* does - the function
 * handed down, once, with the selection's atoms - and the selection stays as
 * it was; let go off it, it makes nothing.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, events, extend, useThree, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import Make3dButton2D from "./Make3dButton2D";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { make3dButtonAt, onMake3dButton } from "./make3dButton";
import { seenBox } from "./keepInView";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
// (what is seen of it - its face, its shadow and its letters - is not drawn here: only what takes the press)
vi.mock("../pageGl/PageIcons", () => ({ default: () => null }));
vi.mock("../pageGl/PageShapes", () => ({ default: () => null }));

const asked = vi.hoisted(() => ({ made: 0 }));
vi.mock("../chem/blocks3d", async (own) => {
  const real = await own<typeof import("../chem/blocks3d")>();
  return { ...real, structuresMade: (...of: Parameters<typeof real.structuresMade>) => (asked.made++, real.structuresMade(...of)) };
});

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
    clientWidth: 800,
    clientHeight: 600,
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
});

/**
 * A benzene drawn and selected whole, the canvas's middle on its 3D button; `make3d` what the button is handed. `part`: all but
 * one of its atoms selected instead, the canvas's middle where the button stands for it whole.
 */
async function benzeneSelected(part = false, kept = false) {
  // (the window's own listeners kept, as the button's press listens for its release there)
  const onWindow = new Map<string, Listener[]>();
  const frame = { requestAnimationFrame: () => 0, cancelAnimationFrame: () => undefined };
  vi.stubGlobal("window", {
    addEventListener: (type: string, f: Listener) => onWindow.set(type, [...(onWindow.get(type) ?? []), f]),
    removeEventListener: (type: string, f: Listener) => onWindow.set(type, (onWindow.get(type) ?? []).filter((g) => g !== f)),
    setTimeout,
    clearTimeout,
    ...frame,
  });
  for (const [k, f] of Object.entries(frame)) vi.stubGlobal(k, f);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const ids = Array.from({ length: 6 }, (_, i) => st().addAtom(L * Math.sin((i * Math.PI) / 3), L * Math.cos((i * Math.PI) / 3), "C"));
  ids.forEach((a, i) => st().addBond(a, ids[(i + 1) % 6], i % 2 ? 1 : 2));
  st().selectAll();
  expect(st().sel.atoms.size).toBe(6);
  const at = make3dButtonAt(st().model, st().sel.atoms, { molecules: [], sel3d: new Set(), style: STYLE_3D, turns: {}, frames: {} })!;
  expect(at).not.toBeNull();
  if (part) st().toggleAtomSel(ids[0]);
  const selected = new Set(st().sel.atoms);
  expect(selected.size).toBe(part ? 5 : 6);
  const make3d = vi.fn();
  const listeners = new Map<string, Listener[]>();
  // (the page's pointer events heard on the canvas, as R3F connects them)
  const canvas = { style: {}, width: 800, height: 600, addEventListener: (type: string, f: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), f]), removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  let three: RootState | null = null;
  function Held() {
    three = useThree();
    return null;
  }
  function Button() {
    return <Make3dButton2D make3d={make3d} />;
  }
  await act(async () => {
    await root.configure({ gl: nothingDrawn(listeners) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, events });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Held />
        <Button />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  // (the camera over the button, the canvas's middle on its middle; nothing is drawn, so the places are brought up to date by hand)
  const { camera, scene } = three!;
  camera.position.set(at.x, at.y, camera.position.z);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  // (the view cut off over the button's own place, as under a tab bar: zoomed so that the benzene fills it, the button above its top)
  let py = 300;
  if (kept) {
    const cam = camera as THREE.OrthographicCamera;
    cam.zoom = 100;
    cam.position.set(at.x, 0, cam.position.z);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    for (let i = 1; i <= 200; i++) await act(async () => three!.advance(i * 50));
    scene.updateMatrixWorld(true);
    const view = seenBox(cam, 800, 600, 0)!;
    expect(at.y).toBeGreaterThan(view.y1);
    // (where it is drawn, as the page takes a press there: the rows of the screen on it, at the middle of its column)
    const rows: number[] = [];
    for (let y = 0; y < 600; y++) if (onMake3dButton(store, { x: at.x, y: cam.position.y + (300 - y) / cam.zoom })) rows.push(y);
    expect(rows.length).toBeGreaterThan(0);
    py = (rows[0] + rows[rows.length - 1]) / 2;
    // (drawn inside the view, not over its top edge where its natural place is)
    expect(cam.position.y + (300 - py) / cam.zoom).toBeLessThan(view.y1);
  }
  const event = (type: string, x: number) => ({ type, button: 0, buttons: type === "pointerup" ? 0 : 1, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, clientX: x, clientY: py, offsetX: x, offsetY: py, pointerId: 1, pointerType: "mouse", timeStamp: 1, stopPropagation: () => undefined, preventDefault: () => undefined });
  const fire = (type: string, x: number) =>
    act(() => {
      for (const f of listeners.get(type) ?? []) f(event(type, x));
      for (const f of [...(onWindow.get(type) ?? [])]) f(event(type, x));
    });
  /** A press on the button's middle, moved to `x` on the screen and let go there. */
  const press = (x = 400) => {
    fire("pointerdown", 400);
    if (x !== 400) fire("pointermove", x);
    fire("pointerup", x);
  };
  return { st, store, selected, make3d, press, seen: () => py };
}

describe("a press on the 3D button of a selection", () => {
  it("let go on it, calls what it is handed once with the selection's atoms, and the selection stays as it was", async () => {
    const { st, selected, make3d, press } = await benzeneSelected();
    press();
    expect(make3d).toHaveBeenCalledTimes(1);
    expect(new Set(make3d.mock.calls[0][0] as Iterable<number>)).toEqual(selected);
    expect(new Set(st().sel.atoms)).toEqual(selected);
    // (and the view was held from panning under it, and given back)
    expect(st().panHold.active).toBeFalsy();
  });

  it("pressed, left and let go off it, calls nothing", async () => {
    const { st, selected, make3d, press } = await benzeneSelected();
    press(700);
    expect(make3d).not.toHaveBeenCalled();
    expect(new Set(st().sel.atoms)).toEqual(selected);
  });

  it("with a part of the structure selected, a press where the button stands for it whole is no press on the button", async () => {
    const { make3d, press } = await benzeneSelected(true);
    press();
    expect(make3d).not.toHaveBeenCalled();
  });

  it("where the view has brought it in from over its top edge, a press on it where it is drawn is its press", async () => {
    const { make3d, press } = await benzeneSelected(false, true);
    press();
    expect(make3d).toHaveBeenCalledTimes(1);
  });

  it("asks which structures it stands for once, however often its place is worked out anew", async () => {
    const { st, store } = await benzeneSelected();
    const was = asked.made;
    for (let k = 0; k < 3; k++) await act(async () => store.setState({ frames3d: { ...st().frames3d } }));
    expect(asked.made).toBe(was);
    await act(async () => void st().addAtom(20, 20, "C"));
    expect(asked.made).toBeGreaterThan(was);
  });
});
