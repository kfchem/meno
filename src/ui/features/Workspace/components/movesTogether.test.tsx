import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useCallback, useLayoutEffect, useState } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnClock, useDrawnLayout } from "./drawnLayoutContext";
import type { Drawn } from "../store/types";
import Captions2D from "./Captions2D";

// A structure on its way to a new place and the words tied to it, through the real provider and the real words: in every frame drawn, each
// as far along as the other, from the first - by the drawing's one clock, however late a frame comes and however long the page's own time
// has gone on (drawnLayoutContext `DrawnClock`).

const wordsDrawn = vi.hoisted(() => ({ x: null as number | null }));
vi.mock("./Labels2D", async () => {
  const { useLayoutEffect, useRef, createElement } = await import("react");
  return {
    WholeTexts2D: () => {
      const g = useRef<{ parent: { position: { x: number }; parent: { position: { x: number } } } }>(null);
      useLayoutEffect(() => {
        // (in the group their letters are set about, in the one of the words)
        const about = g.current?.parent;
        wordsDrawn.x = about ? about.parent.position.x + about.position.x : null;
      });
      return createElement("group", { ref: g as never });
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing, telling each frame it is asked to draw. */
function counted(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy(
    {
      render: onFrame,
      getPixelRatio: () => 1,
      domElement: { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
      xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
    },
    handler,
  );
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

async function page() {
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const drawn = { x: null as number | null, steps: 0, renders: 0 };
  function Seen() {
    const { atoms } = useDrawnLayout();
    useLayoutEffect(() => void (drawn.x = atoms[0]?.x ?? null));
    return null;
  }
  /** Something else that moves by the clock: how often it was told, and drawn again. */
  function Mover({ on }: { on: boolean }) {
    const [, again] = useState(0);
    const step = useCallback(() => {
      drawn.steps++;
      again((n) => n + 1);
    }, []);
    useDrawnClock(on, step);
    useLayoutEffect(() => void drawn.renders++);
    return null;
  }
  const frames: { atom: number | null; words: number | null; steps: number; renders: number }[] = [];
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const render = (on: boolean) =>
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Seen />
          <Captions2D />
          <Mover on={on} />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  await act(async () => {
    await root.configure({ gl: counted(() => void frames.push({ atom: drawn.x, words: wordsDrawn.x, steps: drawn.steps, renders: drawn.renders })) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    render(false);
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let t = 0;
  /** A frame `dt` seconds after the last, the page's own time gone on by `wall`. */
  const frame = async (dt = 1 / 60, wall = dt) => {
    clock += wall * 1000;
    t += dt;
    await act(async () => three.advance(t, true));
  };
  /** A three-atom row with words under it, at rest; then the two moved 10 to the right in one edit, and the frames after it. */
  const moved = async () => {
    await act(async () => {
      const atoms = [0, 1, 2].map((i) => ({ id: i + 1, x: 1.3 * i, y: i % 2 ? 0.75 : 0, r: 0.9, el: "C" }));
      st().pasteModel({ atoms, bonds: [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }], arrows: [], pluses: [] } as unknown as Drawn);
      st().addCaption("compound 1", 1.3, -3, undefined, undefined, undefined, undefined, { of: { atom: st().model.atoms[0].id } });
    });
    for (let i = 0; i < 20; i++) await frame();
    const from = frames[19];
    const at = frames.length;
    await act(async () =>
      doc.edit("clean up", (d) => ({
        ...d,
        model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 10 })) },
        captions: (d.captions ?? []).map((c) => ({ ...c, x: c.x + 10 })),
      })),
    );
    return () => frames.slice(at).map((f) => ({ atom: f.atom! - from.atom!, words: f.words! - from.words! }));
  };
  return { frames, frame, moved, render, drawn };
}

describe("a structure on its way and the words tied to it", () => {
  it("are as far along as each other in every frame, from the first, each frame a step on", async () => {
    const { frame, moved } = await page();
    const way = await moved();
    for (let i = 0; i < 16; i++) await frame();
    const seen = way();
    for (let n = 0; n < 16; n++) expect(seen[n].words, `frame ${n}`).toBeCloseTo(seen[n].atom, 6);
    for (let n = 1; n < 13; n++) expect(seen[n].atom).toBeGreaterThan(seen[n - 1].atom);
    expect(seen[0].atom).toBeGreaterThan(0.1);
    expect(seen[15].atom).toBeCloseTo(10, 6);
  });

  it("are so where the page's own time goes on ahead of the frames: neither leaps", async () => {
    const { frame, moved } = await page();
    const way = await moved();
    // (a drawing slow to lay out: its first frame a fifth of a second late; then frames at half the pace of the page's time)
    await frame(1 / 60, 0.2);
    for (let i = 0; i < 8; i++) await frame(1 / 60, 1 / 30);
    const seen = way();
    for (let n = 0; n < 9; n++) expect(seen[n].words, `frame ${n}`).toBeCloseTo(seen[n].atom, 6);
    expect(seen[0].words).toBeLessThan(3);
    expect(seen[8].words).toBeLessThan(10);
  });
});

describe("what else moves by the drawing's clock", () => {
  it("is told of each frame's step before that frame is drawn - drawn anew in it - and of none once it is at rest", async () => {
    const { frames, frame, render, drawn } = await page();
    await act(async () => render(true));
    const at = { frames: frames.length, steps: drawn.steps, renders: drawn.renders };
    for (let i = 0; i < 5; i++) await frame();
    expect(frames.slice(at.frames).map((f) => f.steps - at.steps)).toEqual([1, 2, 3, 4, 5]);
    expect(frames.slice(at.frames).map((f) => f.renders - at.renders)).toEqual([1, 2, 3, 4, 5]);
    await act(async () => render(false));
    const rest = drawn.steps;
    for (let i = 0; i < 3; i++) await frame();
    expect(drawn.steps).toBe(rest);
  });
});
