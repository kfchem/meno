import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf, useEditor } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider, GLIDE_MS } from "./DrawnLayout";
import { APPEAR_MOST, appearLevel, leaveLevel, strengthAt, strengthOf } from "../utils/appear";
import { COLORS } from "../../../theme/colors";
import { easeOut } from "../../../theme/motion";
import { SELECTION_SHADE } from "./selectionShade";
import { useDrawnLayout } from "./drawnLayoutContext";
import { useRidingPort } from "./besideDrawing";
import { pageComing } from "../utils/pageComing";
import type { Drawn, EditorState } from "../store/types";
import AromaticCircles2D from "./AromaticCircles2D";
import ConversationLit2D from "./ConversationLit2D";
import Fills2D from "./Fills2D";
import Lobes2D from "./Lobes2D";
import PushArrows2D from "./PushArrows2D";
import Selection2D from "./Selection2D";
import { measured } from "../../../../testing/timeouts";

// Everything a structure is drawn with, and all that stands by it, comes with it and goes with it: its lines, its ring's circle and its
// ring's fill, the shade of its selection, the handle it is turned by, the button that makes it in 3D and its port - each as strong at every frame
// as the structure is (utils/appear `strengthOf`), by the drawing's one clock. Put down, deleted, brought back by an undo. Through the
// real components, drawn into a scene without WebGL; how strong each is, read off the scene.

