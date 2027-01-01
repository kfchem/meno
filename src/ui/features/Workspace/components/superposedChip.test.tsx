/**
 * The chip superposed structures share, as it is hung (SuperposedChip3D): under them, and - a drawing brought there, or they over one -
 * beside them, eased there and back; the structures' own chips told where it hangs all the way.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { SuperposedGlide } from "../utils/superposedGlide";
import { chipsUnder } from "../workflow/selectionSet";
import { BETWEEN } from "../workflow/look";
import { molecule, moved } from "../../../../lib/chem/superpose.fixtures";
import SuperposedChip3D from "./SuperposedChip3D";

// (the chip itself, drawn with WebGL)
vi.mock("./PlacedFramesChip", () => ({ default: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const bent = molecule([["O", [1.4, 0.2, -0.4]], ["C", [0, 0, 0]], ["C", [-0.5, 0.3, 1.42]], ["N", [-0.1, -0.8, 2.3]]], [[0, 1, 1], [1, 2, 1], [2, 3, 1]]);
const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
});

/** Two structures laid on each other, seen 6 wide and 4 high about (`x`, 0), as `stand` says. */
async function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => addMolecules3d(d, [bent, moved(bent)].map((s) => ({ atoms: s.atoms, bonds: s.bonds, at: { x: 0, y: 0 } }) as Omit<Molecule3D, "id">)));
  await store.getState().superpose3d(1, [2]);
  const laid = store.getState().molecules3d;
  const glide = new SuperposedGlide();
  const stand = (x: number) => laid.forEach((m) => glide.lows.set(m.id, { x, y: -2, top: 2, x0: x - 3, x1: x + 3 }));
  stand(0);
  const none = () => undefined;
  const element = { style: {}, addEventListener: none, removeEventListener: none };
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, shadowMap: {}, domElement: element, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  const canvas = { ...element, width: 800, height: 600 } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <SuperposedChip3D laid={laid} frames={{}} glide={glide} open={false} />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let clock = 0;
  const foot = () => ({ ...glide.feet.get(laid[0].superposed!.id)! });
  /** Where it hangs in each of `n` frames of the page. */
  const frames = async (n: number) => {
    const seen: { x: number; y: number }[] = [];
    for (let k = 0; k < n; k++) {
      clock += 1000 / 60;
      await act(async () => state.advance(clock / 1000));
      seen.push(foot());
    }
    return seen;
  };
  const draw = (x: number, y: number) => doc.edit("draw", (d) => ({ ...d, model: { atoms: [{ id: 900, x, y, el: "C" }], bonds: [] } }) as never);
  return { frames, draw, stand, size: chipsUnder(laid[0], laid, {}), foot };
}

describe("the chip superposed structures share", () => {
  it("hangs under them, goes beside them eased as a drawing is brought there, and back as it is taken away", async () => {
    const p = await page();
    expect((await p.frames(1))[0]).toEqual({ x: 0, y: -2 });
    p.draw(0, -2 - p.size.high / 2);
    const way = await p.frames(150);
    const last = way[way.length - 1];
    // (right of them: a gap, and half of itself, its middle at theirs)
    const right = { x: 3 + BETWEEN + p.size.wide / 2, y: p.size.high / 2 };
    expect(last.x).toBeCloseTo(right.x, 2);
    expect(last.y).toBeCloseTo(right.y, 2);
    // (never more than a fifth of the way in a frame)
    const steps = way.map((q, i) => Math.hypot(q.x - (way[i - 1]?.x ?? 0), q.y - (way[i - 1]?.y ?? -2)));
    expect(Math.max(...steps)).toBeLessThan(Math.hypot(right.x, right.y + 2) / 5);
    expect(steps[0]).toBeGreaterThan(0);
    p.draw(40, 40);
    const back = (await p.frames(150)).slice(-1)[0];
    expect([back.x, back.y]).toEqual([expect.closeTo(0, 2), expect.closeTo(-2, 2)]);
  });

  it("goes along with them at once as they are dragged, and beside them where they come over a drawing", async () => {
    const p = await page();
    p.draw(20, -2 - p.size.high / 2);
    await p.frames(3);
    p.stand(5);
    expect((await p.frames(1))[0]).toEqual({ x: 5, y: -2 });
    p.stand(20);
    await p.frames(150);
    expect(p.foot().x).toBeCloseTo(20 + 3 + BETWEEN + p.size.wide / 2, 2);
  });
});
