import type { SavedData } from "./index";

/**
 * Saved atom numbers as kinds: a drawn atom says which kind of number it shows (`numberShown`: `order`, `map` or `locant`) - the
 * drawing showed its map numbers wherever it had them, so an atom with a map number (`map`) shows that kind. A map number is a plain
 * number: what an atom showed in its place where that was a locant (`mapText`: 4a, 1'), and the same on its molecules in 3D
 * (`mapTexts`) and on a renumbered map (`atomMap.texts` of an arrow, `map.texts` of a map between structures), are a kind of their own,
 * worked out again where they are shown, and leave. Nothing else is read into: what does not read is left as it is, as before.
 */
export function numbersAsKinds(data: SavedData): SavedData {
  const out: Record<string, unknown> = { ...data };
  if (Array.isArray(data.atoms)) out.atoms = data.atoms.map(atomAsKinds);
  if (Array.isArray(data.molecules3d)) out.molecules3d = data.molecules3d.map((m) => without(m, "mapTexts"));
  if (Array.isArray(data.arrows)) out.arrows = data.arrows.map((a) => (isObject(a) && isObject(a.atomMap) ? { ...a, atomMap: without(a.atomMap, "texts") } : a));
  if (Array.isArray(data.structureMaps)) out.structureMaps = data.structureMaps.map((m) => (isObject(m) && isObject(m.map) ? { ...m, map: without(m.map, "texts") } : m));
  return out;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** `v` without `key`, where it is an object that has it; else as it is. */
function without(v: unknown, key: string): unknown {
  if (!isObject(v) || !(key in v)) return v;
  const { [key]: _gone, ...rest } = v;
  return rest;
}

/** A drawn atom as kinds: its map number shown, where it has one; what it showed in its place, gone. */
function atomAsKinds(a: unknown): unknown {
  if (!isObject(a)) return a;
  const rest = without(a, "mapText") as Record<string, unknown>;
  return typeof a.map === "number" && a.map > 0 ? { ...rest, numberShown: "map" } : rest;
}
