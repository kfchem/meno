/**
 * The page in step with the column over it and a panel beside it
 * (./coverLayer `followRoom`): each step told, as the browser tells it, and
 * what the canvas has drawn before the screen shows it read off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { RootState } from "@react-three/fiber";
import { createStore } from "zustand/vanilla";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { backBeforeRoom, followRoom } from "./coverLayer";
import { besideColumn, letViewGoalGo, setViewDriven, setViewGoal, tookViewRelaid, viewGoalOf } from "./viewGoal";
import { roomAsked, roomFreed } from "../menuRoom";

const W = 1200;
const COLUMN = 440;

/** A chain of `n` carbons across the page, its middle at (`x`, 0), `step` apart: a structure seen as wide as it is. */
const chain = (n: number, step: number, x = 0): Model => ({
  atoms: Array.from({ length: n }, (_, i) => ({ id: i + 1, x: x + (i - (n - 1) / 2) * step, y: 0, el: "C" })),
  bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: 100 + i, a: i + 1, b: i + 2, order: 1 as const })),
}) as Model;

/** A page with `model` on it, its canvas 1200 by 800 at a zoom of 40, its frames counted. */
function page(model: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  if (model.atoms.length) store.getState().appendModel(model);
  const cam = new THREE.OrthographicCamera(-600, 600, 400, -400, 0.1, 100);
  cam.zoom = 40;
  const drawn: { cover: number; w: number; x: number; zoom: number }[] = [];
  const asked = { within: false, frames: 0 };
  const root = createStore<Pick<RootState, "camera" | "size" | "frameloop" | "internal" | "clock" | "advance" | "invalidate">>()((_, get) => ({
    camera: cam as unknown as RootState["camera"],
    size: { width: W, height: 800, top: 0, left: 0 },
    frameloop: "demand",
    internal: { active: true, frames: 0 } as RootState["internal"],
    clock: new THREE.Clock() as RootState["clock"],
    // (as the canvas's own loop has it: one asked for within a frame counted, then one fewer)
    advance: () => {
      drawn.push({ cover: store.getState().cover, w: get().size.width, x: cam.position.x, zoom: cam.zoom });
      if (asked.within) get().internal.frames = 1;
      get().internal.frames = Math.max(0, get().internal.frames - 1);
    },
    invalidate: () => void asked.frames++,
  }));
  const letGo = followRoom(store, root as unknown as Parameters<typeof followRoom>[1]);
  /** One step told: what is drawn by the time the screen shows it. */
  const step = async (cover: number, width = root.getState().size.width) => {
    const before = drawn.length;
    if (width !== root.getState().size.width) root.setState({ size: { width, height: 800, top: 0, left: 0 } });
    store.getState().setCover(cover);
    await Promise.resolve();
    return drawn.slice(before);
  };
  const open = (to = COLUMN) => store.setState({ textsOpen: true, textShown: 1, columnWidth: to });
  return { store, cam, root, drawn, asked, step, open, letGo };
}

let now = 0;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("window", { innerWidth: W, innerHeight: 840 });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** How the column's width goes as it opens, a frame at a time. */
const opening = [4, 60, 170, 300, 410, 440];

