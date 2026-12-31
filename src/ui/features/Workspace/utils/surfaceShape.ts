/**
 * What is drawn of a molecule's surface as it comes, goes and becomes another (../components/Surface3D; docs/LOOK.md, *Motion*): one mesh,
 * which goes from the shape it has into the next one over `DURATION.move`, each frame a surface worked out for it (./surfaceWay), and the
 * last the one it is at rest. The steps are asked for ahead of their frames, one at a time; where one takes longer than a frame they are
 * fewer, and further apart, and the way takes as long. What is asked for in the middle of it sets off from what is seen. The frames are
 * counted by who draws them.
 */
import * as THREE from "three";
import { DURATION, EASE_LEAVE, eased, easeOut } from "../../../theme/motion";
import { backToFront } from "./backToFront";
import type { Vec3 } from "./isosurface";
import { menoShader } from "./menoShader";
import { surfaceMaterial, surfaceOpacity } from "./surfaceMesh";
import { coloursIn, isWay, ways, type Drawn, type Pair, type Seen, type Shape } from "./surfaceWay";
import type { PlacedGrid } from "./surfaces";

/** The most ways gone on from, one set off in the middle of another. Another asked for then waits till it is there. */
export const MOST_WAYS = 3;
/** A frame, at most, in seconds, whatever it took: one slow to come takes the way no further than one on time (../../../theme/motion `frameClock`). */
const FRAME = 1 / 60;
/** The furthest apart two steps are, in frames, however long one takes. */
const MOST_FRAMES = 3;
/** How many steps are ready before their frames, at most. */
const AHEAD = 2;
/**
 * How many frames a surface that goes draws in along its normals (`Drawn.drawsIn`) while the first shape of its way has not come, so that it
 * sets off in the next frame.
 */
const DRAWN_IN_FRAMES = 3;
/** Its shader's name (./menoShader): where it fails, a surface that goes only waits those frames. */
export const SURFACE_SHADER = "surface";

type Now = Seen<PlacedGrid>;
type Step = { u: number; seen: Now; drawn: Drawn | null; pair: Pair; look: Vec3 };
/** Works out what is seen as it is drawn (./surfaces `surfaceSeen`). */
export type Work = (seen: Now, pair: Pair, look: Vec3, signal: AbortSignal) => Promise<Drawn | null>;

/** How strong a surface is drawn: its own opacity, or, going from one seen through to one that is not, on the way between. */
export function opacityOf(seen: Now): number {
  return coloursIn(seen).reduce((sum, c) => sum + c.share * surfaceOpacity(!!c.scale), 0);
}

const pairOf = (plus?: string, minus?: string): Pair => ({ plus: new THREE.Color(plus).toArray() as Vec3, minus: new THREE.Color(minus).toArray() as Vec3 });
const samePair = (a: Pair, b: Pair) => a === b || [0, 1, 2].every((x) => a.plus[x] === b.plus[x] && a.minus[x] === b.minus[x]);

export class SurfaceShape {
  /** The mesh; none, nothing to draw. */
  geometry: THREE.BufferGeometry | null = null;
  /** How far its points are drawn in, in the page's units (`shapeMaterial`). */
  readonly uniforms = { drawnIn: { value: 0 } };
  /** What the mesh is of. */
  private seen: Now = null;
  private split = 0;
  private drawsIn = 0;
  /** What it is to be. */
  private goal: Shape<PlacedGrid> | null = null;
  /**
   * The way it is on: what it set off from, how far it is gone by how much of its time is, and how much of that is gone, asked for and seen,
   * 0 to 1. As gentle out of its start as into its end; one set off in the middle of another is on the move already, and goes on at once - a
   * key held down on the slider is so followed as it repeats.
   */
  private way: { was: Now; gone: (u: number) => number; u: number; asked: number; shown: number } | null = null;
  /** Another waits till this way is gone. */
  private next = false;
  /** Whether what is wanted is to be put in the place of what is seen, no way between. */
  private stale = false;
  private ready: Step[] = [];
  private out: AbortController | null = null;
  /** How long a step takes to come, in seconds, by the last few of this way. */
  private cost = 0;
  private pair: Pair;
  private look: Vec3 = [0, 0, -1];
  /** The way it was last put in order for, in its own axes; none, not yet. */
  private sortedFor: Vec3 | null = null;
  private scratch = { keys: new Float32Array(0), counts: new Uint32Array(0) };

