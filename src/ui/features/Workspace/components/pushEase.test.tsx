/**
 * An arrow on the page laid again otherwise than it was (PushArrows2D), drawn into a scene without WebGL: an electron-pushing arrow
 * glides to its new place as an arrow between atoms does, in the same time and past the same threshold, comes to it exactly, and asks for
 * no frame after that; under a press held it follows the pointer as it is. Its clock is the drawing's (drawnLayoutContext `DrawnClock`),
 * brought on by the frames as components/DrawnLayout brings it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, extend, flushSync, useFrame, useThree } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnClock, DrawnClockContext, DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DURATION, EASE, eased } from "../../../theme/motion";
import { pushesShown } from "../utils/pushesShown";
import PushArrows2D from "./PushArrows2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
  const own = { render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

const B = NOMINAL_BOND_LENGTH;
const MOVE = DURATION.move * 1000;
type P = { x: number; y: number };
const KEYS = ["start", "c1", "c2", "end"] as const;

/** The drawing's clock a step on in each frame drawn, and all that hears it with it, as components/DrawnLayout has it. */
function ClockOn({ clock }: { clock: DrawnClock }) {
  const invalidate = useThree((s) => s.invalidate);
  useFrame((_, dt) => {
    if (!clock.tick(dt, false)) return;
    flushSync(() => clock.tell());
    if (clock.busy()) invalidate();
  });
  return null;
}
/** The longest frame of these, in ms: shorter than the first step of a move, so that each counts whole. */
const FRAME = 12;

/** A chain of three carbons, an arrow of `kind` from its first to its last, on the page at a clock of the test's own. */
async function drawn(kind: "electrons" | "link") {
  let now = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const [a, b, c] = [st().addAtom(0, 0, "C"), st().addAtom(B, 0, "C"), st().addAtom(2 * B, 0.5 * B, "C")];
  st().addBond(a, b, 1);
  st().addBond(b, c, 1);
  if (kind === "link") st().addLink({ atom: a }, { atom: c });
  else st().addPush({ atom: a }, { atom: c }, false);
  // (as the document has them: the store is joined to it as it is drawn)
  const id = doc.getState().relations![0].id;
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  /** The drawing as laid out, its atoms where `at` puts them. */
  const laid = (at: (p: P) => P = (p) => p): DrawnLayout => {
    const atoms = doc.getState().model.atoms.map((x) => ({ id: x.id, ...at({ x: x.x, y: x.y }), el: x.el }));
    const bonds = doc.getState().model.bonds.map((x) => ({ a: atoms.findIndex((y) => y.id === x.a), b: atoms.findIndex((y) => y.id === x.b), order: x.order }));
    const lines = bonds.map((x) => ({ x1: atoms[x.a].x, y1: atoms[x.a].y, x2: atoms[x.b].x, y2: atoms[x.b].y }));
    return { atoms, bonds, opts, layout: { texts: [], lines }, laidAt: 1 } as unknown as DrawnLayout;
  };
  const zoom = drawnZoomOf(1);
  const clock = new DrawnClock();
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const draw = (layout: DrawnLayout) =>
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={zoom}>
            <DrawnClockContext.Provider value={clock}>
              <ClockOn clock={clock} />
              <PushArrows2D />
            </DrawnClockContext.Provider>
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  const asked = vi.fn();
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    (_roots as unknown as Map<HTMLCanvasElement, { store: { setState(s: object): void } }>).get(canvas)!.store.setState({ invalidate: asked });
    draw(laid());
  });
  mounted.push(() => act(async () => void root.unmount()));
  const shape = () => pushesShown(store).find((x) => x.id === id)?.shape as ReturnType<typeof pushesShown>[number]["shape"];
  /** How strong the light round an arrow is drawn, and each handle's disc; whether any of it, of one gone, hears the pointer. */
  const lit = () => {
    const out = { light: 0, handles: [] as number[], heard: false };
    (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene.traverse((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      if (!m.isMesh || !m.material.visible) return;
      const goes = (x: THREE.Object3D | null): boolean => !!x && (x.name.startsWith("push-gone-") || goes(x.parent));
      if (m.renderOrder === -1) out.light = m.material.opacity;
      else if (m.renderOrder === 41) out.handles.push(m.material.opacity);
      else return;
      if (goes(m) && m.raycast === THREE.Mesh.prototype.raycast) out.heard = true;
    });
    return out;
  };
  return {
    st,
    id,
    doc,
    shape,
    lit,
    /** How many frames the last one asked for. */
    asked: () => asked.mock.calls.length,
    /** Whether it is still on its way: each frame asks for the next while it is. */
    onItsWay: () => clock.busy(),
    /** Something done, and what is drawn of it at once. */
    does: async (what: () => void) => (await act(async () => what()), shape()),
    /** The drawing laid out with its atoms elsewhere. */
    moves: async (at: (p: P) => P) => (await act(async () => void draw(laid(at))), shape()),
    /** Frames for `ms` more, none longer than `FRAME`; what was asked for, by the last of them. */
    frame: async (ms: number) => {
      const n = Math.ceil(ms / FRAME);
      for (let i = 0; i < n; i++) {
        now += ms / n;
        asked.mockClear();
        await act(async () => {
          advance(now / 1000, true);
        });
      }
      return shape();
    },
  };
}
type Shape = Awaited<ReturnType<typeof drawn>>["shape"] extends () => infer S ? S : never;
const apart = (p: Shape, q: Shape) => Math.max(...KEYS.map((k) => Math.hypot(p[k].x - q[k].x, p[k].y - q[k].y)));
const between = (p: Shape, q: Shape, u: number): Shape =>
  Object.fromEntries(KEYS.map((k) => [k, { x: p[k].x + (q[k].x - p[k].x) * u, y: p[k].y + (q[k].y - p[k].y) * u }])) as unknown as Shape;

