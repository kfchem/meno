/**
 * The molecules of large result sets, shown one at a time in their frames
 * (HeldViews3D): drawn into a scene without WebGL, each molecule counted
 * as it is drawn; and turned by a drag, as the page's own molecules are.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { addStep } from "../workflow/model";
import { LARGE_SET } from "../workflow/entries";
import { heldViewId, viewShown } from "../workflow/heldView";
import { placeResults, type RunWith } from "../workflow/run";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import HeldViews3D from "./HeldViews3D";
import { macWindow } from "../../../../test/macCtrl";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));

// (each molecule and each stack chip drawn, and what it was told)
const drawn = vi.hoisted(() => ({ molecules: [] as Record<string, unknown>[], chips: [] as Record<string, unknown>[], mounted: [] as number[] }));
vi.mock("./Molecule3DView", async () => {
  const { useEffect } = await import("react");
  function Molecule3DView(p: Record<string, unknown>) {
    drawn.molecules.push(p);
    // (each one that comes to stand, once, however often it is drawn again)
    const id = (p.m as { id: number }).id;
    useEffect(() => {
      drawn.mounted.push(id);
    }, [id]);
    return null;
  }
  return { default: Molecule3DView };
});
vi.mock("./StackChip3D", () => ({
  default: (p: Record<string, unknown>) => {
    drawn.chips.push(p);
    return null;
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// (the window and the canvas, as far as a pointer needs them)
let win: PointerPage;
let canvasPart: Part;
beforeEach(() => {
  win = new PointerPage(800, 600);
  canvasPart = win.part(win.part());
  vi.stubGlobal("window", win);
});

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
  const own = { render: none, getPixelRatio: () => 1, domElement: canvasPart, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const lastOf = <T,>(xs: T[]): T => xs[xs.length - 1];
const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  drawn.molecules.length = 0;
  drawn.chips.length = 0;
  drawn.mounted.length = 0;
  vi.unstubAllGlobals();
});

const extentOf: RunWith["extentOf"] = () => ({ x0: -1, x1: 1, y0: -1, y1: 1 });
const water = (k: number): Omit<Molecule3D, "id" | "at"> => ({
  atoms: [
    { el: "O", x: k / 100, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
});

/** A page with a step's result set of `n` molecules, drawn as the views are: the store and the set. */
async function page(n: number, make: (k: number) => Omit<Molecule3D, "id" | "at"> = water, holds: "molecules" | "conformers" = "molecules") {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("run", (d) => {
    const s = addStep(d, "optimise", 0, 0, {}, "xtb");
    return placeResults(s, s.steps![0], { molecules: Array.from({ length: n }, (_, k) => make(k)), rest: [], holds }, { extentOf });
  });
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const stereoFont = { size: 1, units: "world" as const, family: "Arial", parentheses: false, gap: 0.35 };
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <HeldViews3D style={STYLE_3D} hover={null} onHover={() => {}} onTurning={() => {}} stereoFont={stereoFont} />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  return { doc, store, st: () => store.getState(), set: store.getState().sets[0] };
}

