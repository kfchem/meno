/**
 * The numbers of a PDB file's atoms, in five columns, and of its residues,
 * in four, past what figures alone can say there: 99,999 and 9,999. The
 * format itself has none (Introduction, *Field Formats*, Integer); files of
 * more go on in one of two ways, and both are read:
 *
 * - with a letter first, and in base 36 from there: A000 is the residue
 *   after 9999, and so on to ZZZZ, then from a000 to zzzz. Such a number
 *   says by itself what it is. Written so.
 * - in base 16: 2710 is the residue after 9999, and 186a0 the atom after
 *   99999. One with figures alone reads as a smaller number too: which it
 *   is, the numbers before it tell (`numbersInOrder`).
 */

/** An Integer field's own form: figures, with a sign or none. */
const figures = (t: string): number | undefined => (/^[-+]?\d+$/.test(t) ? Number.parseInt(t, 10) : undefined);
/** How many numbers of `n` columns begin with one of the 26 letters of a case. */
const ofOneCase = (n: number) => 26 * 36 ** (n - 1);
/** The most a field of `n` columns says in figures. */
export const mostInFigures = (n: number) => 10 ** n - 1;

/** A number of base 36 in `n` columns, a letter first, all its letters of one case. */
function lettered(t: string, n: number): number | undefined {
  if (t.length !== n || !/^([A-Z][A-Z\d]*|[a-z][a-z\d]*)$/.test(t)) return undefined;
  const v = Number.parseInt(t, 36) - 10 * 36 ** (n - 1) + 10 ** n;
  return /^[a-z]/.test(t) ? v + ofOneCase(n) : v;
}
/** A number of base 16 in all of `n` columns, where it is past what figures say: another way to write a number that they do say is no such number. */
export function hexadecimal(t: string, n: number): number | undefined {
  const v = t.length === n && /^([\dA-F]+|[\da-f]+)$/.test(t) ? Number.parseInt(t, 16) : 0;
  return v > mostInFigures(n) ? v : undefined;
}
/** Whether a text is a number in base 16 and in nothing else: a figure first, and a letter in it. */
const surelyHexadecimal = (t: string) => /^\d.*[a-f]/i.test(t);

/** A number of a field of `n` columns by itself, no others before it: undefined where it is none. */
export const numberAlone = (t: string, n: number): number | undefined => figures(t) ?? lettered(t, n) ?? hexadecimal(t, n);

/** The numbers of one field of `n` columns as they come, line after line; and whether any was in base 16. */
export type NumbersInOrder = { next: (t: string, group?: string) => number | undefined; inHex: () => boolean };

/**
 * Reads the numbers of one field in the order its file has them, from the
 * first of a model. One that may be in base 16 is so where it follows the
 * last number figures say, or others in base 16: as long as they do not go
 * back - or, in another chain (`group`), where it is the next.
 */
export function numbersInOrder(n: number): NumbersInOrder {
  let [last, its, hex, any] = [Number.NaN, "", false, false];
  return {
    next(t, group = "") {
      const v = hexadecimal(t, n);
      const same = group === its;
      const follows = v !== undefined && (v === last + 1 || (hex && (same ? v >= last : v === last)));
      hex = v !== undefined && (surelyHexadecimal(t) || (follows && (hex || same)));
      any ||= hex;
      const read = hex ? v : numberAlone(t, n);
      if (read !== undefined) [last, its] = [read, group];
      return read;
    },
    inHex: () => any,
  };
}

/** A number as a field of `n` columns says it, past what figures do with a letter first; null where it is more than those say, or below nothing by more than fits. */
export function numberIn(v: number, n: number): string | null {
  const plain = String(v);
  if (plain.length <= n) return plain;
  const past = v - 10 ** n;
  if (past < 0 || past >= 2 * ofOneCase(n)) return null;
  const upper = past < ofOneCase(n);
  const t = ((past % ofOneCase(n)) + 10 * 36 ** (n - 1)).toString(36);
  return upper ? t.toUpperCase() : t;
}
