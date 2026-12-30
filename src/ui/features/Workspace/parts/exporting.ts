/**
 * The door (./registry) of what is written of the page for other programs: the card *Export* opens, the files of its kinds that the page has
 * no other use for - an SVG or a PNG of the drawing, a PDB file - and the pictures a copy has with it (../picture), Office's among them,
 * read too. A part of no name of its own (../pageParts), needed by a gesture alone. What a drawing is as a MOL or SD file, or as a SMILES,
 * is the page's, and so is what a copy holds for Meno: a workspace is saved, and a drawing copied and pasted, without this part.
 */
import ExportCard from "../ExportCard";
import { pdbNotes, pictureDrawn, seenDrawingSvg, seenDrawingSvgs, structureFileText } from "../exportMade";
import { drawnPng, pictureItems, PNG_TOO_LARGE, rasterized, structureInOffices, structurePicture } from "../picture";

export const exporting = {
  /** The card, and what it says before anything is written: how large a picture is, and what a PDB file does not hold. */
  ExportCard,
  pdbNotes,
  pictureDrawn,
  /** The files. */
  drawnPng,
  PNG_TOO_LARGE,
  rasterized,
  seenDrawingSvg,
  seenDrawingSvgs,
  structureFileText,
  /** The pictures of a copy, and what Office is given of a structure it shows; and the structure in what Office gives. */
  pictureItems,
  structurePicture,
  structureInOffices,
};
