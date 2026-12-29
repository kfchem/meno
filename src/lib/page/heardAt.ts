/**
 * The node an event began on. An event out of a root of an element's own is told, to whoever listens outside that root, as begun on the
 * element; the node itself is first on its path. (An open root: a closed one keeps its nodes from the path.)
 */
export const heardAt = (e: Pick<Event, "target"> & Partial<Pick<Event, "composedPath">>): EventTarget | null => e.composedPath?.()[0] ?? e.target;
