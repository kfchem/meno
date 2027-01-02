/**
 * A PDF's compounds by their numbers (docs/PDF.md, *A compound's number*):
 * each number set by a structure in its figures (./pageStructures
 * `compoundLabelsOf`), and where each structure so numbered lies - its page,
 * its figure and its key there. Kept as its figures are read: by the pointer
 * on one, and through the whole PDF once the hands rest (`indexPdf`, lib/core/calm), a page at a
 * time, never holding up what is shown. A number set by more than one
 * structure - a compound drawn again in a later scheme - keeps each, in the
 * order of the pages.
 */
import { whenCalm } from "../../../../lib/core/calm";
import type { Box } from "../../../../lib/pdf/figures";
import { downAndAcross } from "./downAndAcross";
import type { CompoundLabel } from "./pageStructures";
import { familyOf } from "./compoundWords";

/**
 * Where a structure numbered so lies: its page, its figure's box there, its key in that figure, where its number is set, and the
 * region of the caption that gave it the number (./pageStructures `captionRegion`) - its number's own box where none was given - and
 * whether its drawing may stand for its number's family too (`generic`: "12" alone under a drawing with an R group, for 12a, 12b...);
 * whether its caption names another number with it, and cannot be cut to show it alone (`shared`: "4a,b"); and whether its figure is
 * a picture, read by tracing it (`picture`). `drawn` is where the structure itself is drawn: what the PDF's order goes by, else by its figure (`placeOn`).
 */
export type LabelPlace = { page: number; figure: Box; key: string; box: Box; caption: Box; drawn?: Box; generic?: true; shared?: true; picture?: true };

/** Where a number's structure is, for the PDF's order (./downAndAcross). */
const placeOn = (p: LabelPlace) => ({ page: p.page, box: p.drawn ?? p.figure });

type Index = {
  /** Each number's structures, by its text as `labelText` writes it. */
  places: Map<string, LabelPlace[]>;
  /** The figures whose numbers are in it: by page, then figure box. */
  read: Set<string>;
  /** Each figure read, numbering anything or not - and whether it is a picture - in the order they were read. */
  figures: { page: number; figure: Box; picture: boolean }[];
  /** How many drawings as wide as their page were left out of its figures, by page. */
  wide: Map<number, number>;
  /** The pages gone through whole. */
  pages: Set<number>;
  /** How many pages it has, once it is being gone through. */
  of?: number;
};

const indexes = new Map<string, Index>();
const indexOf = (sha256: string): Index => indexes.get(sha256) ?? indexes.set(sha256, { places: new Map(), read: new Set(), figures: [], wide: new Map(), pages: new Set() }).get(sha256)!;

/** Those told each time a PDF's index grows - a figure read, numbering anything or not, or a page gone through: by PDF. */
const listeners = new Map<string, Set<() => void>>();
const told = (sha256: string) => {
  for (const f of listeners.get(sha256) ?? []) f();
};

/**
 * How far a PDF's pages have been gone through for its numbers: how many read, how many `past` - read, or left this time as they could
 * not be -, of how many, whether they are being gone through still, and whether that was ended with pages left (`stopped`): by the
 * person (`stopIndex`), or as the PDF was no longer open anywhere (`leaveIndex`).
 */
export type IndexRead = { read: number; past: number; of: number; going: boolean; stopped: boolean };
/** Those told as any PDF's pages are gone through (`onIndexRead`). */
const readers = new Set<(sha256: string, now: IndexRead) => void>();
const readTold = (sha256: string, going: boolean) => {
  const ix = indexes.get(sha256);
  if (ix?.of == null) return;
  const stopped = ended(sha256);
  for (const f of readers) f(sha256, { ...indexProgress(sha256)!, going: going && !stopped, stopped });
};

/**
 * How much of a PDF has been analyzed, in percent, as it is said wherever it is (docs/PDF.md, *A PDF being analyzed*): of its pages,
 * those gone through, a whole number rounded down - and never 100, which would say that it is done while it is still being said.
 */
export const analyzedPercent = ({ past, of }: { past: number; of: number }): number => (of > 0 ? Math.min(99, Math.floor((100 * past) / of)) : 0);

/**
 * `f` told as any PDF's pages are gone through for its numbers: as they begin to be, after each page read, and once they have been -
 * a page that could not be read left - or been stopped: for what the window says of a PDF being analyzed (./pdfAnalysis). What stops it is given back.
 */
export function onIndexRead(f: (sha256: string, now: IndexRead) => void): () => void {
  readers.add(f);
  return () => readers.delete(f);
}

