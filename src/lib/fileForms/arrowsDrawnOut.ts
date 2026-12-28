import type { SavedData } from "./index";

/**
 * A page or a copy with words over or under a reaction arrow, marked as one whose arrows are to be made as long as they were drawn
 * (`arrowsDrawnOut`): until the form after this one an arrow was saved as long as it was made and drawn out for its words, so that one with
 * long words lay longer on the page than its file says. From then on an arrow is drawn as long as it is made, and its words are laid in lines.
 *
 * How long the words drew it is measured by the style they are set in, by the page that opens it (the workspace's utils/arrowsOpened): this
 * folder imports nothing. The mark is for that reading alone, and nothing saves it. Nothing else of the data is touched or looked at.
 */
export function arrowsDrawnOut(data: SavedData): SavedData {
  const worded = Array.isArray(data.captions) && data.captions.some((c) => (c as { arrow?: unknown } | null)?.arrow != null);
  return worded ? { ...data, arrowsDrawnOut: true } : data;
}
