/**
 * The orbitals through the real Lobes2D, each drawn on the level of the page it lies on: one on an atom on its structure's, one brought to
 * the front on its own; of one selected its light and its handle lie over everything, and so does one in hand over the page. The light
 * of a reaction arrow selected (Arrows2D) lies over everything too.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactNode } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { levelOfObject } from "../pageGl/levels";
import { EditorProvider, storeOf } from "../store";
import { DRAFT_ORBITAL, newOrbital } from "../utils/orbitals";
import Arrows2D from "./Arrows2D";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import Lobes2D from "./Lobes2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get: (target, key) => (key === "then" || typeof key === "symbol" ? undefined : key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler)),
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

const lobes = (id: number, where: object) => ({ id, kind: "orbital", ends: [], shape: { form: "p", way: 90 }, ...where });

/** Two carbons on level 1, an orbital on each - the second brought over them - and one free, on none; an arrow on level 1. */
async function page(drawnIn: ReactNode = <Lobes2D />) {
  vi.stubGlobal("window", globalThis);
  const doc = createWorkspaceDocument();
  const atoms = [0, 1].map((i) => ({ id: i + 1, el: "C", x: i * L, y: 0, r: 0.9, level: 1 }));
  const relations = [lobes(5, { ends: [{ atom: 1 }] }), lobes(6, { ends: [{ atom: 2 }], level: 2 }), lobes(7, { at: { x: 9 * L, y: 0 } })];
  doc.reset({ ...doc.getState(), model: { atoms, bonds: [{ id: 3, a: 1, b: 2, order: 1 }] }, relations, arrows: [{ id: 1, x: 12 * L, y: 0, angle: 0, length: 3 * L, level: 1 }], nextId: 100, nextRelationId: 8, nextArrowId: 2 } as unknown as WorkspaceDocument);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const layout = { zoom: 1, texts: [], circles: [], lines: [], polys: [], fills: [], under: [] };
  const zoom = drawnZoomOf(20);
  const drawn = { atoms, bonds: [{ a: 0, b: 1, order: 1 }], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), laidAt: 1, layout } as unknown as DrawnLayout;
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnZoomContext.Provider value={zoom}>
          <DrawnLayoutContext.Provider value={drawn}>
            {drawnIn}
          </DrawnLayoutContext.Provider>
        </DrawnZoomContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const fiber = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; advance(t: number): void } } }>).get(canvas)!.store.getState();
  let t = 0;
  /** What is drawn and lit of the orbital `id`: the levels its lobes, its light and its handle lie on. */
  const levels = (id: number) => {
    const hit = fiber.scene.getObjectByName(`orbital-${id}`)!;
    const all = new Set<number | null>();
    hit.parent!.traverse((o) => void ((o as THREE.Mesh).isMesh && o.visible && all.add(levelOfObject(o))));
    const tip = fiber.scene.getObjectByName(`orbital-${id}-tip`);
    return { all: [...all], tip: tip ? levelOfObject(tip) : undefined };
  };
  /** Some frames gone by. */
  const run = () => act(async () => { for (let i = 0; i < 40; i++) fiber.advance((t += 0.05)); });
  return { store: storeOf(doc), scene: fiber.scene, levels, run };
}

describe("an orbital on the page", () => {
  it("lies on its structure's level, on its own where it has one, and free on none", async () => {
    const { levels } = await page();
    expect([5, 6, 7].map((id) => levels(id))).toEqual([{ all: [1], tip: undefined }, { all: [2], tip: undefined }, { all: [0], tip: undefined }]);
  });

  it("selected, is lit and has its handle over everything, its lobes where they lie", async () => {
    const { store, levels, run } = await page();
    await act(async () => store.getState().selectPushes([5]));
    await run();
    const l = levels(5);
    expect(new Set(l.all)).toEqual(new Set([null, 1]));
    expect(l.tip).toBeNull();
  });

  it("in hand over the page is over everything on it; on an atom, as it will lie there", async () => {
    const { store, scene, run } = await page();
    const drafted = async (where: object) => {
      const orbital = { ...newOrbital("p", DRAFT_ORBITAL), ...where };
      await act(async () => store.setState({ orbitalDraft: { orbital, relations: [...store.getState().relations, orbital], free: false } } as never));
      await run();
      const named = new Set([5, 6, 7].flatMap((id) => { const g = scene.getObjectByName(`orbital-${id}`)!.parent!; const own: THREE.Object3D[] = []; g.traverse((o) => void own.push(o)); return own; }));
      const its = new Set<number | null>();
      scene.traverse((o) => void ((o as THREE.Mesh).isMesh && o.visible && !named.has(o) && its.add(levelOfObject(o))));
      return [...its];
    };
    expect(await drafted({ at: { x: 4 * L, y: 0 } })).toEqual([null]);
    expect(await drafted({ ends: [{ atom: 1 }], at: undefined })).toEqual([1]);
  });
});

describe("a reaction arrow selected", () => {
  it("is lit over what covers it, as if under the ink, its line staying on its level", async () => {
    const { store, scene, run } = await page(<Arrows2D />);
    /** The level of each thing drawn that is seen, and whether it is blended as under the ink. */
    const seen = () => {
      const out = new Set<string>();
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.Material) : null;
        if (m && o.visible && m.opacity > 0) out.add(`${levelOfObject(o)}${m.userData.underInk ? " under the ink" : ""}`);
      });
      return [...out].sort();
    };
    await run();
    expect(seen()).toEqual(["1"]);
    await act(async () => store.getState().selectArrows([1]));
    await run();
    expect(seen()).toContain("null under the ink");
    expect(seen()).toContain("1");
    expect(seen()).not.toContain("1 under the ink");
  });
});
