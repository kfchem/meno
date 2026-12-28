import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnZoomContext, drawnZoomOf, useDrawnLayout } from "./drawnLayoutContext";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Atom, Model } from "../store/types";
import { dropOutcome } from "../utils/dropOutcome";
import { chairDrawing, seenPlaces } from "../projections/chair";
import { DrawnLayoutProvider } from "./DrawnLayout";
import MovePreview2D from "./MovePreview2D";

// A longer group of a chair dragged by its first atom, drawn: the page's own preview and layout, frames run by hand. The known answer is the
// drop's (projections/groupDragged.test): while it is dragged the whole group is drawn, at every frame in its own shape, and comes to rest where the drop puts it.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get: (target, key) => (key === "then" || typeof key === "symbol" ? undefined : key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler)),
    apply: () => undefined,
  };
  const listen = { addEventListener: none, removeEventListener: none };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, ...listen }, xr: { enabled: false, isPresenting: false, setAnimationLoop: none, ...listen } }, handler);
}

let unmount: (() => Promise<void>) | null = null;
afterEach(async () => {
  await unmount?.();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("an ethyl dragged from equatorial to axial: its CH3 drawn with it at every frame, and at rest where the drop puts it", async () => {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const d = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
  const root = d.atoms[0];
  const [eq, ax] = ["equatorial", "axial"].map((kind) => seenPlaces(d, 0).find((p) => p.free.kind === kind)!.place);
  const atom = (id: number, at: { x: number; y: number }) => ({ id, el: "C", r: 0.9, x: at.x, y: at.y }) as Atom;
  const out = Math.atan2(eq.y - root.y, eq.x - root.x) + Math.PI / 3;
  const model: Model = {
    atoms: [...d.atoms, atom(50, eq), atom(51, { x: eq.x + L * Math.cos(out), y: eq.y + L * Math.sin(out) })],
    bonds: [...d.bonds, { id: 150, a: root.id, b: 50, order: 1 }, { id: 151, a: 50, b: 51, order: 1 }],
  };
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 1000 });
  const st = () => storeOf(doc).getState();
  let seen = new Map<number, { x: number; y: number }>();
  const Seen = () => {
    seen = new Map(useDrawnLayout().atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
    return null;
  };
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const r3f = createRoot(canvas);
  await act(async () => {
    await r3f.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    r3f.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
          <DrawnLayoutProvider>
            <MovePreview2D />
            <Seen />
          </DrawnLayoutProvider>
        </DrawnZoomContext.Provider>
      </EditorProvider>,
    );
  });
  unmount = () => act(async () => void r3f.unmount());
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const frame = async () => {
    clock += 1000 / 60;
    await act(async () => three.advance(clock / 1000));
  };
  const apart = (p: number, q: number) => Math.hypot(seen.get(p)!.x - seen.get(q)!.x, seen.get(p)!.y - seen.get(q)!.y);
  const near = { x: ax.x + 0.2 * L, y: ax.y + 0.3 * L };
  await frame();
  await act(async () => st().beginMoveDrag(50, { x: eq.x, y: eq.y }));
  await frame();
  await act(async () => st().updateMovePointer(near.x, near.y));
  let most = 0;
  let last = seen.get(51)!;
  for (let n = 0; n < 120; n++) {
    await frame();
    // (its shape: a bond from its CH2 to its CH3, and the angle there, 120 degrees)
    expect(apart(50, 51), `frame ${n}`).toBeCloseTo(L, 6);
    expect(apart(root.id, 51), `frame ${n}`).toBeCloseTo(Math.sqrt(3) * L, 3);
    most = Math.max(most, Math.hypot(seen.get(51)!.x - last.x, seen.get(51)!.y - last.y));
    last = seen.get(51)!;
    for (const a of d.atoms) expect(seen.get(a.id)).toEqual({ x: a.x, y: a.y });
  }
  // (eased, no jump: of the 2.7 bonds its CH3 goes in all, never more than one in a frame)
  expect(most).toBeLessThan(L);
  const drop = dropOutcome(model, 50, near, { x: 0, y: 0 }, false);
  if (!("move" in drop)) throw new Error(JSON.stringify(drop));
  for (const p of [{ id: 50, ...drop.move }, ...drop.along!]) expect(Math.hypot(seen.get(p.id)!.x - p.x, seen.get(p.id)!.y - p.y), `atom ${p.id}`).toBeLessThan(0.02 * L);
  // (held still: eased to the pointer, whole)
  await act(async () => st().setMoveMode("free"));
  for (let n = 0; n < 60; n++) await frame();
  expect(Math.hypot(seen.get(50)!.x - near.x, seen.get(50)!.y - near.y)).toBeLessThan(1e-3);
  expect(apart(50, 51)).toBeCloseTo(L, 6);
  // (nothing under it is lit, and nothing moved in the drawing itself)
  await act(async () => st().setHoveredFromId(51));
  expect(st().hovered.atomId).toBeNull();
  expect(st().model).toEqual(model);
});
