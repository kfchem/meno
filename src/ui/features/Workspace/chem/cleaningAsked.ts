/**
 * Clean-up, the laying out of what is read from text and the making of 3D, as the page asks them: by the names they have where they are done
 * (./cleanUp, ./fromSmiles, ./make3d ...), through their door (../parts/cleaning). In the same turn where the part is there, as it always is
 * in the app; else as it comes - and where it could not be fetched, refused in those words (../parts/asked `askedOf`).
 */
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { askedOf, waits } from "../parts/asked";
import { part, toCome, type Doors } from "../parts/registry";
import type { Model } from "../store/types";
import type { CleanUpAsked } from "./cleanUpSaid";
import { watchStructures, type CleanUpPage } from "./meanwhile";
import type { Arrived, Opens } from "./openSaid";
import { piecesAsked } from "./piecesAsked";

type Cleaning = Doors["cleaning"];

/** The door itself, for work that asks it for several things in turn: `part("cleaning") ??` before it spares the wait where it is there. */
export const cleaningThere = (): Promise<Cleaning> => askedOf("cleaning", async (door) => door);

/**
 * What changes structures on the page, asked before the part has come: done once it is there of those still as they were asked about, and
 * let go of, with nothing said, where every one was edited, undone or taken away meanwhile, or it was stopped - as a Clean-up under way
 * is (./meanwhile). `atoms`: those of the structures it is asked about.
 */
async function onceCome<T>(store: CleanUpPage, atoms: readonly (readonly number[])[], stop: AbortSignal | undefined, act: (door: Cleaning, standing: readonly number[] | null) => Promise<T>): Promise<T | undefined> {
  // (nothing there to lay out: the part is not fetched for it)
  if (!atoms.length) return undefined;
  const watched = watchStructures(store, atoms, stop);
  let over = () => {};
  const letGo = new Promise<null>((go) => {
    over = waits(store, () => go(null));
    if (watched.signal.aborted) go(null);
    else watched.signal.addEventListener("abort", () => go(null), { once: true });
  });
  try {
    const door = await Promise.race([cleaningThere(), letGo]);
    over();
    if (!door) return undefined;
    const standing = atoms.filter((_, k) => watched.stands(k));
    if (!standing.length) return undefined;
    return await act(door, standing.length < atoms.length ? standing.flat() : null);
  } finally {
    over();
    watched.end();
  }
}

/** Clean-up (./cleanUp `cleanUp`). */
export function cleanUp(store: CleanUpPage, around: number | Iterable<number> | null = null, options: CleanUpOptions = CLEAN_UP_DEFAULTS, asked: CleanUpAsked = {}): Promise<void> {
  if (!toCome("cleaning")) return askedOf("cleaning", (door) => door.cleanUp(store, around, options, asked));
  const about = around == null || typeof around === "number" ? around : [...around];
  const { model } = store.getState();
  const pieces = piecesAsked(model, about, true).map((p) => p.atoms.map((a) => a.id));
  const had = new Set(model.atoms.map((a) => a.id));
  return onceCome(store, pieces, asked.stop, (door, standing) => {
    // (the whole page, asked of what was on it then: what was drawn since is none of it)
    const more = about === null && store.getState().model.atoms.some((a) => !had.has(a.id));
    return door.cleanUp(store, standing ?? (more ? pieces.flat() : about), options, asked);
  });
}

/** Rings of structures laid out flat, the rest of each as drawn (../projections/flatBeside `drawnFlatOn`). */
export function drawnFlatOn(store: CleanUpPage, rings: readonly (readonly number[])[], stop?: AbortSignal): Promise<string | null> {
  if (!toCome("cleaning")) return askedOf("cleaning", (door) => door.drawnFlatOn(store, rings, stop));
  const pieces = piecesAsked(store.getState().model, rings.flat(), true).map((p) => p.atoms.map((a) => a.id));
  return onceCome(store, pieces, stop, (door, standing) => {
    const still = standing && new Set(standing);
    return door.drawnFlatOn(store, still ? rings.filter((ring) => ring.every((a) => still.has(a))) : rings, stop);
  }).then((said) => said ?? null);
}

/** A SMILES, a MOL block and a name laid out (./fromSmiles, ./namedArriving), and a SMILES as a block for a plugin. */
export const smilesArriving = (...asked: Parameters<Cleaning["smilesArriving"]>): Promise<Arrived> => askedOf("cleaning", (door) => door.smilesArriving(...asked));
export const molblockArriving = (...asked: Parameters<Cleaning["molblockArriving"]>): Promise<Arrived> => askedOf("cleaning", (door) => door.molblockArriving(...asked));
export const namedArriving = (label: string, style: DrawingStyle, signal?: AbortSignal): Promise<Model> => askedOf("cleaning", (door) => door.namedArriving(label, style, signal));
export const smilesBlock = (text: string): Promise<string | null> => askedOf("cleaning", (door) => door.smilesBlock(text));

/** What a structure put down leaves open, worked out as it is asked (./fromSmiles `opensAt`, `opensDrawn`). */
export const opensAt = (...of: Parameters<Cleaning["opensAt"]>): Opens => part("cleaning")?.opensAt(...of) ?? ((signal) => askedOf("cleaning", (door) => door.opensAt(...of)(signal)));
export const opensDrawn = (...of: Parameters<Cleaning["opensDrawn"]>): Opens => part("cleaning")?.opensDrawn(...of) ?? ((signal) => askedOf("cleaning", (door) => door.opensDrawn(...of)(signal)));
