/**
 * A surface coming, going and becoming another (./surfaceLayers): how strong each of those drawn is, frame by frame, against values
 * worked out by hand from the rule - not from the code - and what stands in the one mesh they are drawn as.
 */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { Mesh } from "./isosurface";
import { Even, layeredMaterial, layerOpacity, MOST_LAYERS, SurfaceLayers } from "./surfaceLayers";
import { colourSurface, COLOURED_OPACITY, SURFACE_OPACITY, surfaceGeometry } from "./surfaceMesh";

const FRAME = 1 / 60;
/** `n` triangles at height `z`, one over the other `gap` apart. */
function flat(n: number, z: number, gap = 0.1, colour?: [number, number, number]): Mesh {
  const positions = new Float32Array(9 * n);
  for (let t = 0; t < n; t++) positions.set([0, 0, z + t * gap, 1, 0, z + t * gap, 0, 1, z + t * gap], 9 * t);
  const normals = new Float32Array(9 * n);
  for (let i = 2; i < normals.length; i += 3) normals[i] = 1;
  return { positions, normals, ...(colour ? { colours: Float32Array.from({ length: 9 * n }, (_, i) => colour[i % 3]) } : {}) };
}
const DOWN: [number, number, number] = [0, 0, -1];
const heights = (l: SurfaceLayers) => {
  const g = l.geometry!;
  const z = g.getAttribute("position").array;
  return Array.from(g.getIndex()!.array.slice(0, g.drawRange.count)).filter((_, i) => i % 3 === 0).map((v) => +z[3 * v + 2].toFixed(3));
};
/** What of the light behind it comes through all of those drawn, one over another. */
const through = (l: SurfaceLayers) => l.strengths.reduce((t, s) => t * (1 - s), 1);
/** One there whole. */
function there(mesh = flat(2, 0), minus: Mesh | null = null): SurfaceLayers {
  const l = new SurfaceLayers("#ff0000", "#0000ff");
  l.become(mesh, minus);
  l.step(true, FRAME, true);
  return l;
}

describe("how strong a surface on its way is", () => {
  it("is nothing with none of the way its own and its own opacity with all of it", () => {
    for (const full of [SURFACE_OPACITY, COLOURED_OPACITY]) {
      expect(layerOpacity(full, 0)).toBe(0);
      expect(layerOpacity(full, 1)).toBe(full);
    }
  });

  it("lets through, a clear one half gone over to another, the square root of what it lets through whole", () => {
    // (0.4 comes through one of opacity 0.6; two that each let the root of it through, 0.632456, let 0.4 through together)
    expect(layerOpacity(0.6, 0.5)).toBeCloseTo(1 - 0.632456, 5);
    for (const share of [0.1, 0.25, 0.7]) expect((1 - layerOpacity(0.6, share)) * (1 - layerOpacity(0.6, 1 - share))).toBeCloseTo(0.4, 10);
  });

  it("is, not seen through, never fainter with the one it goes over to than 63/64", () => {
    expect(layerOpacity(1, 0.5)).toBeCloseTo(0.875, 10);
    for (let share = 0; share <= 1; share += 0.05) expect(1 - (1 - layerOpacity(1, share)) * (1 - layerOpacity(1, 1 - share))).toBeGreaterThanOrEqual(63 / 64 - 1e-12);
  });
});

describe("the way", () => {
  it("is ten frames of a sixtieth of a second, no frame more than a sixth or so of it, and a frame late counts as one on time", () => {
    const way = new Even(0);
    const seen = [0];
    // (the first frame after a rest: a second since the last)
    let on = way.step(1, 1);
    seen.push(way.now);
    while (on) {
      on = way.step(1, FRAME);
      seen.push(way.now);
    }
    expect(seen).toHaveLength(11);
    expect(seen[seen.length - 1]).toBe(1);
    const steps = seen.slice(1).map((v, i) => v - seen[i]);
    // (the cubic Bezier 0.4 0 0.6 1 at 1/9.6, 2/9.6 ... of its time: 160 ms are 9.6 such frames)
    const by = [0.02317, 0.07073, 0.11642, 0.15289, 0.17149, 0.16668, 0.13997, 0.09877, 0.05162, 0.00827];
    steps.forEach((step, i) => expect(step).toBeCloseTo(by[i], 4));
  });

  it("goes back from where it is, not from its end", () => {
    const way = new Even(0);
    for (let i = 0; i < 5; i++) way.step(1, FRAME);
    expect(way.now).toBeCloseTo(0.53469, 4);
    way.step(0, FRAME);
    expect(way.now).toBeCloseTo(0.53469 * (1 - 0.02317), 4);
  });
});

