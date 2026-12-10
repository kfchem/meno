import type { SavedData } from "./index";

/**
 * Saved electron-pushing arrows as relations: each arrow of the page (`pushes`: an id, its two ends - `from` and `to`, each an atom, a
 * bond or a gap - and what the chemist chose of it, `half`, `bend`, `noPair` and `fromPair`, and its colour) held as a relation of the
 * kind `electrons`, its ends in order, what the chemist chose under `shape` (`relations`). Nothing is read into what each holds - an
 * end, a bend - but moved as it is: what does not read is left out as the page opens, as it was before.
 */
export function electronsAsRelations(data: SavedData): SavedData {
  const { pushes, ...rest } = data;
  if (!Array.isArray(pushes)) return rest;
  const relations = pushes.map((p: unknown) => {
    if (typeof p !== "object" || p === null || Array.isArray(p)) return p;
    const { id, from, to, half, bend, noPair, fromPair, color } = p as Record<string, unknown>;
    const shape = {
      ...(half !== undefined ? { half } : {}),
      ...(bend !== undefined ? { bend } : {}),
      ...(noPair !== undefined ? { noPair } : {}),
      ...(fromPair !== undefined ? { fromPair } : {}),
    };
    return {
      id,
      kind: "electrons",
      ends: [from, to],
      ...(Object.keys(shape).length ? { shape } : {}),
      ...(color !== undefined ? { color } : {}),
    };
  });
  return relations.length ? { ...rest, relations } : rest;
}
