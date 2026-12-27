import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { longPressMs } from "../longPress";
import Arrows2D from "./Arrows2D";
import Captions2D from "./Captions2D";
import { wordsTyped } from "../utils/wordsTyped";
import { cornerAt } from "../../../../lib/chem/reactionArrow";
import { arrowPoints } from "../../../../lib/chem/reactionScheme";

// A grip that lies on its thing takes a drag only: a click there, one with Ctrl (a Command key on a Mac) and a long press are the
// thing's, as anywhere else on it. Pressed through the real components: every handle of a reaction arrow - its ends, its middle, a
// corner, a branch's - and the edges of words, which widen them. (docs/EDITOR-2D.md, *Selecting*)

// (no page to give the pointer to: a drag of words' edge holds Meno's sideways one)
vi.mock("../../../theme/cursors", async (actual) => ({ ...(await actual<typeof import("../../../theme/cursors")>()), holdCursor: () => () => undefined }));

// (the system the press is on, whatever system the tests run on)
const platform = vi.hoisted(() => ({ mac: true }));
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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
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

type P = { x: number; y: number };
type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, at: P) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: at.x, clientY: at.y, pointerId: 1, button: 0 });
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  vi.useRealTimers();
  platform.mac = true;
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
});

// (each system: its key that adds a click to the selection, and its key that copies on a drag - off a Mac one key does both)
const SYSTEMS: [string, boolean, object, object][] = [
  ["on a Mac", true, { metaKey: true }, { altKey: true }],
  ["elsewhere", false, { ctrlKey: true }, { ctrlKey: true }],
];
type Store = ReturnType<ReturnType<typeof storeOf>["getState"]>;

