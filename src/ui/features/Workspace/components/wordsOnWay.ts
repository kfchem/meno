/**
 * Words being written over an arrow that go into other lines as they grow (docs/EDITOR-2D.md, *Text*): a second line come, the later half
 * gone on under the arrow, another of its arms the one they stand by. Each word goes over from where it is drawn to where it now stands,
 * as words kept do (Captions2D `useRelaid`) - and the caret and the light round them with them. Written on within their lines, they are
 * where they are to be at once.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { CaptionPlaces } from "../../../../lib/chem/captions";
import type { TextItem } from "../../../../lib/chem/layout2d";
import { TAU, follow } from "../../../theme/motion";

type Pt = { x: number; y: number };
/** The room of some words: its middle, and how far it reaches. */
export type Room = Pt & { halfW: number; halfH: number };

/** Words as they stand on the page: what they say, where each place in them lies and on which line, and the room they take. `over`: what they are laid by - an arrow, an arm of it -; null, by none. */
export type WordsStand = { text: string; at: readonly (Pt & { line: number })[]; lines: number; over: string | null; room: Room };

/** The words `text` as they stand with their places lying at `places`. */
export const standing = (text: string, places: CaptionPlaces, over: string | null, room: Room): WordsStand => ({
  text,
  at: places.at.map((a) => ({ x: a.x, y: places.lines[a.line].y, line: a.line })),
  lines: places.lines.length,
  over,
  room,
});

/** On their way: how far each place in them was from where it now lies as they set out, and their room from its own; how much of that is left. */
export type WordsWay = { off: readonly Pt[]; room: Room; left: number };

const none: Pt = { x: 0, y: 0 };

/** Where each word begins: after a space, or on a line of its own. */
const beginsAt = (w: WordsStand, i: number) => /\S/.test(w.text[i] ?? " ") && (i === 0 || /\s/.test(w.text[i - 1]) || w.at[i - 1].line !== w.at[i].line);

/** Which place in `was` each place in `now` was: what was typed or taken away between them found by what they have alike at either end - a letter typed anew (`anew`), where the caret was. */
function placesBefore(was: string, now: string): { before: (i: number) => number; anew: (i: number) => boolean } {
  const short = Math.min(was.length, now.length);
  let head = 0;
  while (head < short && was[head] === now[head]) head++;
  let tail = 0;
  while (tail < short - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  const last = now.length - tail;
  return { before: (i) => (i < head ? i : i >= last ? i - now.length + was.length : head), anew: (i) => i >= head && i < last };
}

/**
 * The way words are on, `way`, as they come to stand as `now`: begun where they went into other lines, or over an arrow, or by another arm
 * of it - from where each word is drawn, on its way still or not -; gone on with, what is left of it, as they are written on within
 * their lines. Null where they are over no arrow.
 */
export function wayOn(way: WordsWay | null, was: WordsStand, now: WordsStand): WordsWay | null {
  if (now.over == null) return null;
  const { before, anew } = placesBefore(was.text, now.text);
  const relaid = was.over !== now.over || was.lines !== now.lines || now.at.some((a, i) => i < now.text.length && !anew(i) && was.at[before(i)].line !== a.line);
  if (!relaid && !way) return null;
  const offAt = (i: number): Pt => {
    const p = before(i);
    const [o, k] = [way?.off[p] ?? none, way?.left ?? 0];
    // (written on: as far as it still was from where it goes)
    if (!relaid) return o;
    return { x: was.at[p].x + o.x * k - now.at[i].x, y: was.at[p].y + o.y * k - now.at[i].y };
  };
  const off: Pt[] = [];
  let word = none;
  now.at.forEach((_, i) => {
    // (a word whole, from where its first letter was; a space, on from the word before it - and a line begun, none in it yet, from where the caret was)
    if (beginsAt(now, i) || i === 0 || now.at[i - 1].line !== now.at[i].line) word = offAt(i);
    off.push(word);
  });
  const [b, k] = [way?.room, way?.left ?? 0];
  const from = (key: keyof Room) => (relaid ? was.room[key] + (b?.[key] ?? 0) * k - now.room[key] : (b?.[key] ?? 0));
  return { off, room: { x: from("x"), y: from("y"), halfW: from("halfW"), halfH: from("halfH") }, left: relaid ? 1 : k };
}

/** How far the place `i` of words on their way is from where it goes. */
export const offNow = (way: WordsWay | null, i: number): Pt => (way ? { x: (way.off[i]?.x ?? 0) * way.left, y: (way.off[i]?.y ?? 0) * way.left } : none);

/** The room of words whose own is `room`, on their way: on from the one they had. */
export const roomNow = (way: WordsWay | null, room: Room): Room =>
  way ? { x: room.x + way.room.x * way.left, y: room.y + way.room.y * way.left, halfW: room.halfW + way.room.halfW * way.left, halfH: room.halfH + way.room.halfH * way.left } : room;

/** Words' own texts, one to each word (lib/chem/captions `captionWords`), each where it is on its way; as they are given, where they are not as many as the words. */
export function itemsOnWay(way: WordsWay, w: WordsStand, items: readonly TextItem[]): readonly TextItem[] {
  const begins = w.at.flatMap((_, i) => (beginsAt(w, i) ? [i] : []));
  if (begins.length !== items.length) return items;
  return items.map((t, k) => {
    const o = offNow(way, begins[k]);
    return { ...t, x: t.x + o.x, y: t.y + o.y };
  });
}

const sameStand = (a: WordsStand, b: WordsStand) =>
  a.text === b.text && a.over === b.over && a.lines === b.lines && a.at.length === b.at.length && a.at.every((p, i) => p.x === b.at[i].x && p.y === b.at[i].y && p.line === b.at[i].line) && a.room.halfW === b.room.halfW && a.room.halfH === b.room.halfH;

/** The way words that stand as `now` are on, drawn again at each frame while they are; null, there. `still`: kept or let go - no way begun. */
export function useWordsWay(now: WordsStand, still: boolean): WordsWay | null {
  const invalidate = useThree((st) => st.invalidate);
  const [was, setWas] = useState(now);
  const [way, setWay] = useState<WordsWay | null>(null);
  // (words by no arrow, typed at once where they stand: not set down here, only where they last stood)
  const last = useRef(now);
  useLayoutEffect(() => {
    last.current = now;
  });
  let on = way;
  if ((was.over != null || now.over != null) && !sameStand(was, now)) {
    on = still && !way ? null : wayOn(way, was.over != null ? was : last.current, now);
    setWas(now);
    setWay(on);
  }
  useEffect(() => {
    if (on) invalidate();
  }, [on, invalidate]);
  useFrame((_, dt) => {
    if (!way) return;
    const left = follow(way.left, 0, Math.min(dt, 1 / 20), TAU.quick);
    setWay(left < 0.005 ? null : { ...way, left });
  });
  return on;
}
