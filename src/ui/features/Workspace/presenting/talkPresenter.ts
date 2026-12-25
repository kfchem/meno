/**
 * What tells the presenter of a talk where it is (docs/PRESENTING.md, *The presenter's view*): kept by the talk's own window, for its
 * presenter's view on another screen - or, with one screen, for the notes shown over the slide while S is held (./HeldNotes). Where the
 * talk is, it says at once; the pictures of its slides it makes ahead of time and one at a time, only while nothing on the audience's
 * screen moves, with a rest between them, so that no click waits for one and no step on its way loses a frame.
 */
import { create } from "zustand";
import { actsHeard, NOTHING_TOLD, told, type Asked, type SlidePicture, type TalkNow, type Told, type View } from "../../../presenter/talk";
import type { EditorState, Presenting } from "../store/types";
import type { PresentAct } from "./slides";
import { talkOf } from "./printFrames";
import { drawnAlike, nextOf, sceneAt, stepsDone, type Scene, type ScenePicture } from "./talkPictures";

/** How long nothing has moved or changed before a picture is made, and how long between two, in ms. */
export const REST_MS = 300;
const BETWEEN_MS = 60;
/** How long the presenter's view may take to report in, in ms: not there by then, it did not open. */
const COMES_MS = 5000;
/** The key of what is seen where the view has been moved freely: a picture of the page itself. */
export const FREE = "free";

export type TalkPresenterDeps = {
  state: () => EditorState;
  /** A slide's picture, its images sent by `image` before it is. */
  picture: (st: EditorState, scene: Scene, image: (name: string, url: string) => void) => Promise<ScenePicture>;
  /** The audience's own picture as it is on their screen - the slide's, or all of the view -: none, where it cannot be had. */
  seen: (whole: boolean) => Promise<string | null>;
  /** Whether nothing on the audience's screen moves. */
  still: () => boolean;
  send: (t: Told) => void;
  now?: () => number;
  wait?: (f: () => void, ms: number) => () => void;
};

const later = (f: () => void, ms: number) => {
  const t = setTimeout(f, ms);
  return () => clearTimeout(t);
};

export class TalkPresenter {
  /** What the presenter's view was told, as it shows it: what is held over the slide with one screen shows the same. */
  readonly view = create<View & { held: boolean }>(() => ({ ...NOTHING_TOLD, held: false }));
  private readonly talk: string;
  private readonly began: number;
  private readonly clock: () => number;
  private readonly wait: NonNullable<TalkPresenterDeps["wait"]>;
  private readonly hear: (a: Asked) => NonNullable<PresentAct> | null;
  /** Whether the presenter has a screen of their own; null, not known yet. */
  private apart: boolean | null = null;
  /** Whether the presenter's view is there. */
  private there = false;
  private free = false;
  private screen: TalkNow["screen"] = null;
  /** The page the pictures were made of, by their keys; and which of them are of the audience's own screen. */
  private made = new Map<string, { of: EditorState; seen: boolean }>();
  /** Whether what is seen where the view was moved freely has been told since it was. */
  private told = false;
  /** When something last changed. */
  private changed: number;
  private making = false;
  private stop: (() => void) | null = null;
  private over = false;

  constructor(private readonly deps: TalkPresenterDeps) {
    this.clock = deps.now ?? (() => performance.now());
    this.wait = deps.wait ?? later;
    this.talk = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    this.hear = actsHeard(this.talk);
    this.began = Date.now();
    this.changed = this.clock();
  }

  private tell(t: Told): void {
    this.view.setState((v) => told(v, t));
    this.deps.send(t);
  }

  /** Where the talk is, told: as it goes on, and as anything of its slides changes. */
  say(): void {
    const st = this.deps.state();
    const p = st.presenting;
    const here = p && sceneAt(st, p);
    if (this.over || !p || !here) return;
    this.changed = this.clock();
    const next = nextOf(st, p);
    const then = next && sceneAt(st, next);
    const now: TalkNow = {
      slide: [p.at + 1, talkOf(st.slides).length],
      step: stepsDone(st, p),
      notes: here.slide.notes ?? "",
      now: this.free && this.told ? FREE : here.key,
      next: then?.key ?? null,
      aspect: [here.slide.w / here.slide.h, (then?.slide ?? here.slide).w / (then?.slide ?? here.slide).h],
      screen: this.screen,
      began: this.began,
    };
    this.tell({ is: "now", talk: this.talk, now });
    this.go();
  }

  /** The screen made black or white, or shown again. */
  screened(screen: TalkNow["screen"]): void {
    if (this.screen === screen) return;
    this.screen = screen;
    this.say();
  }

  /** The view moved freely, or at the slide again. */
  moved(free: boolean): void {
    this.changed = this.clock();
    if (free) this.made.delete(FREE);
    if (this.free !== free) {
      this.free = free;
      this.told = false;
      this.say();
    } else if (free) this.go();
  }