/** A page with what `put` puts on it, the pointer over that. */
async function page(put: (st: () => Store) => void) {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
    setTimeout: (f: () => void, ms: number) => globalThis.setTimeout(f, ms),
    clearTimeout: (h: number) => globalThis.clearTimeout(h),
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  put(st);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(40)}>
            <Arrows2D />
            <Captions2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  type Three = { scene: THREE.Scene; camera: THREE.OrthographicCamera; advance: (t: number) => void };
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): Three } }>).get(canvas)!.store.getState();
  // (1 unit is 40 px on the screen)
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  let clock = 0;
  const settle = async () => {
    for (let i = 0; i < 60; i++) await act(async () => three.advance((clock += 1 / 60)));
  };
  const screen = (p: P) => ({ x: 400 + p.x * 40, y: 300 - p.y * 40 });
  /** Every group taking a press, by where it stands on the page - the grips of what is under the pointer among them. */
  const grips = (is: (o: THREE.Object3D) => boolean) => {
    const out: P[] = [];
    three.scene.updateMatrixWorld(true);
    three.scene.traverse((o) => {
      if (is(o) && handlerOf(o)) out.push(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
    });
    return out.map(({ x, y }) => ({ x, y }));
  };
  const handlerOf = (o: THREE.Object3D) => (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
  /** The grip at `p` pressed: what takes the press there, and - unless it keeps it - all it lies in. */
  const press = async (is: (o: THREE.Object3D) => boolean, p: P, keys: object = {}) => {
    let on: THREE.Object3D | null = null;
    three.scene.updateMatrixWorld(true);
    three.scene.traverse((o) => {
      const at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
      if (is(o) && handlerOf(o) && Math.hypot(at.x - p.x, at.y - p.y) < 1e-3) on = o;
    });
    if (!on) throw new Error(`no grip at ${p.x}, ${p.y}`);
    const s = screen(p);
    let kept = false;
    const e = { stopPropagation: () => void (kept = true), point: p, nativeEvent: { clientX: s.x, clientY: s.y, button: 0, pointerId: 1, ...keys } };
    await act(async () => {
      for (let o: THREE.Object3D | null = on; o && !kept; o = o.parent) handlerOf(o)?.(e);
    });
  };
  const move = (p: P) => act(async () => fire("pointermove", screen(p)));
  const up = (p: P) => act(async () => fire("pointerup", screen(p)));
  await settle();
  /** Nothing selected - but `then`, chosen by the page itself. */
  const none = (then: () => void = () => undefined) => act(async () => (st().clearSel(), then()));
  return { doc, st, none, grips, press, move, up, settle, listening: () => [...listeners.values()].reduce((n, s) => n + s.size, 0) };
}

const isHandle = (o: THREE.Object3D) => o.userData.level != null && o.type === "Group";
const drawn = (st: () => Store) => JSON.stringify([st().arrows, st().captions]);

/** An arrow lying level, its middle at 0, 3 - and the one with two heads, a corner in the branch to the second. */
const ARROWS: [string, number, (st: () => Store) => void][] = [
  ["straight", 3, (st) => st().setHoveredArrow(st().addArrowBetween({ x: -6, y: 3 }, { x: 6, y: 3 }))],
  [
    "with a corner",
    5,
    (st) => {
      const id = st().addArrowBetween({ x: -6, y: 3 }, { x: 6, y: 3 });
      st().updateArrow(id, { corners: [{ along: 0.5, across: 0.25 }] });
      st().setHoveredArrow(id);
    },
  ],
  [
    "with two heads",
    8,
    (st) => {
      const id = st().addArrowBetween({ x: -6, y: 3 }, { x: 6, y: 3 });
      st().addArrowHead(id);
      st().setHoveredArrow(id);
    },
  ],
];

describe("an end of an arrow that turns, dragged", () => {
  it("takes its own arm alone: the corner and the other end stay, a right angle stays one, and the words over it are its, as long as it is", async () => {
    const { doc, st, grips, press, move, up } = await page((s) => {
      // (down, and then level: tail (-6, 5), corner (-6, 1), point (6, 1))
      const id = s().addArrowBetween({ x: -6, y: 5 }, { x: 6, y: 1 });
      s().updateArrow(id, { corners: [cornerAt({ x: -6, y: 5 }, { x: 6, y: 1 }, { x: -6, y: 1 })] });
      s().addCaption("THF", 0, 2, id);
      s().setHoveredArrow(id);
    });
    const line = () => arrowPoints(st().arrows[0]);
    const near = (p: P, q: P) => expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(1e-6);
    near(line()[1], { x: -6, y: 1 });
    const head = grips(isHandle).find((p) => Math.hypot(p.x - 6, p.y - 1) < 1e-3)!;
    await press(isHandle, head);
    await move({ x: 4, y: 1.1 });
    await move({ x: -0.5, y: 1.2 });
    await up({ x: -0.5, y: 1.2 });
    near(line()[0], { x: -6, y: 5 });
    near(line()[1], { x: -6, y: 1 });
    near(line()[2], { x: -6 + Math.hypot(5.5, 0.2), y: 1 });
    // (over the arm's middle, as far off it as they were)
    near(st().captions[0], { x: -6 + Math.hypot(5.5, 0.2) / 2, y: 2 });
    await act(async () => doc.undo());
    near(line()[2], { x: 6, y: 1 });
    near(st().captions[0], { x: 0, y: 2 });
  });
});

describe.each(ARROWS)("the handles of an arrow, %s", (_, least, put) => {
  it("clicked, select it, alone; nothing of it changed and no step made", async () => {
    const { doc, st, none, grips, press, up, settle } = await page((s) => (put(s), s().addPlus(0, -5)));
    const all = grips(isHandle);
    expect(all.length).toBeGreaterThanOrEqual(least);
    const plus = st().pluses[0].id;
    const before = drawn(st);
    const depth = doc.history().undoDepth;
    for (const at of all) {
      await none(() => st().selectPluses([plus]));
      await press(isHandle, at);
      await up(at);
      expect([[...st().selArrows], [...st().selPluses]], `${at.x}, ${at.y}`).toEqual([[st().arrows[0].id], []]);
      // (no double-click on the page under it)
      expect(st().suppressDblClickUntil).toBeGreaterThan(performance.now());
      await settle();
    }
    expect(drawn(st)).toBe(before);
    expect(doc.history().undoDepth).toBe(depth);
  });

  it.each(SYSTEMS)("clicked with Ctrl (Command on a Mac), take it out of the selection and add it again, %s", async (_system, mac, adds) => {
    platform.mac = mac;
    const { st, none, grips, press, up } = await page(put);
    const id = st().arrows[0].id;
    await none(() => st().selectArrows([id]));
    for (const at of grips(isHandle)) {
      await press(isHandle, at, adds);
      await up(at);
      expect([...st().selArrows]).toEqual([]);
      await press(isHandle, at, adds);
      await up(at);
      expect([...st().selArrows]).toEqual([id]);
    }
  });

  it.each(SYSTEMS)("dragged with the copy key, give it another shape and make no copy, %s", async (_system, mac, _adds, copies) => {
    platform.mac = mac;
    const { doc, st, none, grips, press, move, up } = await page(put);
    await none();
    const before = drawn(st);
    const place = JSON.stringify(st().arrows[0]);
    for (const at of grips(isHandle)) {
      await press(isHandle, at, copies);
      await move({ x: at.x + 1.1, y: at.y + 1.3 });
      await move({ x: at.x + 1.7, y: at.y + 2.1 });
      await up({ x: at.x + 1.7, y: at.y + 2.1 });
      expect(st().arrows, `${at.x}, ${at.y}`).toHaveLength(1);
      expect(JSON.stringify(st().arrows[0])).not.toBe(place);
      await act(async () => doc.undo());
      expect(drawn(st)).toBe(before);
    }
  });

  it("held still, take hold of it, to be dragged whole", async () => {
    const { doc, st, none, grips, press, move, up } = await page(put);
    const shape = () => st().arrows.map(({ x, y, ...rest }) => ({ ...rest, off: [Math.round(x * 1e6), Math.round(y * 1e6)] }))[0];
    const was = shape();
    for (const at of grips(isHandle)) {
      await none();
      vi.useFakeTimers();
      await press(isHandle, at);
      await act(async () => void vi.advanceTimersByTime(longPressMs() + 10));
      vi.useRealTimers();
      expect(st().selArrows.size, `${at.x}, ${at.y}`).toBe(1);
      await move({ x: at.x, y: at.y + 2 });
      await move({ x: at.x, y: at.y + 4 });
      await up({ x: at.x, y: at.y + 4 });
      expect({ ...shape(), off: 0 }).toEqual({ ...was, off: 0 });
      expect(shape().off[1]).not.toBe(was.off[1]);
      await act(async () => doc.undo());
      expect(shape()).toEqual(was);
    }
  });

  it("dragged, give it another shape, as one step, whatever is selected; a hand's wobble gives it none", async () => {
    const { doc, st, grips, press, move, up, listening } = await page(put);
    const idle = listening();
    const shapeOf = (s: () => Store) => JSON.stringify({ ...s().arrows[0], x: 0, y: 0 });
    const shape = shapeOf(st);
    const before = drawn(st);
    const depth = doc.history().undoDepth;
    for (const at of grips(isHandle)) {
      // (two px off, and back)
      await press(isHandle, at);
      await move({ x: at.x + 0.05, y: at.y + 0.05 });
      await up(at);
      expect(drawn(st)).toBe(before);
      const chosen = [...st().selArrows];
      await press(isHandle, at);
      await move({ x: at.x + 1.1, y: at.y + 1.3 });
      await move({ x: at.x + 1.7, y: at.y + 2.1 });
      await up({ x: at.x + 1.7, y: at.y + 2.1 });
      expect(drawn(st), `${at.x}, ${at.y}`).not.toBe(before);
      // (another shape, not another place)
      expect(shapeOf(st)).not.toBe(shape);
      expect([...st().selArrows]).toEqual(chosen);
      expect(doc.history().undoDepth).toBe(depth + 1);
      expect(listening()).toBe(idle);
      await act(async () => doc.undo());
      expect(drawn(st)).toBe(before);
    }
  });
});

describe("a double-click on an arrow", () => {
  it("opens Quick Add there, what is typed in it the arrow's words or a step put in - on its line and on a handle", async () => {
    // (water to ammonia, so that a step can be put in)
    const { st, none, grips, press, up, doc } = await page((s) => (ARROWS[0][2](s), s().addAtom(-8, 3, "O"), s().addAtom(8, 3, "N")));
    const id = st().arrows[0].id;
    const depth = doc.history().undoDepth;
    for (const at of [{ x: 0, y: 3 }, grips(isHandle).find((p) => Math.abs(p.x) > 5)!]) {
      await none(() => st().setQuickAdd(null));
      await press(isHandle, at);
      await up(at);
      expect(st().quickAdd).toBeNull();
      await press(isHandle, at);
      await up(at);
      expect(st().quickAdd).toMatchObject({ arrow: id, over: { y: expect.closeTo(3, 6) }, within: { width: 800, height: 600 } });
      expect(st().quickAdd!.at.x).toBeCloseTo(at.x, 6);
      expect(st().quickAdd).not.toHaveProperty("typed");
      // (as text there it is the arrow's, over it)
      const words = wordsTyped({ getState: st } as never, st().quickAdd!)!;
      expect(words.read("80 C", [])).toMatchObject({ first: true, reading: { over: true } });
    }
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("is two clicks near each other, soon, the arrow not moved between them", async () => {
    const { st, none, grips, press, move, up } = await page(ARROWS[0][2]);
    const [a, b] = grips(isHandle).filter((p) => Math.abs(p.x) > 5);
    // (one at either end of it)
    for (const p of [a, b]) {
      await press(isHandle, p);
      await up(p);
    }
    expect(st().quickAdd).toBeNull();
    // (alone on the page, no step's place: only its words)
    await none();
    const mid = { x: 0, y: 3 };
    for (let n = 0; n < 2; n++) {
      await press(isHandle, mid);
      await up(mid);
    }
    expect(st().quickAdd).toMatchObject({ arrow: st().arrows[0].id });
    expect(st().quickAdd).not.toHaveProperty("over");
    await none(() => st().setQuickAdd(null));
    // (the second press a drag)
    await press(isHandle, mid);
    await up(mid);
    await press(isHandle, mid);
    await move({ x: 1, y: 4 });
    await up({ x: 1, y: 4 });
    expect(st().quickAdd).toBeNull();
  });
});

describe("the edges of words, which make them wider", () => {
  const words = (st: () => Store) => st().setHoveredCaption(st().addCaption("stirred at room temperature overnight", 0, 0));
  // (an edge: the group in the words' own, off their middle)
  const isEdge = (o: THREE.Object3D) => o.type === "Group" && o.userData.level == null && Math.abs(o.position.x) > 1 && o.position.y === 0 && o.position.z === 0.001;

  it("clicked, select them; again, write them anew, as the words between do", async () => {
    const { st, none, grips, press, up } = await page(words);
    const edges = grips(isEdge);
    expect(edges).toHaveLength(2);
    for (const at of edges) {
      await none();
      await press(isEdge, at);
      await up(at);
      expect([[...st().selCaptions], st().captionEdit, st().captions[0].width]).toEqual([[st().captions[0].id], null, undefined]);
    }
    await press(isEdge, edges[1]);
    await up(edges[1]);
    expect(st().captionEdit?.id).toBe(st().captions[0].id);
  });

  it.each(SYSTEMS)("clicked with Ctrl (Command on a Mac), take them out of the selection and add them again; dragged with the copy key, make them wider and no copy, %s", async (_system, mac, adds, copies) => {
    platform.mac = mac;
    const { st, none, grips, press, move, up } = await page(words);
    const id = st().captions[0].id;
    await none(() => st().selectCaptions([id]));
    const [, at] = grips(isEdge);
    await press(isEdge, at, adds);
    await up(at);
    // (and not written anew, as with no key)
    expect([[...st().selCaptions], st().captionEdit]).toEqual([[], null]);
    await press(isEdge, at, adds);
    await up(at);
    expect([[...st().selCaptions], st().captionEdit]).toEqual([[id], null]);
    await none();
    await press(isEdge, at, copies);
    await move({ x: at.x - 1, y: 0 });
    await move({ x: at.x - 2, y: 0 });
    await up({ x: at.x - 2, y: 0 });
    expect(st().captions).toHaveLength(1);
    expect(st().captions[0].width).toBeGreaterThan(1);
  });

  it("held still, take hold of them; dragged, make them as wide as that, one step", async () => {
    const { doc, st, none, grips, press, move, up } = await page(words);
    const [, at] = grips(isEdge);
    vi.useFakeTimers();
    await press(isEdge, at);
    await act(async () => void vi.advanceTimersByTime(longPressMs() + 10));
    vi.useRealTimers();
    expect(st().selCaptions.size).toBe(1);
    await up(at);
    await none();
    const depth = doc.history().undoDepth;
    await press(isEdge, at);
    await move({ x: at.x - 1, y: 0 });
    await move({ x: at.x - 2, y: 0 });
    await up({ x: at.x - 2, y: 0 });
    expect(st().captions[0].width).toBeGreaterThan(1);
    expect(st().selCaptions.size).toBe(0);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });
});
