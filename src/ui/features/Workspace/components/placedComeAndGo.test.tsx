/**
 * What is put down on the page - slides, catalytic cycles, writing by hand - comes and goes eased, and an arrow, a shape and a slide go
 * over to a new size (components/markPresence), through the real provider and the real components, drawn into a scene without WebGL.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { DURATION, easeOut } from "../../../theme/motion";
import type { Shape } from "../store/types";
import { DrawnLayoutProvider } from "./DrawnLayout";
import Arrows2D from "./Arrows2D";
import Captions2D from "./Captions2D";
import Cycles2D from "./Cycles2D";
import Inks2D from "./Inks2D";
import Shapes2D from "./Shapes2D";
import Slides2D from "./Slides2D";
import { COLORS } from "../../../theme/colors";
import ThingWays2D from "./ThingWays2D";
import { mountedOn } from "./pageMounted.fixture";
import { heard } from "./pressHeld";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0 }));

vi.mock("@react-three/drei", () => ({ Text: () => null }));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  heard({ type: "pointerup", buttons: 0 });
  for (const f of quit.splice(0)) await f();
  vi.unstubAllGlobals();
});

type Seen = { ink: number; x0: number; x1: number; y0: number; y1: number; order: number };
async function page() {
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Shapes2D />
      <Inks2D />
      <Arrows2D />
      <Cycles2D />
      <Captions2D />
      <ThingWays2D />
      <Slides2D />
    </DrawnLayoutProvider>
  ));
  quit.push(p.unmount);
  const st = () => p.store.getState();
  /** All that is seen: how strong, and the box round it on the page. */
  const seen = (): Seen[] => {
    const out: Seen[] = [];
    p.three.scene.updateMatrixWorld(true);
    p.three.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial & { uniforms?: { uOpacity?: { value: number } } }>;
      if (!m.isMesh || !m.geometry.attributes.position?.count || m.material.visible === false) return;
      const ink = m.material.uniforms?.uOpacity?.value ?? m.material.opacity;
      if (!(ink > 0)) return;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld);
      out.push({ ink, x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, order: m.renderOrder });
    });
    return out;
  };
  /** What each of the frames after `edit` shows. */
  const after = async (edit: () => unknown, n = 18) => {
    await p.does(() => void edit());
    const frames: Seen[][] = [];
    for (let k = 0; k < n; k++) {
      await p.frame();
      frames.push(seen());
    }
    return frames;
  };
  await p.frame();
  return { ...p, st, after, seen };
}
const over = (ms: number) => (k: number) => easeOut(Math.min(1, (k + 1) / 60 / ms));
const coming = over(DURATION.base);
const going = over(DURATION.move);
const most = (f: Seen[]) => Math.max(0, ...f.map((x) => x.ink));
const wide = (f: Seen[]) => Math.max(...f.map((x) => x.x1)) - Math.min(...f.map((x) => x.x0));
const last = <T,>(xs: T[]) => xs[xs.length - 1];
const byInk = (f: Seen[]) => f.map((x) => JSON.stringify(x)).sort();
const SLIDE = { x: 0, y: 0, w: 12, h: 6.75 };

