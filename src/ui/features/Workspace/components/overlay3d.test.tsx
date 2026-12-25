/**
 * A molecule's other conformers drawn with it (Overlay3D, togetherLayer):
 * into a scene without WebGL, what is drawn read from its instances - none
 * while they are off; every other frame, in the molecule's look, each as
 * strong as it is likely, while they are shown.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, extend, type RootState } from "@react-three/fiber";
import { STYLE_3D, type Style3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import { solidOf, WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import { occludedMaterial } from "../utils/occlusionMaterial";
import { outlineMaterial } from "../utils/outlineMaterial";
import * as together from "../utils/together3d";
import Overlay3D from "./Overlay3D";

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
  const own = { render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

/** Ethanol with two of its hydrogens - one on carbon, the one on oxygen - in so many frames, the oxygen's hydrogen a tenth of an angstrom further along z in each. */
function ethanol(frames: number): Molecule3D {
  const atoms = [
    { el: "C", x: -1.17, y: 0.18, z: 0 },
    { el: "C", x: 0.29, y: -0.34, z: 0 },
    { el: "O", x: 1.15, y: 0.78, z: 0 },
    { el: "H", x: -1.79, y: -0.71, z: 0 },
    { el: "H", x: 2.06, y: 0.45, z: 0 },
  ];
  const at = atoms.flatMap((a) => [a.x, a.y, a.z]);
  return {
    id: 1,
    at: { x: 0, y: 0 },
    atoms,
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
      { a1: 0, a2: 3, order: 1 },
      { a1: 2, a2: 4, order: 1 },
    ],
    frames: Array.from({ length: frames - 1 }, (_, k) => at.map((v, i) => (i === 14 ? v + 0.1 * (k + 1) : v))),
  };
}

type Say = { on: boolean; m: Molecule3D; style?: Style3D; look?: "primary" | "secondary"; weights?: number[]; byShare?: boolean; only?: number | null };
async function overlay(first: Say) {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const atoms = new THREE.MeshStandardMaterial({ roughness: 0.3 });
  const bonds = new THREE.MeshStandardMaterial({ color: "#123456" });
  const own = { atoms, bonds, atomsTaught: occludedMaterial(atoms, "atoms"), bondsTaught: occludedMaterial(bonds, "bonds"), outlines: { atoms: outlineMaterial(), bonds: outlineMaterial(), bent: outlineMaterial(true) }, outlined: false, lined: null, segments: { balls: 32, sticks: 16 }, seenBy: 1 };
  const resting = { current: 0 as number | null };
  const seen = { current: false };
  const draw = ({ on, m, style = STYLE_3D, look = "primary", weights, byShare = false, only }: Say) => {
    // (its atoms red, green, blue by turns)
    const colours = Float32Array.from({ length: 3 * m.atoms.length }, (_, i) => (i % 3 === Math.floor(i / 3) % 3 ? 1 : 0));
    root.render(<Overlay3D on={on} solid={solidOf(m, style)} drawn={m} style={style} look={look} fb={null} weights={weights} byShare={byShare} resting={resting} only={only} seen={seen} like={() => ({ ...own, colours })} order={100} />);
  };
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    draw(first);
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  /** All its instanced meshes that are drawn: balls' and sticks', each a depth's and a colours'. */
  const meshes = () => {
    const found: THREE.InstancedMesh[] = [];
    state().scene.traverseVisible((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).count) found.push(o as THREE.InstancedMesh);
    });
    return found;
  };
  /** The balls drawn, frame by frame in the order they are laid: how strong, how large, and where. */
  const balls = (per: number) => {
    const mesh = meshes().find((x) => x.instanceColor);
    if (!mesh) return [];
    const strength = mesh.geometry.getAttribute("paleStrength").array;
    const at = mesh.instanceMatrix.array;
    return Array.from({ length: mesh.count / per }, (_, j) => ({ strength: Math.round(1000 * strength[per * j]) / 1000, sizes: Array.from({ length: per }, (_, k) => at[16 * (per * j + k)]), z: at[16 * (per * j + per - 1) + 14] / together1A }));
  };
  let t = performance.now();
  const frames = async (n: number) => {
    for (let k = 0; k < n; k++) await act(async () => advance((t += 50), true, state()));
  };
  return { meshes, balls, frames, resting, seen, own, everything: () => state().scene.children.length && state().scene, draw: (s: Say) => act(async () => draw(s)) };
}
/** How far the last atom is drawn along z for each angstrom it moves: the others' centre goes a fifth of the way with it. */
const together1A = (() => {
  const s = solidOf(ethanol(2), STYLE_3D).frames;
  return (s[1][14] - s[0][14]) / 0.1;
})();
const near = (v: number) => Math.round(1000 * v) / 1000;

