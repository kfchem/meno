import type { SavedData } from "./index";

type Found = Record<string, unknown>;
const isObject = (v: unknown): v is Found => typeof v === "object" && v !== null && !Array.isArray(v);

/** A conformer set of more than one frame, marked to be asked of; anything else as it is. */
const asked = (m: unknown): unknown => (isObject(m) && m.conformerSet === true && Array.isArray(m.frames) && m.frames.length && m.mayHoldCopies === undefined ? { ...m, mayHoldCopies: "ask" } : m);
/**
 * A molecule whose frames stand for several forms each, that count said to be its conformer search's own (`countsFrom`) where it is: until
 * the form after this one nothing said whose it was, and only a mirror image counted in, which leaves the atoms it swaps (`mirrors`), made one of 2.
 */
const counted = (m: unknown): unknown => {
  if (!isObject(m) || m.countsFrom !== undefined || !Array.isArray(m.degeneracies)) return m;
  const mirrors = Array.isArray(m.mirrors) ? m.mirrors : [];
  return m.degeneracies.some((d, i) => typeof d === "number" && (d > 2 || (d > 1 && !mirrors[i]))) ? { ...m, countsFrom: "search" } : m;
};
const askedAll = (ms: unknown): unknown => (Array.isArray(ms) ? ms.map((m) => counted(asked(m))) : ms);
/** `o` with what `change` makes of each of its `keys` that it has. */
const withKeys = (o: Found, keys: readonly string[], change: (v: unknown) => unknown): Found => ({ ...o, ...Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, change(o[k])])) });
const eachOf = (change: (o: Found) => Found) => (v: unknown) => (Array.isArray(v) ? v.map((o) => (isObject(o) ? change(o) : o)) : v);

/** What a run kept gave: its molecules, those it set aside, and what each later exit gave. */
const results = (r: unknown): unknown => {
  if (!isObject(r)) return r;
  const more = (m: unknown) => (isObject(m) ? Object.fromEntries(Object.entries(m).map(([exit, held]) => [exit, isObject(held) ? withKeys(held, ["molecules"], askedAll) : held])) : m);
  return withKeys(withKeys(r, ["molecules", "rest"], askedAll), ["more"], more);
};

/**
 * Each set of conformers of a page or a copy marked as one to be asked whether copies of one conformer are in it (`mayHoldCopies`: "ask"):
 * until the form after this one nothing said so, and a set's shares were shown with its copies weighed each apart. The page that opens it
 * measures it (the workspace's workflow/copiesWatch) and shows its shares where there are none. Its molecules in 3D, those a set holds off
 * the page, and those the runs kept of each step gave. With it the page measures each conformer's own symmetry, which its share counts by, but
 * where its count is a search's own (`counted`). Nothing else of the data is touched or looked at.
 */
export function conformersAsked(data: SavedData): SavedData {
  const runs = eachOf((run) => withKeys(run, ["results"], results));
  const marked = withKeys(data, ["molecules3d"], askedAll);
  const held = withKeys(marked, ["sets"], eachOf((s) => withKeys(s, ["collection"], askedAll)));
  return withKeys(held, ["steps"], eachOf((s) => withKeys(s, ["runs"], runs)));
}
