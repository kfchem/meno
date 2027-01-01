/**
 * The things of a talk on their way to being others (docs/PRESENTING.md, *One thing becoming another*), made ready before they are asked
 * for (./TalkMorphs) and put on the page as the talk goes over (./TalkPage): by a drawing of their own between the two, or each of the
 * two itself, moved to where they are by then - the one going as the other comes (./talkMotion). One within a slide lies where its two
 * lie on the page; one from a slide to the next is seen where the one was on the screen, going to where the other will be, however the
 * view goes there - or, by a fade, does not.
 */
import * as THREE from "three";
import { AS_IT_LIES, movedTo, placeBetween, type Place, type Seen } from "./placing";
import { onItsWay, type OnItsWay, type WayOfTwo } from "./moleculesBetween";
import type { TalkAway } from "./talkAway";
import { keysOf, type Part, type Round, type Turned, type Turning, type Way } from "./talkMotion";
import { easeInOut } from "./zoomPath";

/** The view a pair is seen in: where it looks, and how near. */
export type View = { x: number; y: number; zoom: number };

/** Between two views, `k` of the way (0 to 1): evenly to the eye, near or far. */
export const viewBetween = (a: View, b: View, k: number): View => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: Math.exp(Math.log(a.zoom) * (1 - k) + Math.log(b.zoom) * k) });

const viewOf = (c: THREE.OrthographicCamera): View => ({ x: c.position.x, y: c.position.y, zoom: c.zoom });

/** Of a pair that goes from one slide to the next, the middles of the two on the page; `view`, how the slide it comes to (`end` 1), or goes back to (0), is seen. */
export type Between = { from: { x: number; y: number }; to: { x: number; y: number }; view: (end: 0 | 1) => View };

/** Nothing else on its way, and all of the page there. */
const ALONE: Round = { on: [], there: () => 1 };

const MOLECULE = "molecule:";
/** One whose drawing on the page cannot be moved by itself, all the drawing's ink being one: something stands for it (`Turn.stand`), and what is joined to it goes with it. */
const inOneInk = (key: string): boolean => key.startsWith("structure:");

/**
 * How a pair is drawn on its way: by one drawing between the two (`one`); by one for each of them, along the same way, the one going as
 * the other comes (`sides`) - two arrows of two forms -, or by each of the two itself, its own atoms gone along it (`atoms`: one
 * molecule in 3D and another of the same compound); or each of the two itself is moved whole to where they are by then (`moved`).
 */
export type DrawnAs = "one" | "sides" | "atoms" | "moved";

export class Turn {
  /** Whether all of it is there to be drawn: every letter set. */
  isReady = false;
  private places: { a: Place; b: Place } | null = null;
  /** How far on its way it is drawn, and what the page round it is by then. */
  shown = 0;
  round: Round = ALONE;
  /** What draws it between the two, from the middle of the slide each lies on; and what stands for the one, or the other: its own on the way, or, where its drawing on the page cannot be moved - a structure's -, it as it lies. */
  drawn: THREE.Object3D | null = null;
  readonly stand: [THREE.Object3D | null, THREE.Object3D | null] = [null, null];
  /** Of two molecules that go atom for atom, how each does; as the two are turned and shown when it sets out. */
  private atoms: WayOfTwo | null = null;
  private readonly heard = new Set<() => void>();
  /** Where it set out: how far on its way, to where, and the view then; and the view it was last seen in. */
  private out: { was: number; is: number; view: View } | null = null;
  private last: View | null = null;

  /** `a`, `b`: the two, by their keys - of several that become one together, drawn by one drawing between, by theirs together (./talkMotion `togetherKey`). `lie`, where the two lie on the page. */
  constructor(
    readonly a: string,
    readonly b: string,
    readonly as: DrawnAs,
    private readonly lie: () => { a: Place; b: Place } | null,
    readonly between: Between | null,
    private readonly atomsNow: () => WayOfTwo | null = () => null,
  ) {}

  readonly subscribe = (f: () => void): (() => void) => {
    this.heard.add(f);
    return () => void this.heard.delete(f);
  };
  readonly now = (): number => this.shown;

  /** Setting out, the page seen by `camera`: drawn as it then is from the first frame on. */
  setOut({ was, is }: Pick<Turning, "was" | "is">, camera: THREE.OrthographicCamera, round = ALONE): void {
    if (this.as === "moved") this.places = this.lie();
    if (this.as === "atoms") this.atoms = this.atomsNow() ?? this.atoms;
    if (this.between) {
      // (each of its two is drawn as far from the middle of its slide as it lies there: the view of it is the page's, from there. One on its way already goes on from how it is seen)
      const from = is ? this.between.from : this.between.to;
      const page = viewOf(camera);
      this.out = { was, is, view: was > 0 && was < 1 && this.last ? this.last : { ...page, x: page.x - from.x, y: page.y - from.y } };
      this.last = this.viewAt(was);
    }
    this.show(was, round);
  }

  /** How the one of the two known by `key` goes to where its atoms are by now, where they go each by itself. */
  onItsWay(key: string): OnItsWay | null {
    const side = key === this.a ? 0 : key === this.b ? 1 : null;
    return side === null || !this.atoms ? null : onItsWay(this.atoms, side, easeInOut(this.shown));
  }

  /** The view of one that goes from slide to slide, `at` of its way: from the middles of the two. */
  viewAt(at: number): View | null {
    if (!this.between || !this.out) return null;
    const { was, is, view } = this.out;
    const to = this.between.view(is ? 1 : 0);
    const mid = is ? this.between.to : this.between.from;
    return viewBetween(view, { x: to.x - mid.x, y: to.y - mid.y, zoom: to.zoom }, is === was ? 1 : easeInOut((at - was) / (is - was)));
  }

