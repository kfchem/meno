import { useEditor } from "../store";
import { shrunkAbout, strengthOf } from "../utils/appear";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";

/** How what goes with a structure is drawn while that is on its way: its size, where a group of it about `middle` then lies, and its strength. */
export type Way = ReturnType<typeof shrunkAbout>;

/** How what goes with the structure of `atom` is drawn, about its own `middle`: as large and as strong as that is, in the same frame (utils/appear `shrunkAbout`). None where it is there whole. */
export function wayOf({ growing, faded, held }: DrawnLayout, atom: number, middle: { x: number; y: number }): Way | null {
  const k = growing?.get(atom);
  if (k == null && !held?.has(atom)) return null;
  return { ...shrunkAbout(middle, k ?? 1, !!faded?.has(atom)), strength: strengthOf(atom, growing, held) };
}

/** How each thing on the page that came in one step with a structure is drawn (store `brought`), by its key: none where it is there whole. */
export function useWayWith(): (thing: string, middle: { x: number; y: number }) => Way | null {
  const brought = useEditor((s) => s.brought);
  const drawn = useDrawnLayout();
  return (thing, middle) => {
    const atom = drawn.growing || drawn.held?.size ? brought.get(thing) : undefined;
    return atom == null ? null : wayOf(drawn, atom, middle);
  };
}
