/**
 * An electron-pushing arrow's end handles on the page (PushArrows2D), drawn
 * into a scene without WebGL, beside stand-ins for the drawing's atoms that
 * take the pointer and a press as an atom does: where an end lies near an
 * atom, the two share the place as the middle and an atom do - the nearer
 * centre takes the pointer (utils/pushHandle) - and the atom an end is on
 * is the end's only once the arrow is lit.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, events as pointerEvents, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ATOM_PICK_RADIUS_RATIO } from "../constants";
import BondsPick2D from "./BondsPick2D";
import PushArrows2D from "./PushArrows2D";
import { partUnder } from "../utils/labelHits";
import { rightDragPush } from "../utils/rightDrag";
import { longPressMs } from "../longPress";
import { heardOnMac } from "../../../../test/macCtrl";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// (the system a press is on, set by the test whatever system runs it: off a Mac but where a test says so)
const platform = vi.hoisted(() => ({ mac: false }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return {
    ...real,
    get IS_MAC() {
      return platform.mac;
    },
    asksForMenu: (e: Parameters<typeof real.asksForMenu>[0], mac = platform.mac) => real.asksForMenu(e, mac),
    addsToSelection: (e: Parameters<typeof real.addsToSelection>[0], mac = platform.mac) => real.addsToSelection(e, mac),
    copiesOnDrag: (e: Parameters<typeof real.copiesOnDrag>[0], mac = platform.mac) => real.copiesOnDrag(e, mac),
  };
});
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
  const own = { render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  platform.mac = false;
});

// (the window a press's drag is heard on: its listeners kept, to be called as the pointer goes on)
const heard = new Map<string, Set<(e: unknown) => void>>();
(globalThis as { window?: unknown }).window = {
  addEventListener: (kind: string, f: (e: unknown) => void) => heard.set(kind, (heard.get(kind) ?? new Set()).add(f)),
  removeEventListener: (kind: string, f: (e: unknown) => void) => heard.get(kind)?.delete(f),
  setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
  clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
};
const onWindow = (kind: string, e: unknown) => [...(heard.get(kind) ?? [])].forEach((f) => f(e));

type Root = { store: { getState(): { scene: THREE.Scene; events: { handlers?: Record<string, (e: unknown) => void> } } } };
type P = { x: number; y: number };

/** Pixels to a unit on the page: an atom's reach about 17 pixels, an end's handle 12 - the tail's handle about 26 from its O. */
const PX = 37;
const B = NOMINAL_BOND_LENGTH;
const REACH = ATOM_PICK_RADIUS_RATIO * B;

/**
 * Ethanol's heavy atoms - O, C, C - and an arrow from the O's lone pair to
 * the C-C bond, each atom with a stand-in under it taking the pointer as an
 * atom does; where `beside` is given, one more atom drawn where it says from
 * the arrow's tail, as far again from the O; where `under` is given, one more
 * bond, of a structure of its own, between where it says from the arrow's ends.
 */
