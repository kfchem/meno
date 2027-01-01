/** A group's letter, by its place: A, B ... Z, AA. */

/** A group's letter, by its place among a set's: a to z, then aa, ab... - as a compound's in a conformer set is written. */
export function groupLetter(i: number): string {
  const a = "abcdefghijklmnopqrstuvwxyz";
  return i < 26 ? a[i] : groupLetter(Math.floor(i / 26) - 1) + a[i % 26];
}
