/**
 * What a molecule's surface is given to be drawn by (Molecules3D): the same grid however often the page is drawn, so that it is one surface
 * and worked out once; the value a hand drags its slider to, told from a step; and a talk's, whole.
 */
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactElement, type RefObject } from "react";
import { createRoot, extend } from "@react-three/fiber";
import type { Grid } from "../../../../lib/calc/results";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import type { Molecule3D } from "../store/types";
import Molecules3D from "./Molecules3D";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
type Given = { surface: Grid | null; surfaceIso?: number; surfaceAtOnce?: boolean; surfaceDragged: RefObject<{ id: number; iso: number } | null>; list?: ReactElement<{ onIso: (iso: number, dragged: boolean) => void }> };
const given = vi.hoisted(() => [] as unknown[]);
vi.mock("./Molecule3DView", async (whole) => ({ ...(await whole<object>()), default: (p: unknown) => (given.push(p), null) }));
const last = () => given[given.length - 1] as Given;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = { render: none, getPixelRatio: () => 1, shadowMap: {}, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

let unmount = async () => {};
afterEach(async () => {
  await unmount();
  vi.unstubAllGlobals();
});

it("is the same grid each time the page is drawn, follows a hand but not a step, and is whole in a talk", async () => {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const surface = { origin: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], counts: [2, 2, 2], values: btoa("\0".repeat(32)), signed: true };
  const molecule = { id: 1, at: { x: 0, y: 0 }, atoms: [{ el: "C", x: 0, y: 0, z: 0 }], bonds: [], calc: { results: [{ on: "list", id: "k", group: "Orbitals", label: "Orbitals", columns: [], rows: [{ cells: [], surface }] }] } } as unknown as Molecule3D;
  doc.edit("place", (d) => ({ ...d, molecules3d: [molecule], nextMolecule3dId: 2 }));
  store.getState().openList3d(1, "k");
  store.getState().chooseRow3d(1, 0);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const draw = (style = STYLE_3D) =>
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Molecules3D style={style} />
      </EditorProvider>,
    );
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    draw();
  });
  unmount = () => act(async () => void root.unmount());
  const grid = last().surface;
  expect(grid?.counts).toEqual([2, 2, 2]);
  const times = given.length;
  await act(async () => draw({ ...STYLE_3D, surfacePlus: "#123456" }));
  expect(given.length).toBeGreaterThan(times);
  expect(last().surface).toBe(grid);
  expect(last().surfaceAtOnce).toBe(false);
  await act(async () => last().list!.props.onIso(0.02, true));
  expect(last().surfaceIso).toBe(0.02);
  expect(last().surfaceDragged.current).toEqual({ id: 1, iso: 0.02 });
  await act(async () => last().list!.props.onIso(0.03, false));
  expect(last().surfaceIso).toBe(0.03);
  expect(last().surfaceDragged.current).toBeNull();
  await act(async () => store.setState({ presenting: { at: 0 } }));
  expect(last().surfaceAtOnce).toBe(true);
});
