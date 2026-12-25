import { takesPairGroup13 } from "./perception/elements";
import { valenceCounts, type CountedAtom, type CountedBond } from "./perception/hydrogens";
import type { SmilesRead } from "./smiles";

/**
 * The page's count of a SMILES's `atoms` and `bonds` (the core's one count, `valenceCounts`), the H's written on a boron told to it where
 * they are not the page's own - a [BH3]'s three, which the drawing keeps as its valence: so [P]([BH3])(C)(C)C's phosphorus is counted as
 * the page counts it, the boron's pair its own (perception/plainPair). The boron's own count is the page's without them.
 */
export function pageCounts(s: SmilesRead, atoms: readonly CountedAtom[], bonds: readonly CountedBond[]): ReturnType<typeof valenceCounts> {
  const alone = valenceCounts(atoms, bonds);
  const told = s.atoms.map((a, i) => takesPairGroup13.has(a.el) && a.hs != null && a.hs !== alone.hs[i]);
  if (!told.includes(true)) return alone;
  const counts = valenceCounts(atoms.map((a, i) => (told[i] ? { ...a, hs: s.atoms[i].hs } : a)), bonds);
  return { ...counts, hs: counts.hs.map((h, i) => (told[i] ? alone.hs[i] : h)) };
}
