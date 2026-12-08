import type { EditorStore } from "../store";

/**
 * Tells once, as soon as none of the molecules `ids` is still being searched
 * for more conformers (`growing3d`): an undo that took them away, an edit of
 * them, or the search settling. The page's sign of the search goes then, not
 * when the round in hand ends. Returns how to stop listening.
 */
export function onSearchEnded(store: EditorStore, ids: readonly number[], ended: () => void): () => void {
  let done = false;
  const check = () => {
    if (done || ids.some((id) => store.getState().growing3d[id])) return;
    done = true;
    unsubscribe();
    ended();
  };
  const unsubscribe = store.subscribe(check);
  return unsubscribe;
}
