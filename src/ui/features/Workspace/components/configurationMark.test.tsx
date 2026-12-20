/**
 * A change of configuration an edit made, through the real FigureNotes2D and the drawing's watch (configuration/watch): the structure's
 * one mark at its top right says it - its words given to the mark for its tip - while the structure is as the edit left it, and nothing
 * else is drawn of it; the mark goes with an undo. The mark itself (NotesMark3D) is stood in for by a group holding what it was given.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { watchConfiguration } from "../configuration/watch";
import FigureNotes2D from "./FigureNotes2D";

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

/** (R)-butan-2-ol drawn flat, its OH on a wedge toward the viewer: C2 (id 1), its methyl (2), its ethyl's CH2 (3) and CH3 (5), its OH (4). */
function butanol(): Model {
  const p = (deg: number, r = L) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
  const at = (id: number, q: { x: number; y: number }, el = "C") => ({ id, ...q, r: 0.9, el });
  const c3 = p(330);
  return {
    atoms: [at(1, p(0, 0)), at(2, p(210)), at(3, c3), at(4, p(90), "O"), at(5, { x: c3.x + L * Math.cos(Math.PI / 6), y: c3.y + L * Math.sin(Math.PI / 6) })],
    bonds: [
      { id: 10, a: 1, b: 2, order: 1 },
      { id: 11, a: 1, b: 3, order: 1 },
      { id: 12, a: 1, b: 4, order: 1, stereo: "up", narrow: 1 },
      { id: 13, a: 3, b: 5, order: 1 },
    ],
  };
}

describe("a change of configuration on the page", () => {
  it("is said by its structure's one mark, its words for the tip, and the mark goes with the undo", async () => {
    // (the page's timers, as a window has them)
    vi.stubGlobal("window", globalThis);
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: butanol(), nextId: 100 });
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene: THREE.Scene | null = null;
    /** What each mark drawn now was given to say, and anything else drawn in the scene. */
    const drawn = () => {
      const marks: { notes: readonly string[]; info: readonly string[] }[] = [];
      let other = 0;
      scene?.traverse((o) => {
        if (o.name === "notes-mark") marks.push(o.userData as { notes: readonly string[]; info: readonly string[] });
        else if (o !== scene && !(o as THREE.Group).isGroup) other++;
      });
      return { marks, other };
    };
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
    const stop = watchConfiguration(store, doc);
    expect(drawn().marks).toEqual([]);
    // (the methyl dragged across the C2-C3 bond: R to S)
    await act(async () => void store.getState().moveAtoms([{ id: 2, x: L * 0.9, y: L * 0.5 }], "drag-1"));
    await act(async () => void (await vi.waitFor(() => expect(store.getState().configurationNotes).toHaveLength(1), { timeout: 20_000 })));
    expect(drawn()).toEqual({ marks: [{ notes: ["C2: R, now S"], info: [] }], other: 0 });
    // (undone: the configuration back, the mark told it says nothing - it eases out - and then let go)
    await act(async () => void doc.undo());
    expect(drawn().marks).toEqual([{ notes: [], info: [] }]);
    await act(async () => void (await new Promise((done) => setTimeout(done, 400))));
    expect(drawn().marks).toEqual([]);
    stop();
  }, 30_000);
});
