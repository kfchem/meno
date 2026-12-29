/**
 * The door (./registry) of the texts and their column (docs/WORKSPACE.md, *Texts*): the column at the page's side with all it shows - texts,
 * PDFs, sets' tables, the slides' steps -, what of it the canvas draws, the texts' sheets on the page, and the grammars both are read by.
 * A part of no name of its own (../pageParts): a sheet is drawn on a page given without the column too. The page keeps the texts
 * themselves, which of them the column shows (utils/texts), and the room each sheet takes (utils/textSheets).
 */
import { closeTextFind } from "../components/textFinding";
import PdfColumn from "../components/PdfColumn";
import TextSheets2D from "../components/TextSheets2D";
import TextColumn from "../TextColumn";
import { markdownSheet } from "../utils/markdownSheet";
import { typeVersion } from "../../TextEditor/markdownType";

export const column = {
  /** At the page's side, over the canvas. */
  Side: TextColumn,
  /** On the canvas: what is read in it. */
  Drawn: PdfColumn,
  /** On the page: the texts' sheets. */
  Sheets: TextSheets2D,
  /** A Markdown text's sheet, formatted, and which of its letters have come: one laid out before is laid out anew then. */
  markdownSheet,
  typeVersion,
  closeTextFind,
};