async function drawn(beside?: (tail: P, o: P) => P, under?: (ends: { from: P; to: P }) => [P, P]) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const o = st().addAtom(0, 0, "O");
  const c1 = st().addAtom(B, 0, "C");
  const c2 = st().addAtom(1.5 * B, (Math.sqrt(3) / 2) * B, "C");
  st().addBond(o, c1, 1);
  st().addBond(c1, c2, 1);
  const cc = doc.getState().model.bonds[1].id;
  const id = st().addPush({ atom: o }, { bond: cc }, false);
  // (bent by hand: where it goes, whatever is drawn beside it)
  st().updatePush(id, { bend: { along: 0.5, out: 0.4 } });
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const pressed: number[] = [];
  const zoom = drawnZoomOf(PX);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const render = () => {
    const model = doc.getState().model;
    const atoms = model.atoms.map((x) => ({ id: x.id, x: x.x, y: x.y, el: x.el }));
    const bonds = model.bonds.map((x) => ({ a: atoms.findIndex((y) => y.id === x.a), b: atoms.findIndex((y) => y.id === x.b), order: x.order }));
    const lines = model.bonds.map((x) => ({ x1: atoms.find((y) => y.id === x.a)!.x, y1: atoms.find((y) => y.id === x.a)!.y, x2: atoms.find((y) => y.id === x.b)!.x, y2: atoms.find((y) => y.id === x.b)!.y }));
    const laid = { atoms, bonds, opts, layout: { texts: [], lines }, laidAt: 1 } as unknown as DrawnLayout;
    return root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={laid}>
          <DrawnZoomContext.Provider value={zoom}>
            {/* (with a bond of its own put down, the bonds' own strips: before the arrows, as the page has them) */}
            {under && <BondsPick2D />}
            <PushArrows2D />
            {atoms.map((at) => (
              <mesh
                key={at.id}
                position={[at.x, at.y, 1e-3]}
                onPointerMove={(e) => {
                  st().setHoveredFromId(at.id);
                  e.stopPropagation();
                }}
                onPointerOut={() => st().clearAtomHover()}
                onPointerDown={(e) => {
                  pressed.push(at.id);
                  e.stopPropagation();
                }}
              >
                <circleGeometry args={[REACH, 32]} />
                <meshBasicMaterial visible={false} />
              </mesh>
            ))}
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>
    );
  };
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, events: pointerEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: PX, position: [0, 0, 5] } });
    render();
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, Root>).get(canvas)!.store.getState();
  /** The arrow lit, or not, as far as it goes: frames drawn on from the last. */
  let now = 0;
  const light = async (on: boolean) => {
    await act(async () => st().setHoveredPush(on ? id : null));
    for (let t = 1; t <= 30; t++) await act(async () => advance((now += 16)));
  };
  // (where its ends are: read off their handles, lit)
  const ends = async () => {
    await light(true);
    const at = (end: string) => (state.scene.getObjectByName(`push-${id}-${end}`) as THREE.Object3D).getWorldPosition(new THREE.Vector3());
    const out = { from: at("from"), to: at("to") };
    await light(false);
    return out;
  };
  const O = { x: 0, y: 0 };
  let near: { id: number; x: number; y: number } | null = null;
  if (beside) {
    const { from } = await ends();
    const at = beside(from, O);
    await act(async () => {
      near = { id: st().addAtom(at.x, at.y, "C"), ...at };
      render();
    });
  }
  if (under) {
    const [p, q] = under(await ends());
    await act(async () => {
      st().addBond(st().addAtom(p.x, p.y, "C"), st().addAtom(q.x, q.y, "C"), 1);
      render();
    });
  }
  const { from, to } = await ends();
  // (a pointer at a page point, as the page hears it - where everything is placed as a frame drawn would place it)
  const pointer = (kind: "onPointerMove" | "onPointerDown" | "onPointerUp", p: P) =>
    act(async () => {
      state.scene.updateMatrixWorld(true);
      const e = { offsetX: 400 + p.x * PX, offsetY: 300 - p.y * PX, clientX: 400 + p.x * PX, clientY: 300 - p.y * PX, pointerId: 1, button: 0, type: kind.slice(2).toLowerCase(), target: { setPointerCapture: () => undefined } };
      state.events.handlers![kind](e);
      // (one release, heard by the page and then by the window)
      if (kind === "onPointerUp") onWindow("pointerup", e);
    });
  const screen = (p: P) => ({ clientX: 400 + p.x * PX, clientY: 300 - p.y * PX, pointerId: 1, button: 0 });
  /**
   * A press at `p`, the pointer come there first: whose it is - an atom's
   * (its id), the arrow's end taken hold of ("end": the arrow not bent as
   * the pointer goes on), the arrow bent ("bend"), a bond's, selected by the
   * click ("bond", where the bonds' own strips are there), or nothing's.
   */
  const press = async (p: P) => {
    await pointer("onPointerMove", p);
    const before = pressed.length;
    await pointer("onPointerDown", p);
    if (pressed.length > before) return pressed[pressed.length - 1];
    if (under && st().hovered.bondId != null) {
      // (the bond's: let go where it was pressed, a click, which selects it)
      const lit = st().hovered.bondId!;
      await pointer("onPointerUp", p);
      const chosen = [...st().sel.bonds];
      await act(async () => st().clearSel());
      return chosen.length === 1 && chosen[0] === lit ? "bond" : null;
    }
    if (!st().panHold.active) return null;
    const was = st().relations[0];
    await act(async () => onWindow("pointermove", screen({ x: p.x + 20 / PX, y: p.y + 20 / PX })));
    const bent = st().relations[0].shape?.bend !== was.shape?.bend;
    await act(async () => onWindow("pointermove", screen(p)));
    await act(async () => onWindow("pointerup", screen(p)));
    // (the arrow as it was, for the next press: an end let go goes onto what it is let go on)
    if (st().relations[0] !== was) await act(async () => st().updatePush(id, { from: was.ends[0], to: was.ends[1], bend: was.shape?.bend ?? null }));
    return bent ? "bend" : "end";
  };
  return { doc, store, state, screen, st, id, o, from, to, near: near as { id: number; x: number; y: number } | null, light, pointer, press };
}

