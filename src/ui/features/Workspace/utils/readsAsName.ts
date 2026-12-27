import { elementOf } from "../../../../lib/chem/elements";

const isElement = (symbol: string) => elementOf(symbol) != null;

/**
 * Whether a text nothing reads is a name with a slip in it more than a
 * SMILES with one (docs/EDITOR-2D.md, *Quick Add*): "benzaldehide",
 * "4-nitrobenzaldehide", "acetic acd". What is written in a SMILES alone - a
 * bond's = # / \, a marked centre, an atom in brackets - makes it one. Else
 * by its letters: a name where more than half of them are in words. A run of
 * letters is a word where not all of them can be atoms - no element's symbol
 * and none of a SMILES's aromatic letters - and it is written as one, with no
 * capital after its first letter, or more than a third of them cannot be:
 * CCQ is two atoms and a slip.
 */
export function readsAsName(text: string): boolean {
  if (/[=#@/\\$%]|\[\d*\p{Lu}/u.test(text)) return false;
  const runs = text.replace(/\[[^\]]*\]/g, " ").match(/\p{L}+/gu) ?? [];
  const letters = (some: readonly string[]) => some.reduce((n, run) => n + run.length, 0);
  return 2 * letters(runs.filter(isWord)) > letters(runs);
}

/** What is said of such a text, typed or pasted, that no compound Meno has is named so. */
export const noCompoundSaid = (name: string): string => `Meno has no compound by the name “${name}”.`;

function isWord(run: string): boolean {
  if (run.length < 3) return false;
  const others = notAtoms(run);
  return others > 0 && (!/\p{Lu}/u.test(run.slice(1)) || 3 * others > run.length);
}

/** How many of a run's letters are no atom's, read from its start. */
function notAtoms(run: string): number {
  let n = 0;
  for (let i = 0; i < run.length; ) {
    if (/^\p{Lu}\p{Ll}/u.test(run.slice(i)) && isElement(run.slice(i, i + 2))) i += 2;
    else {
      if (!isElement(run[i]) && !/[bcnops]/.test(run[i])) n++;
      i++;
    }
  }
  return n;
}