describe("a surface that becomes another", () => {
  it("comes and goes evenly, its first frame a fortieth of it, and lets its buffers go once gone", () => {
    const l = new SurfaceLayers("#ff0000", "#0000ff");
    l.become(flat(2, 0), null);
    expect(l.strengths).toEqual([0]);
    l.step(true, 1);
    expect(l.strengths[0] / SURFACE_OPACITY).toBeCloseTo(0.02317, 4);
    while (l.step(true, FRAME));
    expect(l.strengths).toEqual([SURFACE_OPACITY]);
    l.step(false, 1);
    expect(l.strengths[0] / SURFACE_OPACITY).toBeCloseTo(1 - 0.02317, 4);
    let disposed = 0;
    l.geometry!.addEventListener("dispose", () => disposed++);
    while (l.step(false, FRAME));
    expect(l.geometry).toBeNull();
    expect(disposed).toBe(1);
  });

  it("goes over: the old one whole as the new one is made, both on the way, together as clear as one in every frame, the new one alone at the end", () => {
    const l = there();
    l.become(flat(3, 5), null);
    expect(l.strengths).toEqual([SURFACE_OPACITY, 0]);
    let frames = 0;
    let largest = 0;
    let was = l.strengths[1];
    for (let on = true; on; frames++) {
      on = l.step(true, frames ? FRAME : 1);
      expect(through(l)).toBeCloseTo(1 - SURFACE_OPACITY, 10);
      const now = l.strengths[l.strengths.length - 1];
      largest = Math.max(largest, now - was);
      was = now;
    }
    expect(frames).toBe(10);
    expect(largest / SURFACE_OPACITY).toBeLessThan(0.2);
    expect(l.drawn).toBe(1);
    expect(l.strengths).toEqual([SURFACE_OPACITY]);
    l.order(DOWN, 0.999);
    expect(heights(l)).toEqual([5, 5.1, 5.2]);
  });

  it("is drawn in one order, farthest first, whichever surface and phase a triangle is of", () => {
    const l = there(flat(2, 0, 2), flat(1, 1));
    l.become(flat(2, 0.5, 2), flat(1, 1.5));
    l.step(true, FRAME);
    l.order(DOWN, 0.999);
    expect(heights(l)).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
    // (from the other side; and not again for a turn too small to see)
    l.order([0, 0, 1], 0.999);
    expect(heights(l)).toEqual([2.5, 2, 1.5, 1, 0.5, 0]);
    const { version } = l.geometry!.getIndex()!;
    l.order([0, 0.001, 0.9999995], 0.999);
    expect(l.geometry!.getIndex()!.version).toBe(version);
  });

  it("sets off, another asked for on the way, from what is seen, and holds a fourth back till they are one", () => {
    const l = there();
    l.become(flat(1, 5), null);
    for (let i = 0; i < 5; i++) l.step(true, FRAME);
    const seen = l.strengths;
    expect(l.room).toBe(true);
    l.become(flat(1, 9), null);
    expect(l.strengths).toHaveLength(MOST_LAYERS);
    expect(l.strengths[0]).toBeCloseTo(seen[0], 10);
    expect(l.strengths[1]).toBeCloseTo(seen[1], 10);
    expect(l.strengths[2]).toBe(0);
    expect(l.room).toBe(false);
    while (l.step(true, FRAME)) expect(through(l)).toBeCloseTo(1 - SURFACE_OPACITY, 10);
    expect(l.room).toBe(true);
    expect(l.drawn).toBe(1);
    l.order(DOWN, 0.999);
    expect(heights(l)).toEqual([9]);
  });

  it("follows a hand: at once in its place where nothing is on its way, and in the middle of a way in the new one's, the old one going on", () => {
    const l = there();
    l.become(flat(1, 5), null, true);
    expect(l.strengths).toEqual([SURFACE_OPACITY]);
    l.become(flat(1, 6), null);
    for (let i = 0; i < 5; i++) l.step(true, FRAME);
    const seen = l.strengths;
    l.become(flat(1, 7), null, true);
    expect(l.strengths).toEqual(seen);
    l.order(DOWN, 0.999);
    expect(heights(l)).toEqual([5, 7]);
    for (let i = 0; i < 4; i++) expect(l.step(true, FRAME)).toBe(true);
    expect(l.step(true, FRAME)).toBe(false);
    expect(l.strengths).toEqual([SURFACE_OPACITY]);
  });

  it("is whole in a talk, in the frame it is asked for, and gone whole", () => {
    const l = there();
    l.become(flat(1, 5), null);
    expect(l.step(true, FRAME, true)).toBe(false);
    expect(l.strengths).toEqual([SURFACE_OPACITY]);
    l.step(false, FRAME, true);
    expect(l.geometry).toBeNull();
  });

  it("keeps each phase's colour and another grid's colours, on the way and through a style's change", () => {
    const l = there(flat(1, 0), flat(1, 1));
    l.become(flat(1, 2, 0.1, [0.25, 0.5, 0.75]), null);
    l.step(true, FRAME);
    const at = (point: number) => Array.from((l.geometry!.getAttribute("color").array as Float32Array).slice(3 * point, 3 * point + 3));
    expect([at(0), at(3), at(6)]).toEqual([[1, 0, 0], [0, 0, 1], [0.25, 0.5, 0.75]]);
    l.colours("#00ff00", "#ffffff");
    expect([at(2), at(5), at(8)]).toEqual([[0, 1, 0], [1, 1, 1], [0.25, 0.5, 0.75]]);
    // (from clear to not seen through)
    while (l.step(true, FRAME));
    expect(l.strengths).toEqual([COLOURED_OPACITY]);
  });

  it("is, at rest, the mesh a picture draws", () => {
    const [plus, minus] = [flat(3, 0), flat(2, 1)];
    const picture = surfaceGeometry(plus, minus);
    colourSurface(picture.geometry, picture.split, "#ff0000", "#0000ff");
    const l = there(plus, minus);
    for (const name of ["position", "normal", "color"]) expect(l.geometry!.getAttribute(name).array).toEqual(picture.geometry.getAttribute(name).array);
  });

  it("says to its shader which point is whose, and how strong each is", () => {
    const l = there(flat(2, 0));
    expect(l.uniforms.layerStrength.value).toEqual([SURFACE_OPACITY, 0, 0]);
    l.become(flat(3, 5), null);
    for (let i = 0; i < 5; i++) l.step(true, FRAME);
    expect(l.uniforms.layerFrom.value[0]).toBe(6);
    expect(l.uniforms.layerFrom.value[1]).toBeGreaterThan(15);
    expect(l.uniforms.layerStrength.value.slice(0, 2)).toEqual(l.strengths);
    while (l.step(true, FRAME));
    // (the one it is, now the first drawn: its points past the old one's all as strong as it)
    expect(l.uniforms.layerStrength.value).toEqual([SURFACE_OPACITY, 0, 0]);
    expect(l.uniforms.layerFrom.value[0]).toBeGreaterThan(15);
  });

  it("is drawn with the picture's own material, told each point's strength", () => {
    const l = there();
    const material = layeredMaterial(l.uniforms);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, null as never);
    expect(shader.uniforms.layerStrength).toBe(l.uniforms.layerStrength);
    // (each written in where three.js has the line it stands by: a line gone from three.js would leave a surface drawn whole all the way)
    expect(shader.vertexShader).toContain("vLayer = gl_VertexID < layerFrom.x");
    expect(shader.vertexShader).toContain("varying float vLayer;");
    expect(shader.fragmentShader).toContain("diffuseColor.a *= vLayer;");
    expect(shader.fragmentShader).toContain("varying float vLayer;");
    expect({ opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite, side: material.side }).toEqual({ opacity: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  });
});
