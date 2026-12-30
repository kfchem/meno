/**
 * The door (./registry) of laying structures out and of making them in 3D: Clean-up (docs/LAYOUT-2D.md) and *Draw flat*, what lays out a
 * structure read from text, a name or a ring's size - one drawing whichever way it is asked for, since all go by it - the making of
 * molecules in 3D from a drawing, and of a drawing from one. A part of no name of its own (../pageParts), needed by a gesture alone: what
 * it makes is a drawing or a molecule like any other. The page keeps all that draws them, edits them and reads what they state, and what
 * is asked of them before (chem/piecesAsked, blocks3d, partSelected). It is asked through chem/cleaningAsked.
 */
import { cleanUp, drawnAfresh, drawnModel, labelsCleared } from "../chem/cleanUp";
import { molblockArriving, opensAt, opensDrawn, smilesArriving, smilesBlock } from "../chem/fromSmiles";
import { conformersGrowing, conformersOnPage, formulaOf, formulaPlace, growOn, moleculeOf, pageRounds, rowFrom, turnedOver, withinWindow } from "../chem/make3d";
import { namedArriving } from "../chem/namedArriving";
import { drawnFlatOn } from "../projections/flatBeside";

export const cleaning = {
  /** What is drawn, laid out afresh: Clean-up, and *Draw flat* on some rings of a structure. */
  cleanUp,
  drawnFlatOn,
  /** The labels round a drawing's metals, clear as Clean-up has them. */
  labelsCleared,
  /** A structure not drawn yet, laid out: read from a SMILES, a MOL block or a name, or a ring by its size; and what it leaves open. */
  smilesArriving,
  molblockArriving,
  namedArriving,
  smilesBlock,
  drawnAfresh,
  drawnModel,
  opensAt,
  opensDrawn,
  /** Molecules in 3D made from a drawing, one after another or going on in rounds, and put beside it. */
  conformersGrowing,
  conformersOnPage,
  growOn,
  moleculeOf,
  pageRounds,
  rowFrom,
  turnedOver,
  withinWindow,
  /** A drawing made from a molecule in 3D. */
  formulaOf,
  formulaPlace,
};