/** `f` told each time a PDF's index grows (`labelsRead`, a page gone through): for a compound set filling as its PDF is read. What stops it is given back. */
export function onIndexGrown(sha256: string, f: () => void): () => void {
  const all = listeners.get(sha256) ?? listeners.set(sha256, new Set()).get(sha256)!;
  all.add(f);
  return () => {
    all.delete(f);
    if (!all.size) listeners.delete(sha256);
  };
}

/** A figure's numbers, read: kept in its PDF's index, once - a figure read again adds nothing; one that numbers nothing kept as read too, its structures being the set's (compoundSetFill). `picture`: the figure is a picture, read by tracing it. */
export function labelsRead(sha256: string, page: number, figure: Box, labels: readonly CompoundLabel[], picture = false): void {
  const ix = indexOf(sha256);
  const id = `${page}:${figure.join(",")}`;
  if (ix.read.has(id)) return;
  ix.read.add(id);
  ix.figures.push({ page, figure, picture });
  for (const l of labels) {
    const list = ix.places.get(l.label) ?? ix.places.set(l.label, []).get(l.label)!;
    list.push({ page, figure, key: l.key, box: l.box, caption: l.caption ?? l.box, ...(l.drawn ? { drawn: l.drawn } : {}), ...(l.generic ? { generic: true as const } : {}), ...(l.shared ? { shared: true as const } : {}), ...(picture ? { picture: true as const } : {}) });
    ix.places.set(l.label, downAndAcross(list, placeOn));
  }
  told(sha256);
}

/** Every figure of a PDF read so far, numbering anything or not, and whether it is a picture: in the order of its pages, and down and across each. */
export function figuresRead(sha256: string): readonly { page: number; figure: Box; picture: boolean }[] {
  return downAndAcross(indexes.get(sha256)?.figures ?? [], (f) => ({ page: f.page, box: f.figure }));
}

/** The drawings as wide as their page that its figures leave out (./pdfStructures `wideDrawings`), `n` on `page`: kept in its PDF's index, to be said. */
export function wideRead(sha256: string, page: number, n: number): void {
  if (n) indexOf(sha256).wide.set(page, n);
}

/** The pages of a PDF with a drawing left out as wide as the page (`wideRead`), one for each, in their order. */
export function wideLeft(sha256: string): number[] {
  return [...(indexes.get(sha256)?.wide ?? [])].sort((a, b) => a[0] - b[0]).flatMap(([page, n]) => Array.from({ length: n }, () => page));
}

/** Every number of a PDF's index with each structure it is set by, as far as its figures have been read: in the PDF's order, by where the structures are drawn (./downAndAcross). */
export function indexPlaces(sha256: string): { label: string; place: LabelPlace }[] {
  const ix = indexes.get(sha256);
  if (!ix) return [];
  // (of one structure's several numbers, "4a,b", as a reader orders numbers)
  const all = [...ix.places].flatMap(([label, places]) => places.map((place) => ({ label, place }))).sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  return downAndAcross(all, ({ place }) => placeOn(place));
}

/** How many of a PDF's pages have been read for its numbers, and how many gone through, read or not (`past`), of how many: none where it has not been gone through. */
export function indexProgress(sha256: string): { read: number; past: number; of: number } | null {
  const ix = indexes.get(sha256);
  return ix?.of != null ? { read: ix.pages.size, past: ix.pages.size + (unreadNow.get(sha256)?.size ?? 0), of: ix.of } : null;
}

/** The structures a number is set by in a PDF, as far as its figures have been read, in the order of its pages: none where none is. */
export function labelPlaces(sha256: string, label: string): readonly LabelPlace[] {
  return indexes.get(sha256)?.places.get(label) ?? [];
}

/**
 * The structures a number's card shows (docs/PDF.md, *A compound's number*): its own (`labelPlaces`) wherever any is; where it has
 * none and the whole PDF has been gone through (`indexWhole`), its family's (`familyOf`: 12 for 12c) that may stand for the family
 * (`generic`), in page order; else none. A family's drawing never stands in while pages are unread: the number's own may be on one.
 */
export function cardPlaces(sha256: string, label: string): readonly LabelPlace[] {
  const own = labelPlaces(sha256, label);
  if (own.length || !indexWhole(sha256)) return own;
  const family = familyOf(label);
  return family ? labelPlaces(sha256, family).filter((p) => p.generic) : [];
}

/**
 * The one number a structure in a PDF's figures has of its own - by its page and its key there - as far as they have been read: none
 * where its caption names several, or its drawing stands for its number's family.
 */
