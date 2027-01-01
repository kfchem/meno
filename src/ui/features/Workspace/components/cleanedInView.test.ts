/** What was seen whole before a Clean-up is shown whole after it (./cleanedInView), and the view stays otherwise. */
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { drawnAheadOf } from "../utils/drawnAhead";
import { cleanedInView } from "./cleanedInView";
import { heard } from "./pressHeld";

/** How many structures' boxes were worked out. */
const boxes = vi.hoisted(() => ({ made: 0 }));
vi.mock("../chem/blocks3d", async (original) => {
  const real = await original<typeof import("../chem/blocks3d")>();
  return { ...real, boxOf: (...of: Parameters<typeof real.boxOf>) => (boxes.made++, real.boxOf(...of)) };
});

/** A chain of `n` carbons from id `from` on, `step` apart, its middle at (`x`, `y`). */
const chain = (n: number, step: number, x = 0, y = 0, from = 1): Model => ({
  atoms: Array.from({ length: n }, (_, i) => ({ id: from + i, x: x + (i - (n - 1) / 2) * step, y, el: "C" })),
  bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: 1000 + from + i, a: from + i, b: from + i + 1, order: 1 as const })),
}) as Model;

/** A page with `model` on it, seen 30 wide and 20 high (1200 by 800 pixels at a zoom of 40) about `x`, `cover` pixels of its right side under the column. */
function page(model: Model, { x = 0, cover = 0 } = {}) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  store.getState().appendModel(model);
  if (cover) store.getState().setCover(cover);
  const cam = new THREE.OrthographicCamera(-600, 600, 400, -400, 0.1, 100);
  cam.zoom = 40;
  cam.position.x = x;
  const n = store.getState().showRequest?.n ?? 0;
  const asked = () => cleanedInView(store, cam, { clientWidth: 1200, clientHeight: 800 });
  /** The structures drawn wider about their own middle, as a Clean-up draws them. */
  const widened = (by: number) => {
    const { model: m } = store.getState();
    store.setState({ model: { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * by })) } });
  };
  const show = () => ((store.getState().showRequest?.n ?? 0) > n ? store.getState().showRequest!.box : null);
  return { doc, store, cam, asked, widened, show };
}

describe("a Clean-up that draws a structure wider", () => {
  it("cut by the canvas's edge: shown whole", () => {
    const p = page(chain(20, 1));
    const done = p.asked();
    p.widened(2);
    done();
    expect(p.show()!.x0).toBeLessThanOrEqual(-19);
    expect(p.show()!.x1).toBeGreaterThanOrEqual(19);
  });

  it("where each will lie is worked out before it is put on, a structure a step, and taken as it is then: only for what is put on, and only till it is done", () => {
    const [a, b] = [chain(20, 1), chain(4, 1, 0, 8, 101)];
    const p = page({ atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] } as Model);
    const done = p.asked();
    const { model: m } = p.store.getState();
    const next = { ...m, atoms: m.atoms.map((x) => ({ ...x, x: x.x * 1.7 })) };
    boxes.made = 0;
    const steps = drawnAheadOf(p.doc)!(next);
    for (let was = 0; !steps.next().done; was = boxes.made) expect(boxes.made - was).toBeLessThanOrEqual(1);
    expect(boxes.made).toBe(2);
    p.store.setState({ model: next });
    done();
    expect(boxes.made).toBe(2);
    expect(p.show()!.x0).toBeLessThanOrEqual(-16);
    expect(drawnAheadOf(p.doc)).toBeUndefined();
  });

  it("another page than the one made ready is looked at as it is", () => {
    const p = page(chain(20, 1));
    const done = p.asked();
    const { model: m } = p.store.getState();
    for (const _ of drawnAheadOf(p.doc)!({ ...m, atoms: m.atoms.map((x) => ({ ...x, x: x.x * 9 })) }));
    p.widened(2);
    boxes.made = 0;
    done();
    expect(boxes.made).toBe(1);
    expect(p.show()!.x1).toBeLessThan(25);
  });

  it("whole still: the view stays, and so it does where nothing was drawn", () => {
    const p = page(chain(20, 1));
    p.asked()();
    const done = p.asked();
    p.widened(1.2);
    done();
    expect(p.show()).toBeNull();
  });

  it("cut by the column alone: shown whole", () => {
    const p = page(chain(16, 1), { cover: 200 });
    const done = p.asked();
    // (12 to each side: within the canvas's 15, past the 10 the column leaves)
    p.widened(1.6);
    done();
    expect(p.show()).not.toBeNull();
  });

  it("not seen whole before: the view stays", () => {
    const p = page(chain(20, 1), { x: 10 });
    const done = p.asked();
    p.widened(2);
    done();
    expect(p.show()).toBeNull();
  });

  it("another structure seen whole is shown with it, one not seen whole is not", () => {
    const [a, b, off] = [chain(20, 1), chain(4, 1, 0, 8, 101), chain(4, 1, 30, -6, 201)];
    const p = page({ atoms: [...a.atoms, ...b.atoms, ...off.atoms], bonds: [...a.bonds, ...b.bonds, ...off.bonds] } as Model);
    const done = p.asked();
    p.widened(1.7);
    done();
    expect(p.show()!.x0).toBeLessThanOrEqual(-16);
    expect(p.show()!.y1).toBeGreaterThanOrEqual(8);
    expect(p.show()!.y0).toBeGreaterThan(-6);
    expect(p.show()!.x1).toBeLessThan(40);
  });

  it("a key pressed or a button held meanwhile: the view is the chemist's", () => {
    const p = page(chain(20, 1));
    const done = p.asked();
    p.widened(2);
    heard({ type: "keydown" });
    done();
    expect(p.show()).toBeNull();
    const q = page(chain(20, 1));
    heard({ type: "pointerdown", buttons: 1 });
    const then = q.asked();
    q.widened(2);
    then();
    heard({ type: "pointerup", buttons: 0 });
    expect(q.show()).toBeNull();
  });

  it("with no canvas yet: nothing", () => {
    const p = page(chain(20, 1));
    const done = cleanedInView(p.store, null, null);
    p.widened(2);
    done();
    expect(p.show()).toBeNull();
  });
});
