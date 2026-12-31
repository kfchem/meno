/**
 * What is drawn of a molecule's surface as it comes, goes and becomes another (../components/Surface3D; docs/LOOK.md, *Motion*): the one it
 * is, and - while it goes over to it - those it was, together one mesh, so that their triangles are drawn in one order, from the farthest to
 * the nearest, whichever each is of. Each is as strong as its share of the way says (`layerOpacity`), such that where they lie over one
 * another they hide what is behind them as much as one of them does: no flash, and nothing shining through. What is asked for in the
 * middle of it sets off from what is seen. At rest there is the one surface, as a picture draws it (./surfaceMesh). Pure but for three.js's
 * buffers: the time is given.
 */
import * as THREE from "three";
import { DURATION, EASE_LEAVE, eased, easeOut, frameClock } from "../../../theme/motion";
import { backToFront } from "./backToFront";
import type { Mesh, Vec3 } from "./isosurface";
import { menoShader } from "./menoShader";
import { surfaceMaterial, surfaceOpacity } from "./surfaceMesh";

/** The most drawn at once: the one it is, and two it was. Another asked for then waits till these are one. */
export const MOST_LAYERS = 3;
/** Fainter than any screen shows: gone. */
const UNSEEN = 1 / 256;
/** Past every point there is. */
const NO_POINT = 0x7fffffff;
/** The shader's name (./menoShader): where it fails, a surface is drawn plain, one at a time. */
export const LAYERS_SHADER = "surface-layers";

/**
 * How strong a surface of opacity `full` is drawn with `share` of the way its own, 0 to 1. What comes through a clear one is what comes through
 * it whole to the power of its share: shares that make one together let through together what one surface does, neither more nor less. One
 * not seen through is as strong as a mark on the page on its way (`easeOut`: ./markPresence): it and the one it goes over to are together
 * never fainter than 63/64.
 */
export function layerOpacity(full: number, share: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return full;
  return full < 1 ? 1 - Math.pow(1 - full, share) : easeOut(share);
}

/** A number going over to another over `DURATION.base`, as gently out of the start as into the end, a frame at a time; sent elsewhere, from where it is. */
export class Even {
  private from: number;
  private goal: number;
  private clock = frameClock();
  constructor(public now: number) {
    this.from = this.goal = now;
  }
  /** On its way to `goal`, a frame of `dt` seconds on - there `atOnce` -; whether it is still on it. */
  step(goal: number, dt: number, atOnce = false): boolean {
    if (goal !== this.goal) {
      this.from = this.now;
      this.goal = goal;
      this.clock = frameClock();
    }
    if (atOnce) this.now = goal;
    if (this.now === goal) return false;
    this.clock.tick(dt);
    const u = this.clock.now() / (DURATION.base * 1000);
    this.now = u >= 1 ? goal : this.from + (goal - this.from) * eased(EASE_LEAVE, u);
    return this.now !== goal;
  }
}

/** One surface in the mesh: its points from `from` on, the first `split` of them its positive phase's, and its share as the newest set off. */
type Layer = { from: number; points: number; split: number; coloured: boolean; was: number };

/** The two phases' colours, linear, as a mesh's points have them. */
type Pair = { plus: THREE.Color; minus: THREE.Color };

export class SurfaceLayers {
  /** The mesh; none, nothing to draw. */
  geometry: THREE.BufferGeometry | null = null;
  /** What each surface's strength is drawn by (`layeredMaterial`): where the second and the third begin, by point, and how strong each is. */
  readonly uniforms = { layerFrom: { value: [0, 0] }, layerStrength: { value: [1, 0, 0] } };
  /** Oldest first; the last, the surface it is. */
  private layers: Layer[] = [];
  /** How far the way to the last is gone. */
  private way = new Even(1);
  /** How strong all of it is: come, or going. */
  private level = new Even(0);
  private pair: Pair;
  /** The way it was last put in order for, in its own axes; none, not yet. */
  private sortedFor: Vec3 | null = null;
  private scratch = { keys: new Float32Array(0), counts: new Uint32Array(0) };

  /** Its two phases' colours; none given, white. */
  constructor(plus?: string, minus?: string) {
    this.pair = { plus: new THREE.Color(plus), minus: new THREE.Color(minus) };
  }

  /** Whether another may come now, or waits till those drawn are one. */
  get room(): boolean {
    return this.layers.length < MOST_LAYERS;
  }
  /** How many surfaces are drawn. */
  get drawn(): number {
    return this.layers.length;
  }
  /** How strong each is drawn, oldest first. */
  get strengths(): number[] {
    return this.layers.map((l, k) => layerOpacity(surfaceOpacity(l.coloured), this.shareOf(k)) * this.level.now);
  }
  private shareOf(k: number): number {
    return k === this.layers.length - 1 ? this.way.now : this.layers[k].was * (1 - this.way.now);
  }