export function ownNumberIn(sha256: string, page: number, key: string): string | null {
  const its = [...numbersRead(sha256)].flatMap(([label, places]) => places.filter((p) => p.page === page && p.key === key).map((p) => (p.generic || p.shared ? null : label)));
  return its.length === 1 ? its[0] : null;
}

/** A PDF's numbers as far as its figures have been read, each with the structures it is set by (`labelPlaces`): to read, never to change. */
export function numbersRead(sha256: string): ReadonlyMap<string, readonly LabelPlace[]> {
  return indexes.get(sha256)?.places ?? new Map();
}

/** Whether a PDF's every page has been gone through for its numbers. */
export function indexWhole(sha256: string): boolean {
  const ix = indexes.get(sha256);
  return !!ix && ix.of != null && ix.pages.size >= ix.of;
}

/** A page's figures read, as the column reads them: each figure's box and its numbers, and whether it is a picture - none where its page cannot be read. */
export type PageLabels = (page: number) => Promise<{ figure: Box; labels: CompoundLabel[]; picture?: boolean }[] | null>;

/** The PDFs being gone through now: what ends with each, and what asks for it again as it was asked for. */
const going = new Map<string, { done: Promise<void>; again: () => void }>();
/** The pages of each PDF that could not be read, as it is gone through now or was last: one stopped and gone on with is still the same going through. */
const unreadNow = new Map<string, Set<number>>();
/** The PDFs the person stopped with pages left, till they ask for one again. */
const stopped = new Set<string>();
/** The PDFs held by no open workspace any more, each till one holds it again (./pdfsOpen). */
const away = new Set<string>();
/** Of those, the ones to be gone on with once they are open again - being gone through as they were shut, or asked for since: what asks, and whether someone waits on it (`hurryIndex`). */
const goesOn = new Map<string, { again: () => void; hurry: boolean }>();
/** Whether a PDF's pages are to be gone through no further now: stopped by the person, or open nowhere. */
const ended = (sha256: string): boolean => stopped.has(sha256) || away.has(sha256);
/** The PDFs whose index someone is waiting on - a number's card - each read on without waiting for the window to be idle. */
const hurried = new Set<string>();
/** For each PDF whose index is waiting for an idle moment now: what wakes it. */
const waking = new Map<string, () => void>();

/** Whether a PDF's pages are being gone through for its numbers now: not once they have been - a page that could not be read left till asked again. */
export function indexGoing(sha256: string): boolean {
  return going.has(sha256);
}

/** Whether the person stopped a PDF's pages being gone through, with pages left: from the press - the page under way still read - till it is asked for anew (`indexPdf`). */
export function indexStopped(sha256: string): boolean {
  return stopped.has(sha256);
}

/**
 * A PDF's pages gone through no further, as the person asks (*Stop*): the page under way is read still, what has been read is kept, and
 * nothing goes on with the rest by itself - what would (the pointer over the PDF, a set's next turn, a conversation) asks `indexStopped`
 * first. Asked for anew (`indexPdf`), it goes on with the pages left. Nothing, where the PDF is not being gone through.
 */
export function stopIndex(sha256: string): void {
  if (!going.has(sha256) || stopped.has(sha256)) return;
  stopped.add(sha256);
  // (waiting for an idle moment: none to wait for now)
  waking.get(sha256)?.();
  readTold(sha256, true);
  told(sha256);
}

/** Whether a PDF is open nowhere any more, its pages gone through no further till it is (`leaveIndex`). */
export function indexLeft(sha256: string): boolean {
  return away.has(sha256);
}

/**
 * A PDF no open workspace holds any more (./pdfsOpen): its pages gone through no further, as where the person stops it (`stopIndex`) -
 * the page under way read still, what has been read kept - but gone on with by itself once it is open again (`returnIndex`), unless the
 * person had stopped it. Asked for meanwhile - by a set whose turn for it comes, its PDF taken off the page - it is begun then.
 */
export function leaveIndex(sha256: string): void {
  if (away.has(sha256)) return;
  away.add(sha256);
  const now = going.get(sha256);
  if (now && !stopped.has(sha256)) {
    goesOn.set(sha256, { again: now.again, hurry: hurried.has(sha256) });
    waking.get(sha256)?.();
    readTold(sha256, true);
  }
  told(sha256);
}

/** A PDF open again that was open nowhere (`leaveIndex`): gone on with from where it was, where it was being gone through or has been asked for since. Nothing, for one not shut, or stopped by the person. */
export function returnIndex(sha256: string): void {
  if (!away.delete(sha256)) return;
  const later = goesOn.get(sha256);
  later?.again();
  if (later?.hurry) hurryIndex(sha256);
  told(sha256);
}