describe("a molecule's other conformers drawn with it", () => {
  it("are made only while shown or fading out: nothing off, every frame's balls and sticks on, all let go once faded out", async () => {
    const laid = vi.spyOn(together, "laidFrame");
    const m = ethanol(4);
    const o = await overlay({ m, on: false });
    await o.frames(3);
    expect(laid).not.toHaveBeenCalled();
    expect(o.meshes()).toHaveLength(0);
    await o.draw({ m, on: true });
    await o.frames(30);
    expect(laid).toHaveBeenCalledTimes(4);
    // (its five balls - hydrogens as the look shows them - and four sticks, in each of four frames; a depth's pass, then a colours')
    expect(o.meshes().map((x) => x.count).sort((a, b) => a - b)).toEqual([16, 16, 20, 20]);
    for (const x of o.meshes()) {
      const material = x.material as THREE.Material;
      expect([material.colorWrite, material.depthWrite]).toEqual(x.renderOrder === 98.5 ? [false, true] : [true, false]);
    }
    expect(o.meshes().filter((x) => x.renderOrder === 98.5)).toHaveLength(2);
    expect(o.meshes().filter((x) => x.renderOrder === 98.6)).toHaveLength(2);
    await o.draw({ m, on: false });
    await o.frames(1);
    expect(o.meshes().length).toBeGreaterThan(0);
    await o.frames(30);
    expect(o.meshes()).toHaveLength(0);
    let left = 0;
    (o.everything() as THREE.Scene).traverse((x) => (left += (x as THREE.Mesh).isMesh ? 1 : 0));
    expect(left).toBe(0);
    expect(laid).toHaveBeenCalledTimes(4);
  });

  it("lay nothing out as the molecule's frames change while they are off - a conformer set growing - and then all it has", async () => {
    const laid = vi.spyOn(together, "laidFrame");
    const o = await overlay({ m: ethanol(4), on: false });
    for (const n of [8, 40, 200]) await o.draw({ m: ethanol(n), on: false });
    await o.frames(3);
    expect(laid).not.toHaveBeenCalled();
    await o.draw({ m: ethanol(200), on: true });
    await o.frames(60);
    expect(o.balls(5)).toHaveLength(200);
  });

  it("each as strong as it is likely, the likeliest first; the one the molecule stands in not at all - and, gone on to another, that one instead", async () => {
    const weights = [0.8, 0.08, 0.008, 0.112];
    const say = { m: ethanol(4), on: true, weights };
    const o = await overlay(say);
    await o.frames(30);
    const s = together.strengthsOf(4, weights);
    // (in the order 0, 3, 1, 2: each told by where its last atom is)
    expect(o.balls(5).map((b) => b.strength)).toEqual([0, near(s[3]), near(s[1]), near(s[2])]);
    const z = o.balls(5).map((b) => b.z);
    expect(z.map((v) => near(v - z[0]))).toEqual([0, 0.3, 0.1, 0.2]);
    // on its way from the first to the third: all four drawn; there, the third is the molecule's own
    o.resting.current = null;
    await o.frames(1);
    expect(o.balls(5).map((b) => b.strength)).toEqual([near(s[0]), near(s[3]), near(s[1]), near(s[2])]);
    o.resting.current = 2;
    await o.frames(1);
    expect(o.balls(5).map((b) => b.strength)).toEqual([near(s[0]), near(s[3]), near(s[1]), 0]);
  });

  it("each as strong as its share, asked so: eased there from where it was and back, nothing laid out anew; one come since, by its share at once", async () => {
    const laid = vi.spyOn(together, "laidFrame");
    const weights = [0.5, 0.25, 0.15, 0.1];
    const say = { m: ethanol(4), on: true, weights };
    const o = await overlay(say);
    await o.frames(30);
    const usual = together.strengthsOf(4, weights);
    const share = [0, 1, 2, 3].map((i) => (together.LARGEST_SHARE * weights[i]) / 0.5);
    const now = () => o.balls(5).map((b) => b.strength);
    expect(now()).toEqual([0, near(usual[1]), near(usual[2]), near(usual[3])]);
    const times = laid.mock.calls.length;
    await o.draw({ ...say, byShare: true });
    // a step on its way: each between the two, none there yet
    await o.frames(1);
    for (const i of [1, 2, 3]) {
      const [lo, hi] = [usual[i], share[i]].sort((a, b) => a - b);
      expect(now()[i]).toBeGreaterThan(lo);
      expect(now()[i]).toBeLessThan(hi);
    }
    await o.frames(30);
    expect(now()).toEqual([0, near(share[1]), near(share[2]), near(share[3])]);
    // (half as likely, half as strong)
    expect(now()[1]).toBeCloseTo(together.LARGEST_SHARE / 2, 3);
    expect(laid.mock.calls.length).toBe(times);
    // the set grown by one, while they are so: it too by its share, as the rest now are
    const more = [0.4, 0.2, 0.1, 0.1, 0.2];
    await o.draw({ m: ethanol(5), on: true, weights: more, byShare: true });
    for (let k = 0; k < 20 && now().length < 5; k++) await o.frames(1);
    const come = o.balls(5).find((b) => near(b.z - Math.min(...o.balls(5).map((x) => x.z))) === 0.4)!;
    expect(come.strength).toBe(near((together.LARGEST_SHARE * 0.2) / 0.4));
    await o.frames(40);
    expect(now().slice().sort()).toEqual([0, ...more.slice(1).map((w) => near((together.LARGEST_SHARE * w) / 0.4))].sort());
    await o.draw({ m: ethanol(5), on: true, weights: more, byShare: false });
    await o.frames(1);
    const back = Array.from(together.strengthsOf(5, more)).slice(1).map(near);
    expect(now().slice(1).every((v) => !back.includes(v))).toBe(true);
    await o.frames(40);
    expect(now().slice(1).sort()).toEqual(back.sort());
  });

  it("in the molecule's look, going over to another as it does: its hydrogens hidden shrink away, its finish and colours the molecule's own", async () => {
    const m = ethanol(3);
    const o = await overlay({ m, on: true });
    await o.frames(30);
    const shown = o.balls(5)[1].sizes;
    const radii = solidOf(m, STYLE_3D).radii.primary;
    shown.forEach((v, i) => expect(v).toBeCloseTo(radii[i], 5));
    const mesh = o.meshes().find((x) => x.instanceColor)!;
    expect(Array.from(mesh.instanceColor!.array.slice(0, 9))).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect((mesh.material as THREE.MeshStandardMaterial).roughness).toBeCloseTo(0.3);
    expect((o.meshes().find((x) => !x.instanceColor)!.material as THREE.MeshStandardMaterial).color.getHexString()).toBe("123456");
    // hydrogens on carbon hidden: the first carbon's goes, a little at a time; the oxygen's stays
    const hiding: Style3D = { primary: { ...STYLE_3D.primary, hydrogens: "carbonHidden" }, secondary: { ...STYLE_3D.secondary, hydrogens: "carbonHidden" } } as Style3D;
    await o.draw({ m, on: true, style: hiding });
    await o.frames(2);
    const going = o.balls(5)[1].sizes;
    expect(going[3]).toBeGreaterThan(0);
    expect(going[3]).toBeLessThan(shown[3]);
    await o.frames(40);
    const after = o.balls(5)[1].sizes;
    expect(after[3]).toBe(0);
    expect(after[4]).toBeCloseTo(shown[4], 5);
    // the other look, space-filling: every ball grown to its atom's own size
    await o.draw({ m, on: true, look: "secondary" });
    await o.frames(40);
    o.balls(5)[1].sizes.forEach((v, i) => expect(v).toBeCloseTo(solidOf(m, STYLE_3D).radii.secondary[i], 5));
  });

  it("a set growing while they are shown: each new conformer grows in where it stands, those there stay; one gone from it shrinks away", async () => {
    const o = await overlay({ m: ethanol(3), on: true });
    await o.frames(30);
    const full = o.balls(5)[1].sizes[0];
    await o.draw({ m: ethanol(5), on: true });
    await o.frames(1);
    let now = o.balls(5);
    expect(now).toHaveLength(5);
    expect(now[1].sizes[0]).toBeCloseTo(full, 6);
    expect(now[4].sizes[0]).toBeLessThan(0.8 * full);
    await o.frames(40);
    now = o.balls(5);
    for (const b of now) expect(b.sizes[0]).toBeCloseTo(full, 5);
    // (undone, back to three: the two go out, then are gone)
    await o.draw({ m: ethanol(3), on: true });
    await o.frames(2);
    now = o.balls(5);
    expect(now).toHaveLength(5);
    expect(now[4].sizes[0]).toBeLessThan(full);
    expect(now[2].sizes[0]).toBeCloseTo(full, 6);
    await o.frames(40);
    expect(o.balls(5)).toHaveLength(3);
  });

  it("one frame alone, asked so - the molecule itself drawn paler: as strong as any without shares, its own frame too, going over to another; and says when it is there to be seen", async () => {
    const m = ethanol(3);
    const o = await overlay({ m, on: false, only: 1 });
    await o.frames(2);
    expect(o.seen.current).toBe(false);
    o.resting.current = null;
    await o.draw({ m, on: true, only: 1 });
    await o.frames(30);
    expect(o.seen.current).toBe(true);
    const [one, ...more] = o.balls(5);
    expect(more).toEqual([]);
    expect(one.strength).toBe(near(together.ALIKE));
    // (on to its next frame: the same balls, on their way, none fading)
    await o.draw({ m, on: true, only: 2 });
    await o.frames(1);
    const [going, ...beside] = o.balls(5);
    expect(beside).toEqual([]);
    expect(going.strength).toBe(near(together.ALIKE));
    expect(going.z).toBeLessThan(one.z + 0.09);
    await o.frames(40);
    expect(near(o.balls(5)[0].z - one.z)).toBe(0.1);
    // (all its frames, asked for besides: each of them; and off, nothing to be seen)
    await o.draw({ m, on: true });
    await o.frames(40);
    expect(o.balls(5)).toHaveLength(3);
    await o.draw({ m, on: false, only: 2 });
    await o.frames(1);
    expect(o.seen.current).toBe(false);
  });

  it("a set of other atoms takes their place once these have faded - no conformer of one molecule turns into another's", async () => {
    const o = await overlay({ m: ethanol(3), on: true });
    await o.frames(30);
    const m = ethanol(3);
    const water: Molecule3D = { ...m, atoms: m.atoms.slice(2), bonds: [], frames: m.frames!.map((f) => f.slice(6)) };
    await o.draw({ m: water, on: true });
    await o.frames(1);
    expect(o.meshes().map((x) => x.count)).toContain(15);
    await o.frames(60);
    expect(o.meshes().map((x) => x.count)).toEqual([9, 9]);
  });

  it("a chain's frames as ribbons, where its look draws them so: each as strong as its frame, the one it stands in not drawn; as atoms in a look that has them", async () => {
    // five residues, an alpha carbon each, 3.8 angstroms apart: a helix, then a coil
    const atoms = [0, 1, 2, 3, 4].map((i) => ({ el: "C", x: 3.8 * i, y: 0, z: 0 }));
    const m: Molecule3D = {
      id: 1,
      at: { x: 0, y: 0 },
      atoms,
      bonds: [],
      frames: [1, 2].map((k) => atoms.flatMap((a, i) => [a.x, k * i * 0.2, 0])),
      biopolymer: {
        names: atoms.map(() => "CA"),
        residueOf: [0, 1, 2, 3, 4],
        residues: [1, 2, 3, 4, 5].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true })),
        structure: ["helix", "helix", "helix", null, null],
      },
    } as Molecule3D;
    const o = await overlay({ m, on: true });
    await o.frames(30);
    const ribbons = () => {
      const found: THREE.Mesh[] = [];
      (o.everything() as THREE.Scene).traverseVisible((x) => {
        if ((x as THREE.Mesh).isMesh && !(x as THREE.InstancedMesh).isInstancedMesh) found.push(x as THREE.Mesh);
      });
      return found;
    };
    // (two of three frames, each a depth's pass and a colours')
    expect(ribbons().map((x) => x.renderOrder).sort()).toEqual([98.5, 98.5, 98.6, 98.6]);
    for (const x of ribbons()) expect(new Set(x.geometry.getAttribute("paleStrength").array)).toEqual(new Set([Math.fround(together.ALIKE)]));
    expect(o.meshes()).toHaveLength(0);
    await o.draw({ m, on: true, look: "secondary", style: { ...STYLE_3D, secondary: { ...STYLE_3D.secondary, biopolymers: "atoms" } } });
    await o.frames(60);
    expect(ribbons()).toHaveLength(0);
    expect(o.balls(5)).toHaveLength(3);
  });

  it("a chain's frames show what is chosen of it: the ribbon through the atom of a residue shown with it, in each frame its own; hidden, no ribbon", async () => {
    // five alpha carbons on a zigzag, wider in each frame: a smooth ribbon passes inside its corners
    const zigzag = (wide: number) => [0, 1, 2, 3, 4].flatMap((i) => [3 * i, i % 2 ? wide : 0, 0]);
    const atoms = [0, 1, 2, 3, 4].map((i) => ({ el: "C", x: zigzag(2)[3 * i], y: zigzag(2)[3 * i + 1], z: 0 }));
    const m: Molecule3D = {
      id: 1,
      at: { x: 0, y: 0 },
      atoms,
      bonds: [],
      frames: [zigzag(3), zigzag(4)],
      biopolymer: {
        names: atoms.map(() => "CA"),
        residueOf: [0, 1, 2, 3, 4],
        residues: [1, 2, 3, 4, 5].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true })),
        structure: [null, null, null, null, null],
      },
    } as Molecule3D;
    // how far the second residue's own point of each ribbon is from its first's, in angstroms: up its zigzag, between the middles of the ten corners round each
    const heights = (o: Awaited<ReturnType<typeof overlay>>) => {
      const found = new Set<THREE.BufferGeometry>();
      (o.everything() as THREE.Scene).traverseVisible((x) => {
        if ((x as THREE.Mesh).isMesh && !(x as THREE.InstancedMesh).isInstancedMesh) found.add((x as THREE.Mesh).geometry);
      });
      return [...found].map((g) => {
        const at = g.getAttribute("position");
        const middle = (point: number) => Array.from({ length: 10 }, (_, s) => at.getY(10 * point + s)).reduce((a, b) => a + b, 0) / 10;
        return Math.abs(middle(8) - middle(0)) / WORLD_PER_ANGSTROM;
      }).sort((a, b) => a - b);
    };
    const smooth = await overlay({ m, on: true });
    await smooth.frames(30);
    expect(heights(smooth)).toHaveLength(2);
    expect(heights(smooth)[0]).toBeLessThan(2.5);
    const through = await overlay({ m: { ...m, chainsDrawn: { primary: { residues: { shown: [1] } } } }, on: true });
    await through.frames(30);
    expect(heights(through)[0]).toBeCloseTo(3, 4);
    expect(heights(through)[1]).toBeCloseTo(4, 4);
    const hidden = await overlay({ m: { ...m, chainsDrawn: { primary: { ribbon: false, atoms: "shown" } } }, on: true });
    await hidden.frames(30);
    expect(heights(hidden)).toHaveLength(0);
    expect(hidden.balls(5).length).toBeGreaterThan(0);
    // the ribbon in a colour of its own, each frame's
    const colours = (o: typeof smooth) => {
      const found = new Set<string>();
      (o.everything() as THREE.Scene).traverse((x) => {
        const at = (x as THREE.Mesh).isMesh && !(x as THREE.InstancedMesh).isInstancedMesh ? (x as THREE.Mesh).geometry.getAttribute("color") : null;
        for (let i = 0; i < (at?.count ?? 0); i++) found.add(`#${new THREE.Color(at!.getX(i), at!.getY(i), at!.getZ(i)).getHexString()}`);
      });
      return [...found];
    };
    expect(colours(smooth)).not.toContain("#0072b2");
    const blue = await overlay({ m: { ...m, chainsDrawn: { primary: { chains: [{ chain: "A", colour: "#0072b2" }] } } }, on: true });
    await blue.frames(30);
    expect(colours(blue)).toEqual(["#0072b2"]);
  });
});
