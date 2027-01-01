/**
 * The page as a talk goes on, step by step (docs/PRESENTING.md, *Steps*): which of its things are there, and how it goes over from the
 * ones to the others, or from one slide to the next by a fade - as the talk's place changes, it begins (./talkMotion). What draws it
 * (./TalkPage) asks for the page at each moment; the talk's keys and clicks ask whether a step is under way, to end it (./Presenter). A
 * workspace's own, found by its store.
 */
import { changeBetween, doneOn, thingsAway } from "./talk";
import { allThere, atRest, comesOver, comesTo, END_MS, fadingIn, fadingOver, goingOn, goOver, GO_OVER_MS, HURRY_MS, isDone, isStepping, mixAt, roundAt, seenAt, stepping, togetherKey, turnedAt, turnsTo, type Away, type Held, type Kept, type Mix, type Motion, type Round, type Turned, type Turning, type Way } from "./talkMotion";
import { talkMoves, talkOf } from "./printFrames";
import { playFilm, restartFilm } from "../components/pictureTextures";
import { clicksOf, sameAway, thingKeys } from "./slideSteps";
import { stepsOnStacks } from "./stepsOnStacks";
import { turnsAt } from "./morphs";
import type { EditorState } from "../store/types";

export type TalkStore = { getState: () => EditorState; subscribe: (f: (s: EditorState, was: EditorState) => void) => () => void };

const WHOLE: Away = [];

/** What draws a thing on its way to being another (./TalkMorphs): how, where it has the two ready; told as some set out - before anything of the page has changed or the view has gone -; and how the page is seen then, for it to be drawn on so. */
export type Turner = { ready: (a: string, b: string) => Way | null; setOut: (turns: readonly Turning[], round: Round) => void; view: () => Held };

export class TalkFades {
  private motion: Motion = atRest(WHOLE);
  /** When the page was last seen. */
  private last = 0;
  private readonly heard = new Set<() => void>();
  /** The films not on the page now, by what they are read from. */
  private films: ReadonlySet<string> = new Set();
  /** What draws the page (./TalkPage), asked to keep a picture of it as it is seen now; none, while nothing does. */
  keeper: ((as: Kept) => void) | null = null;
  /** What draws those that become others; none, while nothing does: the one then fades as the other comes. */
  turner: Turner | null = null;

  constructor(private readonly store: TalkStore) {
    store.subscribe((s, was) => this.took(s, was));
  }

  /** Whether the page is drawn by what it is a mix of: from the beginning of a talk with steps or fades until the page is whole again after it. */
  get active(): boolean {
    const { presenting, slides } = this.store.getState();
    return (!!presenting && talkMoves(slides)) || this.motion.legs.length > 0 || comesTo(this.motion).length > 0;
  }

  /** Told as the page begins to go over to another, or is whole again. */
  on(f: () => void): () => void {
    this.heard.add(f);
    return () => void this.heard.delete(f);
  }

  /** Whether a slide is coming by a fade over what was seen before, as the page was last seen. */
  get keeps(): boolean {
    return comesOver(this.motion);
  }

  /** The page as it is seen now, kept. */
  private keep(): Kept {
    const kept: Kept = { kept: "page" };
    this.keeper?.(kept);
    return kept;
  }

  private go(m: Motion): void {
    if (m.turns) this.turner?.setOut(m.turns, roundAt(m, this.last));
    this.motion = m;
    for (const f of [...this.heard]) f();
  }

