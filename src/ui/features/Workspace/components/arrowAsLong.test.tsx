/**
 * A reaction arrow drawn as long as its words, through the real component (docs/EDITOR-2D.md, *Text*): it goes out as words come over it
 * and back as they go, eased, and an end of it is taken hold of, and dragged, from where it is seen.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { arrowsAsLaid } from "../utils/arrowWords";
import Arrows2D from "./Arrows2D";

// (each arrow as it is handed to be drawn)
vi.mock("./ReactionArrow2D", async () => {
  const { createElement } = await import("react");
  return { default: ({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) => createElement("group", { userData: { arrow: { x1, y1, x2, y2 } } }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const WORDS = "HNO3, H2SO4, 0 °C";
const none = () => undefined;

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(): object {
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

type Listener = (e: { clientX: number; clientY: number; pointerId: number; button: number }) => void;
const listeners = new Map<string, Set<Listener>>();
const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  listeners.clear();
});

/** A page with an arrow 4 long, its middle in the page's; one unit is 40 px on the screen. */
async function page() {
  const g = globalThis as { window?: unknown };
  const was = g.window;
  gone.push(() => void (g.window = was));
  g.window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: none,
    setTimeout: () => 0,
    clearTimeout: none,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const arrow = st().addArrow(0, 0, 0, 4);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <Arrows2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera; advance: (t: number, all: boolean) => void } } }>).get(canvas)!.store.getState();
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  let t = 0;
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) {
      t += 1 / 60;
      await act(async () => three.advance(t, true));
    }
  };
  /** What takes a press at a place: the handle there, or - none said - the arrow itself. */
  const presses = (x?: number) => {
    const out: ((e: unknown) => void)[] = [];
    three.scene.traverse((o) => {
      const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
      if (h && (x == null ? o.position.z === 0.02 : o.position.z === 0.03 && Math.abs(o.position.x - x) < 1e-3)) out.push(h);
    });
    return out;
  };
  const at = (x: number) => ({ clientX: 400 + 40 * x, clientY: 300, pointerId: 1, button: 0 });
  const fire = (type: string, x: number) => act(async () => [...(listeners.get(type) ?? [])].forEach((f) => f(at(x))));
  return {
    doc,
    st,
    arrow,
    frames,
    fire,
    presses,
    /** Where the arrow is drawn from and to. */
    drawn: () => {
      let a = { x1: NaN, x2: NaN };
      three.scene.traverse((o) => void (a = (o.userData.arrow as typeof a) ?? a));
      return a;
    },
    /** How long it is to be drawn. */
    long: () => arrowsAsLaid(st(), opts)[0].length,
    words: () => act(async () => st().addCaption(WORDS, 0, 1, arrow)),
    press: (x: number, handle = true) => act(async () => presses(handle ? x : undefined)[0]({ stopPropagation: none, nativeEvent: at(x) })),
  };
}

const lengthOf = (a: { x1: number; x2: number }) => a.x2 - a.x1;
/** Whether each goes on from the one before it the same way, none at a jump: no step more than half of all of it. */
const eased = (seen: readonly number[]) => {
  const all = seen[seen.length - 1] - seen[0];
  const steps = seen.slice(1).map((v, i) => (v - seen[i]) / all);
  return steps.every((s) => s >= -1e-9 && s < 0.5);
};

