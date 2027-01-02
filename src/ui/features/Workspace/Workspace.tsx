import { onSearchEnded } from "./utils/searchEnded";
import RoleOffer from "./RoleOffer";
import { conformersOffered, joinKnownNot, joinOffered } from "./utils/asConformers";
import { superposeOffered, superpositionOffered } from "./utils/superposeOffered";
import IconTips from "./components/IconTips";
import { cardBeside, EXPORT_CARD_W, type CardBeside } from "./components/cardBeside";
import { filledByMeno, noPluginSaid, useRoleOffer, useChem } from "../../../lib/roles/worker";
import { chosenFailed, chosenWorker } from "../../../lib/roles/chosen";
import { canvasAlerts } from "./utils/alerts";
import { bondKindMenu } from "./utils/bondKinds";
import { crossingMenu } from "./chem/crossings";
import { branchable, type ArrowKind, type ArrowLonger, type ArrowWeight } from "../../../lib/chem/reactionArrow";
import { headBy, headsOf } from "../../../lib/chem/arrowBranches";
import { canTakeBond } from "../../../lib/chem/molecule";
import { usePresentingWindow } from "../../presenting";
import { typefaceRead } from "../../fonts/typefaces";
import { Canvas } from "@react-three/fiber";
import { Vector3 } from "three";
import type { MenuAnchor } from "./useMenuAt";
import { menuHolds } from "./menuRoom";
import { holdingCardOpen, writingShutsMenu } from "./menuCards";
import { documentOf, useEditor, useEditorStore, EditorProvider } from "./store";
import { DROP_SAID_STAYS_MS, letDropSaidGo, useDropSaid } from "./utils/dropSaid";
import { anySelected, selectedOf, type SelectableKind } from "./store/slices/selectionSlice";
import { useStructureEvents } from "./hooks/useStructureEvents";
import { useCanvasSetup } from "./hooks/useCanvasSetup";
import PageHits from "./pageGl/PageHits";
import PageLevels from "./pageGl/PageLevels";
import PagePlaced from "./pageGl/PagePlaced";
import {
  Atoms2D,
  Bonds2D,
  PanZoom2D,
  FitToContent2D,
  JoinCaps2D,
  BondsPick2D,
  AtomsHoverRings2D,
  StrokeStart2D,
  ExtendPreview2D,
  ClickBondPreview2D,
  HoldProgress2D,
  HeldGroup2D,
  ChainGuide2D,
  MovePreview2D,
  Arrows2D,
  Pluses2D,
  AromaticCircles2D,
  Wedges2D,
  PushArrows2D,
  PushDraw2D,
  Lobes2D,
  Fills2D,
  Labels2D,
  LabelTyping2D,
  HoverOverlay2D,
  DrawingMarks2D,
  PositionTip,
  SnapArc2D,
  Selection2D,
} from "./components";
import { ArrowPathIcon, ExclamationTriangleIcon, InformationCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { deletePointed, pointedAt } from "./utils/pointedAt";
import { chordedPress } from "./utils/press";
import { rightPressDown, rightPressMoved, rightPressUp, type RightPress } from "./utils/rightDrag";
import WarmShaders2D from "./components/WarmShaders2D";
import { partUnder } from "./utils/labelHits";
import { AnimatePresence, motion } from "motion/react";
import { usePage } from "../../page";
import { DURATION, EASE_SLIDE, LEAVE, RISE } from "../../theme/motion";
import { pageEvents } from "./utils/pageEvents";
import SaveAbbreviationPanel from "./SaveAbbreviationPanel";
import { useSaveKey } from "./saveKey";
import { lookedAt } from "./store/lookedAt";
import NoPaper from "./components/NoPaper";
import { PageGroundGiven, PagePartsGiven, PageUseGiven, partsHere, useNoPaper, usePageUse, usePartsGiven, type PageGround, type PageParts, type PageUse } from "./pageParts";
import SaveTemplatePanel from "./SaveTemplatePanel";
import { templateSelected, type TemplateOf } from "./utils/templates";
import { abbreviationFromSelection } from "./chem/abbreviationFromSelection";
import { chainFrom } from "./components/chainFrom";
import { cleaningThere, cleanUp, drawnFlatOn, molblockArriving, namedArriving, opensDrawn, smilesArriving } from "./chem/cleaningAsked";
import { smilesSaid, withoutStereoOpen, type Arrived } from "./chem/openSaid";
import { aboutPutDown, opensSaid } from "./utils/opensSaid";
import { xyzLeavesOut } from "../../../lib/chem/xyzWriter";
import { apartFromArrowSaid, leftOutOfFileSaid, saidOnCard } from "./utils/leftOutOfFile";
import { sdRecordsSaid } from "./utils/sdRecords";
import OrdersCard from "./OrdersCard";
import ProtonationCard from "./ProtonationCard";
import { addHydrogensAsChosen, addHydrogensFromDictionary, keptAsDictionary, protonationOf, useProtonationMark, type Protonation } from "./chem/protonate";
import { addChainHydrogens, canAddToChains, canAddToWaters, canBeWholeWithoutH, chainsAsked, type ChainsAsked } from "./chem/chainProtonation";
import ChainHydrogensCard from "./ChainHydrogensCard";
import { besideExported } from "./utils/besideExported";
import { besideMolecule, CHAINS_CARD, protonationCardSize } from "./utils/besideMolecule";
import { canAskDictionary, canGiveOrders, estimateOrders, hydrogensWaitForOrders, ordersFromDictionary, ordersFromSmiles, useBondOrders } from "./chem/bondOrders";
import { canAddHydrogens, isSkeleton, skeletonsWritten } from "./utils/completeness";
import { hydrogensAddedSaid, withHydrogensOneWay } from "./chem/hydrogensOneWay";
import { labelTextOf } from "./utils/labelTyping";
import { findOutput, outputOf } from "../../../lib/calc/asks";
import { isMarkdown } from "../../../lib/text/isMarkdown";
import type { CalcSource } from "../../../lib/calc/output";
import { NO_OPENING, openingOn } from "./utils/opening";
import { setTextTaker } from "../../views/texts";
import { setPdfTaker } from "../../views/pdfs";
import { setPictureTaker } from "../../views/pictures";
import { setFileTaker, type OpenedFile } from "../../views/files";
import PageEdge from "./PageEdge";
import { CornerPill, InCorner, phraseOf, PillWords } from "../../CornerStack";
import ConfirmDiscard from "../../layouts/ConfirmDiscard";
import OverCanvas from "../../layouts/OverCanvas";
import NameDialog from "../../layouts/NameDialog";
import { ErrorBoundary, StoppedCard } from "../../layouts/ErrorBoundary";
import { logHad } from "./workflow/keptJobs";
import { flowOf, partsBounds, procedureParts, type FlowParts } from "./workflow/parts";
import { procedureNeeds, proceduresSaved, saveProcedure, suggestedName } from "./workflow/procedures";
import { pluginWriters, WRITERS, type Writer } from "../../../lib/io/writers";
import { anyPluginById, WRITER_PLUGINS } from "../../../lib/calc/catalog";
import { addPlugin, useReaders } from "../../../lib/calc/workers";
import { addOnline } from "../../../lib/calc/addOnline";
import { useOnline } from "../../../lib/plugins/listed";
import { knownOfMolecules } from "./utils/written";
import { carriedOf, cutShort } from "./utils/workspace";
import type { Conformers } from "../../../lib/roles/client";
import { runAllNote, runNote, stopAllNote } from "./workflow/earlierRuns";
import { canStop } from "./workflow/leaves";
import { ranBy, shownAfterRun, untouchedSince, type PageNow } from "./workflow/runShown";
import { allToRun, heldByRepeats, stepsAfter } from "./workflow/flow";
import { wholeFlow } from "./workflow/wholeFlow";
import { stepEnterOpens } from "./workflow/clickAgain";
import { actsSoFar, pressHeld, typing } from "./components/pressHeld";
import { buttonHeld } from "./components/buttonHeld";
import { arrowMoveOf, arrowMoves, arrowsSelected, isArrowKey } from "./utils/arrowMove";
import { selectionMoving } from "./utils/dragSelection";
import { useNamesFollowed } from "./components/useNamesFollowed";
import { atomsToName, nameRows } from "./nameRows";
import PartMenu, { type CanvasCommand, type MenuMolecule3D, type MenuTarget, type NumbersOffered } from "./PartMenu";
import { deleteFromMenu } from "./menuDelete";
import { aboutDrawing, drawingChanged, linkFromMenu, menuTargetGone, pushFromMenu } from "./utils/menuTarget";
import { lonePairsOn, tailOf } from "./utils/pushes";
import { readAs, valenceTakenAt } from "./chem/drawing";
import ColourCard, { type ColourTarget } from "./ColourCard";
import CornersCard from "./CornersCard";
import SettingsStyleAsk from "./SettingsStyleAsk";
import AskCard from "./AskCard";
import { askedAt } from "./utils/askedAt";
import LargeWorkspaceAsk from "./LargeWorkspaceAsk";
import { PdfNumbersCard, PdfPagesCard } from "./PdfMakeCards";
import { combined, putBeside, savePdfFile } from "./pdfMake";
import { learnPrinting, printed, printingKnown } from "../../../lib/pdf/print";
import { usePrinting } from "./hooks/usePrinting";
import { listItem, marksAll, stylesOf, wordsSet } from "../../../lib/chem/captions";
import WordsFont from "./WordsFont";
import { WordsEditor } from "./utils/wordsEditor";
import { ringAt, ringsAmong, ringsOf } from "./utils/rings";
import { atomsTaken } from "./utils/selection";
import { markKey, marksShown } from "./utils/markPlaces";
import { useEasedStyle3D, useStyle3D, useStyleNames3D } from "./style3d";
import { style3dOf } from "./style3dOf";
import { LARGE_ATOMS } from "./utils/largeDrawing";
import { bondsAt, byShareOffered, byShareWhy, chosenPath, frameOf, isForming, lookOf, notesOf, solidOf } from "./utils/molecule3d";
import { madeRoom } from "./utils/fitExtent";
import { movingAtoms, movingFor, placesOf } from "./utils/edit3d";
import { labelRead, standingBeside } from "../../../lib/chem/abbreviationPlace";
import { ligandTyped } from "../../../lib/chem/labelOnBonds";
import { numbersItemsFor } from "./utils/atomNumbersShown";
import { isElementSymbol } from "../../../lib/roles/molblock";

/** No atoms or bonds: the same array each time, so that nothing redraws for it. */
const NO_IDS: number[] = [];

/** Whether an atom is an abbreviation that can be drawn out: a file's, one typed as a group named as an element is (Ac), or one the dictionary knows, on its bonds as they are drawn (BocN on the left of its bond). */
function expandable(m: Model, id: number): boolean {
  const a = m.atoms.find((x) => x.id === id);
  if (!a || a.abbrev || isElementSymbol(a.el)) return !!a?.abbrev;
  // (one compound of several metals whose formula does not say what holds them is words: lib/chem/ligands `untold`)
  const read = labelRead(a, standingBeside(m)(id));
  return !!read && !read.untold;
}
import { nothingDeleted, useClipboardActions, useCopyingShown } from "./clipboardActions";
import { layingLines, useLayingOut } from "./layingOut";
import { AlertWords } from "./components/AlertWords";
import { ArrivingPill, LayingSaid } from "./components/LayingPill";
import {
  chargeStep,
  clipboardIntent,
  isBoldKey,
  isCleanUpKey,
  isDeleteKey,
  isFitKey,
  isDeselectKey,
  isFillKey, isFindKey, isPrintKey,
  isSelectAllKey,
  IS_MAC,
  presentIntent,
  shortcutLabel,
} from "../../../lib/doc/shortcuts";
import { useCheckingFiles, useDownloads, useFetched } from "../../../lib/pyEnv";
import { chemistryStep } from "./quickAddSmiles";
import { useAppSettings, WINDOW_3D } from "../../../lib/settings/appSettings";
import { runStereoItem, stereoItemFor, type StereoItem } from "./utils/stereoShown";
import { propertiesOf } from "./utils/propertiesShown";
import { fischerCentres } from "./utils/fischer";
import { fragmentOf, fragmentsHolding } from "./chem/pieces";
import { CleanUpRefused, DRAWN_FLAT, failureSaid, NotAllAsAsked, type CleanUpAsked } from "./chem/cleanUpSaid";
import { partSelected } from "./chem/partSelected";
import { shapeOfAtom } from "./chem/shapeOfAtom";
import { cleanUpRowsAt } from "./chem/cleanUpRows";
import { askedAtMenu, askedByKey, keyCleansSet, setsSelected, structuresOfSet } from "./chem/cleanUpAsked";
import { useCleanUpUnderWay } from "./chem/useCleanUpUnderWay";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../lib/chem/cleanUpOptions";
import { exportedDrawn, exportKindOf, exportKinds, holdsOfDrawn, useFileActions, type FileActions, type Holds } from "./fileActions";
import { setDocumentSend, setSavedPathOf, setSaver, setSaverAs, setSlidesPdf } from "../../../lib/doc/savers";
import { askedOf, doorFor, doWith, onceThere, saidOn, undoOfWaiting } from "./parts/asked";
import { frameOfSelection, putAroundSelection, selectionMadeSet } from "./parts/askedAbout";
import type { Doors } from "./parts/registry";
import { ahead, part } from "./parts/registry";
import { useAhead, usePart } from "./parts/usePart";
import { useReadings } from "../../../lib/calc/readings";
import { useCanvasRatio } from "./canvasRatio";
import { editorLayoutOptions, startingZoom } from "./layoutOptions";
import { labelSidesOf } from "./utils/labelSide";
import { boldSelected } from "./utils/boldKey";
import { labelWeightOf } from "./utils/labelWeight";
import type { LabelSide } from "../../../lib/layout/names";
import { labelSetOf } from "../../../lib/chem/layout2d";
import { useDrawingStyle } from "./useDrawingStyle";
import { DrawnLayoutProvider } from "./components/DrawnLayout";
import ThingWays2D from "./components/ThingWays2D";
import { recordsOf, seenDrawing } from "./utils/stacks";
import { startTurnOnce } from "./utils/turnOnce";
import { useOfficeLink } from "./hooks/useOfficeLink";
import { useDropZone } from "../../../lib/drop";
import type { DocumentStore } from "../../../lib/doc";
import { type WorkspaceDocument, HEADS_MOST, isBlankDocument, pdfsInRow, picturesInRow, SHAPE_PAD } from "./document";
import { EYE_HEIGHT, eyeOf } from "./utils/page";
import Molecules3D from "./components/Molecules3D";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import QuickAdd from "./QuickAdd";
import { openingOf } from "./quickAddLeave";
import { useSpaceTwice } from "./hooks/useSpaceTwice";
import { rewriteSelectedWords, rewritesWords } from "./utils/wordsPress";
import Captions2D from "./components/Captions2D";
import { changeTable, tableCellAt, tableHeading, tableRowsAndColumns } from "./utils/tableMenu";
import { DEFAULT_TABLE_LINES } from "../../../lib/chem/tableWords";
import Pdfs2D from "./components/Pdfs2D";
import Pictures2D from "./components/Pictures2D";
import { filmPlaying, playFilm } from "./components/pictureTextures";
import { renderer } from "./render/renderer";
import type { Motion } from "./render/renderScene";
import { savePictureFile } from "./render/savePicture";
import { followLink, goBack, isBackKey, linkOnPdf, linkRow, readerOf } from "./components/pdfColumnReader";
import { boxedPlaced, ordered, selectedPlaced, selectedText, selectedWords, selects } from "./utils/pdfSelection";
import { runFind } from "./components/pdfFind";
import { setCanvasPlace } from "./components/wordsDrag";
import { copyBox, putBox } from "./components/boxDrag";
import { marksBetween, textOf } from "../../../lib/pdf/text";
import { pdfRoom } from "../../../lib/pdf/layout";
import { copying, readClipboard, writeClipboard } from "../../../lib/clipboard";
import { PdfPictures } from "./components/pdfPictures";
import { FollowCover, PAGE_CANVAS, PAGE_HTML_LAYER, PAGE_RESIZE, PageHtmlLayer, pageHtmlLayerStyle } from "./components/coverLayer";
import { useKeepUnselected } from "./hooks/useKeepUnselected";
import { FollowStyle } from "./components/FollowStyle";
import { pointOfStyle } from "./restyle";
import CaptionTyping2D from "./components/CaptionTyping2D";
import { ChargeHolds2D } from "./components/MarkHold2D";
import SelectionPort2D from "./components/SelectionPort2D";
import PageScale from "./components/PageScale";
import { tableOfFrame } from "./workflow/selectionSet";
import { offeredSteps } from "./workflow/offered";
import { GAP, PORT_DOWN } from "./workflow/look";
import OpenStereo2D from "./components/OpenStereo2D";
import LinkedHover2D from "./components/LinkedHover2D";
import Ask3D from "./Ask3D";
import Cycles2D from "./components/Cycles2D";
import { arrowsNear, cyclePointed, cycleThings, endsAt, turnCycle } from "./utils/cycles";
import { branchBeyond, branchPath, MARGIN as CYCLE_MARGIN } from "../../../lib/chem/cycle";
import { inRow, numbersOf, setStructureSay } from "./components/structureDrag";
import { pickedStructure } from "./utils/pdfStructures";
import StructureFlight from "./components/StructureFlight";
import CompoundCard from "./components/CompoundCard";
import CoordinatesCard from "./CoordinatesCard";
import SmilesListCard from "./SmilesListCard";
import type { SmilesList } from "./utils/smilesList";
import { readCoordinates, textOfPages, type CoordinateStructure, type PlacedPage } from "../../../lib/io/coordinates";
import { quotedTables } from "../../../lib/io/kinds";
import { useTextMenu } from "../TextEditor/textMenu";
import { coordinateMolecules } from "./utils/coordinates";
import { pictureRegion, readStructure } from "./components/readStructure";
import { isFilm } from "../../../lib/picture/image";
import { placedBeside } from "./utils/figurePlaces";
import { sayOfWorkspace } from "../../notices";
import type { Growth, Turned } from "./chem/make3d";
import { linkOf } from "./utils/drawnLink";
import { formulaSaid, onlyAdded } from "./chem/formulaSaid";
import { asksFirst, bareAtomsOf, bareWords, blocksOf, blocksStill, boxOf, likeOf, openIn, type Block, type Box, type Open } from "./chem/blocks3d";
import { placeBeside } from "./chem/besideDrawings";
import { isomersToMake } from "./chem/openStereo";
import { asked3d, makes3d, stereoAsked } from "./chem/asked3d";
import { centredAt, clipItems } from "./utils/copyPaste";
import { structureInOutput } from "./chem/fromClipboard";
import { leftOutSaid } from "./utils/readNotes";
import { outputKindIn } from "../../../lib/calc/probe";
import { NotRead } from "../../../lib/calc/found";
import { Elapsed } from "../../controls/Elapsed";
import { goesOnSaid } from "./lookUpUnderWay";
import { partTyped } from "./utils/entryTyped";
import { openedOver, wordsTyped } from "./utils/wordsTyped";
import { patternTyped } from "./utils/patternTyped";
import { groupTyped, putDownFound, putDownSmiles, templateTyped, whileOpen } from "./utils/quickAddSmiles";
import { isProjection, onlyStandardSugarChairs } from "./projections/projection";
import { FUSE_WAYS, fusedOn } from "./projections/fuse";
import { onRingsOffered, projectionOffered } from "./projections/ringMenu";
import { chairsOn, flatSplit, flipsOn, ringsAmongAtoms } from "./projections/onRings";
import { flatsGivenBack } from "./projections/flatAgain";
import { addedName, notDrawnWhy } from "./chem/nameLookup";
import { addedBox } from "./store/slices/modelSlice";
import { onBond, twoPhased, type OrbitalForm } from "../../../lib/chem/orbitals";
import { orbitalsTurned, orbitalsWith, type OrbitalPatch } from "./utils/orbitals";
import { isScopedKind, menuScope, pageScope, partsScope, reachedOf, structuresSelected, unitScope, unselectedScope } from "./utils/menuScope";
import { chainRows, ribbonToColour } from "./utils/chainRows";
import { selectRow } from "./utils/selectRow";
import { atomsSelected, chipsHiddenWith, completedAt, entryPartSelected, menuOn3d, partsTaken, wholeOn3d } from "./utils/menuOn3d";
import { ownWord } from "./utils/bracketsRound";
import { bracketsAround } from "./bracketsAround";
import { viewPanning } from "./components/viewGoal";
import { gestureUnderWay, letLostGesturesGo, wordsUnderWay } from "./store/gesture";
import { watchPressSteps } from "./store/pressStep";
import { sendEscape, shutColumnOnceHeard } from "./columnEscape";
import { stepWatched, useFailedSaying, useTiedSaying } from "./utils/tiedSaying";
import { afterPaint, beforeLanding, undoEndsMaking } from "./utils/making3d";
import { holdSteps } from "../../../lib/doc/takeSteps";
import { Remake3D } from "./components/remake3d";
import { closingSaid, mapAtoms, mapOffered, mapShows, mapStanding, metalAloneSaid, notNumberedSaid, numberingWords, reactionOf, reactionSelected, unpairedSaid } from "./chem/atomMap";
import { structuresOf, heldOwn, holdsMolecules, holdsOf, holdsOwn } from "./workflow/entries";
import { conformerPairs, conformersSaid, pageSchemes, schemeOfMap } from "./chem/structureMaps";
import { stepMapAt, stepOfMap } from "./chem/cycleMaps";
import { partsOffered } from "./utils/joinedParts";
import { useAtomMaps } from "./chem/useAtomMaps";
import { turnOnto } from "./utils/align3d";
import type { ArrowFormPatch, Caption, Drawn, EditorState, Grown3D, Model, Molecule3D, Paper, PictureFrom, WordsFrom, CaptionOf } from "./store/types";
import { resultKey } from "../../../lib/calc/results";
import { listsAt } from "./utils/motions";
import { titled } from "../../../lib/calc/sources";
import { byOf, MENO, missingFor } from "./workflow/doers";
import { tableOfText } from "../../../lib/table";
import { TABLE_SET } from "./workflow/model";
import { questionNow, undoAsked } from "./workflow/deleteAsked";
import { setStructures } from "./workflow/setsLaid";
import { openSettingsAt } from "../SettingsPanel/section";
import DrawnAlone from "./components/DrawnAlone";
import FramesAlone from "./components/FramesAlone";
import Guides2D from "./components/Guides2D";
import MagnifiedMarks2D from "./components/MagnifiedMarks2D";
import FigureNotes2D from "./components/FigureNotes2D";
import SchemeNotes2D from "./components/SchemeNotes2D";
import NearlyNotes2D from "./components/NearlyNotes2D";
import { numbersFound, schemesLeft } from "./utils/numbersFound";
import { watchConfiguration } from "./configuration/watch";
import { watchCopies } from "./workflow/copiesWatch";
import { figureNoteSource, figureNotesOf } from "./utils/figureNotes";
import { layoutNotesOf } from "./utils/layoutNotes";
import { nearlySaid, type NearlyAt } from "./utils/nearlyRead";
import StackChips2D from "./components/StackChips2D";
import PropertyChips2D from "./components/PropertyChips2D";
import StackSwap2D from "./components/StackSwap2D";
import Shapes2D from "./components/Shapes2D";
import UnitBrackets2D from "./components/UnitBrackets2D";
import BracketWord2D from "./components/BracketWord2D";
import Inks2D from "./components/Inks2D";
import InkWriting from "./components/InkWriting";
import PenCard from "./PenCard";
import { orbitalFrom } from "./components/orbitalFrom";
import { tableFrom } from "./components/tableFrom";
import { shapeFrom } from "./components/shapeFrom";
import { bracketsFrom } from "./components/bracketsFrom";
import { arrowFrom } from "./components/arrowFrom";
import { roundedOfBondPt, roundedPt, roundestOf } from "../../../lib/chem/shapes";
import { atomLabelOffered } from "./chem/wordsAsLabel";
import { drawWordsOffered } from "./utils/drawWords";
import { putAndShown } from "./utils/arrivalView";
import { putFound, putWords } from "./utils/putRows";
import { putIcon } from "./utils/quickAddPut";
import { conversationRooms, drawnFoot, freeOutside, freeRoomFor, pageBoxes, roomByItself, takenBy3d } from "./utils/freePlace";
import { compoundsAsSet } from "./utils/compoundSetFill";
import { sheetRoom } from "./utils/textSheets";
import { textsPlace } from "./utils/textsPlace";
import { styleOf } from "../../../lib/chem/style";
import EmptyPageLine from "./components/EmptyPageLine";
import { emptyPageLineShown, pageHoldsNothing, thingInHand } from "./utils/emptyPage";
import { pageComing } from "./utils/pageComing";
import { useWaitedFor, whileOnItsWay } from "../../views/onItsWay";
import { isStandard, reshaped, slideAround, slideInView, STANDARD, WIDE } from "./presenting/slides";
import { printFrameAround, talkOf, withPaper, isColumn } from "./presenting/printFrames";
import { draws } from "./presenting/notDrawn";
import { usePrintFrame, useSlidesPdf } from "./presenting/usePrints";
import { selectedBox } from "./utils/extent";
import { roomSelected } from "./utils/roomSelected";
import { LINED_UP_BY, lineUpOf, type LineUpWay } from "./utils/lineUp";
import { frontBackOf } from "./utils/frontBack";
import { lineUp, liningUp } from "./utils/lineUpMove";
import { belowItsName } from "./utils/nameFollows";
import { drawnStructureBox, framesChipRoom, tiedCaptionOf } from "./utils/tiedCaptions";
import { compoundsAsked, cycleCompounds, numberedFrom, schemeArrows, notNumberedSaid as notNumberedInScheme, type Numbered } from "./utils/compoundNumbers";
import { stepPlace } from "./utils/stepGoing";
import { addStep } from "./utils/stepPutIn";
import { SHOWN_MARGIN, shownWith } from "./utils/viewShow";
import { cleanedInView } from "./components/cleanedInView";
import { PageSeenContext, usePageShown } from "./components/pageSeen";
import { Coming, WholeFrame } from "./components/wholeFrame";
import { useHost } from "../../../lib/page/host";

function WorkspaceContent({
  active,
  tabId,
  initialPayload,
  initialFilename,
  initialKind,
  initialPath,
  officeId,
  ownTab,
  files,
  styleOpen,
  openStyle,
  openArrowStyle,
  openSaveAbbreviation,
  openSaveTemplate,
  fadeIn,
  wholeDrawn,
  seenBeside,
  inPlace,
}: {
  /** Told once each time it comes in front, its first whole frame drawn (components/wholeFrame). */
  wholeDrawn?: () => void;
  seenBeside?: boolean;
  /** Whether a workspace's file opened on it takes the place of all there is, one step to undo: a page with no tabs (web/workspace/editor). */
  inPlace?: boolean;
  active: boolean;
  tabId: string;
  initialPayload?: string;
  initialFilename?: string;
  /** What the payload is, where whoever opened it said (lib/io/kinds). */
  initialKind?: string;
  /** Where the file opened in it is, where Open said. */
  initialPath?: string;
  /** The object in a document this canvas was opened from (lib/ole). */
  officeId?: number;
  /** Whether the canvas is a tab's own, which offers the app's menu its commands. */
  ownTab: boolean;
  /** Save As and Export, and what went wrong with one: the tab's (TabFiles). */
  files: FileActions;
  /** Whether the drawing-style panel is open beside the canvas. */
  styleOpen: boolean;
  openStyle: () => void;
  /** A reaction arrow's own style, in the panel beside the canvas. */
  openArrowStyle: (id: number) => void;
  /** The selected group saved as an abbreviation, in the panel beside the canvas. */
  openSaveAbbreviation: (ids: number[], smiles: string, notKept?: string) => void;
  /** The drawing selected kept as a template, in the panel beside the canvas. */
  openSaveTemplate: (of: TemplateOf, more: boolean) => void;
  /** Whether it fades into view: made again after it failed (CanvasBoundary). */
  fadeIn?: boolean;
}) {
  const noPaper = useNoPaper();
  const host = useHost();
  const given = usePartsGiven();
  // (on a page looked at a drop is the site's: what was given stays)
  const takesDrops = usePageUse() === "edited" && given.has("files");
  // (what a tab's own workspace takes of what is opened while it is in front, where the page has the part it is of: ./pageParts)
  const [takesTexts, takesPdfs, takesPictures, takesFiles] = (["texts", "pdfs", "pictures", "files"] as const).map((part) => ownTab && given.has(part));
  const givesTalk = ownTab && given.has("slides");
  // (there from the start in the app; else null, and nothing drawn of it, till it is fetched: parts/registry)
  const conversations = usePart("conversations");
  // (whether what comes on it is seen coming: components/pageSeen)
  const pageShown = usePageShown(wholeDrawn, active || !!seenBeside);
  const fitNonce = useEditor((s) => s.fitNonce);
  const requestFit = useEditor((s) => s.requestFit);

  // the column over the canvas's right side, and the layer the page's HTML goes in, cut off where it begins
  const cover = useEditor((s) => s.cover);
  const [htmlLayer, setHtmlLayer] = useState<HTMLDivElement | null>(null);
  // (where PDFs opened go: the middle of what is in view, as a paste - set once the events are known)
  const pdfTarget = useRef<() => { x: number; y: number }>(() => ({ x: 0, y: 0 }));
  const {
    camRef,
    domRef,
    handleDoubleClick,
    handleWrapperMouseMove,
    handleWrapperMouseLeave,
    handleWrapperClick,
    dropZone,
    dropping,
    draggedOver,
    opened,
    openFilesAt,
    openingHere,
    framesAsked,
    importError,
    dismissImportError,
    handleMouseDownCapture,
    clientToWorld,
    pasteTarget,
    pointed,
    viewMiddle,
  } = useStructureEvents(initialPayload, initialFilename, officeId == null, initialKind, initialPath, inPlace, officeId != null);
  pdfTarget.current = pasteTarget;
  // (the middle of the view, as it is when it is asked for)
  const viewMiddleNow = useRef(viewMiddle);
  viewMiddleNow.current = viewMiddle;
  // (where what is opened onto the page goes, of what it takes up about the
  // point it is put at: in free space near the middle of the view, clear of
  // all that is there - as files opened go, utils/freePlace)
  const freeNear = useRef<(rooms: readonly { x0: number; y0: number; x1: number; y1: number }[]) => { x: number; y: number }>(() => ({ x: 0, y: 0 }));
  freeNear.current = (rooms) => {
    const st = store.getState();
    const middle = viewMiddle();
    if (!rooms.length) return middle;
    const foot = { x0: Math.min(...rooms.map((r) => r.x0)), y0: Math.min(...rooms.map((r) => r.y0)), x1: Math.max(...rooms.map((r) => r.x1)), y1: Math.max(...rooms.map((r) => r.y1)) };
    return freeOutside(pageBoxes(st, styleOf(st.docStyle)), conversationRooms(st), foot, middle, NOMINAL_BOND_LENGTH);
  };
  // (how files opened are put on the page: as a drop puts them, in free space near the middle of the view - this render's)
  const openedFiles = useRef<(files: OpenedFile[]) => Promise<void>>(async () => {});
  openedFiles.current = async (opened) => {
    // (opened onto a page with nothing on it: Save suggests the first file's name beside it, as for a file opened on a canvas of its own)
    askedNext();
    const blank = isBlankDocument(store.getState().writing());
    const opening = openingHere();
    for (const [i, f] of opened.entries()) {
      const put = () => openFilesAt([new File([f.bytes as BlobPart], f.name)], viewMiddle(), () => void put(), { path: f.path, free: true, opening });
      if ((await put()) && blank && i === 0) store.getState().markOpenedOver(f.path ?? f.name);
    }
  };
  useOfficeLink(officeId);

  const { gl, onCreated } = useCanvasSetup(active, camRef, domRef);

  // the plugins that fill the chemistry roles: their marks on the structure
  // and R/S on request; and clean-up, by Meno's own layout engine (chem/cleanUp)
  const store = useEditorStore();
  // (whether this workspace is still open: a name looked up from its Quick Add, answered after its tab was closed, is dropped)
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  // (how finely the canvas is drawn, as Settings has it: a change shows at once)
  const canvasRatio = useCanvasRatio();
  // (no menu over a talk)
  const talking = useEditor((s) => s.presenting != null);
  // (a page that holds nothing at all: its one quiet line - components/EmptyPageLine)
  const pageEmpty = useEditor(pageHoldsNothing);
  const comingOnto = useMemo(() => pageComing(store), [store]);
  // (and nothing chosen from Quick Add or begun on it is in hand: the page's line waits for it)
  const inHand = useEditor(thingInHand);
  // (nor anything on its way to it - a file opened, given or pasted being read: ui/views/onItsWay)
  const onItsWayHere = useWaitedFor(tabId);
  // (each frame its members' room, and what was let go over one eased out of it: as each pointer is let go - workflow/fitFrames)
  useEffect(() => store.getState().watchFrames(), [store]);
  // (a tab's own, unless it is a document's, holds texts opened while it is in front: ui/views/texts; a new one, with no name yet, is no file opened)
  useEffect(
    () =>
      takesTexts && officeId == null
        ? setTextTaker(tabId, (texts) => void (texts.every((t) => t.name) ? openingOn(store) : NO_OPENING).put(() => store.getState().addTexts(texts, textsPlace(store.getState(), texts, viewMiddleNow.current(), true))))
        : undefined,
    [takesTexts, officeId, tabId, store],
  );
  // (and PDFs and pictures opened, on its page where it is looked at: docs/PDF.md)
  useEffect(
    () => (takesPdfs && officeId == null ? setPdfTaker(tabId, (pdfs) => openingOn(store).put(() => putAndShown(store, () => store.getState().addPdfs(pdfs, freeNear.current(pdfsInRow(pdfs, { x: 0, y: 0 }, pointOfStyle(store.getState().docStyle)).map(pdfRoom)))))) : undefined),
    [takesPdfs, officeId, tabId, store],
  );
  useEffect(
    () =>
      takesPictures && officeId == null
        ? setPictureTaker(tabId, (pictures) => {
            const rooms = picturesInRow(pictures, { x: 0, y: 0 }, pointOfStyle(store.getState().docStyle)).map((p) => ({ x0: p.x - p.w / 2, y0: p.y - p.h / 2, x1: p.x + p.w / 2, y1: p.y + p.h / 2 }));
            void openingOn(store).put(() => putAndShown(store, () => store.getState().addPictures(pictures, freeNear.current(rooms))));
          })
        : undefined,
    [takesPictures, officeId, tabId, store],
  );
  // (and structures' files and calculations' outputs opened, as a drop on it puts them - on their way to it until they are there: ui/views/files)
  useEffect(
    () => (takesFiles && officeId == null ? setFileTaker(tabId, (files) => void whileOnItsWay(tabId, () => openedFiles.current(files))) : undefined),
    [takesFiles, officeId, tabId],
  );
  // What readers reading an output as well find, joined to each molecule
  // read from it as it comes - or as the molecule comes to stand here
  // (lib/calc/readings).
  const sources = useEditor((s) => s.molecules3d.map((m) => m.calc?.source?.sha256 ?? "").join(","));
  useEffect(() => {
    store.getState().joinReadings();
    return useReadings.subscribe(() => store.getState().joinReadings());
  }, [store, sources]);
  // (each change's effect on the configurations the drawing states, said by the mark of the structure it turned one in: configuration/watch -
  //  started here, by the canvas, never by the store, whose code the workers take in: the watcher asks the CIP's own worker)
  useEffect(() => {
    const doc = documentOf(store);
    return doc ? watchConfiguration(store, doc) : undefined;
  }, [store]);
  // (whether copies of one conformer are in a set whose geometries are new: measured off this thread, and its shares after it - workflow/copiesWatch)
  useEffect(() => {
    const doc = documentOf(store);
    return doc ? watchCopies(doc) : undefined;
  }, [store]);
  const procedures = useAppSettings((s) => s.procedures);
  const chem = useChem();
  // (a plugin's files besides its packages, as they come while it is set up)
  const chemShare = useDownloads((s) => (chem.state === "setting-up" ? s[chem.id] : undefined));
  const chemFetched = useFetched((s) => (chem.state === "setting-up" ? s[chem.id] : undefined));
  // (a plugin's kept files read through for their fingerprints, where that takes more than a moment: a model's weights - said, as setting up is)
  const checkingFiles = useCheckingFiles((s) => Object.values(s)[0]);
  const [chemError, setChemError] = useState<string | null>(null);
  // (a warning about a structure, tied to it: out of sight while an undo has it gone, back with a redo - utils/tiedSaying)
  const { shown: chemShown, asked: nextAsked, sayAbout, sayAboutMolecule, about: chemAbout, tells: chemTells } = useTiedSaying(documentOf(store), chemError, setChemError);
  // (what Meno or a program it runs failed at - a save, a print, a copy: in a line of its own till the same works - utils/tiedSaying)
  const { failed, sayFailed, works, dismiss: dismissFailed } = useFailedSaying();
  /** `run` done, or what it failed at said, as `at`: put away once the same is done and works. */
  const trying = useCallback((at: string, what: string, run: Promise<unknown>) => void run.then(() => works(at), (e: unknown) => sayFailed(at, `${what} failed: ${e instanceof Error ? e.message : String(e)}`)), [works, sayFailed]);
  /** A PDF printed: why it could not be is said till it is. */
  const printPdfNow = useCallback((p: { sha256: string; pages: Parameters<typeof printed>[1] }) => void printed(p.sha256, p.pages).then((said) => (said ? sayFailed(`print ${p.sha256}`, said) : works(`print ${p.sha256}`))), [sayFailed, works]);
  // (*Print…* on a print frame's menu: why it failed, said as a PDF's print says it)
  const printFrame = usePrintFrame(store, tabId, useCallback((said: string) => sayFailed("print frame", said), [sayFailed]), useCallback(() => works("print frame"), [works]));
  // (the next thing asked - a paste, a file opened or dropped, a structure typed or named: what could not be done of the one before, a file not
  //  read too, is said no longer)
  const askedNext = () => {
    nextAsked();
    dismissImportError();
  };
  useEffect(() => {
    if (dropping) nextAsked();
  }, [dropping, nextAsked]);
  /** A scheme's compounds, or a cycle's, numbered from `from`, and those that have no number said (utils/compoundNumbers `notNumberedSaid`). */
  const numberAndSay = useCallback(
    async (of: Numbered, from: number) => {
      // (the page as it is once they are known: numbered so, one step to undo)
      await compoundsAsked(store.getState(), of);
      store.getState().numberCompounds(of, from);
      const said = notNumberedInScheme(store.getState(), of);
      if (said) sayOfWorkspace({ id: "number-compounds", title: "Number compounds", text: said }, tabId, store);
    },
    [store, tabId],
  );
  /** The numbers in words that read as the compounds `of` and are not tied, for the line under *Number compounds* (utils/numbersFound): none, no line. */
  const numbersOffered = (of: Numbered): { found?: NumbersOffered } => {
    const st = store.getState();
    const page = { ...st, style: st.docStyle };
    const found = numbersFound(page, of);
    const left = "cycle" in of ? [] : schemesLeft(page).filter((s) => s.arrows.some((a) => of.includes(a))).flatMap((s) => s.left);
    if (!found.length && !left.length) return {};
    const done = (run: () => void) => () => (st.setOfferedNumbers([]), run());
    return {
      found: { count: found.length, tie: done(() => st.tieFound(found)), light: (on) => st.setOfferedNumbers(on ? found : []), ...(left.length ? { words: done(() => st.foundAreWords(left)) } : {}) },
    };
  };
  // (what a structure read from text leaves open, said about the centres it counts - lit while the pointer rests on the words, or said plainly
  //  where they are not on the page yet)
  const sayPutDown = useCallback(
    (read: Arrived, had: ReadonlySet<number>) => {
      const came = store.getState().model.atoms.filter((a) => !had.has(a.id));
      // (tied to it: gone as it is undone, deleted or drawn anew - utils/opensSaid `aboutPutDown`)
      const say = (words: string, { atoms, lit }: ReturnType<typeof aboutPutDown>) => sayAbout(words, atoms, { lit });
      const words = smilesSaid(read);
      if (words) say(words, aboutPutDown(came, undefined, read));
      void opensSaid(store, came.map((a) => a.id), read.opens, (open) => say(smilesSaid({ ...read, stereoOpen: open }), aboutPutDown(came, open, read)));
    },
    [store, sayAbout],
  );
  const [noticePointed, setNoticePointed] = useState(false);
  // (the words gone, or about nothing: no pointer on them any more)
  useEffect(() => {
    if (!chemAbout.length) setNoticePointed(false);
  }, [chemAbout]);
  // (a drag let go on this page and refused - a pair of chairs' junction that cannot be redrawn: said here, as a menu's refusal is)
  //  (only one refused since this page was shown: an older one is not said again)
  const dropSaid = useDropSaid();
  const dropSeen = useRef(dropSaid.asked);
  useEffect(() => {
    if (dropSaid.asked <= dropSeen.current) return;
    dropSeen.current = dropSaid.asked;
    if (dropSaid.on !== store) return;
    const said = dropSaid.said;
    setChemError(said);
    // (gone in a moment, or at the next gesture - unless another line has taken its place by then)
    return letDropSaidGo(store, () => setChemError((now) => (now === said ? null : now)), DROP_SAID_STAYS_MS);
  }, [dropSaid, store]);
  // (what the chemistry's line offers to do, where it offers something: a plugin chosen to read pictures, by name, where Meno read none -
  //  with the words it was offered beside, shown only while the line says them: another error put there lets it go)
  const [chemOffer, setChemOffer] = useState<{ what: string; run: () => void; beside: string | null } | null>(null);
  // (the role a chemistry asked of that no plugin here fills: what the line of its error offers plugins for)
  const offerRole = useRoleOffer((s) => s.role);
  // (what is being laid out for the chemist - a paste, a compound found, a Clean-up - said in the page's corner once it takes longer
  //  than a moment, each to be stopped there, and all let go of as the workspace closes: ./layingOut)
  const laying = useLayingOut();
  const { begun: layingBegun } = laying;
  const layingNow = layingLines(laying.shown);
  const arriving = layingNow.find((l) => l.what === "arriving");
  // (a Clean-up or a drawing made flat, one at a time: `cleaningNow`)
  const redrawn = layingNow.find((l) => l.what !== "arriving");
  const cleaningNow = useRef(false); // one clean-up at a time, keys included
  // (one that takes over a second, or a drawing made flat, is said there too)
  const { begin: beginCleaning, end: endCleaning, undone: cleaningUndone } = useCleanUpUnderWay(layingBegun, documentOf(store));
  const runCleanUp = useCallback(
    (aroundAtom: number | Iterable<number> | null, options: CleanUpOptions = CLEAN_UP_DEFAULTS, asked: CleanUpAsked = {}) => {
      if (cleaningNow.current) return;
      cleaningNow.current = true;
      setChemError(null);
      const shown = cleanedInView(store, camRef.current, domRef.current);
      // (what it says is said of the step it makes, and goes as that is undone)
      const made = stepWatched(documentOf(store), options === DRAWN_FLAT ? "draw flat" : "clean up");
      cleanUp(store, aroundAtom, options, { ...asked, stop: beginCleaning(options === DRAWN_FLAT ? "flat" : "clean-up") })
        .catch((e: unknown) => {
          // (what it left as drawn, named - the rest laid out: its own words, about those structures; every one changed under it by the
          //  chemist, nothing said; anything else, a failure)
          if (e instanceof CleanUpRefused || e instanceof NotAllAsAsked) return sayAbout(e.message, e.atoms, made());
          const said = failureSaid(e);
          // (of the structures asked, or of all that is drawn: gone with them)
          const { model } = store.getState();
          if (said) sayAbout(said, aroundAtom == null ? model.atoms.map((a) => a.id) : [...(typeof aroundAtom === "number" ? [aroundAtom] : aroundAtom)].flatMap((a) => [...fragmentOf(model, a)]), made());
        })
        .finally(() => {
          cleaningNow.current = false;
          endCleaning();
          shown();
        });
    },
    [store, sayAbout, camRef, domRef, beginCleaning, endCleaning],
  );
  // *Draw flat* on some rings: a structure each of whose rings asked keeps the flat drawing it was drawn as a chair from, the structure
  // the same since, given that drawing back - one step (projections/flatAgain); of the rest, a structure that keeps no other projection
  // laid out flat whole, as Clean-up's *Draw flat* lays it out; in one that keeps another, just those rings laid flat beside it, the rest
  // as drawn - one step (projections/flatBeside)
  const runFlat = useCallback(
    (asked: readonly (readonly number[])[]) => {
      const back = flatsGivenBack(store.getState().model, asked);
      if (back.made) {
        if (cleaningNow.current) return;
        setChemError(null);
        store.getState().giveFlatBack(back.made);
      }
      const rings = back.rest;
      if (!rings.length) return;
      const { whole, beside } = flatSplit(store.getState().model, rings);
      if (!beside.length) {
        if (whole.length) runCleanUp(whole.map((ids) => [...ids][0]), DRAWN_FLAT);
        return;
      }
      if (cleaningNow.current) return;
      cleaningNow.current = true;
      setChemError(null);
      drawnFlatOn(store, rings, beginCleaning("flat"))
        .then((said) => {
          if (said) sayAbout(said, rings.flat());
        })
        .catch((e: unknown) => {
          const said = failureSaid(e);
          if (said) sayAbout(said, rings.flat());
        })
        .finally(() => {
          cleaningNow.current = false;
          endCleaning();
        });
    },
    [store, runCleanUp, sayAbout, beginCleaning, endCleaning],
  );
  // The page in view, in world units: what the camera sees of it
  const viewBox = useCallback((): Box | null => {
    const cam = camRef.current;
    const el = domRef.current;
    if (!cam || !el || !cam.zoom) return null;
    const w = el.clientWidth / 2 / cam.zoom;
    const h = el.clientHeight / 2 / cam.zoom;
    // (the column over the canvas's right side hides what lies under it)
    const covered = store.getState().cover / cam.zoom;
    return { x0: cam.position.x - w, x1: cam.position.x + w - covered, y0: cam.position.y - h, y1: cam.position.y + h };
  }, [camRef, domRef]);
  // A run - Run, Run from here, Run all alike - and the sets its steps made shown once all have ended, where they are not seen
  // whole - as what is put down is shown (utils/viewShow) - only where the chemist has done nothing on the page since they asked
  // for it: no press, no key, the same selection, tab and view; else nothing moves and nothing is said (workflow/runShown). Where a
  // step still asks, its questions are kept in sight with them, or are what is shown
  const frontNow = useRef(active);
  frontNow.current = active;
  const pageNow = useCallback((): PageNow => {
    const st = store.getState();
    return { view: viewBox(), acts: actsSoFar(), selected: [st.sel, st.sel3d, st.selFlow], tab: frontNow.current, held: pressHeld(), typing: typing(host.active()) };
  }, [store, viewBox, host]);
  const runShown = useCallback(
    async (targets: readonly number[], run: () => Promise<void>) => {
      const ran = ranBy(wholeFlow(store.getState()), targets);
      const began = pageNow();
      await run();
      if (!untouchedSince(began, pageNow())) return;
      const box = shownAfterRun(store.getState(), ran, viewBox(), SHOWN_MARGIN / (camRef.current?.zoom || 1));
      if (box) store.getState().requestShow(box);
    },
    [store, pageNow, viewBox, camRef],
  );
  const runAllShown = () => runShown(allToRun(wholeFlow(store.getState())), () => store.getState().runAll());
  // a talk given from the slide that is most nearly what is seen (docs/PRESENTING.md)
  const presentHere = useCallback(() => {
    const st = store.getState();
    const seen = viewBox();
    st.present(seen ? Math.max(0, slideInView(talkOf(st.slides), seen)) : 0);
  }, [store, viewBox]);
  // Structures read from coordinates - pasted, or selected in a PDF or a text (lib/io/coordinates) - shown before they are
  // placed in 3D, where they were asked for, as a set named for where they came from (`named`: the PDF's name and pages, the
  // text's, or a paste's); a paste's text may go on the page as words instead (`asText`)
  const [coords, setCoords] = useState<{ structures: CoordinateStructure[]; at: { x: number; y: number }; source: string; named: string; asText?: () => void } | null>(null);
  // A list of SMILES pasted, shown before it is placed as a set, or pasted as text (utils/smilesList); `n`, its card's own where one comes over another
  const [listed, setListed] = useState<{ list: SmilesList; at: { x: number; y: number }; asText: () => void; n: number } | null>(null);
  // Structures made in 3D (chem/make3d): asked first about what their
  // drawing leaves open, then their conformers made and risen out of them
  /** The cell a table's menu was opened on, where it is now (utils/tableMenu). */
  const tableCell = useRef<{ menu: object; at: { row: number; column: number } } | null>(null);
  const [ask3d, setAsk3d] = useState<{ blocks: Block[]; open: Open[]; replacing?: Molecule3D } | null>(null);
  // (what the plugin is doing for it, said meanwhile)
  const [working3d, setWorking3d] = useState<string | null>(null);
  // (*Slides as PDF…*, on a slide's menu and on the save icon's: what was left out, or why there is none, said likewise)
  const writeSlides = useSlidesPdf(store, setChemError, setWorking3d, sayFailed, works);
  useEffect(() => (givesTalk ? setSlidesPdf(tabId, () => (talkOf(store.getState().slides).length ? () => void writeSlides() : undefined)) : undefined), [givesTalk, tabId, store, writeSlides]);
  // (a large copy being made: said, as the other work in hand is)
  const copyingShown = useCopyingShown();
  // (structures being made in 3D: since when, and how to stop it - what the plugin was asked for it let go of, nothing added)
  const [making3d, setMaking3d] = useState<number | null>(null);
  const stop3d = useRef<(() => void) | null>(null);
  // (while one is being made and none of it is on the page yet: an undo then stops the making, and takes nothing of the drawing)
  const landing3d = useRef<(() => void) | null>(null);
  // (how many 3D structures were made this session: each one's key - what its search goes on to bring joins its step)
  const madeCount = useRef(0);
  // (how many have been asked: the latest says how it is getting on)
  const builds3d = useRef(0);
  // (how a search going on, its 3D structure on the page, is stopped: by the next one asked, as by Stop)
  const searching3d = useRef<(() => void) | null>(null);
  // A drawn reaction's atom map, made off the drawing's thread - said
  // meanwhile, and stoppable - and kept on its arrow (chem/useAtomMaps)
  const atomMaps = useAtomMaps(store, setChemError, sayAbout, sayAboutMolecule, tabId);
  // a molecule's bond orders sought from its shape as it comes in, where they
  // are unknown; and those given from a SMILES, asked for on its ligand
  useBondOrders();
  const [givingOrders, setGivingOrders] = useState<{ id: number; atom: number | null } | null>(null);
  // its ligand's hydrogens, the ones its file leaves out, added as the chemist chooses how it is protonated - as one undo step
  const [protonating, setProtonating] = useState<Protonation | null>(null);
  // (each time it is asked for, a card of its own: nothing chosen for one molecule carried to another)
  const [protonatingTurn, setProtonatingTurn] = useState(0);
  // (where that card, or the one for a PDB entry's chains, stands: beside what it asks about, as it is seen when it opens)
  const [hydrogensAt, setHydrogensAt] = useState<CardBeside | undefined>(undefined);
  // (while a card's hydrogens are being added, no other card: those would be added after it had gone)
  const [addingHydrogens, setAddingHydrogens] = useState(false);
  const adding = useRef(false);
  useEffect(() => {
    adding.current = addingHydrogens;
  }, [addingHydrogens]);
  const markProtonated = useCallback((atoms: number[] | null) => useProtonationMark.on(store).getState().mark(atoms && protonating ? { id: protonating.id, atoms, on: store } : null), [store, protonating]);
  // a PDB entry's chains' hydrogens, added as the chemist chooses, kind of residue by kind of residue - as one undo step
  const [askingChains, setAskingChains] = useState<ChainsAsked | null>(null);
  // (while they are being worked out and none is on the page yet: how it is ended - by an undo, which takes nothing else, or by the card let go)
  const landingChains = useRef<(() => void) | null>(null);
  const letChainsGo = useCallback(() => {
    landingChains.current?.();
    setAskingChains(null);
  }, []);
  const markChains = useCallback((atoms: number[] | null) => useProtonationMark.on(store).getState().mark(atoms && askingChains ? { id: askingChains.id, atoms, on: store } : null), [store, askingChains]);
  // a PDB entry's residues given their orders from the wwPDB's dictionary - as one undo step
  const lookUpComponents = useCallback(
    async (id: number) => {
      setWorking3d("Looking up chemical components…");
      setChemError(null);
      try {
        const r = await ordersFromDictionary(store, id);
        if (r && !r.given) sayAboutMolecule("No residue of this entry is in the CCD as the entry draws it.", id);
      } catch (e: unknown) {
        sayAboutMolecule(`The CCD could not be looked up: ${e instanceof Error ? e.message : String(e)}`, id);
      } finally {
        setWorking3d(null);
      }
    },
    [store, sayAboutMolecule],
  );
  const build3d = useCallback(
    async (blocks: Block[], isomers: "one" | "all", replacing?: Molecule3D, since?: number, outer?: AbortSignal) => {
      // (a search going on from one made before: stopped, what it brought kept, before this one asks the same plugin)
      searching3d.current?.();
      setWorking3d("Making the 3D structure…");
      setChemError(null);
      // (stopped: what the plugin was asked for them let go of - the worker on it stopped, and started afresh for what else
      //  waits on it - and nothing added; or, once they are on the page and their search goes on, the search ended there, what
      //  it brought kept. What else the plugin was asked goes on: lib/plugins/process)
      let stopped = false;
      const stop = new AbortController();
      const halt = () => {
        stopped = true;
        stop.abort();
      };
      // (this one the latest asked: only it says how it is getting on, and only it is stopped by Stop - or by what asked it, an atom map's)
      const mine = ++builds3d.current;
      stop3d.current = halt;
      if (outer?.aborted) halt();
      outer?.addEventListener("abort", halt, { once: true });
      landing3d.current = () => {
        stop3d.current?.();
        if (builds3d.current === mine) {
          landing3d.current = null;
          setMaking3d(null);
          setWorking3d(null);
        }
      };
      // (each block's search that goes on after its first round, and where its stereoisomers stand among those made)
      const growths: { growth: Growth; block: Block; several: boolean; from: number; window3d: number }[] = [];
      // (a search goes on while its molecules are on the page: an undo that took them away, or a 3D structure made again, ends it)
      let gone = () => false;
      // (on the page: what fails after is its search's, not its making's)
      let on3d: readonly number[] = [];
      let unlisten = () => {};
      setMaking3d(since ?? Date.now());
      try {
        // (the plugins' workers, and the options the conformers plugin takes, as chosen in Settings, Chemistry, on its 3D card - as a
        //  conversation's 3D structure asks them: chem/asked3d)
        const { chem, stereo, options, draws } = await asked3d(stop.signal);
        const making = part("cleaning") ?? (await cleaningThere());
        type Rising = Parameters<ReturnType<typeof store.getState>["riseMolecules3d"]>[0][number];
        // (each made, where it rises from - put where it comes to rest once all are made)
        const rising: (Omit<Rising, "m"> & { m: Omit<Rising["m"], "at"> })[] = [];
        const look3d = style3dOf(store.getState());
        // (each drawing's molecules, turned to lie over it, and how many notes the most of them says: placed together once all are made)
        const fromDrawings: { block: Block; turned: Turned[]; notes: number }[] = [];
        for (const block of blocks) {
          if (stopped) return;
          // (within the window Settings gives: a workflow's conformer step keeps every one - make3d withinWindow)
          const window3d = useAppSettings.getState().chemistry.window3d ?? WINDOW_3D;
          // (as many as the molecule needs, in rounds, where its plugin's search takes draws: given a window first - make3d pageRounds)
          const chosen = useAppSettings.getState().chemistry;
          const rounds = making.pageRounds(block, chosen, draws);
          if (rounds && "needs" in rounds) throw new Error(rounds.needs);
          // (in rounds: shown once each has had its first, the rest going on after - docs/WORKSPACE.md, *As its search goes on*)
          const growth = rounds ? await making.conformersGrowing(chem, stereo, block, isomers, options, useAppSettings.getState(), rounds, () => stopped || gone()) : null;
          if (growth) growths.push({ growth, block, several: growth.first.length > 1, from: rising.length, window3d });
          const isomersMade = (growth ? growth.first : await making.conformersOnPage(chem, stereo, block, isomers, options, useAppSettings.getState(), rounds)).map((c) => making.withinWindow(c, window3d));
          // (several stereoisomers: their R and S shown, to tell them apart)
          const ms = isomersMade.map((c) => making.moleculeOf(c, block, isomersMade.length > 1));
          const model = store.getState().model;
          const turned = ms.map((m) => making.turnedOver(m, model, look3d));
          // (each with its chip under it and its notes' mark to its right: seen whole only with them - utils/fitExtent `madeRoom`)
          const notes = Math.max(0, ...ms.map((m) => {
            const placed = { ...m, id: 0, at: { x: 0, y: 0 } };
            return notesOf(placed, solidOf(placed, look3d), lookOf(m)).length;
          }));
          fromDrawings.push({ block, turned, notes });
          ms.forEach((m, i) => rising.push({ m, turn: turned[i].turn, from: turned[i].start, flat: turned[i].flat }));
        }
        if (stopped) return;
        // each beside its own drawing, in the order the drawings stand in,
        // where they can be seen as the view is now, clear of what is on
        // the page - or, made again, where the one made before stood
        // (chem/besideDrawings, docs/WORKSPACE.md *Beside its drawing*)
        const rows = replacing
          ? { at: fromDrawings.map((d) => making.rowFrom(d.turned, replacing.at)), inView: true, box: null }
          : placeBeside(
              fromDrawings.map((d) => ({ drawing: boxOf(d.block.drawn ?? d.block.part), items: d.turned })),
              viewBox(),
              {
                eyeHeight: camRef.current ? eyeOf(camRef.current)?.z : undefined,
                taken: takenBy3d(store.getState(), styleOf(store.getState().docStyle), blocks),
                room: madeRoom(Math.max(0, ...fromDrawings.map((d) => d.notes))),
              },
            );
        const ats = rows.at.flat();
        const made: Rising[] = rising.map((x, i) => ({ ...x, m: { ...x.m, at: ats[i] } }));
        // (where the rows made lie: shown, where they are not seen whole - utils/viewShow)
        const made3d = rows.box;
        const allInView = rows.inView;
        // (the structure changed meanwhile - an undo took it away - nothing is added)
        if (!blocksStill(blocks, store.getState().model)) {
          setChemError("The drawing changed while its 3D structure was being made, so none was added.");
          return;
        }
        // (made with a key where a search goes on, so that what it brings joins this step where nothing came between)
        const key = `made3d:${++madeCount.current}`;
        // (where a search goes on, the document holds its first round said cut short - what it is, should the search end with
        //  nothing written: an undo, an edit, a failure - and the page shows it searching on: workspace `cutShort`)
        const growing = new Set(growths.flatMap((g) => g.growth.first.map((_, k) => g.from + k)));
        const ids = store.getState().riseMolecules3d(
          made.map((x, i) => (growing.has(i) && x.m.made ? { ...x, m: { ...x.m, made: cutShort(x.m.made) } } : x)),
          replacing ? [replacing.id] : [],
          growths.length ? key : undefined,
        );
        // (on the page: an undo now takes this step away, as it does any other)
        if (builds3d.current === mine) landing3d.current = null;
        // (with no room for them in view, the view eases to take them in with the drawing they were made from - along, or
        //  out as little as needed; where they are seen whole, it stays: utils/viewShow)
        if (!allInView && made3d) store.getState().requestShow(shownWith(blocks.map((b) => boxOf(b.drawn ?? b.part)), made3d));
        if (!growths.length) return;
        // (each stereoisomer's search goes on, in turn: what it brings shown as it lands, over what the page holds - the view's
        //  until it ends, then written into the document once - docs/WORKSPACE.md, *As its search goes on*)
        const idsOf = (g: (typeof growths)[number]) => g.growth.first.map((_, k) => ids[g.from + k]);
        const grownOf = (m: Omit<Molecule3D, "id" | "at">): Grown3D => ({ atoms: m.atoms, frames: m.frames, energies: m.energies, made: m.made, symmetryNumbers: m.symmetryNumbers });
        for (const g of growths) idsOf(g).forEach((id, k) => store.getState().startGrowing3d(id, grownOf(made[g.from + k].m), key));
        gone = () => growths.every((g) => idsOf(g).every((id) => !store.getState().growing3d[id]));
        setWorking3d("Searching for more conformers…");
        // (an undo that took them away ends the search there and then: its sign goes at once, not when the round in hand ends)
        const settled = new Set<number>();
        unlisten = onSearchEnded(store, growths.flatMap(idsOf), () => {
          // (ended by the search's own finish: nothing more. Ended from outside - an undo, an edit - its round in hand is let go of,
          //  the worker on it with it, so that the next 3D structure asked is not kept waiting on it)
          if (growths.flatMap(idsOf).every((id) => settled.has(id))) return;
          halt();
          if (builds3d.current !== mine) return;
          setMaking3d(null);
          setWorking3d(null);
        });
        // (stopped by the next asked as it gets to its next round, what it brought kept: the plugin it asks is left to them both)
        searching3d.current = () => {
          stopped = true;
        };
        on3d = growths.flatMap(idsOf);
        await making.growOn(
          growths.map((g) => ({ growth: g.growth, ids: idsOf(g), shownAs: (c: Conformers) => grownOf(making.moleculeOf(making.withinWindow(c, g.window3d), g.block, g.several)) })),
          {
            grow: (id, grown) => store.getState().grow3d(id, grown),
            settle: (id) => {
              settled.add(id);
              store.getState().settleGrown3d(id);
            },
          },
        );
      } catch (e: unknown) {
        const why = e instanceof Error ? e.message : String(e);
        if (stopped) return;
        // (of the molecules it searched for, or of the drawing: gone with them)
        if (on3d.length) sayAboutMolecule(`The search for more conformers stopped: ${why}`, on3d);
        else sayAbout(`No 3D structure could be made: ${why}`, blocks.flatMap((b) => b.atoms));
      } finally {
        // (every search let go, its worker with it: ended, or never on the page - stopped, the drawing changed, a failure)
        unlisten();
        outer?.removeEventListener("abort", halt);
        for (const g of growths) g.growth.drop();
        if (builds3d.current === mine) {
          searching3d.current = null;
          stop3d.current = null;
          landing3d.current = null;
          setMaking3d(null);
          setWorking3d(null);
        }
      }
    },
    [store, viewBox, camRef, sayAbout, sayAboutMolecule],
  );
  // (a structure given its molecule in 3D beside it, one conformer: before a map between structures is made of it, chem/useAtomMaps)
  const place3d = useCallback((atoms: number[], signal: AbortSignal) => build3d(blocksOf(store.getState().model, atoms), "one", undefined, undefined, signal), [build3d, store]);
  const make3d = useCallback(
    async (around: Iterable<number>, replacing?: Molecule3D) => {
      // (said from the press, before any of the work for it: what the plugin is asked about the structure's stereo can take long, and
      //  the page is let paint the sign first. An undo, or Stop, meanwhile ends it - `cancelled` - and nothing is added)
      const since = Date.now();
      const mine = ++builds3d.current;
      const sign = beforeLanding(() => {
        if (builds3d.current !== mine) return;
        stop3d.current = null;
        landing3d.current = null;
        setMaking3d(null);
        setWorking3d(null);
      });
      const done = sign.clear;
      // (Stop and an undo end it alike: the sign gone at once, nothing added)
      stop3d.current = sign.end;
      landing3d.current = sign.end;
      setWorking3d("Making the 3D structure…");
      setMaking3d(since);
      await afterPaint();
      if (sign.cancelled()) return;
      // (made again: what the drawing leaves open, as the one before has it)
      const model = store.getState().model;
      const blocks = blocksOf(model, around).map((b) =>
        replacing ? { ...b, like: likeOf(b, replacing) } : b,
      );
      // (a bare atom - Na+, Cl- - left out, and the chemist told: alone, that it has none; beside others made, which)
      const bare = bareAtomsOf(model, around);
      if (!blocks.length) {
        if (bare.length) sayAbout(bareWords(bare, false), bare.map((a) => a.id));
        done();
        return;
      }
      setChemError(null);
      if (bare.length) sayOfWorkspace({ id: "bare-3d", title: "3D structure", text: bareWords(bare, true) }, tabId, store);
      // (a projection drawn as a conformation: its configuration is taken, the conformation is not - the maintainer's ruling)
      // (not Meno's own chair of a sugar, in the chair it draws: a standard drawing, no conformation chosen)
      if (blocks.some((b) => isProjection(model, new Set(b.atoms)) && !onlyStandardSugarChairs(model, new Set(b.atoms)))) sayOfWorkspace({ id: "projection-3d", title: "3D structure", text: "Made from the drawing's configuration. The conformation is not taken from the drawing." }, tabId, store);
      try {
        // (a structure in 3D is what is asked for: said first, where nothing here makes one - chem/asked3d)
        await makes3d();
        const chem = stereoAsked();
        const open = await Promise.all(
          blocks.map(async (b) =>
            openIn(b, await isomersToMake(chem, b.molblock, b.like, "all")),
          ),
        );
        if (sign.cancelled()) return;
        // (stereo drawn without a configuration: asked what to make first)
        // (or drawn in a group with more than one half: asked the same - chem/make3d `asksFirst`)
        if (open.some(asksFirst)) {
          setAsk3d({ blocks, open, replacing });
          done();
        } else await build3d(blocks, "one", replacing, since);
      } catch (e: unknown) {
        if (sign.cancelled()) return;
        done();
        sayAbout(`No 3D structure could be made: ${e instanceof Error ? e.message : String(e)}`, blocks.flatMap((b) => b.atoms));
      }
    },
    [store, build3d, sayAbout, tabId],
  );
  // A molecule in 3D made again from its drawing, which has changed since:
  // in its place, as one undo step
  const remake3d = useCallback(
    (id: number) => {
      const { molecules3d: ms, model: m } = store.getState();
      const mol = ms.find((x) => x.id === id);
      const present = new Set(m.atoms.map((a) => a.id));
      const atoms = (mol?.drawnFrom ?? []).filter((a): a is number => a != null && present.has(a));
      if (mol && atoms.length) void make3d(atoms, mol);
    },
    [store, make3d],
  );
  // A molecule in 3D drawn as a formula beside it - by Meno's engine, from
  // the frame it shows - and tied to it, as one undo step
  const drawFormula = useCallback(
    async (id: number) => {
      const st = store.getState();
      const mol = st.molecules3d.find((x) => x.id === id);
      if (!mol) return;
      setWorking3d("Drawing the formula…");
      setChemError(null);
      try {
        // (laid out in the drawing's style, as Clean-up lays it out)
        const style = styleOf(st.docStyle);
        const making = part("cleaning") ?? (await cleaningThere());
        const { model: formula, link, ...told } = await making.formulaOf(() => chosenWorker("drawing"), mol, st.frames3d[id] ?? 0, style);
        const placed = centredAt(formula, making.formulaPlace(mol, formula, style3dOf(store.getState())));
        store.getState().drawFormula3d(id, placed, link);
        // (the atoms whose bonds' orders its places do not tell for certain: selected on the drawing, and said)
        const drawnFrom = store.getState().molecules3d.find((x) => x.id === id)?.drawnFrom;
        const uncertain = new Set(told.doubtful.flatMap((i) => drawnFrom?.[i] ?? []));
        if (uncertain.size) {
          store.getState().clearSel();
          store.getState().setSel({ atoms: uncertain, bonds: new Set(store.getState().model.bonds.filter((b) => uncertain.has(b.a) && uncertain.has(b.b)).map((b) => b.id)) });
        }
        // (said of the drawing, so gone with it as it is undone: utils/tiedSaying)
        const say = formulaSaid(mol, told);
        if (say) sayAbout(say, (drawnFrom ?? []).filter((a): a is number => a != null), { tells: onlyAdded(told) });
        // (shown: the view moved to take it in, where it is not seen whole - utils/viewShow)
        const box = addedBox(Number.NEGATIVE_INFINITY, placed);
        if (box) store.getState().requestShow(box);
      } catch (err: unknown) {
        // (the plugin chosen for it, in its words)
        const e = filledByMeno("drawing") ? err : chosenFailed(err, "drawing", "formula");
        // (said of the molecule, so gone with it as an undo takes it away)
        sayAboutMolecule(`The formula could not be drawn: ${e instanceof Error ? e.message : String(e)}`, id);
      } finally {
        setWorking3d(null);
      }
    },
    [store, sayAbout, sayAboutMolecule],
  );
  // A molecule in 3D turned to lie as its drawing does, as it did as it rose
  const turnLikeDrawing = useCallback(
    (id: number) => {
      const st = store.getState();
      const mol = st.molecules3d.find((x) => x.id === id);
      if (!mol?.drawnFrom) return;
      const solid = solidOf(mol, style3dOf(store.getState()));
      const places = solid.frames[frameOf(solid, st.frames3d[id])];
      const byId = new Map(st.model.atoms.map((a) => [a.id, a]));
      const from: number[] = [];
      const to: number[] = [];
      mol.drawnFrom.forEach((aid, i) => {
        const a = aid == null ? undefined : byId.get(aid);
        if (!a) return;
        from.push(places[3 * i], places[3 * i + 1], places[3 * i + 2]);
        to.push(a.x, a.y);
      });
      if (to.length >= 4) st.setTurn3d(id, turnOnto(from, to));
    },
    [store],
  );
  // What is under the pointer is what a key acts on: Delete deletes it, and
  // the clean-up key cleans up the structure it is in (everything, when the
  // pointer is on nothing) - unless something is selected: then the keys
  // act on the selection, and the structures it is in.
  const hoveredPart = useCallback((): MenuTarget["kind"] | null => {
    const { hovered } = store.getState();
    return hovered.atomId != null
      ? "atom"
      : hovered.bondId != null
        ? "bond"
        : null;
  }, [store]);
  const structureAt = useCallback(
    (kind: MenuTarget["kind"] | null, id: number | null) => {
      if (kind === "atom" || kind === "ring") return id;
      const { model: m } = store.getState();
      return m.bonds.find((b) => b.id === id)?.a ?? null;
    },
    [store],
  );
  const deletePart = useCallback(
    (kind: MenuTarget["kind"], id: number) => {
      const st = store.getState();
      if (st.labelEdit.active || st.moveDrag.active || st.extend.active) return;
      if (kind === "atom") st.deleteAtom(id);
      else st.deleteBond(id);
    },
    [store],
  );
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  // (its menu offers Read as structure)
  const edited = usePageUse() === "edited";
  useAhead("pictureReading", menu?.kind === "picture" && edited);
  // (the menus of what is drawn, of a molecule in 3D and of the page offer Clean up and what makes the one of the other)
  useAhead("cleaning", !!menu && (menu.kind == null || menu.kind === "molecule3d") && edited);
  // (an arrow's menu, and the page's own, offer the styles' panel)
  useAhead("looks", (menu?.kind === "arrow" || (!!menu && menu.kind == null && menu.selection !== "here")) && edited);
  // (the page's own offers New text file; a slide's its steps, and a set's its table, in the column)
  useAhead("column", ((!!menu && menu.kind == null && menu.selection !== "here") || menu?.kind === "slide" || menu?.kind === "set") && edited);
  // (a selection's offers it as a workflow's input)
  useAhead("workflow", menu?.selection === "here" && edited);
  // (a selection's offers a slide and a print frame about it)
  useAhead("presenting", menu?.selection === "here" && edited);
  // (a molecule's in 3D, and a selection's, offer Render where a plugin renders)
  useAhead("renders", (menu?.kind === "molecule3d" || menu?.selection === "here") && edited && !!renderer());
  // (a part asked for by a gesture and not to be had: said by the page's mark)
  useEffect(() => saidOn(store, setChemError), [store]);
  // (the drawing, for what is said of it round the canvas - a menu's rows, a question's structure. The frames of a gesture are the canvas's
  //  own, each of its layers following the drawing itself: the page round them waits for the gesture to end, unless a menu or a question
  //  open over it goes by the drawing - rendered at each frame, it rendered every layer again with it)
  const drawing = useRef<Model | null>(null);
  const model = useEditor((s) => (drawing.current && !menu && !ask3d && (s.panHold.active || s.moveDrag.active) ? drawing.current : s.model));
  drawing.current = model;
  // (the question goes with its structure: an undo taking it away shuts it,
  // as a colour card or a panel goes with what it is for)
  useEffect(() => {
    if (ask3d && !blocksStill(ask3d.blocks, model)) setAsk3d(null);
  }, [ask3d, model]);
  // (while a menu is open, what its rows say of the thing follows the thing: a choice made in it - the menu kept open - said at once;
  //  the drawing and the molecules in 3D are followed already)
  useEditor((s) => (menu ? s.arrows : null));
  useEditor((s) => (menu ? s.captions : null));
  useEditor((s) => (menu ? s.shapes : null));
  useEditor((s) => (menu ? s.cycles : null));
  useEditor((s) => (menu ? s.relations : null));
  // (R/S and E/Z: what the menu's item acts on and its words, worked out once as the menu opens - so the words read are what is done, whatever
  //  changes while it is open: utils/stereoShown)
  const stereoAtMenu = useMemo(() => (menu ? stereoItemFor(store.getState(), menu) : null), [menu, store]);
  // (the structures selected, each whole, whose properties its item shows or hides: utils/propertiesShown)
  const propertiesAtMenu = useMemo(() => (menu ? propertiesOf(store.getState().model, store.getState().sel.atoms) : null), [menu, store]);
  // (*Join as conformers*: the molecules selected it is offered for - one compound, or not yet known not to be - worked out once as the
  //  menu opens, so that its item keeps its place while the menu is open, whatever is answered meanwhile: utils/asConformers)
  const joinIds = useMemo(() => (menu ? joinOffered(store.getState().molecules3d, store.getState().sel3d, menu) : []), [menu, store]);
  // (what the author of the PDF its menu is of allows of printing: found as the menu opens)
  usePrinting(menu?.kind === "pdf" ? store.getState().pdfs.find((x) => x.id === menu.id)?.sha256 : undefined);
  // a colour card opened from a menu, where the menu was (ColourCard)
  // (a card for a new PDF made from one held: its pages numbered, or put in order - docs/PDF.md, *A new PDF from pages*)
  const [pdfCard, setPdfCard] = useState<{ kind: "numbers" | "pages"; id: number; x: number; y: number; within: { width: number; height: number } } | null>(null);
  const [colourCard, setColourCard] = useState<{ target: ColourTarget; x: number; y: number; within: { width: number; height: number } } | null>(null);
  // the card of sizes for words on the page, where their menu was (docs/EDITOR-2D.md, *Text*)
  // the card of a rectangle's corners, where its menu was (docs/PRESENTING.md, *Shapes*)
  const [cornersCard, setCornersCard] = useState<{ id: number; x: number; y: number; within: { width: number; height: number } } | null>(null);
  // the field to look for words in the PDFs, opened at the column's top on
  // the PDF it shows - or the one under the pointer, or read there, or the
  // first - with the words selected in it, if any
  const openFind = useCallback(() => {
    const st = store.getState();
    if (!st.pdfs.length) return;
    const shown = st.textsOpen && st.pdfShown != null ? st.pdfShown : null;
    const target = shown ?? st.hoveredPdf ?? st.pdfs.find((p) => p.reading)?.id ?? st.pdfs[0].id;
    if (shown !== target) st.readPdf(target);
    const sel = st.pdfSel;
    const pdf = selects(sel) ? st.pdfs.find((p) => p.id === sel.id) : undefined;
    const open = (q: string) => {
      const now = store.getState().pdfFind;
      if (!now) store.getState().setPdfFind({ q, all: false, found: [], now: 0, busy: false });
      else if (q && q !== now.q) void runFind(store, q, now.all);
      // (the field, there already, given the keys)
      window.setTimeout(() => document.querySelector<HTMLInputElement>("[data-pdf-find]")?.focus(), 0);
    };
    if (sel && pdf) void selectedWords(sel, pdf).then((w) => open(w.slice(0, 200)));
    else open(st.pdfFind?.q ?? "");
  }, [store]);
  // where words taken out of a PDF came from, shown: the PDF read in the
  // column, gone to there, the words marked for a moment
  const showWordsFrom = useCallback(
    (id: number, from: WordsFrom) => {
      const st = store.getState();
      const pdf = st.pdfs.find((p) => p.id === id);
      if (!pdf) return;
      if (!(st.textsOpen && st.pdfShown === id)) st.readPdf(id);
      void textOf(pdf.sha256, from.from.page).then((t) => {
        const y = marksBetween(t, from.from.at, from.from.page === from.to.page ? from.to.at : t.codes.length)[0]?.[1] ?? null;
        readerOf(store).goToWhenRead(id, from.from.page, y, 0.3);
        store.getState().setPdfFlash({ id, from: from.from, to: from.to, start: performance.now() });
      });
    },
    [store],
  );
  // where a picture cut out of a PDF came from, shown: the PDF read in the
  // column, gone to there, the box marked for a moment
  const showBoxFrom = useCallback(
    (id: number, from: PictureFrom) => {
      const st = store.getState();
      if (!st.pdfs.some((p) => p.id === id)) return;
      if (!(st.textsOpen && st.pdfShown === id)) st.readPdf(id);
      readerOf(store).goToWhenRead(id, from.page, from.box[1], 0.3);
      const at = { page: from.page, at: 0 };
      st.setPdfFlash({ id, from: at, to: at, start: performance.now(), box: from.box });
    },
    [store],
  );
  // words selected in a PDF copied, as they read (utils/pdfSelection)
  const copyWords = useCallback(
    () =>
      copying(async () => {
        const st = store.getState();
        const sel = st.pdfSel;
        const pdf = selects(sel) ? st.pdfs.find((p) => p.id === sel.id) : undefined;
        if (!sel || !pdf) return;
        const words = await selectedText(sel, pdf);
        if (words) await writeClipboard([{ flavor: "text", text: words }]);
      }),
    [store],
  );
  // where words taken out of a PDF are let go (components/wordsDrag)
  useEffect(() => {
    setCanvasPlace(store, { canvas: () => domRef.current, worldAt: (x, y) => clientToWorld(x, y) });
    // (and why a structure picked from a PDF was not taken, said where the chemistry's notices are: components/structureDrag)
    setStructureSay(store, setChemError);
    return () => {
      setCanvasPlace(store, null);
      setStructureSay(store, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);
  // a menu asked for from outside the canvas, where it was right-clicked: a PDF's, by the column it is read in; a structure's
  // or a molecule in 3D's, by its mark (NotesMark3D); a conversation's, by its frame (conversation/ConversationFrames)
  const menuAsk = useEditor((s) => s.menuAsk);
  useEffect(() => {
    if (!menuAsk) return;
    store.getState().askPdfMenu(null);
    const box = dropRef.current?.getBoundingClientRect();
    if (!box) return;
    setMenu({
      kind: menuAsk.kind ?? "pdf",
      id: menuAsk.id,
      selection: "none",
      // (a molecule in 3D's, asked by its mark: its own menu, it selected - utils/menuOn3d)
      ...(menuAsk.kind === "molecule3d" ? wholeOn3d(store, menuAsk.id) : {}),
      // (a PDF's, right-clicked on a link in the column: the link, for its row)
      ...(menuAsk.link ? { link: menuAsk.link } : {}),
      // (the one asked for in the column says no kind: over the column, where it was asked for)
      ...(menuAsk.kind ? {} : { overColumn: true }),
      at: pasteTarget(),
      x: menuAsk.clientX - box.left,
      y: menuAsk.clientY - box.top,
      within: { width: box.width, height: box.height },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuAsk]);
  /** A flow being saved as a procedure: its parts, asking for its name. */
  const [naming, setNaming] = useState<FlowParts | null>(null);
  // Copy, cut and paste, by the keys and from the menu
  /** The structures coordinates on a PDF's pages hold - read where each word lies - shown before they are placed; none, said so. */
  const structuresFrom = async (pages: Promise<PlacedPage[]>, source: string, from: number, to: number, at: { x: number; y: number }) => {
    const structures = readCoordinates(textOfPages(await pages), quotedTables());
    const named = `${source}, ${from === to ? `p. ${from + 1}` : `pp. ${from + 1}\u2013${to + 1}`}`;
    if (structures.length) setCoords({ structures, at, source, named });
    else setChemError("There are no coordinates in what is selected.");
  };
  /**
   * A calculation's output in a text - pasted whole in Quick Add, or a
   * text's chosen from its menu - read as one opened is, by its reader
   * (chem/fromClipboard `structureInOutput`), and put down at `at`, as a
   * paste of it is; what a plugin not added reads said so, naming it.
   * `byItself`: `at` is the middle of the view, no place of the person's.
   */
  const putOutput = async (text: string, source: string, at: { x: number; y: number }, byItself = false) => {
    const kind = outputKindIn(text);
    if (!kind) return;
    askedNext();
    try {
      const found = await structureInOutput(text, kind, source);
      if (!found || (!found.atoms.length && !found.molecules3d?.length)) return void setChemError(`Nothing in ${source} reads as a structure.`);
      // (in free space near where it was asked for, never in a conversation's frame)
      const st = store.getState();
      const style = styleOf(st.docStyle);
      st.pasteModel(centredAt(found, (byItself ? roomByItself : freeRoomFor)(st, drawnFoot(centredAt(found, at), at, style, byItself), at, style)), "add structure");
      const said = leftOutSaid(found.leftOut, "copy");
      if (said) setChemError(said);
    } catch (e) {
      // (what a plugin not added reads: said as Open says it, which names it already - "Pasted text (ORCA output): ... would read it.")
      setChemError(e instanceof NotRead ? e.message : `${source} could not be read: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  // (3D structures, from the menu on a text in the column: shown here, while this workspace is in front)
  useEffect(() => {
    if (!active) return;
    const textMenu = useTextMenu.on(store).getState();
    textMenu.takeStructures((structures, source) => setCoords({ structures, at: viewMiddle(), source, named: source }));
    textMenu.takeOutput((text, source) => void putOutput(text, source, viewMiddle(), true));
    return () => {
      textMenu.takeStructures(null);
      textMenu.takeOutput(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  const clip = useClipboardActions(store, (words, about, lit) => sayAbout(words, about ?? [], { lit }), given.has("files") ? (files, at, unpointed) => openFilesAt(files, at, undefined, { unpointed, pasted: true }) : undefined, !given.has("molecules") ? undefined : (structures, at, unpointed) =>
    setCoords({
      structures,
      at,
      source: "Pasted text",
      named: "Pasted structures",
      asText: () => {
        // (as words pasted go: with the pointer off the drawing, over nothing there)
        void readClipboard(["text"]).then((t) => t?.text && (unpointed ? putWords(store, { text: t.text.trim() }, at, true) : store.getState().addCaption(t.text.trim(), at.x, at.y)));
      },
    }),
    layingBegun,
    sayFailed,
    works,
    tabId,
    viewBox,
    // (a list read as a file of one is)
    given.has("files") ? (list, at, asText) => setListed((was) => ({ list, at, asText, n: (was?.n ?? 0) + 1 })) : undefined,
    given,
  );
  const chargeAtom = useCallback(
    (id: number, step: 1 | -1) => {
      const st = store.getState();
      if (st.labelEdit.active || st.moveDrag.active || st.extend.active) return;
      st.stepCharge(id, step);
    },
    [store],
  );
  const radicalAtom = useCallback(
    (id: number) => {
      const st = store.getState();
      if (st.labelEdit.active || st.moveDrag.active || st.extend.active) return;
      st.toggleRadical(id);
    },
    [store],
  );
  // (a menu open is looked for on this page alone, wherever its overlays are put)
  const thisPage = usePage();
  // The selection moved by the arrow keys, as a drag moves it (utils/arrowMove): a press, or arrows held until the last comes up, one step
  const toWorldNow = useRef(clientToWorld);
  toWorldNow.current = clientToWorld;
  const arrows = useMemo(() => arrowMoves(store, (x, y) => toWorldNow.current(x, y)), [store]);
  useEffect(() => {
    if (!active) return;
    const up = (e: KeyboardEvent) => arrows.up(e.key);
    // (a press, or the window left: the move by the keys ended - the next press of an arrow is a step of its own)
    const off = () => arrows.end();
    host.addEventListener("keyup", up, true);
    window.addEventListener("pointerdown", off, true);
    host.addEventListener("blur", off);
    return () => {
      host.removeEventListener("keyup", up, true);
      window.removeEventListener("pointerdown", off, true);
      host.removeEventListener("blur", off);
      arrows.end();
    };
  }, [active, arrows, host]);
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // (another key than an arrow or Shift: the arrows' move ended first, its frames settled, before the key acts)
      arrows.keyDown(e.key);
      const st = store.getState();
      const { hovered, sel } = st;
      const kind = hoveredPart();
      const id = kind === "atom" ? hovered.atomId : hovered.bondId;
      const { any: selected } = selectedOf(st);
      const busy = st.labelEdit.active || st.moveDrag.active || st.extend.active;
      const talk = presentIntent(e);
      // (the arrows, where none other has them - a field, a list or a menu, a gesture under way, a talk, the pages of a PDF under the
      //  pointer and not selected - and something (atoms chosen in a 3D view: that view) is selected: it moved, a pixel of the screen, ten with Shift - utils/arrowMove)
      const arrowWay = isArrowKey(e.key)
        ? arrowMoveOf(e, {
            selected: arrowsSelected(st),
            busy: busy || buttonHeld() || selectionMoving.active,
            menuOpen: !!menu || thisPage.root.querySelector('[role="menu"]') != null,
            presenting: !!st.presenting,
            pdfUnderPointer: st.hoveredPdf != null,
            pdfSelected: st.hoveredPdf != null && (st.selPdfs.has(st.hoveredPdf) || st.selPdfPage?.id === st.hoveredPdf),
          })
        : null;
      if (talk && talkOf(st.slides).length && !busy && !st.presenting) {
        // a talk given from the slides: from the first, or from the one in view
        e.preventDefault();
        if (talk === "first") st.present(0);
        else presentHere();
      } else if (isCleanUpKey(e)) {
        e.preventDefault();
        // (a structure partly selected, by its part: docs/EDITOR-2D.md, *A part selected is cleaned alone*; a set selected, its
        //  structures: chem/cleanUpAsked `askedByKey`)
        const { around, asked } = askedByKey(st, structureAt(kind, id));
        runCleanUp(around, CLEAN_UP_DEFAULTS, asked);
      } else if (isFitKey(e)) {
        e.preventDefault();
        requestFit(true);
      } else if (isDeleteKey(e) && !busy && st.hoveredMeasure3d) {
        // a measurement under the pointer, before anything else
        e.preventDefault();
        st.removeMeasure3d(st.hoveredMeasure3d.id, st.hoveredMeasure3d.measure);
        st.setHoveredMeasure3d(null);
      } else if (isDeleteKey(e) && selected) {
        e.preventDefault();
        nextAsked();
        if (!busy) st.deleteSelection();
      } else if (isDeleteKey(e) && entryPartSelected(st)) {
        // atoms or bonds selected in a PDB entry: those, wherever the pointer is
        e.preventDefault();
        if (!busy) st.removeParts3d(st.chosen3d!.id, st.chosen3d!);
      } else if (isDeleteKey(e) && !busy && (pointedAt(st) || anySelected(st))) {
        // the thing in front under the pointer, and nothing else - atoms selected in a molecule in 3D that is no PDB entry, or words in a
        // PDF, as well: no part of either can go. Nothing there, that is said
        e.preventDefault();
        const pointed = pointedAt(st);
        if (pointed) {
          nextAsked();
          deletePointed(st, pointed);
        }
        else if (st.chosen3d) sayAboutMolecule(nothingDeleted(st), st.chosen3d.id);
        else setChemError(nothingDeleted(st));
      } else if (!busy && st.hoveredPdf != null && isBackKey(e) && goBack(store, st.hoveredPdf)) {
        // Back, over a PDF: to where it was before a link was followed in it
        e.preventDefault();
      } else if (!arrowWay && !busy && st.hoveredPdf != null && !e.metaKey && !e.ctrlKey && !e.altKey && ["ArrowRight", "ArrowLeft", "PageDown", "PageUp"].includes(e.key)) {
        // a PDF's pages turned, over it (docs/PDF.md) - unless it is selected, and the arrows move it
        const pdf = st.pdfs.find((p) => p.id === st.hoveredPdf);
        if (pdf && !pdf.spread && !pdf.icon) {
          e.preventDefault();
          const next = pdf.page + (e.key === "ArrowRight" || e.key === "PageDown" ? 1 : -1);
          if (next >= 0 && next < pdf.pages.length) st.turnPdf(pdf.id, next);
        }
      } else if (arrowWay) {
        e.preventDefault();
        arrows.press(e.key, arrowWay, e.repeat);
      } else if (chargeStep(e) && sel.atoms.size > 0 && !busy) {
        // (on the selection's atoms, once there is one, as the other keys act on it: one step)
        e.preventDefault();
        st.stepCharges(sel.atoms, chargeStep(e) as 1 | -1);
      } else if (chargeStep(e) && kind === "atom" && id != null) {
        e.preventDefault();
        chargeAtom(id, chargeStep(e) as 1 | -1);
      } else if (clipboardIntent(e)) {
        e.preventDefault();
        const what = clipboardIntent(e);
        // (words selected in a PDF, where nothing else is: their words)
        if (what === "copy" && !selected && selects(st.pdfSel)) void copyWords();
        else if (what === "copy") void clip.copy();
        // (on a page looked at nothing is cut or pasted)
        else if (lookedAt(store)) return;
        else if (what === "cut") void clip.cut();
        else {
          askedNext();
          void whileOnItsWay(tabId, () => clip.paste(pasteTarget(), !pointed()));
        }
      } else if (isBoldKey(e) && !busy && !st.presenting) {
        // the words of what is selected bold, or regular again (utils/boldKey) - the key left to the browser where there are none; held down, once
        if (e.repeat ? selected : boldSelected(store, editorLayoutOptions(styleOf(st.docStyle)))) e.preventDefault();
      } else if (isFillKey(e) && st.textsOpen && (st.pdfShown != null || st.textShown != null)) {
        // the PDF or text in the column filling the workspace, or back beside the canvas
        e.preventDefault();
        st.setColumnFilled(!st.columnFilled);
      } else if (isPrintKey(e) && st.textsOpen && st.pdfShown != null && st.pdfs.some((p) => p.id === st.pdfShown)) {
        // the PDF in the column printed (docs/PDF.md, *Printing*)
        e.preventDefault();
        const p = st.pdfs.find((x) => x.id === st.pdfShown)!;
        printPdfNow(p);
      } else if (isFindKey(e) && st.pdfs.length) {
        // looking for words in the PDFs (docs/PDF.md, *Search*)
        e.preventDefault();
        openFind();
      } else if (rewritesWords(e) && !e.defaultPrevented && !busy && !menu && !st.presenting && rewriteSelectedWords(st)) {
        // words selected alone written anew, the caret at their end - as a click on them again does, at the click (utils/wordsPress)
        e.preventDefault();
      } else if (isSelectAllKey(e) && !busy) {
        e.preventDefault();
        // (with the charges, R and S, E and Z shown: utils/markPlaces)
        st.selectAll(marksShown(store).keys());
      } else if (stepEnterOpens(e, st) != null && !busy && !st.presenting && !menu && thisPage.root.querySelector('[role="menu"]') == null) {
        // Enter on a step selected alone: opened to its options, as a click again on it opens it (workflow/clickAgain)
        e.preventDefault();
        st.setWorkflowView({ openStep: stepEnterOpens(e, st) });
      } else if (isDeselectKey(e) && st.pdfFind && !menu) {
        // (Esc closes the search of PDFs, wherever the keys are)
        st.setPdfFind(null);
      } else if (isDeselectKey(e) && st.textFind && !menu) {
        // (and the search of the text shown, the same way)
        part("column")?.closeTextFind(store);
      } else if (isDeselectKey(e) && st.columnFilled && !menu) {
        // (then Esc takes the column filling the workspace back beside the canvas)
        st.setColumnFilled(false);
      } else if (isDeselectKey(e) && (selected || st.chosen3d || st.pdfSel || st.pdfBox) && !busy && !menu) {
        // (Esc with the menu open closes the menu only)
        st.clearSel();
      } else if (isDeselectKey(e) && st.textsOpen && !busy && !menu) {
        // (and, nothing smaller left, Esc shuts the column as its Hide does - once no card over the page has taken it: ./columnEscape)
        shutColumnOnceHeard(e, store);
      }
    };
    host.addEventListener("keydown", onKeyDown);
    return () => host.removeEventListener("keydown", onKeyDown);
  }, [active, store, runCleanUp, hoveredPart, structureAt, chargeAtom, menu, clip, pasteTarget, requestFit, openFind, copyWords, presentHere, arrows, thisPage, host]);
  // The same, from the mouse alone: a menu at the pointer on a right-click.
  const closeMenu = useCallback(() => setMenu(null), []);
  // (nor a card a menu opened - a colour's, a size's - left over it, nor a
  // question asked over the canvas: a procedure's name, a ligand's bond orders)
  useEffect(() => {
    if (!talking) return;
    setMenu(null);
    setColourCard(null);
    setCornersCard(null);
    setNaming(null);
    setGivingOrders(null);
    letChainsGo();
    // (not while its hydrogens are being added: they would be added after it had gone)
    if (!adding.current) setProtonating(null);
  }, [talking, letChainsGo]);
  // (a label, or words over an arrow, begun by a letter typed shuts the menu: ./menuCards)
  const writingBegun = useEditor(writingShutsMenu);
  useEffect(() => {
    if (writingBegun) setMenu(null);
  }, [writingBegun]);
  // and what a double-click on empty space can put down there (QuickAdd)
  const quickAdd = useEditor((s) => s.quickAdd);
  // (what is typed there is laid out)
  useAhead("cleaning", !!quickAdd && edited);
  // (Copy and Export are likely next: a copy goes on the clipboard within a moment of its press, or a browser refuses it)
  // (heard of the store itself: the page is not drawn anew for it, under a drag that has just selected what it moves)
  useAhead("exporting", !!menu && edited);
  useEffect(() => {
    if (!edited || part("exporting")) return;
    const look = (st: EditorState) => void (anySelected(st) && ahead("exporting"));
    look(store.getState());
    return store.subscribe(look);
  }, [edited, store]);
  // the pen's card, while writing with a mouse or a trackpad (docs/PRESENTING.md, *Handwriting*)
  const inkMode = useEditor((s) => s.inkMode);
  const endInk = useCallback(() => store.getState().setInkMode(null), [store]);
  // (what is asked before it is deleted, as it is now: gone, nothing is asked)
  const askDelete = useEditor((s) => s.askDelete);
  useEditor((s) => (s.askDelete ? s.sets : null));
  useEditor((s) => (s.askDelete ? s.steps : null));
  useEditor((s) => (s.askDelete ? s.repeatPasses : null));
  const asked = askDelete && questionNow(store.getState());
  // (the same of an undo or a redo held: as its steps are now)
  const askUndo = useEditor((s) => s.askUndo);
  useEditor((s) => (s.askUndo ? s.steps : null));
  const undoHeld = askUndo && undoAsked(store.getState());
  // Steps back or forward asked of this page's document - by the keys, Edit > Undo, the title bar's
  // Undo or its history, all one way (lib/doc/takeSteps) - are held first where they should be: an undo
  // or a redo that would take away a running step asks first what deleting it asks
  const { dropPaste } = clip;
  useEffect(() => {
    const doc = documentOf(store);
    if (!active || !doc) return;
    // (not in a talk, where Escape ends the talk: a pen's stroke there is let be)
    const escape = () => {
      if (!store.getState().presenting) sendEscape(host);
    };
    // (the step a press on the page makes: taken back by Escape and undo in the drag, and none left where it changed nothing - store/pressStep)
    const press = watchPressSteps(doc, { quiet: () => !!store.getState().presenting, keys: host.inner });
    const held = holdSteps(doc, (n) => {
      const s = store.getState();
      // (asked from elsewhere while words are typed on the page - their field's undo is theirs: nothing, never the document's
      // under them; a gesture under way - a chain, a shape, a drag: let go as Escape lets it go, by its own Escape, and nothing more)
      const words = wordsUnderWay(s);
      if (words || gestureUnderWay(s) || viewPanning()) {
        if (!words) escape();
        press.letGo();
        return true;
      }
      // (nor a drag that says nothing of itself to the store: a set's, a step's, a conversation's)
      if (press.letGo()) return true;
      // (a 3D structure being made, none of it on the page yet: an undo ends the making - what was drawn is not taken away for it)
      if (undoEndsMaking(n, landing3d.current ?? landingChains.current)) return true;
      // (nor for a paste none of which is on the page yet and since which nothing was done: an undo drops it)
      if (dropPaste(n)) return true;
      // (nor for what waits for a part of the page still to come, asked since anything was done: parts/asked)
      if (undoOfWaiting(store, n)) return true;
      if (s.holdUndo(n)) return true;
      // (nor does a Clean-up asked for since come after all)
      cleaningUndone(n);
      return false;
    });
    // (a gesture lost - the window left, the pointer taken: let go, its flags with it)
    const lost = letLostGesturesGo(window, () => store.getState(), escape, undefined, host);
    return () => {
      held();
      lost();
      press.off();
    };
  }, [active, store, dropPaste, cleaningUndone, host]);
  const closeQuickAdd = useCallback(() => store.getState().setQuickAdd(null), [store]);
  // (Space pressed twice on the page: Quick Add's field alone, in the middle of the view - not over a menu: hooks/useSpaceTwice)
  useSpaceTwice(active, { store, canvas: () => domRef.current, toWorld: clientToWorld, shut: () => !!menu });
  // the canvas, for a menu to stand at its point on the page, and the view to ease along for it (useMenuAt)
  const menuAnchor = useMemo<MenuAnchor>(
    () => ({
      project: (at) => {
        const cam = camRef.current;
        const r = domRef.current?.getBoundingClientRect();
        if (!cam || !r) return null;
        // (the camera as it is now, not as it was last drawn: the menu goes with the page frame by frame)
        cam.updateMatrixWorld();
        const v = new Vector3(at.x, at.y, 0).project(cam);
        return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
      },
      world: (px) => {
        const r = domRef.current?.getBoundingClientRect();
        // (it reads the camera and the canvas as they are when asked: the one this render has is as good as any)
        const p = r && clientToWorld(r.left + px.x, r.top + px.y);
        return p ?? null;
      },
      room: () => {
        const r = domRef.current?.getBoundingClientRect();
        return r ? { width: r.width, height: r.height, cover: store.getState().cover } : null;
      },
      pan: (dx, dy) => store.getState().requestPan(dx, dy),
      // (every menu, and every card a row opens where one was, counted: the view goes back once the last has shut - menuRoom)
      hold: menuHolds(() => store.getState().requestPanBack()).hold,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store],
  );
  // a molecule in 3D right-clicked: what its menu does to it
  const molecules3d = useEditor((s) => s.molecules3d);
  const chosen3d = useEditor((s) => s.chosen3d);
  // (its molecules going over to a change of the workspace's styles in 3D, not jumping - at once in a very large drawing, or where none was drawn before it came)
  const target3d = useStyle3D();
  const atoms3d = useEditor((s) => s.molecules3d.reduce((n, m) => n + m.atoms.length, 0));
  const style3d = useEasedStyle3D(target3d, atoms3d > LARGE_ATOMS, atoms3d > 0);
  const styleNames3d = useStyleNames3D();
  const menuMolecule = menu?.kind === "molecule3d" ? molecules3d.find((m) => m.id === menu.id) : undefined;
  const menuLists = menuMolecule ? listsAt(menuMolecule, store.getState().frames3d[menuMolecule.id] ?? 0) : [];
  const chipsHidden = menuMolecule ? chipsHiddenWith(store.getState(), menuMolecule.id) : [];
  const byShareCannot = menuMolecule && byShareWhy(menuMolecule, !!store.getState().overlay3d[menuMolecule.id]);
  // a molecule's output shown in the column of texts, held in the
  // workspace: held this session or in its workspace, read again where it
  // was, or else found by the chemist
  const showOutput = async (molecule: number, source: CalcSource) => {
    try {
      const out = (await outputOf(source)) ?? ((await findOutput(source)) ? await outputOf(source) : undefined);
      if (out) {
        store.getState().addTexts([{ name: out.name, text: out.text, ...(source.path ? { path: source.path } : {}), ...(isMarkdown(out.name) ? { markdown: true as const } : {}), of: { molecule } }]);
        // (rising from its molecule into the column - docs/PDF.md, *A text*: this one, shown from another before)
        const shown = store.getState().textShown;
        if (shown != null) {
          store.getState().setTextOf(shown, { molecule });
          store.getState().riseText(shown);
        }
      }
    } catch (e) {
      sayAboutMolecule(e instanceof Error ? e.message : String(e), molecule);
    }
  };
  // (a record of a stack of drawings out of sight is still the drawing it was made from: utils/stacks)
  const menuLink = menuMolecule ? linkOf(menuMolecule, store.getState().fullModel) : null;
  // (the one structure a menu is about, by an atom of it: the atom's or the bond's right-clicked; on the page beside it, the one
  //  structure selected whole - docs/EDITOR-2D.md, *What a right-click gives*)
  const structureOfMenu = (m: MenuTarget | null): number | null => {
    if (!m) return null;
    if ((m.kind === "atom" || m.kind === "bond") && m.id != null) return structureAt(m.kind, m.id);
    if (m.kind != null || m.selection !== "here") return null;
    const st = store.getState();
    return structuresSelected(st) === 1 ? ([...st.sel.atoms][0] ?? null) : null;
  };
  // a record of a stack of drawings right-clicked: its stack laid out as a grid, or stacked again
  // (the names on the page kept those of their structures)
  useNamesFollowed(store);
  const menuAtom = structureOfMenu(menu);
  // (the names of the structures the menu is of, asked once as it opens: ./nameRows)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- of the menu as it was opened
  const menuNames = useMemo(() => nameRows(store, atomsToName(menu, menuAtom, store.getState().sel.atoms)), [menu, store]);
  // (the structure of the atom or bond right-clicked, where two or more atoms or bonds of it are selected and the part they make is less
  //  than all of it: that part what *Clean up this part* cleans up - docs/EDITOR-2D.md, *A part selected is cleaned alone*)
  const partAtMenu = useMemo(() => {
    const at = menu && (menu.kind === "atom" || menu.kind === "bond") ? structureAt(menu.kind, menu.id) : null;
    if (at == null) return null;
    const { sel } = store.getState();
    const [structure] = fragmentsHolding(model, [at], false);
    return structure && partSelected(model, structure, sel.atoms, sel.bonds) ? at : null;
  }, [menu, model, store, structureAt]);
  // (what the menu's Clean-up cleans up - a part selected, by its part - cleaned up once as the chemist sets it - CleanUpWithOptions:
  //  offered where an option can change anything there, worked out as the menu opens and not on each frame it is open; with the bond
  //  it was opened on, or the one bond selected, what *Way round* says of a bond)
  const cleanUpWithAtMenu = useMemo(() => {
    if (!menu) return undefined;
    const { sel } = store.getState();
    const lone = sel.bonds.size === 1 ? model.bonds.find((b) => sel.bonds.has(b.id)) : undefined;
    const bond = menu.kind === "bond" && menu.id != null ? menu.id : menu.selection === "here" && lone && [...sel.atoms].every((a) => a === lone.a || a === lone.b) ? lone.id : undefined;
    const named = bond != null ? { bond } : {};
    const { arrows, pluses, cycles } = store.getState();
    if (partAtMenu != null) {
      const rows = cleanUpRowsAt(model, partAtMenu, { part: true, ...named }, { arrows, pluses, cycles });
      return rows.length ? { rows, ...named, run: (options: CleanUpOptions) => runCleanUp(partAtMenu, options, { part: store.getState().sel }) } : undefined;
    }
    const around = askedAtMenu(store.getState(), menu, structureAt(menu.kind, menu.id));
    if (around == null) return undefined;
    const rows = cleanUpRowsAt(model, around, named, { arrows, pluses, cycles });
    return rows.length ? { rows, ...named, run: (options: CleanUpOptions) => runCleanUp(around, options) } : undefined;
  }, [menu, model, store, structureAt, runCleanUp, partAtMenu]);
  const menuStack = menuAtom != null ? model.atoms.find((a) => a.id === menuAtom)?.stack : undefined;
  const menuRecords =
    menuStack && recordsOf(store.getState().fullModel, menuStack.id).length > 1
      ? {
          spread: !!menuStack.spread,
          run: () => (menuStack.spread ? store.getState().gatherRecords(menuStack.id, menuStack.record) : store.getState().spreadRecords(menuStack.id)),
        }
      : undefined;
  // (what of it the menu completes - its bond orders, its hydrogens: utils/menuOn3d; worked out as the menu, the molecule or its selection changes)
  const { atom: menuAtom3d, part: menuPart, chains: menuChains } = useMemo(() => completedAt(menuMolecule, menu, chosen3d), [menuMolecule, menu, chosen3d]);
  // (what is selected of it, or the measurement right-clicked, can be set: utils/edit3d)
  const frameShown = (id: number) => store.getState().frames3d[id] ?? 0;
  // (of a PDB entry, the residue, the ligand, the chain its atoms selected are of, each to be selected: found again only as the menu, the entry or its selection changes, not at every render)
  const menuFrom3d = menu?.parts3d ? menu.atoms3d : undefined;
  const selectIn3d = useMemo(
    () => (menuMolecule?.biopolymer && menuFrom3d ? selectRow(menuMolecule, menuFrom3d, atomsSelected(menuMolecule, chosen3d), placesOf(menuMolecule, store.getState().frames3d[menuMolecule.id] ?? 0), (atoms) => store.getState().chooseAtoms3d(menuMolecule.id, atoms)) : null),
    [menuMolecule, menuFrom3d, chosen3d, store],
  );
  const chosenPathOf = menuMolecule && chosen3d?.id === menuMolecule.id ? chosenPath(menuMolecule, chosen3d) : null;
  const chosenSettable =
    !!menuMolecule && !!chosenPathOf && !!movingAtoms({ ...menuMolecule, bonds: bondsAt(menuMolecule, frameShown(menuMolecule.id)) }, chosenPathOf);
  const measureMolecule = menu?.kind === "measure3d" ? molecules3d.find((m) => m.id === menu.id) : undefined;
  const menuMeasure = measureMolecule && menu?.measure != null ? measureMolecule.measures?.find((x) => x.id === menu.measure) : undefined;
  const measure3dMenu =
    measureMolecule && menuMeasure && movingFor(measureMolecule, menuMeasure.id, frameShown(measureMolecule.id))
      ? { atoms: menuMeasure.atoms.length, onSet: () => store.getState().editMeasure3d({ id: measureMolecule.id, measure: menuMeasure.id }) }
      : undefined;
  // (how large the molecules right-clicked are shown - a selection's, those in it; the first's said: docs/WORKSPACE.md, *Magnified display*)
  const { sel3d: menuSel3d, sel: menuSel } = store.getState();
  const magnifyIds = menu?.kind === "molecule3d" && menuMolecule ? (menuSel3d.has(menuMolecule.id) ? [...menuSel3d] : [menuMolecule.id]) : menu?.selection === "here" ? [...menuSel3d] : [];
  // (and structures in 2D: the one right-clicked, or those the selection holds)
  const magnifyAtoms = (menu?.kind === "atom" || menu?.kind === "bond") && menuAtom != null && menu.selection !== "here" ? [menuAtom] : menu?.selection === "here" ? [...menuSel.atoms] : [];
  const magnifyFirst = molecules3d.find((m) => m.id === magnifyIds[0]) ?? model.atoms.find((a) => a.id === magnifyAtoms[0]);
  // (atoms and bonds selected together, right-clicked on one of them: the menu theirs together - each atom's row acting on the atoms
  //  selected, each bond's on the bonds - utils/menuScope `parts`)
  const menuParts =
    !!menu && menu.selection === "here" && (menu.kind === "atom" || menu.kind === "bond") && menu.id != null && menuScope(store.getState(), menu.kind, menu.id).menu === "parts";
  // (the rings the menu is on - a ring right-clicked inside; the rings atoms and bonds selected together hold whole; the rings of the one
  //  structure the menu is on, selected: drawn as chairs - or why not - flipped and laid flat, just those, every other ring keeping its form.
  //  Worked out once for the menu opened on this drawing, not each time it is drawn - projections/onRings)
  const ringsAtMenu = useMemo(() => {
    if (!menu) return null;
    const on = (rings: number[][]) => {
      const offered = onRingsOffered(model, rings);
      return offered && { ...offered, rings };
    };
    if (menu.kind === "ring") return on(ringsOf(model).filter((r) => r.key === menu.ring).map((r) => r.ids));
    if (menu.selection !== "here") return null;
    if (menuParts) {
      const { sel } = store.getState();
      const chosen = new Set([...sel.atoms, ...model.bonds.filter((b) => sel.bonds.has(b.id)).flatMap((b) => [b.a, b.b])]);
      return on(ringsAmongAtoms(model, chosen));
    }
    // (the structure the menu is on, as `structureOfMenu` finds it)
    const st = store.getState();
    const at =
      (menu.kind === "atom" || menu.kind === "bond") && menu.id != null
        ? structureAt(menu.kind, menu.id)
        : menu.kind == null && structuresSelected(st) === 1
          ? ([...st.sel.atoms][0] ?? null)
          : null;
    return at == null ? null : on(ringsAmongAtoms(model, fragmentOf(model, at)));
  }, [menu, model, menuParts, store, structureAt]);
  // (what is selected lined up with each other, on the selection's menu: which way it is already said again as the page changes - an undo - with the menu open)
  const [linedUp, setLinedUp] = useState(0);
  const menuLines = menu?.selection === "here";
  const menuLineUp = useMemo(() => {
    const can = menuLines ? lineUpOf(store.getState(), styleOf(store.getState().docStyle)) : null;
    return can ? { ways: can.ways, set: (way: LineUpWay) => lineUp(store, way, () => setLinedUp((n) => n + 1)) } : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `linedUp`: said again
  }, [menuLines, menu, store, linedUp]);
  useEffect(() => {
    if (!menuLines) return;
    return store.subscribe((s, was) => {
      if (!liningUp() && LINED_UP_BY.some((k) => s[k] !== was[k])) setLinedUp((n) => n + 1);
    });
  }, [menuLines, store]);
  // (over everything else on the page, or under it, where what the menu is of overlaps anything: asked once, as the menu opens)
  const menuFrontBack = useMemo(() => (menu ? frontBackOf(store, documentOf(store)?.getState(), menu) : undefined), [menu, store]);
  const menuMagnify = magnifyFirst ? { now: magnifyFirst.magnified ?? 1, set: (k: number) => store.getState().setMagnified(magnifyAtoms, magnifyIds, k) } : undefined;
  // (the molecules selected, one compound: *Join as conformers*, on any of them or on the page beside them, as the menu opened - `joinIds`)
  const onJoinConformers = joinIds.length
    ? () => {
        setChemError(null);
        // (where they are not one compound, why not, in one plain sentence - utils/asConformers `JOIN_REFUSED`; joined, any atoms put in another order)
        void store.getState().joinAsConformers(joinIds).then((said) => said && sayAboutMolecule(said, joinIds));
      }
    : undefined;
  // (the molecules selected laid on the one right-clicked, or on the first of them; and a superposition's own rows: utils/superposeOffered)
  const superposing = menu ? superposeOffered(store.getState().molecules3d, store.getState().sel3d, menu) : null;
  const onSuperpose = superposing
    ? () => {
        setChemError(null);
        // (worked out off the page's thread; where one cannot be laid, why not, in one plain sentence)
        void store.getState().superpose3d(superposing.stays, superposing.ids).then((why) => why && sayAboutMolecule(why, [...new Set([superposing.stays, ...superposing.ids])]));
      }
    : undefined;
  const superposed = menu ? superpositionOffered(store.getState().molecules3d, store.getState().sel3d, menu) : null;
  const superposition = superposed
    ? { pale: superposed.pale, onPale: (pale: boolean) => store.getState().tellApart3d(superposed.id, pale), onSeparate: () => store.getState().separate3d(superposed.id) }
    : undefined;
  const superposeRows = { ...(onSuperpose ? { onSuperpose } : {}), ...(superposition ? { superposition } : {}) };
  // (known since not to be one compound - a large one's constitution answered while the menu is open: asked by the menu as each answer lands)
  const joinNotNow = joinIds.length ? () => joinKnownNot(store.getState().molecules3d, joinIds) : undefined;
  const menu3d: MenuMolecule3D | undefined = menuMolecule
    ? {
        otherLook: (() => {
          const other = lookOf(menuMolecule) === "primary" ? "secondary" : "primary";
          // (sticks alone drawn as balls and sticks are, in the icon)
          // (the molecules selected with it, where it is among them: each given the other look of the one right-clicked, one step)
          const { sel3d } = store.getState();
          const ids = menu?.selection === "here" && sel3d.has(menuMolecule.id) ? [...sel3d] : null;
          return {
            name: styleNames3d[other],
            atoms: style3d[other].atoms === "space" ? ("space" as const) : ("balls" as const),
            run: () => (ids && ids.length > 1 ? store.getState().setLook3d(ids, other) : store.getState().switchLook3d(menuMolecule.id)),
          };
        })(),
        // (what is seen of a PDB entry's chains: of all of it, and those selected with it - or of the residues and chains of the atoms selected)
        ...(() => {
          const { sel3d } = store.getState();
          const ids = !menu?.parts3d && menu?.selection === "here" && sel3d.has(menuMolecule.id) ? [...sel3d] : [menuMolecule.id];
          const chains = chainRows(
            menuMolecule,
            (look) => style3d[look].biopolymers === "ribbons",
            (change) => store.getState().setChainsDrawn(ids, change),
            menu?.parts3d ? atomsSelected(menuMolecule, chosen3d) : undefined,
          );
          return chains.length ? { chains } : {};
        })(),
        ...(selectIn3d ? { select: selectIn3d } : {}),
        // (the colour of the ribbon of the chains the atoms selected are of: the card of colours where the menu was)
        ...(() => {
          const of = menu?.parts3d ? ribbonToColour(menuMolecule, (look) => style3d[look].biopolymers === "ribbons", atomsSelected(menuMolecule, chosen3d)) : null;
          if (!of || !menu) return {};
          const { x, y, within } = menu;
          const target: ColourTarget = { atoms: [], bonds: [], rings: [], ribbons: { molecule: menuMolecule.id, chains: of.chains } };
          return { ribbonColour: { name: of.name, run: () => setColourCard({ target, x, y, within }) } };
        })(),
        chosen: chosen3d?.id === menuMolecule.id ? (chosenPath(menuMolecule, chosen3d)?.length ?? 0) : 0,
        onMeasure: () => store.getState().measureChosen3d(),
        ...(chosenPathOf?.length === 2 ? { forming: { on: isForming(menuMolecule, chosenPathOf[0], chosenPathOf[1]), run: () => store.getState().formingChosen3d() } } : {}),
        ...(chosenSettable ? { onSetChosen: () => store.getState().setChosen3d() } : {}),
        onResetTurn: () => {
          const { sel3d } = store.getState();
          for (const id of menu?.selection === "here" && sel3d.has(menuMolecule.id) ? [...sel3d] : [menuMolecule.id]) store.getState().resetTurn3d(id);
        },
        // (with the others selected with it, where it is among them: each about its own centre)
        onTurnOnce: () => {
          const { sel3d } = store.getState();
          startTurnOnce(store, sel3d.has(menuMolecule.id) ? [...sel3d] : [menuMolecule.id]);
        },
        // (one of a stack: laid out as a grid, or stacked again - utils/stacks)
        ...(menuMolecule.stack && molecules3d.filter((m) => m.stack?.id === menuMolecule.stack!.id).length > 1
          ? {
              stack: {
                spread: !!menuMolecule.stack.spread,
                run: () =>
                  menuMolecule.stack!.spread
                    ? store.getState().gatherStack(menuMolecule.stack!.id, menuMolecule.id)
                    : store.getState().spreadStack(menuMolecule.stack!.id),
              },
            }
          : {}),
        // (on the menu of the atoms selected in it - a PDB entry's - those atoms: utils/menuOn3d `partsTaken`)
        onCut: () => void clip.cut(menu?.parts3d ? undefined : menuMolecule.id),
        onCopy: () => void clip.copy(menu?.parts3d ? undefined : menuMolecule.id),
        ...(menu?.parts3d && partsTaken(menuMolecule) ? { taken: true } : {}),
        ...(menuLink === "live" || menuLink === "changed" ? { onTurnLikeDrawing: () => turnLikeDrawing(menuMolecule.id) } : {}),
        ...(menuLink === "changed" ? { onRemake: () => remake3d(menuMolecule.id) } : {}),
        ...(menuLink == null || menuLink === "gone" ? { onDrawFormula: () => void drawFormula(menuMolecule.id) } : {}),
        // (its bond orders given, its hydrogens added: its ligand's, for a PDB entry, and said to be - utils/completeness)
        ...(menuMolecule.biopolymer ? { ofLigand: true } : {}),
        ...(hydrogensWaitForOrders(menuMolecule, menuPart) ? { hydrogensWait: true } : {}),
        ...(canAskDictionary(menuMolecule) ? { onOrdersFromDictionary: () => void lookUpComponents(menuMolecule.id) } : {}),
        ...(canGiveOrders(menuMolecule, menuPart) ? { onOrdersFromSmiles: () => setGivingOrders({ id: menuMolecule.id, atom: menuAtom3d }) } : {}),
        ...(canGiveOrders(menuMolecule, menuPart)
          ? {
              onEstimateOrders: () => {
                setChemError(null);
                try {
                  const said = estimateOrders(store, menuMolecule.id, menuAtom3d);
                  if (said) sayAboutMolecule(said, menuMolecule.id);
                } catch (e: unknown) {
                  sayAboutMolecule(e instanceof Error ? e.message : String(e), menuMolecule.id);
                }
              },
            }
          : {}),
        ...(canAddHydrogens(menuMolecule, menuPart) && !addingHydrogens
          ? {
              onAddHydrogens: () => {
                setProtonatingTurn((n) => n + 1);
                setAskingChains(null);
                const p = protonationOf(menuMolecule, menuAtom3d);
                if (p) setHydrogensAt(besideMolecule(store.getState(), p.id, p.atoms, menuAnchor, protonationCardSize(p)));
                setProtonating(p);
              },
            }
          : {}),
        // (its chains' own, with its waters', on the entry's own menu and on any atom of it but a ligand's; its waters' alone, its chains having theirs)
        ...(menuChains && !addingHydrogens && (canAddToChains(menuMolecule) || canAddToWaters(menuMolecule))
          ? {
              [canAddToChains(menuMolecule) ? "onAddToChains" : "onAddToWaters"]: () => {
                setProtonating(null);
                setHydrogensAt(besideMolecule(store.getState(), menuMolecule.id, null, menuAnchor, CHAINS_CARD));
                setAskingChains(chainsAsked(menuMolecule));
              },
            }
          : {}),
        // (a skeleton that has no hydrogens to add - carbon dioxide's atoms, say, where Meno could not tell: whole, as the chemist says; a PDB entry's chains, where they cannot be given theirs, and on any atom of it but a ligand's)
        ...((!menuMolecule.biopolymer || menuChains) && canBeWholeWithoutH(menuMolecule)
          ? { onWholeWithoutH: () => store.getState().changeMolecule3d("complete without hydrogens", menuMolecule.id, (m) => ({ ...m, wholeWithoutH: true })) }
          : {}),
        // (its calculation's lists, and the conformer in sight's own vibrations: utils/motions)
        ...(menuLists.length
          ? {
              lists: menuLists.map((l, _, all) => ({
                name: titled(l, all),
                open: () => store.getState().openList3d(menuMolecule.id, resultKey(l)),
              })),
            }
          : {}),
        ...(menuMolecule.calc?.source
          ? { output: { name: menuMolecule.calc.source.name, show: () => void showOutput(menuMolecule.id, menuMolecule.calc!.source!) } }
          : {}),
        // (its frames taken as conformers, on purpose - each alike - or the mark taken off: utils/asConformers)
        ...(conformersOffered(menuMolecule)
          ? { framesConformers: { on: !!menuMolecule.conformerSet, set: (on: boolean) => store.getState().setFramesConformers(menuMolecule.id, on) } }
          : {}),
        // (the molecules selected with it, one compound: joined as one set of conformers)
        ...(onJoinConformers ? { onJoinConformers } : {}),
        ...superposeRows,
        ...(chipsHidden.length ? { onShowChip: () => store.getState().setChipHidden3d(chipsHidden, false) } : {}),
        ...((menuMolecule.frames?.length ?? 0) > 0
          ? {
              overlay: {
                on: !!store.getState().overlay3d[menuMolecule.id],
                conformers: !!menuMolecule.conformerSet,
                set: (on: boolean) => store.getState().setOverlay3d(menuMolecule.id, on),
              },
              ...(byShareOffered(menuMolecule, !!store.getState().overlay3d[menuMolecule.id])
                ? { overlayByShare: { on: !!store.getState().overlayByShare3d[menuMolecule.id], set: (on: boolean) => store.getState().setOverlayByShare3d(menuMolecule.id, on) } }
                : byShareCannot
                  ? { overlayByShare: { why: byShareCannot } }
                  : {}),
            }
          : {}),
      }
    : undefined;
  // (a change to the drawing: a menu about the drawing closed, what it was about may be gone - no other, a step's say)
  useEffect(() => drawingChanged(store, () => setMenu((m) => (m && aboutDrawing(m) ? null : m))), [store]);
  // (what it was about gone otherwise - words, a picture, a PDF undone away while it is open: no menu left over nothing)
  useEffect(() => {
    if (!menu?.kind) return;
    return store.subscribe((s) => {
      if (menuTargetGone(menu, s)) setMenu(null);
    });
  }, [menu, store]);
  // the selection as a box would take it, where it holds whole structures or molecules in 3D - round its labels as they are drawn, as Workflow2D shows it
  const selectionAsSet = () => frameOfSelection(store);
  /** How the view sees the page now: its zoom, and from how high. */
  const seenFrom = () => {
    const cam = camRef.current;
    return { zoom: (cam as { zoom?: number } | null)?.zoom ?? 1, eye: cam ? eyeOf(cam)?.z : undefined };
  };
  // a box's tab or a step's card right-clicked (Workflow2D): its menu, there
  const workflowMenu = useEditor((s) => s.workflowMenu);
  useEffect(() => {
    if (!workflowMenu) return;
    store.getState().setWorkflowView({ workflowMenu: null });
    const box = domRef.current?.getBoundingClientRect();
    if (!box) return;
    setMenu({
      kind: workflowMenu.kind,
      id: workflowMenu.id,
      ...(workflowMenu.copy ? { copy: workflowMenu.copy } : {}),
      ...(workflowMenu.hides ? { onHideChip: () => store.getState().setChipHidden3d(workflowMenu.hides!, true) } : {}),
      ...(workflowMenu.lines ? { lines: workflowMenu.lines } : {}),
      ...(workflowMenu.properties ? { properties: workflowMenu.properties } : {}),
      ...(workflowMenu.properties?.atom != null ? { onHideChip: () => store.getState().setPropertiesShown([workflowMenu.properties!.atom!], false) } : {}),
      selection: "none",
      at: clientToWorld(workflowMenu.clientX, workflowMenu.clientY) ?? pasteTarget(),
      x: workflowMenu.clientX - box.left,
      y: workflowMenu.clientY - box.top,
      within: { width: box.width, height: box.height },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowMenu, store]);
  // A right-drag moves the view - or, from an atom or a bond, draws an
  // electron-pushing arrow (utils/rightDrag) - so the menu waits for the
  // button to come up without having travelled. macOS asks for the menu as
  // the button goes down, Windows as it comes up: either way it opens only
  // then. (The menu to open on the way up is made then: what it selects is
  // selected only as it opens - never by a right-drag.)
  const rightPress = useRef<RightPress<MenuTarget> | null>(null);
  // The buttons held, as the last pointer event had them: a right press
  // while the primary button is held - an atom, the selection or the view
  // being dragged - comes as a move with both held (a chorded press), and
  // opens no menu: it would be the menu of what lies under what is dragged,
  // and letting go over it would choose one of its items.
  const buttonsHeld = useRef(0);
  useEffect(() => {
    const note = (e: PointerEvent) => (buttonsHeld.current = e.buttons);
    for (const type of ["pointerdown", "pointermove", "pointerup"] as const) window.addEventListener(type, note, true);
    return () => {
      for (const type of ["pointerdown", "pointermove", "pointerup"] as const) window.removeEventListener(type, note, true);
    };
  }, []);
  // (any other press starts afresh; a Mac's Ctrl-press comes here as the right press it is: utils/ctrlPress)
  const onRightDown = (e: React.PointerEvent<HTMLDivElement>) => {
    rightPress.current = rightPressDown<MenuTarget>(e, store.getState(), e.target === domRef.current, IS_MAC, () => {
      const p = clientToWorld(e.clientX, e.clientY);
      return p && partUnder(store, p);
    });
  };
  // (past the drag's threshold: from an atom or a bond, its electron-pushing arrow begun, following the pointer - PushDraw2D
  //  puts it down where the button comes up, or lets it go on nothing)
  const onRightMove = (e: React.PointerEvent<HTMLDivElement>) => rightPressMoved(rightPress.current, e, store, clientToWorld);
  const onRightUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const open = rightPressUp(rightPress.current, e, store);
    if (open) setMenu(open());
  };
  const openMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    // A card's text field keeps the system's own menu - cut, copy, paste.
    if (e.target !== domRef.current) return;
    e.preventDefault(); // no browser menu over the drawing
    // (none in the middle of a drag: pressed with the primary button held)
    if (chordedPress(e.buttons, buttonsHeld.current)) return;
    const { hovered, hoveredArrow, arrows, hoveredPlus, pluses, hoveredCaption, captions, hovered3d, hoveredMeasure3d } = store.getState();
    const box = e.currentTarget.getBoundingClientRect();
    const place = {
      at: clientToWorld(e.clientX, e.clientY) ?? pasteTarget(),
      x: e.clientX - box.left,
      y: e.clientY - box.top,
      within: { width: box.width, height: box.height },
    };
    const kind = hoveredPart();
    const r = rightPress.current;
    // (the menu made as it opens, and only if it opens: a right-drag that pans the view - the system asks for a menu for it too -
    //  opens none, and so selects nothing)
    const open = (target: MenuTarget | (() => MenuTarget)) => {
      const made = typeof target === "function" ? target : () => target;
      if (r?.down) r.pending = made; // macOS: open on the way up
      else if (!r?.moved) setMenu(made()); // Windows: asked for as the button comes up
    };
    // (the menu of the thing right-clicked, always its kind's; not in the selection, it is selected alone first - whatever was
    //  selected let go, as a file browser does - so that the menu acts on it and says so (the maintainer, 2026-11-14:
    //  docs/EDITOR-2D.md, *Selecting*); the selection moves as the right-click comes, not when an item is chosen)
    const onThing = (thing: SelectableKind, id: number, selected: boolean, more: Partial<MenuTarget> = {}) => {
      open(() => {
        if (!selected) store.getState().selectAlone(thing, id);
        return { kind: thing, id, selection: "here", drawing: selectedOf(store.getState()).drawing, ...more, ...place };
      });
    };
    // over a measurement's value, on a molecule in 3D: its own menu
    if (hoveredMeasure3d) {
      open({ kind: "measure3d", id: hoveredMeasure3d.id, measure: hoveredMeasure3d.measure, selection: "none", ...place });
      return;
    }
    // on a molecule in 3D: on an atom or a bond, the menu of the atoms and bonds selected in it; elsewhere on it, or on it
    // selected whole, its own menu, it selected (utils/menuOn3d)
    if (hovered3d) {
      open(() => ({ ...menuOn3d(store, hovered3d.id), ...place }));
      return;
    }
    // on a charge, an R or S, an E or Z: its atom's menu - its bond's - the mark selected alone, unless it is in the selection
    const { hoveredMark } = store.getState();
    if (hoveredMark) {
      const key = markKey(hoveredMark);
      const of = "unit" in hoveredMark ? { kind: "unit" as const, id: hoveredMark.unit } : "bond" in hoveredMark ? { kind: "bond" as const, id: hoveredMark.bond } : { kind: "atom" as const, id: hoveredMark.atom };
      open(() => {
        if (!store.getState().selMarks.has(key)) store.getState().selectMarkAlone(key);
        return { ...of, selection: "none", ...place };
      });
      return;
    }
    // on an electron-pushing arrow, and nothing else: its menu - it selected alone, unless it is in the selection
    const { hoveredPush, relations } = store.getState();
    if (!kind && hoveredPush != null && relations.some((p) => p.id === hoveredPush)) {
      open(() => {
        if (!store.getState().selPushes.has(hoveredPush)) store.getState().selectAlone("push", hoveredPush);
        return { kind: "push", id: hoveredPush, selection: "none", ...place };
      });
      return;
    }
    // on an arrow, and nothing else - or selected alone - the arrow's menu
    const { selArrows, selPluses } = store.getState();
    if (!kind && hoveredArrow != null && arrows.some((a) => a.id === hoveredArrow)) {
      onThing("arrow", hoveredArrow, selArrows.has(hoveredArrow));
      return;
    }
    // likewise a workflow's wire
    const { hoveredWire, wires } = store.getState();
    if (!kind && hoveredWire != null && wires.some((w) => w.id === hoveredWire)) {
      open(() => {
        if (!store.getState().selFlow.wires?.has(hoveredWire)) store.getState().selectAlone("wire", hoveredWire);
        return { kind: "wire", id: hoveredWire, selection: "none", ...place };
      });
      return;
    }
    // likewise words on the page
    if (!kind && hoveredCaption != null && captions.some((c) => c.id === hoveredCaption)) {
      onThing("caption", hoveredCaption, store.getState().selCaptions.has(hoveredCaption));
      return;
    }
    // likewise a text's sheet, unless it is selected with more (docs/PDF.md, *A text*)
    const { hoveredText, texts, selTexts } = store.getState();
    if (!kind && hoveredText != null && texts.some((t) => t.id === hoveredText && t.at)) {
      onThing("text", hoveredText, selTexts.has(hoveredText));
      return;
    }
    // likewise writing by hand, unless it is selected with more (docs/PRESENTING.md, *Handwriting*)
    const { hoveredInk, inks, selInks } = store.getState();
    if (!kind && hoveredInk != null && inks.some((k) => k.id === hoveredInk)) {
      onThing("ink", hoveredInk, selInks.has(hoveredInk));
      return;
    }
    // likewise a catalytic cycle, on its line, unless it is selected with more (lib/chem/cycle)
    const { hoveredCycle, cycles, selCycles } = store.getState();
    if (!kind && hoveredCycle != null && cycles.some((x) => x.id === hoveredCycle)) {
      onThing("cycle", hoveredCycle, selCycles.has(hoveredCycle));
      return;
    }
    // likewise a shape, unless it is selected with more (docs/PRESENTING.md, *Shapes*)
    const { hoveredShape, shapes, selShapes } = store.getState();
    if (!kind && hoveredShape != null && shapes.some((x) => x.id === hoveredShape)) {
      onThing("shape", hoveredShape, selShapes.has(hoveredShape));
      return;
    }
    // likewise a picture, unless it is selected with more (docs/PDF.md, *A picture*)
    const { hoveredPicture, pictures, selPictures } = store.getState();
    if (!kind && hoveredPicture != null && pictures.some((p) => p.id === hoveredPicture)) {
      onThing("picture", hoveredPicture, selPictures.has(hoveredPicture));
      return;
    }
    // likewise a PDF, unless it is selected with more (docs/PDF.md) - on a link in it, the link too, which its menu alone follows
    const { hoveredPdf, pdfs, selPdfs } = store.getState();
    const pdf = !kind && hoveredPdf != null ? pdfs.find((p) => p.id === hoveredPdf) : undefined;
    if (pdf) {
      const q = clientToWorld(e.clientX, e.clientY);
      const link = q ? linkOnPdf(pdf, q) : null;
      onThing("pdf", pdf.id, selPdfs.has(pdf.id), link ? { link } : {});
      return;
    }
    // likewise a slide's edge or number, unless it is selected with more (docs/PRESENTING.md)
    const { hoveredSlide, slides, selSlides } = store.getState();
    if (!kind && hoveredSlide != null && slides.some((x) => x.id === hoveredSlide)) {
      onThing("slide", hoveredSlide, selSlides.has(hoveredSlide));
      return;
    }
    // likewise a "+", unless it is selected with more
    if (!kind && hoveredPlus != null && pluses.some((p) => p.id === hoveredPlus)) {
      onThing("plus", hoveredPlus, selPluses.has(hoveredPlus));
      return;
    }
    const id = kind === "atom" ? hovered.atomId : hovered.bondId;
    // on an atom or a bond: its menu, it selected; on nothing, the page's (paste, select all) - the selection kept, and its
    // rows added where there is one
    const { sel } = store.getState();
    const part = kind && id != null;
    if (part) {
      onThing(kind === "atom" ? "atom" : "bond", id, kind === "atom" ? sel.atoms.has(id) : sel.bonds.has(id));
      return;
    }
    const { drawing, any: selected } = selectedOf(store.getState());
    // inside a ring: the ring's own menu (its colour, drawn as a chair, flipped, laid flat), whatever is selected elsewhere; inside a
    // ring of whole structures selected, theirs - and of atoms and bonds selected together, theirs - as on an atom of it; of a selection
    // of several kinds, the selection's beside it, as before
    const m = store.getState().model;
    const ring = ringAt(m, place.at);
    const ringIds = ring ? (ringsOf(m).find((r) => r.key === ring)?.ids ?? []) : [];
    if (ring && ringIds.length && !ringIds.every((a) => sel.atoms.has(a))) {
      open({ kind: "ring", id: Number(ring.split("-")[0]), ring, selection: selected ? "elsewhere" : "none", ...place });
      return;
    }
    const menuIn = ring && ringIds.length ? menuScope(store.getState(), "atom", ringIds[0]).menu : null;
    if (ring && ringIds.length && (menuIn === "structure" || menuIn === "parts")) {
      open({ kind: "atom", id: ringIds[0], selection: "here", drawing, ...place });
      return;
    }
    open({ kind: null, id: null, selection: selected ? "here" : "none", drawing, ...place });
  };
  // (a colour, a highlight or a ring's fill for what a menu is on: the selection where the menu is its, or the atom, bond, ring,
  //  words or mark right-clicked alone)
  const colourFor = (m: MenuTarget) => {
    const st = store.getState();
    const target: ColourTarget | null =
      m.selection === "here"
        ? m.drawing !== false || st.selCaptions.size || st.selShapes.size || st.selArrows.size || st.selInks.size || st.selCycles.size
          ? { atoms: [...st.sel.atoms], bonds: [...st.sel.bonds], rings: ringsAmong(st.model, st.sel.atoms), captions: [...st.selCaptions], shapes: [...st.selShapes], arrows: [...st.selArrows], inks: [...st.selInks], cycles: [...st.selCycles] }
          : null
        : m.kind === "caption" && m.id != null
          ? { atoms: [], bonds: [], rings: [], captions: [m.id] }
        : m.kind === "shape" && m.id != null
          ? { atoms: [], bonds: [], rings: [], shapes: [m.id] }
        : m.kind === "ink" && m.id != null
          ? { atoms: [], bonds: [], rings: [], inks: [m.id] }
        : m.kind === "atom" && m.id != null
          ? { atoms: [m.id], bonds: [], rings: [] }
          : m.kind === "bond" && m.id != null
            ? { atoms: [], bonds: [m.id], rings: [] }
            : m.kind === "push" && m.id != null
            ? { atoms: [], bonds: [], rings: [], pushes: orbitalsWith(st.relations, st.selPushes, m.id) }
            : m.kind === "arrow" && m.id != null
            ? { atoms: [], bonds: [], rings: [], arrows: [m.id] }
            : m.kind === "cycle" && m.id != null
            ? { atoms: [], bonds: [], rings: [], cycles: [m.id] }
            : m.kind === "ring" && m.ring
              ? (() => {
                  const ids = new Set(ringsOf(st.model).find((r) => r.key === m.ring)?.ids ?? []);
                  return { atoms: [...ids], bonds: st.model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)).map((b) => b.id), rings: [m.ring] };
                })()
              : null;
    return target ? () => setColourCard({ target, x: m.x, y: m.y, within: m.within }) : undefined;
  };
  // R and S, E and Z shown on what was asked (utils/stereoShown) - or hidden: Meno's own, so nothing is set up for them and
  // nothing said as they come (`runStereoItem`)
  const showStereo = (item: StereoItem) => runStereoItem(store.getState(), item);

  // (each in a line of its own, dismissed by itself: utils/alerts)
  const alerts = canvasAlerts({
    import: importError ? { text: importError.text, dismiss: dismissImportError } : null,
    files: { text: files.error, dismiss: files.dismissError },
    failed: { said: failed, dismiss: dismissFailed },
    chem: {
      text: chemShown,
      tells: chemTells,
      dismiss: () => {
        setChemError(null);
        setChemOffer(null);
        useRoleOffer.setState({ role: null });
      },
    },
  });
  // Where the view starts, before there is anything to fit
  const style = useDrawingStyle();
  // (a name's compound drawn small in Quick Add's field, laid out and drawn as it will be on the page: ./components/NamePicture)
  const pictured = useCallback(
    async (smiles: string, signal: AbortSignal) => {
      const laid = await smilesArriving(smiles, style, "refuse", signal);
      const { aromaticEnabled, aromaticRings } = store.getState();
      return askedOf("exporting", (door) => door.seenDrawingSvg(laid, { aromaticEnabled, aromaticRings }, style));
    },
    [store, style],
  );
  // words on the page: a size of their own, or the labels'; a box keeping its top as its lines change (docs/EDITOR-2D.md, *Text*)
  const layoutOpts = useMemo(() => editorLayoutOptions(style), [style]);
  // (the sides the right-clicked atom's label can be set to: worked out once as the menu opens, again only as its drawing changes)
  const menuSidesAtom = menu?.kind === "atom" && menu.id != null ? menu.id : null;
  const menuLabelSides = useMemo(() => (menuSidesAtom != null ? labelSidesOf(model, menuSidesAtom, layoutOpts) : null), [menuSidesAtom, model, layoutOpts]);
  // (whether the labels right-clicked are bold, and all of them set so or regular: a selection's atoms, a ring's, or the one atom -
  //  docs/EDITOR-2D.md, *Label weight*; worked out again only as the drawing changes)
  const menuLabelWeight = useMemo(() => {
    if (!menu || menu.parts3d) return undefined;
    const ids =
      menu.kind === "ring"
        ? new Set(ringsOf(model).find((r) => r.key === menu.ring)?.ids ?? [])
        : menu.selection === "here"
          ? store.getState().sel.atoms
          : new Set(menu.kind === "atom" && menu.id != null ? [menu.id] : []);
    const now = labelWeightOf(model, ids, layoutOpts);
    return now ? { ...now, set: (bold: boolean) => store.getState().setLabelWeight(ids, bold ? "bold" : null) } : undefined;
  }, [menu, model, layoutOpts, store]);
  const keepTop = (c: Caption, next: Partial<Pick<Caption, "text" | "size" | "font" | "lines" | "marks">>): { y?: number } => {
    if (!c.width || c.arrow != null) return {};
    const set = labelSetOf(layoutOpts);
    const top = c.y + wordsSet(c, layoutOpts, set).halfH;
    const after = { ...c, ...next };
    return { y: top - wordsSet(after, layoutOpts, set).halfH };
  };
  // (words given a size, a line spacing or a typeface: each of `ids`, one step - the words selected with those right-clicked)
  // (each of the words `ids` given its own patch - its top kept, as the words would stand after it - as one step)
  type WordsNext = Partial<Pick<Caption, "text" | "size" | "font" | "lines" | "marks">>;
  const wordsEach = (ids: readonly number[], label: string, patchOf: (c: Caption) => { patch: Parameters<EditorState["updateCaption"]>[1]; after: WordsNext }) => {
    const st = store.getState();
    st.updateCaptions(
      ids.flatMap((id) => {
        const c = st.captions.find((x) => x.id === id);
        if (!c) return [];
        const { patch, after } = patchOf(c);
        return [[id, { ...patch, ...keepTop(c, after) }] as const];
      }),
      label,
    );
  };
  const sizeWords = (ids: readonly number[], pt: number | null) => wordsEach(ids, "size text", () => ({ patch: { size: pt }, after: { size: pt ?? undefined } }));
  // (their lines as far apart as asked - single, none of their own)
  const spaceWords = (ids: readonly number[], lines: number | null) => wordsEach(ids, "change line spacing", () => ({ patch: { lines }, after: { lines: lines ?? undefined } }));
  // (in a typeface of their own - none, the drawing's - once its letters are read: set in it at once, not in another first;
  // every letter in it, those set in one of their own besides)
  const faceWords = (ids: readonly number[], font: string | null) =>
    void typefaceRead(font ?? style.fontFamily).then(() =>
      wordsEach(ids, "change typeface", (c) => {
        const marks = c.marks?.some((m) => m.font) ? marksAll(c.text, c.marks, { font: null }) : undefined;
        return { patch: { font, ...(marks ? { marks } : {}) }, after: { font: font ?? undefined, ...(marks ? { marks } : {}) } };
      }),
    );
  // (what a menu's own items reach: utils/menuScope `reachedOf`)
  const ofKind = reachedOf;
  const [startZoom] = useState(() => startingZoom(style));
  // Drops on the drawing: files, and objects and pictures out of Office (lib/drop)
  const dropRef = useRef<HTMLDivElement>(null);
  useDropZone(dropRef, dropZone, takesDrops);
  // (no text of the page's selected on it or over it: Meno's own selection is what selects here)
  useKeepUnselected(dropRef);
  // Render: a picture or a film of molecules in 3D, asked in a card over the canvas (docs/RENDER.md)
  const renders = usePart("renders");
  const workflow = usePart("workflow");
  // (one that came onto the page by nothing that waits for what draws it)
  useAhead("workflow", useEditor((s) => s.sets.length > 0 || s.steps.length > 0));
  // (slides and print frames, the talk given from them, and what is written for paper: likewise)
  const presenting = usePart("presenting");
  useAhead("presenting", useEditor((s) => s.slides.length > 0));
  // (the texts' sheets, and what the column shows of them: there wherever a page holds one)
  const column = usePart("column");
  const [rendering, setRendering] = useState<{ ids: number[]; motions: Motion[]; surfaces: boolean } | null>(null);
  const askRender = (ids: number[]) => {
    const st = store.getState();
    const ms = st.molecules3d.filter((m) => ids.includes(m.id));
    if (!ms.length || !renderer()) return;
    // (how it can move: turning, always; through its frames, where one has them; in its vibration, where one shows it)
    const shownRow = (id: number) => {
      const open = st.lists3d[id];
      const m = st.molecules3d.find((x) => x.id === id);
      const list = open && m ? listsAt(m, st.frames3d[id] ?? 0).find((r) => resultKey(r) === open.list) : undefined;
      return list && open?.row != null ? list.rows[open.row] : undefined;
    };
    const motions: Motion[] = ["turn", ...(ms.some((m) => (m.frames?.length ?? 0) > 0) ? (["frames"] as const) : []), ...(ms.some((m) => shownRow(m.id)?.move) ? (["vibration"] as const) : [])];
    setRendering({ ids: ms.map((m) => m.id), motions, surfaces: ms.some((m) => !!shownRow(m.id)?.surface) });
  };
  // Export: the kind and its options asked in a card over the canvas, then the file's name
  const [exporting, setExporting] = useState<{ writers: Writer[]; from?: string; what: Holds; selected: number[]; part: { part: Drawn; ids3d: number[] }; beside?: CardBeside; overWords?: boolean; cut?: string[] } | null>(null);
  // (there as the card is, which opens with it)
  const exportingHere = exporting && part("exporting");
  // (a card a menu's row opens holds the view where the menu had it, as the menu did: it goes back once the last of them has shut - menuRoom)
  const cardOpen = holdingCardOpen({ ask3d, askingChains, colourCard, coords, cornersCard, exporting, givingOrders, listed, naming, pdfCard, protonating, rendering, inkMode, menu });
  useEffect(() => (cardOpen ? menuAnchor.hold() : undefined), [cardOpen, menuAnchor]);
  // (the menu of words being written stands on the page as its other menus do)
  useEffect(() => {
    if (!active) return;
    const { takePage } = useTextMenu.on(store).getState();
    takePage({ anchor: menuAnchor, canvas: () => domRef.current });
    return () => takePage(null);
  }, [active, store, menuAnchor, domRef]);
  // (a talk begun shuts Export's card and Render's: nothing over a talk, its keys the talk's)
  useEffect(() => {
    if (!talking) return;
    setRendering(null);
    setExporting(null);
  }, [talking]);

  // Export: what is selected - its structures, arrows and words, its
  // molecules in 3D - as Meno writes it, or a plugin added that writes
  // molecules in 3D, where it holds any (the maintainer, 2026-10-10: Export
  // is for the selection; the whole page, by Select all first)
  const startExport = (taken: { part: Drawn; ids3d: number[] }, as?: string, at: { beside?: CardBeside; overWords?: boolean } = {}) => {
    const state = store.getState();
    const what = holdsOfDrawn(taken.part);
    const added = useReaders.getState().state;
    const theirs = what.solid ? pluginWriters(WRITER_PLUGINS.filter((p) => added[p.id] === "added")) : [];
    const card: typeof exporting = { writers: [...exportKinds(what).map((k) => WRITERS[k]), ...theirs], from: as ?? exportKindOf(state, what), what, selected: taken.ids3d, part: taken, ...at, ...(taken.part.column && presenting ? { cut: presenting.cutSaid(state, taken.part.column, styleOf(state.docStyle)) } : {}) };
    // (of what was selected as it was asked, where the card itself is still to come)
    doWith("exporting", store, () => setExporting(card));
  };
  // (asked for from outside the canvas: the rows chosen in the table of a PDF's compounds)
  const exportAsk = useEditor((s) => s.exportAsk);
  useEffect(() => {
    if (!exportAsk) return;
    store.getState().askExport(null);
    const box = dropRef.current?.getBoundingClientRect();
    startExport({ part: exportAsk.part, ids3d: [] }, exportAsk.as, exportAsk.by && box ? { beside: cardBeside(exportAsk.by, box, EXPORT_CARD_W), overWords: true } : {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportAsk]);

  // (a set: what it holds on the page; of a number or a table, or what a set holds off the page, there is nothing to write)
  const setDraws = (taken: { part: Drawn } | null) => !!taken && draws(taken.part);
  // (a slide right-clicked: the selection it is among, where that draws anything - else, the slide alone being a frame, what lies on it)
  const exportOnSlide = (id: number | null | undefined) => {
    const st = store.getState();
    const slide = st.slides.find((x) => x.id === id);
    // (a column: itself, at its own width, whatever is selected with it)
    const itself = () => (slide && presenting ? presenting.slideExport(st, slide, styleOf(st.docStyle)) : null);
    if (slide && isColumn(slide.paper)) return itself();
    const taken = clip.part();
    if (taken && draws(taken.part)) return taken;
    return itself();
  };

  // What the workspace does as a whole - opening, saving as, fitting, R and
  // S, its texts, its style, its workflow - on the right-click menu on empty
  // space; the keys say the same. (Save is the title bar's, and Ctrl/Cmd+S.)
  const texts = useEditor((s) => s.texts);
  const lostTexts = useEditor((s) => s.textsLost.length > 0);
  const steps = useEditor((s) => s.steps);
  const textsOpen = useEditor((s) => s.textsOpen);
  const reading = useEditor((s) => s.pdfs.some((p) => p.reading));
  const pdfsHeld = useEditor((s) => s.pdfs.length > 0);
  // (the talk's slides: print frames are in none)
  const slideCount = useEditor((s) => talkOf(s.slides).length);
  // (`at`: where on the page the menu was opened - where a new text's sheet goes)
  const canvasCommands = (at: { x: number; y: number }): CanvasCommand[] => [
    // (a tab's own workspace: not one in a document's object, which keeps its own)
    ...(ownTab
      ? [
          // (a text of its own, in the column of texts - Open… and Save As… are the save icon's, at the top right: layouts/SaveButton)
          ...(officeId == null ? [{ name: "New text file", part: "texts" as const, keys: "", run: () => store.getState().newText(at) }] : []),
        ]
      : []),
    // (a talk given from the slides on the page: docs/PRESENTING.md)
    ...(slideCount ? [{ name: "Present", part: "slides" as const, keys: IS_MAC ? shortcutLabel("\u21a9", true) : "F5", run: () => store.getState().present(0), divider: true }, { name: "Steps", part: "slides" as const, keys: "", run: () => store.getState().showStepList(true) }] : []),
    { name: "Fit to content", part: "drawing", changes: false, keys: shortcutLabel("1"), run: () => requestFit(true), divider: true },
    ...(texts.length || lostTexts || reading
      ? [
          textsOpen
            ? { name: "Hide texts", part: "texts" as const, keys: "", run: () => store.getState().closeTexts() }
            : {
                name: "Show texts",
                part: "texts" as const,
                keys: "",
                run: () => {
                  // (the PDF it showed, rising into it again; or the text)
                  const st = store.getState();
                  if (st.pdfShown != null && st.pdfs.some((p) => p.id === st.pdfShown && p.reading)) st.readPdf(st.pdfShown);
                  else if (st.texts.length || st.textsLost.length) st.showText(st.textShown ?? (st.texts[0] ?? st.textsLost[0]).id);
                  else if (st.pdfs.some((p) => p.reading)) st.readPdf(st.pdfs.find((p) => p.reading)!.id);
                },
              },
        ]
      : []),
    ...(pdfsHeld ? [{ name: "Find in PDF…", part: "pdfs" as const, keys: shortcutLabel("F"), run: openFind }] : []),
    { name: "Styles…", part: "drawing", keys: "", run: () => doWith("looks", store, openStyle), divider: true },
    // a workflow's steps on the page: every one that has not run or has changed, run - or all stopped
    ...(steps.length
      ? [
          { name: "Run all", part: "calculations" as const, keys: "", run: () => void runAllShown(), divider: true, note: runAllNote(wholeFlow(store.getState())) },
          ...(steps.some((x) => canStop(store.getState(), x.id)) ? [{ name: "Stop all", part: "calculations" as const, keys: "", run: () => store.getState().stopAll(), note: stopAllNote(steps, store.getState().jobsSeen) }] : []),
        ]
      : []),
  ];

  // (whether the pill at the bottom right says something is under way)
  const working = chem.state === "setting-up" || chem.state === "starting" || !!working3d || !!copyingShown || !!checkingFiles;
  // (where chemistry stands said as the line under Quick Add's SMILES field says it: one phrase, ./quickAddSmiles)
  const workingSaid =
    chem.state === "setting-up" || chem.state === "starting" ? `${chemistryStep(chem, chemShare, undefined, chemFetched)}…` : working3d || (copyingShown ? "Copying…" : `Checking ${checkingFiles}'s files…`);

  return (
    <div
      ref={dropRef}
      data-place="page"
      className={`flex-1 min-w-0 h-full relative select-none${fadeIn ? " meno-fade-in" : ""}`}
      onMouseDownCapture={handleMouseDownCapture}
      onMouseMove={handleWrapperMouseMove}
      onMouseLeave={handleWrapperMouseLeave}
      onClick={handleWrapperClick}
      onContextMenu={openMenu}
      // (no drag-and-drop of the system's own begins on the page: begun over text selected by
      // chance, it took the pointer's moves and its release from the gesture under way - a
      // structure dragged out of a set did not move, and then followed the pointer, the button up)
      onDragStart={(e) => e.preventDefault()}
      onPointerDownCapture={onRightDown}
      onPointerMoveCapture={onRightMove}
      onPointerUpCapture={onRightUp}
    >
      {/* Import error */}
      <div data-fit-top="" className="absolute top-3 left-1/2 -translate-x-1/2 z-50 max-w-[90%] flex flex-col items-center gap-2 pointer-events-none">
      <AnimatePresence>
      {alerts.map((a) => (
        <motion.div
          key={a.key}
          layout
          {...RISE}
          role={a.tells ? "status" : "alert"}
          onPointerEnter={a.key === "chem" ? () => setNoticePointed(true) : undefined}
          onPointerLeave={a.key === "chem" ? () => setNoticePointed(false) : undefined}
          className="pointer-events-auto flex items-start gap-2 rounded-md border border-gh-line bg-white/95 shadow-sm px-3 py-2 text-xs text-gh-black"
        >
          {a.tells ? <InformationCircleIcon className="h-4 w-4 shrink-0 text-accel-base" /> : <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-accel-accent" />}
          <AlertWords text={a.text} />
          {a.key === "import" && importError?.suggest && importError.again && <AddToRead suggest={importError.suggest} again={importError.again} />}
          {/* (a picture Meno read nothing from: the plugin chosen to read pictures, by name, run when asked) */}
          {a.key === "chem" && chemOffer && chemOffer.beside === chemError && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                const { run } = chemOffer;
                setChemOffer(null);
                run();
              }}
              className="shrink-0 rounded-md border border-gh-line px-2 py-0.5 transition-colors duration-150 ease-meno hover:bg-gh-base"
            >
              {chemOffer.what}
            </button>
          )}
          {/* (a role no plugin here fills: the plugins online that fill it, each to add) */}
          {a.key === "chem" && offerRole && chemError?.includes(noPluginSaid(offerRole)) && (
            <RoleOffer
              role={offerRole}
              done={() => {
                setChemError(null);
                useRoleOffer.setState({ role: null });
              }}
            />
          )}
          <button
            aria-label="Dismiss"
            title="Dismiss"
            onClick={(e) => {
              e.stopPropagation();
              a.dismiss();
            }}
            className="h-4 w-4 shrink-0 rounded-full hover:bg-gh-line"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </motion.div>
      ))}
      </AnimatePresence>
      </div>
      {/* an empty page: one quiet line in the middle of what is seen - not while anything is on its way to it, a card
          says what could not be read, Quick Add or a menu is open, something is dragged over, a talk is given, or something is in hand
          (docs/WORKSPACE.md, *An empty page*) */}
      <EmptyPageLine show={emptyPageLineShown({ active, empty: pageEmpty, waiting: !opened || !!dropping || onItsWayHere, card: !!importError, quickAdd: !!quickAdd, menu: !!menu, draggedOver, talking, inHand })} right={cover} page={comingOnto} drops={takesDrops} />
      {/* a file dropped being read: a quiet mark where it was dropped - come after a moment, so that a quick one shows
          none - until what it brings is placed, or the card saying why not takes its place */}
      <AnimatePresence>
        {active && dropping && (
          <motion.div
            key={`dropping-${dropping.key}`}
            exit={{ opacity: 0, transition: LEAVE }}
            role="status"
            aria-label="Opening what was dropped"
            className="meno-drop-mark pointer-events-none absolute z-40 flex h-7 w-7 items-center justify-center rounded-full border border-gh-line bg-white/95 shadow-sm"
            style={{ left: dropping.x - (dropRef.current?.getBoundingClientRect().left ?? 0) - 14, top: dropping.y - (dropRef.current?.getBoundingClientRect().top ?? 0) - 14 }}
          >
            <ArrowPathIcon className="h-4 w-4 text-gh-gray animate-spin motion-reduce:animate-none [animation-duration:2s]" aria-hidden />
          </motion.div>
        )}
      </AnimatePresence>
      {/* (what is under way, at the bottom of the page corner's one stack: ../../CornerStack) */}
      <InCorner>
        <AnimatePresence>
          {active && atomMaps.mapping && (
            <CornerPill key="mapping" said={atomMaps.mapping.phase} className="pl-3 pr-1.5 py-1">
              <PillWords>
                {atomMaps.mapping.arrowId < 0 ? (atomMaps.mapping.phase === "3d" ? "Making the structures' 3D structures…" : "Mapping the structures' atoms…") : atomMaps.mapping.phase === "3d" ? "Making the reaction's 3D structures…" : "Mapping the reaction's atoms…"}
              </PillWords>
              <Elapsed since={atomMaps.mapping.since} />
              <button
                onClick={atomMaps.stopMapping}
                className="rounded-full px-2 py-0.5 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base"
              >
                Stop
              </button>
            </CornerPill>
          )}
          {active && arriving && <ArrivingPill key="arriving" line={arriving} />}
          {active && redrawn && (
            <CornerPill key="cleaning" said={redrawn.said} className="pl-3 pr-1.5 py-1">
              <LayingSaid line={redrawn} />
            </CornerPill>
          )}
          {active && working && (
            <CornerPill
              key="working"
              said={`${workingSaid}:${making3d != null}`}
              className={making3d != null && working3d ? "pl-3 pr-1.5 py-1" : undefined}
            >
              <PillWords of={phraseOf(workingSaid)}>{workingSaid}</PillWords>
              {/* (making in 3D: how long, and stopped as the atom map is) */}
              {making3d != null && working3d && chem.state !== "setting-up" && chem.state !== "starting" && (
                <>
                  <Elapsed since={making3d} />
                  <button
                    onClick={() => stop3d.current?.()}
                    className="rounded-full px-2 py-0.5 text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base"
                  >
                    Stop
                  </button>
                </>
              )}
            </CornerPill>
          )}
        </AnimatePresence>
      </InCorner>
      {/* (a structure carried out of a PDF, over everything: components/StructureFlight) */}
      <StructureFlight />
      {/* (a compound's structure by its number in a PDF's text: components/CompoundCard) */}
      <CompoundCard />
      {/* (what the chemist opens over the canvas - its questions, cards and menus - in a layer of the window's own: layouts/OverCanvas) */}
      <OverCanvas over={dropRef} shown={active} measureKey={`${styleOpen}:${textsOpen}`}>
      <AnimatePresence>
        {coords && (
          <CoordinatesCard
            key="coordinates"
            structures={coords.structures}
            onPlace={(chosen) => {
              setCoords(null);
              putFound(store, coordinateMolecules(chosen, coords.source), coords.at, coords.named);
            }}
            onText={
              coords.asText &&
              (() => {
                setCoords(null);
                coords.asText!();
              })
            }
            onCancel={() => setCoords(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {listed && (
          <SmilesListCard
            key={`smiles-list-${listed.n}`}
            list={listed.list}
            onPlace={(chosen) => {
              setListed(null);
              void whileOnItsWay(tabId, () => clip.pasteList(chosen, listed.at));
            }}
            onText={() => {
              setListed(null);
              listed.asText();
            }}
            onCancel={() => setListed(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {ask3d && (
          <Ask3D
            key="ask3d"
            open={ask3d.open}
            onAll={() => {
              setAsk3d(null);
              void build3d(ask3d.blocks, "all", ask3d.replacing);
            }}
            onOne={() => {
              setAsk3d(null);
              void build3d(ask3d.blocks, "one", ask3d.replacing);
            }}
            onCancel={() => setAsk3d(null)}
          />
        )}
      </AnimatePresence>
      {/* (a save past the size Settings says, asked before it is written: fileActions) */}
      <AnimatePresence>
        {files.sizeAsked && (
          <LargeWorkspaceAsk
            key="large"
            bytes={files.sizeAsked.bytes}
            threshold={files.sizeAsked.threshold}
            steps={files.sizeAsked.steps}
            files={files.sizeAsked.files}
            noRoom={files.sizeAsked.noRoom}
            onKeepNoRaw={() => files.sizeAsked?.answer("no raw")}
            onSaveAll={() => files.sizeAsked?.answer("all")}
            onCancel={() => files.sizeAsked?.answer("cancel")}
          />
        )}
      </AnimatePresence>
      {/* (several files dropped or pasted together that can be one molecule's frames: asked where they were dropped, every time - utils/framesOfFiles) */}
      <AnimatePresence>
        {active && framesAsked && (
          <AskCard
            key="frames-of-files"
            id="frames-of-files-title"
            title={framesAsked.words.title}
            plain={{ label: framesAsked.words.each, on: () => framesAsked.answer("each") }}
            main={{ label: framesAsked.words.frames, on: () => framesAsked.answer("frames") }}
            onLetGo={() => framesAsked.answer(null)}
            at={askedAt(framesAsked.at, dropRef.current?.getBoundingClientRect())}
          >
            <p className="text-gh-gray mb-1">{framesAsked.words.said}</p>
          </AskCard>
        )}
      </AnimatePresence>
      {/* (a style changed in Settings while it was open, offered to it: a tab's own workspace alone) */}
      {takesFiles && <SettingsStyleAsk active={active} />}
      <AnimatePresence>
        {protonating && (
          <ProtonationCard
            key={`protonation-${protonatingTurn}`}
            protonation={protonating}
            beside={hydrogensAt}
            onCancel={() => setProtonating(null)}
            onMark={markProtonated}
            onAdd={async (forms, charges) => {
              const chosen = { forms, charges };
              setAddingHydrogens(true);
              try {
                if (keptAsDictionary(protonating, chosen)) await addHydrogensFromDictionary(store, protonating);
                else await addHydrogensAsChosen(store, protonating, chosen);
              } finally {
                setAddingHydrogens(false);
              }
              setProtonating(null);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {askingChains && (
          <ChainHydrogensCard
            key={`chains-${askingChains.id}`}
            asked={askingChains}
            beside={hydrogensAt}
            onCancel={letChainsGo}
            onMark={markChains}
            onAdd={async (chosen, waters) => {
              setAddingHydrogens(true);
              const sign = beforeLanding(() => {
                landingChains.current = null;
                setAddingHydrogens(false);
              });
              landingChains.current = sign.end;
              try {
                // (what is being done said first)
                await afterPaint();
                if (await addChainHydrogens(store, askingChains, chosen, waters, { stopped: sign.cancelled })) setAskingChains(null);
              } finally {
                sign.clear();
              }
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {givingOrders && (
          <OrdersCard
            key="orders"
            onDone={() => setGivingOrders(null)}
            onGive={(smiles) => ordersFromSmiles(store, givingOrders.id, givingOrders.atom, smiles)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {renders && rendering && renderer() && (
          <renders.Card
            key="render"
            plugin={renderer()!}
            motions={rendering.motions}
            surfaces={rendering.surfaces}
            molecules={rendering.ids.length}
            names={renders.moleculeNames(store.getState().molecules3d.filter((m) => rendering.ids.includes(m.id)))}
            onCancel={() => setRendering(null)}
            onRender={(ask, options) => {
              const ids = rendering.ids;
              setRendering(null);
              setChemError(null);
              renders.startRender(store, ids, ask, options).catch((e: unknown) => sayAboutMolecule(`Render failed: ${e instanceof Error ? e.message : String(e)}`, ids));
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {exporting && exportingHere && (
          <exportingHere.ExportCard
            key="export"
            writers={exporting.writers}
            from={exporting.from}
            what={exporting.what}
            selected={exporting.selected}
            beside={exporting.beside}
            // (under a table's button in the column it stands over the column)
            cover={exporting.overWords ? 0 : cover}
            overWords={exporting.overWords}
            known={(ids) => {
              const state = store.getState();
              const chosen = carriedOf(state, ids);
              return chosen.length ? knownOfMolecules(chosen, style3dOf(store.getState())) : {};
            }}
            skeletons={(ids) => {
              const state = store.getState();
              return carriedOf(state).filter((m, i) => ids.includes(state.molecules3d[i].id) && isSkeleton(m)).length;
            }}
            hydrogensAdded={(ids) => {
              const whole = carriedOf(store.getState(), ids).flatMap((m) => withHydrogensOneWay(m) ?? []);
              return { count: whole.length, said: hydrogensAddedSaid(whole) };
            }}
            bare={(ids, marked) => {
              const state = store.getState();
              return skeletonsWritten(carriedOf(state).filter((_, i) => ids.includes(state.molecules3d[i].id)), marked);
            }}
            said={(id, values) => [
              // (how many records an SD file has first; what is chosen and has no room in this kind of file; then what the file does not say of what it holds)
              ...(id === "sdf" ? sdRecordsSaid(exporting.part.part, () => exportedDrawn(store.getState(), exporting.part.part), values.frames === "all") : []),
              ...leftOutOfFileSaid(exporting.writers.find((w) => w.id === id)!, exporting.part.part),
              // (an RXN file: the structures apart from the arrow; a column of the page as a picture: what its edge cuts)
              ...(id === "rxn" ? apartFromArrowSaid(exporting.part.part, () => seenDrawing(exportedDrawn(store.getState(), exporting.part.part))) : []),
              ...(id === "svg" || id === "png" || id === "pdf" ? (exporting.cut ?? []) : []),
              ...(id === "pdb" ? exportingHere.pdbNotes(exporting.part.part.molecules3d ?? []) : id === "xyz" ? [xyzLeavesOut(exporting.part.part.molecules3d ?? [])].filter((s) => s !== null) : []),
            ]}
            measure={(id) => {
              const state = store.getState();
              const style = styleOf(state.docStyle);
              // (a column: its own size, and the typefaces its words are set in)
              if (exporting.part.part.column && presenting) return presenting.columnMeasured(exporting.part.part.column, exportingHere.pictureDrawn(exporting.part.part, state, style));
              // (a PDF as far as the pages of PDFs among it reach, which no other picture holds)
              const itsPdf = (door: Doors["presenting"] | null) => (door ? door.partDrawn : exportingHere.pictureDrawn)(exporting.part.part, state, style, learnPrinting);
              return id !== "pdf" ? exportingHere.pictureDrawn(exporting.part.part, state, style) : presenting ? itsPdf(presenting) : doorFor("presenting", store).then(itsPdf);
            }}
            ownWidth={exporting.part.part.column && presenting?.columnSaid(exporting.part.part.column)}
            onCancel={() => setExporting(null)}
            onExport={(writer, options, molecules) => {
              setExporting(null);
              void files.exportAs(writer, options, molecules, saidOnCard(writer, exporting.part.part));
            }}
          />
        )}
      </AnimatePresence>
      {/* the names of Quick Add's and the menus' icons, as the pointer rests on one (components/IconTips) - by the workspace in
          front alone: every tab stays mounted, and its listeners are the window's */}
      {active && <IconTips />}
      {/* a double-click on empty space: what can be put down there */}
      <AnimatePresence>
        {quickAdd && (
          <QuickAdd
            pictured={pictured}
            key={openingOf(quickAdd)}
            x={quickAdd.x}
            y={quickAdd.y}
            within={quickAdd.within}
            steps={offeredSteps(store.getState(), quickAdd.wire)}
            wired={!!quickAdd.wire}
            typed={!!quickAdd.typed}
            given={quickAdd.given}
            // (a group typed in its field - a ring's size, a group the dictionary has, a SMILES with its "*" - however Quick Add opened:
            //  named as it goes where the field is aimed, and drawn there on Enter, one step - utils/quickAddSmiles `groupTyped`)
            onGroup={groupTyped(store, quickAdd)}
            // (a template of the chemist's own by its name: put down as it was laid - utils/quickAddSmiles `templateTyped`)
            onTemplate={templateTyped(store, quickAdd)}
            // (a residue, a chain or a ligand of a PDB entry by its name or its number: selected - utils/entryTyped `partTyped`)
            onPart={partTyped(store, quickAdd)}
            // (words: over the arrow it was opened for, or - a text that is plainly no structure - where it is aimed: utils/wordsTyped)
            onWords={wordsTyped(store, quickAdd)}
            // (a pattern, a SMARTS: what it matches on the page selected - utils/patternTyped)
            onPattern={patternTyped(store, quickAdd)}
            onStep={(kind, by) => {
              const st = store.getState();
              const { at, wire } = quickAdd;
              st.setQuickAdd(null);
              // (its port that takes where Quick Add was opened - where the wire was let go; brought from an exit's port, close
              //  by that step's card instead, and wired in the same edit: model `addStepFrom`)
              // (its card opened where it still needs a value of its options: store `putDownStep`)
              onceThere("workflow", store, () => {
                const id = st.putDownStep(kind, by, at.x, at.y + PORT_DOWN, wire);
                // (and brought into view, with the sets it will give, where they are not: put down near the window's edge, or moved lower)
                const now = store.getState();
                const box = partsBounds({ sets: now.sets.filter((b) => b.made?.step === id), steps: now.steps.filter((s) => s.id === id), wires: [] });
                if (box) now.requestShow(box);
              }, `step ${kind} ${by} ${at.x} ${at.y}`);
            }}
            procedures={quickAdd.wire ? [] : proceduresSaved(procedures).map((p) => ({ id: p.id, name: p.name, needs: procedureNeeds(p.parts) }))}
            onProcedure={(id) => {
              const st = store.getState();
              const { at } = quickAdd;
              st.setQuickAdd(null);
              onceThere("workflow", store, () => void putAndShown(store, () => st.putDownProcedure(id, at.x, at.y)), `procedure ${id} ${at.x} ${at.y}`);
            }}
            onClose={closeQuickAdd}
            anchor={menuAnchor}
            onChain={(press) => {
              const { at } = quickAdd;
              store.getState().setQuickAdd(null);
              chainFrom(store, press, at, clientToWorld);
            }}
            onArrow={(press) => {
              const { at } = quickAdd;
              store.getState().setQuickAdd(null);
              arrowFrom(store, press, at, clientToWorld);
            }}
            onShape={(kind, press) => {
              const { at, had } = quickAdd;
              store.getState().setQuickAdd(null);
              if (kind === "brackets") bracketsFrom(store, press, clientToWorld, had);
              else shapeFrom(store, press, at, kind, clientToWorld);
            }}
            onOrbital={(form, press) => {
              store.getState().setQuickAdd(null);
              orbitalFrom(store, press, form, clientToWorld);
            }}
            onTable={(press) => {
              store.getState().setQuickAdd(null);
              tableFrom(store, press, clientToWorld);
            }}
            onSmiles={async (smiles, drawing) => {
              askedNext();
              // (read by Meno's own reader and drawn by its engine - there, selected, as a paste is; nothing, should this Quick Add
              // have gone while it was read, or its Stop been pressed: utils/quickAddSmiles - its field says that it is laid out)
              const done = laying.begun({ what: "arriving", stop: () => drawing.abort(), elsewhere: () => true });
              const read = await whileOpen(store, quickAdd, (signal) => smilesArriving(smiles, style, "refuse", signal), drawing).finally(done);
              if (!read) return;
              // (and the stereo it leaves open, said as a paste of it says it - about the centres, by the atoms it put down - and what
              //  its marks state that the drawing does not show)
              const had = new Set(store.getState().model.atoms.map((a) => a.id));
              if (putDownSmiles(store, quickAdd, withoutStereoOpen(read))) sayPutDown(read, had);
            }}
            onNamed={async (label, drawing) => {
              askedNext();
              // (a molecule the dictionary has, drawn from it - no plugin asked - and put down as a SMILES read is, waited for and let go
              //  of as one is: chem/resolve, utils/quickAddSmiles `namedArriving`)
              const done = laying.begun({ what: "arriving", stop: () => drawing.abort(), elsewhere: () => true });
              const drawn = await whileOpen(store, quickAdd, (signal) => namedArriving(label, style, signal), drawing).finally(done);
              if (!drawn) return;
              // (and what its name leaves open, said as of one read from a SMILES)
              const had = new Set(store.getState().model.atoms.map((a) => a.id));
              if (putDownSmiles(store, quickAdd, drawn)) sayPutDown({ ...drawn, opens: opensDrawn(drawn) }, had);
            }}
            onFound={async (found, service, ask, drawing) => {
              askedNext();
              // (a compound found by its name: its SMILES drawn as a typed one is, or its MOL block as a plugin's drawing is - but only
              //  where Meno reads it as the service's formula and charge, where the service gave those; its stereo left undefined there
              //  drawn open, and said, never given: chem/nameLookup)
              // (said to be laid out by the field, or by its look-up's own card - by the page where neither is there any more)
              const done = laying.begun({ what: "arriving", stop: () => drawing.abort(), elsewhere: () => store.getState().quickAdd === quickAdd || !!ask.under });
              const { signal } = drawing;
              const read = await (found.smiles !== undefined ? smilesArriving(found.smiles, style, "ignore", signal) : molblockArriving(found.molblock ?? "", style, signal)).finally(done);
              const why = notDrawnWhy(read, found, service);
              if (why) throw new Error(why);
              // (where Quick Add was opened, though it has closed since by anything but Escape - the view left where it is, a gesture
              //  or an edit under way let end first; nothing, should this workspace's tab have been closed: utils/quickAddSmiles `putDownFound`)
              if (!here.current) return;
              const had = new Set(store.getState().model.atoms.map((a) => a.id));
              if (putDownFound(store, quickAdd, withoutStereoOpen(read), addedName(found), () => ask.cancelled || signal.aborted || !here.current)) sayPutDown(read, had);
            }}
            onSaid={(words) => {
              if (here.current) setChemError(words);
            }}
            onGoesOn={goesOnSaid}
            onCoordinates={(structures) => {
              const { at } = quickAdd;
              store.getState().setQuickAdd(null);
              setCoords({ structures, at, source: "Pasted text", named: "Pasted structures" });
            }}
            onOutput={(text) => {
              const { at, typed } = quickAdd;
              store.getState().setQuickAdd(null);
              void putOutput(text, "Pasted text", at, !!typed);
            }}
            onChoose={(what) => {
              const { at } = quickAdd;
              store.getState().setQuickAdd(null);
              putIcon(store, what, at, viewBox());
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {asked && <ConfirmDiscard title={asked.title} message={asked.message} discardLabel={asked.label} onCancel={() => store.getState().letDelete(false)} onDiscard={() => store.getState().letDelete(true, asked)} />}
      </AnimatePresence>
      <AnimatePresence>
        {undoHeld && (
          <ConfirmDiscard
            title={undoHeld.title}
            message={undoHeld.message}
            discardLabel={undoHeld.label}
            onCancel={() => store.getState().letUndo(false)}
            onDiscard={() => store.getState().letUndo(true)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {naming && (
          <NameDialog
            title="Save as procedure"
            message="Its steps, as they are set, the wires among them and the sets they take their input from - not the molecules - to put down again from Quick Add."
            initial={suggestedName(naming)}
            saveLabel="Save"
            onCancel={() => setNaming(null)}
            onSave={(name) => {
              saveProcedure(name, naming);
              setNaming(null);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{inkMode && <PenCard mode={inkMode} onMode={(m) => store.getState().setInkMode(m)} onDone={endInk} />}</AnimatePresence>
      <AnimatePresence>
        {cornersCard &&
          (() => {
            const sh = store.getState().shapes.find((x) => x.id === cornersCard.id);
            const pointPx = layoutOpts.pointPx ?? pointOfStyle(store.getState().docStyle);
            if (!sh || sh.kind !== "rect") return null;
            return (
              <CornersCard
                key={`${cornersCard.x},${cornersCard.y}`}
                now={sh.radius ?? 0}
                most={roundestOf(sh.x1 - sh.x0, sh.y1 - sh.y0) / pointPx}
                rounded={roundedOfBondPt(pointPx)}
                onCorners={(pt) => store.getState().updateShape(sh.id, { radius: pt })}
                x={cornersCard.x}
                y={cornersCard.y}
                within={cornersCard.within}
                onClose={() => setCornersCard(null)}
              />
            );
          })()}
      </AnimatePresence>
      <AnimatePresence>
        {pdfCard &&
          (() => {
            const p = store.getState().pdfs.find((x) => x.id === pdfCard.id);
            if (!p) return null;
            const Card = pdfCard.kind === "numbers" ? PdfNumbersCard : PdfPagesCard;
            return (
              <Card
                key={`${pdfCard.kind}:${pdfCard.x},${pdfCard.y}`}
                pdf={p}
                at={pdfCard}
                onMade={(held, name) => putBeside(store.getState(), held, name, p)}
                onClose={() => setPdfCard(null)}
              />
            );
          })()}
      </AnimatePresence>
      <AnimatePresence>
        {colourCard && (
          <ColourCard key={`${colourCard.x},${colourCard.y}`} target={colourCard.target} x={colourCard.x} y={colourCard.y} within={colourCard.within} onClose={() => setColourCard(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
      {menu && (
        <PartMenu
          key={`${menu.x},${menu.y}`}
          target={menu}
          anchor={menuAnchor}
          onClose={closeMenu}
          // (the selection, where the menu reaches more than the thing right-clicked; else the thing - menuDelete)
          onDelete={() => {
            const st = store.getState();
            const more = menu.selection === "here" && menu.kind != null && menu.id != null && isScopedKind(menu.kind) && menuScope(st, menu.kind, menu.id).more;
            if (more) st.deleteSelection();
            else deleteFromMenu(st, menu, deletePart);
          }}
          // (what it acts on, said first)
          scope={(() => {
            const st = store.getState();
            // (a conversation's, on its frame: it, never selected)
            if (menu.kind === "conversation") return unselectedScope("conversation");
            if (menu.kind === "unit") return unitScope();
            // (an atom's or a bond's of a molecule in 3D: the atoms and bonds selected in it)
            if (menu.parts3d) return partsScope(st.chosen3d);
            if (menu.selection !== "here") return undefined;
            if (menu.kind != null && menu.id != null && isScopedKind(menu.kind)) return menuScope(st, menu.kind, menu.id);
            // (on the page beside the selection: whole structures', the selection's, or - of several kinds - as before)
            return pageScope(st) ?? undefined;
          })()}

          molecule3d={menu3d}
          records={menuRecords}
          measure3d={measure3dMenu}
          magnify={menuMagnify}
          lineUp={menuLineUp}
          onFrontBack={menuFrontBack}
          onArrowStyle={() => {
            if (menu.kind === "arrow" && menu.id != null) doWith("looks", store, () => openArrowStyle(menu.id!));
          }}
          onSaveAbbreviation={() => {
            const { model: m, sel } = store.getState();
            const atoms = atomsTaken(m, sel);
            const made = abbreviationFromSelection(m, atoms);
            if ("problem" in made) sayAbout(`This selection cannot be saved as an abbreviation. ${made.problem}`, atoms);
            else openSaveAbbreviation([...atoms], made.smiles, made.notKept);
          }}
          onSaveTemplate={() => {
            const { of, more } = templateSelected(store.getState());
            openSaveTemplate(of, more);
          }}
          onRunStep={() => {
            if (menu.kind !== "step" || menu.id == null) return;
            // (a program installed separately found nowhere: Settings, Plugins, where it is located)
            const s = store.getState().steps.find((x) => x.id === menu.id);
            if (s && missingFor(s)) return openSettingsAt("plugins");
            const id = menu.id;
            void runShown([id], () => store.getState().runStep(id));
          }}
          step={(() => {
            const s = menu.kind === "step" ? store.getState().steps.find((x) => x.id === menu.id) : undefined;
            if (!s) return undefined;
            const st = store.getState();
            // (a step deleted while its jobs were being started, and back by an undo: those it started went with it - no log or files to show)
            const jobs = !!(s.running?.jobs.length || (s.ran?.jobs?.length && st.jobsKept(s)));
            return {
              // (its jobs under way or being asked for, Meno's own working in turns, a Repeat going round: Stop)
              ...(canStop(st, s.id) ? { onStop: () => st.stopStep(s.id) } : { onRunFrom: () => void runShown(heldByRepeats(st, [s.id, ...stepsAfter(st, s.id)]), () => st.runFrom(s.id)), note: runNote(wholeFlow(st), s.id) }),
              ...(jobs && logHad(s) ? { onShowLog: () => void st.showStepLog(s.id) } : {}),
              ...(jobs ? { onShowFiles: () =>
                    void st
                      .showStepFiles(s.id)
                      .then((said) => said && sayOfWorkspace({ id: `show-files:${s.id}`, title: "Some files were not written out", text: said }, tabId, store))
                      .catch(() => {}) } : {}),
              // (a step a plugin does runs jobs, whose files the workspace's file keeps: workflow/keptJobs)
              ...(byOf(s) !== MENO.id ? { keepRaw: { kept: s.keepRaw !== false, set: (keep: boolean) => st.keepRawOutputs(s.id, keep) } } : {}),
              // (output Meno could not account for: each such job adopted on purpose, one at a time)
              ...(s.ran?.held && s.ran.unaccounted?.length && !s.running ? { adopt: s.ran.unaccounted.map((job) => ({ job, run: () => void st.adoptJob(s.id, job) })) } : {}),
            };
          })()}
          onStepOptions={() => {
            if (menu.kind === "step" && menu.id != null) store.getState().setWorkflowView({ openStep: menu.id });
          }}
          onRepeatSteps={(() => {
            if (menu.kind !== "step" || menu.id == null) return undefined;
            const st = store.getState();
            const pointed = st.steps.find((s) => s.id === menu.id);
            // (not a Repeat's own card, nor a step a Repeat holds already)
            if (!pointed || pointed.kind === "repeat" || st.steps.some((s) => s.kind === "repeat" && s.holds?.includes(pointed.id))) return undefined;
            const chosen = st.selFlow.steps.has(pointed.id) ? [...st.selFlow.steps] : [pointed.id];
            return () => {
              const made = store.getState().repeatSteps(chosen);
              // (one that cannot be made round them: why, said where the page's notices are)
              if (made && typeof made === "object") sayOfWorkspace({ id: "repeat-steps", title: "Repeat these steps", text: made.why }, tabId, store);
            };
          })()}
          onSaveProcedure={(menu.kind === "step" || menu.kind === "set") && menu.id != null ? () => {
            const st = store.getState();
            const start = menu.kind === "step" ? { step: menu.id! } : { set: menu.id! };
            const parts = procedureParts(st, flowOf(st, start));
            if (parts.steps.length) setNaming(parts);
          } : undefined}
          onOpenAsTable={(() => {
            if (menu.kind !== "set" || menu.id == null) return undefined;
            const st = store.getState();
            const set = st.sets.find((b) => b.id === menu.id);
            // (a table it holds; molecules in 3D or structures drawn, any - on the page and off it, all read)
            return set && (set.table || holdsMolecules(st, set) || (holdsOf(st, set) === "structures" && setStructures(st, set).length)) ? () => st.readSetTable(set.id) : undefined;
          })()}
          setCleanUp={(() => {
            if (menu.kind !== "set" || menu.id == null) return undefined;
            const { id } = menu;
            const st = store.getState();
            if (!structuresOfSet(st, id).length) return undefined;
            return { run: () => runCleanUp(structuresOfSet(store.getState(), id)), key: keyCleansSet(st, id) };
          })()}
          setHoldsOwn={(() => {
            if (menu.kind !== "set" || menu.id == null) return undefined;
            const st = store.getState();
            const set = st.sets.find((b) => b.id === menu.id);
            return set && holdsOwn(set) ? heldOwn(st, set) : undefined;
          })()}
          shownOnPage={(() => {
            // (a step's result set whose exit is wired on - right-clicked, or the one the wire right-clicked comes from: held off the page, or opened)
            if ((menu.kind !== "set" && menu.kind !== "wire") || menu.id == null) return undefined;
            const st = store.getState();
            const id = menu.kind === "set" ? menu.id : st.wires.find((w) => w.id === menu.id)?.from.set;
            const set = st.sets.find((b) => b.id === id);
            if (!set?.made || !st.wires.some((w) => w.from.set === set.id)) return undefined;
            return { shown: !!set.opened, set: (show: boolean) => store.getState().openHeld(set.id, show) };
          })()}
          keepInFile={(() => {
            if (menu.kind !== "set" || menu.id == null) return undefined;
            const set = store.getState().sets.find((b) => b.id === menu.id);
            return set?.made ? { kept: set.keep !== false, set: (keep: boolean) => store.getState().keepSet(set.id, keep) } : undefined;
          })()}
          onJoinConformers={menu.kind == null ? onJoinConformers : undefined}
          {...(menu.kind == null ? superposeRows : {})}
          joinKnownNot={joinNotNow}
          onUseAsInput={menu.selection === "here" && selectionAsSet() ? () => {
            const frame = selectionAsSet();
            if (!frame) return;
            selectionMadeSet(store, frame, (_, still) => still.selected && store.getState().clearSel());
          } : undefined}
          onSelectionAsTable={(() => {
            const frame = menu.selection === "here" ? selectionAsSet() : null;
            if (!frame || !tableOfFrame(store.getState(), frame)) return undefined;
            // (the set as Use as input makes it, one step to undo, and its own Open as a table)
            return () =>
              selectionMadeSet(store, frame, (set, still) => {
                const st = store.getState();
                st.readSetTable(set);
                if (still.selected) st.clearSel();
              });
          })()}
          onReadStructure={(() => {
            const st = store.getState();
            // (what it says lets go of what was offered before; an offer comes after it)
            let said: string | null = null;
            const ui = {
              working: setWorking3d,
              say: (why: string | null) => {
                said = why;
                // (of the picture or the PDF it was asked of: gone with it)
                if (why && menu.id != null && (menu.kind === "picture" || menu.kind === "pdf")) sayAboutMolecule(why, menu.id, menu.kind === "pdf" ? "pdfs" : "pictures");
                else setChemError(why);
                setChemOffer(null);
              },
              offer: (what: string, run: () => void) => setChemOffer({ what, run, beside: said }),
            };
            // (the figure in a box drawn on a PDF: the structure beside the PDF)
            const pdf = menu.kind === "pdf" ? st.pdfs.find((x) => x.id === menu.id) : undefined;
            const box = st.pdfBox;
            if (pdf && box?.id === pdf.id) return () => void readStructure(store, { sha256: pdf.sha256, page: box.page, box: box.box }, pdfRoom(pdf), ui);
            // (a picture cut out of a PDF here: the structure beside the picture)
            const pic = menu.kind === "picture" ? st.pictures.find((x) => x.id === menu.id) : undefined;
            const from = pic?.from;
            if (pic && from && st.pdfs.some((p) => p.sha256 === from.sha256)) return () => void readStructure(store, from, pictureRegion(pic), ui);
            // (any other picture: read by Meno - the plugin chosen to read pictures offered where it reads none - the structure beside it)
            if (pic && !isFilm(pic.media)) return () => void readStructure(store, { picture: pic }, pictureRegion(pic), ui);
            return undefined;
          })()}
          onShowSource={(() => {
            const st = store.getState();
            // (a picture cut out of a PDF: its box there)
            const pic = menu.kind === "picture" ? st.pictures.find((x) => x.id === menu.id) : undefined;
            const from = pic?.from;
            const fromPdf = from ? st.pdfs.find((p) => p.sha256 === from.sha256) : undefined;
            if (from && fromPdf) return () => showBoxFrom(fromPdf.id, from);
            const c = menu.kind === "caption" ? st.captions.find((x) => x.id === menu.id) : undefined;
            const pdf = c?.from ? st.pdfs.find((p) => p.sha256 === c.from!.sha256) : undefined;
            return c?.from && pdf ? () => showWordsFrom(pdf.id, c.from!) : undefined;
          })()}
          captionAlign={(() => {
            const c = menu.kind === "caption" ? store.getState().captions.find((x) => x.id === menu.id) : undefined;
            return c ? { now: c.grid && c.align === "justify" ? "left" : (c.align ?? "center"), cells: !!c.grid, set: (align) => store.getState().updateCaption(c.id, { align }) } : undefined;
          })()}
          tableLines={(() => {
            const c = menu.kind === "caption" ? store.getState().captions.find((x) => x.id === menu.id) : undefined;
            const grid = c?.grid;
            return c && grid ? { now: grid.lines ?? DEFAULT_TABLE_LINES, set: (lines) => store.getState().updateCaption(c.id, { grid: { ...grid, lines } }) } : undefined;
          })()}
          tableChanges={(() => {
            if (menu.kind !== "caption" || menu.id == null || !store.getState().captions.some((x) => x.id === menu.id && x.grid)) return undefined;
            const id = menu.id;
            const changes = tableRowsAndColumns(store, id).map(({ change, name }) => ({
              name,
              // (the cell right-clicked, followed as rows and columns come and go beside it: the menu stays open)
              run: () => {
                const at = tableCell.current?.menu === menu ? tableCell.current.at : tableCellAt(store, id, menu.at);
                if (at) tableCell.current = { menu, at: changeTable(store, id, change, at) };
              },
            }));
            // (the whole table, for other programs: done with it, as a copy is, the menu closes)
            const asText = () => {
              closeMenu();
              void clip.copyTable(id);
            };
            const heading = tableHeading(store, id);
            return [...changes, ...(heading ? [heading] : []), { name: "Copy as text", run: asText }];
          })()}
          words={(() => {
            const c = menu.kind === "caption" ? store.getState().captions.find((x) => x.id === menu.id) : undefined;
            if (!c) return undefined;
            const styles = stylesOf(c.text.length, c.marks).filter((_, i) => /\S/.test(c.text[i]));
            const st = store.getState();
            const ids = ofKind(menu, st.selCaptions, c.id);
            return {
              font: (
                <WordsFont
                  id={c.id}
                  label={layoutOpts.pointPx ? layoutOpts.fontPx / layoutOpts.pointPx : 10}
                  drawing={style.fontFamily}
                  onSize={(pt) => sizeWords(ids, pt)}
                  onLines={(lines) => spaceWords(ids, lines)}
                  onFont={(font) => faceWords(ids, font)}
                />
              ),
              bold: styles.length > 0 && styles.every((x) => x?.bold),
              italic: styles.length > 0 && styles.every((x) => x?.italic),
              list: c.text.split("\n").every((l) => !l.trim() || listItem(l)),
              onBold: () => st.styleWords(ids, "bold"),
              onItalic: () => st.styleWords(ids, "italic"),
              onList: () => {
                // (as a list's lines are made so while written: all of them items, or plain again - each as the one right-clicked goes)
                const isList = (w: Caption) => w.text.split("\n").every((l) => !l.trim() || listItem(l));
                const toList = !isList(c);
                wordsEach(
                  ids.filter((id) => {
                    const w = st.captions.find((x) => x.id === id);
                    return !!w && !w.grid && isList(w) !== toList;
                  }),
                  "edit text",
                  (w) => {
                    const ed = new WordsEditor(w.text, w.marks);
                    ed.sel = { anchor: 0, head: w.text.length };
                    ed.toggleList();
                    const next = { text: ed.text, marks: ed.marks() };
                    return { patch: next, after: next };
                  },
                );
              },
            };
          })()}
          onFitWords={(() => {
            const c = menu.kind === "caption" ? store.getState().captions.find((x) => x.id === menu.id) : undefined;
            return c?.width && (!c.name || c.name.wide) ? () => store.getState().updateCaption(c.id, { width: null }) : undefined;
          })()}
          onEditText={() => {
            const c = store.getState().captions.find((x) => x.id === menu.id);
            if (c) store.getState().setCaptionEdit({ id: c.id, at: { x: c.x, y: c.y } });
          }}
          nameRows={menuNames}
          onAddText={(() => {
            // (text under the structure right-clicked, belonging to it, the caret in it - none where it has its text already: utils/tiedCaptions)
            const st = store.getState();
            const at = menu.kind === "molecule3d" ? null : structureOfMenu(menu);
            const of: CaptionOf | null = menu.kind === "molecule3d" && menu.id != null ? { molecule: menu.id as number } : at != null ? { atom: at } : null;
            if (!of || tiedCaptionOf(st, of)) return undefined;
            return () => {
              const now = store.getState();
              const cam = camRef.current;
              const none = new Set<number>();
              // (a drawing's: the box its text keeps its place against as it changes - utils/tiedCaptions)
              const b =
                "atom" in of
                  ? drawnStructureBox(now.model, fragmentOf(now.model, of.atom), now.docStyle)
                  : selectedBox(
                      { ...now, sel: { atoms: none, bonds: none }, sel3d: new Set([of.molecule]), selCaptions: none, selArrows: none, selPluses: none, selPictures: none, selPdfs: none, selPdfPage: null, selTexts: none, selSlides: none, selShapes: none, selInks: none, captions: [], arrows: [], pluses: [] },
                      style,
                      (cam as { zoom?: number } | null)?.zoom ?? 1,
                      cam ? eyeOf(cam)?.z : undefined,
                    );
              if (!b) return;
              // (its middle across, a line's height under it - a molecule in 3D's under its frames chip, which is part of it as drawn)
              const m3 = "molecule" in of ? now.molecules3d.find((x) => x.id === of.molecule) : undefined;
              now.setCaptionEdit({ id: null, at: { x: (b.x0 + b.x1) / 2, y: ("atom" in of ? belowItsName({ ...now, style: now.docStyle }, of.atom, b.y0) : b.y0 - (m3 ? framesChipRoom(m3) : 0)) - layoutOpts.fontPx }, of });
            };
          })()}
          onFreeText={(() => {
            const c = menu.kind === "caption" ? store.getState().captions.find((x) => x.id === menu.id) : undefined;
            return c?.of ? () => store.getState().freeCaption(c.id) : undefined;
          })()}
          asLabel={menu.kind === "caption" && menu.id != null ? atomLabelOffered(store, menu.id) : undefined}
          // (the field Space pressed twice opens, beside the words, with them in it)
          onDrawWords={
            menu.kind === "caption" && menu.id != null
              ? drawWordsOffered(store, menu.id, (at) => {
                  const [on, r] = [menuAnchor.project(at), domRef.current?.getBoundingClientRect()];
                  return on && r ? { ...on, within: { width: r.width, height: r.height } } : null;
                })
              : undefined
          }
          picture={(() => {
            const p = menu.kind === "picture" ? store.getState().pictures.find((x) => x.id === menu.id) : undefined;
            if (!p) return undefined;
            const film = p.media === "video/mp4";
            return {
              film,
              playing: film ? filmPlaying(p.sha256) : null,
              onPlay: (on: boolean) => playFilm(p.sha256, on),
              onSave: () => trying(`save ${p.sha256}`, "Save", savePictureFile(p)),
            };
          })()}
          slide={(() => {
            const st = store.getState();
            // (by its place in the talk: print frames are in none)
            const talk = talkOf(st.slides);
            const i = menu.kind === "slide" ? talk.findIndex((x) => x.id === menu.id) : -1;
            if (i < 0) return undefined;
            const s = talk[i];
            return {
              onPresent: () => st.present(i),
              ...(i > 0 ? { onEarlier: () => st.orderSlide(s.id, i - 1) } : {}),
              ...(i < talk.length - 1 ? { onLater: () => st.orderSlide(s.id, i + 1) } : {}),
              onDuplicate: () => void st.duplicateSlide(s.id),
              around: !!s.around,
              onAround: () => st.updateSlide(s.id, { around: !s.around }),
              standard: isStandard(s),
              onShape: () => {
                const r = reshaped(s, isStandard(s) ? WIDE : STANDARD);
                st.updateSlide(s.id, { w: r.w, h: r.h });
              },
              onSelectOn: () => st.selectOnSlide(s.id),
              onSteps: () => st.showStepList(true),
              onPdf: () => void writeSlides(),
            };
          })()}
          printFrame={(() => {
            const st = store.getState();
            const f = menu.kind === "slide" ? st.slides.find((x) => x.id === menu.id) : undefined;
            if (!f?.paper) return undefined;
            return {
              paper: f.paper,
              onPaper: (paper: Paper) => {
                // (the frame made that paper about its middle: its size the paper's at the page's scale; or a column, as high as what is in it)
                const g = withPaper(f, paper, pointOfStyle(st.docStyle));
                st.updateSlide(f.id, { w: g.w, h: g.h, paper: g.paper });
              },
              onPrint: () => void printFrame(f.id),
              onSelectOn: () => st.selectOnSlide(f.id),
            };
          })()}
          cycle={(() => {
            const st = store.getState();
            const cy = menu.kind === "cycle" ? st.cycles.find((x) => x.id === menu.id) : undefined;
            if (!cy) return undefined;
            // (where on its line it was right-clicked: an arrow put there; one there already, near it, can be taken away)
            const at = cyclePointed.id === cy.id ? cyclePointed.angle : 0;
            const branches = cy.branches ?? [];
            const there = arrowsNear(branches, at);
            const near = there.index;
            const add = (way: "in" | "out") => {
              // (one arrow of each way at a place, at most: one near there already that way is not put there again)
              if (there[way]) return;
              st.updateCycle(cy.id, { branches: [...branches, { at, way }] });
              // (its words written at once, set on from its far end the gap clear of it as they grow, and kept as its own: Escape, or nothing written, leaves it without)
              const path = branchPath(cy, { at, way }, NOMINAL_BOND_LENGTH);
              st.setCaptionEdit({ id: null, at: path.end, beyond: { ...branchBeyond(path, NOMINAL_BOND_LENGTH), clear: path.points }, branch: { cycle: cy.id, at, way } });
            };
            return {
              onIn: () => add("in"),
              onOut: () => add("out"),
              inHere: there.in,
              outHere: there.out,
              ...(near >= 0 ? { onRemoveArrow: () => st.updateCycle(cy.id, { branches: branches.filter((_, i) => i !== near) }) } : {}),
              ccw: !!cy.ccw,
              onTurn: () => turnCycle(store, cy.id),
              gap: cy.gap ?? CYCLE_MARGIN,
              setGap: (gap: number) => st.updateCycles(ofKind(menu, st.selCycles, cy.id), { gap }),
              // (the arrow right-clicked, between two structures on the circle: its atom map, as a reaction arrow's - chem/cycleMaps)
              ...(() => {
                const of = cyclePointed.id === cy.id ? stepMapAt(st, cy.id, at) : null;
                if (!of) return {};
                const { map, standing, replacing } = of;
                const scheme = map ? schemeOfMap(pageSchemes(st), { structureMap: map.id }) : null;
                const numbering = scheme ? numberingWords(scheme.own) : null;
                const sideWords = ["the reactants", "the products"] as const;
                const closing = scheme ? closingSaid(scheme.closing, scheme.ring) : null;
                const notNumbered = scheme ? notNumberedSaid(scheme.notNumbered, sideWords) : null;
                const ids = map ? [map.id] : replacing;
                return {
                  atomMap: {
                    standing,
                    shown: scheme ? scheme.shown : map ? map.map.shown : standing === "changed",
                    maps: map?.map.maps.length ?? 0,
                    chosen: map?.map.chosen ?? 0,
                    onMake: () => void atomMaps.makeStructureMaps([{ ...of.step, cycle: cy.id }], place3d, replacing),
                    onShow: (shown: boolean) => store.getState().showStructureMaps(ids, shown),
                    onOther: () => store.getState().otherStructureMaps(ids),
                    onRenumber: () => store.getState().renumberStructureMaps(ids),
                    ...(numbering ? { numbering } : {}),
                    onExport: () => map && void files.exportReaction3d({ structureMap: map.id }),
                    ...(map ? { unpaired: unpairedSaid(map.map, sideWords) ?? undefined, metalAlone: metalAloneSaid(map.map, st.model) ?? undefined } : {}),
                    ...(closing ? { closing } : {}),
                    ...(notNumbered ? { notNumbered } : {}),
                  },
                };
              })(),
              // (the structures on it numbered, from the top round - utils/compoundNumbers)
              ...(() => {
                const page = { ...st, style: st.docStyle };
                if (!cycleCompounds(page, cy.id).length) return {};
                return { numberCompounds: { from: numberedFrom(page, { cycle: cy.id }), run: (from: number) => void numberAndSay({ cycle: cy.id }, from), ...numbersOffered({ cycle: cy.id }) } };
              })(),
              // (ends set by hand: those of the arrow right-clicked, and all)
              ...(() => {
                const set = Object.keys(cy.ends ?? {});
                if (!set.length) return {};
                const here = endsAt(cy, cycleThings(st.model, st.captions, styleOf(st.docStyle), [cy]), at).filter((k) => cy.ends?.[k] != null);
                return {
                  ...(here.length ? { onResetEnd: () => st.updateCycle(cy.id, { ends: Object.fromEntries(here.map((k) => [k, null])) }) } : {}),
                  onResetAll: () => st.updateCycle(cy.id, { ends: Object.fromEntries(set.map((k) => [k, null])) }),
                };
              })(),
            };
          })()}
          shape={(() => {
            const st = store.getState();
            const sh = menu.kind === "shape" ? st.shapes.find((x) => x.id === menu.id) : undefined;
            if (!sh) return undefined;
            return {
              ...(sh.kind === "rect" ? { onCorners: () => setCornersCard({ id: sh.id, x: menu.x, y: menu.y, within: menu.within }) } : {}),
              width: sh.width ?? null,
              onWidth: (width) => st.styleShapes(ofKind(menu, st.selShapes, sh.id), { width }),
              dash: !!sh.dash,
              onDash: () => st.styleShapes(ofKind(menu, st.selShapes, sh.id), { dash: !sh.dash }),
              ...(sh.kind === "brackets"
                ? {
                    brackets: {
                      round: !!sh.round,
                      onRound: (round) => st.styleShapes(ofKind(menu, st.selShapes, sh.id), { round }),
                      ...(ofKind(menu, st.selShapes, sh.id).length === 1
                        ? {
                            corner: {
                              word: sh.word ?? null,
                              own: ownWord(sh, st.model),
                              set: (word) => st.updateShape(sh.id, { word }),
                              onWrite: () => {
                                setMenu(null);
                                window.setTimeout(() => store.getState().setBracketTyping({ shape: sh.id }), 0);
                              },
                            },
                          }
                        : {}),
                    },
                  }
                : {}),
            };
          })()}
          onPdfsCompounds={(() => {
            // (two or more PDFs selected, as below: one set of all their compounds)
            const st = store.getState();
            const chosen = st.pdfs.filter((p) => st.selPdfs.has(p.id));
            if (chosen.length < 2 || (menu.kind === "pdf" ? !st.selPdfs.has(menu.id ?? -1) : menu.selection !== "here")) return undefined;
            return () => void compoundsAsSet(store, chosen.map((p) => p.id));
          })()}
          onCombinePdfs={(() => {
            // (two or more PDFs selected - right-clicked on one of them, or on the selection)
            const st = store.getState();
            const chosen = st.pdfs.filter((p) => st.selPdfs.has(p.id));
            if (chosen.length < 2 || (menu.kind === "pdf" ? !st.selPdfs.has(menu.id ?? -1) : menu.selection !== "here")) return undefined;
            return () =>
              void combined(chosen)
                .then(({ held, name, first }) => putBeside(store.getState(), held, name, first))
                .catch((e: unknown) => sayAboutMolecule(`Combine failed: ${e instanceof Error ? e.message : String(e)}`, chosen.map((p) => p.id), "pdfs"));
          })()}
          unit={(() => {
            const id = menu.kind === "unit" ? menu.id : null;
            const at = store.getState().model.atoms.filter((a) => id != null && a.sgroups?.some((g) => g.id === id));
            const mark = at[0]?.sgroups?.find((g) => g.id === id);
            if (id == null || !mark) return undefined;
            return {
              ...(mark.type === "SRU" ? { onCount: () => window.setTimeout(() => store.getState().setBracketTyping({ unit: id }), 0) } : {}),
              round: mark.bracketStyle === "paren",
              onRound: (round) => store.getState().updateUnit(id, { round }),
              onSelect: () => {
                const st = store.getState();
                const ids = new Set(at.map((a) => a.id));
                st.clearSel();
                st.setSel({ atoms: ids, bonds: new Set(st.model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)).map((b) => b.id)) });
              },
            };
          })()}
          onBracketsAround={bracketsAround(store, menu, () => {
            const cam = camRef.current;
            return selectedBox(store.getState(), style, (cam as { zoom?: number } | null)?.zoom ?? 1, cam ? eyeOf(cam)?.z : undefined);
          })}
          onBoxAround={
            menu.selection === "here"
              ? () => {
                  const st = store.getState();
                  const cam = camRef.current;
                  const b = roomSelected(st, style, (cam as { zoom?: number } | null)?.zoom ?? 1, cam ? eyeOf(cam)?.z : undefined);
                  // (a rectangle a third of a bond clear of it, its corners rounded)
                  const box = b && { kind: "rect" as const, x0: b.x0 - SHAPE_PAD, y0: b.y0 - SHAPE_PAD, x1: b.x1 + SHAPE_PAD, y1: b.y1 + SHAPE_PAD };
                  if (box) st.addShape({ ...box, radius: roundedPt(box.x1 - box.x0, box.y1 - box.y0, pointOfStyle(st.docStyle)) });
                }
              : undefined
          }
          onSlideAround={
            menu.selection === "here"
              ? () => putAroundSelection(store, "slide", slideAround, seenFrom)
              : undefined
          }
          onStep={
            menu.selection === "here" && presenting?.stepTargets(store.getState(), viewBox()).length
              ? (motion) => {
                  // (a step more each time it is chosen: the menu shut, and the step shown where it stands among the others)
                  const st = store.getState();
                  closeMenu();
                  if (st.addStepsForSelection(motion, viewBox())) st.showStepList(true);
                }
              : undefined
          }
          onMorph={
            menu.selection === "here" && presenting?.morphOffered(store.getState(), viewBox())
              ? () => {
                  // (a single thing waits for the one it becomes: the list, shown, says what to press)
                  const st = store.getState();
                  closeMenu();
                  st.showStepList(true);
                  st.morphSelected(viewBox());
                }
              : undefined
          }
          onPrintFrameAround={
            menu.selection === "here"
              ? // (centred on it, standing or on its side as it is taller or wider: never larger than its paper, nor anything made smaller)
                () => putAroundSelection(store, "print frame", (room) => printFrameAround(room, pointOfStyle(store.getState().docStyle)), seenFrom)
              : undefined
          }
          onRender={(() => {
            if (!renderer()) return undefined;
            if (menu.kind === "molecule3d" && menu.selection !== "here" && menuMolecule) return () => doWith("renders", store, () => askRender([menuMolecule.id]));
            if (menu.selection !== "here") return undefined;
            const ids = [...store.getState().sel3d];
            return ids.length ? () => doWith("renders", store, () => askRender(ids)) : undefined;
          })()}
          text={(() => {
            const t = menu.kind === "text" && menu.id != null ? store.getState().texts.find((x) => x.id === menu.id) : undefined;
            if (!t) return undefined;
            // (a calculation's output: read as one opened is, by its reader - never in part as coordinates)
            const output = outputKindIn(t.text) != null;
            const found = output ? [] : readCoordinates(t.text, quotedTables());
            return {
              icon: !!t.icon,
              onRead: () => store.getState().readText(t.id),
              onIcon: () => store.getState().setTextIcon(t.id, !t.icon),
              ...(output ? { onStructures: () => void putOutput(t.text, t.name, pasteTarget()) } : found.length ? { onStructures: () => setCoords({ structures: found, at: pasteTarget(), source: t.name, named: t.name }) } : {}),
              ...(() => {
                const table = tableOfText(t.name, t.text);
                const at = pasteTarget();
                // (beside the text, to its right, level with it - where it has a sheet on the page)
                const put = () => {
                  const now = store.getState().texts.find((x) => x.id === t.id);
                  if (!table || !now) return;
                  const room = sheetRoom(now);
                  store.getState().placeTable(table, room ? { x: room.x1 + GAP + TABLE_SET.w / 2, y: (room.y0 + room.y1) / 2 } : at, now.name);
                };
                return table ? { onTable: () => onceThere("workflow", store, put, `table ${t.id}`) } : {};
              })(),
            };
          })()}
          conversation={(() => {
            // (a conversation right-clicked on its frame: read in the column, as a double-click on its tab or its card reads it;
            //  deleted, as the key on its tab deletes it - not while it talks)
            const st = store.getState();
            const c = menu.kind === "conversation" ? st.conversations.find((x) => x.id === menu.id) : undefined;
            if (!c) return undefined;
            return { onRead: () => store.getState().readConversation(c.id), talking: !!st.talking[c.id]?.running };
          })()}
          pdf={(() => {
            const p = menu.kind === "pdf" ? store.getState().pdfs.find((x) => x.id === menu.id) : undefined;
            if (!p) return undefined;
            const st = store.getState();
            // (right-clicked on a link: followed from here alone - opened, or its place gone to, remembered for Back)
            const link = menu.link;
            const row = link ? linkRow(link) : null;
            return {
              ...(link && row ? { link: { ...row, run: () => followLink(store, store.getState().pdfs.find((x) => x.id === p.id) ?? p, link) } } : {}),
              spread: !!p.spread,
              icon: !!p.icon,
              onSpread: () => st.spreadPdfs(ofKind(menu, st.selPdfs, p.id), !p.spread),
              onWrite: () => st.setInkMode({ tool: "pen", color: null, width: 0 }),
              ...(p.spread && p.placed?.length ? { onRows: () => st.pdfPagesInRows(p.id) } : {}),
              onIcon: () => st.iconPdfs(ofKind(menu, st.selPdfs, p.id), !p.icon),
              ...(!p.spread && !p.icon && p.page < p.pages.length - 1 ? { onNext: () => st.turnPdf(p.id, p.page + 1) } : {}),
              ...(!p.spread && !p.icon && p.page > 0 ? { onPrevious: () => st.turnPdf(p.id, p.page - 1) } : {}),
              onRead: () => st.readPdf(p.id),
              onCompounds: () => void compoundsAsSet(store, ofKind(menu, st.selPdfs, p.id)),
              onNumbers: () => setPdfCard({ kind: "numbers", id: p.id, x: menu.x, y: menu.y, within: menu.within }),
              onPages: () => setPdfCard({ kind: "pages", id: p.id, x: menu.x, y: menu.y, within: menu.within }),
              onSave: () => trying(`save ${p.sha256}`, "Save", savePdfFile(p)),
              onPrint: () => printPdfNow(p),
              ...(printingKnown(p.sha256) === "no" ? { printNot: true } : {}),
              ...(selects(st.pdfSel) && st.pdfSel.id === p.id ? { onCopy: () => void copyWords() } : {}),
              // (the coordinates in the words selected, or in the box drawn: the structures they hold, shown before they are placed)
              ...(selects(st.pdfSel) && st.pdfSel.id === p.id
                ? (() => {
                    const { from, to } = ordered(st.pdfSel!);
                    return { onStructures: () => void structuresFrom(selectedPlaced(st.pdfSel!, p), p.name, from.page, to.page, pasteTarget()) };
                  })()
                : st.pdfBox?.id === p.id
                  ? { onStructures: () => void structuresFrom(boxedPlaced(st.pdfBox!, p), p.name, st.pdfBox!.page, st.pdfBox!.page, pasteTarget()) }
                  : {}),
              // (structures picked in it: put on the page beside it, one step - or copied - read as each was)
              ...(st.pdfStructures?.id === p.id
                ? (() => {
                    const picked = st.pdfStructures.picks.flatMap((k) => {
                      const s = pickedStructure(p.sha256, k);
                      return s && "model" in s.read ? [{ sha256: p.sha256, page: k.page, key: k.key, model: s.read.model }] : [];
                    });
                    const models = picked.map((s) => s.model);
                    // (a pick whose figure is no longer read - and kept - is said, never left out unsaid)
                    const missing = st.pdfStructures.picks.length - models.length;
                    const said = () => (missing ? sayAboutMolecule(missing === 1 ? "1 picked structure is not available: point at it again to read it." : `${missing} picked structures are not available: point at them again to read them.`, p.id, "pdfs") : nextAsked());
                    if (!models.length) return { onPutStructures: said, onCopyStructures: said };
                    const model = inRow(models, NOMINAL_BOND_LENGTH);
                    return {
                      onPutStructures: () => {
                        said();
                        const now = store.getState();
                        const style = styleOf(now.docStyle);
                        now.putRead(placedBeside({ model }, pdfRoom(p), [...pageBoxes(now, style), ...conversationRooms(now)], style).model, numbersOf(picked));
                      },
                      onCopyStructures: () => {
                        said();
                        trying("copy", "Copy", writeClipboard(clipItems(model)));
                      },
                    };
                  })()
                : {}),
              // (a box drawn on it: put on the page, or copied, as a picture)
              ...(st.pdfBox?.id === p.id
                ? (() => {
                    const box = st.pdfBox;
                    return { onPutBox: () => void putBox(store, p, box, pasteTarget()), onCopyBox: () => void copyBox(p, box) };
                  })()
                : {}),
            };
          })()}
          onCleanUp={() => runCleanUp(askedAtMenu(store.getState(), menu, structureAt(menu.kind, menu.id)))}
          cleanUpWith={cleanUpWithAtMenu}
          keyCleansPart={(() => {
            // (the key, with a selection, cleans each structure it holds only some of by its part; with a set selected, the set's too)
            const { model, sel } = store.getState();
            if (menu.kind != null && setsSelected(store.getState()).length) return true;
            if (!sel.atoms.size && !sel.bonds.size) return false;
            return fragmentsHolding(model, [...sel.atoms, ...model.bonds.filter((b) => sel.bonds.has(b.id)).map((b) => b.a)], false).some((f) => !!partSelected(model, f, sel.atoms, sel.bonds));
          })()}
          onCleanUpPart={
            // (two or more atoms or bonds of the structure under the pointer selected, and the part they make less than all of it)
            partAtMenu != null ? () => runCleanUp(partAtMenu, CLEAN_UP_DEFAULTS, { part: store.getState().sel }) : undefined
          }
          onMake3d={() => {
            const around = menu.selection === "here" ? atomsTaken(store.getState().model, store.getState().sel) : structureAt(menu.kind, menu.id);
            if (around != null) void make3d(typeof around === "number" ? [around] : around);
          }}
          asChair={(() => {
            const asked = ringsAtMenu?.asChair;
            if (!asked) return undefined;
            if (asked !== true) return { why: asked.refused };
            return {
              run: () => {
                // (each ring drawn now, one after another on the drawing as it is: one step)
                const made = chairsOn(store.getState().model, ringsAtMenu.rings);
                if (!made) return;
                const said = "refused" in made ? made.refused : store.getState().drawAsChair(made);
                if (said) sayAbout(said, ringsAtMenu.rings.flat());
              },
            };
          })()}
          projection={(() => {
            // (a ring right-clicked inside, or atoms and bonds selected together: their rings with depth laid flat, their chairs flipped -
            //  just those, every other ring keeping its form)
            if (menu.kind === "ring" || menuParts) {
              if (!ringsAtMenu?.deep.length) return undefined;
              const { deep, flip, rings } = ringsAtMenu;
              return {
                flat: () => runFlat(deep),
                ...(flip
                  ? {
                      flip: () => {
                        const f = flipsOn(store.getState().model, rings);
                        if (!f) return;
                        if ("refused" in f) sayAbout(f.refused, rings.flat());
                        else store.getState().placeSolid(f.moves, "flip chair");
                      },
                    }
                  : {}),
              };
            }
            // (a chair the Projections tool put down: laid out flat, wedges for its depth - and flipped, where it can be)
            const at = structureOfMenu(menu);
            if (at == null) return undefined;
            const offered = projectionOffered(store.getState().model, menu.kind === "bond" ? { kind: "bond", id: menu.id, at } : { kind: "atom", id: menu.kind === "atom" ? menu.id : at, at });
            if (!offered) return undefined;
            const { flip, fuseOn: bondId } = offered;
            return {
              flat: () => runCleanUp(at, DRAWN_FLAT),
              ...(bondId != null
                ? {
                    fuse: FUSE_WAYS.map(({ how, name }) => ({
                      name,
                      run: () => {
                        const now = store.getState();
                        const made = fusedOn(now.model, fragmentOf(now.model, at), bondId, how);
                        if (!made) return;
                        if ("refused" in made) sayAbout(made.refused, fragmentOf(now.model, at));
                        else now.addSolid(made.atoms, made.bonds, "fuse chair");
                      },
                    })),
                  }
                : {}),
              ...(flip
                ? {
                    flip: () => {
                      if ("refused" in flip) sayAbout(flip.refused, fragmentOf(store.getState().model, at));
                      else store.getState().placeSolid(flip.moves, "flip chair");
                    },
                  }
                : {}),
            };
          })()}
          donorsSaid={menu.kind === "atom" && menu.id != null ? shapeOfAtom(store.getState().model, menu.id) : undefined}
          figure={(() => {
            // (its structure read from a figure: where it came from - and, not yet said to be checked, saying so, one step)
            const at = structureOfMenu(menu);
            if (at == null) return undefined;
            const st = store.getState();
            const atoms = fragmentOf(st.model, at);
            const note = figureNotesOf(st.model).find((n) => n.atoms.has(at));
            if (!note) return undefined;
            const from = st.pdfs.find((p) => p.sha256 === note.sha256)?.name ?? st.pictures.find((p) => p.sha256 === note.sha256)?.name ?? "the figure";
            return { from: figureNoteSource(from, note.page), ...(note.checked ? {} : { run: () => st.setFigureChecked([...atoms], true) }) };
          })()}
          nearly={(() => {
            // (drawn as something near what its file has: said to have been checked, one step)
            const st = store.getState();
            const structure = structureOfMenu(menu);
            const at: NearlyAt | null =
              structure != null ? { atoms: new Set(fragmentOf(st.model, structure)) } : (menu.kind === "caption" || menu.kind === "arrow" || menu.kind === "shape" || menu.kind === "push" || menu.kind === "ink") && menu.id != null ? { kind: menu.kind, id: menu.id } : null;
            return at && nearlySaid(st, at) ? () => st.setNearlyChecked(at) : undefined;
          })()}
          labels={(() => {
            // (its structure's labels an earlier Meno's file left in doubt: said to have been checked, one step)
            const at = structureOfMenu(menu);
            if (at == null) return undefined;
            const st = store.getState();
            const note = layoutNotesOf(st.model).find((n) => n.atoms.has(at));
            if (!note?.labels.size) return undefined;
            const here = menu.kind === "atom" && note.labels.has(at) ? () => st.setLabelsChecked([at]) : undefined;
            return { n: note.labels.size, run: () => st.setLabelsChecked([...note.labels.keys()]), here };
          })()}
          stereo={stereoAtMenu ? { name: stereoAtMenu.name, run: () => showStereo(stereoAtMenu) } : undefined}
          properties={
            propertiesAtMenu
              ? { name: propertiesAtMenu.shown ? "Hide properties" : "Show properties", run: () => store.getState().setPropertiesShown(propertiesAtMenu.atoms, !propertiesAtMenu.shown) }
              : undefined
          }
          fischer={(() => {
            // (the structure right-clicked drawn as a Fischer projection: read so, on the chemist's word - one step)
            const at = structureOfMenu(menu);
            return at != null && fischerCentres(store.getState().model, at).length ? { run: () => void store.getState().readFischer(at) } : undefined;
          })()}
          numbers={(() => {
            const st = store.getState();
            // (what the menu's own rows reach: the structures selected, the atoms selected, or the thing - utils/menuScope)
            const reach =
              menu.selection !== "here" || menu.parts3d
                ? undefined
                : menu.kind != null && menu.id != null && isScopedKind(menu.kind)
                  ? menuScope(st, menu.kind, menu.id).menu
                  : (pageScope(st)?.menu ?? undefined);
            const got = numbersItemsFor({ ...st, molecules3d: st.molecules3d, model: st.fullModel }, { ...menu, ...(reach ? { reach } : {}) });
            if (!got) return undefined;
            return {
              items: got.items.map((it) => ({ name: it.name, run: () => st.setAtomNumbers(it.of, it.show, it.drawn) })),
              kinds: got.kinds.map((k) => ({ name: k.name, checked: k.checked, run: () => st.setAtomNumberKind(k.molecules, k.kind, k.drawn) })),
            };
          })()}
          onTurnOver={(axis) => store.getState().turnSelectionOver(axis)}
          // (an atom's charge and unpaired electron: every atom selected with it, one step - docs/EDITOR-2D.md, *Selecting*)
          onCharge={(step) => {
            if (menuParts) return store.getState().stepCharges(store.getState().sel.atoms, step);
            if (menu.kind !== "atom" || menu.id == null) return;
            const { sel } = store.getState();
            if (menu.selection === "here" && sel.atoms.has(menu.id) && sel.atoms.size > 1) store.getState().stepCharges(sel.atoms, step);
            else chargeAtom(menu.id, step);
          }}
          onRadical={() => {
            const st = store.getState();
            if (menuParts) return st.setRadicals(st.sel.atoms, ![...st.sel.atoms].every((id) => st.model.atoms.find((a) => a.id === id)?.radical));
            if (menu.kind !== "atom" || menu.id == null) return;
            if (menu.selection === "here" && st.sel.atoms.has(menu.id) && st.sel.atoms.size > 1) st.setRadicals(st.sel.atoms, !st.model.atoms.find((a) => a.id === menu.id)?.radical);
            else radicalAtom(menu.id);
          }}
          radical={
            menuParts
              ? [...store.getState().sel.atoms].every((id) => model.atoms.find((a) => a.id === id)?.radical)
              : !!model.atoms.find((a) => a.id === menu.id)?.radical
          }
          onChain={(() => {
            const a = menu.kind === "atom" && menu.id != null ? model.atoms.find((x) => x.id === menu.id) : undefined;
            if (!a) return undefined;
            return canTakeBond(readAs(a), valenceTakenAt(a.id, model), a.charge ?? 0, a.radical)
              ? () => store.getState().startExtend(a.id, "chain", true)
              : undefined;
          })()}
          onExpand={
            menu.kind === "atom" && menu.id != null && expandable(model, menu.id)
              ? () => store.getState().expandAbbreviation(menu.id!)
              : undefined
          }
          onEditLabel={(() => {
            const a = menu.kind === "atom" && menu.id != null ? model.atoms.find((x) => x.id === menu.id) : undefined;
            if (!a) return undefined;
            // (an atom's own item: on a selected atom, written on every atom selected, the field opened on this one, holding what it says)
            const { sel } = store.getState();
            const atoms = menu.selection === "here" && sel.atoms.has(a.id) && sel.atoms.size > 1 ? [...sel.atoms] : undefined;
            // (a carbon drawn as a corner: a C, selected, to be typed over)
            const bare = labelTextOf(a) === "";
            return () => store.getState().beginLabelEdit(a.id, bare ? "C" : "", { select: bare, ...(atoms ? { atoms } : {}) });
          })()}
          labelWeight={menuLabelWeight}
          labelSide={(() => {
            // (the side its label runs to - on every atom selected with it whose label can be set so: one step)
            // (the store sets it only where it can be drawn so, in one pass: store setLabelSides)
            const a = menu.kind === "atom" && menu.id != null ? model.atoms.find((x) => x.id === menu.id) : undefined;
            const sides = menuLabelSides;
            if (!a || !sides) return undefined;
            return {
              // (what is drawn: a side set that cannot be, as Automatic)
              now: a.labelSide && sides.includes(a.labelSide) ? a.labelSide : null,
              sides,
              set: (side: LabelSide | null) => {
                const st = store.getState();
                const many = menu.selection === "here" && st.sel.atoms.has(a.id) && st.sel.atoms.size > 1;
                st.setLabelSides(many ? st.sel.atoms : [a.id], side);
              },
            };
          })()}
          asTyped={(() => {
            const a = menu.kind === "atom" && menu.id != null ? model.atoms.find((x) => x.id === menu.id) : undefined;
            // (not an NH3 typed alone, drawn as it was typed)
            return a?.typed && a.typed !== a.el && !ligandTyped(a, { el: "Pd" }) ? { typed: a.typed, run: () => store.getState().labelAsTyped(a.id) } : undefined;
          })()}
          // (a bond's kind: the bonds selected, where the one right-clicked is among them - one step for all)
          bondKind={(() => {
            const st = store.getState();
            // (atoms and bonds together, right-clicked on an atom: the bonds selected with it)
            const id = menu.kind === "bond" ? menu.id : menuParts ? [...st.sel.bonds][0] : null;
            return id != null ? bondKindMenu(st, id) : undefined;
          })()}
          // (which of two crossing bonds is in front, where no depth says it: at the crossing nearest the pointer - chem/crossings)
          crossing={menu.kind === "bond" && menu.id != null ? crossingMenu(store.getState().model, menu.id, menu.at, store.getState().orderCrossing) : undefined}
          canvas={canvasCommands(menu.at)}
          // (Export writes what is drawn: a selection of PDFs and texts' sheets alone has nothing for it)
          // (on a slide that draws nothing itself, what lies on it - and offered where something does: presenting/printPage `slideExport`)
          onExport={menu.selection === "here" && selectedOf({ ...store.getState(), selPdfs: new Set(), selTexts: new Set() }).any && (menu.kind !== "slide" || exportOnSlide(menu.id)) && (menu.kind !== "set" || setDraws(clip.part())) ? () => {
            const taken = menu.kind === "slide" ? exportOnSlide(menu.id) : clip.part();
            const st = store.getState();
            if (taken) startExport(taken, undefined, { beside: besideExported(st, styleOf(st.docStyle), menuAnchor, taken.part.column) });
          } : undefined}
          // (an electron-pushing arrow, or a fishhook, from the atom or the bond right-clicked - utils/menuTarget#pushFromMenu)
          onPush={(() => {
            const from = pushFromMenu(menu);
            if (!from) return undefined;
            return (half: boolean, press?: React.PointerEvent) =>
              store.getState().setPushDraw({ from, half, pointer: press ? clientToWorld(press.clientX, press.clientY) ?? menu.at : menu.at, to: null });
          })()}
          // (an arrow between atoms from the atom right-clicked, or one of the bond's - utils/menuTarget#linkFromMenu)
          onLink={(() => {
            const from = linkFromMenu(menu, store.getState().model);
            if (!from) return undefined;
            return (press?: React.PointerEvent) =>
              store.getState().setPushDraw({ from, half: false, pointer: press ? clientToWorld(press.clientX, press.clientY) ?? menu.at : menu.at, to: null, link: true });
          })()}
          link={(() => {
            if (menu.kind !== "push" || menu.id == null) return undefined;
            const st = store.getState();
            const l = st.relations.find((x) => x.id === menu.id && x.kind === "link");
            if (!l) return undefined;
            return {
              heads: l.shape?.heads ?? [true, true],
              setHeads: (heads: readonly [boolean, boolean]) => st.updateLink(l.id, { heads }),
              filled: l.shape?.head === "filled",
              setFilled: (filled: boolean) => st.updateLink(l.id, { head: filled ? "filled" : "open" }),
              dash: !!l.shape?.dash,
              setDash: (dash: boolean) => st.updateLink(l.id, { dash }),
              ...(l.shape?.side ? { onUnside: () => st.updateLink(l.id, { side: null }) } : {}),
            };
          })()}
          arrow={(() => {
            // (an arrow right-clicked: what it is, each choice one step)
            const st = store.getState();
            const a = menu.kind === "arrow" && menu.id != null ? st.arrows.find((x) => x.id === menu.id) : undefined;
            if (!a) return undefined;
            const set = (patch: ArrowFormPatch) => store.getState().setArrowForm(ofKind(menu, st.selArrows, a.id), patch);
            // (the head whose own line was right-clicked, where it has several, as it is drawn with its words: lib/chem/arrowBranches)
            const head = headsOf(a) > 1 ? headBy(a, menu.at) : null;
            return {
              branched: headsOf(a) > 1,
              ...(branchable(a) && headsOf(a) < HEADS_MOST ? { onAddHead: () => store.getState().addArrowHead(a.id) } : {}),
              // (one more step in its scheme: a copy of its starting material, and room for it on the row - utils/stepPutIn)
              ...(stepPlace(st, a.id, menu.at)?.tail.length ? { onAddStep: () => addStep(store, a.id, menu.at) } : {}),
              // (words over it, the caret in them: kept, they are this arrow's as any put down by it are - utils/wordsTyped)
              onAddText: () => store.getState().setCaptionEdit({ id: null, at: openedOver(store.getState(), a, menu.at) }),
              ...(head != null ? { onRemoveHead: { run: () => store.getState().removeArrowHead(a.id, head), byKey: !st.selArrows.has(a.id) } } : {}),
              kind: a.kind ?? null,
              setKind: (kind: ArrowKind | null) => set({ kind }),
              heads: a.heads === 2 ? 2 : 1,
              setHeads: (heads: 1 | 2) => set({ heads }),
              full: !!a.full,
              setFull: (full: boolean) => set({ full }),
              longer: a.longer ?? "even",
              setLonger: (longer: ArrowLonger | "even") => set({ longer }),
              dash: !!a.dash,
              setDash: (dash: boolean) => set({ dash }),
              weight: a.weight ?? "regular",
              setWeight: (weight: ArrowWeight | "regular") => set({ weight }),
              ...(a.corners?.length || a.branches?.some((b) => b.corners?.length) ? { onStraighten: () => set({ corners: null }) } : {}),
              // (its scheme's compounds numbered: the arrows selected with it, or those joined to it by a compound - utils/compoundNumbers)
              ...((() => {
                const scheme = schemeArrows(st, a.id, st.selArrows);
                // (from the number they start at now: the lowest of its numbers, or 1)
                return scheme.length ? { numberCompounds: { from: numberedFrom(st, scheme), run: (from: number) => void numberAndSay(scheme, from), ...numbersOffered(scheme) } } : {};
              })()),
              // (an arrow that means a reaction, with one drawn on either side: its atom map - and one made before it came to mean none, said so and taken off)
              ...((() => {
                const sides = reactionOf(st.model, a, st.pluses, st.arrows, st.cycles);
                const standing = mapStanding(a, st.model, sides);
                // (a map that shows keeps its rows, whatever stands beside the arrow now)
                if (!mapOffered(a, sides) && !mapShows(standing)) return {};
                // (its map in its scheme - the maps that hold the same drawn atoms, numbered along them all: chem/schemeNumbers)
                const scheme = a.atomMap ? schemeOfMap(pageSchemes(st), { arrow: a.id }) : null;
                const numbering = scheme ? numberingWords(scheme.own) : null;
                const sideWords = ["the reactants", "the products"] as const;
                return {
                  atomMap: {
                    standing,
                    onRemove: () => store.getState().setAtomMap(a.id, null),
                    shown: scheme ? scheme.shown : !!a.atomMap?.shown,
                    maps: a.atomMap?.maps.length ?? 0,
                    chosen: a.atomMap?.chosen ?? 0,
                    onMake: () => void atomMaps.makeAtomMap(a.id),
                    onShow: (shown: boolean) => store.getState().showAtomMap(a.id, shown),
                    onOther: () => store.getState().otherAtomMap(a.id),
                    onRenumber: () => store.getState().renumberAtomMap(a.id),
                    ...(numbering ? { numbering } : {}),
                    onExport: () => void files.exportReaction3d({ arrow: a.id }),
                    ...(a.atomMap ? { unpaired: unpairedSaid(a.atomMap, sideWords) ?? undefined, metalAlone: metalAloneSaid(a.atomMap, st.model) ?? undefined } : {}),
                    ...(scheme && closingSaid(scheme.closing, scheme.ring) ? { closing: closingSaid(scheme.closing, scheme.ring)! } : {}),
                    ...(scheme && notNumberedSaid(scheme.notNumbered, sideWords) ? { notNumbered: notNumberedSaid(scheme.notNumbered, sideWords)! } : {}),
                  },
                };
              })()),
            };
          })()}
          parts={(() => {
            // (one structure of several parts: the structures selected made one; the one right-clicked, of several parts, taken apart - utils/joinedParts)
            const st = store.getState();
            const at = structureOfMenu(menu);
            const picked = menu.selection === "here" ? atomsTaken(st.model, st.sel) : new Set<number>();
            const { join: joinable, separate: joined } = partsOffered(st.model, picked, at);
            if (!joinable && !joined) return undefined;
            return {
              ...(joinable ? { onJoin: () => store.getState().joinStructures(picked) } : {}),
              ...(joined ? { onSeparate: () => store.getState().separateStructures([at!]) } : {}),
            };
          })()}
          pageMap={(() => {
            // (atom maps between structures on the page: made from the structures selected, the one right-clicked Before -
            // chem/structureMaps; and those the structure right-clicked is in)
            const st = store.getState();
            const of3d = menu.kind === "molecule3d" ? st.molecules3d.find((m) => m.id === menu.id) : undefined;
            const at = menu.kind === "atom" || menu.kind === "bond" ? structureAt(menu.kind, menu.id) : of3d && linkOf(of3d, st.model) === "live" ? of3d.drawnFrom!.find((id) => id != null && st.model.atoms.some((a) => a.id === id)) ?? null : null;
            if (at == null) return undefined;
            const before = fragmentOf(st.model, at);
            // (the structures selected: drawn, or a molecule in 3D still its drawing's)
            const picked = atomsTaken(st.model, st.sel);
            for (const m of st.molecules3d) if (st.sel3d.has(m.id) && linkOf(m, st.model) === "live") for (const id of m.drawnFrom!) if (id != null) picked.add(id);
            const structures = structuresOf(st.model).filter((s) => s.some((id) => picked.has(id)));
            const afters = structures.filter((s) => !s.some((id) => before.has(id)));
            const makes = menu.selection === "here" && picked.has(at) && afters.length > 0;
            const maps = st.structureMaps.filter((m) => [...mapAtoms(m.map)].some((id) => before.has(id)));
            const first = maps[0];
            // (a map between structures has no arrow: never refused)
            const standing = first ? (mapStanding({ atomMap: first.map }, st.model) as Exclude<ReturnType<typeof mapStanding>, "refused">) : "none";
            // (its scheme - the maps that hold the same drawn atoms, an arrow's or between structures: chem/schemeNumbers - shown or
            //  hidden as one from any of its structures; that of an arrow's map only, where no map between structures holds it)
            const schemes = pageSchemes(st);
            const inScheme = schemes.maps.findIndex((m, k) => schemes.of[k] && [...mapAtoms(m.map)].some((id) => before.has(id)));
            const scheme = first ? schemeOfMap(schemes, { structureMap: first.id }) : inScheme >= 0 ? schemes.of[inScheme] : null;
            if (!makes && (!first || standing === "none") && !scheme) return undefined;
            const ids = maps.map((m) => m.id);
            const sideWords = ["Before", "After"] as const;
            // (what its maps say of their scheme's numbers - a step back at the start, atoms not numbered - from whichever of them says
            //  it: the step that closes a ring is seldom the first map of the structure right-clicked)
            const said = (words: (n: NonNullable<typeof scheme>) => string | null) =>
              maps.map((m) => schemeOfMap(schemes, { structureMap: m.id })).map((n) => (n ? words(n) : null)).find((w) => w != null) ?? null;
            const closing = said((n) => closingSaid(n.closing, n.ring));
            const notNumbered = said((n) => notNumberedSaid(n.notNumbered, sideWords));
            // (a drawn reaction selected whole, the structure right-clicked one of it: mapped as its arrow maps it, the reactants
            //  together onto the products together - chem/atomMap `reactionSelected`)
            const reaction = makes ? reactionSelected(st.model, st.arrows, st.pluses, before, picked, st.cycles) : null;
            return {
              ...(makes
                ? {
                    onMake:
                      reaction != null
                        ? () => void atomMaps.makeAtomMap(reaction)
                        : () =>
                            void atomMaps.makeStructureMaps(afters.map((after) => ({ before: [[...before]], after: [after] })), place3d),
                  }
                : {}),
              ...(!first && scheme
                ? (() => {
                    const key = schemes.maps[inScheme].key;
                    return {
                      scheme: {
                        shown: scheme.shown,
                        onShow: (shown: boolean) => ("arrow" in key ? store.getState().showAtomMap(key.arrow, shown) : store.getState().showStructureMaps([key.structureMap], shown)),
                      },
                    };
                  })()
                : {}),
              ...(first && standing !== "none"
                ? {
                    held: {
                      standing,
                      shown: scheme ? scheme.shown : maps.some((m) => m.map.shown),
                      maps: first.map.maps.length,
                      chosen: first.map.chosen,
                      onShow: (shown: boolean) => store.getState().showStructureMaps(ids, shown),
                      onOther: () => store.getState().otherStructureMaps(ids),
                      onRenumber: () => store.getState().renumberStructureMaps(ids),
                      ...(scheme && numberingWords(scheme.own) ? { numbering: numberingWords(scheme.own)! } : {}),
                      onExport: () => void files.exportReaction3d({ structureMap: first.id }),
                      unpaired: unpairedSaid(first.map, sideWords) ?? undefined,
                      metalAlone: metalAloneSaid(first.map, st.model) ?? undefined,
                      ...(closing ? { closing } : {}),
                      ...(notNumbered ? { notNumbered } : {}),
                      conformers: conformersSaid(first.map, st.molecules3d, st.model),
                      ...(first.map.pairs ? { paired: first.map.pairs.before.length * first.map.pairs.after.length } : {}),
                      pair: (() => {
                        const p = conformerPairs(first.map, st.molecules3d, st.model);
                        // (none to make, or those paired already)
                        const same = (x: readonly number[], y: readonly number[] | undefined) => !!y && x.length === y.length && x.every((v, i) => v === y[i]);
                        if (!p || (same(p.before, first.map.pairs?.before) && same(p.after, first.map.pairs?.after))) return undefined;
                        const [k, l] = [p.before.length, p.after.length];
                        const all = k === p.of[0] && l === p.of[1];
                        return {
                          name: all ? `Pair conformers: ${k} × ${l} = ${k * l} pairs` : `Pair the lowest-energy conformers: ${k} × ${l} = ${k * l} pairs`,
                          run: () => store.getState().pairStructureMap(first.id, { before: p.before, after: p.after }),
                        };
                      })(),
                      // (of the structures before an edit: made again between them as they are now, the old ones' place taken)
                      onAgain: () => {
                        const now = store.getState().model;
                        const present = new Set(now.atoms.map((a) => a.id));
                        const otherSide = (m: (typeof maps)[number]) => {
                          const inBefore = m.map.reactant.drawnFrom.some((id) => id != null && before.has(id));
                          const id = (inBefore ? m.map.product : m.map.reactant).drawnFrom.find((x) => x != null && present.has(x));
                          return id == null ? null : [...fragmentOf(now, id)];
                        };
                        const here = [...fragmentOf(now, at)];
                        void atomMaps.makeStructureMaps(
                          maps.flatMap((m) => {
                            // (one made on a cycle's arrow: its step again, the way the cycle goes)
                            const step = stepOfMap(store.getState(), m);
                            if (step) return [{ ...step, cycle: m.cycle }];
                            const other = otherSide(m);
                            return other && !other.some((id) => before.has(id)) ? [{ before: [here], after: [other] }] : [];
                          }),
                          place3d,
                          ids,
                        );
                      },
                    },
                  }
                : {}),
            };
          })()}
          // (an orbital, with those selected with it: what each choice is given to, as one step)
          orbital={(() => {
            if (menu.kind !== "push" || menu.id == null) return undefined;
            const st = store.getState();
            const at = st.relations.find((x) => x.id === menu.id && x.kind === "orbital");
            if (!at) return undefined;
            const taken = new Set(orbitalsWith(st.relations, st.selPushes, at.id));
            const them = st.relations.filter((x) => x.kind === "orbital" && taken.has(x.id));
            const same = <T,>(of: (r: (typeof them)[number]) => T): T | null => (them.every((r) => of(r) === of(at)) ? of(at) : null);
            const set = (patch: OrbitalPatch | ((r: (typeof them)[number]) => OrbitalPatch)) => store.getState().updateOrbitals(them.map((r) => r.id), patch);
            const form = at.shape!.form!;
            return {
              form: same((r) => r.shape!.form!),
              setForm: (f: OrbitalForm) => set({ form: f }),
              onBond: onBond(form),
              size: same((r) => r.shape?.size ?? 1),
              setSize: (size: number) => set({ size }),
              ...(them.some((r) => twoPhased(r.shape!.form!)) ? { onSwap: () => set((r) => ({ swapped: !r.shape?.swapped })) } : {}),
              ...(orbitalsTurned(st, them) ? { onLay: () => set({ way: null }) } : {}),
            };
          })()}
          push={(() => {
            if (menu.kind !== "push" || menu.id == null) return undefined;
            const st = store.getState();
            const p = st.relations.find((x) => x.id === menu.id && x.kind === "electrons");
            if (!p) return undefined;
            const from = p.ends[0];
            const tail = "atom" in from ? st.model.atoms.find((a) => a.id === from.atom) : undefined;
            // (the lone pairs its atom has to leave from: none at NH4+, BH4- or a metal - utils/pushes `lonePairsOn`)
            const paired = !!tail && lonePairsOn(tail, st.model.atoms, st.model.bonds) > 0;
            return {
              half: !!p.shape?.half,
              setHalf: (half: boolean) => st.updatePush(p.id, { half }),
              // (from an anion: from its charge, or from a lone pair where it has one - its dots then shown or not - or set so already, to
              //  be set back; a fishhook from a radical, from its dot)
              ...(tail && (tail.charge ?? 0) < 0 && (paired || p.shape?.fromPair) && tailOf(tail, p) !== "radical" ? { source: { fromPair: !!p.shape?.fromPair, set: (fromPair: boolean) => st.updatePush(p.id, { fromPair }) } } : {}),
              ...(tail && paired && tailOf(tail, p) === "pair" ? { pair: { shown: !p.shape?.noPair, set: (shown: boolean) => st.updatePush(p.id, { noPair: !shown }) } } : {}),
              ...(p.shape?.bend ? { onUnbend: () => st.updatePush(p.id, { bend: null }) } : {}),
            };
          })()}
          onColour={colourFor(menu)}
          clipboard={{
            onCut: () => void clip.cut(),
            onCopy: () => void clip.copy(),
            onCopySmiles: () => void clip.copySmiles(),
            onCopyName: (name) => void clip.copyName(name),
            nameOf: clip.nameOf,
            onPaste: () => {
              askedNext();
              void whileOnItsWay(tabId, () => clip.paste(menu.at));
            },
            onSelectAll: () => store.getState().selectAll(marksShown(store).keys()),
          }}
        />
      )}
      </AnimatePresence>
      </OverCanvas>
      {/* (a molecule in 3D made again from its changed drawing: asked of the plugin here) */}
      <Remake3D.Provider value={remake3d}>
      <PageHtmlLayer.Provider value={htmlLayer}>
      <Canvas
        key={tabId}
        // (no box a caret past its edge can scroll: the pointer stays on what it is on)
        className={PAGE_CANVAS}
        // The page is seen straight from above, orthographically: the drawing
        // as ever, and a molecule in 3D as a picture of it shows it, however
        // high it stands. (A view that is to show depth can have a camera in
        // perspective instead - PageCamera - and all that sees molecules
        // follows its eye: utils/page#eyeOf.)
        orthographic
        camera={{ position: [0, 0, EYE_HEIGHT], near: 0.1, far: 2 * EYE_HEIGHT, zoom: startZoom }}
        // Render on demand: interactions, store changes and the animation
        // layers request frames (see PanZoom2D and the preview components)
        // instead of redrawing continuously while nothing changes.
        // (one behind draws nothing - but where it is seen beside the one in front, what changes on it: utils/pageRenderer `STILL_KEPT`)
        frameloop={active || seenBeside ? "demand" : "never"}
        // (following its box as the panel beside it slides)
        resize={PAGE_RESIZE}
        dpr={canvasRatio}
        // (where the pointer is, from the screen: the same for a move of no distance Meno makes as for the system's - utils/pageEvents)
        events={pageEvents}
        onDoubleClick={handleDoubleClick}
        // (the page's renderer, one for every workspace, drawing this one while it is in front: utils/pageRenderer)
        gl={gl}
        onCreated={onCreated}
      >
        {noPaper ? <NoPaper /> : <color attach="background" args={["#ffffff"]} />}
        {/* Before every part with a step of its own in a frame: one that fails there fails alone */}
        <FramesAlone />
        {/* What WebGL draws on the page takes the pointer before anything else on the canvas, as the page's HTML did (pageGl/PageHits) */}
        <PageHits>
        <PageLevels />
        {/* ... and what is placed on it by what moves - the molecules' and stacks' frames chips - drawn with it at once (pageGl/PagePlaced) */}
        <PagePlaced>
        <FitToContent2D trigger={fitNonce} />
        {/* Conversations' frames, drawn as sets' are (docs/CONVERSATIONS.md) */}
        {conversations && <conversations.Frames />}
        {/* The drawing, laid out once for every layer below to draw from */}
        <PageSeenContext.Provider value={pageShown.seen}>
        <DrawnLayoutProvider>
          {/* PDFs, under the drawing - an icon's name in its type - and one read in the column over the canvas's right side (docs/PDF.md) */}
          <PdfPictures>
            <Pdfs2D />
            {column && <column.Drawn />}
          </PdfPictures>
          {/* Texts' sheets, over the PDFs (docs/PDF.md, *A text*) */}
          {column && <column.Sheets />}
          {/* Pictures, over the PDFs and under the drawing (docs/PDF.md, *A picture*) */}
          <Pictures2D />
          {/* Shapes, over the pictures and under the drawing (docs/PRESENTING.md, *Shapes*) */}
          <Shapes2D />
          <UnitBrackets2D />
          <BracketWord2D />
          {/* Orbitals' lobes, over the shapes and under the drawing they are on (docs/EDITOR-2D.md, *Orbital lobes*) */}
          <Lobes2D />
          {/* Writing by hand: a marker's under the drawing, a pen's over it (docs/PRESENTING.md, *Handwriting*) */}
          <Inks2D />
          <InkWriting />
          {/* Rings filled and parts highlighted with a colour, behind the drawing */}
          <Fills2D />
          {/* where renders under way will put what they make (docs/RENDER.md) */}
          {renders && <renders.Frames />}
          {/* Bonds */}
          <Bonds2D />
          <Atoms2D />
          {/* Bond picking */}
          <BondsPick2D />
          {/* Join caps */}
          <JoinCaps2D />
          {/* Shapes and labels */}
          <AromaticCircles2D />
          <Wedges2D />
          {/* Electron-pushing arrows, and one being drawn */}
          <PushArrows2D />
          <PushDraw2D />
          {/* Atom hover rings */}
          <AtomsHoverRings2D />
          <StrokeStart2D />
          {/* what is selected, the box or lasso selecting, the handle turning it, the button making it in 3D */}
          <DrawnAlone part="selection" of={tabId}>
            <Selection2D make3d={make3d} asking={ask3d != null} />
          </DrawnAlone>
          {/* a press held, for a long press: the selection spreading, or a ring */}
          <HoldProgress2D />
          {/* a long press held on any other thing: what it takes, lit as it spreads */}
          <HeldGroup2D />
          {/* the honeycomb a chain is traced on */}
          <ChainGuide2D />
          {/* A label's font is read before it is drawn: the rest of the
              drawing does not wait for it, nor go if it cannot be read. */}
          <Suspense fallback={<Coming />}>
            <Labels2D />
          </Suspense>
          {pageShown.drawn && <WholeFrame active={active} drawn={pageShown.drawn} />}
          {/* the shaders a drawing is drawn with, made ready as the page starts: the first one drawn never waits a frame on them */}
          <WarmShaders2D />
          {/* the marks on it: valence problems, R/S and E/Z, what is drawn only by luck */}
          <DrawnAlone part="marks" of={tabId}>
            <DrawingMarks2D active={active} />
          </DrawnAlone>
          {/* charges, each taken hold of on its own ink and moved by hand */}
          <ChargeHolds2D />
          {/* a question a conversation has put to the person: its card by the structure, lit, till they pick an atom of it */}
          {conversations && <conversations.Ask />}
          {/* the atom a molecule in 3D under the pointer was made from */}
          <LinkedHover2D />
          {/* what a conversation changed in place, lit till its changes are kept or discarded */}
          {conversations && <conversations.Lit />}
          {/* what a conversation deleted, drawn faint where it stood till its changes are kept or discarded */}
          {conversations && <conversations.Gone />}
          {/* stereo drawn without a configuration, while Meno asks about it */}
          <OpenStereo2D atoms={chemAbout.length > 0 && noticePointed ? [...(ask3d?.open.flatMap((o) => o.atoms) ?? NO_IDS), ...chemAbout] : (ask3d?.open.flatMap((o) => o.atoms) ?? NO_IDS)} bonds={ask3d?.open.flatMap((o) => o.bonds) ?? NO_IDS} />
          {/* Label editor */}
          <LabelTyping2D />
          {/* Words being written, in place */}
          <CaptionTyping2D />
          {/* Hover overlay */}
          <ExtendPreview2D />
          <ClickBondPreview2D />
          {/* The 120-degree arc while a bond snaps to it */}
          <SnapArc2D />
          {/* A projection's free position, named while a group is led to it */}
          <PositionTip />
          {/* Move preview */}
          <MovePreview2D />
          <HoverOverlay2D />
          {/* A reaction scheme's arrows and "+" signs */}
          <Arrows2D />
          <Cycles2D />
          <Pluses2D />
          {/* Words on the page: a reaction's reagents and conditions, or anything else */}
          <Suspense fallback={<Coming />}>
            <Captions2D />
          </Suspense>
          {/* All of these on their way to where an undo or an edit put them, with the structures */}
          <ThingWays2D />
          {/* A workflow on the page: its sets, steps and wires */}
          {workflow && <workflow.Drawn />}
          {/* The port that makes the selection an input of one, with none on the page too (within the drawing's layout: the set is made round its labels) */}
          <SelectionPort2D />
          {/* Slides: frames round what a talk shows, over everything on the page (docs/PRESENTING.md) */}
          {presenting && <presenting.Drawn />}
          {/* Guides, as something is moved or made larger (docs/PRESENTING.md, *Guides*) */}
          <Guides2D />
          {/* Stacks of drawings: each one's chip, under the record it shows, and one going over to the next (utils/stacks) */}
          <StackSwap2D />
          <StackChips2D />
          <PropertyChips2D />
          <MagnifiedMarks2D />
          <FigureNotes2D />
          <SchemeNotes2D />
          <NearlyNotes2D />
          {/* A talk's page, drawn as its slides' steps have it: what has not come yet not there, what comes or goes faded, one structure
              becoming another drawn as the page's are (docs/PRESENTING.md, *Steps*) */}
          {presenting && <presenting.TalkPage />}
        </DrawnLayoutProvider>
        </PageSeenContext.Provider>
        {/* the page's scale, for chips drawn on it in HTML */}
        <PageScale />
        {/* Molecules in 3D standing on the page (before PanZoom2D: a press on one is theirs) */}
        <Molecules3D style={style3d} />
        <PanZoom2D />
        {/* a talk given from the slides: the view, the molecules turned in it, the keys (docs/PRESENTING.md) */}
        {presenting && <presenting.Presenter />}
        {/* (the page in step with the column over the canvas's right side, and with a panel beside it) */}
        <FollowCover />
        <FollowStyle />
        </PagePlaced>
        </PageHits>
      </Canvas>
      </PageHtmlLayer.Provider>
      {/* the page's HTML, cut off where the column begins (coverLayer) */}
      <div ref={setHtmlLayer} data-presenting={talking || undefined} className={`absolute inset-0 pointer-events-none ${PAGE_HTML_LAYER}`} style={pageHtmlLayerStyle(cover)} />
      {/* what a talk is given on: over everything while it is (docs/PRESENTING.md) */}
      {presenting && <presenting.Layer />}
      </Remake3D.Provider>
    </div>
  );
}

/**
 * The canvas, should it fail as it is drawn: a card in its place, and
 * Reload making it again - whatever it was in the middle of let go, the
 * press that would have ended it lost with it. Its document, and its store
 * with it, are as they were (ui/layouts/ErrorBoundary), and can be saved
 * meanwhile (TabFiles): a save that fails says so under the card.
 */
function CanvasBoundary({ files, onStopped, children }: { files: Pick<FileActions, "error" | "dismissError">; onStopped?: (error: unknown) => void; children: (reloaded: boolean) => ReactNode }) {
  const store = useEditorStore();
  // (made again with its tab, or with the window, likewise: the store is as
  // whatever failed left it)
  useEffect(() => store.getState().letGo(), [store]);
  // (the card in the middle of what is seen of the page: the column lies over its right side)
  const cover = useEditor((s) => s.cover);
  return (
    <ErrorBoundary
      part="canvas"
      onStopped={onStopped}
      onReload={() => store.getState().letGo()}
      fallback={({ error, reload }) => (
        // (in the canvas's place, as wide, and as white)
        <div className="flex-1 min-w-0 h-full relative bg-white">
          <div className="absolute top-3 left-0 flex flex-col items-center gap-2" style={{ right: cover }}>
            <StoppedCard
              said="The canvas stopped working. What is on it is kept."
              error={error}
              actions={[{ label: "Reload", run: reload }]}
            />
            <AnimatePresence>
              {files.error && (
                <motion.div
                  key="alert"
                  {...RISE}
                  role="alert"
                  className="z-50 max-w-[90%] w-max flex items-start gap-2 rounded-md border border-gh-line bg-white/95 shadow-sm px-3 py-2 text-xs text-gh-black"
                >
                  <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-accel-accent" />
                  <span className="break-words">{files.error}</span>
                  <button aria-label="Dismiss" title="Dismiss" onClick={files.dismissError} className="h-4 w-4 shrink-0 rounded-full hover:bg-gh-line">
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}

/**
 * Save, Save As and Export: the tab's, round the canvas rather than in it,
 * so that they last as long as the tab does - should the canvas stop
 * working (CanvasBoundary), its document is still saved by the title bar's
 * Save, by Ctrl/Cmd+S and as its tab is closed (lib/doc/savers).
 */
function TabFiles({
  tabId,
  ownTab,
  active,
  nameTab,
  children,
}: {
  tabId: string;
  /** Whether the canvas is a tab's own, which can be saved as the tab is closed. */
  ownTab: boolean;
  active: boolean;
  /**
   * Names the canvas's tab after the file it is saved as. (One opened from
   * a document keeps that document's name.)
   */
  nameTab?: (label: string) => void;
  children: (files: FileActions) => ReactNode;
}) {
  // Save and export. Ctrl/Cmd+S belongs to the tab in front, like undo.
  const files = useFileActions(nameTab, tabId);
  const { save, saveAs, documentSend } = files;
  const given = usePartsGiven();
  const edited = usePageUse() === "edited";
  const saves = ownTab && given.has("files");
  const conversations = usePart("conversations");
  const joins = ownTab && given.has("conversations") ? conversations : null;
  // (a tab's own canvas can be saved as its tab is closed)
  useEffect(() => (saves ? setSaver(tabId, save) : undefined), [saves, tabId, save]);
  // (and saved under a name asked for, from the save icon's menu at the top right)
  useEffect(() => (saves ? setSaverAs(tabId, saveAs) : undefined), [saves, tabId, saveAs]);
  // (and, opened from an Office document and saved to a file since, sent to that document alone as its tab is closed)
  useEffect(() => (saves ? setDocumentSend(tabId, documentSend) : undefined), [saves, tabId, documentSend]);
  const store = useEditorStore();
  // (its conversations may be joined to a session outside Meno while it is shown in its tab; each pair ended, each code taken away, as it goes)
  useEffect(() => {
    const doc = documentOf(store);
    return joins && doc ? joins.registerOutside(tabId, store, doc) : undefined;
  }, [joins, tabId, store]);
  // (where its workspace is saved, read as a file is opened: the same file opened again brings this tab forward)
  useEffect(() => (saves ? setSavedPathOf(tabId, () => store.getState().savedPath) : undefined), [saves, tabId, store]);
  // (where the page saves no files, or is looked at, the save key is not its own)
  useSaveKey(active && edited && given.has("files"), files);
  return <>{children(files)}</>;
}

/**
 * The column, likewise: a card where it was, Reload making it again - or
 * Hide closing it, its texts and PDFs kept, for a column that fails again.
 */
function ColumnBoundary({ children }: { children: (reloaded: boolean) => ReactNode }) {
  const store = useEditorStore();
  return (
    <ErrorBoundary
      part="column"
      fallback={({ error, reload }) => (
        <StoppedCard
          said="The column stopped working. Its texts and PDFs are kept."
          error={error}
          actions={[
            { label: "Reload", run: reload },
            {
              label: "Hide",
              run: () => {
                store.getState().closeTexts();
                reload();
              },
            },
          ]}
          className="absolute top-3 right-3"
        />
      )}
    >
      {children}
    </ErrorBoundary>
  );
}

export default function Workspace({
  tabId,
  initialPayload,
  initialFilename,
  initialKind,
  initialPath,
  officeId,
  active = true,
  document,
  nameTab,
  parts = "all",
  use = "edited",
  ground = "white",
  wholeDrawn,
  canvasStopped,
  seenBeside,
  inPlace,
}: {
  tabId: string;
  initialPayload?: string;
  initialFilename?: string;
  /** What the payload is, where whoever opened it said (lib/io/kinds). */
  initialKind?: string;
  /** Where the file opened in it is, where Open said: a workspace's is where Save writes it back. */
  initialPath?: string;
  /** The object in a document it was opened from, when it was (lib/ole). */
  officeId?: number;
  /** False while the owning tab is hidden: pauses the render loop. */
  active?: boolean;
  /** The tab's document; omitted for canvases embedded in other views. */
  document?: DocumentStore<WorkspaceDocument>;
  /** Names the canvas's tab after the file it is saved as. */
  nameTab?: (label: string) => void;
  /** The parts of the app's page it has, by name: every one, or the one or those named, as in a page that is not Meno's (./pageParts). A list always the same one. */
  parts?: PageParts;
  /** Whether it is edited, as Meno's own always is, or looked at: what it was given left as it is (./pageParts). */
  use?: PageUse;
  /** Told once each time it comes in front (`active`), after the first frame drawn whole, its letters too: what stood in its place may go. Always the same function. */
  wholeDrawn?: () => void;
  /** Told as its canvas fails, and why: there is no WebGL, say. */
  canvasStopped?: (error: unknown) => void;
  /** Whether it is seen while it is not in front, beside the one that is: a site's page shows several (web/workspace/editor). */
  seenBeside?: boolean;
  /** Whether a workspace's file opened on it takes the place of all there is, one step to undo: a page with no tabs (web/workspace/editor). */
  inPlace?: boolean;
  /** What the page lies on: its paper, or nothing (pageParts `PageGround`). */
  ground?: PageGround;
}) {
  const ownTab = document != null;
  const given = useMemo(() => partsHere(parts), [parts]);
  // The document's drawing style - or one reaction arrow's own - opens in a
  // panel beside the canvas rather than over it, so the drawing stays in
  // view while it changes. One panel at a time.
  const [panel, setPanel] = useState<
    "style" | { arrow: number } | { abbreviation: { ids: number[]; smiles: string; notKept?: string } } | { template: { of: TemplateOf; more: boolean } } | null
  >(null);
  const styleOpen = panel === "style";
  // (the styles' panel, there before it is opened: parts/looks)
  const looks = usePart("looks");
  // (the column; come only once the page was there, it slides in on what it opens on, as it does in the app)
  const column = usePart("column");
  const [columnThere] = useState(!!column);
  // (a talk begun shuts the panel: the talk has the whole of the window, not what is left beside it)
  const talking = usePresentingWindow((s) => s.on);
  useEffect(() => {
    if (talking) setPanel(null);
  }, [talking]);
  return (
    <PagePartsGiven.Provider value={given}>
    <PageGroundGiven.Provider value={ground}>
    <PageUseGiven.Provider value={use}>
    <EditorProvider tabId={tabId} document={document}>
      <div className="w-full h-full flex">
        {/* the canvas, and over its right side the column of texts and PDFs (docs/PDF.md, *One canvas*) */}
        <div className="relative flex-1 min-w-0 h-full flex">
        {/* (each its own part: should one fail, the other goes on - docs/ARCHITECTURE.md, *When a part fails*) */}
        <TabFiles tabId={tabId} ownTab={ownTab} active={active} nameTab={officeId == null ? nameTab : undefined}>
          {(files) => (
            <CanvasBoundary files={files} onStopped={canvasStopped}>
              {(reloaded) => (
                <WorkspaceContent
                  active={active}
                  tabId={tabId}
                  initialPayload={initialPayload}
                  initialFilename={initialFilename}
                  initialKind={initialKind}
                  initialPath={initialPath}
                  officeId={officeId}
                  ownTab={ownTab}
                  files={files}
                  styleOpen={styleOpen}
                  openStyle={() => setPanel("style")}
                  openArrowStyle={(id) => setPanel({ arrow: id })}
                  openSaveAbbreviation={(ids, smiles, notKept) => setPanel({ abbreviation: { ids, smiles, notKept } })}
                  openSaveTemplate={(of, more) => setPanel({ template: { of, more } })}
                  fadeIn={reloaded}
                  wholeDrawn={wholeDrawn}
                  seenBeside={seenBeside}
                  inPlace={inPlace}
                />
              )}
            </CanvasBoundary>
          )}
        </TabFiles>
        {/* The texts the workspace holds, in their column */}
        {given.has("texts") && column && <ColumnBoundary>{(reloaded) => <column.Side slideIn={reloaded || !columnThere} />}</ColumnBoundary>}
        {/* (what is seen of the page, its right edge told to what keeps to its corner - the notices: ../../pageCorner) */}
        <PageEdge tabId={tabId} active={active && document != null} />
        </div>
        {/* The panel beside the canvas slides open and shut, the canvas giving
            way as it does; one going as another comes takes as long, so the
            canvas keeps its width. */}
        <AnimatePresence initial={false}>
          {panel && (
            <motion.div
              key={panel === "style" ? "style" : "arrow" in panel ? `arrow-${panel.arrow}` : "template" in panel ? `template-${panel.template.of.atoms.join(",")}` : `abbreviation-${panel.abbreviation.ids.join(",")}`}
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: "auto", opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: DURATION.move, ease: EASE_SLIDE }}
              className="shrink-0 h-full overflow-hidden"
            >
              {panel === "style" ? (
                looks && <looks.Document onClose={() => setPanel(null)} />
              ) : "arrow" in panel ? (
                looks && <looks.Arrow arrowId={panel.arrow} onClose={() => setPanel(null)} />
              ) : "template" in panel ? (
                <SaveTemplatePanel key={panel.template.of.atoms.join(",")} of={panel.template.of} more={panel.template.more} onClose={() => setPanel(null)} />
              ) : (
                <SaveAbbreviationPanel
                  // (opened anew for another group: a panel of its own, with its own group to keep to)
                  key={panel.abbreviation.ids.join(",")}
                  ids={panel.abbreviation.ids}
                  smiles={panel.abbreviation.smiles}
                  notKept={panel.abbreviation.notKept}
                  onClose={() => setPanel(null)}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </EditorProvider>
    </PageUseGiven.Provider>
    </PageGroundGiven.Provider>
    </PagePartsGiven.Provider>
  );
}

/**
 * The plugins a catalogue suggests to read a file no plugin added reads,
 * each with Add - asking for the network as adding always does - and the
 * file read again once one is added.
 */
/**
 * What the import alert offers where no plugin added reads a file: each
 * plugin that would - one here, added as any plugin is; one on offer
 * online, got first, asking first (lib/calc/workers `addOnline`) - and the
 * file read again once one is.
 */
function AddToRead({ suggest, again }: { suggest: readonly string[]; again: () => void }) {
  const states = useReaders((s) => s.state);
  const catalogue = useOnline((s) => s.catalogue);
  const [getting, setGetting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      {suggest.map((id) => {
        const p = anyPluginById(id);
        const entry = p ? undefined : catalogue?.plugins.find((e) => e.id === id);
        const name = p?.name ?? entry?.name;
        if (!name) return null;
        const adding = getting === id || states[id] === "adding" || states[id] === "waiting";
        return (
          <button
            key={id}
            disabled={adding}
            onClick={(e) => {
              e.stopPropagation();
              if (p) return void addPlugin(p).then(again, () => undefined);
              if (!entry) return;
              setGetting(id);
              setProblem(null);
              void addOnline(entry)
                .then(again, (err: unknown) => setProblem(err instanceof Error ? err.message : String(err)))
                .finally(() => setGetting(null));
            }}
            className="shrink-0 rounded-md border border-gh-line px-2 py-0.5 transition-colors duration-150 ease-meno hover:bg-gh-base disabled:opacity-60"
          >
            {adding ? `Adding ${name}…` : `Add ${name}`}
          </button>
        );
      })}
      {problem && <span className="text-accel-accent">{problem}</span>}
    </>
  );
}