  /**
   * The surface it is from now on, the one drawn going over to it from what is seen. Under a hand (`held`: the slider of its value dragged)
   * it stands in the last one's place at once; what still goes of those before goes on going.
   */
  become(plus: Mesh, minus: Mesh | null, held = false): void {
    const shares = this.layers.map((_, k) => this.shareOf(k));
    const strengths = this.strengths;
    const stay = held ? this.layers.slice(0, -1).map((l) => ({ ...l })) : this.layers.map((l, k) => ({ ...l, was: shares[k] })).filter((_, k) => strengths[k] >= UNSEEN);
    const points = (plus.positions.length + (minus?.positions.length ?? 0)) / 3;
    const n = stay.reduce((sum, l) => sum + l.points, points);
    const next = { position: new Float32Array(3 * n), normal: new Float32Array(3 * n), color: new Float32Array(3 * n) };
    let at = 0;
    for (const l of stay) {
      for (const name of ["position", "normal", "color"] as const) next[name].set((this.geometry!.getAttribute(name).array as Float32Array).subarray(3 * l.from, 3 * (l.from + l.points)), 3 * at);
      l.from = at;
      at += l.points;
    }
    const coloured = !!plus.colours && plus.colours.length === plus.positions.length && !minus;
    const mine: Layer = { from: at, points, split: plus.positions.length / 3, coloured, was: 0 };
    next.position.set(plus.positions, 3 * at);
    next.normal.set(plus.normals, 3 * at);
    if (minus) {
      next.position.set(minus.positions, 3 * at + plus.positions.length);
      next.normal.set(minus.normals, 3 * at + plus.positions.length);
    }
    if (coloured) next.color.set(plus.colours!, 3 * at);
    else paint(next.color, mine, this.pair);
    this.geometry?.dispose();
    const g = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "color"] as const) g.setAttribute(name, new THREE.BufferAttribute(next[name], 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(n), 1));
    this.geometry = g;
    this.layers = [...stay, mine];
    this.sortedFor = null;
    if (!stay.length) this.way = new Even(1);
    else if (!held) this.way = new Even(0);
    this.drawnBy();
  }

  /** The two phases in these colours from now on, whatever is on its way: a style's change comes eased already (../style3d `useEasedStyle3D`). */
  colours(plus: string, minus: string): void {
    this.pair = { plus: new THREE.Color(plus), minus: new THREE.Color(minus) };
    const attr = this.geometry?.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (!attr) return;
    for (const l of this.layers) if (!l.coloured) paint(attr.array as Float32Array, l, this.pair);
    attr.needsUpdate = true;
  }

  /** A frame of `dt` seconds on, the surface `there` or going; `atOnce`, with nothing half-way. Whether anything is still on its way. */
  step(there: boolean, dt: number, atOnce = false): boolean {
    if (!this.layers.length) return false;
    const comes = this.level.step(there ? 1 : 0, dt, atOnce);
    const goes = this.way.step(1, dt, atOnce);
    if (!goes && this.layers.length > 1) {
      // (there: the others drawn no more, the mesh as it is)
      this.layers = [this.layers[this.layers.length - 1]];
      this.sortedFor = null;
    }
    this.drawnBy();
    if (!there && !comes) this.clear();
    return comes || goes;
  }

  private drawnBy(): void {
    const { layerFrom, layerStrength } = this.uniforms;
    const strengths = this.strengths;
    layerFrom.value = [1, 2].map((k) => this.layers[k]?.from ?? NO_POINT);
    layerStrength.value = [0, 1, 2].map((k) => strengths[k] ?? 0);
  }

  /** The triangles drawn put in order, farthest first, for looking along `look` in the mesh's own axes - where it has turned by more than `nearCos` says since they last were. */
  order(look: Vec3, nearCos: number): void {
    const g = this.geometry;
    const s = this.sortedFor;
    if (!g || !this.layers.length || (s && s[0] * look[0] + s[1] * look[1] + s[2] * look[2] > nearCos)) return;
    this.sortedFor = [...look];
    const last = this.layers[this.layers.length - 1];
    const { from } = this.layers[0];
    const live = last.from + last.points - from;
    const tris = live / 3;
    if (this.scratch.keys.length < tris) this.scratch = { keys: new Float32Array(tris), counts: new Uint32Array(tris + 1) };
    const index = g.getIndex()!;
    const out = index.array as Uint32Array;
    backToFront((g.getAttribute("position").array as Float32Array).subarray(3 * from, 3 * (from + live)), look, out, this.scratch);
    if (from) for (let i = 0; i < live; i++) out[i] += from;
    g.setDrawRange(0, live);
    index.clearUpdateRanges();
    index.addUpdateRange(0, live);
    index.needsUpdate = true;
  }

  /** Nothing drawn, and its buffers let go. */
  clear(): void {
    this.geometry?.dispose();
    this.geometry = null;
    this.layers = [];
    this.sortedFor = null;
    this.level = new Even(0);
  }
}

/** A surface's points coloured by their phase. */
function paint(colours: Float32Array, l: Layer, pair: Pair): void {
  for (let i = l.from; i < l.from + l.points; i++) {
    const c = i < l.from + l.split ? pair.plus : pair.minus;
    colours[3 * i] = c.r;
    colours[3 * i + 1] = c.g;
    colours[3 * i + 2] = c.b;
  }
}

/** What the surfaces are drawn with: a picture's own material (./surfaceMesh `surfaceMaterial`), each surface as strong as `uniforms` says. */
export function layeredMaterial(uniforms: SurfaceLayers["uniforms"]): THREE.MeshStandardMaterial {
  return menoShader(surfaceMaterial(1), LAYERS_SHADER, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform ivec2 layerFrom;\nuniform vec3 layerStrength;\nvarying float vLayer;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nvLayer = gl_VertexID < layerFrom.x ? layerStrength.x : gl_VertexID < layerFrom.y ? layerStrength.y : layerStrength.z;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLayer;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vLayer;");
  });
}
