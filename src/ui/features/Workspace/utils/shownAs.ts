/**
 * The document's own molecule in 3D that one the store shows was made of. What the store shows can be the document's molecule with
 * something of the view's put in - the look a talk switched it to, what a search going on has found, where a structure laid on another
 * stands (./superposition3d) -, a new object each time; what is known of a molecule by the molecule itself is known of the document's.
 */
const sources = new WeakMap<object, object>();

/** The document's molecule `m` was made of; itself, where it is the document's. */
export const inDocument = <M extends object>(m: M): M => (sources.get(m) as M | undefined) ?? m;

/** `shown`, said to be the molecule `m` as the store shows it. */
export function shownAs<M extends object>(m: M, shown: M): M {
  if (shown !== m) sources.set(shown, inDocument(m));
  return shown;
}