  /** What the presenter's view says: what it asks for, once; and as it comes, all that it is to be told. */
  heard(a: Asked): NonNullable<PresentAct> | null {
    if (this.over) return null;
    if (a.is !== "here") return this.hear(a);
    this.there = true;
    this.view.setState({ held: false });
    const { images, pictures } = this.view.getState();
    for (const [name, url] of Object.entries(images)) this.deps.send({ is: "image", talk: this.talk, name, url });
    for (const [key, picture] of Object.entries(pictures)) this.deps.send({ is: "picture", talk: this.talk, key, picture });
    this.say();
    return null;
  }

  /** The window given over to the talk: whether with a view of the presenter's own on another screen. */
  given(apart: boolean): void {
    this.apart = apart;
    if (apart) this.hold(false);
  }

  /** Whether the presenter's view, on a screen of its own, never reported in: it could not be opened. */
  get missing(): boolean {
    return !!this.apart && !this.there && Date.now() - this.began > COMES_MS;
  }

  /**
   * The notes held over the slide, or let go of. With a screen of the presenter's own never, whether their view is there yet, or at
   * all: the slide is then on the audience's.
   */
  hold(on: boolean): void {
    const held = on && this.apart === false && !this.there && !this.over;
    if (this.view.getState().held === held) return;
    this.view.setState({ held });
    if (held) this.say();
  }

  end(): void {
    this.over = true;
    this.stop?.();
    this.view.setState({ held: false });
  }

  /** What is wanted, the first first: what is seen, what comes next and - for a presenter's view - what comes after that. */
  private wanted(st: EditorState): (() => Promise<void>) | null {
    const p = st.presenting;
    const here = p && sceneAt(st, p);
    if (!p || !here) return null;
    const madeOf = (key: string) => {
      const m = this.made.get(key);
      return m && drawnAlike(m.of, st) ? m : null;
    };
    const next = nextOf(st, p);
    const scenes: (Presenting | null)[] = this.there ? [p, next, next && nextOf(st, next)] : [next];
    if (this.there && this.free && !madeOf(FREE)) return () => this.look(st, FREE, true);
    for (const at of scenes) {
      const scene = at && sceneAt(st, at);
      if (scene && !madeOf(scene.key)) return () => this.draw(st, scene);
    }
    // (what the drawing of the slide shown does not show, seen on the audience's own screen)
    const lacks = this.view.getState().pictures[here.key]?.lacks.length;
    if (this.there && !this.free && lacks && !madeOf(here.key)?.seen) return () => this.look(st, here.key, false);
    return null;
  }

  private put(st: EditorState, key: string, picture: SlidePicture, seen: boolean): void {
    this.made.set(key, { of: st, seen });
    this.tell({ is: "picture", talk: this.talk, key, picture });
  }

  private async draw(st: EditorState, scene: Scene): Promise<void> {
    const picture = await this.deps.picture(st, scene, (name, url) => this.over || this.tell({ is: "image", talk: this.talk, name, url })).catch(() => ({ lacks: [] }));
    if (!this.over) this.put(st, scene.key, picture, false);
  }

  private async look(st: EditorState, key: string, whole: boolean): Promise<void> {
    const at = this.changed;
    const lacks = this.view.getState().pictures[key]?.lacks ?? [];
    const img = await this.deps.seen(whole).catch(() => null);
    // (gone on meanwhile: it is not what is seen any more)
    if (this.over || at !== this.changed) return;
    this.put(st, key, img ? { img, lacks: [] } : { ...this.view.getState().pictures[key], lacks }, true);
    if (!whole || !img || this.told) return;
    this.told = true;
    this.say();
  }

  /** The next picture wanted made, once all is still: asked for again and again until none is. */
  private go(ms = this.there ? REST_MS : 0): void {
    if (this.over || this.making || !(this.there || this.view.getState().held)) return;
    this.stop?.();
    this.stop = this.wait(() => {
      this.stop = null;
      if (this.over) return;
      const make = this.wanted(this.deps.state());
      if (!make) return;
      const rested = this.clock() - this.changed;
      // (with the notes held over the slide, the next one is waited for)
      if (!this.deps.still() || (this.there && rested < REST_MS)) return this.go(Math.max(BETWEEN_MS, REST_MS - rested));
      this.making = true;
      void make().finally(() => {
        this.making = false;
        this.go(BETWEEN_MS);
      });
    }, ms);
  }
}

const all = new WeakMap<object, TalkPresenter>();
/** The one of the talk being given in a workspace, by its store. */
export const talkPresenterOf = (store: object): TalkPresenter | null => all.get(store) ?? null;
export function setTalkPresenter(store: object, to: TalkPresenter | null): void {
  if (to) all.set(store, to);
  else all.delete(store);
}
