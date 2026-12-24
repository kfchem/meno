/**
 * What Meno says of a conversation's frame, said to one that has none - a
 * conversation of the whole page (docs/CONVERSATIONS.md, *A turn*). The
 * tools' words and refusals are written once, for a frame; its model is
 * never told that it works inside one: it would keep clear of edges that
 * are not there, or ask the person to make a frame larger.
 */
import type { Scope } from "./scope";
import { NO_ROOM } from "./change";

/** A sentence that says only what a frame keeps a conversation from: of the whole page nothing lies outside, and there is no card on it. */
const ONLY_A_FRAMES = /(^| )(?:Never out of the frame|Refused, nothing changed, where [^.]* outside the frame)[^.]*\.(?= |$)/g;

/** What a tool does, as a model that sees the whole page is told it. A molecule's own frames, in 3D, are said as they are. */
export const doesOverPage = (does: string): string =>
  does
    .replace(ONLY_A_FRAMES, "")
    .replace(/\b(?:in|inside) the frame\b(?! shown)/g, "on the page")
    .replace(/\bthe frame is crowded\b/g, "the page is crowded");

/** Said where a thing is not on the page, or finds no room there: as a frame's conversation is told, and as one of the whole page is. */
const REFUSALS: readonly (readonly [string, string])[] = [
  [NO_ROOM, "There is no room for it below what lies on the page: nothing was put down. Put down something smaller, or ask the person to put it down."],
  ["Not in the frame: ", "Not on the page: "],
];

/** Why a call was refused, as a conversation of `scope` is told it. Only Meno's own sentences are said otherwise: a name of the page's in them stays as it is. */
export const refusalOver = (scope: Scope, why: string): string => ("page" in scope ? REFUSALS.reduce((w, [frame, page]) => w.split(frame).join(page), why) : why);