const drawnFaces = vi.hoisted(() => ({ items: [] as { key: string; opacity?: number }[] }));
vi.mock("../pageGl/PageShapes", async () => {
  const { useLayoutEffect } = await import("react");
  function PageShapes({ items }: { items: { key: string; opacity?: number }[] }) {
    useLayoutEffect(() => {
      drawnFaces.items = items;
      return () => void (drawnFaces.items = []);
    });
    return <group name="button" />;
  }
  return { default: PageShapes };
});
vi.mock("../pageGl/PageIcons", () => ({ default: () => null }));
vi.mock("../../../theme/cursors", async (actual) => ({ ...(await actual<object>()), holdCursor: () => () => undefined }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, `onFrame` told as it is asked to draw. */
function nothingDrawn(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const host = { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  const own = {
    render: onFrame,
    getPixelRatio: () => 1,
    domElement: { ...host, parentElement: host },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

let clock = 0;
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  const none = () => undefined;
  vi.stubGlobal("window", { addEventListener: none, removeEventListener: none, setTimeout: () => 0, clearTimeout: none, requestAnimationFrame: () => 0, cancelAnimationFrame: none, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", none);
  clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  drawnFaces.items = [];
  inks.length = 0;
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A six-membered ring, its circle on and filled with a colour, and one atom drawn out of it. */
const FILL = "#ff0000";
const ring = {
  atoms: [...Array.from({ length: 6 }, (_, i) => ({ id: i + 1, x: 1.5 * Math.cos((i * Math.PI) / 3), y: 1.5 * Math.sin((i * Math.PI) / 3), r: 0.9, el: "C" })), { id: 7, x: 3, y: 0, r: 0.9, el: "C" }],
  bonds: [...Array.from({ length: 6 }, (_, i) => ({ id: i + 1, a: i + 1, b: ((i + 1) % 6) + 1, order: i % 2 ? 1 : 2 })), { id: 7, a: 1, b: 7, order: 1 }],
};

type Shown = { drawn: number | null; circle: number | null; circleWide: number | null; circleAcross: number | null; fill: number | null; shade: number | null; shadeAcross: number | null; handle: number | null; handleAt: number | null; button: number | null; buttonWide: number | null; port: number | null; portAt: number | null; toldPage: number };

/** Each mesh of the arrows drawn, or of the orbitals' fills, in a frame: how strong, and how far across. */
type Ink = { strength: number; across: number };
const inks: { arrows: Ink[]; orbitals: Ink[] }[] = [];
const inksOf = (scene: THREE.Scene, name: string): Ink[] => {
  const out: Ink[] = [];
  scene.traverse((o) => {
    if (o.name !== name) return;
    const { geometry, material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    if (material.opacity) out.push({ strength: material.opacity, across: Math.hypot(max.x - min.x, max.y - min.y) });
  });
  return out;
};

/** Where the port stands by the selection at its size. */
const PORT = { x: 9, y: 0 };

async function page(talked = false) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const frames: Shown[] = [];
  const drawn: { now: ReturnType<typeof useDrawnLayout> | null } = { now: null };
  const port: { now: ReturnType<typeof useRidingPort<{ x: number; y: number }>> } = { now: null };
  /** The selection's port, as the page has it (SelectionPort2D). */
  function Port() {
    const any = useEditor((s) => s.sel.atoms.size > 0);
    const now = useRidingPort(any ? PORT : null, true);
    useLayoutEffect(() => void (port.now = now));
    return null;
  }
  function Seen() {
    const now = useDrawnLayout();
    useLayoutEffect(() => void (drawn.now = now));
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  let three: RootState | null = null;
  const shown = (): Shown => {
    const out: Shown = { drawn: null, circle: null, circleWide: null, circleAcross: null, fill: null, shade: null, shadeAcross: null, handle: null, handleAt: null, button: null, buttonWide: null, port: port.now?.strength ?? null, portAt: port.now?.port.x ?? null, toldPage: pageComing(store).strength() };
    const first = drawn.now?.atoms[0]?.id;
    if (first != null) out.drawn = strengthOf(first, drawn.now!.growing, drawn.now!.held);
    const full = new THREE.Color(SELECTION_SHADE);
    const fillOf = new THREE.Color(FILL);
    three?.scene.traverse((o) => {
      if (o.name === "button") out.buttonWide = o.parent!.scale.x;
      const m = o as THREE.Mesh;
      const material = m.material as (THREE.MeshBasicMaterial & { isLineMaterial?: boolean; linewidth?: number }) | undefined;
      if (material?.isLineMaterial) {
        out.circle = material.opacity;
        out.circleWide = material.linewidth ?? null;
        m.geometry.computeBoundingSphere();
        out.circleAcross = m.geometry.boundingSphere!.radius;
      } else if ((o as THREE.InstancedMesh).isInstancedMesh && m.geometry.type === "CircleGeometry") {
        const c = new THREE.Color();
        if ((o as THREE.InstancedMesh).count) {
          (o as THREE.InstancedMesh).getColorAt(0, c);
          out.shade = (1 - c.r) / (1 - full.r);
          const at = new THREE.Matrix4();
          (o as THREE.InstancedMesh).getMatrixAt(0, at);
          out.shadeAcross = at.elements[0];
        }
      } else if (material?.vertexColors && m.geometry.getAttribute("color")?.itemSize === 4) {
        const c = m.geometry.getAttribute("color");
        if (c.count) {
          expect(c.getX(0)).toBeCloseTo(fillOf.r, 5);
          // (painted once where pieces overlap while it is faint, and never in the later pass of what is see-through)
          expect(material.stencilWrite).toBe(c.getW(0) < 1);
          expect(material.transparent).toBe(false);
          out.fill = c.getW(0);
        }
      } else if (material?.userData.seen && material.color.equals(new THREE.Color(COLORS.highlight))) {
        out.handle = material.opacity;
        out.handleAt = o.parent!.position.y;
      }
    });
    out.button = drawnFaces.items[0]?.opacity ?? null;
    if (three) inks.push({ arrows: inksOf(three.scene, "arrows-drawn"), orbitals: inksOf(three.scene, "orbital-fill") });
    return out;
  };
  await act(async () => {
    await root.configure({ gl: nothingDrawn(() => void frames.push(shown())) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Fills2D />
          <AromaticCircles2D />
          <Lobes2D />
          <PushArrows2D />
          {talked ? <ConversationLit2D /> : <Selection2D make3d={() => undefined} />}
          <Seen />
          <Port />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let t = 0;
  const run = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => three!.advance(t, true));
    }
  };
  /** What each of the `n` frames after `edit` showed. */
  const after = async (edit: () => void, n: number) => {
    await act(async () => edit());
    const from = frames.length;
    await run(n);
    return frames.slice(from);
  };
  const put = () =>
    after(() => {
      st().pasteModel({ ...ring, arrows: [], pluses: [], ringFills: { "1-2-3-4-5-6": FILL } } as unknown as Drawn);
      st().setRingEnabled("1-2-3-4-5-6", true);
    }, 40);
  return { doc, store, st, after, put };
}

const step = 1000 / 60;
const coming = (n: number) => strengthAt(appearLevel(0, n * step));
const going = (n: number) => strengthAt(leaveLevel(0, n * step));
const PARTS = ["drawn", "circle", "fill", "shade", "handle", "button", "port"] as const;

describe("all that is drawn of a structure, and by it, comes and goes with it", () => {
  it("each as strong as the structure in every frame of a put-down, from the first", async () => {
    const { put } = await page();
    const frames = await put();
    for (let n = 0; n < 14; n++) for (const part of PARTS) expect(frames[n][part], `${part} at frame ${n}`).toBeCloseTo(coming(n), 4);
    for (const part of PARTS) if (part !== "port") expect(frames[39][part], part).toBeCloseTo(1, 5);
    // (and told of so, for what gives way to it: the empty page's line)
    for (let n = 0; n < 14; n++) expect(frames[n].toldPage, `frame ${n}`).toBeCloseTo(coming(n), 4);
    expect(frames[39].toldPage).toBe(1);
    // (the port from the middle out to its place, and then the page's own)
    for (let n = 1; n < 13; n++) expect(frames[n].portAt!).toBeGreaterThan(frames[n - 1].portAt!);
    expect(frames[0].portAt!).toBeLessThan(1.5);
    expect(frames[39].port).toBeNull();
    // (the circle's line as fine as the structure is small)
    expect(frames[8].circleWide! / frames[39].circleWide!).toBeCloseTo(appearLevel(0, 8 * step), 4);
  });

  it("each as strong as the structure in every frame of a delete, the handle and the button drawn in toward it, and gone with it", async () => {
    const { st, put, after } = await page();
    const before = (await put())[39];
    const frames = await after(() => st().deleteSelection(), 16);
    for (let n = 0; n < 14; n++) for (const part of PARTS) expect(frames[n][part], `${part} at frame ${n}`).toBeCloseTo(going(n), 4);
    expect(frames[0].handleAt).toBeCloseTo(before.handleAt!, 6);
    expect(frames[0].portAt).toBeCloseTo(PORT.x, 6);
    for (let n = 1; n < 14; n++) for (const at of ["handleAt", "portAt"] as const) expect(frames[n][at]!, at).toBeLessThan(frames[n - 1][at]!);
    for (const f of frames) expect(f.toldPage).toBe(0);
    // (the button as large as it was till it is gone, as the handle is)
    for (let n = 0; n < 14; n++) expect(frames[n].buttonWide, `frame ${n}`).toBe(before.buttonWide);
    for (const part of ["circle", "fill", "shade", "handle", "port", "drawn"] as const) expect(frames[14][part], part).toBeNull();
    expect(frames[15].handle).toBeNull();
  });

  it("each as strong as the structure as an undo brings it back, and as a redo takes it again", async () => {
    const { doc, st, put, after } = await page();
    await put();
    await after(() => st().deleteSelection(), 20);
    const back = await after(() => doc.undo(), 30);
    for (let n = 0; n < 14; n++) for (const part of ["drawn", "circle", "fill"] as const) expect(back[n][part], `${part} at frame ${n}`).toBeCloseTo(coming(n), 4);
    // (selected again as it is brought back, or not: what is shown of it is no stronger than it)
    for (let n = 0; n < 14; n++) for (const part of ["shade", "handle", "button"] as const) if (back[n][part] != null) expect(back[n][part]!).toBeLessThanOrEqual(coming(n) + 1e-4);
    const again = await after(() => doc.redo(), 16);
    for (let n = 0; n < 14; n++) for (const part of ["drawn", "circle", "fill"] as const) expect(again[n][part], `${part} at frame ${n}`).toBeCloseTo(going(n), 4);
    expect(again[14].circle).toBeNull();
    expect(again[14].fill).toBeNull();
  });

  it("the circle and the fill an undo of the put-down takes from the page go with the structure, not a step ahead", async () => {
    const { doc, st, after } = await page();
    await after(() => st().pasteModel({ ...ring, arrows: [], pluses: [], ringFills: { "1-2-3-4-5-6": FILL } } as unknown as Drawn), 30);
    const frames = await after(() => doc.undo(), 16);
    expect(st().ringFills).toEqual({});
    for (let n = 0; n < 14; n++) expect(frames[n].fill, `frame ${n}`).toBeCloseTo(going(n), 4);
    expect(frames[14].fill).toBeNull();
  });

  it("what a conversation drew is lit as it is drawn: its light as strong and as small as the structure, coming and going", async () => {
    const { store, st, after } = await page(true);
    const size = (level: (at: number, ms: number) => number, n: number) => level(0, n * step);
    const frames = await after(() => {
      st().pasteModel({ ...ring, arrows: [], pluses: [] } as unknown as Drawn);
      store.setState({ talking: { 7: { running: false, lit: { atoms: st().model.atoms.map((a) => a.id), bonds: st().model.bonds.map((b) => b.id) } } } } as unknown as Partial<EditorState>);
    }, 40);
    for (let n = 0; n < 14; n++) {
      expect(frames[n].shade, `frame ${n}`).toBeCloseTo(coming(n), 4);
      expect(frames[n].shadeAcross, `frame ${n}`).toBeCloseTo(size(appearLevel, n), 5);
    }
    expect(frames[39].shade).toBeCloseTo(1, 5);
    const gone = await after(() => {
      st().selectAll();
      st().deleteSelection();
    }, 16);
    for (let n = 0; n < 14; n++) {
      expect(gone[n].shade, `frame ${n}`).toBeCloseTo(going(n), 4);
      expect(gone[n].shadeAcross, `frame ${n}`).toBeCloseTo(size(leaveLevel, n), 5);
    }
    expect(gone[14].shade).toBeNull();
  });

  it("one too large to be laid out at each size comes and goes at its size, all of it by its strength alone: its circle's line and its shade as wide as they are", async () => {
    const { st, after } = await page();
    const many = Array.from({ length: Math.ceil((APPEAR_MOST + 1) / ring.atoms.length) }, (_, k) => k);
    const model = {
      atoms: many.flatMap((k) => ring.atoms.map((a) => ({ ...a, id: a.id + 10 * k, x: a.x + 8 * k }))),
      bonds: many.flatMap((k) => ring.bonds.map((b) => ({ ...b, id: b.id + 10 * k, a: b.a + 10 * k, b: b.b + 10 * k }))),
    };
    const frames = await after(() => {
      st().pasteModel({ ...model, arrows: [], pluses: [], ringFills: { "1-2-3-4-5-6": FILL } } as unknown as Drawn);
      st().setRingEnabled("1-2-3-4-5-6", true);
    }, 24);
    const gone = await after(() => st().deleteSelection(), 15);
    for (const part of ["drawn", "circle", "fill", "shade"] as const) {
      for (let n = 0; n < 14; n++) expect(frames[n][part], `${part} at frame ${n}`).toBeCloseTo(coming(n), 4);
      for (let n = 0; n < 14; n++) expect(gone[n][part], `${part} at frame ${n} going`).toBeCloseTo(going(n), 4);
      expect(gone[14][part], part).toBeNull();
    }
    for (const part of ["circleWide", "shadeAcross"] as const) for (const f of [...frames, ...gone.slice(0, 14)]) expect(f[part], part).toBeCloseTo(frames[23][part]!, 6);
  });

  it("a structure selected on its way in is shaded, and its handle and button come, by a fade of their own: none of them jumps in", async () => {
    const { st, after } = await page();
    await after(() => {
      st().pasteModel({ ...ring, arrows: [], pluses: [] } as unknown as Drawn);
      st().setSel({ atoms: new Set(), bonds: new Set() });
    }, 7);
    const frames = await after(() => st().selectAll(), 40);
    for (const part of ["shade", "handle", "button"] as const) {
      expect(frames[0][part] ?? 0, part).toBeLessThan(0.5);
      for (let n = 1; n < 40; n++) expect((frames[n][part] ?? 0) - (frames[n - 1][part] ?? 0), `${part} at frame ${n}`).toBeLessThan(0.35);
      expect(frames[39][part], part).toBeCloseTo(1, 1);
    }
    // (and its port, by the page's own fade)
    expect(frames.every((f) => f.port == null)).toBe(true);
  });

  it("a structure drawn on the page, not put down, is there whole in its first frame, and told of so", async () => {
    const { doc, after } = await page();
    const frames = await after(() => doc.edit("draw", (d) => ({ ...d, model: ring as never, nextId: 50 })), 2);
    expect(frames.map((f) => [f.drawn, f.toldPage])).toEqual([[1, 1], [1, 1]]);
  });

  it("the port goes with what it stood by, never with another structure: none for one deleted where the selection had no port", async () => {
    const { st, put, after } = await page();
    await put();
    const first = new Set(st().sel.atoms);
    await after(() => st().pasteModel({ ...ring, atoms: ring.atoms.map((a) => ({ ...a, x: a.x + 20 })), arrows: [], pluses: [] } as unknown as Drawn), 30);
    const second = new Set([...st().sel.atoms].filter((id) => !first.has(id)));
    // (the first deleted with nothing selected: no port of the second's goes with it)
    const frames = await after(() => {
      st().setSel({ atoms: first, bonds: new Set() });
      st().deleteSelection();
    }, 16);
    expect(second.size).toBeGreaterThan(0);
    expect(frames[3].drawn).not.toBeNull();
    expect(frames.every((f) => f.port == null)).toBe(true);
  });

  it("a circle turned on in a structure in view grows from its middle, whole, and the fill whole beside it", async () => {
    const { st, after } = await page();
    await after(() => st().pasteModel({ ...ring, arrows: [], pluses: [], ringFills: { "1-2-3-4-5-6": FILL } } as unknown as Drawn), 30);
    const on = await after(() => st().setRingEnabled("1-2-3-4-5-6", true), 30);
    expect(on[1].circle).toBe(1);
    expect(on[1].circleAcross! / on[29].circleAcross!).toBeGreaterThan(0);
    expect(on[1].circleAcross! / on[29].circleAcross!).toBeLessThan(0.7);
    expect(on[29].circle).toBe(1);
    expect(on[1].fill).toBe(1);
  });

  it("a circle turned on or off is as large as the drawing says, in step with the double bonds it stands for, from the frame of the change on, and never see-through", async () => {
    const { st, after } = await page();
    await after(() => st().pasteModel({ ...ring, arrows: [], pluses: [] } as unknown as Drawn), 30);
    const on = await after(() => st().setRingEnabled("1-2-3-4-5-6", true), 30);
    const off = await after(() => st().setRingEnabled("1-2-3-4-5-6", false), 30);
    // (the page's way there, a frame at a time: neither the circle's own clock nor a step behind)
    const ease = (n: number) => easeOut(Math.min(1, ((n + 1) * 1000) / 60 / GLIDE_MS));
    for (const n of [0, 2, 5, 8]) {
      expect(on[n].circleAcross! / on[29].circleAcross!, `on at ${n}`).toBeCloseTo(ease(n), 3);
      expect(off[n].circleAcross! / on[29].circleAcross!, `off at ${n}`).toBeCloseTo(1 - ease(n), 3);
      expect([on[n].circle, off[n].circle]).toEqual([1, 1]);
    }
    expect([on[29].circle, off[29].circle]).toEqual([1, null]);
  });
});

describe("the arrows and orbitals on a structure come and go with it", () => {
  /** The ring put down with an electron-pushing arrow, an arrow between atoms and an orbital on it, all in view. */
  async function withArrows() {
    const p = await page();
    await p.put();
    const at = p.st().model.atoms.map((a) => a.id);
    await p.after(() => {
      p.st().addPush({ atom: at[6] }, { atom: at[0] }, false);
      p.st().addLink({ atom: at[1] }, { atom: at[3] });
      p.st().addOrbitals("p", [{ atom: at[4] }]);
    }, 40);
    const [full] = inks.slice(-1);
    expect([full.arrows.length, full.orbitals.length].every((n) => n > 0)).toBe(true);
    for (const i of [...full.arrows, ...full.orbitals]) expect(i.strength).toBe(1);
    const inksAfter = async (edit: () => void, n: number) => {
      const from = inks.length;
      await p.after(edit, n);
      return inks.slice(from);
    };
    return { ...p, at, full, inksAfter };
  }
  /** Each arrow and orbital of `frame` as strong as `strength`, and `k` of its size: the arrows apart, by how far across they are. */
  const chosen = (store: Awaited<ReturnType<typeof page>>["store"], ids: readonly number[]) => store.setState((s) => ({ ...s, sel: { atoms: new Set(ids), bonds: new Set() } }));
  const as = (frame: (typeof inks)[number], full: (typeof inks)[number], strength: number, k: number, n: number) => {
    const across = (of: readonly Ink[]) => Math.max(...of.map((i) => i.across));
    for (const kind of ["arrows", "orbitals"] as const) {
      expect(frame[kind].length, `${kind} at frame ${n}`).toBeGreaterThan(0);
      for (const i of frame[kind]) expect(i.strength, `${kind} at frame ${n}`).toBeCloseTo(strength, 4);
    }
    expect(across(frame.orbitals) / across(full.orbitals), `orbital at frame ${n}`).toBeCloseTo(k, 4);
    const all = frame.arrows.map((i) => i.across);
    expect(Math.max(...all), `arrows at frame ${n}`).toBeLessThanOrEqual(across(full.arrows) * k + 1e-3);
  };

  it("in every frame of a delete, of the undo that brings it back and of the redo: as large and as strong as it", async () => {
    const { doc, store, st, at, full, inksAfter } = await withArrows();
    const gone = await inksAfter(() => (chosen(store, at), st().deleteSelection()), 16);
    expect(st().relations).toEqual([]);
    for (let n = 0; n < 14; n++) as(gone[n], full, going(n), leaveLevel(0, n * step), n);
    expect(gone[14]).toEqual({ arrows: [], orbitals: [] });
    const back = await inksAfter(() => doc.undo(), 30);
    expect(st().relations).toHaveLength(3);
    for (let n = 0; n < 14; n++) as(back[n], full, coming(n), appearLevel(0, n * step), n);
    expect(back[29].orbitals).toEqual(full.orbitals);
    const again = await inksAfter(() => doc.redo(), 16);
    for (let n = 0; n < 14; n++) as(again[n], full, going(n), leaveLevel(0, n * step), n);
    expect(again[14]).toEqual({ arrows: [], orbitals: [] });
  }, measured(1_750));

  it("brought back while they leave, each is drawn once", async () => {
    const { doc, store, st, at, full, inksAfter } = await withArrows();
    await inksAfter(() => (chosen(store, at), st().deleteSelection()), 5);
    const back = await inksAfter(() => doc.undo(), 30);
    for (const f of back) expect(f.orbitals).toHaveLength(full.orbitals.length);
    expect(back[29].orbitals).toEqual(full.orbitals);
  });

  it("an arrow to a structure that leaves goes with that one, and those on the one that stays stay whole", async () => {
    const { store, st, at, inksAfter, after } = await withArrows();
    await after(() => {
      const far = st().addAtom(9, 0, "O");
      st().addPush({ atom: at[6] }, { atom: far }, false);
    }, 40);
    const far = Math.max(...st().model.atoms.map((a) => a.id));
    const [before] = inks.slice(-1);
    const gone = await inksAfter(() => (chosen(store, [far]), st().deleteSelection()), 16);
    for (let n = 0; n < 14; n++) {
      expect(gone[n].orbitals).toEqual(before.orbitals);
      const fainter = gone[n].arrows.filter((i) => i.strength !== 1);
      if (n) expect(fainter, `frame ${n}`).toHaveLength(1);
      for (const i of fainter) expect(i.strength).toBeCloseTo(going(n), 4);
    }
    expect(gone[14].arrows.every((i) => i.strength === 1)).toBe(true);
  }, measured(1_400));

  it("an arrow laid otherwise with nothing else on its way asks for each frame of it, and for none after", async () => {
    const { st, after } = await withArrows();
    const link = st().relations!.find((r) => r.kind === "link")!.id;
    let asked = 0;
    const [root] = [...(_roots as unknown as Map<unknown, { store: { setState(x: object): void; getState(): RootState } }>).values()].slice(-1);
    await act(async () => root.store.setState({ invalidate: () => void asked++ }));
    await after(() => st().updateLink(link, { side: -1 }), 40);
    asked = 0;
    // (as while the page draws a frame: what changes in the scene then asks for none itself)
    root.store.getState().internal.frames = 1;
    await after(() => st().updateLink(link, { side: 1 }), 0);
    // (as the page draws: a frame only where one was asked for)
    let drawn = 0;
    while (asked && drawn < 60) {
      asked = 0;
      await after(() => undefined, 1);
      drawn++;
    }
    const rest = JSON.stringify(inks[inks.length - 1]);
    await after(() => undefined, 40);
    expect([drawn > 5 && drawn < 60 ? "all its way" : `${drawn} frames`, JSON.stringify(inks[inks.length - 1]) === rest]).toEqual(["all its way", true]);
  });
});
