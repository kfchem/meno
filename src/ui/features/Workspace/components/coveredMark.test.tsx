/**
 * A structure something covers, through the real FigureNotes2D: its one mark at its top right says so - once, whatever covers it - while it
 * is covered, and none in a talk. The mark itself (NotesMark3D) is stood in for by a group holding what it was given.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import FigureNotes2D from "./FigureNotes2D";
import "../../../../testing/slidesThere";

vi.mock("./NotesMark3D", () => ({
  default: (p: { notes: readonly string[]; info?: readonly string[] }) => <group name="notes-mark" userData={{ notes: p.notes, info: p.info ?? [] }} />,
}));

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
  const own = {
    render: none,
    getPixelRatio: () => 1,
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
});

const atom = (id: number, x: number, el = "C") => ({ id, el, x: x * L, y: 0, r: 0.9 });
const box = (id: number, x: number) => ({ id, kind: "rect" as const, x0: (x - 0.4) * L, y0: -0.4 * L, x1: (x + 0.4) * L, y1: 0.4 * L, fill: "#ffe08a" });

/** A page with propan-1-ol in a line, its O at 3 bonds, a box under the O and another under its first carbon. */
async function page() {
  // (the page's timers, as a window has them)
  vi.stubGlobal("window", globalThis);
  const doc = createWorkspaceDocument();
  const model = { atoms: [atom(1, 0), atom(2, 1), atom(3, 2), atom(4, 3, "O")], bonds: [1, 2, 3].map((a) => ({ id: 10 + a, a, b: a + 1, order: 1 })) };
  doc.reset({ ...doc.getState(), model, shapes: [box(20, 3), box(21, 0)], slides: [{ id: 30, x: 0, y: 0, w: 20, h: 15 }], nextId: 100 } as WorkspaceDocument);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  let scene: THREE.Scene | null = null;
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <FigureNotes2D />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const store = storeOf(doc);
  /** What each mark there is says now, those easing out let go. */
  const said = async (f: () => void) => {
    await act(async () => f());
    await act(async () => void (await new Promise((done) => setTimeout(done, 400))));
    const out: unknown[] = [];
    scene?.traverse((o) => void (o.name === "notes-mark" && out.push(o.userData)));
    return out;
  };
  return { doc, store, said };
}

const PART = [{ notes: [], info: ["Part of this structure is covered"] }];

describe("a covered structure on the page", () => {
  it("has one mark that says so, once, while anything covers it", async () => {
    const { doc, store, said } = await page();
    expect(await said(() => undefined)).toEqual([]);
    const order = (shapes: number[], front: boolean) => () => store.getState().orderThings({ shapes }, front);
    expect(await said(order([20], true))).toEqual(PART);
    expect(await said(order([21], true))).toEqual(PART);
    // (one of the two sent back: still covered by the other; both: not)
    expect(await said(order([21], false))).toEqual(PART);
    expect(await said(order([20], false))).toEqual([]);
    // (and with an undo, and the box deleted)
    expect(await said(() => doc.undo())).toEqual(PART);
    expect(await said(() => store.getState().removeShape(20))).toEqual([]);
  }, 30_000);

  it("has none in a talk, and has it again after", async () => {
    const { store, said } = await page();
    expect(await said(() => store.getState().orderThings({ shapes: [20] }, true))).toEqual(PART);
    expect(await said(() => store.getState().present(0))).toEqual([]);
    expect(await said(() => store.getState().endPresenting())).toEqual(PART);
  }, 30_000);
});
