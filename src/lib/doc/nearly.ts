/**
 * What of a file a thing on the page was read from is drawn as something near it, kept on the thing (docs/PLUGINS.md, *A reader that
 * gives a drawing*): an atom, a bond, words, an arrow, a shape, a relation or handwriting. Said by its mark while the thing is as it was
 * read (the page's utils/nearlyRead). Pure.
 */

/**
 * The file, what it is there, how many, what it is drawn as; how many atoms and bonds of its structure have it (`of`); and what the
 * thing was as it was read (`was`) - said while each is still that.
 */
export type NearlyRead = { from: string; what: string; count?: number; as?: string; of?: number; was: string };

/** How many entries a thing keeps. */
const ENTRIES_MOST = 200;

const isText = (v: unknown, most: number): v is string => typeof v === "string" && v.length > 0 && v.length <= most;
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/** What a copy or a workspace's file says of it on a thing, as far as it reads. */
export function nearlyKept(v: unknown): { nearly?: NearlyRead[] } {
  if (!Array.isArray(v)) return {};
  const nearly = v.slice(0, ENTRIES_MOST).flatMap((x): NearlyRead[] => {
    const n = x as Partial<Record<keyof NearlyRead, unknown>> | null;
    if (!n || !isText(n.from, 260) || !isText(n.what, 240) || typeof n.was !== "string" || n.was.length > 4000) return [];
    return [{ from: n.from, what: n.what, ...(isCount(n.count) ? { count: n.count } : {}), ...(isText(n.as, 240) ? { as: n.as } : {}), ...(isCount(n.of) ? { of: n.of } : {}), was: n.was }];
  });
  return nearly.length ? { nearly } : {};
}

/** `x` with nothing said of it. */
export function nearlyOff<T extends { nearly?: NearlyRead[] }>(x: T): T {
  if (!x.nearly) return x;
  const { nearly: _said, ...rest } = x;
  return rest as T;
}