describe("the column opening, a frame at a time", () => {
  it("has each step drawn before the screen shows it, once, the page moved by half of it", async () => {
    const p = page(chain(5, 1));
    p.open();
    for (const c of opening) {
      const drawn = await p.step(c);
      expect(drawn).toHaveLength(1);
      expect(drawn[0].cover).toBe(c);
      expect(drawn[0].x).toBeCloseTo(c / 2 / 40);
      expect(drawn[0].zoom).toBe(40);
      // (the view's owner takes it up from there)
      expect(tookViewRelaid(p.cam)).toBe(true);
      now += 16;
    }
    // (nothing left to ease once it is there)
    expect(viewGoalOf(p.cam)).toBeUndefined();
    expect(p.asked.frames).toBe(0);
  });

  it("asks for the frame after, where something drawn is still on its way - and is not drawn while its tab is behind", async () => {
    const p = page(chain(5, 1));
    p.open();
    p.asked.within = true;
    await p.step(100);
    expect(p.asked.frames).toBe(1);
    p.root.setState({ frameloop: "never" });
    expect(await p.step(0)).toHaveLength(0);
    expect(p.cam.position.x).toBeCloseTo(0);
  });

  it("keeps whole a structure seen whole, and gives the view back as it shuts", async () => {
    // (28 across of the 30 seen: 1120 of 1200 pixels, 760 left beside the column)
    const p = page(chain(29, 1));
    p.open();
    for (const c of opening) {
      const [f] = await p.step(c);
      const right = (14 - f.x) * f.zoom + W / 2;
      const left = (-14 - f.x) * f.zoom + W / 2;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(W - c);
      now += 16;
    }
    expect(p.cam.zoom).toBeLessThan(40);
    now += 5000;
    p.store.setState({ textsOpen: false });
    for (const c of [...opening].reverse().slice(1)) await p.step(c);
    await p.step(0);
    expect(p.cam.zoom).toBe(40);
    expect(p.cam.position.x).toBe(0);
  });

  it("takes the view, in step with it, to where a PDF read is beside it", async () => {
    const p = page({ atoms: [], bonds: [] } as unknown as Model);
    p.open();
    setViewGoal(p.cam, besideColumn({ x: -10, y: 4, zoom: 20 }));
    let last = Infinity;
    for (const c of opening) {
      const [f] = await p.step(c);
      // (how far there, as the column is)
      expect((40 / f.zoom) ** (1 / (c / COLUMN))).toBeCloseTo(2);
      expect(p.cam.position.y).toBeCloseTo((4 * c) / COLUMN);
      expect(f.zoom).toBeLessThan(last);
      last = f.zoom;
      now += 16;
    }
    expect(p.cam.position.x).toBeCloseTo(-10 + COLUMN / 2 / 20);
  });

  it("carries a view on its way elsewhere along, as far from there on the screen as it was", async () => {
    const p = page(chain(5, 1));
    p.open();
    setViewGoal(p.cam, { x: 5, y: 0, zoom: 40 });
    await p.step(200);
    expect(p.cam.position.x).toBeCloseTo(200 / 2 / 40);
    expect(viewGoalOf(p.cam)!.x).toBeCloseTo(5 + 200 / 2 / 40);
  });

  it("leaves the view alone while a talk drives it", async () => {
    const p = page(chain(5, 1));
    setViewDriven(p.cam, true);
    await p.step(300);
    expect(p.cam.position.x).toBe(0);
    setViewDriven(p.cam, false);
  });
});

describe("a panel opening beside the canvas", () => {
  it("has the canvas drawn at each width before the screen shows it, a structure seen whole kept so, and given back", async () => {
    const p = page(chain(29, 1));
    for (const w of [1190, 1050, 880, 800]) {
      const drawn = await p.step(0, w);
      expect(drawn).toHaveLength(1);
      expect(drawn[0].w).toBe(w);
      expect(28 * drawn[0].zoom).toBeLessThanOrEqual(w);
      now += 16;
    }
    now += 5000;
    for (const w of [900, 1100, W]) await p.step(0, w);
    expect(p.cam.zoom).toBe(40);
    expect(p.cam.position.x).toBe(0);
  });

  it("has it drawn once for all that changed at once: the canvas narrower, and the column with it", async () => {
    const p = page(chain(5, 1));
    p.open();
    await p.step(COLUMN);
    now += 5000;
    const drawn = await p.step(400, 1100);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toMatchObject({ cover: 400, w: 1100 });
  });

  it("leaves the size of the page as it is where the window itself is made smaller", async () => {
    const p = page(chain(29, 1));
    vi.stubGlobal("window", { innerWidth: 800, innerHeight: 840 });
    await p.step(0, 800);
    expect(p.cam.zoom).toBe(40);
  });

  it("opened by a menu's row, has the room the menu took given back all the same", async () => {
    const p = page(chain(29, 1));
    const size = { width: 800, height: 800 };
    // (the menu moved the view along; its row opens the panel; it shuts)
    const start = { x: 0, y: 0, zoom: 40 };
    const menus = roomAsked(null, { at: start }, { x: 2, y: -3, zoom: 40 });
    p.cam.position.set(2, -3, 10);
    for (const w of [1100, 900, 800]) await p.step(0, w);
    // (28 across cut at the left as the menu had it: whole again, where it was before)
    const back = backBeforeRoom(p.store.getState(), p.cam, size, (from) => roomFreed(menus, { at: from }))!;
    expect(back.y).toBeCloseTo(0);
    expect((-14 - back.x) * back.zoom + 400).toBeGreaterThanOrEqual(0);
    expect((14 - back.x) * back.zoom + 400).toBeLessThanOrEqual(800);
    setViewGoal(p.cam, back);
    p.cam.position.set(back.x, back.y, 10);
    p.cam.zoom = back.zoom;
    letViewGoalGo(p.cam);
    now += 5000;
    for (const w of [900, W]) await p.step(0, w);
    expect({ x: p.cam.position.x, y: p.cam.position.y, zoom: p.cam.zoom }).toEqual(start);
  });
});
