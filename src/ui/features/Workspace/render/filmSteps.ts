/**
 * A film of several motions, one after another (docs/RENDER.md, *Several motions in one film*): the list the Render card asks
 * for (./SeveralMotions) - its molecules in order, how each is shown, how one becomes the next, how the film opens and closes - and
 * the steps the renderer is handed of it. A motion can be one of several where a plugin that brings it says what it begins and
 * ends with (its manifest's `starts` and `ends`); Meno names none of them.
 */
import type { MotionDecl, PresetMotion } from "../../../../lib/plugins/manifest";
import type { FromPreset } from "./presets";

/** The most frames a film may have: a minute at 60 a second. */
export const FILM_MOST_FRAMES = 3600;

/** What *Moving* calls a film of several motions, among the motions' ids (lib/plugins/manifest `MENO_MOTIONS`). */
export const SEVERAL = "several";

/** A motion that can be one of several in a film. */
export type StepMotion = FromPreset<PresetMotion> & Required<Pick<MotionDecl, "starts" | "ends">>;

/** Of the motions offered, those that can be one of several in a film: a plugin's with a file, which says what it begins and ends with. */
export function stepMotions(motions: readonly MotionDecl[]): StepMotion[] {
  return motions.filter((m): m is StepMotion => !!m.starts && !!m.ends && "file" in m && "from" in m);
}

/** A choice of the list: a motion, by id - or, of a change, one motion that ends with nothing and one that begins with nothing (`OUT_IN` between their ids). */
export type StepChoice = { id: string; label: string };
const OUT_IN = ">";

/** A motion as a row says it: its label as far as its colon. */
const short = (m: MotionDecl) => m.label.split(":")[0].trim();

const isChange = (m: StepMotion) => m.starts === "whole" && m.ends === "whole" && m.shortest?.change !== undefined;

/** What each row of the list offers: what the film can open with, what a molecule can be shown by, how one can become the next, and what the film can close with. */
export type StepsOffered = { opens: StepChoice[]; shows: StepChoice[]; changes: StepChoice[]; closes: StepChoice[] };
export function stepsOffered(motions: readonly StepMotion[]): StepsOffered {
  const choice = (m: StepMotion) => ({ id: m.id, label: short(m) });
  const opening = motions.filter((m) => m.starts !== "whole" && m.ends === "whole");
  const closing = motions.filter((m) => m.starts === "whole" && m.ends === "empty");
  return {
    opens: opening.map(choice),
    shows: motions.filter((m) => m.starts === "whole" && m.ends === "whole" && !isChange(m)).map(choice),
    changes: [
      ...motions.filter(isChange).map(choice),
      // (one molecule gone, then the next come)
      ...closing.flatMap((a) => opening.filter((b) => b.starts === "empty").map((b) => ({ id: `${a.id}${OUT_IN}${b.id}`, label: `${short(a)}, then ${short(b)}` }))),
    ],
    closes: closing.map(choice),
  };
}

/** What a molecule is called on the card: its name, or its formula (`formula`), its counts set below the line. */
export type MoleculeName = { text: string; formula?: true };

/** A molecule's place in the film: which, by its number among those rendered; how it is shown (`shows`, none where empty); and how it becomes the next, where not as the others do (`by`). `key` tells it from the others as they are moved. */
export type Stop = { key: number; molecule: number; shows: string; by?: string };
/** The list: the molecules in order, how each becomes the next, and what the film opens and closes with - each a choice's id, none where empty. */
export type FilmList = { stops: Stop[]; change: string; opens: string; closes: string };

/** What is kept of a list from one film to the next: not its molecules, which are others. */
export type KeptList = Partial<Pick<FilmList, "change" | "opens" | "closes">>;

/** The list as the card first shows it: each molecule once, in their order; opening and changing as the last film did, or with the first that can. */
export function firstList(molecules: number, offered: StepsOffered, kept: KeptList = {}): FilmList {
  const of = (choices: readonly StepChoice[], id: string | undefined, otherwise: string) => (id !== undefined && (id === "" || choices.some((c) => c.id === id)) ? id : otherwise);
  return {
    stops: Array.from({ length: molecules }, (_, i) => ({ key: i, molecule: i, shows: "" })),
    change: of(offered.changes, kept.change || undefined, offered.changes[0]?.id ?? ""),
    opens: of(offered.opens, kept.opens, offered.opens[0]?.id ?? ""),
    closes: of(offered.closes, kept.closes, ""),
  };
}