  /** `wake`: told as something has come that the next frame shows. Its two phases' colours; none given, white. */
  constructor(
    private work: Work,
    private wake: () => void = () => {},
    plus?: string,
    minus?: string,
  ) {
    this.pair = pairOf(plus, minus);
  }

  /** How strong it is drawn. */
  get opacity(): number {
    return opacityOf(this.seen);
  }

  /** What it is from now on: gone to from what is seen; or, `held` - under a hand on the slider of its value - and `atOnce`, in a talk, with nothing between. */
  become(goal: Shape<PlacedGrid> | null, held = false, atOnce = false): void {
    this.goal = goal;
    if (atOnce) {
      this.stop();
      this.stale = true;
    } else if (held) this.stale = !this.way; // (on its way, what the hand has is where it goes from now on)
    else if (this.way && ways(this.seen) >= MOST_WAYS) this.next = true;
    else this.setOff();
    this.ask();
  }

  private stop(): void {
    this.out?.abort();
    this.out = null;
    this.ready = [];
    this.way = null;
    this.next = false;
    this.stale = false;
  }

  private setOff(): void {
    const moves = !!this.way?.shown && this.way.shown < 1;
    this.stop();
    this.cost = 0;
    if (this.seen || this.goal) this.way = { was: this.seen, gone: moves ? easeOut : (u) => eased(EASE_LEAVE, u), u: 0, asked: 0, shown: 0 };
  }

  /** The next step asked for, where one is wanted and none is being worked out. */
  private ask(): void {
    if (this.out) return;
    const { way, goal } = this;
    let u = 1;
    // (the first has the grids to read as well: it tells nothing of the next)
    const first = !way?.asked;
    if (way) {
      if (way.asked >= 1 || this.ready.length >= AHEAD) return;
      const apart = Math.min(Math.max(FRAME, this.cost), MOST_FRAMES * FRAME) / DURATION.move;
      u = Math.max(way.asked, way.u) + apart;
      // (one that would be there within half a step of the end is the end)
      if (u > 1 - apart / 2) u = 1;
      way.asked = u;
    } else if (this.stale) this.stale = false;
    else return;
    const seen: Now = way && u < 1 ? { was: way.was, is: goal, e: way.gone(u) } : goal;
    const { pair, look } = this;
    const come = (drawn: Drawn | null) => {
      this.ready.push({ u, drawn, pair, look, seen: drawn?.iso != null && isWay(seen) && coloursIn(seen).length === 1 ? { ...(seen.is ?? lastOf(seen))!, iso: drawn.iso } : seen });
      this.wake();
      this.ask();
    };
    if (!seen) return come(null);
    const left = new AbortController();
    this.out = left;
    const since = performance.now();
    this.work(seen, pair, look, left.signal).then(
      (drawn) => {
        if (this.out !== left) return;
        this.out = null;
        if (u < 1 && !first) this.cost = this.cost ? (this.cost + (performance.now() - since) / 1000) / 2 : (performance.now() - since) / 1000;
        come(drawn);
      },
      () => {
        if (this.out !== left) return;
        // (a surface that could not be worked out: what is seen stays - and goes at once, where it was going)
        this.stop();
        if (!this.goal) this.clear();
        this.wake();
      },
    );
  }

  /** The two phases in these colours from now on, whatever is on its way: a style's change comes eased already (../style3d `useEasedStyle3D`). */
  colours(plus: string, minus: string): void {
    this.pair = pairOf(plus, minus);
    this.paint();
  }

  private paint(): void {
    const attr = this.geometry?.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (!attr || coloursIn(this.seen).some((c) => c.scale)) return;
    for (let i = 0; i < attr.count; i++) (attr.array as Float32Array).set(i < this.split ? this.pair.plus : this.pair.minus, 3 * i);
    attr.needsUpdate = true;
  }

