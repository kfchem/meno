/**
 * Words on the page that are a SMILES and no formula (docs/EDITOR-2D.md, *Text*): set as they are typed - their digits are rings' and no
 * counts. The one place that tells it, for words, a table's cells, a compound's label and what is put on the clipboard of them
 * (./captions `captionRuns`).
 */
import { readSmiles } from "./smiles";

/** What only a SMILES writes, its brackets aside: a ring's 1 - a count of one is never written -, a ring's number after %, a mark of a double bond's side. */
const ONLY_THERE = /[1%\\]/;
/** An atom in brackets as only a SMILES writes one: with its charge, or its hand, in them. */
const ATOM_IN_BRACKETS = /\[[^\][]*(?:@[^\][]*|[+-]\d*)\]/;
/** A number on an atom but oxygen, whose own a formula with no H in it may write at its ends: O2N, CO2. */
const NUMBER_NOT_ON_O = /[^O\d]\d/;
/** The most letters of a word asked: longer than any SMILES put in a cell, and quick to read. */
const MOST = 2000;

/** A word of what a SMILES is written with alone, its atoms those it writes bare or any in brackets. */
const WRITTEN_WITH = /^(?:Cl|Br|[BCNOPSFI]|[bcnops]|\[[^\][]+\]|%\d\d|[-=#:/\\.()\d])+$/;
const ITS_ATOMS = /Cl|Br|[BCNOPSFI]|[bcnops]|\[[^\][]+\]/g;
/** A 1 that is a ring's: no figure or point beside it, as in a count or a share. */
const RINGS_ONE = /(?<![\d.%])1(?![\d.])/;
/** The fewest atoms of a word taken for a SMILES that does not read. */
const LEAST = 5;

/**
 * Whether a word that does not read is a SMILES all the same, with a slip in it - a ring or a branch left open, a bond too many: written
 * with a SMILES's atoms and marks alone, a ring's 1 among them, and most of its atoms with no number, where C1-C2-C3 numbers each.
 */
function slipped(word: string): boolean {
  const bare = word.replace(/\[[^\][]*\]/g, "*");
  if (!RINGS_ONE.test(bare) || !WRITTEN_WITH.test(word)) return false;
  const atoms = word.match(ITS_ATOMS)!.length;
  return atoms >= LEAST && 2 * (bare.match(/%?\d+/g)?.length ?? 0) < atoms;
}

function reads(word: string): boolean {
  const bare = word.replace(/\[[^\][]*\]/g, "");
  if (!ONLY_THERE.test(bare) && !ATOM_IN_BRACKETS.test(word) && !NUMBER_NOT_ON_O.test(bare)) return false;
  try {
    return readSmiles(word).atoms.length > 1;
  } catch {
    return slipped(word);
  }
}

/**
 * Whether a word is a SMILES of two atoms or more, and no formula: it reads as one by Meno's own reader - which refuses what reads like a
 * formula, CF2=CF2 and C6F5C6F5 with their halogens of two bonds among them -, and is not one chemists write as a formula too, which it
 * stays: every number in it, from 2 up, on an oxygen (O2NNO2, O2CCO2), or in brackets that hold neither charge nor hand ([13CH3]I). A stop
 * or a bracket that is the sentence's is no part of it: (C1CC1). One with a slip in it is told by how it is written (`slipped`).
 */
export function smilesWord(word: string): boolean {
  if (word.length > MOST || !/[\d[]/.test(word)) return false;
  return reads(word) || (/^\(|[.:!?)]$/.test(word) && reads(word.replace(/^\(|\)?[.:!?]*$/g, "")));
}
