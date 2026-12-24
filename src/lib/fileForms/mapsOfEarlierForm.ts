import type { SavedData } from "./index";

/**
 * A page or a copy with a mapped reaction arrow, marked as one whose arrows' maps are to be gone through as it opens (`mapsOfEarlierForm`):
 * until the form after this one a pasted arrow was saved with the map of the reaction it was copied from, on that one's atoms. From then on
 * each arrow's map is of its own structures, or says that its drawing has changed.
 *
 * Which map is whose is read from the drawing, by the page that opens it (the workspace's chem/mapsOpened): this folder imports nothing.
 * The mark is for that reading alone, and nothing saves it. Nothing else of the data is touched or looked at.
 */
export function mapsOfEarlierForm(data: SavedData): SavedData {
  const mapped = Array.isArray(data.arrows) && data.arrows.some((a) => (a as { atomMap?: unknown } | null)?.atomMap != null);
  return mapped ? { ...data, mapsOfEarlierForm: true } : data;
}
