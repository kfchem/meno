/**
 * What of a complex's formula is not read (docs/EDITOR-2D.md, *Quick Add*): [Cp^RhCl2]2 is no SMILES with a slip in it, and the reader of
 * SMILES has nothing to say of it. Asked where neither the dictionary nor the reader of SMILES reads a text.
 */
import { abbreviationOf } from "./abbreviations";
import { countPastMost } from "./countsWritten";
import { elementOf } from "./elements";
import { counterIonStructure, DONOR_TEXT_METAL, ligandOf } from "./ligands";

/** What of the formula is not read: `what`, where it is in the text - or nothing, `what` null: each part is read, but no compound of them all. */
export type FormulaNotRead = { what: string; at: number; length: number } | { what: null };

/** Whether a word is a ligand, an ion, a group or an element of its own. */
const known = (w: string) => ligandOf(w, true) != null || counterIonStructure(w) != null || elementOf(w) != null || abbreviationOf(w) != null;

/** Whether a word read is, or holds, a metal of its own - not one of a ligand's or an ion's letters. */
const ofMetal = (w: string) => ligandOf(w, true) == null && counterIonStructure(w) == null && [...DONOR_TEXT_METAL].some((m) => w.includes(m));

/**
 * `text` read as a complex's formula - a metal with more than itself round it, written with counts or in brackets, no bond of a SMILES in
 * it: the first of it that is no ligand, ion, group or element. Null where it is no such formula: a metal alone in its brackets
 * ([Rh+3]) is an atom of a SMILES, and so is a lone c or n.
 */
export function formulaNotRead(text: string): FormulaNotRead | null {
  const lead = text.length - text.trimStart().length;
  const t = text.trim();
  if (!t || /[\s=#@/\\$:~.%]/.test(t) || !/[A-Za-z*)\]]\d|^\[.*[A-Z].*[A-Z].*\]/.test(t)) return null;
  // (atoms in brackets as a SMILES writes them, a metal among them: a SMILES)
  if (/\[\d*[A-Z][a-z]?(H\d?)?[+-]*\d*\]/.test(t)) return null;
  let metal = false;
  let parts = 0;
  let fault: { what: string; at: number; length: number } | null = null;
  for (let i = 0; i < t.length; ) {
    if (/[[\](){}\d+\-,\u00b7]/.test(t[i])) {
      i++;
      continue;
    }
    let j = t.length;
    while (j > i && !known(t.slice(i, j))) j--;
    if (j === i) {
      // (to the next capital, bracket or count)
      j = i + 1;
      while (j < t.length && !/[A-Z[\](){}\d+-]/.test(t[j])) j++;
      // (and back to where its word begins: the d of codd is codd's)
      let from = i;
      while (from > 0 && /[a-z]/.test(t[i]) && /[a-z]/.test(t[from - 1])) from--;
      if (from < i && from > 0 && /[A-Z]/.test(t[from - 1])) from--;
      if (/^[bcnops]$/.test(t.slice(from, j))) return null;
      fault ??= { what: t.slice(from, j), at: lead + from, length: j - from };
    } else if (ofMetal(t.slice(i, j))) {
      metal = true;
      // (read in one with what is round it, RhCp*Cl: more than itself)
      if (!elementOf(t.slice(i, j))) parts++;
    }
    parts++;
    i = j;
  }
  if (!metal || parts < 2) return null;
  return fault ?? { what: null };
}

/** The same said: what of the formula Meno does not read. Null where the text is no formula. */
export function formulaNotReadSaid(text: string): { said: string; place?: { at: number; length: number } } | null {
  // (a count no formula has: ./countsWritten - not the figures that close rings at an atom of a SMILES with a slip in it, C1234)
  const past = countPastMost(text);
  if (past && (past.figures.length > 6 || !/(?:Cl|Br|[BCNOPSFIbcnops])$/.test(text.slice(0, past.at)))) return { said: `Meno does not read a count as high as ${past.figures} in a formula.`, place: { at: past.at, length: past.figures.length } };
  const f = formulaNotRead(text);
  if (!f) return null;
  if (f.what == null) return { said: `Meno reads each part of ${text.trim()}, but no compound of them together.` };
  return { said: `Meno does not read \u201c${f.what}\u201d in this formula.`, place: { at: f.at, length: f.length } };
}
