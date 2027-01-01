/**
 * A number for how a structure's atoms are bound, the same for any two that are one compound: what tells most of two readings apart
 * without an identity of either.
 */
import type { IdentityInput } from "../identity";

/** What is bound as it is drawn: of a metal, and of a hydrogen drawn as an atom, identity compares another drawing than the one given. */
const AS_DRAWN = /^(?:C|N|O|F|Cl|Br|I|S|Se|P|B|Si)$/;
const mixed = (x: number): number => {
  const y = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  return Math.imul(y ^ (y >>> 12), 0x297a2d39) ^ (y >>> 15);
};

/**
 * By each atom's element and hydrogens and those of the atoms about it, step by step outwards. Two such numbers that differ are two
 * compounds (`mayBeOne`); two that are the same may be either. Bonds' orders and charges, which one compound can be drawn with in several ways,
 * are not in it, nor is how anything stands. 0, which says nothing, where the structure holds another atom than those
 * bound as they are drawn.
 */
export function skeletonOf({ atoms, bonds }: Pick<IdentityInput, "atoms" | "bonds">): number {
  if (!atoms.every((a) => AS_DRAWN.test(a.el))) return 0;
  let now = atoms.map((a) => mixed(a.el.charCodeAt(0) * 4096 + (a.el.charCodeAt(1) || 0) * 16 + (a.hs ?? 0) + (a.isotope ?? 0) * 7919));
  for (let step = Math.min(atoms.length, 24); step > 0; step--) {
    const about = atoms.map(() => 0);
    for (const { a, b } of bonds) {
      about[a] = (about[a] + mixed(now[b])) | 0;
      about[b] = (about[b] + mixed(now[a])) | 0;
    }
    now = now.map((x, i) => mixed((Math.imul(x, 31) + about[i]) | 0));
  }
  return now.reduce((sum, x) => (sum + mixed(x)) | 0, atoms.length) || 1;
}

/** Whether two structures with these numbers (`skeletonOf`) may be one compound, so that their identities are to be asked. */
export const mayBeOne = (one: number, other: number): boolean => one === other || !one || !other;