/** Whether a stop is followed by a change: the next is another molecule - after the last, the first, where the film loops. */
export function changesAfter(list: FilmList, i: number, loop: boolean): boolean {
  const next = list.stops[i + 1] ?? (loop ? list.stops[0] : undefined);
  return !!next && next.molecule !== list.stops[i].molecule;
}

/** How a molecule is shown: as chosen - or, alone in a film that loops, where nothing else would move, by the first there is. */
export function shownBy(list: FilmList, i: number, loop: boolean, offered: StepsOffered): string {
  const alone = loop && list.stops.every((s) => s.molecule === list.stops[0].molecule) && list.stops.every((s) => !s.shows);
  return list.stops[i].shows || (alone && i === 0 ? (offered.shows[0]?.id ?? "") : "");
}

/** The list with the stop at `from` moved to `to`, the others keeping their order. */
export function movedStop(list: FilmList, from: number, to: number): FilmList {
  if (to < 0 || to >= list.stops.length || from === to) return list;
  const stops = list.stops.filter((_, i) => i !== from);
  stops.splice(to, 0, list.stops[from]);
  return { ...list, stops };
}

/** The list with a molecule once more, last. */
export function withStop(list: FilmList, molecule: number): FilmList {
  return { ...list, stops: [...list.stops, { key: 1 + Math.max(...list.stops.map((s) => s.key)), molecule, shows: "" }] };
}

/** One motion of a film of several: the plugin it is of, itself with its file, the molecule it shows, the one that becomes where it is a change, and its share of the film (`seconds`, its own shortest). */
export type FilmStep = { from: string; motion: { id: string; file: string }; molecule: number; next?: number; seconds: number };

/** The shortest one motion of several can be and still be read, in seconds: a change's, or its film's. */
const shortestOne = (m: MotionDecl | undefined, change: boolean) => Math.max(1, (change ? m?.shortest?.change : m?.shortest?.film) ?? 1);

/** The list as the renderer is handed it: every motion in it, in order. */
export function stepsOf(list: FilmList, motions: readonly StepMotion[], offered: StepsOffered, loop: boolean): FilmStep[] {
  const out: FilmStep[] = [];
  const add = (id: string, molecule: number, next?: number) => {
    const m = motions.find((x) => x.id === id);
    if (m) out.push({ from: m.from, motion: { id: m.id, file: m.file }, molecule, ...(next !== undefined ? { next } : {}), seconds: shortestOne(m, next !== undefined) });
  };
  if (!loop) add(list.opens, list.stops[0].molecule);
  for (const [i, s] of list.stops.entries()) {
    add(shownBy(list, i, loop, offered), s.molecule);
    if (!changesAfter(list, i, loop)) continue;
    const next = (list.stops[i + 1] ?? list.stops[0]).molecule;
    const [change, comes] = (s.by ?? list.change).split(OUT_IN);
    if (comes === undefined) add(change, s.molecule, next);
    else {
      add(change, s.molecule);
      add(comes, next);
    }
  }
  if (!loop) add(list.closes, list.stops[list.stops.length - 1].molecule);
  return out;
}

/** The shortest a film of these motions can be, in whole seconds: each one's own, together - as the plugins declare them (`declared`), whatever was asked. */
export function shortestSteps(steps: readonly FilmStep[], declared: readonly MotionDecl[] | undefined): number {
  return Math.max(1, Math.ceil(steps.reduce((sum, s) => sum + shortestOne(declared?.find((d) => d.id === s.motion.id), s.next !== undefined), 0) - 1e-9));
}

/** Why a film of these motions cannot be made, in words: none in it, or more frames than a film may have - which would play them faster than they can be read; none, where it can. */
export function stepsAmiss(steps: readonly FilmStep[], seconds: number, fps: number): string | undefined {
  if (!steps.length) return "Nothing moves in this film yet";
  return seconds * fps > FILM_MOST_FRAMES ? `At ${fps} frames a second a film is ${Math.floor(FILM_MOST_FRAMES / fps)} s at most` : undefined;
}

/** A film's motion of several, as an entry says it to the renderer: with its share of the frames. */
export type EntryStep = Omit<FilmStep, "seconds"> & { frames: number };

/** The motions with the film's `frames` shared among them, each as long as its shortest is to the others': every frame one's, none left over. */
export function entrySteps(steps: readonly FilmStep[], frames: number): EntryStep[] {
  const all = steps.reduce((sum, s) => sum + s.seconds, 0) || 1;
  let run = 0;
  return steps.map(({ seconds, ...s }) => {
    const from = Math.round((frames * run) / all);
    run += seconds;
    return { ...s, frames: Math.round((frames * run) / all) - from };
  });
}
