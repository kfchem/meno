import { usePart } from "./parts/usePart";
import type { Conversation } from "./conversation/types";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import { ArrowsPointingInIcon, ArrowsPointingOutIcon, ArrowUpTrayIcon, ChatBubbleLeftRightIcon, ChevronDoubleRightIcon, CodeBracketIcon, ExclamationTriangleIcon, PresentationChartBarIcon, StopCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { askWhere, isThere } from "../../../lib/io/chosen";
import { writeDocument } from "../../../lib/io/writeDocument";
import TextBody from "../TextEditor";
import Takes from "../../controls/Takes";
import { takesSaid } from "../../controls/number";
import { useRefused } from "../../controls/refused";
import { columnText, markdownReaderOf, setShowsSource, useShowsSource } from "../TextEditor/columnText";
import MarkdownBody from "../TextEditor/MarkdownBody";
import { useLeaving } from "../../theme/leaving";
import { bringTab } from "./utils/tabInView";
import { DURATION, EASE_SLIDE, FADE, LEAVE } from "../../theme/motion";
import { documentOf, useEditor, useEditorStore } from "./store";
import { useLocked } from "../../../lib/doc/locked";
import LockedPdf from "./LockedPdf";
import ColumnBody from "./ColumnBody";
import { columnOverOf } from "./components/columnOver";
import { usePage } from "../../page";
import { usePageUse } from "./pageParts";
import type { LostText, PdfFind, PdfItem, PdfLens, PdfStructurePick, WordPlace, WorkflowSet, WorkspaceText } from "./store/types";
import SetTableBody from "./workflow/SetTableBody";
import { ColumnsNeed } from "./workflow/columnsNeed";
import ValueTableBody from "./workflow/ValueTableBody";
import Select from "../../controls/Select";
import StructuresTableBody from "./workflow/StructuresTableBody";
import CompoundSetTableBody from "./workflow/CompoundSetTableBody";
import { fillOf, isFilling, useCompoundFills } from "./utils/compoundFills";
import { holdsCompounds } from "./utils/compoundSetPage";
import { holdsMolecules, readAsTable } from "./workflow/entries";
import { setName } from "./workflow/doers";
import { asFileHasIt } from "../../../lib/text/editing";
import { COLUMN_NARROWEST, COLUMN_WIDEST, columnWidthFor, jobStateSaid, lostSaid, textExportPath } from "./utils/texts";
import { takenBeside } from "../../../lib/io/beside";
import { shortcutLabel } from "../../../lib/doc/shortcuts";
import { isPinch, wheelReader } from "../../../lib/input/wheel";
import { QUIET_AFTER_MIN, useAppSettings } from "../../../lib/settings/appSettings";
import { quietFor, quietShort } from "../../../lib/jobs";
import { pageUnder, pointOn } from "../../../lib/pdf/column";
import { printed } from "../../../lib/pdf/print";
import PrintButton from "./components/PrintButton";
import { usePrinting } from "./hooks/usePrinting";
import { figureStructuresHad } from "./utils/pdfStructures";
import { indexOnce, lensGoesWhenMoved, mentionUnder } from "./utils/compoundLens";
import type { PageStructure } from "./utils/pageStructures";
import { PRESS_WIDENED, structureAt } from "./utils/structureAt";
import { dragStructure, picksAfter, sayWhy, togglesPick } from "./components/structureDrag";
import { letterAt, letterInBand, letterNear, lineAt, placeAt, textHad, wordAt, wordsBetween } from "../../../lib/pdf/text";
import { pressOn } from "../../../lib/pdf/press";
import { fingerScroll } from "./components/fingerScroll";
import { goToFound, runFind, stepFound } from "./components/pdfFind";
import { FOUND_COLOR } from "./components/pdfMarks";
import FindField from "./components/FindField";
import { foundSaid } from "../../../lib/text/find";
import TextFind from "./components/TextFind";
import { placeBefore, selects } from "./utils/pdfSelection";
import { dragWords, onSelected } from "./components/wordsDrag";
import { dragBox, inBox } from "./components/boxDrag";
import { figureAt, figuresHad, type Box } from "../../../lib/pdf/figures";
import { linkAt, linksOf, type PdfLink } from "../../../lib/pdf/reader";
import { goBack, isBackKey, linkHint, readerOf } from "./components/pdfColumnReader";
import { DOUBLE_CLICK_MS } from "./constants";
import { atomAtSpot } from "./utils/figurePlaces";
import StepList from "./presenting/StepList";
import { useHost } from "../../../lib/page/host";
import { typesInto } from "../../../lib/page/typesInto";


/** How far a pinch's step zooms the column, by ratio, per px of it, and how far a notch of the wheel with Ctrl or ⌘ does: as on the canvas (PanZoom2D). */
const PINCH_PER_PX = 0.01;
const NOTCH_RATIO = 1.2;
/** How far an arrow key moves the column, in pixels; Page Up or Down, as a share of what is seen. */
const ARROW_PX = 48;
const PAGE_SHARE = 0.9;
/** How long the page number stays once the column has stopped, in ms. */
const NUMBER_STAYS_MS = 1200;
/** How far a press may move and still be a click, in pixels. */
const CLICK_PX = 4;
/** How near the column's top or foot words being selected move it on, in pixels. */
const EDGE_PX = 28;
/** How small a box drawn may be, either way, in points: less, it is let go. */
const MIN_BOX_PT = 6;

/**
 * The texts the workspace holds, in a column beside the canvas (docs/
 * WORKSPACE.md, *Texts*): one shown, the others named above it to be
 * switched to; each read and edited there - the workspace's edits, undone
 * as any other - and written to a file by Export. Closing a text takes it
 * out of the workspace; hiding the column keeps them all. The column slides
 * open and shut as the panel beside the canvas does, and is as wide as its
 * left edge is dragged. It lies over the canvas's right side (docs/PDF.md,
 * *One canvas*), and says how much of it it covers as it goes (`cover`).
 *
 * The PDFs read there are named among the texts (docs/PDF.md, *In the
 * column*); one shown is drawn on the canvas under the column's header
 * (PdfColumn), and what is done over it - the wheel, a pinch, the keys,
 * the pointer - goes to the column's reader.
 *
 * Open as it comes, it shows at once, as wide as it is - but slides in,
 * made again after it failed (`slideIn`: Workspace, ColumnBoundary).
 */
export default function TextColumn({ slideIn = false }: { slideIn?: boolean }) {
  const texts = useEditor((s) => s.texts);
  const lost = useEditor((s) => s.textsLost);
  const pdfs = useEditor((s) => s.pdfs);
  const shownId = useEditor((s) => s.textShown);
  const pdfShownId = useEditor((s) => s.pdfShown);
  const open = useEditor((s) => s.textsOpen);
  const read = useMemo(() => pdfs.filter((p) => p.reading), [pdfs]);
  // (the sets read here as tables, and the one shown - over the text or the PDF it showed: docs/WORKFLOWS-FOUNDATION.md, *What a set shows*)
  const sets = useEditor((s) => s.sets);
  const setsRead = useEditor((s) => s.setsRead);
  const tableId = useEditor((s) => s.setTableShown);
  // (molecules in 3D a set holds off the page; or structures drawn, on the page and off it)
  const page = useEditorStore();
  // (and a PDF's compounds filling, empty while its first pages are read - utils/compoundSetFill)
  const fills = useCompoundFills((s) => s.fills);
  const tables = useMemo(() => setsRead.flatMap((id) => sets.filter((b) => b.id === id && (readAsTable(page.getState(), b) || !!fillOf(fills, documentOf(page), b.id)))), [sets, setsRead, page, fills]);
  // (a conversation read here: over all else - conversation/ConversationBody)
  const talkId = useEditor((s) => s.conversationShown);
  const conversations = usePart("conversations");
  const talk = useEditor((s) => (talkId == null || !conversations ? undefined : s.conversations.find((c) => c.id === talkId)));
  // (the steps of the talk's slides, listed here over all else - presenting/StepList)
  const listed = useEditor((s) => s.stepListShown);
  const table = talk || listed ? undefined : tables.find((b) => b.id === tableId);
  const pdf = talk || listed || table ? undefined : read.find((p) => p.id === pdfShownId);
  const shown = talk || listed || pdf || table ? undefined : texts.find((t) => t.id === shownId);
  // (one that could not be read, shown as what it is: no words, nothing to edit or copy)
  const lostShown = talk || listed || pdf || table || shown ? undefined : lost.find((t) => t.id === shownId);
  // as wide as it was dragged - a text's, as it first opened; a PDF's, most of the canvas
  const [room, setRoom] = useState(0);
  const [roomEl, setRoomEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!roomEl) return;
    const seen = new ResizeObserver(() => setRoom(roomEl.clientWidth));
    seen.observe(roomEl);
    setRoom(roomEl.clientWidth);
    return () => seen.disconnect();
  }, [roomEl]);
  const [textWidth, setTextWidth] = useState<number | null>(null);
  // (a set's table: as wide as it was dragged, its own - else as wide as its columns are as it opens, told before it is painted
  //  (workflow/columnsNeed); then it stays so while it is read, whatever its rows come to hold)
  const [tableWidth, setTableWidth] = useState<number | null>(null);
  const [tableNeed, setTableNeed] = useState(0);
  const tableRead = open ? table?.id : undefined;
  const told = useRef<number | undefined>(undefined);
  const needs = useCallback(
    (px: number) => {
      if (tableRead == null || told.current === tableRead) return;
      told.current = tableRead;
      setTableNeed(px);
    },
    [tableRead],
  );
  useLayoutEffect(() => {
    if (tableRead == null) told.current = undefined;
  }, [tableRead]);
  // (the slides' steps: as wide as a row of them needs, or as it was dragged)
  const [stepsWidth, setStepsWidth] = useState<number | null>(null);
  const pdfWidth = useEditor((s) => s.pdfColumnWidth);
  const setPdfWidth = useEditor((s) => s.setPdfColumnWidth);
  // (till it is measured, what the page is shown in: an element is narrower than the window, and the column is there at its own width from its first frame)
  const thisPage = usePage();
  const canvas = room || thisPage.width;
  const widest = Math.max(COLUMN_NARROWEST, canvas * COLUMN_WIDEST);
  // (filling the workspace: as wide as the canvas, over all of it, the tabs and its own header kept)
  const filled = useEditor((s) => s.columnFilled);
  const width = filled ? canvas : columnWidthFor(canvas, table ? "table" : listed ? "steps" : !!pdf, pdf ? pdfWidth : table ? tableWidth : listed ? stepsWidth : textWidth, tableNeed);
  const setWidth = pdf ? setPdfWidth : table ? setTableWidth : listed ? setStepsWidth : setTextWidth;
  const [dragging, setDragging] = useState(false);
  // (how much of the canvas it covers, as it slides and as it is dragged: what is in view is the rest)
  const store = useEditorStore();
  // (the width the canvas lays a PDF out at in it - not changed as it shuts on what it showed)
  const showing = open && !!(talk || listed || shown || pdf || table || lostShown);
  // (going over to filling the workspace, or back: what it shows laid out at its width as it eases there, frame by
  // frame - laid out at once at the width it goes to, a page jumped to its new size first, and the column then eased)
  const easing = useRef(false);
  const [eased, setEased] = useState<number | null>(null);
  const filledBefore = useRef(filled);
  useLayoutEffect(() => {
    if (filledBefore.current === filled) return;
    filledBefore.current = filled;
    if (showing) easing.current = true;
  }, [filled, showing]);
  // (before its first step is told: where the column is going, for what goes with it)
  useLayoutEffect(() => {
    if (showing && !easing.current) store.getState().setColumnWidth(width);
  }, [showing, width, store]);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!el) {
      store.getState().setCover(0);
      return;
    }
    const seen = new ResizeObserver(() => {
      const now = el.getBoundingClientRect().width;
      // (the canvas draws the page and its part of the column for it before the screen shows it - coverLayer `FollowCover` - and
      //  what the column lays out at that width is laid out with it)
      store.getState().setCover(now);
      if (easing.current) {
        store.getState().setColumnWidth(now);
        flushSync(() => setEased(now));
      }
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      store.getState().setCover(0);
    };
  }, [el, store]);
  return (
    <>
      {/* (the canvas's width, measured: what the column's share is of) */}
      <div ref={setRoomEl} aria-hidden className="absolute inset-0 pointer-events-none" />
      <AnimatePresence initial={slideIn}>
        {open && (talk || listed || shown || pdf || table || lostShown) && (
          <motion.div
            key="texts"
            ref={setEl}
            initial={{ width: 0, opacity: 0 }}
            animate={{ width, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            // (dragged, it follows the pointer)
            transition={dragging ? { duration: 0 } : { duration: DURATION.move, ease: EASE_SLIDE }}
            onAnimationComplete={() => {
              if (!easing.current) return;
              easing.current = false;
              setEased(null);
              store.getState().setColumnWidth(width);
            }}
            className={clsx("absolute top-0 right-0 z-20 h-full overflow-hidden", dragging && "select-none")}
          >
            <ColumnsNeed.Provider value={needs}>
              <Column texts={texts} lost={lost} read={read} shown={shown} lostShown={lostShown} pdf={pdf} tables={tables} table={table} talk={talk} listed={listed} width={eased ?? width} />
            </ColumnsNeed.Provider>
            {!filled && <Edge width={width} widest={widest} setWidth={setWidth} setDragging={setDragging} />}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Column({
  texts,
  lost,
  read,
  shown,
  lostShown,
  pdf,
  tables,
  table,
  talk,
  listed,
  width,
}: {
  texts: WorkspaceText[];
  lost: LostText[];
  read: PdfItem[];
  shown?: WorkspaceText;
  lostShown?: LostText;
  pdf?: PdfItem;
  tables: WorkflowSet[];
  table?: WorkflowSet;
  talk?: Conversation;
  /** The steps of the talk's slides are what it shows. */
  listed: boolean;
  width: number;
}) {
  const store = useEditorStore();
  const conversations = usePart("conversations");
  const steps = useEditor((s) => s.steps);
  const showSetTable = useEditor((s) => s.showSetTable);
  const stopReadingSetTable = useEditor((s) => s.stopReadingSetTable);
  const showText = useEditor((s) => s.showText);
  const stopReadingText = useEditor((s) => s.stopReadingText);
  const removeLostText = useEditor((s) => s.removeLostText);
  const showPdf = useEditor((s) => s.showPdf);
  const stopReadingPdf = useEditor((s) => s.stopReadingPdf);
  // (a PDF locked with a password not given: asked for it, where its pages would be read)
  const locked = useLocked((s) => s.shas);
  const find = useEditor((s) => s.pdfFind);
  const editText = useEditor((s) => s.editText);
  const looking = usePageUse() === "looked at";
  // (a text just made to be written in: given the keys as it shows)
  const toWrite = useEditor((s) => s.textToWrite);
  const closeTexts = useEditor((s) => s.closeTexts);
  const filled = useEditor((s) => s.columnFilled);
  const setFilled = useEditor((s) => s.setColumnFilled);
  const [error, setError] = useState<string | null>(null);
  // (a Markdown text read formatted, or its source written)
  // (the tabs' row, and its ends faded where tabs lie past them)
  const tabRow = useRef<HTMLDivElement>(null);
  const tabsFade = useTabsFade(tabRow);
  // (after its tabs' first look at where they are: what is chosen from then on is eased to)
  const opened = useRef(false);
  useEffect(() => void (opened.current = true), []);
  // (the text shown, a step's log of several jobs: its jobs and the one it shows)
  const jobsSeen = useEditor((st) => st.jobsSeen);
  const logOf = shown?.of && "step" in shown.of ? shown.of : null;
  const logJobs = logOf?.jobs && logOf.jobs.length > 1 ? { jobs: logOf.jobs, job: logOf.job ?? 0 } : null;
  // (how each job stands: as last looked at - or, none looked at, as the step's run said they ended, a workspace reopened)
  const logRan = useEditor((st) => (logOf ? st.steps.find((x) => x.id === logOf.step)?.ran : undefined));
  // (and, running and quiet past what Settings says: for how long it has written nothing)
  const quietAfter = useAppSettings((st) => st.calculations.quietAfterMin ?? QUIET_AFTER_MIN);
  const jobState = (id: string) => {
    const said = jobStateSaid(id, jobsSeen, logRan);
    const quiet = quietFor(jobsSeen[id], Date.now(), quietAfter);
    // (in place of "running": the chooser's room is short)
    return quiet != null ? quietShort(quiet) : said;
  };
  // (the job shown, where it waits or runs: one that may be stopped alone - its step going on without it)
  const shownJob = logJobs ? logJobs.jobs[logJobs.job] : undefined;
  const stoppable = !!shownJob && (jobsSeen[shownJob]?.state === "waiting" || jobsSeen[shownJob]?.state === "running");
  const markdown = !!shown?.markdown;
  const source = useShowsSource(store, shown?.id ?? null);
  // what it shows, by its name: another chosen, or the shown one closed, goes over to it (components/columnOver) - what the canvas draws
  // of it, a text and a PDF, in the column's pass, and the page's HTML, each in a `ColumnBody` of its name
  const askedFor = pdf && locked.has(pdf.sha256) ? `locked-${pdf.id}` : null;
  const inHtml = talk ? `talk-${talk.id}` : listed ? "steps" : table ? `set-${table.id}` : lostShown ? `lost-${lostShown.id}` : askedFor;
  const inView = inHtml ?? (pdf ? `pdf-${pdf.id}` : shown ? `text-${shown.id}-${markdown && !source ? "read" : "write"}` : "");
  const over = columnOverOf(store);
  useLayoutEffect(() => over.choose(inView), [over, inView]);
  useLayoutEffect(() => () => over.shut(), [over]);
  const printing = usePrinting(pdf?.sha256);
  const printPdf = async (p: PdfItem) => {
    setError(null);
    const said = await printed(p.sha256, p.pages);
    if (said) setError(said);
  };
  const exportText = async (t: WorkspaceText) => {
    try {
      setError(null);
      const picked = await askWhere({ title: "Export", name: textExportPath(t, t.path ? await takenBeside(t.path, isThere) : undefined) });
      if (picked) await writeDocument(picked, asFileHasIt(t));
    } catch (e) {
      setError(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  return (
    // (the column's body, where a PDF is read, is the canvas's: see-through, the canvas drawing it under it)
    <aside aria-label="Texts" style={{ width }} className="h-full border-l border-gh-line flex flex-col">
      <header className="flex items-center gap-1 pl-2 pr-1.5 h-11 border-b border-gh-line bg-white">
        {/* (its ends faded where tabs lie past them, so that it is seen there are more: TabsFade) */}
        <div ref={tabRow} role="tablist" aria-label="Texts" className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto" style={tabsFade}>
          <AnimatePresence initial={false}>
          {/* (those read here: a text's sheet on the page, its tab closed, is not) */}
          {texts
            .filter((t) => t.reading !== false)
            .map((t) => (
              <Name opened={opened} key={`text-${t.id}`} name={t.name} title={t.path ?? t.name} chosen={t.id === shown?.id} onShow={() => showText(t.id)} onClose={() => stopReadingText(t.id)} />
            ))}
          {/* (those that could not be read, after them: named as what they are, and taken away only by the chemist) */}
          {lost.map((t) => (
            <Name opened={opened} key={`lost-${t.id}`} name={t.name} title={lostSaid(t.name)} chosen={t.id === lostShown?.id} onShow={() => showText(t.id)} onClose={() => removeLostText(t.id)} unread />
          ))}
          {read.map((p) => (
            <Name opened={opened} key={`pdf-${p.id}`} name={p.name} title={p.name} chosen={p.id === pdf?.id} onShow={() => showPdf(p.id)} onClose={() => stopReadingPdf(p.id)} />
          ))}
          {conversations && talk && <Name opened={opened} key={`talk-${talk.id}`} name={conversations.COLUMN_TAB.name} title={conversations.COLUMN_TAB.title} icon={<ChatBubbleLeftRightIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />} chosen onShow={() => {}} onClose={() => store.getState().stopReadingConversation()} />}
          {listed && <Name opened={opened} key="steps" name="Steps" title="The steps of the talk's slides" icon={<PresentationChartBarIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />} chosen onShow={() => {}} onClose={() => store.getState().showStepList(false)} />}
          {tables.map((b) => (
            <Name opened={opened} key={`set-${b.id}`} name={setName(b, steps)} title={setName(b, steps)} chosen={b.id === table?.id} onShow={() => showSetTable(b.id)} onClose={() => stopReadingSetTable(b.id)} />
          ))}
          </AnimatePresence>
        </div>
        {/* (a step's log of several jobs: which of them it shows, chosen here - one tab for the step, not one for each job) */}
        {shown && logJobs && (
          <Select
            label="Job"
            value={String(logJobs.job)}
            options={logJobs.jobs.map((id, k) => ({ value: String(k), label: `Job ${k + 1} of ${logJobs.jobs.length}${jobState(id) ? ` · ${jobState(id)}` : ""}` }))}
            onChange={(v) => void store.getState().showStepLogJob(shown.id, Number(v))}
            className="shrink-0 max-w-[11rem]"
            variant="quiet"
          />
        )}
        {/* (that job alone stopped: failed, "stopped by you" - the step brings in what its other jobs gave, where its Stop would bring in none) */}
        {shown && stoppable && (
          <button
            onClick={() => store.getState().stopJobAlone(shownJob!)}
            aria-label="Stop this job"
            title="Stop this job"
            className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base"
          >
            <StopCircleIcon className="h-4 w-4" />
          </button>
        )}
        {shown && markdown && (
          <button
            onClick={() => setShowsSource(store, shown.id, !source, shown.text)}
            aria-label="Source"
            aria-pressed={source}
            title={source ? "Show formatted" : "Show source"}
            className={clsx("h-7 w-7 shrink-0 rounded-md flex items-center justify-center transition-colors duration-150 ease-meno", source ? "bg-gh-base text-gh-black" : "hover:bg-gh-base")}
          >
            <CodeBracketIcon className="h-4 w-4" />
          </button>
        )}
        {shown && (
          <button
            onClick={() => void exportText(shown)}
            aria-label="Export…"
            title="Export…"
            className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base"
          >
            <ArrowUpTrayIcon className="h-4 w-4" />
          </button>
        )}
        {pdf && <PrintButton printing={printing} shortcut={shortcutLabel("P")} onPrint={() => void printPdf(pdf)} />}
        <button
          onClick={() => setFilled(!filled)}
          aria-label={filled ? "Back beside the canvas" : "Fill the workspace"}
          aria-pressed={filled}
          title={`${filled ? "Back beside the canvas" : "Fill the workspace"} (${shortcutLabel("F", true)})`}
          className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base"
        >
          {filled ? <ArrowsPointingInIcon className="h-4 w-4" /> : <ArrowsPointingOutIcon className="h-4 w-4" />}
        </button>
        <button
          onClick={closeTexts}
          aria-label="Hide texts"
          title="Hide texts"
          className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-gh-base"
        >
          <ChevronDoubleRightIcon className="h-4 w-4" />
        </button>
      </header>
      <AnimatePresence initial={false}>
        {error && (
          <motion.div key="error" {...FADE} role="alert" className="px-3 py-2 text-xs text-gh-black border-b border-gh-line flex items-start gap-2">
            <span className="flex-1 break-words">{error}</span>
            <button aria-label="Dismiss" title="Dismiss" onClick={() => setError(null)} className="h-4 w-4 shrink-0 rounded-full hover:bg-gh-line">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex-1 min-h-0 relative">
        <AnimatePresence initial={false}>
          {shown && (
            // (see-through: the canvas draws the text under it, in the column's pass - components/ColumnText)
            <div key={`text-${shown.id}-${markdown && !source ? "read" : "write"}`} className="absolute inset-0">
              {markdown && !source ? (
                <MarkdownBody entry={columnText(store, shown.id, shown.text)} reader={markdownReaderOf(columnText(store, shown.id, shown.text), shown.text)} value={shown.text} name={shown.name} />
              ) : (
                <TextBody entry={columnText(store, shown.id, shown.text)} value={shown.text} name={shown.name} onChange={(v) => editText(shown.id, v)} asRead={looking} write={toWrite === shown.id} onWrite={() => store.getState().wroteText()} />
              )}
            </div>
          )}
        </AnimatePresence>
        {pdf && !askedFor && <PdfBody key={`pdf-${pdf.id}`} pdf={pdf} />}
        <AnimatePresence initial={false}>
          {inHtml && (
            // (its border's pixel is not its)
            <ColumnBody key={inHtml} name={inHtml} width={width - 1} covers={inHtml !== askedFor}>
              {conversations && talk ? (
                <conversations.Body conversation={talk} />
              ) : listed ? (
                <StepList />
              ) : table ? (
                table.table ? (
                  <ValueTableBody set={table} table={table.table} />
                ) : holdsMolecules(store.getState(), table) ? (
                  <SetTableBody set={table} />
                ) : holdsCompounds(table) || isFilling(documentOf(store), table.id) ? (
                  // (a PDF's compounds: their numbers as the PDF prints them, and where each is drawn - docs/PDF.md, *A PDF's compounds as a set*)
                  <CompoundSetTableBody set={table} />
                ) : (
                  <StructuresTableBody set={table} />
                )
              ) : lostShown ? (
                <div role="status" className="absolute inset-0 flex items-start gap-2 px-4 py-3 bg-white text-xs text-gh-black">
                  <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-accel-accent" />
                  <span className="break-words">{lostSaid(lostShown.name)}</span>
                </div>
              ) : (
                pdf && <LockedPdf pdf={pdf} />
              )}
            </ColumnBody>
          )}
        </AnimatePresence>
        {/* (over the top of what is read: what is read stays where the canvas draws it) */}
        <AnimatePresence initial={false}>{find && <FindRow key="find" />}</AnimatePresence>
        <TextFind shown={shown} />
        <AnimatePresence initial={false}>{find?.all && find.q.trim() && <FoundList key="found" />}</AnimatePresence>
      </div>
    </aside>
  );
}

/** How long typing rests before what is typed is looked for, in ms. */
const FIND_AFTER_MS = 160;

/**
 * Looking for words in the PDFs (docs/PDF.md, *Search*), at the column's
 * top: what is looked for, in this PDF or all of them, how many places are
 * found and which is gone to; Enter goes to the next, Shift+Enter to the
 * one before, Esc closes it.
 */
/** The search, as it is - or, closed and going, as it was last (it is drawn as it goes out of view). */
function useFindKept(): PdfFind {
  const live = useEditor((s) => s.pdfFind);
  const kept = useRef<PdfFind>(live ?? { q: "", all: false, found: [], now: 0, busy: false });
  if (live) kept.current = live;
  return kept.current;
}

function FindRow() {
  const store = useEditorStore();
  const find = useFindKept();
  const [q, setQ] = useState(find.q);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current != null && window.clearTimeout(timer.current)), []);
  const look = (text: string, all: boolean) => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void runFind(store, text, all), FIND_AFTER_MS);
  };
  // (a search begun with words in it - those selected - looked for at once)
  useEffect(() => {
    if (find.q && !find.found.length && !find.busy) void runFind(store, find.q, find.all);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const said = find.busy ? "…" : foundSaid(find.found.length, find.now, q);
  const choice = (all: boolean, name: string) => (
    <button
      onClick={() => void runFind(store, q, all)}
      aria-pressed={find.all === all}
      className={clsx("h-6 px-2 rounded text-[11px] transition-colors duration-150 ease-meno", find.all === all ? "bg-gh-base text-gh-black" : "text-gh-gray hover:text-gh-black")}
    >
      {name}
    </button>
  );
  return (
    <FindField
      label="Find in PDF"
      mark="data-pdf-find"
      value={q}
      said={said}
      onType={(text) => {
        setQ(text);
        look(text, find.all);
      }}
      onStep={(by) => stepFound(store, by)}
      onClose={() => store.getState().setPdfFind(null)}
    >
      <div className="shrink-0 flex items-center rounded-md border border-gh-line p-px">
        {choice(false, "This PDF")}
        {choice(true, "All PDFs")}
      </div>
    </FindField>
  );
}

/** The places found in all the PDFs, listed under each one's name with the words round them: one clicked is gone to, its PDF shown. */
function FoundList() {
  const store = useEditorStore();
  const find = useFindKept();
  const pdfs = useEditor((s) => s.pdfs);
  const [, setTick] = useState(0);
  const groups = pdfs
    .map((p) => ({ p, places: find.found.map((f, i) => ({ f, i })).filter(({ f }) => f.id === p.id) }))
    .filter((g) => g.places.length);
  return (
    <motion.div {...FADE} className="absolute inset-x-0 top-10 max-h-[45%] overflow-y-auto border-b border-gh-line bg-white/95 backdrop-blur shadow-sm text-xs z-10">
      {groups.map(({ p, places }) => (
        <section key={p.id} aria-label={p.name}>
          <h3 className="sticky top-0 bg-white/95 px-3 pt-2 pb-1 text-[11px] font-medium text-gh-gray">
            {p.name} <span className="font-normal tabular-nums">{places.length}</span>
          </h3>
          {places.slice(0, FOUND_LISTED).map(({ f, i }) => {
            const t = textHad(p.sha256, f.page, () => setTick((n) => n + 1));
            return (
              <button
                key={i}
                onClick={() => void goToFound(store, i)}
                className={clsx("w-full text-left px-3 py-1 flex gap-2 hover:bg-gh-base", i === find.now && "bg-gh-base")}
              >
                <span className="shrink-0 w-8 text-gh-gray tabular-nums">p. {f.page + 1}</span>
                <span className="min-w-0 truncate text-gh-black">
                  {t ? (
                    <>
                      {wordsBetween(t, f.from - AROUND, f.from).slice(-AROUND)}{" "}
                      <mark className="bg-transparent font-medium text-gh-black underline decoration-2 underline-offset-2" style={{ textDecorationColor: FOUND_COLOR }}>
                        {wordsBetween(t, f.from, f.to)}
                      </mark>{" "}
                      {wordsBetween(t, f.to, f.to + AROUND)}
                    </>
                  ) : (
                    "…"
                  )}
                </span>
              </button>
            );
          })}
          {places.length > FOUND_LISTED && <p className="px-3 py-1 text-gh-gray">and {places.length - FOUND_LISTED} more</p>}
        </section>
      ))}
    </motion.div>
  );
}

/** How many places a PDF's list shows, and how many letters round each. */
const FOUND_LISTED = 50;
const AROUND = 40;

const lessMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The room between two tabs of the row (its `gap-1`), in pixels. */
const TABS_GAP_PX = 4;
/** How far a row's end fades where more lies past it, in pixels. */
const FADE_PX = 16;

/**
 * The mask that fades a scrolled row's ends where more of it lies past
 * them - neither, either or both - followed as it scrolls or changes size.
 */
function useTabsFade(row: React.RefObject<HTMLDivElement | null>): React.CSSProperties {
  const [past, setPast] = useState({ left: false, right: false });
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const look = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setPast((p) => (p.left === left && p.right === right ? p : { left, right }));
    };
    look();
    el.addEventListener("scroll", look, { passive: true });
    const watch = new ResizeObserver(look);
    watch.observe(el);
    for (const c of el.children) watch.observe(c);
    const kids = new MutationObserver(() => {
      for (const c of el.children) watch.observe(c);
      look();
    });
    kids.observe(el, { childList: true });
    return () => {
      el.removeEventListener("scroll", look);
      watch.disconnect();
      kids.disconnect();
    };
  }, [row]);
  if (!past.left && !past.right) return {};
  const mask = `linear-gradient(to right, ${past.left ? "transparent" : "black"} 0, black ${FADE_PX}px, black calc(100% - ${FADE_PX}px), ${past.right ? "transparent" : "black"} 100%)`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

/** A tab: a text's or a PDF's name, shown when pressed, closed by its cross - one that could not be read (`unread`) marked so. */
function Name({ name, title, icon, chosen, onShow, onClose, opened, unread = false }: { opened: React.RefObject<boolean>; name: string; title: string; icon?: ReactNode; chosen: boolean; onShow: () => void; onClose: () => void; unread?: boolean }) {
  // (chosen - by a click, the keys, a file or a log just opened - its row moved until it is seen whole: at once as the column opens)
  const tab = useRef<HTMLDivElement>(null);
  const bring = useCallback(() => {
    const el = tab.current;
    const row = el?.parentElement;
    if (el && row) return bringTab(row, el, FADE_PX, !opened.current || lessMotion());
  }, [opened]);
  useLayoutEffect(() => (chosen ? bring() : undefined), [chosen, bring]);
  // (closed, it gives its room up as it fades, as a tab of the title bar does, and is no tab any more)
  const { leaving, held } = useLeaving();
  return (
    <motion.div
      ref={tab}
      {...FADE}
      exit={{ opacity: 0, width: 0, marginRight: -TABS_GAP_PX, transition: LEAVE }}
      {...held}
      inert={leaving}
      role="tab"
      aria-selected={chosen}
      title={title}
      className={clsx(
        "group shrink-0 max-w-[12rem] h-7 flex items-center rounded-md text-xs transition-colors duration-150 ease-meno",
        chosen ? "bg-gh-base text-gh-black" : "text-gh-gray hover:bg-gh-base hover:text-gh-black",
        leaving && "overflow-hidden",
      )}
    >
      <button
        onClick={() => {
          onShow();
          // (the chosen one pressed again, the row scrolled away from it by hand)
          if (chosen) bring();
        }}
        className="min-w-0 h-full flex items-center gap-1 pl-2 pr-1">
        {unread && <ExclamationTriangleIcon aria-label="Could not be read" className="h-3.5 w-3.5 shrink-0 text-accel-accent" />}
        {icon}
        {name && <span className="truncate">{name}</span>}
      </button>
      <button
        onClick={onClose}
        aria-label={`Close ${name || title}`}
        title={`Close ${name || title}`}
        className={clsx(
          "h-5 w-5 mr-1 shrink-0 rounded flex items-center justify-center hover:bg-gh-line transition-opacity duration-150 ease-meno",
          chosen ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        <XMarkIcon className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}

/**
 * Where a PDF is read in the column: see-through, the canvas drawing its
 * pages under it (PdfColumn). The wheel, or two fingers, move it; a pinch,
 * or Ctrl or ⌘ with the wheel, make its pages larger or smaller about the
 * pointer - the column's own, never the canvas's; the arrow keys, Page Up
 * and Down, Home and End move it while the pointer is over it. A page under
 * the pointer lights its PDF on the page.
 *
 * Its links work: a place in the PDF is gone to, and Back - ⌘[ on a Mac,
 * Alt+← on Windows, or the mouse's back button - comes back; a web page
 * opens in the system's browser. Its page number shows as it moves, and
 * while the pointer is over it.
 */
function PdfBody({ pdf }: { pdf: PdfItem }) {
  const host = useHost();
  const store = useEditorStore();
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [over, setOver] = useState(false);
  const id = pdf.id;
  useEffect(() => {
    if (!el) return;
    const reader = readerOf(store);
    const local = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { sx: e.clientX - r.left, sy: e.clientY - r.top };
    };
    const readWheel = wheelReader();
    // (a pinch in WebKit: gestures, while they last, rather than wheels)
    let pinch: number | null = null;
    let over = false;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (pinch !== null) return;
      const { sx, sy } = local(e);
      if (e.ctrlKey || e.metaKey) {
        if (isPinch(e)) reader.zoomAt(Math.exp(-e.deltaY * PINCH_PER_PX), sx, sy, true);
        else {
          // (a notch, upwards in - or out, where Settings says so, as on the canvas)
          const way = useAppSettings.getState().pointer.wheelUp === "out" ? -1 : 1;
          reader.zoomAt(Math.pow(NOTCH_RATIO, -way * Math.sign(e.deltaY)), sx, sy, false);
        }
        return;
      }
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? reader.tall : 1;
      let dx = e.deltaX * unit;
      let dy = e.deltaY * unit;
      // (Shift turns a wheel sideways)
      if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
      // (fingers followed as they go; a wheel's notch eased)
      reader.scrollBy(dx, dy, readWheel(e) === "pan");
    };
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      pinch = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as Gesture;
      if (pinch === null || !(g.scale > 0)) return;
      const { sx, sy } = local(g);
      reader.zoomAt(g.scale / pinch, sx, sy, true);
      pinch = g.scale;
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      pinch = null;
    };
    const lit = (on: boolean) => {
      const st = store.getState();
      if (on && st.litPdf !== id) st.setLitPdf(id);
      if (!on && st.litPdf === id) st.setLitPdf(null);
    };
    /** The link, if any, under a point of the body: on the page there, among its links once they have come. */
    const linkUnder = (e: { clientX: number; clientY: number }): PdfLink | null => {
      const { sx, sy } = local(e);
      const { l, top, left } = reader.seen();
      const page = pageUnder(l, left + sx, top + sy);
      if (page == null) return null;
      const p = l.pages[page];
      const sha = store.getState().pdfs.find((x) => x.id === id)?.sha256;
      const links = sha ? linksOf(sha, page, () => reader.redraw()) : null;
      return links ? linkAt(links, (left + sx - p.x) / l.scale, (top + sy - p.y) / l.scale) : null;
    };
    /** Where a point of the body lies in the PDF: on the page under it - or the nearest - in points from its top left. */
    const inPdf = (e: { clientX: number; clientY: number }) => {
      const { sx, sy } = local(e);
      const { l, top, left } = reader.seen();
      const at = pointOn(l, left + sx, top + sy);
      const [w, h] = reader.sizes[at.page] ?? [0, 0];
      return { page: at.page, x: at.u * w, y: at.v * h, on: pageUnder(l, left + sx, top + sy) != null, sy };
    };
    const shaOf = () => store.getState().pdfs.find((x) => x.id === id)?.sha256;
    /** A page's letters, once they have come (asked for as the pointer first comes over it). */
    const lettersOf = (page: number) => {
      const sha = shaOf();
      return sha ? textHad(sha, page, () => reader.redraw()) : null;
    };
    // a selection being drawn: by letters, words or lines, from the first's ends
    let drawing: { unit: "letter" | "word" | "line"; first: [WordPlace, WordPlace]; x: number; y: number; moved: boolean } | null = null;
    let clicks = { n: 0, t: 0, x: 0, y: 0 };
    // words selected, pressed: carried out once the pointer moves (components/wordsDrag)
    let lifting: { x: number; y: number; carried: boolean } | null = null;
    // a structure of a figure pressed (docs/PDF.md, *Structures picked from a PDF*): carried out once the pointer moves, else picked
    let picking: { x: number; y: number; page: number; pick: PdfStructurePick; s: PageStructure } | null = null;
    let togglePick = false;
    /** The structure of a figure at a point of a page, its figure read as it is pointed at (utils/pdfStructures) - `widened` for a press. */
    const structureUnder = (page: number, x: number, y: number, widened = 1): { pick: PdfStructurePick; s: PageStructure } | null => {
      const sha = shaOf();
      const figs = sha ? figuresHad(sha, page, () => reader.redraw()) : null;
      const k = figs ? figs.findIndex((b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) : -1;
      if (!sha || !figs || k < 0) return null;
      const read = figureStructuresHad(sha, page, figs, k, () => reader.redraw());
      const s = read ? structureAt(read.structures, x, y, read.marks, widened) : null;
      return s ? { pick: { id, page, figure: figs[k], key: s.key }, s } : null;
    };
    /** The compound's number mentioned under a point of a page, where its letters have come (utils/compoundMentions): every number of that shape with ⌥ (Alt) held. */
    const lensAt = (sha: string, page: number, x: number, y: number, any: boolean): PdfLens | null => {
      const t = lettersOf(page);
      const m = t ? mentionUnder(t, x, y, any) : null;
      if (!m) return null;
      const { box } = m;
      const s = onScreen();
      const [p, q] = [s.at(page, box[0], box[1]), s.at(page, box[2], box[3])];
      return { id, sha256: sha, label: m.label, word: { left: p.x, top: p.y, right: q.x, bottom: q.y }, since: performance.now() };
    };
    // a box being drawn, from where it was pressed - in a figure, its box were it let go there
    let boxing: { page: number; x: number; y: number; fig: Box | null; cx: number; cy: number; moved: boolean } | null = null;
    // a box drawn, pressed: carried out once the pointer moves (components/boxDrag)
    let carrying: { x: number; y: number; carried: boolean } | null = null;
    /** How a point of a page lies on the screen now, for something carried out of it. */
    const onScreen = () => {
      const { l, top, left } = reader.seen();
      const r = el.getBoundingClientRect();
      return {
        pxPerPoint: l.scale,
        at: (page: number, x: number, y: number) => {
          const p = l.pages[page] ?? l.pages[0];
          return { x: r.left + p.x - left + x * l.scale, y: r.top + p.y - top + y * l.scale };
        },
      };
    };
    const onMove = (e: PointerEvent) => {
      // (a finger: the column moved under it - fingerScroll)
      if (e.pointerType === "touch") return;
      over = true;
      setOver(true);
      // (the pointer in the column has left the canvas: no PDF there is hovered any more, whatever the canvas last saw)
      if (store.getState().hoveredPdf != null) store.getState().setHoveredPdf(null);
      const q = inPdf(e);
      lit(q.on);
      if (lifting) {
        if (!lifting.carried && e.buttons & 1 && Math.hypot(e.clientX - lifting.x, e.clientY - lifting.y) >= CLICK_PX) {
          lifting.carried = true;
          const st = store.getState();
          const pdfNow = st.pdfs.find((x) => x.id === id);
          // (from where it was pressed, where the words lie on the screen now)
          if (pdfNow && selects(st.pdfSel)) void dragWords(store, pdfNow, st.pdfSel, { x: lifting.x, y: lifting.y }, onScreen());
        }
        return;
      }
      if (picking) {
        if (e.buttons & 1 && Math.hypot(e.clientX - picking.x, e.clientY - picking.y) >= CLICK_PX) {
          const st = store.getState();
          const pdfNow = st.pdfs.find((x) => x.id === id);
          const { x, y, page, s } = picking;
          picking = null;
          if (pdfNow) dragStructure(store, pdfNow, page, s, { x, y }, onScreen());
        }
        return;
      }
      if (carrying) {
        if (!carrying.carried && e.buttons & 1 && Math.hypot(e.clientX - carrying.x, e.clientY - carrying.y) >= CLICK_PX) {
          carrying.carried = true;
          const st = store.getState();
          const pdfNow = st.pdfs.find((x) => x.id === id);
          if (pdfNow && st.pdfBox) void dragBox(store, pdfNow, st.pdfBox, { x: carrying.x, y: carrying.y }, onScreen());
        }
        return;
      }
      if (boxing && e.buttons & 1) {
        if (!boxing.moved && Math.hypot(e.clientX - boxing.cx, e.clientY - boxing.cy) < CLICK_PX) return;
        boxing.moved = true;
        // (near the column's top or foot, it goes on with the pointer)
        if (q.sy < EDGE_PX) reader.scrollBy(0, -(EDGE_PX - q.sy) / 2, true);
        else if (q.sy > reader.tall - EDGE_PX) reader.scrollBy(0, (q.sy - reader.tall + EDGE_PX) / 2, true);
        // (on its own page, to its edge where the pointer has gone on to another)
        const [w, h] = reader.sizes[boxing.page] ?? [0, 0];
        const x = Math.min(Math.max(q.x, 0), w);
        const y = q.page === boxing.page ? Math.min(Math.max(q.y, 0), h) : q.page > boxing.page ? h : 0;
        store.getState().setPdfBox({ id, page: boxing.page, box: [Math.min(boxing.x, x), Math.min(boxing.y, y), Math.max(boxing.x, x), Math.max(boxing.y, y)] });
        return;
      }
      if (drawing && e.buttons & 1) {
        if (!drawing.moved && Math.hypot(e.clientX - drawing.x, e.clientY - drawing.y) < CLICK_PX) return;
        drawing.moved = true;
        // (near the column's top or foot, it goes on with the pointer)
        if (q.sy < EDGE_PX) reader.scrollBy(0, -(EDGE_PX - q.sy) / 2, true);
        else if (q.sy > reader.tall - EDGE_PX) reader.scrollBy(0, (q.sy - reader.tall + EDGE_PX) / 2, true);
        const t = lettersOf(q.page);
        if (!t) return;
        let place: WordPlace = { page: q.page, at: placeAt(t, q.x, q.y) };
        if (drawing.unit !== "letter") {
          const i = letterAt(t, q.x, q.y, 2) ?? Math.min(Math.max(0, place.at), t.codes.length - 1);
          const [a, b] = drawing.unit === "word" ? wordAt(t, i) : lineAt(t, i);
          place = placeBefore(place, drawing.first[0]) ? { page: q.page, at: a } : { page: q.page, at: b };
        }
        const [a, b] = drawing.first;
        store.getState().setPdfSel({ id, anchor: placeBefore(place, a) ? b : a, focus: place });
        return;
      }
      // (over where an atom read from a figure was drawn: that atom lit in the drawing)
      const st = store.getState();
      const pdf = st.pdfs.find((x) => x.id === id);
      const sha = pdf?.sha256;
      st.setFigureLit(q.on && sha ? atomAtSpot(st.model, sha, q.page, q.x, q.y) : null);
      // (over a structure of a figure: it lit whole, as a word is)
      const structure = q.on ? structureUnder(q.page, q.x, q.y) : null;
      st.setPdfStructureLit(structure?.pick ?? null);
      // (over a compound's number in the text: its structure's card - docs/PDF.md, *A compound's number*; the PDF's numbers read
      //  through in idle time from the first move over it)
      if (q.on && sha) indexOnce(sha, reader.sizes.length, pdf?.name);
      lensOver(e, sha, !!structure);
      // (over a link, what its right-click menu does - the pointer as over the words there, never the hand; over words, the text cursor)
      hovered = e;
      pointerOver(e);
    };
    // (the card where the pointer is: again as ⌥ is pressed or let go, which widens it to any number in the index)
    const lensOver = (e: { clientX: number; clientY: number; altKey: boolean }, sha: string | undefined, onStructure: boolean) => {
      const q = inPdf(e);
      store.getState().setPdfLens(q.on && sha && !onStructure ? lensAt(sha, q.page, q.x, q.y, e.altKey) : null);
    };
    // (the cursor and the hint where the pointer is)
    let hovered: PointerEvent | null = null;
    const pointerOver = (e: { clientX: number; clientY: number }) => {
      const q = inPdf(e);
      const link = linkUnder(e);
      const t = q?.on ? lettersOf(q.page) : null;
      const onStructure = !!q?.on && !!store.getState().pdfStructureLit;
      el.style.cursor = onStructure ? "grab" : q && t && (letterNear(t, q.x, q.y) ?? letterInBand(t, q.x, q.y)) != null ? "text" : "";
      el.title = link ? linkHint(link) : "";
    };
    // (the card where the pointer is, again as ⌥ is pressed or let go)
    const onModifier = (e: KeyboardEvent) => {
      if (over && hovered && e.key === "Alt") {
        const st = store.getState();
        lensOver({ clientX: hovered.clientX, clientY: hovered.clientY, altKey: e.altKey }, st.pdfs.find((x) => x.id === id)?.sha256, !!st.pdfStructureLit);
      }
    };
    const onLeave = () => {
      over = false;
      setOver(false);
      lit(false);
      store.getState().setFigureLit(null);
      store.getState().setPdfStructureLit(null);
      store.getState().setPdfLens(null);
    };
    let press: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      // (a finger: pressed once it is taken up where it was put down - fingerScroll)
      if (e.pointerType === "touch") return;
      pressed(e);
    };
    const pressed = (e: PointerEvent) => {
      // (on the page number: its own)
      press = e.button === 0 && e.target === el ? { x: e.clientX, y: e.clientY } : null;
      if (!press) return;
      const near = e.timeStamp - clicks.t < DOUBLE_CLICK_MS && Math.hypot(e.clientX - clicks.x, e.clientY - clicks.y) < CLICK_PX * 2;
      clicks = { n: near ? clicks.n + 1 : 1, t: e.timeStamp, x: e.clientX, y: e.clientY };
      // on words: a selection begun - a letter's place, a word, a line - and drawn on
      const q = inPdf(e);
      const t = q.on ? lettersOf(q.page) : null;
      // (on a structure of a figure - within half a bond of it, before any words about it - once: picked, or carried out as the pointer moves)
      const under = q.on && clicks.n === 1 ? structureUnder(q.page, q.x, q.y, PRESS_WIDENED) : null;
      if (under) {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drawing = null;
        picking = { x: e.clientX, y: e.clientY, page: q.page, ...under };
        togglePick = togglesPick(e);
        return;
      }
      // (on words selected, once: carried out, as the pointer moves)
      const sel = store.getState().pdfSel;
      if (t && clicks.n === 1 && selects(sel) && sel.id === id && onSelected(t, sel, q.page, q.x, q.y)) {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drawing = null;
        lifting = { x: e.clientX, y: e.clientY, carried: false };
        return;
      }
      // (on a box drawn, once: carried out, as the pointer moves)
      const box = store.getState().pdfBox;
      if (q.on && clicks.n === 1 && box?.id === id && inBox(box, q.page, q.x, q.y)) {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drawing = null;
        carrying = { x: e.clientX, y: e.clientY, carried: false };
        return;
      }
      // (Shift: the selection drawn on from where it was begun, to here - on this page or another)
      if (t && clicks.n === 1 && e.shiftKey && selects(sel) && sel.id === id) {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drawing = { unit: "letter", first: [sel.anchor, sel.anchor], x: e.clientX, y: e.clientY, moved: true };
        store.getState().setPdfSel({ id, anchor: sel.anchor, focus: { page: q.page, at: placeAt(t, q.x, q.y) } });
        return;
      }
      // in a figure, or where there are no words: a box drawn as the pointer goes - in a figure, let go where it
      // was pressed, the figure's (two clicks and three are words', its labels' too; and a line of text in it, a
      // table's row, is words' at once)
      const sha = shaOf();
      const figures = q.on && sha ? figuresHad(sha, q.page, () => reader.redraw()) : null;
      const fig = figures ? figureAt(figures, q.x, q.y) : null;
      // (on a letter, beside one, or in the white between the rows of a table - a line's band - words; lib/pdf/press)
      const pressed = pressOn(t, fig, q.x, q.y);
      const letter = pressed.begins === "words" ? pressed.letter : t ? letterNear(t, q.x, q.y) : null;
      if (q.on && clicks.n === 1 && pressed.begins === "box") {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drawing = null;
        boxing = { page: q.page, x: q.x, y: q.y, fig, cx: e.clientX, cy: e.clientY, moved: false };
        return;
      }
      if (!t || letter == null) {
        drawing = null;
        store.getState().setPdfSel(null);
        return;
      }
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const unit = clicks.n >= 3 ? "line" : clicks.n === 2 ? "word" : "letter";
      const [a, b] = unit === "letter" ? [placeAt(t, q.x, q.y), placeAt(t, q.x, q.y)] : unit === "word" ? wordAt(t, letter, q.x) : lineAt(t, letter);
      drawing = { unit, first: [{ page: q.page, at: a }, { page: q.page, at: b }], x: e.clientX, y: e.clientY, moved: false };
      store.getState().setPdfSel({ id, anchor: drawing.first[0], focus: drawing.first[1] });
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      letGo(e);
    };
    const letGo = (e: PointerEvent) => {
      // (the mouse's back button)
      if (e.button === 3) {
        e.preventDefault();
        goBack(store, id);
        return;
      }
      const drawn = drawing;
      drawing = null;
      // (a structure pressed and let go where it was: picked - with Ctrl (⌘) or Shift, added, or let go where it was picked; one not read whole saying why)
      const picked = picking;
      picking = null;
      if (picked) {
        if ("none" in picked.s.read) {
          sayWhy(store, picked.s.read.none);
          return;
        }
        const st = store.getState();
        const was = togglePick && st.pdfStructures?.id === id ? st.pdfStructures.picks : [];
        const picks = picksAfter(was, picked.pick, togglePick);
        st.setPdfStructures(picks.length ? { id, picks } : null);
        return;
      }
      // (words selected pressed and let go where they were: a click, nothing selected)
      const lifted = lifting;
      lifting = null;
      if (lifted) {
        if (!lifted.carried) store.getState().setPdfSel(null);
        return;
      }
      // (a box pressed and let go where it was: let go, as words selected are - kept, it held a page
      // boxed whole, every click in it pressing the box)
      const carried = carrying;
      carrying = null;
      if (carried) {
        if (!carried.carried) store.getState().setPdfBox(null);
        return;
      }
      const boxed = boxing;
      boxing = null;
      if (boxed?.moved) {
        // (a box drawn: kept - unless it is next to nothing)
        const b = store.getState().pdfBox;
        if (b && (b.box[2] - b.box[0] < MIN_BOX_PT || b.box[3] - b.box[1] < MIN_BOX_PT)) store.getState().setPdfBox(null);
        return;
      }
      // (let go where it was pressed, in a figure - its figures come since, if they had not - its box: on a link too, which only its
      //  right-click menu follows)
      const sha = shaOf();
      const fig = boxed ? (boxed.fig ?? (sha ? figureAt(figuresHad(sha, boxed.page) ?? [], boxed.x, boxed.y) : null)) : null;
      if (boxed && fig) {
        store.getState().setPdfBox({ id, page: boxed.page, box: fig });
        return;
      }
      if (boxed) {
        store.getState().setPdfBox(null);
        store.getState().setPdfSel(null);
      }
      if (e.button !== 0 || !press || Math.hypot(e.clientX - press.x, e.clientY - press.y) > CLICK_PX) return;
      press = null;
      // a click: nothing selected - on a link too, with a key or without one
      if (drawn?.unit === "letter" && !drawn.moved) store.getState().setPdfSel(null);
    };
    // (a right-click: the PDF's menu, its words' Copy in it - and on a link, the one way to follow it, first)
    const onMenu = (e: MouseEvent) => {
      e.preventDefault();
      // (on a structure of a figure not picked: it picked, for the menu's Put on the page and Copy)
      const q = inPdf(e);
      const under = q.on ? structureUnder(q.page, q.x, q.y, PRESS_WIDENED) : null;
      const st = store.getState();
      const already = st.pdfStructures?.id === id && st.pdfStructures.picks.some((k) => k.page === under?.pick.page && k.key === under?.pick.key);
      if (under && !already && "model" in under.s.read) st.setPdfStructures({ id, picks: [under.pick] });
      const link = linkUnder(e);
      store.getState().askPdfMenu({ id, clientX: e.clientX, clientY: e.clientY, ...(link ? { link } : {}) });
    };
    // (the webview's own Back, on the mouse's back button, is not Meno's)
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3 || e.button === 4) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (typesInto(e.target)) return;
      // (Back: over the column, or over nothing on the page that has its own)
      if (isBackKey(e) && (over || store.getState().hoveredPdf == null)) {
        if (goBack(store, id)) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (!over || e.metaKey || e.ctrlKey || e.altKey) return;
      const last = reader.sizes.length - 1;
      const moves: Record<string, () => void> = {
        ArrowDown: () => reader.scrollBy(0, ARROW_PX, false),
        ArrowUp: () => reader.scrollBy(0, -ARROW_PX, false),
        PageDown: () => reader.scrollBy(0, reader.tall * PAGE_SHARE, false),
        PageUp: () => reader.scrollBy(0, -reader.tall * PAGE_SHARE, false),
        ArrowRight: () => reader.goTo(Math.min(last, reader.page + 1)),
        ArrowLeft: () => reader.goTo(Math.max(0, reader.page - 1)),
        Home: () => reader.goTo(0),
        End: () => reader.goTo(last),
      };
      const move = moves[e.key];
      if (!move) return;
      e.preventDefault();
      e.stopPropagation();
      move();
    };
    // (the column moved by a hand - scrolled, zoomed: its card stood by a word that is elsewhere now - let go, eased as when the pointer
    //  leaves; the pointer resting on a number again brings that number's - docs/PDF.md, *A compound's number*)
    const offMoved = lensGoesWhenMoved(reader, () => store.getState(), id);
    // (a finger dragged moves the column, gliding on as it is let go; put down and taken up where it was, a press, as a click;
    //  two pinch it, larger or smaller about the point between them, followed as they go)
    const offFinger = fingerScroll(el, {
      scrollBy: (dx, dy) => reader.scrollBy(dx, dy, true),
      press: (down, up) => {
        pressed(down);
        letGo(up);
      },
      pinch: {
        begin: () => reader.view(),
        to: (begun, { a0, b0, a1, b1 }) => {
          const r = el.getBoundingClientRect();
          const on = (p: { x: number; y: number }) => ({ x: p.x - r.left, y: p.y - r.top });
          reader.pinch(begun, { a0: on(a0), b0: on(b0), a1: on(a1), b1: on(b1) });
        },
      },
    });
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onGestureStart);
    el.addEventListener("gesturechange", onGestureChange);
    el.addEventListener("gestureend", onGestureEnd);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("mouseup", onMouseUp);
    el.addEventListener("contextmenu", onMenu);
    host.addEventListener("keydown", onKey, true);
    host.addEventListener("keydown", onModifier, true);
    host.addEventListener("keyup", onModifier, true);
    return () => {
      offMoved();
      offFinger();
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGestureStart);
      el.removeEventListener("gesturechange", onGestureChange);
      el.removeEventListener("gestureend", onGestureEnd);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("mouseup", onMouseUp);
      el.removeEventListener("contextmenu", onMenu);
      host.removeEventListener("keydown", onKey, true);
      host.removeEventListener("keydown", onModifier, true);
      host.removeEventListener("keyup", onModifier, true);
      lit(false);
    };
  }, [el, store, id, host]);
  return (
    <div ref={setEl} role="document" aria-label={pdf.name} className="absolute inset-0">
      <PageNumber pages={pdf.pages.length} over={over} />
    </div>
  );
}

/**
 * The page most in view, of how many (*3 / 12*), at the foot of the column:
 * there as it moves, and while the pointer is over it. A click on it asks
 * for a page to go to; a double-click makes the pages as wide as the
 * column again.
 */
export function PageNumber({ pages, over }: { pages: number; over: boolean }) {
  const store = useEditorStore();
  const reader = readerOf(store);
  const [page, setPage] = useState(reader.page);
  const [moving, setMoving] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    let rest: number | null = null;
    const off = reader.listen((what) => {
      setPage(reader.page);
      if (what !== "moved") return;
      setMoving(true);
      if (rest != null) window.clearTimeout(rest);
      rest = window.setTimeout(() => setMoving(false), NUMBER_STAYS_MS);
    });
    return () => {
      off();
      if (rest != null) window.clearTimeout(rest);
    };
  }, [reader]);
  const click = useRef<number | null>(null);
  useEffect(() => () => void (click.current != null && window.clearTimeout(click.current)), []);
  const shown = over || moving || asking != null;
  const field = useRef<HTMLInputElement>(null);
  const [refused, refuse] = useRefused(field);
  const go = () => {
    const n = Number.parseInt(asking ?? "", 10);
    if (n >= 1 && n <= pages) {
      reader.goTo(n - 1);
      setAsking(null);
      return;
    }
    // (no page of these: back to the one shown, to be typed over)
    flushSync(() => setAsking(String(reader.page + 1)));
    field.current?.select();
    refuse(true);
  };
  return (
    <div
      className={clsx("absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border bg-white/85 backdrop-blur shadow-sm text-[11px] leading-[22px] tabular-nums text-gh-black whitespace-nowrap select-none transition-[opacity,border-color] duration-150 ease-meno", refused && asking != null ? "border-accel-accent" : "border-gh-line")}
      style={{ opacity: shown ? 1 : 0, pointerEvents: shown ? undefined : "none" }}
    >
      {asking != null ? (
        <span className="flex items-center px-2.5">
          <input
            ref={field}
            autoFocus
            aria-label="Go to page"
            aria-invalid={refused || undefined}
            inputMode="numeric"
            value={asking}
            onChange={(e) => {
              refuse(false);
              setAsking(e.target.value.replace(/[^0-9]/g, ""));
            }}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") go();
              else if (e.key === "Escape") setAsking(null);
            }}
            onBlur={() => setAsking(null)}
            className="bg-transparent outline-none text-right tabular-nums"
            style={{ width: `${String(pages).length + 0.5}ch` }}
          />
          <span className="text-gh-gray">&nbsp;/ {pages}</span>
        </span>
      ) : (
        <button
          aria-label={`Page ${page + 1} of ${pages}`}
          title="Go to page…"
          className="px-2.5"
          onClick={() => {
            // (once no second click has come: a double-click fits the width)
            if (click.current != null) window.clearTimeout(click.current);
            click.current = window.setTimeout(() => {
              click.current = null;
              setAsking(String(reader.page + 1));
            }, DOUBLE_CLICK_MS);
          }}
          onDoubleClick={() => {
            if (click.current != null) window.clearTimeout(click.current);
            click.current = null;
            reader.fitWidth();
          }}
        >
          {page + 1} <span className="text-gh-gray">/ {pages}</span>
        </button>
      )}
      <Takes field={field} refused={refused && asking != null} said={takesSaid({ min: 1, max: pages, whole: true })} />
    </div>
  );
}

/** The column's left edge, dragged to make it wider or narrower. */
function Edge({
  width,
  widest,
  setWidth,
  setDragging,
}: {
  width: number;
  widest: number;
  setWidth: (w: number) => void;
  setDragging: (on: boolean) => void;
}) {
  const from = useRef<{ x: number; width: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the texts"
      aria-valuenow={Math.round(width)}
      // (Meno's own pointer for dragging sideways, as a slider's: theme/cursors)
      data-cursor="sideways"
      className="absolute left-0 top-0 h-full w-1.5 -ml-0.5 z-10"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        // (a drag, not a selection of the words it passes over)
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, width };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!from.current) return;
        setWidth(Math.min(widest, Math.max(COLUMN_NARROWEST, from.current.width + from.current.x - e.clientX)));
      }}
      onPointerUp={() => {
        from.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        from.current = null;
        setDragging(false);
      }}
    />
  );
}
