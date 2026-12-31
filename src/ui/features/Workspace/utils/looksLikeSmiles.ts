import { metal } from "../../../../lib/chem/perception/elements";
import { readSmiles } from "../../../../lib/chem/smiles";
import { withBlock } from "../../../../lib/chem/smilesBlock";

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
 * A SMILES with the block between bars after it (lib/chem/smilesBlock) is one where the SMILES reads.
 */
export function looksLikeSmiles(text: string): boolean {
  const t = text.trim();
  const { smiles, block, rest } = withBlock(t);
  if (block && !rest) return reads(smiles);
  if (!t || !/^[A-Za-z0-9@+\-=#$%:.()[\]/\\*~<>]+$/.test(t)) return false;
  if (!/<|->|=>/.test(t)) return t.length < SMILES_BY_ITS_LETTERS || reads(t);
  if (namesByArrows(t)) return false;
  return reads(t) || [...t.matchAll(/\[\d*([A-Z][a-z]?)/g)].some(([, el]) => metal.has(el));
}

/** The units an amount is written in: a regular expression's choice of them. */
export const UNIT = "%|mol%|C|F|K|h|min|s|d|mL|g|mg|eq|equiv|M|mM|nm|W|V|bar|atm|psi";

/** A number and nothing, or a unit, after it: 8, 10%, 80C, 2h. */
const AMOUNT = new RegExp(`^[-+~]?\\d+(?:\\.\\d+)?(?:${UNIT})?$`);

/**
 * Whether a text is no SMILES, not even one with a slip in it, so that nothing is said of it as of one: a number, alone or with its unit
 * (10%, 80); a word in small letters (rt, no), as an aromatic atom is in a ring, which is written with digits - but one of three or more
 * that are all atoms' (bonco), which may be a chain typed small; or a text with no letter of an atom's (Rt).
 */
export function plainlyNoSmiles(text: string): boolean {
  const t = text.normalize("NFKC").trim();
  return AMOUNT.test(t) || (/^\p{Ll}+$/u.test(t) && (t.length < 3 || /[^bcnops]/.test(t))) || !/[BCNOPSFIbcnops[*]/.test(t);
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
