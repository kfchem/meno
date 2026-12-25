/**
 * The page as a talk goes on, step by step (docs/PRESENTING.md, *Steps*): which of its things are there, and how it goes over from the
 * ones to the others - as the talk's place changes, it begins (./talkMotion). What draws it (./TalkPage) asks for the page at each
 * moment; the talk's keys and clicks ask whether a step is under way, to end it (./Presenter). A workspace's own, found by its store.
 */
import { doneOn, talkSteps, thingsAway } from "./talk";
import { atRest, comesTo, END_MS, goOver, GO_OVER_MS, HURRY_MS, isStepping, mixAt, sameAway, seenAt, stepping, type Away, type Mix, type Motion } from "./talkMotion";
import { talkOf } from "./printFrames";
import { playFilm, restartFilm } from "../components/pictureTextures";
import { thingKeys } from "./slideSteps";
import { stepsOnStacks } from "./stepsOnStacks";
import type { EditorState } from "../store/types";

export type TalkStore = { getState: () => EditorState; subscribe: (f: (s: EditorState, was: EditorState) => void) => () => void };

const WHOLE: Away = [];

export class TalkFades {
  private motion: Motion = atRest(WHOLE);
  private readonly heard = new Set<() => void>();
  /** The films not on the page now, by what they are read from. */
  private films: ReadonlySet<string> = new Set();

  constructor(private readonly store: TalkStore) {
    store.subscribe((s, was) => this.took(s, was));
  }

  /** Whether the page is drawn by what it is a mix of: from the beginning of a talk with steps until the page is whole again after it. */
  get active(): boolean {
    const { presenting, slides } = this.store.getState();
    return (!!presenting && talkSteps(slides)) || this.motion.legs.length > 0 || comesTo(this.motion).length > 0;
  }

  /** Told as the page begins to go over to another, or is whole again. */
  on(f: () => void): () => void {
    this.heard.add(f);
    return () => void this.heard.delete(f);
  }

  private go(m: Motion): void {
    this.motion = m;
    for (const f of [...this.heard]) f();
  }

  private took(s: EditorState, was: EditorState): void {
    const now = s.presenting;
    const before = was.presenting;
    if (!now) {
      if (before && this.active) this.go(goOver(this.motion, WHOLE, END_MS));
      return;
    }
    if (now === before && s.slides === was.slides && s.model === was.model && s.stacksShown === was.stacksShown) return;
    if (!talkSteps(s.slides) && !this.active) return;
    const after = thingsAway(s, now);
    const slide = talkOf(s.slides)[now.at];
    if (before && slide && before.at === now.at && s.slides === was.slides && doneOn(now, slide) === doneOn(before, slide) + 1) {
      const m = stepping(this.motion, stepsOnStacks(s)(slide.steps ?? []), doneOn(now, slide), thingsAway(s, before), after, thingKeys(s.model));
      // (a click that changes nothing to be seen takes no time, for the next to end)
      if (m.legs.some((l) => !sameAway(l.away, comesTo(this.motion)))) this.go(m);
      return;
    }
    if (!before || !sameAway(after, comesTo(this.motion))) this.go(goOver(this.motion, after, GO_OVER_MS));
  }

  /** A click or a key that goes on, at `now`: the steps under way, if any are, ended at once - and no further gone. */
  hurried(now: number): boolean {
    if (!isStepping(this.motion, now)) return false;
    this.go(goOver(this.motion, comesTo(this.motion), HURRY_MS));
    return true;
  }

  /** A click or a key that goes on, at `now`: a step under way ended, or the next one - what comes by itself, asked for before its slide has come, there at once. */
  goOn(now: number): void {
    if (this.hurried(now)) return;
    const s = this.store.getState();
    const slide = s.presenting && talkOf(s.slides)[s.presenting.at];
    const early = !!slide && doneOn(s.presenting!, slide) < 0;
    s.presentOn();
    if (early) this.hurried(now);
  }

  /** Whether the page is on its way, as it was last seen. */
  get moving(): boolean {
    return this.motion.legs.length > 0;
  }

  /** The page at `now`, about to be drawn: what it is a mix of; a film that comes playing from its beginning, one gone stopped. */
  seen(now: number): Mix {
    const was = this.moving;
    this.motion = seenAt(this.motion, now);
    const mix = mixAt(this.motion, now);
    this.play(mix);
    if (was && !this.moving) for (const f of [...this.heard]) f();
    return mix;
  }

  private play(mix: Mix): void {
    if (!this.films.size && !mix.some((x) => x.away.some((k) => k.startsWith("picture:")))) return;
    const gone = new Set<string>();
    const films = this.store.getState().pictures.filter((p) => p.media === "video/mp4");
    const there = (id: number) => mix.some((x) => !x.away.includes(`picture:${id}`));
    for (const p of films) if (!there(p.id)) gone.add(p.sha256);
    // (one film may lie on the page twice)
    for (const p of films) if (there(p.id)) gone.delete(p.sha256);
    for (const sha of gone) if (!this.films.has(sha)) playFilm(sha, false);
    for (const sha of this.films) if (!gone.has(sha)) restartFilm(sha);
    this.films = gone;
  }
}

const all = new WeakMap<object, TalkFades>();

/** A workspace's, by its store. */
export function talkFadesOf(store: TalkStore): TalkFades {
  let fades = all.get(store);
  if (!fades) all.set(store, (fades = new TalkFades(store)));
  return fades;
}