describe("slides, cycles and writing come and go eased", () => {
  it("a slide: its outline and its number as strong as each other, in every frame; undone and done again", async () => {
    const p = await page();
    const came = await p.after(() => p.st().addSlide(SLIDE));
    const rest = last(came);
    const line = (f: Seen[]) => f.filter((x) => x.order === 40).map((x) => x.ink);
    const disc = (f: Seen[]) => f.filter((x) => x.order === 44).map((x) => x.ink);
    // (one band round it)
    expect(line(rest)).toHaveLength(1);
    for (const k of [0, 2, 5]) {
      expect(disc(came[k])[0]).toBeCloseTo(coming(k), 6);
      for (const v of line(came[k])) expect(v / line(rest)[0]).toBeCloseTo(coming(k), 6);
    }
    const went = await p.after(() => p.doc.undo());
    expect(disc(went[3])[0]).toBeGreaterThan(0);
    expect(line(went[3])[0] / line(rest)[0]).toBeCloseTo(disc(went[3])[0], 6);
    expect(last(went)).toEqual([]);
    expect(byInk(last(await p.after(() => p.doc.redo())))).toEqual(byInk(rest));
  });

  it("the line from one slide to the next comes and goes with the second", async () => {
    const p = await page();
    await p.after(() => p.st().addSlide(SLIDE));
    let id: number | null = null;
    const came = await p.after(() => (id = p.st().addSlide({ ...SLIDE, x: 14 }) as number));
    const join = (f: Seen[]) => most(f.filter((x) => x.order === 38));
    expect(join(came[2]) / join(last(came))).toBeCloseTo(coming(2), 6);
    const went = await p.after(() => p.st().removeSlide(id!));
    expect(join(went[2])).toBeGreaterThan(0);
    expect(join(went[2])).toBeLessThan(join(last(came)));
    expect(join(last(went))).toBe(0);
  });

  it("a slide's size goes over, its number at its corner in every frame; under a hand it is there at once", async () => {
    const p = await page();
    const id = p.st().addSlide(SLIDE) as unknown as number;
    await p.after(() => undefined);
    const at = (f: Seen[]) => {
      const top = f.filter((x) => x.order === 40);
      const disc = f.find((x) => x.order === 44)!;
      return { w: wide(top), off: (disc.x0 + disc.x1) / 2 - Math.min(...top.map((x) => x.x0)) };
    };
    const was = at(p.seen());
    const frames = (await p.after(() => p.st().updateSlide(id, { w: 6 }))).map(at);
    for (const k of [0, 3, 8]) expect(was.w - frames[k].w).toBeCloseTo(6 * going(k), 5);
    for (const f of frames) expect(f.off).toBeCloseTo(was.off, 5);
    heard({ type: "pointerdown", buttons: 1 });
    const [first] = await p.after(() => p.st().updateSlide(id, { w: 12 }), 1);
    expect(at(first).w).toBeCloseTo(was.w, 5);
  });

  it("a slide chosen: its handles as strong as the blue of its line, in every frame, coming and let go", async () => {
    const p = await page();
    const id = p.st().addSlide(SLIDE) as unknown as number;
    await p.after(() => p.st().selectSlides([]), 40);
    const seen = async (edit: () => void) => {
      const frames: { grip: number; blue: number }[] = [];
      await p.does(edit);
      for (let k = 0; k < 40; k++) {
        await p.frame();
        const drawn = new Map<number, THREE.MeshBasicMaterial>();
        p.three.scene.traverseVisible((o) => void ((o as THREE.Mesh).isMesh && drawn.set(o.renderOrder, (o as THREE.Mesh).material as THREE.MeshBasicMaterial)));
        const [rest, blue] = [new THREE.Color(COLORS.base), new THREE.Color(COLORS.highlight)];
        // (its handles' rings, drawn before the line and the number, so that neither is covered)
        frames.push({ grip: drawn.get(0.1)?.opacity ?? 0, blue: (drawn.get(40)!.color.b - rest.b) / (blue.b - rest.b) });
      }
      return frames;
    };
    const came = await seen(() => p.st().selectSlides([id]));
    const went = await seen(() => p.st().selectSlides([]));
    for (const f of [...came, ...went]) expect(f.grip).toBeCloseTo(f.blue, 5);
    expect(came[0].grip).toBeGreaterThan(0);
    expect(came[0].grip).toBeLessThan(0.35);
    expect(last(came).grip).toBe(1);
    expect(went[0].grip).toBeGreaterThan(0.65);
    went.forEach((f, k) => k && expect(went[k - 1].grip - f.grip).toBeLessThan(0.2));
    expect(last(went)).toEqual({ grip: 0, blue: expect.closeTo(0, 5) });
  });

  it("a slide whose place in the talk changes: its new number comes as the old goes", async () => {
    const p = await page();
    const id = p.st().addSlide(SLIDE) as unknown as number;
    await p.after(() => p.st().addSlide({ ...SLIDE, x: 14 }));
    const frames = await p.after(() => p.st().removeSlide(id));
    const discs = (f: Seen[]) => f.filter((x) => x.order === 44 && x.x0 > 1).map((x) => x.ink);
    expect(discs(frames[2])).toHaveLength(2);
    expect(discs(last(frames))).toEqual([1]);
  });

  it("a catalytic cycle: put down, removed, undone, done again", async () => {
    const p = await page();
    let id: number | null = null;
    const came = await p.after(() => (id = p.st().addCycle({ x: 0, y: 0, r: 3 } as never) as unknown as number));
    for (const k of [0, 3]) expect(most(came[k])).toBeCloseTo(coming(k), 6);
    const rest = last(came);
    const went = await p.after(() => p.st().removeCycle(id!));
    expect(most(went[1])).toBeGreaterThan(0.5);
    expect(most(went[1])).toBeLessThan(1);
    expect(last(went)).toEqual([]);
    const back = await p.after(() => p.doc.undo());
    expect(most(back[0])).toBeCloseTo(coming(0), 6);
    expect(byInk(last(back))).toEqual(byInk(rest));
    expect(most((await p.after(() => p.doc.redo()))[1])).toBeLessThan(1);
  });

  const LOOK = { pen: "pen", width: 0.1, color: "#141414" } as never;
  const stroke = (y: number) => ({ points: [-4, y, 1, 0, y + 1, 1, 4, y, 1] }) as never;
  it("a stroke written by hand is there as it is written; its undo and redo fade, and a stroke before it in its piece stays", async () => {
    const p = await page();
    const write = (y: number, join: number | null) => {
      p.st().setInkDraft({ look: LOOK, stroke: stroke(y) } as never);
      return () => {
        p.st().setInkDraft(null);
        return p.st().writeStroke(LOOK, stroke(y), join) as number;
      };
    };
    let id = 0;
    let done = () => 0;
    await p.after(() => void (done = write(0, null)), 1);
    const [first] = await p.after(() => (id = done()), 1);
    expect(first.map((x) => x.ink)).toEqual([1]);
    await p.after(() => void (done = write(5, id)), 1);
    const [both] = await p.after(() => done(), 1);
    expect(p.st().inks).toHaveLength(1);
    expect(both.map((x) => x.ink)).toEqual([1]);
    const went = await p.after(() => p.doc.undo());
    const [low, high] = [(f: Seen[]) => most(f.filter((x) => x.y0 < 1)), (f: Seen[]) => most(f.filter((x) => x.y0 > 3))];
    for (const f of went) expect(low(f)).toBe(1);
    expect(high(went[2])).toBeGreaterThan(0);
    expect(high(went[2])).toBeLessThan(1);
    expect(high(last(went))).toBe(0);
    const back = await p.after(() => p.doc.redo());
    expect(high(back[0])).toBeCloseTo(coming(0), 6);
    for (const f of back) expect(low(f)).toBe(1);
    expect(byInk(last(back))).toEqual(byInk(both));
  });

  it("writing rubbed out under the pointer is gone as it is rubbed", async () => {
    const p = await page();
    const id = p.st().writeStroke(LOOK, stroke(0), null)!;
    await p.after(() => undefined);
    heard({ type: "pointerdown", buttons: 1 });
    const [first] = await p.after(() => p.st().removeInk(id), 1);
    expect(first).toEqual([]);
  });

  it("a file opened: all of it is there at once", async () => {
    const p = await page();
    await p.after(() => (p.st().addSlide(SLIDE), p.st().addCycle({ x: 0, y: 0, r: 3 } as never), p.st().writeStroke(LOOK, stroke(0), null)), 20);
    const whole = byInk(p.seen());
    const was = p.doc.getState();
    await p.after(() => p.doc.reset({ ...was, slides: [], cycles: [], inks: [] }));
    const [first] = await p.after(() => p.doc.reset(was), 1);
    expect(byInk(first)).toEqual(whole);
  });
});