  private took(s: EditorState, was: EditorState): void {
    const now = s.presenting;
    const before = was.presenting;
    if (!now) {
      // (in the middle of a fade from one slide to the next: from what is seen, the black about the slides in it)
      if (before && this.active) this.go(this.keeps ? fadingIn(this.keep(), WHOLE, END_MS) : goOver(this.motion, WHOLE, END_MS));
      return;
    }
    if (now === before && s.slides === was.slides && s.model === was.model && s.stacksShown === was.stacksShown) return;
    if (!talkMoves(s.slides) && !this.active) return;
    const after = thingsAway(s, now);
    const change = before && s.slides === was.slides ? changeBetween(s.slides, before.at, now.at) : null;
    const keyOf = thingKeys(s.model);
    const can = (a: string, b: string): Way | null => this.turner?.ready(a, b) ?? null;
    if (change) {
      // (a pair whose one is not there as the slide is left, or whose other is not as it is come to, is none)
      const [there, here] = change.back ? [after, thingsAway(s, before!)] : [thingsAway(s, before!), after];
      const pairs = turnsAt(s, Math.max(before!.at, now.at)).flatMap((p) => {
        const way = allThere(there, p.a) && allThere(here, p.b) ? can(p.a, p.b) : null;
        return way ? [{ ...p, way, is: change.back ? 0 : 1 }] : [];
      });
      const ms = change.back || !change.fade ? GO_OVER_MS : change.fade * 1000;
      const turns = turnsTo(this.motion, this.last, pairs, ms, true);
      // (what goes from the one to the other lies over and under what each has: the slide left is drawn on, not a picture kept of it)
      if (change.fade) return this.go(turns.length ? fadingOver(this.motion, this.turner!.view(), after, ms, turns) : fadingIn(this.keep(), after, ms));
      // (as long as the view takes to go there: ./Presenter tells it)
      if (turns.length) return this.go(goOver(this.motion, after, ms, turns));
    }
    const slide = talkOf(s.slides)[now.at];
    const steps = stepsOnStacks(s)(slide?.steps ?? []);
    if (before && slide && before.at === now.at && s.slides === was.slides && doneOn(now, slide) === doneOn(before, slide) + 1) {
      const m = stepping(this.motion, this.last, steps, doneOn(now, slide), thingsAway(s, before), after, keyOf, can);
      // (a click that changes nothing to be seen takes no time, for the next to end)
      if (m.legs.some((l) => !sameAway(l.away, comesTo(this.motion)))) this.go(m);
      return;
    }
    if (before && sameAway(after, comesTo(this.motion))) return;
    // (a step taken back: what it made of a thing goes the way back)
    const back = before && slide && before.at === now.at && s.slides === was.slides && doneOn(now, slide) === doneOn(before, slide) - 1 ? doneOn(before, slide) : null;
    const undone = back === null ? [] : clicksOf(steps).flatMap((click, i) => {
      const step = steps[i];
      if (click !== back || step.into === undefined) return [];
      const [a, b] = [togetherKey(step.things.map(keyOf)), keyOf(step.into)];
      const way = allThere(after, a) && !allThere(after, b) ? can(a, b) : null;
      return way ? [{ a, b, way, is: 0 }] : [];
    });
    this.go(goOver(this.motion, after, GO_OVER_MS, turnsTo(this.motion, this.last, undone, GO_OVER_MS)));
  }

  /** The view goes to the slide come to, in `ms`: what becomes something else on the way takes as long. */
  flies(ms: number): void {
    const { turns, start, steps } = this.motion;
    if (turns && start === null && !steps) this.motion = { ...this.motion, turns: turns.map((t) => ({ ...t, to: ms })) };
  }

  /** The view let go of on its way, at `now`: what was becoming something else on it fades into that where it is, in a moment. */
  landed(now: number): void {
    if (this.motion.turns && !this.motion.steps && !isDone(this.motion, now)) this.go(goOver(this.motion, comesTo(this.motion), HURRY_MS));
  }

  /** The page changed under `pairs`, at `now`: those of them on their way fade, from where they are by then, into the page as it is now; what else is on its way goes on. */
  changed(pairs: readonly { a: string; b: string }[], now: number): void {
    const those = (x: { a: string; b: string }) => pairs.some((p) => p.a === x.a && p.b === x.b);
    // (what it goes over from by now goes already)
    if (isDone(this.motion, now) || !this.motion.turns?.some(those)) return;
    const to = comesTo(this.motion);
    const others = goingOn(this.motion, now, to).filter((x) => !those(x));
    this.go(goOver(this.motion, to, GO_OVER_MS, turnsTo(this.motion, now, others, GO_OVER_MS)));
  }

  /** A click or a key that goes on, at `now`: the steps under way, if any are, ended at once - and no further gone. */
  hurried(now: number): boolean {
    if (!isStepping(this.motion, now)) return false;
    const to = comesTo(this.motion);
    this.go(goOver(this.motion, to, HURRY_MS, turnsTo(this.motion, now, goingOn(this.motion, now, to), HURRY_MS)));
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
    this.last = now;
    const was = this.moving;
    this.motion = seenAt(this.motion, now);
    const mix = mixAt(this.motion, now);
    this.play(mix);
    if (was && !this.moving) for (const f of [...this.heard]) f();
    return mix;
  }

  /** What is on its way to being something else at `now`. */
  turned(now: number): Omit<Turned, "side">[] {
    return turnedAt(this.motion, now);
  }

  /** The page round those at `now`. */
  round(now: number): Round {
    return roundAt(this.motion, now);
  }

  private play(mix: Mix): void {
    if (!this.films.size && !mix.some((x) => x.away.some((k) => k.startsWith("picture:")))) return;
    const gone = new Set<string>();
    const films = this.store.getState().pictures.filter((p) => p.media === "video/mp4");
    const there = (id: number) => mix.some((x) => !x.kept && !x.away.includes(`picture:${id}`));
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
