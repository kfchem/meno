/**
 * What stands by a thing on its way goes with it, and what does not change is left alone (components/markPresence `useMarksApart`,
 * picturesDrawn, Selection2D, Captions2D): a selected picture's frame and the handle it is turned by, a table's lines and its letters;
 * through the real provider and the real components, frame by frame, drawn into a scene without WebGL.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DURATION, TAU, easeOut, follow } from "../../../theme/motion";
import { DrawnLayoutProvider } from "./DrawnLayout";
import Captions2D from "./Captions2D";
import Cycles2D from "./Cycles2D";
import Pictures2D from "./Pictures2D";
import Selection2D from "./Selection2D";
import ThingWays2D from "./ThingWays2D";
import { rulesEasing } from "./rulesEasing";
import { mountedOn } from "./pageMounted.fixture";

/** What was drawn again: each picture and each cycle, as many times as it was asked. */
const asked = vi.hoisted(() => ({ pictures: 0, cycles: [] as number[] }));
vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0 }));
vi.mock("@react-three/drei", () => ({ Text: () => null }));
vi.mock("../../../../lib/doc/notHad", async (real) => {
  const had = await real<{ useNotHad: (f: unknown) => unknown }>();
  return { ...had, useNotHad: Object.assign((f: unknown) => ((asked.pictures += 1), had.useNotHad(f)), had.useNotHad) };
});
vi.mock("../../../../lib/chem/cycle", async (real) => {
  const had = await real<{ cycleArrows: (c: { id: number }, ...more: unknown[]) => unknown }>();
  return { ...had, cycleArrows: (c: { id: number }, ...more: unknown[]) => (asked.cycles.push(c.id), had.cycleArrows(c, ...more)) };
});
/** A table's letters as they are drawn: how strong, `late` frames after they are given. */
const letters = vi.hoisted(() => ({ late: 2, ink: 0 }));
vi.mock("./Labels2D", async (real) => ({
  ...(await real<object>()),
  WholeTexts2D: ({ texts, onDrawn, opacity, fadeIn }: { texts: unknown; onDrawn?: (t: unknown) => void; opacity?: { current: number }; fadeIn?: boolean }) => {
    const wait = useRef(letters.late);
    useFrame(() => {
      if (wait.current-- <= 0) onDrawn?.(texts);
      letters.ink = fadeIn ? NaN : (opacity?.current ?? 1);
    });
    return null;
  },
}));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const f of quit.splice(0)) await f();
});

async function page() {
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Pictures2D />
      <Cycles2D />
      <Captions2D />
      <Selection2D make3d={() => undefined} />
      <ThingWays2D />
    </DrawnLayoutProvider>
  ));
  quit.push(p.unmount);
  const all = () => {
    p.three.scene.updateMatrixWorld(true);
    const out: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
    p.three.scene.traverseVisible((o) => void out.push(o as (typeof out)[number]));
    return out;
  };
  const boxOf = (o: THREE.Object3D) => {
    const g = (o as THREE.Mesh).geometry;
    g.computeBoundingBox();
    return g.boundingBox!.clone().applyMatrix4(o.matrixWorld);
  };
  /** The picture's sheet, its frame, and the handle: where it is drawn, and where it is pressed. */
  const seen = () => {
    const things = all();
    const sheet = boxOf(things.find((o) => o.userData.sized)!);
    const edge = things.find((o) => (o as unknown as THREE.LineSegments).isLineSegments && o.geometry.attributes.position.count === 8)!;
    const hit = things.find((o) => o.userData.hit)!;
    return { sheet, edge: boxOf(edge), handle: hit.parent!.getWorldPosition(new THREE.Vector3()), pressed: hit.getWorldPosition(new THREE.Vector3()) };
  };
  /** How strong a table's lines are drawn. */
  const lines = () => Math.max(0, ...all().flatMap((o) => (o.isMesh && o.geometry.attributes.color?.itemSize === 4 && o.geometry.attributes.middle ? [...(o.geometry.attributes.color.array as Float32Array)].filter((_, i) => i % 4 === 3) : [])));
  const after = async <T,>(edit: () => unknown, see: () => T, n = 18) => {
    await p.does(() => void edit());
    const frames: T[] = [];
    for (let k = 0; k < n; k++) {
      await p.frame();
      frames.push(see());
    }
    return frames;
  };
  await p.frame();
  return { ...p, st: () => p.store.getState(), after, seen, lines };
}
const over = (ms: number) => (k: number) => easeOut(Math.min(1, (k + 1) / 60 / ms));
const [coming, going] = [over(DURATION.base), over(DURATION.move)];
const PIC = { name: "a.png", sha256: "0".repeat(64), media: "image/png" as const, width: 300, height: 200 };

