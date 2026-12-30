/**
 * The door (./registry) of slides (docs/PRESENTING.md): what draws them and print frames on the page, the talk given from them with all it
 * goes over, their steps and what becomes something else in them, and what is written for paper: a frame's print, the slides' PDF, and
 * Export's PDF and columns, which are made as those are. A part of no name of its own (../pageParts): a slide is drawn on a page given
 * without the slides too. The page keeps what a slide and its steps are (presenting/slideSteps, slides, printFrames), puts them down, moves,
 * copies and saves them, and leaves out what is not there in a talk (presenting/talkAway).
 */
import Slides2D from "../components/Slides2D";
import { columnFile, columnMeasured, columnSaid, cutBox, cutSaid } from "../presenting/columnPicture";
import { besideItsCopy, besideSlide, endsWith, morphOffered, paired, pairingOf, turnedRound, unpaired } from "../presenting/pairs";
import { partDrawn, partPdf } from "../presenting/partPdf";
import Presenter from "../presenting/Presenter";
import PresentLayer from "../presenting/PresentLayer";
import { printFrame } from "../presenting/printFrame";
import { slideExport } from "../presenting/printPage";
import { oneSeenFor, seenFor } from "../presenting/stepsOnStacks";
import { groupOfThings, stepTargets } from "../presenting/stepThings";
import { goneBack, goneOn, goneTo, hasCome } from "../presenting/talk";
import { talkFadesOf } from "../presenting/talkFades";
import TalkPage from "../presenting/TalkPage";
import { pdfDeps, writeSlides } from "../presenting/writeSlides";

export const presenting = {
  /** On the page: the slides and print frames; and, as a talk is given, the page as its steps have it, and what gives it: the view, the keys. */
  Drawn: Slides2D,
  TalkPage,
  Presenter,
  /** Over the canvas: what a talk is given on. */
  Layer: PresentLayer,
  /** Where a talk is as it goes on, back and to a slide; and what hears of it to draw it, from its beginning on. */
  goneBack,
  goneOn,
  goneTo,
  hasCome,
  talkFadesOf,
  /** What a selection gives a step to; what names a thing seen, and the things of a group; what becomes something else, and a slide's copy. */
  stepTargets,
  groupOfThings,
  oneSeenFor,
  seenFor,
  morphOffered,
  paired,
  pairingOf,
  turnedRound,
  unpaired,
  besideSlide,
  besideItsCopy,
  endsWith,
  /** For paper: a frame's print, the slides' PDF, and what Export writes of a slide, a column and any part as a PDF. */
  printFrame,
  writeSlides,
  slideExport,
  cutBox,
  cutSaid,
  columnMeasured,
  columnSaid,
  columnFile,
  partDrawn,
  partPdf,
  pdfDeps,
};
