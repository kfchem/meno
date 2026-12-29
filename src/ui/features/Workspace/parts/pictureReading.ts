/**
 * The door (./registry) of what reads structures out of pictures and figures (docs/PDF.md, *Stage 5*), asked for as the first is read: a
 * part of no name of its own (../pageParts), needed by a gesture alone - a document holds what was read, which is the page's. The tracing
 * and reading itself is done in workers, as it always was; what is here asks them, and makes what they read a structure.
 */
import { readBox, readPicture } from "../utils/readFigure";
import { figureRead } from "../utils/structuresRead";

export const pictureReading = {
  /** A figure in a box of a PDF's page, and a picture on the page, read as a structure. */
  readBox,
  readPicture,
  /** One figure of a PDF's page read where there is no worker to read it in. */
  figureRead,
};
