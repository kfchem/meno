/**
 * Which files are a part's own, by path under src: what a page that is not Meno's does not fetch till the part is needed, and what nothing
 * outside the part imports but its door (./registry). Read by the tests alone (apart.test.ts).
 */
import type { PartName } from "./registry";

type Files = {
  /** The part's own: each a file, or a folder with all in it. */
  own: readonly string[];
  /** Files in those folders that are the page's, there whether or not the part is: what keeps, moves, selects and saves its records. */
  page: readonly string[];
  /** The app's own window, which no other page mounts: it may name the part's files as they are. */
  window: readonly string[];
};

const W = "ui/features/Workspace/";

export const PART_FILES: { readonly [N in PartName]: Files } = {
  calculations: {
    own: [
      `${W}parts/calculations.ts`,
      `${W}store/slices/stepRuns.ts`,
      `${W}chem/mapProducts.ts`,
      ...["beside3d", "checkOff", "doneBy", "enumerateChecks", "enumerateOff", "heldRows", "hydrogensAsked", "matchAsked", "meno", "minimised", "mirrorImage", "ontoStructures", "programs", "repeatRun", "run", "runTime", "structureSteps", "valueSteps"].map((name) => `${W}workflow/${name}.ts`),
    ],
    // (the acts of a run, there whether or not it is; and what the page asks of the files a run is made of, each kept apart from it)
    page: [`${W}store/slices/runs.ts`, ...["checkOptions", "compoundKeys", "programsKept", "setsLaid"].map((name) => `${W}workflow/${name}.ts`)],
    // (the worker products are enumerated in, made by the app as it begins)
    window: ["main.tsx"],
  },
  cleaning: {
    // (what lays out and makes, and all it is made of, conversations and steps ask too: `OFF_THE_PAGE`)
    own: [`${W}parts/cleaning.ts`, `${W}chem/namedArriving.ts`, `${W}projections/flatBeside.ts`],
    // (what is asked of a drawing before, or said after, and what asks the door)
    page: ["blocks3d", "cleaningAsked", "cleanUpSaid", "formulaSaid", "hydrogensFolded", "mappedSteps", "meanwhile", "openSaid", "partSelected", "piecesAsked", "sameStereo", "unreadWedges"].map((name) => `${W}chem/${name}.ts`),
    window: [],
  },
  column: {
    own: [
      `${W}parts/column.ts`,
      `${W}TextColumn.tsx`,
      `${W}LockedPdf.tsx`,
      `${W}presenting/StepList.tsx`,
      `${W}utils/markdownSheet.ts`,
      ...["ColumnText", "FindField", "MarkdownRows", "MarkdownText", "PdfColumn", "PictureFlight", "PrintButton", "TextFind", "TextFlight", "TextSheets2D", "WordsFlight"].map((name) => `${W}components/${name}.tsx`),
      ...["columnDrawn", "fingerScroll", "sheetPictures", "textFinding", "textFlightSetting"].map((name) => `${W}components/${name}.ts`),
      ...["CompoundSetTableBody", "SetTableBody", "StructuresTableBody", "ValueTableBody"].map((name) => `${W}workflow/${name}.tsx`),
      ...["index.ts", "MarkdownBody.tsx", "TextBody.tsx", "columnText.ts", "editor.ts", "linePictures.ts", "markdownCode.ts", "markdownLinks.ts", "markdownPictures.ts", "markdownReader.ts", "useMarkdownType.ts"].map((name) => `ui/features/TextEditor/${name}`),
      ...["colouring", "find", "grammars", "shell"].map((name) => `lib/text/${name}.ts`),
    ],
    page: [],
    window: [],
  },
  conversations: {
    own: [
      `${W}parts/conversations.ts`,
      `${W}conversation/`,
      `${W}components/AskCard2D.tsx`,
      `${W}components/ConversationGone2D.tsx`,
      `${W}components/ConversationLit2D.tsx`,
      `${W}pageGl/askCard.ts`,
      `${W}pageGl/cardWords.ts`,
      `${W}pageGl/conversationCard.ts`,
      `${W}pageGl/conversationCardParts.ts`,
      `${W}pageGl/conversationScroll.ts`,
      "ui/features/SettingsPanel/ConversationSettings.tsx",
    ],
    page: ["discarded", "ops", "saved", "scope", "selected", "sentence", "trial", "types", "waits"].map((name) => `${W}conversation/${name}.ts`),
    window: ["App.tsx", "ui/features/SettingsPanel/", "ui/views/leaving.ts"],
  },
  exporting: {
    // (what makes a picture or a file, talks, prints and conversations ask too: `OFF_THE_PAGE`)
    own: [`${W}parts/exporting.ts`, `${W}ExportCard.tsx`],
    // (what a copy holds for Meno, a drawing as a file's text, and the structure in a picture pasted)
    page: ["clipboardActions", "copiedPng", "copyForms", "fileActions", "structureInPicture"].map((name) => `${W}${name}.ts`),
    window: [],
  },
  looks: {
    own: [`${W}parts/looks.ts`, ...["ArrowStylePanel", "DocumentStylePanel", "Styles3DPart", "components/Shown3D"].map((name) => `${W}${name}.tsx`), "ui/features/StyleEditor/"],
    page: [],
    window: ["App.tsx", "ui/features/SettingsPanel/"],
  },
  pictureReading: {
    own: [`${W}parts/pictureReading.ts`, "lib/figure/", ...["askedOff", "figures", "pageStructures", "pictureOff", "pictureWorker", "readFigure", "structuresRead", "structuresWorker", "tracedPicture"].map((name) => `${W}utils/${name}.ts`)],
    page: ["lib/figure/letters.ts"],
    window: [],
  },
  plugins: {
    // (the setting up of chemistry as Meno first starts, and of what was set up before, is the app's own window's)
    own: [`${W}parts/plugins.ts`, ...["catalogue", "firstSetUp", "inPlace", "manifest", "online", "usedBefore"].map((name) => `lib/plugins/${name}.ts`)],
    // (what is asked of a manifest or of the list once it is read, and how far a set-up has come)
    page: ["declared", "known", "listed", "offers", "setUpCard"].map((name) => `lib/plugins/${name}.ts`),
    window: ["App.tsx", "main.tsx", "ui/features/SettingsPanel/", "ui/network/"],
  },
  presenting: {
    own: [
      `${W}parts/presenting.ts`,
      ...["RelationsOnWay", "Slides2D", "StepMarks2D", "StepPairs2D", "joinLine", "slideNumber"].map((name) => `${W}components/${name}.tsx`),
      ...["HeldNotes", "InBetween", "PresentLayer", "Presenter", "TalkMorphs", "TalkPage"].map((name) => `${W}presenting/${name}.tsx`),
      ...["columnAgain", "columnPicture", "drawnBetween", "moleculesBetween", "pageMix", "partPdf", "placing", "presenterPictures", "printFrame", "printPage", "slidesPdf", "stepMarks", "talkAhead", "talkFades", "talkPictures", "talkPresenter", "talkTurns", "talkWays", "writeSlides"].map((name) => `${W}presenting/${name}.ts`),
      ...["drawnFonts", "drawnPages", "write"].map((name) => `lib/pdf/${name}.ts`),
      "lib/picture/jpegParts.ts",
      "ui/presenter/",
    ],
    // (what keeps, moves, selects and saves slides and their steps, what a talk leaves off the page's own things, and how words become others, there and here)
    page: ["AwayGroup.tsx", "columnFrame.ts", "guideFade.ts", "guides.ts", "notDrawn.ts", "notInSaid.ts", "printFrames.ts", "slideSteps.ts", "slides.ts", "stage.ts", "talkAway.ts", "usePrints.ts", "wordsBetween.ts", "zoomPath.ts"].map((name) => `${W}presenting/${name}`),
    // (the presenter's view, a window of its own)
    window: ["presenter.tsx"],
  },
  renders: {
    own: [`${W}parts/renders.ts`, `${W}render/`, "lib/scene/"],
    page: ["filmSteps", "frameWords", "presets", "renderer", "renderOptions", "savePicture"].map((name) => `${W}render/${name}.ts`),
    window: ["App.tsx"],
  },
  workflow: {
    own: [
      `${W}parts/workflow.ts`,
      ...["CardDrawing2D", "CardFigure2D", "QuestionCard2D", "Workflow2D"].map((name) => `${W}components/${name}.tsx`),
      ...["askedLit", "fittedModel", "useSetSigns"].map((name) => `${W}components/${name}.ts`),
      ...["FramePointer", "RunningClocks"].map((name) => `${W}pageGl/${name}.tsx`),
      ...["cardFace", "cardWay", "framePointed", "questionCard", "wireLook", "workflowMarks"].map((name) => `${W}pageGl/${name}.ts`),
      ...["SetFrame", "StepCard", "ValueBody"].map((name) => `${W}workflow/${name}.tsx`),
      ...["answerOn", "cardOpen", "comingIn", "filterAsks", "lookEvery", "runRows", "runViews", "saltsSaid", "setSigns", "wireRibbon", "wireTaken"].map((name) => `${W}workflow/${name}.ts`),
    ],
    // (the port that makes a selection an input, there with no workflow: what it is drawn and pressed by)
    page: [`${W}components/SelectionPort2D.tsx`, `${W}components/wireDrawn.ts`, `${W}pageGl/ports.ts`],
    window: [],
  },
};

