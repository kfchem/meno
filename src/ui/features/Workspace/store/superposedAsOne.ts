import type { StateCreator } from "zustand";
import type { EditorState, Molecule3D } from "./types";
import { firstTurnedBy, movesOf, noteSeen, placedOnFirst, superpositionsIn } from "../utils/superposition3d";
import { inDocument, shownAs } from "../utils/shownAs";

/**
 * Structures laid on each other stand and turn as one (docs/WORKSPACE.md, *Superposition*): where the first of a superposition stands, how
 * it is turned and which frame each shows say where every other stands and how that is turned. Every change of the store passes here, as
 * it does ./oneSelection, so that the others follow whatever is done to one, by whichever way: a drag, a turn by hand, a coast after it, a
 * step through conformers, an undo, a slide shown. One turned that is not the first turns the first, and so all of them.
 */

type Seen = Pick<EditorState, "molecules3d" | "turns3d" | "frames3d">;

const sameAt = (a: Molecule3D["at"], b: Molecule3D["at"]) => a.x === b.x && a.y === b.y && a.z === b.z;

/** What a change from `prev` to `next` brings with it for superposed structures: where they stand, and how they are turned; null, nothing. (`next` read by key: a change names only what it changes.) */
export function superposedAsOneOf(prev: Seen, next: Partial<Seen>): Partial<Seen> | null {
  const now: Seen = { molecules3d: next.molecules3d ?? prev.molecules3d, turns3d: next.turns3d ?? prev.turns3d, frames3d: next.frames3d ?? prev.frames3d };
  if (now.molecules3d === prev.molecules3d && now.turns3d === prev.turns3d && now.frames3d === prev.frames3d) return null;
  if (!now.molecules3d.some((m) => m.superposed)) return null;
  const were = new Map(prev.molecules3d.map((m) => [m.id, m]));
  const shown = new Map<number, Molecule3D>();
  const turns3d = { ...now.turns3d };
  let turned = false;
  for (const laid of superpositionsIn(now.molecules3d).values()) {
    const [first] = laid;
    const id = first.superposed!.id;
    const moves = movesOf(laid, now.frames3d);
    // (one of them turned that was one of them before, the first not: the first as that one has it)
    const wasIn = (m: Molecule3D) => were.get(m.id)?.superposed?.id === id;
    if (now.turns3d !== prev.turns3d && now.turns3d[first.id] === prev.turns3d[first.id] && wasIn(first)) {
      const by = laid.find((m) => m !== first && wasIn(m) && now.turns3d[m.id] !== prev.turns3d[m.id]);
      if (by) turns3d[first.id] = firstTurnedBy(moves, first.superposed!.n, by.superposed!.n, now.turns3d[by.id]);
    }
    const places = placedOnFirst(laid, now.frames3d, turns3d[first.id], moves);
    for (const m of laid) {
      const { at, turn } = places.get(m.id)!;
      // (the very molecule shown before, where nothing of it has changed: an edit elsewhere on the page draws none of them again)
      const had3d = were.get(m.id);
      const same = had3d && inDocument(had3d) === inDocument(m) && had3d.atoms === m.atoms && had3d.frames === m.frames && had3d.look === m.look && sameAt(had3d.at, at);
      const seen = sameAt(m.at, at) ? m : same ? had3d : shownAs(m, { ...m, at });
      noteSeen(seen, at, moves.get(m.superposed!.n)!);
      if (seen !== m) shown.set(m.id, seen);
      const had = turns3d[m.id];
      if (m !== first && !(had && had.every((v, k) => v === turn[k]))) turns3d[m.id] = turn;
      if (turns3d[m.id] !== now.turns3d[m.id]) turned = true;
    }
  }
  if (!shown.size && !turned) return null;
  const molecules3d = now.molecules3d.map((m) => shown.get(m.id) ?? m);
  const same = molecules3d.length === prev.molecules3d.length && molecules3d.every((m, i) => m === prev.molecules3d[i]);
  return {
    ...(shown.size ? { molecules3d: same ? prev.molecules3d : molecules3d } : {}),
    ...(turned ? { turns3d } : {}),
  };
}

/** The store's maker, every change made to the store - by its actions, or set from outside (`setState`) - keeping superposed structures as one. */
export function superposedAsOne(make: StateCreator<EditorState>): StateCreator<EditorState> {
  return (set, get, api) => {
    const setAsOne = (partial: unknown, replace?: boolean) => {
      const prev = get();
      const next = (typeof partial === "function" ? partial(prev) : partial) as Partial<EditorState>;
      if (next === prev || next == null) return;
      const as = superposedAsOneOf(prev, next);
      (set as (p: unknown, r?: boolean) => void)(as ? { ...next, ...as } : next, replace);
    };
    api.setState = setAsOne as typeof set;
    return make(setAsOne as typeof set, get, api);
  };
}