  /** How it is put on the page, seen by `camera`, to be seen by its own view. */
  seenBy(camera: THREE.OrthographicCamera, at: number): Seen {
    const v = this.viewAt(at);
    if (!v) return AS_IT_LIES;
    this.last = v;
    const page = viewOf(camera);
    const k = v.zoom / page.zoom;
    return { x: page.x - v.x * k, y: page.y - v.y * k, k };
  }

  /**
   * Put on the page as a picture of it seen by `camera` has it: what draws it, or the one of the two that is in the picture, where it is
   * by then. `page`, what is to be told of the rest of the page.
   */
  put(x: Turned, camera: THREE.OrthographicCamera, page: { placed: Map<string, THREE.Matrix4>; away: Set<string>; stand: Set<string> }): void {
    const seen = this.seenBy(camera, x.at);
    if (x.side !== undefined && x.way === "both") for (const k of keysOf(x.side ? this.b : this.a)) page.stand.add(k);
    const asSeen = (deep = 1) => new THREE.Matrix4().makeScale(seen.k, seen.k, deep).setPosition(seen.x, seen.y, 0);
    if (x.way !== "mixed") {
      if (this.drawn) put(this.drawn, asSeen());
      return;
    }
    if (this.as === "sides" && x.side !== undefined) {
      const [own, key] = [this.stand[x.side], x.side ? this.b : this.a];
      if (own) put(own, asSeen());
      page.away.add(key);
      return;
    }
    if (this.as === "atoms" && x.side !== undefined) {
      if (seen !== AS_IT_LIES) page.placed.set(x.side ? this.b : this.a, asSeen(seen.k));
      return;
    }
    if (!this.places || x.side === undefined) return;
    const { a, b } = this.places;
    const { from, to } = this.between ?? { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } };
    // (each from the middle of its slide, as its view is)
    const [own, key] = x.side ? [b, this.b] : [a, this.a];
    const at = placeBetween({ ...a, x: a.x - from.x, y: a.y - from.y }, { ...b, x: b.x - to.x, y: b.y - to.y }, easeInOut(x.at));
    const m = movedTo(own, at, seen, key.startsWith(MOLECULE));
    page.placed.set(key, m);
    const stand = inOneInk(key) ? this.stand[x.side] : null;
    if (!stand) return;
    put(stand, m);
    page.away.add(key);
    page.stand.add(key);
  }

  /** Not on the page. */
  hide(): void {
    for (const o of [this.drawn, ...this.stand]) if (o) o.visible = false;
  }

  /** How far on its way what draws it has it. */
  show(at: number, round = ALONE): void {
    this.round = round;
    if (this.shown === at) return;
    this.shown = at;
    for (const f of [...this.heard]) f();
  }
}

function put(o: THREE.Object3D, m: THREE.Matrix4): void {
  o.visible = true;
  o.matrixAutoUpdate = false;
  o.matrix.copy(m);
  o.matrixWorldNeedsUpdate = true;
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

  /** How the one becomes the other, where all of it is there to be drawn; null, not yet. */
  ready(a: string, b: string, away: Pick<TalkAway, "hasJoined">): Way | null {
    const t = this.of(a, b);
    if (!t?.isReady) return null;
    return t.as === "one" ? (away.hasJoined([...keysOf(a), b]) ? "both" : "drawn") : "mixed";
  }

  /** Whether one is on its way, drawn: not to be let go of. */
  isOn(a: string, b: string): boolean {
    return [...this.on].some((t) => t.a === a && t.b === b);
  }

  setOut(turns: readonly Turning[], camera: THREE.OrthographicCamera, round?: Round): void {
    for (const t of turns) {
      const own = this.of(t.a, t.b);
      own?.setOut(t, camera, round);
      // (on its way from now on, not only once it is seen: the page may change before that)
      if (own) this.on.add(own);
    }
  }

  /** How far each of them is by now, and what the page round them is, told to what draws it. */
  show(turned: readonly Pick<Turned, "a" | "b" | "at">[], round?: Round): void {
    this.on = new Set();
    for (const { a, b, at } of turned) {
      const t = this.of(a, b);
      if (!t) continue;
      this.on.add(t);
      t.show(at, round);
    }
  }

  /** Whether any on its way goes by what the canvas does for each of its frames: a molecule's atoms, placed one by one. */
  get byFrames(): boolean {
    return [...this.on].some((t) => t.as === "atoms");
  }

  /** How a molecule known by `key` goes to where its atoms are by now (./TalkAway `onTheirWay`). */
  onItsWay(key: string): OnItsWay | null {
    for (const t of this.on) {
      const way = t.onItsWay(key);
      if (way) return way;
    }
    return null;
  }

  /** The page as a picture of it, seen by `camera` - the page's own view, or (`held`) as the slide left was seen -, has it: what is `away` in it, and each one on its way where it is by then. */
  put(part: Pick<Part, "away" | "turned">, camera: THREE.OrthographicCamera, away: TalkAway, held = false): void {
    for (const t of this.all) t.hide();
    const by = held ? camera : null;
    if (!part.turned?.length) return away.put(part.away, undefined, undefined, by);
    const page = { placed: new Map<string, THREE.Matrix4>(), away: new Set(part.away), stand: new Set<string>() };
    for (const x of part.turned) this.of(x.a, x.b)?.put(x, camera, page);
    away.put(page.away.size === part.away.length ? part.away : [...page.away].sort(), page.placed, page.stand, by);
  }

  /** The page as it lies again, with none of them on it. */
  rest(away: TalkAway): void {
    for (const t of this.all) t.hide();
    away.rest();
  }
}