/** The point `t` page units from `a` toward `b`. */
const toward = (a: P, b: P, t: number): P => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + ((b.x - a.x) * t) / d, y: a.y + ((b.y - a.y) * t) / d };
};

describe("an arrow's end beside an atom it does not end on", () => {
  // (an atom 26 pixels from the tail's handle, on its far side from the O: the handle's centre past its reach, its edge within it)
  const beside = (tail: P, o: P) => toward(tail, { x: 2 * tail.x - o.x, y: 2 * tail.y - o.y }, 26 / PX);

  it("takes a press on its handle, lit before or not; the atom takes one midway and on itself", async () => {
    const d = await drawn(beside);
    const atom = d.near!;
    expect(Math.hypot(atom.x - d.from.x, atom.y - d.from.y) * PX).toBeCloseTo(26, 0);
    const overlap = toward(d.from, atom, 10.5 / PX);
    // (unlit: the handle's centre is the end's, and the arrow lit by the pointer there)
    expect(await d.press(d.from)).toBe("end");
    expect(d.st().hoveredPush).toBe(d.id);
    expect(d.st().hovered.atomId).toBeNull();
    // (where the handle and the atom overlap, nearer the handle's centre: the end's, unlit; midway, and on the atom: the atom's)
    await d.light(false);
    expect(await d.press(overlap)).toBe("end");
    await d.light(false);
    expect(await d.press(toward(d.from, atom, 13.5 / PX))).toBe(atom.id);
    expect(await d.press(atom)).toBe(atom.id);
    // (lit: the same)
    await d.light(true);
    expect(await d.press(d.from)).toBe("end");
    await d.light(true);
    expect(await d.press(atom)).toBe(atom.id);
  });
});

describe("an arrow's end beside the atom it is on", () => {
  it("takes a press on its handle's centre; where the handle and the atom overlap, the atom's while the arrow is unlit and the end's once lit", async () => {
    const d = await drawn();
    const O = { x: 0, y: 0 };
    // (the tail's handle about 26 pixels from its O: its centre past the O's reach, its edge within it)
    expect(Math.hypot(d.from.x, d.from.y) * PX).toBeCloseTo(26, 0);
    const overlap = toward(d.from, O, 10.5 / PX);
    expect(Math.hypot(overlap.x, overlap.y)).toBeLessThan(REACH);
    // (unlit: the handle's centre the end's, the overlap the atom's)
    expect(await d.press(d.from)).toBe("end");
    await d.light(false);
    expect(await d.press(overlap)).toBe(d.o);
    expect(d.st().hoveredPush).toBeNull();
    // (lit: the overlap the end's - nearer its centre than the atom's; the atom's centre the atom's)
    await d.light(true);
    expect(await d.press(overlap)).toBe("end");
    await d.light(true);
    expect(await d.press(O)).toBe(d.o);
  });
});

describe("an arrow's end far from any atom", () => {
  it("takes a press on its handle, lit before or not", async () => {
    const d = await drawn();
    // (its head at the C-C bond's middle: no atom within reach of the handle)
    expect(Math.hypot(d.to.x - B, d.to.y) - REACH).toBeGreaterThan(12 / PX);
    await d.light(true);
    expect(await d.press(d.to)).toBe("end");
    await d.light(false);
    expect(await d.press(d.to)).toBe("end");
  });
});