describe("what stands by a thing on its way goes with it", () => {
  const selected = async () => {
    const p = await page();
    const id = p.st().addPictures([PIC], { x: 0, y: 0 })[0];
    p.st().updatePicture(id, { w: 6, h: 4 });
    p.st().selectPictures([id]);
    const [was] = (await p.after(() => undefined, p.seen, 40)).slice(-1);
    return { p, id, was };
  };

  it("a selected picture's frame and its turn handle, as it is given another size; the handle pressed where it is to stand", async () => {
    const { p, id, was } = await selected();
    expect(was.handle.y).toBeGreaterThan(was.sheet.max.y);
    const sized = await p.after(() => p.st().updatePicture(id, { w: 9, h: 6 }), p.seen);
    for (const k of [0, 3, 8, 17]) {
      expect(sized[k].sheet.max.y).toBeCloseTo(2 + going(k), 5);
      expect(sized[k].edge.max.y).toBeCloseTo(sized[k].sheet.max.y, 5);
      expect(sized[k].edge.max.x).toBeCloseTo(sized[k].sheet.max.x, 5);
      expect(sized[k].handle.y - was.handle.y).toBeCloseTo(going(k), 5);
      expect(sized[k].pressed.y - was.handle.y).toBeCloseTo(1, 5);
    }
  });

  it("and as it is moved whole", async () => {
    const { p, id, was } = await selected();
    const moved = await p.after(() => p.st().updatePicture(id, { x: 3 }), p.seen);
    for (const k of [0, 5, 17]) {
      expect(moved[k].sheet.max.x - was.sheet.max.x).toBeCloseTo(3 * going(k), 5);
      expect(moved[k].edge.max.x).toBeCloseTo(moved[k].sheet.max.x, 5);
      expect(moved[k].handle.x - was.handle.x).toBeCloseTo(3 * going(k), 5);
    }
  });

  it("a table's lines and its letters, coming once these are drawn, and going", async () => {
    const p = await page();
    const seen = () => [letters.ink, p.lines()];
    const came = await p.after(() => p.st().addCaption("a\tb\nc\td", 0, 0, undefined, undefined, undefined, undefined, { grid: {} }), seen, 24);
    const begun = came.findIndex((f) => f[0] > 0);
    expect(begun).toBeGreaterThan(0);
    for (const f of came.slice(0, begun)) expect(f).toEqual([0, 0]);
    for (let k = begun; k < 24; k++) for (const v of came[k]) expect(v).toBeCloseTo(coming(k - begun), 5);
    const went = await p.after(() => p.doc.undo(), seen);
    for (const k of [0, 3, 6]) for (const v of went[k]) expect(v).toBeCloseTo(easeOut(1 - (k + 1) / 60 / DURATION.base), 5);
    expect(went[17][1]).toBe(0);
  });

  it("a table's lines set off by one step, however long nothing was drawn before", () => {
    const line = (x2: number) => [{ x1: 0, y1: 0, x2, y2: 0, key: "top" }];
    const e = rulesEasing(line(1), false);
    e.to(line(2));
    e.step(3);
    expect(e.seen[0].x2 - 1).toBeCloseTo(follow(0, 1, 1 / 60, TAU.quick), 6);
    e.step(1 / 30);
    expect(e.seen[0].x2 - 1).toBeCloseTo(follow(0, 1, 1 / 60 + 1 / 30, TAU.quick), 6);
  });
});

describe("what does not change is left alone", () => {
  it("one picture given another size: none is drawn anew on its way, the others not at all", async () => {
    const p = await page();
    const ids = p.st().addPictures([PIC, PIC, PIC, PIC], { x: 0, y: 0 });
    p.st().clearSel();
    await p.after(() => undefined, () => 0, 30);
    asked.pictures = 0;
    await p.after(() => p.st().updatePicture(ids[1], { w: 9, h: 6 }), () => 0);
    expect(asked.pictures).toBe(1);
  });

  it("one cycle given another size: the others are not drawn again", async () => {
    const p = await page();
    for (const x of [0, 9, 18]) p.st().addCycle({ x, y: 0, r: 3 });
    await p.after(() => undefined, () => 0, 30);
    asked.cycles = [];
    const id = p.st().cycles[1].id;
    await p.after(() => p.doc.edit("size", (d) => ({ ...d, cycles: d.cycles!.map((c) => (c.id === id ? { ...c, r: 4 } : c)) })), () => 0);
    expect(new Set(asked.cycles)).toEqual(new Set([id]));
  });
});
