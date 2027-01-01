/**
 * A press on a molecule in 3D that asks for the menu (Molecules3D): on a Mac
 * a Ctrl-click is the system's own right-click, heard here as one
 * (utils/ctrlPress, test/macCtrl), so it leaves the atoms
 * selected in the molecule as they are and turns nothing - the menu it opens
 * measures them - and notes the atom it is on, what the menu is about.
 * Elsewhere a Ctrl-click takes the molecule into the selection, as before.
 * And the clicks of 3D, as they were: each click on an atom selects it or
 * lets it go; a drag turns a molecule not selected whole; a double-click
 * puts the selection back as it was before its first click. What a press is
 * on is what the light under the pointer is on: ./frontPart, asked by both.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { asksForMenu } from "../../../../lib/doc/shortcuts";
import { measured } from "../../../../testing/timeouts";
import type { Molecule3D } from "../store/types";
import type { FrontPart } from "./frontPart";
import Molecules3D from "./Molecules3D";
import { heardOnMac } from "../../../../test/macCtrl";

const platform = vi.hoisted(() => ({ mac: true }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return {
    ...real,
    get IS_MAC() {
      return platform.mac;
    },
  };
});
vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));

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
    clientWidth: 800,
    style: {},
    dataset: {},
    addEventListener: (type: string, f: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), f]),
    removeEventListener: none,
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
  platform.mac = true;
});

/** A chain of three carbons, its middle atom in the middle of the canvas. */
const CHAIN: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "C", x: -1.5, y: 0, z: 0 },
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.5, y: 0, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
  ],
  at: { x: 0, y: 0 },
};

