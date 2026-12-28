/**
 * Which of the page's levels a thing lies on (docs/EDITOR-2D.md, *Front and
 * back*): a whole number, a higher one over a lower one; none, 0, where
 * the page has everything until something is brought to the front or sent
 * to the back.
 */
export type Levelled = { level?: number };

/** The furthest a level read from a file may be from 0. */
export const LEVEL_MOST = 100_000;

/** A thing's level: 0 where it has none, or none that reads. */
export function levelOf(x: { level?: unknown } | null | undefined): number {
  const l = x?.level;
  return typeof l === "number" && Number.isInteger(l) && Math.abs(l) <= LEVEL_MOST ? l : 0;
}

/** `x` on level `level`: the same object where it is there already, and with no `level` said on 0. */
export function onLevel<T extends Levelled>(x: T, level: number): T {
  if (levelOf(x) === level && (level !== 0 || x.level === undefined)) return x;
  if (level !== 0) return { ...x, level };
  const { level: _was, ...rest } = x;
  return rest as T;
}

/** What a file's item `raw` says of its level, to be read with it: `{ level }`, or nothing where it is 0 or does not read. */
export function levelRead(raw: unknown): Levelled {
  const level = typeof raw === "object" && raw !== null ? levelOf(raw as { level?: unknown }) : 0;
  return level ? { level } : {};
}

/** The highest level any of `xs` lies on: 0 where there are none. */
export const highestLevel = (xs: readonly { level?: unknown }[]): number => xs.reduce((top, x) => Math.max(top, levelOf(x)), xs.length ? -Infinity : 0);
