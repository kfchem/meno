/**
 * What the structures an edit touched state, kept on their atoms and bonds with the edit (./watch): worked out at once, in the edit's own
 * step - or, for an edit made ready before it is put on the page (store `relayoutAhead`), in steps, so that nothing of it is left to do then.
 */
import { gapsLetGo } from "../chem/crossings";
import type { Model } from "../store/types";
import { atOnce, type Steps } from "../utils/inTurns";
import { changedCentres, partsTouched, structuresHolding, touchedAtoms } from "./changes";
import { keptFrom, withKept } from "./kept";
import { readAgainAs, readingAhead, readingOf } from "./readings";

/** Each drawing made so that what it states is kept on it already, with the drawing the edit was made from. */
const keptFor = new WeakMap<Model, Model>();

/** The documents somebody keeps this in (./watch): in any other, an edit made ready keeps nothing either. */
const watched = new WeakSet<object>();
export const tellWatched = (doc: object, on: boolean): void => void (on ? watched.add(doc) : watched.delete(doc));
export const isWatched = (doc: object): boolean => watched.has(doc);

/** Whether `after`, as an edit from `before` made it, keeps what it states already (`keepingAhead`). */
export const isKept = (before: Model, after: Model): boolean => keptFor.get(after) === before;

/** `after` with what the structures an edit from `before` touched state kept on them, and no other changed: the same model where they keep it already. */
export function keptAfter(before: Model, after: Model): Model {
  const touched = touchedAtoms(before, after);
  return touched.size ? atOnce(keeping(before, after, structuresHolding(after, touched))) : after;
}

function* keeping(before: Model, after: Model, now: Model): Steps<Model> {
  const ids = new Set(now.atoms.map((a) => a.id));
  const kept = keptFrom(now, readingOf(now));
  yield;
  // (and where the step changed the configuration at a crossing, the gap Clean-up laid there from it goes with it: chem/crossings `gapsLetGo`)
  const changed = now.bonds.some((b) => b.behindLaid) ? changedCentres(before, after) : new Set<number>();
  yield;
  const out = gapsLetGo(withKept(after, ids, kept), changed, before);
  yield;
  if (out !== after) readAgainAs(now, { atoms: out.atoms.filter((a) => ids.has(a.id)), bonds: out.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });
  return out;
}

/** `keptAfter` in steps: each structure read as it is, and as it was, for what is said of the edit once it is on the page. */
export function* keepingAhead(before: Model, after: Model): Steps<Model> {
  const parts = partsTouched(before, after);
  if (!parts) return after;
  yield;
  yield* readingAhead(parts.now);
  yield* readingAhead(parts.was);
  return yield* keeping(before, after, parts.now);
}

/** `after`, an edit from `before`, said to keep what it states: `isKept`. */
export const tellKept = (before: Model, after: Model): void => void keptFor.set(after, before);