/** The chain above in 3D (or `molecules`), the first one's three atoms selected (or `chosen`). */
async function chainChosen(chosen: number[] = [0, 1, 2], molecules = [CHAIN]) {
  const frame = { requestAnimationFrame: () => 0, cancelAnimationFrame: () => undefined };
  const onWindow = new Map<string, Listener[]>();
  vi.stubGlobal("window", { addEventListener: (type: string, f: Listener) => onWindow.set(type, [...(onWindow.get(type) ?? []), f]), removeEventListener: () => undefined, setTimeout, clearTimeout, ...frame });
  for (const [k, f] of Object.entries(frame)) vi.stubGlobal(k, f);
  const doc = createWorkspaceDocument();
  for (const m of molecules) doc.edit("add", (d) => addMolecule3d(d, m));
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().molecules3d[0].id;
  for (const atom of chosen) store.getState().chooseAtom3d(id, atom);
  const listeners = new Map<string, Listener[]>();
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  let three!: ReturnType<typeof root.render>;
  await act(async () => {
    await root.configure({ gl: nothingDrawn(listeners) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { position: [0, 0, 1000], zoom: 24 } });
    three = root.render(
      <EditorProvider tabId="t" document={doc}>
        <Molecules3D style={STYLE_3D} />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  /** A press on the middle atom (or at `how.x`, `how.y`, px from the canvas's middle) - of the main button, Ctrl held or not, or of the secondary - dragged `by` px and let go. */
  const press = (by = 0, how: { ctrl?: boolean; button?: number; x?: number; y?: number; before?: () => void; atOnce?: boolean } = {}) => {
    const [x0, y0] = [400 + (how.x ?? 0), 300 + (how.y ?? 0)];
    const button = how.button ?? 0;
    const at = (type: string, x: number) => ({ type, button, buttons: type === "pointerup" ? 0 : button === 2 ? 2 : 1, ctrlKey: !!how.ctrl, metaKey: false, shiftKey: false, altKey: false, clientX: x, clientY: y0, pointerId: 1, pointerType: "mouse", timeStamp: 1, stopPropagation: () => undefined, preventDefault: () => undefined });
    // (as the page hears it, on the system the press is on)
    const told = heardOnMac();
    const fire = (type: string, x: number) => {
      const e = platform.mac && how.ctrl ? told(type, at(type, x)) : at(type, x);
      act(() => void (listeners.get(type) ?? []).forEach((f) => e && f(e)));
    };
    fire("pointerdown", x0);
    // (a drag: the first move takes the press up, the next turns or moves; `atOnce`: told in one move)
    if (by && !how.atOnce) fire("pointermove", x0 + by / 2);
    if (by) fire("pointermove", x0 + by);
    how.before?.();
    if (by && how.before) fire("pointermove", x0 + 2 * by);
    fire("pointerup", x0 + by);
    if (button === 0 && !by) fire("click", x0);
  };
  /** What the light under the pointer finds there: the first of the scene the pointer's ray meets. */
  const lit = (x: number, y: number) => {
    const { raycaster, camera, scene } = three.getState();
    raycaster.setFromCamera(new THREE.Vector2(x / 400, -y / 300), camera);
    const first = raycaster.intersectObjects(scene.children, true)[0] as (THREE.Intersection & { part?: FrontPart }) | undefined;
    return first?.part ?? null;
  };
  const ctrlClick = (by = 0) => press(by, { ctrl: true });
  /** The page's double-click, on the middle atom, after its two clicks. */
  const dblclick = () => act(() => void (listeners.get("dblclick") ?? []).forEach((f) => f({ type: "dblclick", button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, clientX: 400, clientY: 300, stopPropagation: () => undefined })));
  /** Escape pressed: whether it was taken by what is held. */
  const escape = () => {
    let taken = false;
    act(() => void (onWindow.get("keydown") ?? []).forEach((f) => f({ type: "keydown", key: "Escape", code: "Escape", preventDefault: () => void (taken = true), stopPropagation: () => undefined })));
    return taken;
  };
  return { store, st: () => store.getState(), id, escape, ctrlClick, press, dblclick, lit };
}

describe("a press that asks for the menu", () => {
  it("is the secondary button anywhere, and a Ctrl-click on a Mac only", () => {
    expect(asksForMenu({ button: 2 }, false)).toBe(true);
    expect(asksForMenu({ button: 2 }, true)).toBe(true);
    expect(asksForMenu({ button: 0, ctrlKey: true }, true)).toBe(true);
    expect(asksForMenu({ button: 0, ctrlKey: true }, false)).toBe(false);
    expect(asksForMenu({ button: 0 }, true)).toBe(false);
  });

  it("on a Mac, a Ctrl-click on an atom selected in a molecule in 3D leaves the three selected, the molecule not, turns nothing and notes the atom", async () => {
    const { st, id, ctrlClick } = await chainChosen();
    // (the press is on the molecule: what the menu it asks for is of - on its middle atom)
    ctrlClick();
    expect(st().hovered3d?.id).toBe(id);
    expect(st().pressed3d).toEqual({ id, atom: 1, bond: null });
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
    expect(st().sel3d.size).toBe(0);
    // (dragged, as a Ctrl-press held a little: no turn)
    ctrlClick(60);
    expect(st().turns3d[id]).toBeUndefined();
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
  });

  it("elsewhere, a Ctrl-click on a molecule in 3D takes it into the selection, as before, the atoms selected in it let go", async () => {
    platform.mac = false;
    const { st, id, ctrlClick } = await chainChosen();
    ctrlClick();
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toBeNull();
  });

  it("a right press notes the atom it is on, and changes no selection by itself", async () => {
    platform.mac = false;
    const { st, id, press } = await chainChosen([0, 2]);
    press(0, { button: 2 });
    expect(st().pressed3d).toEqual({ id, atom: 1, bond: null });
    expect(st().chosen3d).toEqual({ id, atoms: [0, 2], bonds: [] });
    expect(st().sel3d.size).toBe(0);
  });
});

describe("a drag on a molecule in 3D", () => {
  it("turns it as far where one move tells all of it as where two do", async () => {
    const turned = async (atOnce: boolean) => {
      const { st, id, press } = await chainChosen([]);
      press(60, { atOnce });
      return st().turns3d[id];
    };
    const [one, two] = [await turned(true), await turned(false)];
    expect(one[1]).toBeGreaterThan(0.1);
    one.forEach((v, i) => expect(v).toBeCloseTo(two[i], 9));
  });
});

describe("the clicks on a molecule in 3D, as they were", () => {
  it("a click on an atom selects it after those clicked before, in their order, and another lets it go - the drawing's selection let go", async () => {
    const { st, id, press } = await chainChosen([2, 0]);
    press();
    expect(st().chosen3d).toEqual({ id, atoms: [2, 0, 1], bonds: [] });
    press();
    expect(st().chosen3d).toEqual({ id, atoms: [2, 0], bonds: [] });
    // (a drawing's atom selected, then a click on the atom in 3D: the drawing's let go)
    const a = st().addAtom(100, 100, "C");
    st().clickSelectAtom(a);
    expect(st().chosen3d).toBeNull();
    press();
    expect(st().chosen3d).toEqual({ id, atoms: [1], bonds: [] });
    expect(st().sel.atoms.size).toBe(0);
  });

  it("a drag turns a molecule not selected whole, with atoms selected in it, and leaves them selected", async () => {
    const { st, id, press } = await chainChosen([0, 2]);
    press(60);
    expect(st().turns3d[id]).toBeDefined();
    expect(st().chosen3d).toEqual({ id, atoms: [0, 2], bonds: [] });
  });

  it.each([
    ["never turned", undefined],
    ["turned already", [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const],
  ])("Escape in a drag that turns one %s turns it back to how it was, and it follows the pointer no more", async (_, was) => {
    const { st, id, press, escape } = await chainChosen([]);
    if (was) st().setTurn3d(id, [...was]);
    let turned: unknown;
    let taken = false;
    press(60, {
      before: () => {
        turned = st().turns3d[id];
        taken = escape();
      },
    });
    expect(turned).not.toEqual(was ?? [0, 0, 0, 1]);
    expect(taken).toBe(true);
    expect(st().turns3d[id]).toEqual(was ?? [0, 0, 0, 1]);
    // (its release selects nothing, and with nothing held Escape is not its)
    expect(st().chosen3d).toBeNull();
    expect(st().sel3d.size).toBe(0);
    expect(escape()).toBe(false);
  });

  it("a double-click switches its look and puts the selection back as it was before its first click - the drawing's too", async () => {
    const { st, id, press, dblclick } = await chainChosen([]);
    const a = st().addAtom(100, 100, "C");
    st().clickSelectAtom(a);
    const look = st().molecules3d[0].look ?? "primary";
    press();
    press();
    dblclick();
    expect(st().molecules3d[0].look ?? "primary").not.toBe(look);
    expect([...st().sel.atoms]).toEqual([a]);
    expect(st().chosen3d).toBeNull();
    // (atoms selected in it before: those again)
    st().clearSel();
    st().chooseAtom3d(id, 0);
    press();
    press();
    dblclick();
    expect(st().chosen3d).toEqual({ id, atoms: [0], bonds: [] });
  });
});

describe("what a press in 3D is on", () => {
  // a helix of four residues along x, its band flat to the viewer, a zinc ion 6 Å behind the band and one off to its side; and, over the ribbon, two carbons bonded
  const entry: Omit<Molecule3D, "id"> = {
    atoms: [...[0, 1, 2, 3].map((k) => ({ el: "C", x: 3.8 * k, y: 0, z: 0 })), ...[0, 1, 2, 3].map((k) => ({ el: "O", x: 3.8 * k, y: 1.2, z: 0 })), { el: "Zn", x: 5.7, y: 0.3, z: -6 }, { el: "Zn", x: 5.7, y: 4, z: 0 }],
    bonds: [],
    at: { x: 0, y: 0 },
    biopolymer: {
      names: ["CA", "CA", "CA", "CA", "O", "O", "O", "O", "ZN", "ZN"],
      residueOf: [0, 1, 2, 3, 0, 1, 2, 3, 4, 5],
      residues: [...[1, 2, 3, 4].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true })), ...[101, 102].map((seq) => ({ name: "ZN", chain: "A", seq, iCode: "", standard: false }))],
      structure: ["helix", "helix", "helix", "helix", null, null],
    },
  };
  const pair: Omit<Molecule3D, "id"> = { atoms: [{ el: "C", x: -0.75, y: 0, z: 0 }, { el: "C", x: 0.75, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 2.6, y: 0.4, z: 12 } };
  // (and a sodium ion far behind, beside the band where the band's easy reach is)
  const beside: Omit<Molecule3D, "id"> = { atoms: [{ el: "Na", x: 0, y: 0, z: 0 }], bonds: [], at: { x: -2.28, y: -2.35, z: -12 } };

  // (the light is asked at every place of the grid; a press, which has the page drawn anew twice, only where it can differ: on both sides
  //  of every edge between one part and the next, and over all the rest - inside the parts, and on the empty page - at each fourth place
  //  across and down. Pressed at all 1518, the test took over 5 s on a slow machine)
  it.each([0, 2])("is what the light under the pointer is on, at both sides of every edge in a grid over three molecules, one before the other (button %i)", { timeout: measured(1450) }, async (button) => {
    const { st, press, lit } = await chainChosen([], [entry, pair, beside]);
    const grid = Array.from({ length: 46 }, (_, i) => Array.from({ length: 33 }, (_, j) => ({ x: -180 + 8 * i, y: -130 + 8 * j })));
    const light = grid.map((column) => column.map(({ x, y }) => lit(x, y)));
    const partAt = (i: number, j: number) => `${light[i]?.[j]?.atom ?? "-"} ${light[i]?.[j]?.bond ?? "-"}`;
    const atEdge = (i: number, j: number) => [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([k, l]) => partAt(k, l) !== partAt(i, j));
    const taken = new Set<string>();
    const other: string[] = [];
    let edges = 0;
    grid.forEach((column, i) =>
      column.forEach(({ x, y }, j) => {
        const edge = atEdge(i, j);
        if (!edge && (i % 4 || j % 4)) return;
        if (edge) edges++;
        press(0, { button, x, y });
        const on = st().pressed3d;
        const pressed = `${on?.atom ?? "-"} ${on?.bond ?? "-"}`;
        if (pressed !== partAt(i, j)) other.push(`${x}, ${y}: ${pressed}, not ${partAt(i, j)}`);
        if (on) taken.add(on.atom != null ? `${on.id} atom ${on.atom}` : on.bond != null ? `${on.id} bond ${on.bond}` : `${on.id}`);
      }),
    );
    expect(other).toEqual([]);
    expect(edges).toBeGreaterThan(200);
    const [e, p, q] = st().molecules3d.map((m) => m.id);
    // (the residues of the band, the ion beside it - not the one behind it -, the pair before them, atoms and bond, and the ion where only the band's easy reach is)
    expect([...taken].filter((t) => t.includes(" ")).sort()).toEqual([`${e} atom 0`, `${e} atom 1`, `${e} atom 2`, `${e} atom 3`, `${e} atom 9`, `${p} atom 0`, `${p} atom 1`, `${p} bond 0`, `${q} atom 0`].sort());
  });
});