describe("an arrow's head on a bond's middle", () => {
  it("leaves the bond a press on its line while the arrow is unlit, and takes it once lit; its own tip it takes either way", async () => {
    const d = await drawn();
    // (the point of the C-C bond's line nearest the tip: within the handle, nearer the bond)
    const [a, u] = [{ x: B, y: 0 }, { x: 0.5, y: Math.sqrt(3) / 2 }];
    const t = (d.to.x - a.x) * u.x + (d.to.y - a.y) * u.y;
    const onLine = { x: a.x + t * u.x, y: a.y + t * u.y };
    expect(Math.hypot(d.to.x - onLine.x, d.to.y - onLine.y)).toBeLessThan(12 / PX);
    expect(await d.press(onLine)).not.toBe("end");
    expect(d.st().hoveredPush).toBeNull();
    expect(await d.press(d.to)).toBe("end");
    await d.light(true);
    expect(await d.press(onLine)).toBe("end");
  });
});

describe.each(["head", "tail"] as const)("an arrow's %s over the middle of a bond it is not on", (which) => {
  /** A bond level across the page, its middle 5 pixels under the end's tip: its atoms 33 pixels either side, out of reach. */
  const across = ({ from, to }: { from: P; to: P }): [P, P] => {
    const tip = which === "head" ? to : from;
    return [-1, 1].map((s) => ({ x: tip.x + (s * B) / 2, y: tip.y - 5 / PX })) as [P, P];
  };

  it("leaves the bond a press on its line, the arrow neither lit nor selected; its own tip it takes", async () => {
    // (the bond's middle, and 6 pixels along it: within the handle's 12, nearer the line)
    for (const x of [0, 6, -6]) {
      const d = await drawn(undefined, across);
      const tip = which === "head" ? d.to : d.from;
      expect(await d.press({ x: tip.x + x / PX, y: tip.y - 5 / PX }), `${x} pixels along`).toBe("bond");
      expect(d.st().hoveredPush).toBeNull();
      expect(d.st().selPushes.size).toBe(0);
    }
    const d = await drawn(undefined, across);
    expect(await d.press(which === "head" ? d.to : d.from)).toBe("end");
  });

  it("takes it there once the arrow is lit, or selected with the pointer come from elsewhere", async () => {
    const d = await drawn(undefined, across);
    const tip = which === "head" ? d.to : d.from;
    const middle = { x: tip.x, y: tip.y - 5 / PX };
    await d.light(true);
    expect(await d.press(middle)).toBe("end");
    await act(async () => d.st().selectAlone("push", d.id));
    await d.light(false);
    expect(d.st().hoveredPush).toBeNull();
    expect(await d.press(middle)).toBe("end");
  });
});

describe("an arrow's middle over a bond", () => {
  /** The place of the middle's handle. */
  const handleOf = (d: Awaited<ReturnType<typeof drawn>>): P => d.state.scene.getObjectByName(`push-${d.id}-middle`)!.getWorldPosition(new THREE.Vector3());

  it("leaves the bond a press on its line while no handle is seen there; the arrow lit, the handle takes it", async () => {
    const { x, y } = handleOf(await drawn());
    // (a bond level across the page, its middle 9 pixels under the handle's centre: within its 12, nearer the bond)
    const across = (): [P, P] => [-1, 1].map((s) => ({ x: x + (s * B) / 2, y: y - 9 / PX })) as [P, P];
    const d = await drawn(undefined, across);
    const on = { x, y: y - 9 / PX };
    expect([await d.press(on), d.st().hoveredPush]).toEqual(["bond", null]);
    await d.light(true);
    expect(await d.press(on)).toBe("bend");
  });
});

it("an arrow's head on a bond's middle, the arrow selected and not lit: a press on the bond's line there is the head's", async () => {
  const d = await drawn();
  const [a, u] = [{ x: B, y: 0 }, { x: 0.5, y: Math.sqrt(3) / 2 }];
  const middle = { x: a.x + (B / 2) * u.x, y: a.y + (B / 2) * u.y };
  expect(Math.hypot(d.to.x - middle.x, d.to.y - middle.y)).toBeLessThan(12 / PX);
  await d.light(false);
  expect(await d.press(middle)).toBeNull();
  await act(async () => d.st().selectAlone("push", d.id));
  expect(await d.press(middle)).toBe("end");
});

