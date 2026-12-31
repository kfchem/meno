/**
 * The handles of what is selected, in sets that come, stand and go as one (components/Shapes2D): selected more, what stood keeps its
 * strength and only the handles that are new come; selected less, only those no longer wanted go. Pure.
 */
export type GripSet = {
  key: number;
  /** Whose handles, by name. */
  names: readonly string[];
  /** Whether they come, or stand; else they go. */
  on: boolean;
  /** The set it was parted from: it goes from as strong as that was. */
  from?: number;
};

/** The sets for the handles `names`, from those before: itself, where nothing changes. `next`: a key no set has had. */
export function gripSets(was: readonly GripSet[], names: readonly string[], next: () => number): readonly GripSet[] {
  const now = new Set(names);
  const held = new Set<string>();
  const out: GripSet[] = [];
  for (const g of was) {
    const stay = g.names.filter((n) => now.has(n));
    for (const n of stay) held.add(n);
    if (stay.length && stay.length < g.names.length) out.push({ ...g, names: stay, on: true }, { key: next(), names: g.names.filter((n) => !now.has(n)), on: false, from: g.key });
    else out.push(g.on === stay.length > 0 ? g : { ...g, on: !g.on });
  }
  const fresh = names.filter((n) => !held.has(n));
  if (fresh.length) out.push({ key: next(), names: fresh, on: true });
  return out.length === was.length && out.every((g, i) => g === was[i]) ? was : out;
}