describe("the molecules of a large result set, on a page", () => {
  it("are drawn one at a time: 51 held, one molecule drawn, its stack chip saying which of how many", async () => {
    const { set } = await page(LARGE_SET + 1);
    expect(set.collection).toHaveLength(51);
    expect(drawn.mounted).toEqual([heldViewId(set.id, 0)]);
    expect(new Set(drawn.molecules.map((p) => (p.m as Molecule3D).id))).toEqual(new Set([heldViewId(set.id, 0)]));
    expect(new Set(drawn.chips.map((p) => (p.shown as Molecule3D).id)).size).toBe(1);
    expect([drawn.chips[0].index, drawn.chips[0].count]).toEqual([0, 51]);
    // (it is not a molecule of the page's, selected, moved or deleted: nothing of it selected or following a move)
    expect([drawn.molecules[0].selected, drawn.molecules[0].following]).toEqual([false, false]);
  });

  it("draw as many as a page lays out, none: a set of 50 molecules is the page's own", async () => {
    await page(LARGE_SET);
    expect(drawn.mounted).toHaveLength(0);
    expect(drawn.molecules).toHaveLength(0);
    expect(drawn.chips).toHaveLength(0);
  });

  it("go over to the next as the stack chip is slid: the next one drawn, the one let go of going out", async () => {
    const { st, set } = await page(118);
    expect(drawn.mounted).toHaveLength(1);
    drawn.molecules.length = 0;
    drawn.mounted.length = 0;
    const onShow = lastOf(drawn.chips).onShow as (k: number) => void;
    await act(async () => onShow(2));
    expect(st().heldShown).toEqual({ [set.id]: 2 });
    // (the view of molecule 3, and the view of molecule 1 as it goes out: each drawn, and no more)
    const ids = drawn.molecules.map((p) => `${(p.m as Molecule3D).id}:${(p.swap as { dir: string } | undefined)?.dir ?? "-"}`);
    expect(new Set(ids)).toEqual(new Set([`${heldViewId(set.id, 2)}:in`, `${heldViewId(set.id, 0)}:out`]));
    expect(drawn.mounted.sort()).toEqual([heldViewId(set.id, 0), heldViewId(set.id, 2)].sort());
    expect(lastOf(drawn.chips).index).toBe(2);
    // (and a slider dragged to the one it is on, or past the end: nothing goes over)
    const before = drawn.molecules.length;
    await act(async () => (lastOf(drawn.chips).onShow as (k: number) => void)(2));
    await act(async () => (lastOf(drawn.chips).onShow as (k: number) => void)(500));
    expect(drawn.molecules.length).toBe(before);
    expect(st().heldShown[set.id]).toBe(2);
  });

  it("show each conformer set at its lowest, and at the one picked, whatever is done to the page after", async () => {
    const set3 = (k: number): Omit<Molecule3D, "id" | "at"> => ({ ...water(k), frames: [1, 2].map((f) => [0, 0, f, 0.76, 0.59, f, -0.76, 0.59, f]), energies: [-76, -76.002, -76.001], numbers: [1, 2, 3], conformerSet: true });
    const { doc, st, set } = await page(LARGE_SET + 1, set3, "conformers");
    const seen = () => lastOf(drawn.molecules).frame;
    expect(seen()).toBe(1);
    for (const picked of [2, 0]) {
      await act(async () => (lastOf(drawn.molecules).onFrame as (f: number) => void)(picked));
      expect(seen()).toBe(picked);
      await act(async () => void st().addCaption(`picked ${picked}`, 90, picked));
      expect(st().captions).toHaveLength(picked ? 1 : 2);
      expect(st().frames3d[heldViewId(set.id, 0)]).toBe(picked);
    }
    // (the step run again, the set holding other molecules: at the lowest of what it holds now)
    const again = Array.from({ length: LARGE_SET + 1 }, (_, k) => ({ ...set3(k), energies: [-76, -76.001, -76.002] }));
    await act(async () => void doc.edit("run again", (d) => placeResults(d, d.steps![0], { molecules: again, rest: [], holds: "conformers" }, { extentOf })));
    expect(st().sets[0].id).toBe(set.id);
    expect(seen()).toBe(2);
  });

  it("show a conformer set's molecule with its own frames chip hanging under the stack chip, and the compound's letter in the stack's", async () => {
    const conformers = (k: number) => ({ ...water(k), conformerSet: true, frames: [water(k + 1).atoms.flatMap((a) => [a.x, a.y, a.z])] });
    const { set } = await page(LARGE_SET + 2, conformers, "conformers");
    const p = lastOf(drawn.molecules);
    expect((p.m as Molecule3D).conformerSet).toBe(true);
    // (not told it is stacked: the frames chip is the molecule's own, a row lower than the stack chip)
    expect(p.stacked).toBeUndefined();
    expect(p.chipDrop as number).toBeGreaterThan(0);
    expect((drawn.chips[0].shown as Molecule3D).title).toBe("compound a");
    expect(set.collection).toHaveLength(52);
  });
});

describe("a view's molecule under the pointer", () => {
  /** A drag from the view's first atom, 60 px across, `before` its button comes up; `keys` held in it. */
  async function turned(keys: Record<string, unknown> = {}, before?: () => void) {
    const { st, set } = await page(LARGE_SET + 1);
    const id = heldViewId(set.id, 0);
    const { at } = drawn.molecules[0].m as Molecule3D;
    const send = (type: string, dx: number) => act(() => void win.pointer(type, canvasPart, 400 + at.x + dx, 300 - at.y, keys));
    send("pointerdown", 0);
    send("pointermove", 30);
    send("pointermove", 60);
    const during = st().turns3d[id];
    before?.();
    send("pointermove", 90);
    send("pointerup", 90);
    return { st, id, during };
  }
  const escape = () => {
    const e = pageEvent("keydown", { key: "Escape" });
    act(() => void canvasPart.dispatchEvent(e));
    return e.defaultPrevented;
  };

  it("is turned by a drag, and turned back by Escape in it, following the pointer no more", async () => {
    const plain = await turned();
    expect(plain.st().turns3d[plain.id]).toBeDefined();
    expect(plain.st().turns3d[plain.id]).not.toEqual(plain.during);
    let taken = false;
    const back = await turned({}, () => void (taken = escape()));
    expect(back.during).toBeDefined();
    expect(taken).toBe(true);
    expect(back.st().turns3d[back.id]).toEqual([0, 0, 0, 1]);
    // (nothing held: Escape is the page's own again)
    expect(escape()).toBe(false);
  });

  it("is not turned by a Mac's Ctrl-press, which asks for the menu - and is by one elsewhere", async () => {
    const off = macWindow(win, canvasPart);
    const mac = await turned({ ctrlKey: true });
    expect(mac.st().turns3d[mac.id]).toBeUndefined();
    off();
    const other = await turned({ ctrlKey: true });
    expect(other.st().turns3d[other.id]).toBeDefined();
  });
});

describe("what a view's stack chip says of its molecule", () => {
  const m = (extra: Partial<Molecule3D>) => ({ ...water(0), id: -1, at: { x: 0, y: 0 }, ...extra }) as Molecule3D;
  it("is its title, or - of a conformer set's - the letter of its compound, or nothing", () => {
    expect(viewShown({ molecule: m({ title: "aspirin", conformerSet: true }), index: 2 }).title).toBe("aspirin");
    expect(viewShown({ molecule: m({ conformerSet: true }), index: 2 }).title).toBe("compound c");
    expect(viewShown({ molecule: m({ conformerSet: true }), index: 27 }).title).toBe("compound ab");
    expect(viewShown({ molecule: m({}), index: 2 }).title).toBeUndefined();
  });
});