describe("an arrow and a shape go over to a new size", () => {
  it("an arrow lengthened, undone in the middle, and turned: its length, place and direction, in the drawing's time, one arrow all the way", async () => {
    const p = await page();
    const id = p.st().addArrow(0, 0) as unknown as number;
    await p.after(() => undefined);
    const long = p.st().arrows[0].length;
    const was = wide(p.seen());
    const frames = await p.after(() => p.st().updateArrow(id, { length: long + 4 }), 5);
    for (const k of [0, 2, 4]) expect(wide(frames[k]) - was).toBeCloseTo(4 * going(k), 4);
    for (const f of frames) expect(f.map((x) => x.ink)).toEqual([1]);
    const half = wide(last(frames));
    const back = await p.after(() => p.doc.undo());
    expect(half - wide(back[0])).toBeCloseTo((half - was) * going(0), 4);
    expect(wide(last(back))).toBeCloseTo(was, 6);
    const turned = await p.after(() => p.st().updateArrow(id, { angle: Math.PI / 2 }));
    const tall = (f: Seen[]) => Math.max(...f.map((x) => x.y1)) - Math.min(...f.map((x) => x.y0));
    expect(tall(turned[1])).toBeGreaterThan(tall(back[17]) + 0.1);
    expect(tall(turned[1])).toBeLessThan(tall(last(turned)) - 0.1);
  });

  it("an arrow lengthened under a hand is as the hand has it", async () => {
    const p = await page();
    const id = p.st().addArrow(0, 0) as unknown as number;
    await p.after(() => undefined);
    const was = wide(p.seen());
    heard({ type: "pointerdown", buttons: 1 });
    const [first] = await p.after(() => p.st().updateArrow(id, { length: p.st().arrows[0].length + 4 }), 1);
    expect(wide(first) - was).toBeCloseTo(4, 4);
  });

  it("a shape's size: its line and its fill together, a move on its way carried on", async () => {
    const p = await page();
    const id = p.st().addShape({ kind: "rect", x0: 0, y0: 0, x1: 3, y1: 2, fill: "#b2d9e4" } as unknown as Omit<Shape, "id">) as number;
    await p.after(() => undefined);
    const [a, b] = p.seen().map((x) => x.x1);
    const frames = await p.after(() => p.st().updateShape(id, { x1: 7 }), 4);
    for (const k of [0, 3]) {
      const xs = frames[k].map((x) => x.x1);
      expect(xs[0] - a).toBeCloseTo(4 * going(k), 4);
      expect(xs[1] - b).toBeCloseTo(4 * going(k), 4);
    }
    // (moved whole meanwhile: from where it is drawn, no jump)
    const right = Math.max(...last(frames).map((x) => x.x1));
    const moved = await p.after(() => p.st().updateShape(id, { x0: 10, x1: 17 }));
    const step = Math.max(...moved[0].map((x) => x.x1)) - right;
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(0.35 * 11);
    // (and made smaller in the middle of a move)
    const far = await p.after(() => p.st().updateShape(id, { x0: 0, x1: 7 }), 2);
    const then = await p.after(() => p.st().updateShape(id, { x1: 3 }), 1);
    expect(Math.abs(Math.min(...then[0].map((x) => x.x0)) - Math.min(...last(far).map((x) => x.x0)))).toBeLessThan(0.35 * 10);
    expect(Math.min(...then[0].map((x) => x.x0))).toBeGreaterThan(2);
  });
});