describe("Escape during a drag on an arrow's handles", () => {
  const escape = () => onWindow("keydown", { key: "Escape", preventDefault: () => undefined, stopPropagation: () => undefined });

  it("lets the bend of its middle go: the arrow as it was at the press, no step made, the release after it nothing", async () => {
    const d = await drawn();
    const middle = d.state.scene.getObjectByName(`push-${d.id}-middle`)!.getWorldPosition(new THREE.Vector3());
    const before = d.st().relations[0];
    const depth = d.doc.history().undoDepth;
    await d.pointer("onPointerMove", middle);
    await d.pointer("onPointerDown", middle);
    expect(d.st().panHold.active).toBe(true);
    // (bent through a point 1.5 units off)
    await act(async () => onWindow("pointermove", d.screen({ x: middle.x, y: middle.y + 1.5 })));
    expect(d.st().relations[0].shape?.bend).not.toEqual(before.shape?.bend);
    expect(d.doc.history().undoDepth).toBe(depth + 1);
    await act(async () => escape());
    expect(d.st().relations[0]).toEqual(before);
    expect(d.doc.history().undoDepth).toBe(depth);
    // (the pointer going on and the release: nothing)
    await act(async () => onWindow("pointermove", d.screen({ x: middle.x, y: middle.y - 1.5 })));
    await act(async () => onWindow("pointerup", d.screen({ x: middle.x, y: middle.y - 1.5 })));
    expect(d.st().relations[0]).toEqual(before);
    expect(d.doc.history().undoDepth).toBe(depth);
    expect(d.st().panHold.active).toBe(false);
    // (undo goes back over the step before the press, not over a bend)
    await act(async () => d.doc.undo());
    expect(d.doc.history().undoDepth).toBe(depth - 1);
    expect(d.st().relations[0].shape?.bend).not.toEqual(before.shape?.bend);
  });

  it("held still, takes hold of the arrow; clicked, selects it: an end is drawn out by a drag only", async () => {
    const d = await drawn();
    await d.light(true);
    const was = d.st().relations;
    for (const end of [d.from, d.to]) {
      await act(async () => d.st().clearSel());
      vi.useFakeTimers();
      await d.pointer("onPointerMove", end);
      await d.pointer("onPointerDown", end);
      expect([...d.st().selPushes]).toEqual([]);
      await act(async () => void vi.advanceTimersByTime(longPressMs() + 10));
      vi.useRealTimers();
      expect([...d.st().selPushes]).toEqual([was[0].id]);
      await d.pointer("onPointerUp", end);
      expect(d.st().panHold.active).toBe(false);
    }
    expect(d.st().relations).toBe(was);
    // (dragged, it goes where it is let go: from the C-C bond onto the C beside it)
    const c = d.st().model.atoms[1];
    await d.pointer("onPointerMove", d.to);
    await d.pointer("onPointerDown", d.to);
    await act(async () => onWindow("pointermove", d.screen(c)));
    await act(async () => onWindow("pointerup", d.screen(c)));
    expect(d.st().relations[0]).toMatchObject({ ends: [was[0].ends[0], { atom: c.id }] });
    expect(d.st().panHold.active).toBe(false);
  });

  it("lets an end's drag go: the end where it was, the release after it onto an atom nothing", async () => {
    const d = await drawn();
    const before = d.st().relations[0];
    const depth = d.doc.history().undoDepth;
    await d.light(true);
    await d.pointer("onPointerMove", d.to);
    await d.pointer("onPointerDown", d.to);
    expect(d.st().panHold.active).toBe(true);
    await act(async () => onWindow("pointermove", d.screen({ x: B, y: 0 })));
    await act(async () => escape());
    await act(async () => onWindow("pointermove", d.screen({ x: B, y: 0 })));
    await act(async () => onWindow("pointerup", d.screen({ x: B, y: 0 })));
    expect(d.st().relations[0]).toEqual(before);
    expect(d.doc.history().undoDepth).toBe(depth);
    expect(d.st().panHold.active).toBe(false);
  });
});

