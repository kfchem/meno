import type { SavedData } from "./index";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A conformer set that says no frame, said to be shown at its first; anything else as it is. */
const said = (m: unknown): unknown => (isObject(m) && m.conformerSet === true && Array.isArray(m.frames) && m.frames.length && m.frame === undefined ? { ...m, frame: 0 } : m);

/**
 * Each set of conformers on a page or in a copy that says no frame, said to be shown at its first: until the form after this one that is
 * what saying none meant, whether the first was picked or stood there from the start. One that says none now shows its lowest (the
 * workspace's utils/firstTurn), and a page saved before opens as it was drawn. Nothing else of the data is touched or looked at.
 */
export function conformersShownAsSaved(data: SavedData): SavedData {
  return Array.isArray(data.molecules3d) ? { ...data, molecules3d: data.molecules3d.map(said) } : data;
}
