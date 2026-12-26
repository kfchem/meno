import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { addStep } from "../utils/stepPutIn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { selectionMover, selectionMoving } from "../utils/dragSelection";
import { arrowDrop } from "../utils/arrowDrop";
import { structureOf } from "../utils/tiedCaptions";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout } from "./drawnLayoutContext";
import { ThingGroup } from "../presenting/AwayGroup";
import type { EditorState } from "../store/types";
import ThingWays2D from "./ThingWays2D";

// A step put into a scheme undone and done again, through the real provider: in every frame drawn, the arrows and the words over them as
// far along as the compounds they stand among, nothing at its new place first (utils/thingWays). The things are drawn here as groups of
// their own, as each kind's component draws them.

vi.mock("./Labels2D", () => ({ WholeTexts2D: () => null }));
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
  selectionMoving.active = false;
  vi.restoreAllMocks();
});

const chain = (x: number, first: number, last: string, y = 0) => [0, 1, 2].map((i) => ({ id: first + i, x: x + 1.56 * i, y: y + (i % 2 ? 0.9 : 0), r: 0.9, el: i === 2 ? last : "C" }));

/** Three compounds in a row, the two arrows between them with words over them, a "+", a rectangle, a line written by hand, a picture and a cycle past them, and a compound far under the row; and the frames drawn. */
async function page() {
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().putRead({ atoms: [...chain(0, 0, "O"), ...chain(11, 3, "N"), ...chain(22, 6, "S"), ...chain(5, 9, "F", -14)], bonds: [0, 3, 6, 9].flatMap((k) => [{ id: 50 + k, a: k, b: k + 1, order: 1 }, { id: 51 + k, a: k + 1, b: k + 2, order: 1 }]) } as never, {
    arrows: [{ x: 7, y: 0.45, angle: 0, length: 4 }, { x: 18, y: 0.45, angle: 0, length: 4 }],
    pluses: [{ x: 28, y: 0.45 }],
    captions: [],
  } as never);
  doc.edit("marks", (d) => ({
    ...d,
    nextCaptionId: 10,
    captions: [{ id: 1, x: 18, y: 1.8, text: "H2, Pd", arrow: d.arrows![1].id }, { id: 2, x: 31, y: 0.45, text: "overall" }],
    shapes: [{ id: 1, kind: "rect", x0: 33, y0: -0.5, x1: 35, y1: 1.4 }],
    inks: [{ id: 1, pen: "pen", width: 0, strokes: [{ points: [36, 0, 0.5, 37, 1, 0.5] }] }],
    pictures: [{ id: 1, name: "a", sha256: "0", media: "image/png", px: [1, 1], x: 39, y: 0.45, w: 1, h: 1 }],
    cycles: [{ id: 1, x: 44, y: 0.45, r: 3 }],
  }) as never);
  const drawn = new Map<string, number>();
  /** Each thing in a group of its own where it lies; and where each atom is drawn. */
  function Things() {
    const { atoms } = useDrawnLayout();
    const s = st() as EditorState;
    useLayoutEffect(() => void atoms.forEach((a) => drawn.set(`atom ${a.id}`, a.x)));
    const at = (x: number) => <group position={[x, 0, 0]} />;
    return (
      <>
        {s.arrows.map((a) => <ThingGroup key={`a${a.id}`} thing={`arrow:${a.id}`}>{at(a.x)}</ThingGroup>)}
        {s.captions.map((c) => <ThingGroup key={`c${c.id}`} thing={`caption:${c.id}`}>{at(c.x)}</ThingGroup>)}
        {s.pluses.map((p) => <ThingGroup key={`p${p.id}`} thing={`plus:${p.id}`}>{at(p.x)}</ThingGroup>)}
        {s.shapes.map((q) => <ThingGroup key={`s${q.id}`} thing={`shape:${q.id}`}>{at(q.x0)}</ThingGroup>)}
        {s.inks.map((k) => <ThingGroup key={`i${k.id}`} thing={`ink:${k.id}`}>{at(k.strokes[0].points[0])}</ThingGroup>)}
        {s.pictures.map((p) => <ThingGroup key={`q${p.id}`} thing={`picture:${p.id}`}>{at(p.x)}</ThingGroup>)}
        {s.cycles.map((c) => <ThingGroup key={`y${c.id}`} thing={`cycle:${c.id}`}>{at(c.x)}</ThingGroup>)}
      </>
    );
  }
  const frames: Map<string, number>[] = [];
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const keys = () => { const s = st(); return [...s.arrows.map((a) => `arrow:${a.id}`), ...s.captions.map((c) => `caption:${c.id}`), ...s.pluses.map((p) => `plus:${p.id}`), ...s.shapes.map((q) => `shape:${q.id}`), ...s.inks.map((k) => `ink:${k.id}`), ...s.pictures.map((p) => `picture:${p.id}`), ...s.cycles.map((c) => `cycle:${c.id}`)]; };
  const look = () => {
    const scene = three().scene;
    scene.updateMatrixWorld(true);
    const groups = scene.children[0]?.children ?? [];
    const now = new Map(drawn);
    keys().forEach((key, i) => now.set(key, new THREE.Vector3().setFromMatrixPosition(groups[i].children[0].matrixWorld).x));
    frames.push(now);
  };
  await act(async () => {
    await root.configure({ gl: counted(look) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <group><Things /></group>
          <ThingWays2D />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  const three = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  mounted.push(() => act(async () => void root.unmount()));
  let t = 0;
  const run = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => three().advance(t, true));
    }
  };
  /** What is drawn in the `n` frames after `act_`, the first of them the next. */
  const after = async (n: number, act_: () => void): Promise<Map<string, number>[]> => {
    const at = frames.length;
    await act(async () => act_());
    await run(n);
    return frames.slice(at);
  };
  await run(3);
  return { doc, store, st, after };
}

describe("a step put into a scheme, undone and done again", () => {
  it("goes back and on again with its arrows, words and marks as far along as its compounds in every frame", async () => {
    const { doc, store, st, after } = await page();
    const [a1, a2] = st().arrows.map((a) => a.id);
    const [second] = st().model.atoms.filter((a) => a.el === "N").map((a) => a.id);
    const wider = await after(20, () => addStep(store, a1, { x: 7.2, y: 0.45 }));
    const wide = wider[19].get(`atom ${second}`)!;
    const by = wide - (11 + 3.12);
    expect(by).toBeGreaterThan(7);
    const made = st().arrows.find((a) => a.id !== a1 && a.id !== a2)!.id;
    const goes = [`arrow:${a2}`, "caption:1", "caption:2", "plus:1", "shape:1", "ink:1", "picture:1", "cycle:1"];
    for (const [undone, move] of [[true, () => void doc.undo()], [false, () => void doc.redo()]] as const) {
      const [was] = (await after(1, () => {})).slice(-1);
      const seen = await after(20, move);
      const [last] = seen.slice(-1);
      const shareOf = (f: Map<string, number>, key: string) => (f.get(key)! - was.get(key)!) / (undone ? -by : by);
      for (const [n, f] of seen.entries()) for (const key of goes) expect(shareOf(f, key), `${undone ? "undo" : "redo"}, frame ${n}, ${key}`).toBeCloseTo(shareOf(f, `atom ${second}`), 5);
      expect(shareOf(seen[0], `arrow:${a2}`)).toBeLessThan(0.5);
      expect(shareOf(seen[3], `arrow:${a2}`)).toBeGreaterThan(shareOf(seen[0], `arrow:${a2}`));
      expect(shareOf(last, `arrow:${a2}`)).toBeCloseTo(1, 6);
      // (the arrow there was, in its place all the while; and the step's own arrow, done again, out of it with the rest)
      for (const f of seen) expect(f.get(`arrow:${a1}`)).toBeCloseTo(7, 6);
      if (!undone) for (const [n, f] of seen.entries()) expect((f.get(`arrow:${made}`)! - 7) / by, `frame ${n}`).toBeCloseTo(shareOf(f, `atom ${second}`), 5);
    }
  });

  it("does so for a compound dropped on the arrow, which goes back to where it was picked up and in again with the rest", async () => {
    const { doc, store, st, after } = await page();
    const [a1, a2] = st().arrows.map((a) => a.id);
    const atom = (el: string) => st().model.atoms.find((a) => a.el === el)!;
    const held = [...structureOf(st().model.bonds, atom("F").id)];
    store.setState({ sel: { atoms: new Set(held), bonds: new Set() } } as never);
    const [mover, onArrow] = [selectionMover(store, "drag-1"), arrowDrop(store)];
    const from = st().model.atoms.find((a) => a.id === held[0])!;
    const over = { x: 7.2, y: 0.45 };
    selectionMoving.active = true;
    const step = () => { mover.to(over.x - from.x, over.y - from.y); onArrow.step("drag-1", over, mover.atoms); };
    await after(1, step);
    await after(40, step);
    await after(1, step);
    await act(async () => void onArrow.drop("drag-1", mover.atoms));
    selectionMoving.active = false;
    await after(30, () => {});
    expect(st().arrows).toHaveLength(3);
    const made = st().arrows.find((a) => a.id !== a1 && a.id !== a2)!.id;
    const all = [`arrow:${a2}`, "caption:1", "caption:2", "plus:1", "shape:1", "ink:1", "picture:1", "cycle:1", `atom ${atom("F").id}`];
    for (const move of [() => void doc.undo(), () => void doc.redo()]) {
      const [was] = await after(1, () => {});
      const seen = await after(24, move);
      const end = seen[23];
      const share = (f: Map<string, number>, key: string) => (f.get(key)! - was.get(key)!) / (end.get(key)! - was.get(key)!);
      const n = `atom ${atom("N").id}`;
      expect(Math.abs(end.get(n)! - was.get(n)!)).toBeGreaterThan(5);
      expect(share(seen[0], n)).toBeLessThan(0.5);
      for (const [i, f] of seen.entries()) for (const key of all) expect(share(f, key), `frame ${i}, ${key}`).toBeCloseTo(share(f, n), 5);
      // (the step's own arrow, done again, out of the one it stands on from)
      if (st().arrows.length === 3) for (const [i, f] of seen.entries()) expect((f.get(`arrow:${made}`)! - f.get(`arrow:${a1}`)!) / (end.get(`arrow:${made}`)! - end.get(`arrow:${a1}`)!), `frame ${i}`).toBeCloseTo(share(f, n), 5);
    }
    expect(st().arrows).toHaveLength(3);
  });

  it("is where it is put at once with a hand on the page, and a thing changed otherwise than moved is so at once", async () => {
    const { doc, store, after } = await page();
    selectionMoving.active = true;
    const held = await after(1, () => void doc.edit("drag", (d) => ({ ...d, arrows: d.arrows!.map((a) => ({ ...a, x: a.x + 5 })) })));
    expect([...held[0]].flatMap(([k, x]) => (k.startsWith("arrow") ? [x] : []))).toEqual([expect.closeTo(12, 6), expect.closeTo(23, 6)]);
    selectionMoving.active = false;
    const longer = await after(1, () => void doc.edit("reshape", (d) => ({ ...d, arrows: d.arrows!.map((a) => ({ ...a, x: a.x + 5, length: 14 })) })));
    expect([...longer[0]].flatMap(([k, x]) => (k.startsWith("arrow") ? [x] : []))).toEqual([expect.closeTo(17, 6), expect.closeTo(28, 6)]);
    // (another page in its place, its arrows of the same ids: none of them on a way from the page before)
    const opened = await after(1, () => store.getState().openWorkspace({ ...readWorkspace(workspaceText(store.getState()))!, drawn: { atoms: [], bonds: [], arrows: [{ id: 1, x: -20, y: 0, angle: 0, length: 14 }] } } as never, true));
    expect(opened[0].get(`arrow:${store.getState().arrows[0].id}`)).toBeCloseTo(-20, 6);
  });
});
