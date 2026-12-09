import type { SavedData } from "./index";

/**
 * A workspace's first form to its second: the second keeps each set's members; the first kept none. Nothing is changed: a set saved
 * with no members has them found from its frame as the page opens, once its drawing is laid - which takes the drawing, not this data.
 */
export function setsFoundFromFrames(data: SavedData): SavedData {
  return data;
}
