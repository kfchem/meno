import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { styleOf } from "../../../../lib/chem/style";
import { writeClipboard } from "../../../../lib/clipboard";
import type { Box } from "../../../../lib/pdf/figures";
import { lettersTall, textHad, textOf, type PageText } from "../../../../lib/pdf/text";
import { documentOf, useEditor, useEditorStore } from "../store";
import type { CompoundSource, DrawnRecord, Model, WorkflowSet } from "../store/types";
import { drawingSvg } from "../fileActions";
import { partOf } from "../chem/structuresIn";
import { drawnWritten } from "../chem/drawnSmiles";
import { readerOf } from "../components/pdfColumnReader";
import { pagesSaid, PDF_GONE, regionOf, rowNumbers, rowPages, rowPdfs, rowsCopied } from "../utils/compoundSet";
import { fillOf, fillCutShort, fillParts, fillPictures, fillWide, fillReading, fillStopped, inPdf, useCompoundFills } from "../utils/compoundFills";
import { compoundsGoOn } from "../utils/compoundSetFill";
import { chosenDrawn } from "../utils/compoundsExported";
import { rowCheck } from "../utils/rowCheck";
import { captionSize, lensDpi, lensPictureOf } from "../utils/lensPicture";
import { setName } from "./doers";
import { drawingKey, setMembers } from "./entries";
import { chooseRows } from "./setTable";
import { STEREO_NOT_WRITTEN } from "./stereoColumn";
import { COMPOUND_ORDER, compoundOrder, orderPressed, type CompoundColumn, type CompoundOrder } from "./compoundOrder";
import SortChevron from "./SortChevron";

/** How tall a row is, in px: room for a structure drawn small, and the caption that numbers it. */
export const COMPOUND_ROW_PX = 64;
/** How tall the line of the columns' names is, in px. */
const HEAD_PX = 24;
/** The look of the head's buttons, as in the column's other tables. */
const BUTTON = "h-7 shrink-0 rounded-md px-2 transition-colors duration-150 ease-meno enabled:hover:bg-gh-base disabled:text-gh-gray";
/** How many rows are drawn beyond those in view, each way: none blank as it scrolls. */
const BEYOND = 4;
/** One row: a structure the set holds, by its first atom's id (`at`: the same row whatever is put in the set or taken out of it), its atoms, its record with its sources, what it is written as - and whether the drawing states stereo that this does not write (`left`) - or why it is written as none (`noSmiles`: a repeat unit whose count is a letter), and why it is to be checked, where it is. */
type Row = { at: number; ids: number[]; record?: DrawnRecord; part: Model; key: string; sources: CompoundSource[]; smiles: string; left: boolean; noSmiles?: string; check: string | null };

/** The structures drawn as small pictures, by their drawing and look: drawn once, as each comes into view. */
const drawn = new Map<string, string>();
const DRAWN_KEPT = 200;
function structurePicture(key: string, part: Model, look: Parameters<typeof drawingSvg>[1], style: ReturnType<typeof styleOf>): string {
  const had = drawn.get(key);
  if (had) return had;
  const svg = drawingSvg(part, look, style).replace(/^<svg([^>]*?) width="([\d.e+-]+)" height="([\d.e+-]+)"/, (_m, rest, w, h) => `<svg${rest} width="${w}" height="${h}" style="max-width:100%;max-height:100%;width:auto;height:auto"`);
  if (drawn.size >= DRAWN_KEPT) drawn.delete(drawn.keys().next().value!);
  drawn.set(key, svg);
  return svg;
}

/** A page's letters: undefined while they are on their way, null where they cannot be had. */
function useLetters(pdf: string, page: number): PageText | null | undefined {
  const [looked, look] = useState(0);
  useEffect(() => {
    let on = true;
    const done = () => on && look((n) => n + 1);
    textOf(pdf, page).then(done, done);
    return () => {
      on = false;
    };
  }, [pdf, page]);
  return textHad(pdf, page, () => look((n) => n + 1)) ?? (looked ? null : undefined);
}

/**
 * A number as the PDF prints it: the picture of the caption that gave it -
 * or of the words that name a family's member - drawn from the PDF itself,
 * never a number Meno writes; pressed, that place shown in the PDF.
 */