  /** A frame of `dt` seconds on. Whether anything is still on its way. */
  step(dt: number): boolean {
    const { way } = this;
    if (!way) {
      const last = this.ready.pop();
      this.ready = [];
      if (last) this.show(last);
    } else {
      let u = way.u + Math.min(Math.max(dt, 0), FRAME) / DURATION.move;
      // (within half a frame of its end it is there)
      if (u > 1 - FRAME / DURATION.move / 2) u = 1;
      const goes = !this.goal && !!this.geometry;
      // (no further than the step that comes next: one late is waited for)
      u = Math.min(u, goes && !way.shown ? Math.max(way.asked, (DRAWN_IN_FRAMES * FRAME) / DURATION.move) : way.asked);
      way.u = u;
      let now: Step | undefined;
      while (this.ready.length && this.ready[0].u <= u + 1e-9) now = this.ready.shift();
      if (now) {
        this.show(now);
        way.shown = now.u;
        if (now.u >= 1) {
          this.way = null;
          if (this.next) this.setOff();
          else if (this.goal !== now.seen) this.stale = true;
        }
      }
      this.uniforms.drawnIn.value = this.way === way && goes ? (way.gone(u) - way.gone(way.shown)) * this.drawsIn : 0;
    }
    this.ask();
    return !!this.way || !!this.ready.length;
  }

  private show({ drawn, seen, pair, look }: Step): void {
    this.geometry?.dispose();
    this.geometry = null;
    this.seen = seen;
    this.sortedFor = null;
    if (!drawn?.index.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(drawn.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(drawn.normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(drawn.colours, 3));
    g.setIndex(new THREE.BufferAttribute(drawn.index, 1));
    this.geometry = g;
    this.split = drawn.split;
    this.drawsIn = drawn.drawsIn;
    this.sortedFor = look;
    if (!samePair(pair, this.pair)) this.paint();
  }

  /** The way it is looked along, in the mesh's own axes: what the next step is put in order for. */
  seenAlong(look: Vec3): void {
    this.look = [...look];
  }

  /** Whether there is nothing of it, and nothing on its way. */
  get gone(): boolean {
    return !this.geometry && !this.way && !this.goal;
  }

  /** It is looked at along `look` in the mesh's own axes: its triangles put in order, farthest first, where it has turned by more than `nearCos` says since they last were. */
  order(look: Vec3, nearCos: number): void {
    this.seenAlong(look);
    const g = this.geometry;
    const s = this.sortedFor;
    if (!g || (s && s[0] * look[0] + s[1] * look[1] + s[2] * look[2] > nearCos)) return;
    this.sortedFor = this.look;
    const index = g.getIndex()!;
    const tris = index.count / 3;
    if (this.scratch.keys.length < tris) this.scratch = { keys: new Float32Array(tris), counts: new Uint32Array(tris + 1) };
    backToFront(g.getAttribute("position").array as Float32Array, look, index.array as Uint32Array, this.scratch);
    index.needsUpdate = true;
  }

  /** Nothing drawn, nothing on its way, and its buffers let go. */
  clear(): void {
    this.stop();
    this.goal = null;
    this.seen = null;
    this.geometry?.dispose();
    this.geometry = null;
    this.uniforms.drawnIn.value = 0;
  }
}

/** The surface a way that ends in nothing set off from. */
function lastOf(s: Now): Shape<PlacedGrid> | null {
  return isWay(s) ? (s.is ?? lastOf(s.was)) : s;
}

/** What a surface is drawn with: a picture's own material (./surfaceMesh `surfaceMaterial`), its points drawn in as far as `uniforms` says. */
export function shapeMaterial(uniforms: SurfaceShape["uniforms"]): THREE.MeshStandardMaterial {
  return menoShader(surfaceMaterial(1), SURFACE_SHADER, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float drawnIn;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed -= drawnIn * normal;");
  });
}