/**
 * Files of more than one part and of no page: what a step says of itself (`kindSaid`), what a run makes of a set's entries, the work of
 * the steps whose card says it in their own words, with the lib's behind them. What a page keeps, copies and saves a step by stands apart
 * from each, in files the page has (`kinds`, `entries`, `positions`, `lib/steps/numbering` ...). And what a talk makes of its slides'
 * steps, and what becomes something else in one (`pairs`, `morphs`), which the slides' part and the list of steps in the column both ask.
 */
export const OFF_THE_PAGE: readonly string[] = [
  ...["exportMade", "picture", "render3d", "solidsOnLevels"].map((name) => `${W}${name}.ts`),
  ...["binary/cfb", "chem/emf", "chem/pdbSaid", "chem/pdbWriter", "office/gvml"].map((name) => `lib/${name}.ts`),
  ...["morphs", "pairs", "stepThings", "stepsOnStacks", "talk", "talkMotion"].map((name) => `${W}presenting/${name}.ts`),
  ...["atomsSharedOff", "laidOver3d"].map((name) => `${W}utils/${name}.ts`),
  ...["addStep", "barrierStep", "cardOptions", "checkStructures", "convergedSaid", "doerKept", "ensembleStep", "entriesMade", "enumerate", "joinStep", "kindSaid", "pairs", "setAside", "stepNeeds", "stereoKept", "stereoisomers", "structuresTable", "substituents", "takeFrames", "wireLanes"].map((name) => `${W}workflow/${name}.ts`),
  ...["add", "base", "ensemble", "filter", "group", "join", "match", "tag"].map((name) => `lib/nodes/${name}.ts`),
  ...["compareBonding", "restraints", "species"].map((name) => `lib/steps/${name}.ts`),
  ...["calc/expansionDrawn", "calc/wfx", "energyDiagram"].map((name) => `lib/${name}.ts`),
  // (Clean-up, the laying out of what is read from text, and the making of 3D: ./cleaning, conversations and steps)
  ...["alikeAcross", "besides", "chelatePairs", "chelatesRoom", "cleanUp", "complexesApart", "complexesKept", "conformerRounds", "engineLayout", "facesMade", "formulaRead", "formulaReadOff", "fromSmiles", "givenKept", "growing", "guestsKept", "heldPieces", "hydrogensAsked", "insideRings", "ionsBeside", "keptClear", "keptMatched", "labelsAtMetals", "layOut", "make3d", "namedWhereCrossed", "pageConformers", "partsAlone", "partsApart", "projectionKept", "roundsJudge", "settle", "shapesLaid", "shownConformers", "smilesLaidOut", "tiedTo", "toShape"].map((name) => `${W}chem/${name}.ts`),
  `${W}utils/smilesDrawn.ts`,
  "lib/chem/metalHolds.ts",
  ...["around", "arylAmine", "foldToward", "heldRest", "many", "smilesInput"].map((name) => `lib/layout/${name}.ts`),
];

/** Whether `module` is of the part `name` alone. */
export const isOf = (name: PartName, module: string): boolean => {
  const { own, page } = PART_FILES[name];
  return !page.includes(module) && own.some((at) => (at.endsWith("/") ? module.startsWith(at) : module === at));
};