describe("a right drag from an arrow's tail where it leaves an atom - the lone pair's dots there: from the atom, as from the atom itself", () => {
  const right = { button: 2, buttons: 2, ctrlKey: false, pointerType: "mouse" };
  const handleAt = (d: Awaited<ReturnType<typeof drawn>>, key: string) => {
    const v = (d.state.scene.getObjectByName(`push-${d.id}-${key}`) as THREE.Object3D).getWorldPosition(new THREE.Vector3());
    return { x: v.x, y: v.y };
  };

  it("on its tail, lit: from the O it leaves, a full head; on its line, its middle or its head: none - the view's drag", async () => {
    const d = await drawn();
    await d.light(true);
    await d.pointer("onPointerMove", d.from);
    expect([d.st().hoveredPush, d.st().hoveredPushGrip]).toEqual([d.id, "from"]);
    expect(rightDragPush(d.st(), right, false)).toEqual({ from: { atom: d.o }, half: false });
    // (on to its line, off the handles: the arrow's still, no handle's)
    const middle = handleAt(d, "middle");
    await d.pointer("onPointerMove", { x: d.from.x + 0.45 * (middle.x - d.from.x), y: d.from.y + 0.45 * (middle.y - d.from.y) });
    expect([d.st().hoveredPush, d.st().hoveredPushGrip]).toEqual([d.id, null]);
    expect(rightDragPush(d.st(), right, false)).toBeNull();
    await d.pointer("onPointerMove", middle);
    expect(d.st().hoveredPushGrip).toBe("middle");
    expect(rightDragPush(d.st(), right, false)).toBeNull();
    await d.pointer("onPointerMove", d.to);
    expect(d.st().hoveredPushGrip).toBe("to");
    expect(rightDragPush(d.st(), right, false)).toBeNull();
    // (back on the tail: the O's again; the arrow let go of: no handle's)
    await d.pointer("onPointerMove", d.from);
    expect(rightDragPush(d.st(), right, false)).toEqual({ from: { atom: d.o }, half: false });
    await act(async () => d.st().setHoveredPush(null));
    expect(d.st().hoveredPushGrip).toBeNull();
  });

  it("its head lit where the C-C bond lies under it: from that bond; off the bond, none", async () => {
    const d = await drawn();
    const cc = d.st().model.bonds[1];
    const [p, q] = [cc.a, cc.b].map((id) => d.st().model.atoms.find((x) => x.id === id)!);
    const middle = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    // (the head's handle, 12 px round its tip at every zoom, reaches the bond's line: lit, it takes the pointer there)
    await d.light(true);
    const on = toward(d.to, middle, 11 / PX);
    await d.pointer("onPointerMove", on);
    expect([d.st().hoveredPushGrip, d.st().hovered.bondId]).toEqual(["to", null]);
    expect(rightDragPush(d.st(), right, false, () => partUnder(d.store, on))).toEqual({ from: { bond: cc.id }, half: false });
    const off = toward(d.to, middle, -11 / PX);
    await d.pointer("onPointerMove", off);
    expect(d.st().hoveredPushGrip).toBe("to");
    expect(rightDragPush(d.st(), right, false, () => partUnder(d.store, off))).toBeNull();
  });

  it("from a bond: its tail none - the arrow's, not a bond's", async () => {
    const d = await drawn();
    const cc = d.st().model.bonds[1].id;
    await act(async () => d.st().updatePush(d.id, { from: { bond: cc }, to: { atom: d.o } }));
    await act(async () => d.st().setHoveredPush(d.id, "from"));
    expect(rightDragPush(d.st(), right, false)).toBeNull();
  });

  for (const mac of [true, false]) {
    it(mac ? "on a Mac, a Ctrl-press on its tail takes no end of it: the right press's" : "off a Mac, Ctrl and a press on its tail takes the end, as before", async () => {
      platform.mac = mac;
      const d = await drawn();
      await d.light(true);
      await d.pointer("onPointerMove", d.from);
      const p = d.screen(d.from);
      await act(async () => {
        d.state.scene.updateMatrixWorld(true);
        const press = { offsetX: p.clientX, offsetY: p.clientY, ...p, buttons: 1, ctrlKey: true };
        d.state.events.handlers!.onPointerDown(Object.assign(mac ? heardOnMac()("pointerdown", press)! : { ...press, type: "pointerdown" }, { target: { setPointerCapture: () => undefined } }));
      });
      expect(d.st().panHold.active).toBe(!mac);
      await act(async () => onWindow("pointerup", p));
    });
  }
});
