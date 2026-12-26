import { metal } from "../../../../lib/chem/perception/elements";
import { readSmiles } from "../../../../lib/chem/smiles";

/** The most letters of a word taken for a SMILES by its letters alone: one of more is one only where it reads as one. */
const SMILES_BY_ITS_LETTERS = 5000;

/**
 * Whether plain text could be a SMILES: one word of the characters one is
 * written in. Meno's own reader has the last word on it (lib/chem/smiles).
 * An arrow, and a "<", stand in words and in code as well (x<-3, I->II,
 * (a)=>b): a word that has one is a SMILES where it reads as one, or holds a
 * metal in brackets, as a complex mistyped does - what is wrong with it is
 * then said -, and is words else; so is one of nothing but names in letters
 * with an arrow between them, though each reads as an atom or two (I->II).
 */
export function looksLikeSmiles(text: string): boolean {
  const t = text.trim();
  if (!t || !/^[A-Za-z0-9@+\-=#$%:.()[\]/\\*~<>]+$/.test(t)) return false;
  if (!/<|->|=>/.test(t)) return t.length < SMILES_BY_ITS_LETTERS || reads(t);
  if (namesByArrows(t)) return false;
  return reads(t) || [...t.matchAll(/\[\d*([A-Z][a-z]?)/g)].some(([, el]) => metal.has(el));
}

/**
 * A SMILES broken over two lines, as mail or a PDF breaks one, joined: two lines of one word each, neither a SMILES of its own, the two
 * together one. None else: two SMILES on two lines are two.
 */
export function joinedSmiles(text: string): string | null {
  const lines = text.trim().split(/\r\n?|\n/).map((l) => l.trim());
  if (lines.length !== 2 || lines.some((l) => !l || /\s/.test(l) || reads(l))) return null;
  const joined = lines.join("");
  return looksLikeSmiles(joined) && reads(joined) ? joined : null;
}

/** Whether a word is names in letters alone with an arrow between them: I->II, CO->CN. */
export const namesByArrows = (word: string): boolean => /^[A-Za-z]+((->|<-)[A-Za-z]+)+$/.test(word);

function reads(smiles: string): boolean {
  try {
    return readSmiles(smiles).atoms.length > 0;
  } catch {
    return false;
  }
}
