/**
 * An ion by its name alone, and the endings that take a hydron or a hydride from the parent (P-72.2.2.1, P-73.2.2.1).
 * The words are rows of `table/ions.ts`.
 */
import type { Piece } from "./build";
import type { Ending } from "./grammar";
import * as say from "./refusals";

type Read<T> = T | { stopped: { said: string; at: number; to: number } };

/** What is no compound's name may be an ion's: a cation, an anion, or a zwitterion, whose name ends as that of an anion (P-74.2.2). */
export function orIon<T extends object>(compound: Read<T>, charge: (read: T) => boolean, as: (role: "cation" | "anion") => Read<T>): Read<T> {
  if (!("stopped" in compound)) {
    // (an acid's ester with one charge in its groups and a place left: the acid's own charge is what "-ate" says, P-65.6.3.3.2, and no hydrogen was named)
    if (!charge(compound)) return compound;
    const anion = as("anion");
    return "stopped" in anion ? compound : anion;
  }
  let far = compound;
  for (const role of ["cation", "anion"] as const) {
    const ion = as(role);
    if (!("stopped" in ion)) return ion;
    if (ion.stopped.at > far.stopped.at) far = ion;
  }
  return far;
}

/** The parent with a hydron gone ("ide") or a hydride ("ylium") at the places named, or at its one place. */
export function recharged(p: Piece, { row, n, locants }: Ending, stop: (said: string) => never, on: string): Piece[] {
  const charge = row.value === -1 ? -1 : 1;
  const room = p.open.filter((a) => p.atoms[a].h > 0 && !p.atoms[a].charge);
  const at = locants ? locants.map((l) => p.places.get(l) ?? stop(say.noPlace(l, on))) : n === 1 && (room.length === 1 || p.even) ? [room[0]] : [];
  if (!at.length || new Set(at).size < at.length || at.some((a) => !room.includes(a))) return stop(say.nowhere(row.word, on));
  const next = { ...p, atoms: p.atoms.map((a, i) => (at.includes(i) ? { ...a, charge, h: a.h - 1 } : { ...a })) };
  return [{ ...next, open: p.open.filter((a) => next.atoms[a].h > 0) }];
}
