/**
 * The structures of a talk drawn on their way to being others (docs/PRESENTING.md, *One thing becoming another*): each pair a drawing
 * of its own (./TalkMorphs), made ready before it is asked for, and drawn over the page as the talk goes over (./TalkPage). One
 * within a slide lies where its two lie on the page; one from a slide to the next is seen where the one was on the screen, going to
 * where the other will be, however the view goes there - or, by a fade, does not.
 */
import * as THREE from "three";
import type { Round, Turned, Turning } from "./talkMotion";
import { easeInOut } from "./zoomPath";

/** The view a pair is seen in: where it looks, and how near. */
export type View = { x: number; y: number; zoom: number };

/** Between two views, `k` of the way (0 to 1): evenly to the eye, near or far. */
export const viewBetween = (a: View, b: View, k: number): View => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: Math.exp(Math.log(a.zoom) * (1 - k) + Math.log(b.zoom) * k) });

/** Nothing else on its way, and all of the page there. */
const ALONE: Round = { on: [], there: () => 1 };

export class Turn {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera();
  /** Whether every letter of it is set. */
  isReady = false;
  /** How far on its way it is drawn, and how strong. */
  shown: { at: number; much: number; round: Round } = { at: 0, much: 0, round: ALONE };
  private readonly heard = new Set<() => void>();
  /** Where it set out: how far on its way, to where, and the view then. */
  private out: { was: number; is: number; view: View } | null = null;

  /** `between`, of one that goes from one slide to the next, the middles of the two on the page; `view`, how the slide it comes to (`end` 1), or goes back to (0), is seen. */
  constructor(
    readonly a: string,
    readonly b: string,
    private readonly between: { from: { x: number; y: number }; to: { x: number; y: number }; view: (end: 0 | 1) => View } | null,
  ) {}

  readonly subscribe = (f: () => void): (() => void) => {
    this.heard.add(f);
    return () => void this.heard.delete(f);
  };
  readonly now = (): { at: number; much: number; round: Round } => this.shown;

  /** Setting out, the page seen by `camera`: drawn as it then is from the first frame on. */
  setOut({ was, is }: Pick<Turning, "was" | "is">, camera: THREE.OrthographicCamera, round = ALONE): void {
    this.from({ was, is }, camera);
    this.show(was, 1, round);
    this.seenBy(camera, was);
  }

  private from({ was, is }: Pick<Turning, "was" | "is">, camera: THREE.OrthographicCamera): void {
    if (!this.between) return;
    // (each of its two is drawn as far from the middle of its slide as it lies there: the view of it is the page's, from there. One on its way already goes on from how it is seen)
    const under = was > 0 && was < 1 && this.out;
    const from = is ? this.between.from : this.between.to;
    this.out = { was, is, view: under ? { x: this.camera.position.x, y: this.camera.position.y, zoom: this.camera.zoom } : { x: camera.position.x - from.x, y: camera.position.y - from.y, zoom: camera.zoom } };
  }

  /** Seen `at` of its way, by the page's own `camera` or the pair's own view. */
  seenBy(camera: THREE.OrthographicCamera, at: number): void {
    const own = this.camera;
    own.copy(camera, false);
    if (this.between && this.out) {
      const { was, is, view } = this.out;
      const to = this.between.view(is ? 1 : 0);
      const mid = is ? this.between.to : this.between.from;
      const v = viewBetween(view, { x: to.x - mid.x, y: to.y - mid.y, zoom: to.zoom }, is === was ? 1 : easeInOut((at - was) / (is - was)));
      own.position.set(v.x, v.y, camera.position.z);
      own.zoom = v.zoom;
    }
    own.updateProjectionMatrix();
    own.updateMatrixWorld();
  }

  show(at: number, much: number, round = ALONE): void {
    if (this.shown.at === at && this.shown.much === much) return;
    this.shown = { at, much, round };
    for (const f of [...this.heard]) f();
  }
}

/** Those made ready, and drawn. */
export class TalkTurns {
  private readonly all = new Set<Turn>();
  private on = new Set<Turn>();

  /** One more made ready; and let go of again. */
  add(t: Turn): () => void {
    this.all.add(t);
    return () => {
      this.all.delete(t);
      this.on.delete(t);
    };
  }

  private of(a: string, b: string): Turn | undefined {
    return [...this.all].find((t) => t.a === a && t.b === b);
  }

  ready(a: string, b: string): boolean {
    return !!this.of(a, b)?.isReady;
  }

  /** Whether one is on its way, drawn: not to be let go of. */
  isOn(a: string, b: string): boolean {
    return [...this.on].some((t) => t.a === a && t.b === b);
  }

  setOut(turns: readonly Turning[], camera: THREE.OrthographicCamera, round?: Round): void {
    for (const t of turns) this.of(t.a, t.b)?.setOut(t, camera, round);
  }

  /** Those on their way drawn, each by its view of the page seen by `camera`. */
  draw(turned: readonly Turned[], camera: THREE.OrthographicCamera, over: (scene: THREE.Scene, camera: THREE.OrthographicCamera) => void, round?: Round): void {
    this.on = new Set();
    for (const { a, b, at, much } of turned) {
      const t = this.of(a, b);
      if (!t) continue;
      this.on.add(t);
      t.show(at, much, round);
      t.seenBy(camera, at);
      over(t.scene, t.camera);
    }
  }
}
