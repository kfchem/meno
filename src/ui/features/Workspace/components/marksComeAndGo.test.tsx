/**
 * The marks on the page come, go and change eased, by themselves (components/markPresence), through the real provider and the real
 * components, drawn into a scene without WebGL: in every frame, how strong each is drawn.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { easeOut, DURATION } from "../../../theme/motion";
import type { Shape } from "../store/types";
import { DrawnLayoutProvider } from "./DrawnLayout";
import Arrows2D from "./Arrows2D";
import Lobes2D from "./Lobes2D";
import Pluses2D from "./Pluses2D";
import PushArrows2D from "./PushArrows2D";
import Shapes2D from "./Shapes2D";
import { mountedOn } from "./pageMounted.fixture";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0 }));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const f of quit.splice(0)) await f();
  vi.unstubAllGlobals();
});

async function page() {
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Shapes2D />
      <Lobes2D />
      <PushArrows2D />
      <Arrows2D />
      <Pluses2D />
    </DrawnLayoutProvider>
  ));
  quit.push(p.unmount);
  const st = () => p.store.getState();
  /** How strong each thing seen is drawn, the strongest first; and where its middle is across the page. */
  const first = new WeakMap<THREE.Material, { through: boolean; version: number }>();
  const inks = () => {
    const out: { ink: number; x: number }[] = [];
    p.three.scene.updateMatrixWorld(true);
    p.three.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (!m.isMesh || !m.geometry.attributes.position?.count || !(m.material.opacity > 0)) return;
      m.geometry.computeBoundingBox();
      // (one first drawn opaque is drawn whole, whatever its opacity says since, till its program is made anew: `needsUpdate`)
      const made = first.get(m.material) ?? { through: m.material.transparent, version: m.material.version };
      first.set(m.material, made);
      out.push({ ink: made.through || (m.material.transparent && m.material.version > made.version) ? m.material.opacity : 1, x: m.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld).x });
    });
    return out.sort((a, b) => b.ink - a.ink);
  };
  /** What each of the frames after `edit` shows, till the marks are at rest. */
  const after = async (edit: () => unknown, n = 14) => {
    await p.does(() => void edit());
    const seen = [];
    for (let k = 0; k < n; k++) {
      await p.frame();
      seen.push(inks());
    }
    return seen;
  };
  await p.frame();
  return { ...p, st, after, inks };
}
const LAST = Math.ceil((DURATION.base * 60)) - 1;
const coming = (k: number) => easeOut(Math.min(1, (k + 1) / 60 / DURATION.base));
const RECT = { kind: "rect", x0: 0, y0: 0, x1: 3, y1: 2 } as unknown as Omit<Shape, "id">;
const ETHANE = { atoms: [{ id: 0, x: 0, y: 0, r: 0.9, el: "C" }, { id: 1, x: 1.5, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 0, a: 0, b: 1, order: 1 }] };

