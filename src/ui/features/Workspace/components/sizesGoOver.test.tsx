/**
 * A picture, a PDF, a catalytic cycle and words in a box of a width of their own: given another size by no hand they go over to it, put
 * down and taken off they come and go (components/markPresence, Captions2D), through the real provider and the real components, frame by
 * frame, drawn into a scene without WebGL.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DURATION, easeOut } from "../../../theme/motion";
import { DrawnLayoutProvider } from "./DrawnLayout";
import Captions2D from "./Captions2D";
import Cycles2D from "./Cycles2D";
import Pdfs2D from "./Pdfs2D";
import { PdfPictures } from "./pdfPictures";
import Pictures2D from "./Pictures2D";
import ThingWays2D from "./ThingWays2D";
import { mountedOn } from "./pageMounted.fixture";
import { heard } from "./pressHeld";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0 }));
vi.mock("@react-three/drei", () => ({ Text: () => null }));
/** The words as they are given to be drawn, the last told. */
const words = vi.hoisted(() => ({ late: 0, now: [] as { text: string; x: number; y: number }[] }));
vi.mock("./Labels2D", async (real) => ({
  ...(await real<object>()),
  WholeTexts2D: ({ texts, onDrawn }: { texts: { x: number; y: number; runs?: { text: string }[]; text?: string }[]; onDrawn?: (t: unknown) => void }) => {
    // (their letters set `words.late` frames after they are given, as new ones are)
    const since = useRef({ of: texts.length, frames: 0 });
    if (since.current.of !== texts.length) since.current = { of: texts.length, frames: words.late };
    useFrame(() => {
      if (since.current.frames-- > 0) return;
      words.now = texts.map((t) => ({ text: t.text ?? (t.runs ?? []).map((r) => r.text).join(""), x: t.x, y: t.y }));
      onDrawn?.(texts);
    });
    return null;
  },
}));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  heard({ type: "pointerup", buttons: 0 });
  for (const f of quit.splice(0)) await f();
  vi.unstubAllGlobals();
});

type Seen = { ink: number; w: number; h: number; x: number; y: number; colour: string };
async function page() {
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <PdfPictures>
        <Pdfs2D />
      </PdfPictures>
      <Pictures2D />
      <Cycles2D />
      <Captions2D />
      <ThingWays2D />
    </DrawnLayoutProvider>
  ));
  quit.push(p.unmount);
  const seen = (): Seen[] => {
    const out: Seen[] = [];
    p.three.scene.updateMatrixWorld(true);
    p.three.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      if (!m.isMesh || !m.geometry.attributes.position?.count || m.material.visible === false || !(m.material.opacity > 0)) return;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld);
      out.push({ ink: m.material.opacity, w: b.max.x - b.min.x, h: b.max.y - b.min.y, x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, colour: m.material.color?.getHexString() ?? "" });
    });
    return out;
  };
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
  return { ...p, st: () => p.store.getState(), after, seen };
}
const over = (ms: number) => (k: number) => easeOut(Math.min(1, (k + 1) / 60 / ms));
const last = <T,>(xs: readonly T[]) => xs[xs.length - 1];
const [coming, going] = [over(DURATION.base), over(DURATION.move)];
const PIC = { name: "a.png", sha256: "0".repeat(64), media: "image/png" as const, width: 300, height: 200 };
/** The grey a picture is till it is decoded. */
const grey = (f: Seen[]) => f.find((x) => x.colour === new THREE.Color("#eef0f2").getHexString());

