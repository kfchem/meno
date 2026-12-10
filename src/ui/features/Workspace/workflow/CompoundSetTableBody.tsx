import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { styleOf } from "../../../../lib/chem/style";
import { writeClipboard } from "../../../../lib/clipboard";
import type { Box } from "../../../../lib/pdf/figures";
import { documentOf, useEditor, useEditorStore } from "../store";
import type { CompoundSource, Model, WorkflowSet } from "../store/types";
import { drawingSvg } from "../fileActions";
import { partOf } from "../chem/cleanUp";
import { drawnSmiles } from "../chem/drawnSmiles";
import { readerOf } from "../components/pdfColumnReader";
import { pagesSaid, regionOf, rowNumbers, rowPages, rowsCopied, toCheck } from "../utils/compoundSet";
import { fillOf, useCompoundFills } from "../utils/compoundFills";
import { figureNoteShown, figureNotesOf } from "../utils/figureNotes";
import { lensDpi, lensPictureOf } from "../utils/lensPicture";
import { setName } from "./doers";
import { drawingKey, setMembers } from "./entries";
import { chooseRows } from "./setTable";

/** How tall a row is, in px: room for a structure drawn small, and the caption that numbers it. */
export const COMPOUND_ROW_PX = 64;
/** How tall the line over each group of rows is, in px - those to check, and the rest. */
const HEAD_PX = 24;
/** How many rows are drawn beyond those in view, each way: none blank as it scrolls. */
const BEYOND = 4;
/** How large a caption's picture is shown at most, in px. */
const CAPTION_MOST = { width: 88, height: 40 };

/** One row: a structure the set holds, its place there, its sources, what it is written as, and why it is to be checked, where it is. */
type Row = { at: number; ids: number[]; part: Model; key: string; sources: CompoundSource[]; smiles: string; check: string | null };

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