describe("a reaction arrow drawn as long as its words", () => {
  it("goes out to them from the length it had, eased, about its middle, and back as they go", async () => {
    const p = await page();
    expect(lengthOf(p.drawn())).toBe(4);
    const seen = [4];
    await p.words();
    seen.push(lengthOf(p.drawn()));
    expect(seen[1]).toBe(4);
    for (let i = 0; i < 60; i++) {
      await p.frames(1);
      seen.push(lengthOf(p.drawn()));
      expect(p.drawn().x1).toBeCloseTo(-p.drawn().x2, 9);
    }
    expect(p.long()).toBeGreaterThan(5);
    expect(seen[60]).toBeCloseTo(p.long(), 3);
    expect(eased(seen)).toBe(true);
    // (its words taken off: back to the length it was made)
    await act(async () => p.st().removeCaption(p.st().captions[0].id));
    const back = [lengthOf(p.drawn())];
    expect(back[0]).toBe(seen[60]);
    for (let i = 0; i < 60; i++) {
      await p.frames(1);
      back.push(lengthOf(p.drawn()));
    }
    expect(back[60]).toBeCloseTo(4, 3);
    expect(eased(back)).toBe(true);
    expect(p.st().arrows[0].length).toBe(4);
  });

  it("drawn back off a structure Clean up laid out over its tail, goes there eased, its point still; and back as that is undone", async () => {
    const p = await page();
    await act(async () => {
      const a = p.st().addAtom(-5, 0, "C");
      p.st().addAtomBonded(a, -3.6, 0);
    });
    await p.frames(5);
    const seen = [p.drawn().x1];
    const goes = async (change: () => void) => {
      await act(async () => change());
      seen.splice(0, seen.length, p.drawn().x1);
      for (let i = 0; i < 60; i++) {
        await p.frames(1);
        seen.push(p.drawn().x1);
        expect(p.drawn().x2).toBeCloseTo(2, 6);
      }
      expect(eased(seen)).toBe(true);
    };
    await goes(() => p.st().relayout({ change: { atoms: p.st().model.atoms.map((a) => ({ id: a.id, x: a.x + 1.1, y: 0 })), bonds: [] }, labels: [], drawnOut: [] }));
    expect(seen[0]).toBe(-2);
    // (as far off its end, at -2.5, as it stood before)
    expect(seen[60]).toBeCloseTo(-0.9, 3);
    await goes(() => p.doc.undo());
    expect([seen[0], seen[60]]).toEqual([expect.closeTo(-0.9, 3), expect.closeTo(-2, 3)]);
  });

  it("dragged away from its words, goes as long as it is, at each frame of the way and let go", async () => {
    const p = await page();
    await p.words();
    await p.frames(60);
    const long = lengthOf(p.drawn());
    expect(long).toBeGreaterThan(p.st().arrows[0].length + 1);
    await p.press(0, false);
    await p.fire("pointermove", 1);
    await p.fire("pointermove", 8);
    const seen = [lengthOf(p.drawn())];
    for (let i = 0; i < 30; i++) {
      await p.frames(1);
      seen.push(lengthOf(p.drawn()));
    }
    await p.fire("pointerup", 8);
    await p.frames(60);
    seen.push(lengthOf(p.drawn()));
    expect(seen.every((l) => Math.abs(l - long) < 1e-3)).toBe(true);
    expect(p.st().arrows[0].x).toBeCloseTo(8, 6);
    expect(p.st().arrows[0].length).toBeCloseTo(long, 3);
  });

  it("has its ends taken hold of, and dragged, from where they are seen: the other end stays, and it goes no shorter than its words draw it", async () => {
    const p = await page();
    await p.words();
    await act(async () => p.st().setHoveredArrow(p.arrow));
    await p.frames(60);
    const { x1, x2 } = p.drawn();
    const end = p.long() / 2;
    expect([x1, x2]).toEqual([expect.closeTo(-end, 3), expect.closeTo(end, 3)]);
    // (none where the arrow as it was made ends)
    expect([p.presses(2).length, p.presses(x2).length, p.presses(x1).length]).toEqual([0, 1, 1]);
    await p.press(x2);
    await p.fire("pointermove", x2 + 0.5);
    let made = p.st().arrows[0];
    expect([made.x - made.length / 2, made.x + made.length / 2]).toEqual([expect.closeTo(-end, 6), expect.closeTo(x2 + 0.5, 6)]);
    await p.fire("pointermove", x2 - 1);
    made = p.st().arrows[0];
    expect([made.x - made.length / 2, made.x + made.length / 2]).toEqual([expect.closeTo(-end, 6), expect.closeTo(end, 6)]);
    await p.fire("pointerup", x2 - 1);
  });
});