/**
 * A PDF's index read on at once: a number's card waits on it, so the window
 * being idle is no longer the time to wait for - on Windows, whose webview
 * says it is idle seldom while the pointer moves, a page could wait half a
 * second. It still yields between pages (`indexPdf`), so a long PDF never
 * holds the pointer up.
 */
export function hurryIndex(sha256: string): void {
  const later = away.has(sha256) ? goesOn.get(sha256) : undefined;
  if (later) later.hurry = true;
  if (!going.has(sha256) || hurried.has(sha256)) return;
  hurried.add(sha256);
  waking.get(sha256)?.();
}

/**
 * Every page of a PDF gone through for its compounds' numbers, once the hands
 * rest (lib/core/calm): one page, then the next moment they rest, then the next - each page's
 * figures read as the column reads them (`readPage`), kept in the index. Once
 * for a PDF: asked again while it goes, the same; a page that could not be
 * read is left, and gone through again the next time it is asked. Stopped
 * (`stopIndex`), it ends after the page under way; asked again, it goes on
 * with those not come to. Of a PDF open nowhere (`leaveIndex`) nothing is
 * begun: it is once it is open again. Hurried
 * (`hurryIndex`), it waits for no idle moment, only yields - `next`, a task
 * of its own - between pages.
 */
export function indexPdf(
  sha256: string,
  pages: number,
  readPage: PageLabels,
  idle: (go: () => void) => void = whenCalm,
  next: (go: () => void) => void = (go) => setTimeout(go, 0),
): Promise<void> {
  const ix = indexOf(sha256);
  ix.of = pages;
  const now = going.get(sha256);
  const asks = () => void indexPdf(sha256, pages, readPage, idle, next);
  if (away.has(sha256)) {
    if (!stopped.delete(sha256) && !goesOn.has(sha256)) unreadNow.delete(sha256);
    goesOn.set(sha256, { again: asks, hurry: goesOn.get(sha256)?.hurry ?? false });
    return now?.done ?? Promise.resolve();
  }
  // (stopped, and asked for anew, or open again: on with the pages left - the page under way not done yet, the same going)
  const [anew, back] = [stopped.delete(sha256), goesOn.delete(sha256)];
  const again = anew || back;
  if (now) {
    if (again) {
      readTold(sha256, true);
      told(sha256);
    }
    return now.done;
  }
  // (the pages that could not be read tried again - not where it goes on from where it was ended: with those not come to, its percent from where it was)
  if (!again) unreadNow.delete(sha256);
  const unread = unreadNow.get(sha256) ?? new Set<number>();
  unreadNow.set(sha256, unread);
  const run = (async () => {
    for (let p = 0; p < pages; p++) {
      if (ix.pages.has(p) || unread.has(p)) continue;
      if (ended(sha256)) return;
      // (waiting for the hands to rest, or - hurried, now or while it waits - only for the window's next turn)
      await new Promise<void>((go) => {
        if (hurried.has(sha256)) return next(go);
        waking.set(sha256, () => next(go));
        idle(go);
      });
      waking.delete(sha256);
      if (ended(sha256)) return;
      const figures = await readPage(p).catch(() => null);
      if (!figures) {
        // (not read as its PDF was shut meanwhile: a page not come to)
        if (!away.has(sha256)) unread.add(p);
        readTold(sha256, true);
        continue;
      }
      for (const f of figures) labelsRead(sha256, p, f.figure, f.labels, !!f.picture);
      ix.pages.add(p);
      told(sha256);
      readTold(sha256, true);
    }
    // (stopped, or shut, as its last page was read: none is left to go on with)
    if (ix.pages.size + unread.size < pages) return;
    stopped.delete(sha256);
    goesOn.delete(sha256);
  })().finally(() => {
    going.delete(sha256);
    hurried.delete(sha256);
    // (ended with pages left, stopped or not read: those filling from it told that nothing more comes)
    if (!indexWhole(sha256)) told(sha256);
    readTold(sha256, false);
  });
  going.set(sha256, { done: run, again: asks });
  readTold(sha256, true);
  return run;
}

/** A PDF's index forgotten: for tests, and for a PDF gone from the workspace. */
export function forgetIndex(sha256: string): void {
  indexes.delete(sha256);
  listeners.delete(sha256);
  unreadNow.delete(sha256);
  stopped.delete(sha256);
  away.delete(sha256);
  goesOn.delete(sha256);
}
