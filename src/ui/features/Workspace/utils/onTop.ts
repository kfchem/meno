type Pt = { x: number; y: number };

/**
 * The highest level of the page anything that takes the pointer lies on at
 * a point of it (utils/pageOrder), on each store's canvas: said by the
 * canvas (pageGl/PageLevels), asked by what finds an atom or a molecule in
 * 3D there by where it is, not by what is drawn - so that one lying under
 * something is not lit through it.
 */
const TOPS = new WeakMap<object, (p: Pt) => number>();

/** Takes `top` as what says it for `store`'s canvas; what takes it away again. */
export function sayTop(store: object, top: (p: Pt) => number): () => void {
  TOPS.set(store, top);
  return () => {
    if (TOPS.get(store) === top) TOPS.delete(store);
  };
}

/** The highest level anything lies on at `p`: -Infinity where nothing does, and on a page with everything on one level. */
export const topLevelAt = (store: object, p: Pt): number => TOPS.get(store)?.(p) ?? -Infinity;