describe("an arrow laid again otherwise than it was", () => {
  /** What lays each kind of arrow otherwise, and back, its atoms where they are. */
  const otherwise = {
    electrons: (d: Awaited<ReturnType<typeof drawn>>, on: boolean) => d.st().updatePush(d.id, { bend: on ? { along: 0.5, out: -1.4 } : null }),
    link: (d: Awaited<ReturnType<typeof drawn>>, on: boolean) => d.st().updateLink(d.id, { side: on ? -1 : 1 }),
  };

  for (const kind of ["electrons", "link"] as const)
    it(`glides there from where it was, in the time a drawing moves in, and comes to rest on it: ${kind === "link" ? "an arrow between atoms" : "an electron-pushing arrow"}`, async () => {
      const d = await drawn(kind);
      await d.does(() => otherwise[kind](d, false));
      await d.frame(MOVE + 1);
      const was = d.shape();
      expect(apart(await d.does(() => otherwise[kind](d, true)), was)).toBeCloseTo(0, 9);
      const [quarter, half] = [await d.frame(MOVE / 4), await d.frame(MOVE / 4)];
      const nearly = await d.frame(MOVE / 2 - 1);
      expect(d.onItsWay()).toBe(true);
      const there = await d.frame(1.5);
      expect(apart(there, was)).toBeGreaterThan(0.2 * B);
      expect(apart(quarter, between(was, there, eased(EASE, 0.25)))).toBeCloseTo(0, 9);
      expect(apart(half, between(was, there, eased(EASE, 0.5)))).toBeCloseTo(0, 9);
      expect(apart(nearly, there)).toBeGreaterThan(0);
      // (there: no longer on its way, and the next frame - what it drew again asks for that one - changes nothing and asks for none)
      expect(d.onItsWay()).toBe(false);
      expect(await d.frame(FRAME)).toEqual(there);
      expect(d.asked()).toBe(0);
      // (exactly where a page drawn fresh lays it)
      const fresh = await drawn(kind);
      await fresh.does(() => otherwise[kind](fresh, true));
      expect(there).toEqual(await fresh.frame(MOVE + 1));
    });

  it("goes from where it was carried with its ends, as a Clean-up or an undo moves them", async () => {
    const d = await drawn("electrons");
    await d.does(() => otherwise.electrons(d, true));
    await d.frame(MOVE + 1);
    const was = d.shape();
    // (its bend let go and its atoms put elsewhere in one step)
    const at = (p: P): P => ({ x: -p.y + 5, y: p.x + 1 });
    await act(async () => otherwise.electrons(d, false));
    const first = await d.moves(at);
    const carried = Object.fromEntries(KEYS.map((k) => [k, at(was[k])])) as unknown as Shape;
    expect(apart(first, carried)).toBeCloseTo(0, 6);
    const there = await d.frame(MOVE);
    expect(apart(there, carried)).toBeGreaterThan(0.2 * B);
  });

  it("is where it is laid at once where that is no farther than a fifth of a bond off", async () => {
    const d = await drawn("electrons");
    await d.does(() => d.st().updatePush(d.id, { bend: { along: 0.5, out: 0.5 } }));
    await d.frame(MOVE + 1);
    const was = d.shape();
    const now = await d.does(() => d.st().updatePush(d.id, { bend: { along: 0.5, out: 0.53 } }));
    expect(apart(now, was)).toBeGreaterThan(0.01 * B);
    expect(await d.frame(MOVE + 1)).toEqual(now);
  });

  it("follows the pointer as it is bent, a press held, and stays where it is let go", async () => {
    const d = await drawn("electrons");
    await d.does(() => d.st().beginPanHold(1));
    const bent = await d.does(() => otherwise.electrons(d, true));
    const other = await d.does(() => d.st().updatePush(d.id, { bend: { along: 0.5, out: 1.4 } }));
    expect(apart(bent, other)).toBeGreaterThan(B);
    expect(await d.frame(MOVE / 2)).toEqual(other);
    const letGo = await d.does(() => d.st().endPanHold(1));
    expect(apart(letGo, other)).toBeCloseTo(0, 9);
    expect(apart(await d.frame(MOVE + 1), other)).toBeCloseTo(0, 9);
  });
});