function CaptionPicture({ source, onShow }: { source: CompoundSource; onShow: (page: number, box: Box) => void }) {
  const region = regionOf(source.named ?? source.caption ?? source.at);
  return region && <PlacePicture region={region} named={!!source.named} onShow={onShow} />;
}

/** The picture of a number's place in a PDF, at the size its letters give it: nothing until they are known, so that it never changes its size. */
function PlacePicture({ region, named, onShow }: { region: NonNullable<ReturnType<typeof regionOf>>; named: boolean; onShow: (page: number, box: Box) => void }) {
  const [, again] = useState(0);
  const letters = useLetters(region.pdf, region.page);
  if (letters === undefined) return null;
  const box = region.box as Box;
  const size = captionSize(box, letters && lettersTall(letters, box));
  const url = lensPictureOf(region.pdf, region.page, box, lensDpi(box, size, window.devicePixelRatio), () => again((n) => n + 1));
  return (
    <button
      title={named ? "Where the PDF names it - show it there" : "Its number in the PDF - show it there"}
      onClick={(e) => {
        e.stopPropagation();
        onShow(region.page, box);
      }}
      className="shrink-0 rounded-sm transition-shadow duration-150 ease-meno hover:ring-1 hover:ring-gh-line"
      style={{ width: size.width, height: size.height }}
    >
      {url ? <img src={url} alt="" draggable={false} className="h-full w-full" /> : <span className="block h-full w-full rounded-sm bg-gh-base/60" />}
    </button>
  );
}

/** The pages of a PDF that draw a row's structure, or name its number: each pressed shows its place there - of one PDF among several, by its name. */
function Pages({ of, name, onShow }: { of: ReturnType<typeof rowPdfs>[number]; name?: string; onShow: (sha256: string, page: number, box: Box) => void }) {
  return of.pages.map((page, k) => {
    const r = regionOf(of.sources.find((s) => regionOf(s.at)?.page === page - 1)!.at)!;
    return (
      <span key={page}>
        {k === 1 ? "· also " : k > 1 ? ", " : ""}
        <button
          title={`Show it on p. ${page} of ${name ?? "the PDF"}`}
          onClick={(e) => {
            e.stopPropagation();
            onShow(r.pdf, r.page, r.box as Box);
          }}
          className="underline decoration-gh-line underline-offset-2 transition-colors duration-150 ease-meno hover:text-gh-black hover:decoration-gh-black"
        >
          {`p. ${page}`}
        </button>
      </span>
    );
  });
}

/**
 * A PDF's compounds read as a table in the column (docs/PDF.md, *A PDF's
 * compounds as a set*): a row for each structure the set holds - its
 * numbers as the PDF prints them (their captions' pictures), its drawing as
 * it is on the page now, its SMILES, and the pages that draw it; one to
 * check marked by the warning sign before its number, why in its tip. In
 * number order as it opens (`COMPOUND_ORDER`); a column's name pressed puts
 * the rows in its order, up, and pressed again, down (./compoundOrder). A
 * number, or a page, pressed shows that place in the PDF, marked a moment.
 * Rows are chosen as in any of the column's tables, and sent on in the
 * table's order: *Put on the page* makes those chosen a set of their own
 * beside this one, *Export...* writes those chosen - or all - as a file, and
 * *Copy* puts them on the clipboard as text: number, SMILES and page. Where
 * a drawing states stereo that its SMILES does not write, the SMILES's tip
 * and the text copied say so. Of rows from several PDFs - a paper and its
 * supporting information - each place says which, by its name.
 */
