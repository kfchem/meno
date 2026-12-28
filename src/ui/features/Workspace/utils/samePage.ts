import type { WorkspaceDocument } from "../document";

/** Two states of a page, the same but for the ids given out (`nextId`, `nextArrowId`): a part made and taken away again leaves only those. */
export function samePage(a: WorkspaceDocument, b: WorkspaceDocument): boolean {
  const count = (key: string) => /^next[A-Z]\w*$|^nextId$/.test(key);
  return sameParts(a, b, count);
}

/** The same value, or the same all the way down - what is not there and what is undefined alike, a number to within its rounding. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  // (a list by its places, the first that differs ending it: asked at every frame of a drag, of every atom of a drawing)
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => same(x, (b as unknown[])[i]));
  return sameParts(a, b);
}

function sameParts(a: object, b: object, but: (key: string) => boolean = () => false): boolean {
  const [x, y] = [a, b] as Record<string, unknown>[];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => but(key) || same(x[key], y[key]));
}