describe("the page's marks come and go eased", () => {
  const kinds: [string, (p: Awaited<ReturnType<typeof page>>) => unknown][] = [
    ["a reaction arrow", (p) => p.st().addArrow(0, 0)],
    ["a plus sign", (p) => p.st().addPlus(0, 0)],
    ["a shape", (p) => p.st().addShape(RECT)],
    ["an electron arrow", (p) => p.st().addPush({ bond: p.st().model.bonds[0].id }, { atom: p.st().model.atoms[1].id }, false)],
  ];
  it.each(kinds)("%s: put down, undone, done again", async (_, put) => {
    const p = await page();
    if (_ === "an electron arrow") {
      await p.does(() => p.st().putRead(ETHANE as never));
      for (let k = 0; k < 30; k++) await p.frame();
    }
    const rest = p.inks();
    const own = (frame: { ink: number }[]) => frame.length - rest.length;
    const came = await p.after(() => put(p));
    expect(came.map((f) => f.filter((x) => x.ink < 1 - 1e-9).length > rest.filter((x) => x.ink < 1).length)).toEqual(came.map((_, k) => k < LAST));
    expect(Math.min(...came[0].map((x) => x.ink))).toBeCloseTo(Math.min(coming(0), ...rest.map((x) => x.ink)), 6);
    expect(own(came[came.length - 1])).toBeGreaterThan(0);
    const went = await p.after(() => p.doc.undo());
    expect(own(went[2])).toBeGreaterThan(0);
    expect(Math.min(...went[4].map((x) => x.ink))).toBeLessThan(1);
    expect(own(went[went.length - 1])).toBe(0);
    const back = await p.after(() => p.doc.redo());
    expect(back[back.length - 1]).toEqual(came[came.length - 1]);
  });

  it("an arrow made an equilibrium, and a shape filled, go over in their place", async () => {
    const p = await page();
    const id = p.st().addArrow(0, 0);
    await p.after(() => undefined);
    const one = p.inks().length;
    const seen = await p.after(() => p.st().setArrowForm([id], { kind: "equilibrium" }));
    expect(seen.map((f) => f.length)).toEqual(seen.map((_, k) => (k < LAST ? one + 1 : one)));
    const xs = seen.flat().map((x) => x.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.5);
  });

  it("given another colour alone, an arrow and a shape's line stay as they are drawn, whole, their colour going over evenly", async () => {
    const p = await page();
    const [arrow, shape] = [p.st().addArrow(0, 0), p.st().addShape(RECT)!];
    await p.after(() => undefined);
    const reds = () => {
      const out: number[] = [];
      p.three.scene.traverseVisible((o) => {
        const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        if (m.isMesh && m.geometry.attributes.position?.count && m.material.opacity > 0) out.push(new THREE.Color().copy(m.material.color).convertLinearToSRGB().r);
      });
      return out;
    };
    const there = reds().length;
    // (the ink they are drawn in, till then)
    const plain = Math.min(...reds());
    for (const edit of [() => p.st().colourTogether({ arrows: [arrow] }, "#ff0000"), () => p.st().colourShapes([shape], "stroke", "#ff0000")]) {
      const were = reds().filter((r) => r > 0.99).length;
      await p.does(() => void edit());
      const seen: number[] = [];
      for (let k = 0; k < 10; k++) {
        await p.frame();
        const now = reds();
        expect(now.length).toBe(there);
        seen.push(...now.filter((r) => r > plain + 0.01 && r < 0.99));
      }
      const steps = seen.slice(1).map((r, k) => r - seen[k]);
      expect(seen.length).toBeGreaterThanOrEqual(6);
      expect([Math.min(...steps) > 0.1, Math.max(...steps) < 0.16]).toEqual([true, true]);
      expect(reds().filter((r) => r > 0.99).length).toBeGreaterThan(were);
    }
  });

  it("a fill given to a shape is painted before its line, on its way and there: opaque ink is painted in the order its materials were made", async () => {
    const p = await page();
    const id = p.st().addShape(RECT)!;
    await p.after(() => undefined);
    const order = () => {
      const out: { z: number; made: number }[] = [];
      p.three.scene.updateMatrixWorld(true);
      p.three.scene.traverseVisible((o) => {
        const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        if (m.isMesh && m.geometry.attributes.position?.count && m.material.opacity > 0) out.push({ z: new THREE.Vector3().setFromMatrixPosition(m.matrixWorld).z, made: (m.material as THREE.Material & { id: number }).id });
      });
      return out.sort((a, b) => a.z - b.z).map((x) => x.made);
    };
    await p.does(() => void p.st().colourShapes([id], "fill", "#ffd54a"));
    for (let k = 0; k < 14; k++) {
      await p.frame();
      const [fill, line] = order();
      expect(fill).toBeLessThan(line);
    }
  });

  it("what an arrow was lies under what it is while the two cross: ink is painted once at one height, and what comes, faint yet, would take its pixels", async () => {
    const p = await page();
    const id = p.st().addArrow(0, 0);
    await p.after(() => undefined);
    const heights = () => {
      const out: { z: number; ink: number }[] = [];
      p.three.scene.updateMatrixWorld(true);
      p.three.scene.traverseVisible((o) => {
        const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        if (m.isMesh && m.geometry.type === "ShapeGeometry") out.push({ z: new THREE.Vector3().setFromMatrixPosition(m.matrixWorld).z, ink: m.material.opacity });
      });
      return out.sort((a, b) => a.ink - b.ink);
    };
    await p.does(() => void p.st().setArrowForm([id], { kind: "equilibrium" }));
    await p.frame();
    const [comes, was] = heights();
    expect(comes.ink).toBeLessThan(0.5);
    expect(was.ink).toBeGreaterThan(0.9);
    expect(was.z).toBeLessThan(comes.z - 1e-4);
  });

  it("a shape's handles come and go as strong as its light, and going take no press", async () => {
    const p = await page();
    const id = p.st().addShape(RECT)!;
    await p.does(() => p.st().selectShapes([]));
    for (let k = 0; k < 14; k++) await p.frame();
    const grips = () => {
      const seen: number[] = [];
      let light = 0, held = 0;
      p.three.scene.traverseVisible((o) => {
        const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        if (!m.isMesh) return;
        if (!(m as unknown as THREE.InstancedMesh).isInstancedMesh) light = Math.max(light, m.material.userData.underInk ? m.material.opacity : 0);
        else if (m.material.blending === THREE.CustomBlending) seen.push(m.material.opacity);
        else held++;
      });
      return { seen, light, held };
    };
    for (const on of [true, false]) {
      await p.does(() => p.st().selectShapes(on ? [id] : []));
      for (let k = 0; k < 6; k++) {
        await p.frame();
        const { seen, light, held } = grips();
        expect(seen).toHaveLength(2);
        expect(held).toBe(on ? 1 : 0);
        for (const s of seen) expect(s).toBeCloseTo(light / 0.38, 2);
        if (!k) expect(on ? seen[0] : 1 - seen[0]).toBeLessThan(0.35);
      }
      for (let k = 0; k < 30; k++) await p.frame();
      expect(grips().seen).toEqual(on ? [1, 1] : []);
    }
  });

  it("one that came with a structure, taken off by itself and undone, comes back eased too", async () => {
    const p = await page();
    await p.after(() => p.st().putRead(ETHANE as never), 30);
    await p.after(() => p.st().addArrow(9, 0));
    await p.after(() => (p.st().selectAll(), p.st().deleteSelection()), 30);
    await p.after(() => p.doc.undo(), 30);
    expect(p.st().brought.size).toBeGreaterThan(0);
    const whole = p.inks();
    const id = p.st().arrows[0].id;
    await p.after(() => p.st().removeArrow(id), 30);
    const back = await p.after(() => p.doc.undo());
    expect(Math.min(...back[0].map((x) => x.ink))).toBeCloseTo(coming(0), 6);
    expect(back[back.length - 1]).toEqual(whole);
  });

  it("an electron arrow goes with its atoms while it fades", async () => {
    const p = await page();
    await p.does(() => p.st().putRead(ETHANE as never));
    for (let k = 0; k < 30; k++) await p.frame();
    const rest = p.inks().length;
    await p.after(() => p.st().addPush({ bond: p.st().model.bonds[0].id }, { atom: p.st().model.atoms[1].id }, false));
    const faint = (f: { ink: number; x: number }[]) => f.filter((x) => x.ink < 1).map((x) => x.x);
    const [first] = await p.after(() => p.doc.undo(), 2);
    expect(first.length).toBeGreaterThan(rest);
    const then = await p.after(() => p.st().moveAtoms(p.st().model.atoms.map((a) => ({ id: a.id, x: a.x + 10, y: a.y })), "g"), 6);
    expect(faint(then[then.length - 1])[0] - faint(first)[0]).toBeGreaterThan(5);
  });

  it("a file opened: its marks are there at once, and nothing is left of the page before", async () => {
    const p = await page();
    await p.after(() => p.st().addPlus(0, 0));
    const whole = p.inks();
    const was = p.doc.getState();
    const [first] = await p.after(() => p.doc.reset({ ...was, pluses: [{ id: 5, x: 9, y: 0 }] }), 1);
    expect(first.map((x) => x.ink)).toEqual(whole.map((x) => x.ink));
    expect(first.map((x) => x.x)).toEqual([9]);
  });
});