/** The size a caption's region is shown at: its own, a point a pixel, made smaller to fit `CAPTION_MOST`. */
function captionSize(box: Box): { width: number; height: number } {
  const w = Math.max(box[2] - box[0], 1);
  const h = Math.max(box[3] - box[1], 1);
  const k = Math.min(1.5, CAPTION_MOST.width / w, CAPTION_MOST.height / h);
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/**
 * A number as the PDF prints it: the picture of the caption that gave it -
 * or of the words that name a family's member - drawn from the PDF itself,
 * never a number Meno writes; pressed, that place shown in the PDF.
 */
function CaptionPicture({ source, onShow }: { source: CompoundSource; onShow: (page: number, box: Box) => void }) {
  const region = regionOf(source.named ?? source.caption ?? source.at);
  const [, again] = useState(0);
  if (!region) return null;
  const box = region.box as Box;
  const size = captionSize(box);
  const url = lensPictureOf(region.pdf, region.page, box, lensDpi(box, size, window.devicePixelRatio), () => again((n) => n + 1));
  return (
    <button
      title={source.named ? "Where the PDF names it - show it there" : "Its number in the PDF - show it there"}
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

/**
 * A PDF's compounds read as a table in the column (docs/PDF.md, *A PDF's
 * compounds as a set*): a row for each structure the set holds - its
 * numbers as the PDF prints them (their captions' pictures), its drawing as
 * it is on the page now, its SMILES, and the pages that draw it - those to
 * check first, each saying why. A number, or a page, pressed shows that
 * place in the PDF, marked a moment. Rows are chosen as in any of the
 * column's tables, and *Copy* puts those chosen - or all - on the
 * clipboard as text: number, SMILES and page.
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
    return held.structures.map((ids, at) => {
      const part = partOf(model, new Set(ids));
      const sources = held.records[at]?.sources ?? [];
      const unsure = figureNotesOf(part).some(figureNoteShown);
      return { at, ids, part, key: drawingKey(model, ids), sources, smiles: drawnSmiles(part), check: toCheck(sources, unsure) };
    });
  }, [store, model, set]);
  // (those to check first, then the rest, each in the set's order)
  const checking = useMemo(() => rows.filter((r) => r.check), [rows]);
  const rest = useMemo(() => rows.filter((r) => !r.check), [rows]);
  const sorted = useMemo(() => [...checking, ...rest], [checking, rest]);
  const items = useMemo(
    () => [
      ...(checking.length ? [{ head: `To check (${checking.length})` } as const, ...checking.map((r) => ({ row: r }))] : []),
      ...(rest.length ? [...(checking.length ? [{ head: `Read (${rest.length})` } as const] : []), ...rest.map((r) => ({ row: r }))] : []),
    ],
    [checking, rest],
  );
  const tops = useMemo(() => {
    let y = 0;
    return items.map((it) => {
      const top = y;
      y += "head" in it ? HEAD_PX : COMPOUND_ROW_PX;
      return top;
    });
  }, [items]);
  const height = items.length ? tops[tops.length - 1] + ("head" in items[items.length - 1] ? HEAD_PX : COMPOUND_ROW_PX) : 0;
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const anchor = useRef<number | null>(null);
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
  const inView = items.flatMap((it, i) => (tops[i] + COMPOUND_ROW_PX * (BEYOND + 1) >= view.top && tops[i] <= view.top + view.height + COMPOUND_ROW_PX * BEYOND ? [{ it, i }] : []));
  const name = setName(set, steps);
  const style = styleOf(docStyle);
  const grid = "minmax(6rem, auto) 7.5rem minmax(10rem, 1fr) minmax(6rem, auto)";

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

  const copy = () => {
    const of = chosen.size ? sorted.filter((r) => chosen.has(r.at)) : sorted;
    const text = rowsCopied(of.map((r) => ({ numbers: rowNumbers(r.sources), smiles: r.smiles, pages: rowPages(r.sources) })));
    void writeClipboard([{ flavor: "text", text }]).then(
      () => setCopied(`${of.length.toLocaleString("en-US")} copied`),
      (e: unknown) => setCopied(`Copy failed: ${e instanceof Error ? e.message : String(e)}`),
    );
  };
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const n = rows.length;
  const reading = fill && fill.read < fill.of ? `reading p. ${Math.min(fill.read + 1, fill.of)} of ${fill.of}` : null;
  const unread = fill?.unread.length ? `${fill.unread.length} not read` : null;
  const unreadTitle = fill?.unread.length ? `Numbered structures that could not be read: ${pagesSaid([...new Set(fill.unread.map((u) => u.page + 1))])}. Point at each in the PDF to read it again.` : undefined;

  return (
    <div className="absolute inset-0 flex flex-col bg-white text-xs text-gh-black">
      <div className="h-9 shrink-0 flex items-center gap-2 px-3 border-b border-gh-line">
        <span className="flex-1 min-w-0 truncate text-gh-gray" title={unreadTitle ?? name}>
          {chosen.size ? `${chosen.size.toLocaleString("en-US")} of ${n.toLocaleString("en-US")} chosen` : `${n.toLocaleString("en-US")} ${n === 1 ? "compound" : "compounds"}`}
          {checking.length ? ` · ${checking.length.toLocaleString("en-US")} to check` : ""}
          {reading ? ` · ${reading}` : ""}
          {unread ? ` · ${unread}` : ""}
        </span>
        {copied && <span className="shrink-0 text-gh-gray">{copied}</span>}
        <button onClick={copy} disabled={!n} title="Number, SMILES and page of each row chosen - or of all - as text" className="h-7 shrink-0 rounded-md px-2 transition-colors duration-150 ease-meno enabled:hover:bg-gh-base disabled:text-gh-gray">
          {chosen.size ? "Copy" : "Copy all"}
        </button>
      </div>
      <div ref={setBody} onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })} className="flex-1 min-h-0 overflow-auto">
        <div role="grid" aria-label={name} aria-rowcount={n + 1} className="w-max min-w-full">
          <div role="row" className="sticky top-0 z-10 grid pr-3 bg-white border-b border-gh-line text-gh-gray" style={{ gridTemplateColumns: grid, height: HEAD_PX }}>
            {[
              { name: "Number", title: "Its numbers as the PDF prints them: press one to see it there" },
              { name: "Structure", title: "Its drawing, as it is on the page" },
              { name: "SMILES", title: "As Meno writes it from the drawing" },
              { name: "Source", title: "The pages that draw it: press one to see it there" },
            ].map((h) => (
              <div key={h.name} role="columnheader" title={h.title} className="min-w-0 px-2 flex items-center whitespace-nowrap">
                {h.name}
              </div>
            ))}
          </div>
          <div className="relative" style={{ height }}>
            {inView.map(({ it, i }) =>
              "head" in it ? (
                <div key={`head-${it.head}`} className="absolute inset-x-0 px-2 flex items-end pb-1 text-gh-gray" style={{ top: tops[i], height: HEAD_PX }}>
                  {it.head}
                </div>
              ) : (
                <div
                  key={it.row.at}
                  role="row"
                  aria-selected={chosen.has(it.row.at)}
                  onClick={(e) => choose(it.row, e)}
                  className={clsx("absolute inset-x-0 grid pr-3 cursor-default select-none border-b border-gh-line/40", chosen.has(it.row.at) ? "bg-gh-base" : "hover:bg-gh-base/60")}
                  style={{ gridTemplateColumns: grid, height: COMPOUND_ROW_PX, top: tops[i] }}
                >
                  <div role="gridcell" className="min-w-0 px-2 flex items-center gap-1">
                    {it.row.check && (
                      <span title={`To check: ${it.row.check}`} className="shrink-0">
                        <ExclamationTriangleIcon className="h-3.5 w-3.5 text-accel-accent" />
                      </span>
                    )}
                    {/* (each number once - the first place that prints it) */}
                    {[...new Map(it.row.sources.filter((s) => s.label).map((s) => [s.label!, s])).values()].slice(0, 3).map((s) => (
                      <CaptionPicture key={`${s.at}|${s.label}`} source={s} onShow={showSource(s)} />
                    ))}
                  </div>
                  <div role="gridcell" className="min-w-0 p-1 flex items-center justify-center overflow-hidden" dangerouslySetInnerHTML={{ __html: structurePicture(`${it.row.key}|${JSON.stringify(docStyle)}|${aromaticEnabled}`, it.row.part, { aromaticEnabled, aromaticRings }, style) }} />
                  <div role="gridcell" className="min-w-0 px-2 flex items-center">
                    <span className="break-all line-clamp-3 font-mono text-[11px] leading-[14px]" title={it.row.smiles}>
                      {it.row.smiles}
                    </span>
                  </div>
                  <div role="gridcell" className="min-w-0 px-2 flex items-center flex-wrap gap-x-1 whitespace-nowrap">
                    {rowPages(it.row.sources).map((page, k) => {
                      const s = it.row.sources.find((x) => regionOf(x.at)?.page === page - 1)!;
                      const r = regionOf(s.at)!;
                      return (
                        <span key={page}>
                          {k === 1 ? "· also " : k > 1 ? ", " : ""}
                          <button
                            title={`Show it on p. ${page} of the PDF`}
                            onClick={(e) => {
                              e.stopPropagation();
                              show(r.pdf, r.page, r.box as Box);
                            }}
                            className="underline decoration-gh-line underline-offset-2 transition-colors duration-150 ease-meno hover:text-gh-black hover:decoration-gh-black"
                          >
                            {`p. ${page}`}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
