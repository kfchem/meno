/**
 * Ring numbers of lines of SMILES that are put together from parts: while it is made, each ring has a number of its own, "%(131)", so that no part
 * can close another's ring; the finished line has the lowest that is free, as SMILES has no more than two digits for one.
 */
const RING = /\[[^\]]*\]|%\((\d+)\)|%(\d\d)|\d/g;

function numbered(line: string, take: (open: ReadonlyMap<string, string>) => string): string {
  const open = new Map<string, string>();
  return line.replace(RING, (token, long?: string, two?: string) => {
    if (token[0] === "[") return token;
    const key = long === undefined ? String(+(two ?? token)) : `(${long})`;
    const own = open.get(key) ?? take(open);
    if (!open.delete(key)) open.set(key, own);
    return own;
  });
}

let last = 0;
/** A number no other ring has. */
export const ownRing = (): string => `%(${++last})`;
/** A whole part, every ring of it with a number of its own. */
export const ownRings = (line: string): string => numbered(line, ownRing);
/** The finished line. */
export const closedRings = (line: string): string => numbered(line, (open) => {
  const taken = new Set(open.values());
  let n = 1;
  while (taken.has(ringText(n))) n++;
  return ringText(n);
});
const ringText = (n: number) => (n < 10 ? String(n) : `%${n}`);