describe("what is given another size goes over to it", () => {
  it("a picture put down comes, taken off goes, and another size, by no hand, is gone to with its frame", async () => {
    const p = await page();
    let id = 0;
    const came = await p.after(() => (id = p.st().addPictures([PIC], { x: 0, y: 0 })[0]), () => grey(p.seen()));
    for (const k of [0, 3]) expect(came[k]!.ink).toBeCloseTo(coming(k), 6);
    const whole = came[17]!;
    expect(whole.ink).toBe(1);
    const sized = await p.after(() => p.st().updatePicture(id, { w: whole.w * 2, h: whole.h * 2, x: 3 }), () => grey(p.seen())!);
    for (const k of [0, 5]) {
      expect(sized[k].w / whole.w).toBeCloseTo(1 + going(k), 5);
      expect(sized[k].h / whole.h).toBeCloseTo(1 + going(k), 5);
      expect(sized[k].x).toBeCloseTo(3 * going(k), 5);
    }
    expect(sized[17].w).toBeCloseTo(2 * whole.w, 6);
    // (undone in the middle of being done again: on from what is drawn)
    await p.after(() => p.doc.undo(), () => 0, 2);
    const mid = grey(p.seen())!.w;
    const again = await p.after(() => p.doc.redo(), () => grey(p.seen())!.w);
    expect(again[0]).toBeGreaterThan(mid);
    expect(again[0] - mid).toBeLessThan(0.35 * whole.w);
    const went = await p.after(() => p.doc.edit("gone", (d) => ({ ...d, pictures: [] })), () => grey(p.seen()));
    expect(went[0]!.ink).toBeLessThan(1);
    expect(went[3]!.ink).toBeGreaterThan(0.3);
    expect(went[17]).toBeUndefined();
  });

  it("a picture under a hand is as the hand has it", async () => {
    const p = await page();
    const [id] = p.st().addPictures([PIC], { x: 0, y: 0 });
    const [w] = (await p.after(() => undefined, () => grey(p.seen())!.w)).slice(-1);
    heard({ type: "pointerdown", buttons: 1 });
    const [first] = await p.after(() => p.st().updatePicture(id, { w: w * 2, h: w }), () => grey(p.seen())!.w, 1);
    expect(first).toBeCloseTo(2 * w, 6);
  });

  it("a press takes a picture where it lies, on its way there", async () => {
    const p = await page();
    const [id] = p.st().addPictures([PIC], { x: 0, y: 0 });
    const [w] = (await p.after(() => undefined, () => grey(p.seen())!.w)).slice(-1);
    await p.after(() => p.st().updatePicture(id, { w: w * 3, h: w * 3 }), () => 0, 1);
    const at = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, 0, 50), new THREE.Vector3(0, 0, -1)).intersectObjects(p.three.scene.children, true).length;
    p.three.scene.updateMatrixWorld(true);
    expect(grey(p.seen())!.w).toBeLessThan(2.2 * w);
    expect(at(1.4 * w)).toBeGreaterThan(0);
    expect(at(1.6 * w)).toBe(0);
  });

  it("a PDF put down comes and undone goes, its sheets together", async () => {
    const p = await page();
    const white = () => p.seen().filter((x) => x.colour === "ffffff").map((x) => x.ink);
    const came = await p.after(() => p.st().addPdfs([{ name: "a.pdf", sha256: "1".repeat(64), pages: [[300, 400], [300, 400]] }], { x: 0, y: 0 }), white);
    expect(came[17].length).toBeGreaterThan(1);
    for (const k of [0, 3]) for (const v of came[k]) expect(v).toBeCloseTo(coming(k), 6);
    expect(new Set(came[17])).toEqual(new Set([1]));
    const went = await p.after(() => p.doc.undo(), white);
    expect(Math.max(...went[1])).toBeLessThan(1);
    expect(went[1]).toHaveLength(came[17].length);
    expect(went[17]).toHaveLength(0);
  });

  it("a cycle's size by an undo", async () => {
    const p = await page();
    p.st().addCycle({ x: 0, y: 0, r: 3 });
    const wide = () => Math.max(...p.seen().map((x) => x.x + x.w / 2));
    const [was] = (await p.after(() => undefined, wide)).slice(-1);
    const sized = await p.after(() => p.doc.edit("size", (d) => ({ ...d, cycles: d.cycles!.map((c) => ({ ...c, r: 6 })) })), wide);
    for (const k of [0, 5]) expect(sized[k] - was).toBeCloseTo(3 * going(k), 1);
    expect(sized[17] - was).toBeCloseTo(3, 1);
  });

  it("words given a width break anew: each goes from where it was drawn; with a hand on their edge they are there at once", async () => {
    const p = await page();
    const id = p.st().addCaption("A line of words long enough to break", 0, 0);
    const drawn = () => words.now;
    const [was] = (await p.after(() => undefined, drawn)).slice(-1);
    words.late = 3;
    const sized = (await p.after(() => p.st().updateCaption(id, { width: 4 }), drawn, 44)).filter((f) => f.length !== was.length).slice(0, 40);
    const there = last(sized);
    expect(new Set(there.map((t) => t.y)).size).toBeGreaterThan(1);
    const c = p.st().captions[0];
    // (the page's place of the last word: drawn about the words' middle)
    const far = Math.hypot(last(was).x - c.x - last(there).x, last(was).y - c.y - last(there).y);
    const off = (f: typeof there) => Math.hypot(last(f).x - last(there).x, last(f).y - last(there).y);
    // (seen first where they were, not part of the way on: they wait for their letters)
    expect(Math.abs(off(sized[0]) - far)).toBeLessThan(0.01 * far);
    for (let k = 1; k < 12; k++) {
      expect(off(sized[k])).toBeLessThan(off(sized[k - 1]) + 1e-9);
      expect(off(sized[k - 1]) - off(sized[k])).toBeLessThan(0.45 * far);
    }
    heard({ type: "pointerdown", buttons: 1 });
    words.late = 0;
    const held = await p.after(() => p.st().updateCaption(id, { width: 8 }), drawn, 30);
    expect(held[0]).toEqual(held[29]);
  });

  it("words set off by one step, however long the page stood still before", async () => {
    const p = await page();
    const id = p.st().addCaption("A line of words long enough to break", 0, 0, undefined, undefined, 4);
    const top = () => Math.max(...words.now.map((t) => t.y)) - Math.min(...words.now.map((t) => t.y));
    const [was] = (await p.after(() => undefined, top, 30)).slice(-1);
    await p.does(() => p.st().updateCaption(id, { lines: 2 }));
    await p.frame(3);
    await p.frame();
    const first = top() - was;
    const there = last(await p.after(() => undefined, top, 60)) - was;
    expect(there).toBeGreaterThan(0);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.55 * there);
  });
});