export default function CompoundSetTableBody({ set }: { set: WorkflowSet }) {
  const store = useEditorStore();
  const steps = useEditor((s) => s.steps);
  const model = useEditor((s) => s.model);
  const pdfs = useEditor((s) => s.pdfs);
  const docStyle = useEditor((s) => s.docStyle);
  const aromaticEnabled = useEditor((s) => s.aromaticEnabled);
  const aromaticRings = useEditor((s) => s.aromaticRings);
  const fill = useCompoundFills((s) => fillOf(s.fills, documentOf(store), set.id));
  // (worked out again as the set changes, or the drawing it reads)
  const rows = useMemo((): Row[] => {
    const held = setMembers({ ...store.getState(), model }, set);
    return held.structures.map((ids, k) => {
      const part = partOf(model, new Set(ids));
      const sources = held.records[k]?.sources ?? [];
      // (to check by the rule the set's To check exit goes by: the sign marks the rows it gives)
      const { smiles, left, why } = drawnWritten(part);
      return { at: ids[0], ids, record: held.records[k], part, key: drawingKey(model, ids), sources, smiles, left, noSmiles: why, check: rowCheck(model, ids, sources) };
    });
  }, [store, model, set]);
  // (in the order of a column, as its name was last pressed - by number as it opens)
  const [order, setOrder] = useState<CompoundOrder>(COMPOUND_ORDER);
  // (the PDFs its rows come from, in the set's order; more than one, each place says which)
  const from = useMemo(() => {
    const drawn = new Set(rows.flatMap((r) => rowPdfs(r.sources).map((p) => p.pdf)));
    const said = (set.compounds?.pdfs ?? []).filter((p) => drawn.has(p));
    return [...said, ...[...drawn].filter((p) => !said.includes(p))];
  }, [rows, set]);
  const several = from.length > 1;
  const pdfName = (sha256: string) => pdfs.find((p) => p.sha256 === sha256)?.name ?? PDF_GONE;
  const placesOf = (sources: readonly CompoundSource[]) => rowPdfs(sources).sort((a, b) => from.indexOf(a.pdf) - from.indexOf(b.pdf));
  const sorted = useMemo(() => compoundOrder(rows, order, from).map((k) => rows[k]), [rows, order, from]);
  const height = sorted.length * COMPOUND_ROW_PX;
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const anchor = useRef<number | null>(null);
  // (those of them still in the set, in the table's order)
  const picked = useMemo(() => sorted.filter((r) => chosen.has(r.at)), [sorted, chosen]);
  const [copied, setCopied] = useState<string | null>(null);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState({ top: 0, height: 0 });
  useEffect(() => {
    if (!body) return;
    const seen = new ResizeObserver(() => setView({ top: body.scrollTop, height: body.clientHeight }));
    seen.observe(body);
    setView({ top: body.scrollTop, height: body.clientHeight });
    return () => seen.disconnect();
  }, [body]);
  const first = Math.max(0, Math.floor(view.top / COMPOUND_ROW_PX) - BEYOND);
  const last = Math.min(sorted.length, Math.ceil((view.top + view.height) / COMPOUND_ROW_PX) + BEYOND);
  const inView = sorted.slice(first, last).map((row, j) => ({ row, i: first + j }));
  const name = setName(set, steps);
  const style = styleOf(docStyle);
  const grid = "minmax(96px, auto) 120px minmax(160px, 1fr) minmax(96px, auto)";

  const choose = (row: Row, e: React.MouseEvent) => {
    const next = chooseRows(sorted, chosen, anchor.current, row.at, { add: e.metaKey || e.ctrlKey, range: e.shiftKey });
    anchor.current = next.anchor;
    setChosen(next.chosen);
  };

  /** A place in a PDF shown in the column - read there where it is not - and marked a moment, as a compound's card shows it. */
  const show = (sha256: string, page: number, box: Box) => {
    const p = pdfs.find((x) => x.sha256 === sha256);
    if (!p) return;
    const st = store.getState();
    if (!(st.textsOpen && st.pdfShown === p.id)) st.readPdf(p.id);
    readerOf(store).goToWhenRead(p.id, page, box[1], 0.3);
    const place = { page, at: 0 };
    st.setPdfFlash({ id: p.id, from: place, to: place, start: performance.now(), box: [box[0], box[1], box[2], box[3]] });
  };
  const showSource = (s: CompoundSource) => (page: number, box: Box) => {
    const r = regionOf(s.at);
    if (r) show(r.pdf, page, box);
  };

  // (what is sent on: the rows chosen - or, none chosen, all - in the table's order)
  const sent = picked.length ? picked : sorted;
  const putOnPage = () => {
    const id = store.getState().placeChosen(set, sent, `From ${name}`);
    const made = id != null ? store.getState().sets.find((b) => b.id === id) : undefined;
    if (made) store.getState().requestShow(made);
  };
  const exportRows = (e: React.MouseEvent<HTMLElement>) =>
    store.getState().askExport({ part: chosenDrawn(store.getState(), set, sent), as: "sdf", by: e.currentTarget.getBoundingClientRect() });
  const copy = () => {
    const text = rowsCopied(sent.map((r) => ({ numbers: rowNumbers(r.sources), smiles: r.smiles, left: r.left, pages: rowPages(r.sources), ...(several ? { in: placesOf(r.sources).map((p) => ({ pdf: pdfName(p.pdf), pages: p.pages })) } : {}) })));
    void writeClipboard([{ flavor: "text", text }]).then(
      () => setCopied(`${sent.length.toLocaleString("en-US")} copied`),
      (e: unknown) => setCopied(`Copy failed: ${e instanceof Error ? e.message : String(e)}`),
    );
  };
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const n = rows.length;
  const filledFrom = set.compounds?.pdfs;
  const parts = fillParts(fill, filledFrom);
  const reading = fillReading(fill, filledFrom);
  const stopped = fillStopped(fill, filledFrom);
  const cutShort = fillCutShort(fill, filledFrom);
  const notRead = parts.filter((p) => p.unread.length);
  const unread = notRead.length ? `${notRead.reduce((k, p) => k + p.unread.length, 0)} not read` : null;
  const pictures = fillPictures(fill, filledFrom);
  const picturesTitle = pictures ? `Figures that are pictures, their structures not taken: ${pictures.pages}. Draw a box round one in the PDF to read it as a structure.` : undefined;
  const wide = fillWide(fill, filledFrom);
  const wideTitle = wide ? `Drawings as wide as the page, not taken: ${wide.pages}. Draw a box round one in the PDF to read it as a structure.` : undefined;
  const unreadTitle = notRead.length ? `Numbered structures that could not be read: ${notRead.map((p) => inPdf(p, pagesSaid([...new Set(p.unread.map((u) => u.page + 1))]), parts)).join("; ")}. Point at each in the PDF to read it again.` : undefined;

  return (
    <div className="absolute inset-0 flex flex-col bg-white text-xs text-gh-black">
      <div className="h-9 shrink-0 flex items-center gap-2 px-3 border-b border-gh-line">
        <span className="flex-1 min-w-0 truncate text-gh-gray" title={[unreadTitle, picturesTitle, wideTitle].filter(Boolean).join("\n") || name}>
          {picked.length ? `${picked.length.toLocaleString("en-US")} of ${n.toLocaleString("en-US")} chosen` : `${n.toLocaleString("en-US")} ${n === 1 ? "compound" : "compounds"}`}
          {reading ? ` · ${reading}` : ""}
          {stopped ? ` · ${stopped}` : ""}
          {cutShort ? ` · ${cutShort}` : ""}
          {unread ? ` · ${unread}` : ""}
          {pictures ? ` · ${pictures.said}` : ""}
          {wide ? ` · ${wide.said}` : ""}
        </span>
        {copied && <span className="shrink-0 text-gh-gray">{copied}</span>}
        {stopped && (
          <button onClick={() => compoundsGoOn(store, set.id)} title="Analyze the rest of the PDF, from where it was stopped" className={BUTTON}>
            Go on
          </button>
        )}
        <button onClick={putOnPage} disabled={!picked.length} title="The rows chosen, copied as a set of their own beside this one" className={BUTTON}>
          Put on the page
        </button>
        <button onClick={exportRows} disabled={!n} title="The rows chosen - or all - as a file: an SD file holds each with its numbers, its pages and the PDF's name" className={BUTTON}>
          {picked.length ? "Export\u2026" : "Export all\u2026"}
        </button>
        <button onClick={copy} disabled={!n} title="Number, SMILES and page of each row chosen - or of all - as text" className={BUTTON}>
          {picked.length ? "Copy" : "Copy all"}
        </button>
      </div>
      <div ref={setBody} onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })} className="flex-1 min-h-0 overflow-auto">
        <div role="grid" aria-label={name} aria-rowcount={n + 1} className="w-max min-w-full">
          <div role="row" className="sticky top-0 z-10 grid pr-3 bg-white border-b border-gh-line text-gh-gray" style={{ gridTemplateColumns: grid, height: HEAD_PX }}>
            {(
              [
                { name: "Number", by: "number", title: "Its numbers as the PDF prints them, in their order: press one to see it there" },
                { name: "Structure", by: null, title: "Its drawing, as it is on the page" },
                { name: "SMILES", by: "smiles", title: "As Meno writes it from the drawing" },
                { name: "Source", by: "source", title: "The pages that draw it, in their order and by place on the page: press one to see it there" },
              ] as { name: string; by: CompoundColumn | null; title: string }[]
            ).map((h) => {
              const on = h.by != null && order.by === h.by;
              return h.by == null ? (
                <div key={h.name} role="columnheader" title={h.title} className="min-w-0 px-2 flex items-center whitespace-nowrap">
                  {h.name}
                </div>
              ) : (
                <div key={h.name} role="columnheader" aria-sort={on ? (order.down ? "descending" : "ascending") : "none"} className="min-w-0">
                  <button
                    title={h.title}
                    onClick={() => setOrder(orderPressed(order, h.by!))}
                    className={clsx("w-full h-full px-2 flex items-center gap-0.5 whitespace-nowrap hover:text-gh-black transition-colors duration-150 ease-meno", on && "text-gh-black")}
                  >
                    <span className="truncate">{h.name}</span>
                    <SortChevron sorted={on} down={order.down} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="relative" style={{ height }}>
            {inView.map(({ row, i }) => (
              <div
                key={row.at}
                role="row"
                aria-selected={chosen.has(row.at)}
                onClick={(e) => choose(row, e)}
                className={clsx("absolute inset-x-0 grid pr-3 cursor-default select-none border-b border-gh-line/40 transition-colors duration-150 motion-reduce:transition-none", chosen.has(row.at) ? "bg-gh-base" : "hover:bg-gh-base/60")}
                style={{ gridTemplateColumns: grid, height: COMPOUND_ROW_PX, top: i * COMPOUND_ROW_PX }}
              >
                <div role="gridcell" className="min-w-0 px-2 flex items-center gap-1">
                  {row.check && (
                    <span title={`To check: ${row.check}`} className="shrink-0">
                      <ExclamationTriangleIcon className="h-3.5 w-3.5 text-accel-accent" />
                    </span>
                  )}
                  {/* (each number once - the first place that prints it) */}
                  {[...new Map(row.sources.filter((s) => s.label).map((s) => [s.label!, s])).values()].slice(0, 3).map((s) => (
                    <CaptionPicture key={`${s.at}|${s.label}`} source={s} onShow={showSource(s)} />
                  ))}
                </div>
                <div role="gridcell" className="min-w-0 p-1 flex items-center justify-center overflow-hidden" dangerouslySetInnerHTML={{ __html: structurePicture(`${row.key}|${JSON.stringify(docStyle)}|${aromaticEnabled}`, row.part, { aromaticEnabled, aromaticRings }, style) }} />
                <div role="gridcell" className="min-w-0 px-2 flex items-center">
                  {/* (none, where a repeat unit's count is a letter: why, in its place) */}
                  {row.noSmiles ? (
                    <span className="line-clamp-3 text-[11px] leading-[14px] text-gh-gray" title={`No SMILES: ${row.noSmiles}`}>{`No SMILES: ${row.noSmiles}`}</span>
                  ) : (
                    <span className="break-all line-clamp-3 font-mono text-[11px] leading-[14px]" title={row.left ? `${row.smiles}\n${STEREO_NOT_WRITTEN}` : row.smiles}>
                      {row.smiles}
                    </span>
                  )}
                </div>
                <div role="gridcell" className={clsx("min-w-0 px-2 flex whitespace-nowrap", several ? "flex-col justify-center overflow-hidden" : "items-center flex-wrap gap-x-1")}>
                  {several
                    ? placesOf(row.sources).map((p) => (
                        <div key={p.pdf} className="flex min-w-0 items-center gap-x-1">
                          <span className="max-w-[9rem] truncate text-gh-gray" title={pdfName(p.pdf)}>
                            {pdfName(p.pdf)}
                          </span>
                          <Pages of={p} name={pdfName(p.pdf)} onShow={show} />
                        </div>
                      ))
                    : placesOf(row.sources).map((p) => <Pages key={p.pdf} of={p} onShow={show} />)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