describe("an arrow selected and taken off, or undone", () => {
  it("has its light and its handles go with it, a part of them in each frame, and hears no pointer by them", async () => {
    const p = await drawn("electrons");
    await p.does(() => p.st().selectPushes([p.id]));
    await p.frame(600);
    const whole = p.lit();
    expect(whole.handles).toEqual([1, 1, 1]);
    expect(whole.light).toBeGreaterThan(0);
    await p.does(() => p.st().removePush(p.id));
    const seen = [p.lit()];
    for (let i = 0; i < 16; i++) {
      await p.frame(FRAME);
      seen.push(p.lit());
    }
    // (there as it is taken off, and no frame takes more than a third of it)
    expect(seen[0].light).toBeCloseTo(whole.light, 6);
    expect([seen[0].handles, seen[1].handles.length]).toEqual([[1, 1, 1], 3]);
    for (const [i, s] of seen.entries()) {
      expect(s.heard).toBe(false);
      if (!i) continue;
      expect(seen[i - 1].light - s.light).toBeLessThan(whole.light / 3);
      expect((seen[i - 1].handles[0] ?? 0) - (s.handles[0] ?? 0)).toBeLessThan(1 / 3);
      expect(s.light).toBeLessThanOrEqual(seen[i - 1].light);
    }
    expect(seen.filter((s) => s.light > 0 && s.light < whole.light).length).toBeGreaterThan(5);
    expect(seen[seen.length - 1]).toEqual({ light: 0, handles: [], heard: false });
  });

  it("is not lit as it was when it is done again", async () => {
    const p = await drawn("electrons");
    await p.does(() => p.st().selectPushes([p.id]));
    await p.frame(600);
    await p.does(() => p.st().removePush(p.id));
    await p.frame(600);
    await p.does(() => p.doc.undo());
    await p.does(() => p.st().clearSel());
    await p.frame(FRAME);
    expect(p.lit()).toEqual({ light: 0, handles: [], heard: false });
  });
});
